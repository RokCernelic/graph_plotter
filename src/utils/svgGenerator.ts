import { getPanel } from '@/utils/panels';
import { GraphConfig, Series } from '@/types';
import { getGridMode, hideXNumbers, hideYNumbers, getGraphDimensions, getScaleInfo, dataToPixel, generateTicks, GraphDimensions, ScaleInfo } from './graphCalculations';

const ARROW_EXT = 30;
export const AXIS_LABEL_FS = 15;
const TICK_FS = 14;
const NAME_FS = 15;
const CLIP_PAD = 8; // data may overshoot the plot area slightly so edge points/lines are not cut off

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

interface PixelPt { px: number; py: number; }

// Natural cubic spline: C2-continuous interpolation, minimises curvature.
// This is the standard "physicist's smooth curve" — it passes through every
// data point but without the overshooting that Catmull-Rom can produce.
function naturalCubicSplinePath(pts: PixelPt[]): string {
  const n = pts.length;
  if (n === 0) return '';
  if (n === 1) return '';

  const x = pts.map(p => p.px);
  const y = pts.map(p => p.py);
  const h = Array.from({ length: n - 1 }, (_, i) => x[i + 1] - x[i]);

  // Fall back to straight lines if any interval is degenerate
  if (h.some(hi => Math.abs(hi) < 0.01)) {
    let d = `M ${x[0].toFixed(2)},${y[0].toFixed(2)}`;
    for (let i = 1; i < n; i++) d += ` L ${x[i].toFixed(2)},${y[i].toFixed(2)}`;
    return d;
  }

  // Solve tridiagonal system for second derivatives c[i] (natural end conditions: c[0]=c[n-1]=0)
  const c = new Array(n).fill(0);

  if (n > 2) {
    const m = n - 2; // number of interior unknowns
    const diag = new Array(m);
    const lower = new Array(m); // sub-diagonal: h[i-1] for each interior row
    const upper = new Array(m); // super-diagonal: h[i] for each interior row
    const rhs = new Array(m);

    for (let j = 0; j < m; j++) {
      const i = j + 1;
      diag[j] = 2 * (h[i - 1] + h[i]);
      lower[j] = h[i - 1];
      upper[j] = h[i];
      rhs[j] = 3 * ((y[i + 1] - y[i]) / h[i] - (y[i] - y[i - 1]) / h[i - 1]);
    }

    // Thomas forward sweep
    const d2 = [...diag];
    const r2 = [...rhs];
    for (let j = 1; j < m; j++) {
      const factor = lower[j] / d2[j - 1];
      d2[j] -= factor * upper[j - 1];
      r2[j] -= factor * r2[j - 1];
    }

    // Back substitution
    const cInt = new Array(m);
    cInt[m - 1] = r2[m - 1] / d2[m - 1];
    for (let j = m - 2; j >= 0; j--) {
      cInt[j] = (r2[j] - upper[j] * cInt[j + 1]) / d2[j];
    }

    for (let j = 0; j < m; j++) c[j + 1] = cInt[j];
  }

  // First derivatives (slopes) at each point
  const s = Array.from({ length: n - 1 }, (_, i) =>
    (y[i + 1] - y[i]) / h[i] - h[i] * (2 * c[i] + c[i + 1]) / 3
  );
  const sLast = s[n - 2] + h[n - 2] * (c[n - 2] + c[n - 1]);
  const slopes = [...s, sLast];

  // Convert each cubic polynomial segment to an SVG cubic Bezier
  let d = `M ${x[0].toFixed(2)},${y[0].toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const cp1x = x[i] + h[i] / 3;
    const cp1y = y[i] + slopes[i] * h[i] / 3;
    const cp2x = x[i + 1] - h[i] / 3;
    const cp2y = y[i + 1] - slopes[i + 1] * h[i] / 3;
    d += ` C ${cp1x.toFixed(2)},${cp1y.toFixed(2)} ${cp2x.toFixed(2)},${cp2y.toFixed(2)} ${x[i + 1].toFixed(2)},${y[i + 1].toFixed(2)}`;
  }
  return d;
}

function straightLinePath(pts: PixelPt[]): string {
  if (pts.length === 0) return '';
  let d = `M ${pts[0].px.toFixed(2)},${pts[0].py.toFixed(2)}`;
  for (let i = 1; i < pts.length; i++) d += ` L ${pts[i].px.toFixed(2)},${pts[i].py.toFixed(2)}`;
  return d;
}

// Splits a series into solid runs and dashed vertical segments (equal x).
function buildSeriesPaths(
  series: Series,
  config: GraphConfig,
  dim: GraphDimensions,
  scale: ScaleInfo
): { solid: string[]; dashed: string[] } {
  const solid: string[] = [];
  const dashed: string[] = [];
  if (series.data_points.length < 2) return { solid, dashed };

  const sorted = [...series.data_points].sort((a, b) => a.x - b.x);
  const pts = sorted.map(p => dataToPixel(p, config, dim, scale));

  const flush = (run: PixelPt[]) => {
    if (run.length < 2) return;
    solid.push(series.smooth ? naturalCubicSplinePath(run) : straightLinePath(run));
  };

  let run: PixelPt[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (Math.abs(pts[i].px - pts[i - 1].px) < 0.01) {
      flush(run);
      dashed.push(straightLinePath([pts[i - 1], pts[i]]));
      run = [pts[i]];
    } else {
      run.push(pts[i]);
    }
  }
  flush(run);
  return { solid, dashed };
}

export function getDefaultLabelPositions(config: GraphConfig): {
  xLabel: { x: number; y: number };
  yLabel: { x: number; y: number };
} {
  const dim = getGraphDimensions(config);
  const xRange = config.x_max - config.x_min;
  const yRange = config.y_max - config.y_min;
  const xOriginPx = dim.marginLeft + ((0 - config.x_min) / xRange) * dim.plotWidth;
  const yOriginPx = dim.marginTop + ((config.y_max - 0) / yRange) * dim.plotHeight;
  const xAxisY = Math.min(Math.max(yOriginPx, dim.marginTop), dim.marginTop + dim.plotHeight);
  const yAxisX = Math.min(Math.max(xOriginPx, dim.marginLeft), dim.marginLeft + dim.plotWidth);
  return {
    xLabel: { x: dim.marginLeft + dim.plotWidth + ARROW_EXT + 6, y: xAxisY },
    yLabel: { x: yAxisX + 5, y: dim.marginTop - ARROW_EXT - 2 },
  };
}

export const isTickHidden = (list: number[] | undefined, v: number) =>
  !!list?.some(h => Math.abs(h - v) < 1e-6);

// "t_1" / "s_{max}" -> text with a subscript
function richText(name: string): string {
  const re = /_\{([^}]+)\}|_([A-Za-z0-9])/g;
  let out = '';
  let last = 0;
  let afterSub = false;
  const plain = (t: string) => {
    if (!t) return;
    out += afterSub ? `<tspan dy="-3">${escapeXml(t)}</tspan>` : escapeXml(t);
    afterSub = false;
  };
  for (let m = re.exec(name); m; m = re.exec(name)) {
    plain(name.slice(last, m.index));
    out += `<tspan dy="3" font-size="75%">${escapeXml(m[1] ?? m[2])}</tspan>`;
    afterSub = true;
    last = m.index + m[0].length;
  }
  plain(name.slice(last));
  return out;
}

// Symbolic names that would sit on top of a visible tick number are moved lower (x) / further left (y).
function nameShifts(config: GraphConfig) {
  const dim = getGraphDimensions(config);
  const scale = getScaleInfo(config, dim);
  const xt = hideXNumbers(config) ? [] : generateTicks(config.x_min, config.x_max, 5, config.x_tick_step)
    .filter(t => !isTickHidden(config.hidden_x_ticks, t.value))
    .map(t => ({ px: dim.marginLeft + (t.value - config.x_min) * scale.xScale, half: t.label.length * TICK_FS * 0.31 + 2 }));
  const yt = hideYNumbers(config) ? [] : generateTicks(config.y_min, config.y_max, 5, config.y_tick_step)
    .filter(t => !isTickHidden(config.hidden_y_ticks, t.value))
    .map(t => ({ py: dim.marginTop + (config.y_max - t.value) * scale.yScale, width: t.label.length * TICK_FS * 0.62 + 3 }));
  return {
    // extra downward offset (px) for an x name centred at px
    x: (px: number, nameLen: number) => xt.some(t => Math.abs(t.px - px) < t.half + nameLen * NAME_FS * 0.32 + 2) ? NAME_FS + 5 : 0,
    // extra leftward offset (px) for a y name at py
    y: (py: number) => Math.max(0, ...yt.filter(t => Math.abs(t.py - py) < (TICK_FS + NAME_FS) / 2).map(t => t.width + 4)),
  };
}

let measureCtx: CanvasRenderingContext2D | null | undefined;
// Real text width in the browser; falls back to an estimate on the server.
function textWidth(text: string, fs: number, weight = 400): number {
  if (measureCtx === undefined) {
    measureCtx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
  }
  if (!measureCtx) return text.length * fs * 0.62;
  measureCtx.font = `${weight} ${fs}px Inter, system-ui, sans-serif`;
  return measureCtx.measureText(text).width;
}

const lo = (config: GraphConfig, key: string) => config.label_off?.[key] ?? { x: 0, y: 0 };

export interface MovableLabel { key: string; x: number; y: number; w: number; h: number; }

// Boxes (SVG px, offsets included) of every number/name the user may drag around.
export function getMovableLabels(config: GraphConfig): MovableLabel[] {
  const dim = getGraphDimensions(config);
  const scale = getScaleInfo(config, dim);
  const xRange = config.x_max - config.x_min, yRange = config.y_max - config.y_min;
  const xOriginPx = dim.marginLeft + ((0 - config.x_min) / xRange) * dim.plotWidth;
  const yOriginPx = dim.marginTop + (config.y_max / yRange) * dim.plotHeight;
  const xAxisY = Math.min(Math.max(yOriginPx, dim.marginTop), dim.marginTop + dim.plotHeight);
  const yAxisX = Math.min(Math.max(xOriginPx, dim.marginLeft), dim.marginLeft + dim.plotWidth);
  const shifts = nameShifts(config);
  const out: MovableLabel[] = [];
  const tw = (str: string, fs: number) => textWidth(str, fs, 400) + 1;
  if (!hideXNumbers(config)) for (const t of generateTicks(config.x_min, config.x_max, 5, config.x_tick_step)) {
    if (isTickHidden(config.hidden_x_ticks, t.value)) continue;
    const k = `tx:${t.value}`, o = lo(config, k), w = tw(t.label, TICK_FS), px = dim.marginLeft + (t.value - config.x_min) * scale.xScale;
    out.push({ key: k, x: px - w / 2 + o.x, y: xAxisY + 5 + o.y, w, h: TICK_FS + 2 });
  }
  if (!hideYNumbers(config)) for (const t of generateTicks(config.y_min, config.y_max, 5, config.y_tick_step)) {
    if (isTickHidden(config.hidden_y_ticks, t.value)) continue;
    const k = `ty:${t.value}`, o = lo(config, k), w = tw(t.label, TICK_FS), py = dim.marginTop + (config.y_max - t.value) * scale.yScale;
    out.push({ key: k, x: yAxisX - 8 - w + o.x, y: py - TICK_FS / 2 - 1 + o.y, w, h: TICK_FS + 2 });
  }
  const seen = new Set<string>();
  for (const sr of config.series) for (const p of sr.data_points) {
    const c = dataToPixel(p, config, dim, scale);
    if (p.x_name && !seen.has(`x:${c.px.toFixed(1)}:${p.x_name}`)) {
      seen.add(`x:${c.px.toFixed(1)}:${p.x_name}`);
      const n = p.x_name.replace(/[_{}]/g, ''), w = tw(n, NAME_FS), k = `nx:${p.id}`, o = lo(config, k);
      out.push({ key: k, x: c.px - w / 2 + o.x, y: xAxisY + 5 + shifts.x(c.px, n.length) + o.y, w, h: NAME_FS + 2 });
    }
    if (p.y_name && !seen.has(`y:${c.py.toFixed(1)}:${p.y_name}`)) {
      seen.add(`y:${c.py.toFixed(1)}:${p.y_name}`);
      const n = p.y_name.replace(/[_{}]/g, ''), w = tw(n, NAME_FS), k = `ny:${p.id}`, o = lo(config, k);
      out.push({ key: k, x: yAxisX - 8 - shifts.y(c.py) - w + o.x, y: c.py - NAME_FS / 2 - 1 + o.y, w, h: NAME_FS + 2 });
    }
  }
  return out;
}

export interface ContentBounds { x: number; y: number; w: number; h: number; }

const CROP_PAD = 2;

// Tight bounding box (SVG px) around everything visible: plot, axes, arrows, numbers, labels, notes.
export function getContentBounds(config: GraphConfig): ContentBounds {
  const dim = getGraphDimensions(config);
  const xRange = config.x_max - config.x_min;
  const yRange = config.y_max - config.y_min;
  const xOriginPx = dim.marginLeft + ((0 - config.x_min) / xRange) * dim.plotWidth;
  const yOriginPx = dim.marginTop + (config.y_max / yRange) * dim.plotHeight;
  const xAxisY = Math.min(Math.max(yOriginPx, dim.marginTop), dim.marginTop + dim.plotHeight);
  const yAxisX = Math.min(Math.max(xOriginPx, dim.marginLeft), dim.marginLeft + dim.plotWidth);
  const scale = getScaleInfo(config, dim);
  const lp = getLabelPositions(config);
  const xPos = lp.xLabel;
  const yPos = lp.yLabel;

  const shifts = nameShifts(config);
  let x0 = dim.marginLeft, x1 = dim.marginLeft + dim.plotWidth;
  let y0 = dim.marginTop, y1 = dim.marginTop + dim.plotHeight;
  const add = (ax: number, ay: number, bx: number, by: number) => {
    x0 = Math.min(x0, ax); y0 = Math.min(y0, ay); x1 = Math.max(x1, bx); y1 = Math.max(y1, by);
  };
  const tw = (s: string, fs: number, weight = 400) => textWidth(s, fs, weight) + 1;

  // axes + arrowheads
  add(yAxisX - 4, dim.marginTop - ARROW_EXT - 1, yAxisX + 4, dim.marginTop + dim.plotHeight);
  add(dim.marginLeft, xAxisY - 4, dim.marginLeft + dim.plotWidth + ARROW_EXT + 1, xAxisY + 4);

  // tick numbers
  for (const t of hideXNumbers(config) ? [] : generateTicks(config.x_min, config.x_max, 5, config.x_tick_step)) {
    if (isTickHidden(config.hidden_x_ticks, t.value)) continue;
    const px = dim.marginLeft + (t.value - config.x_min) * scale.xScale;
    const w = tw(t.label, TICK_FS);
    add(px - w / 2, xAxisY, px + w / 2, xAxisY + 5 + TICK_FS + 2);
  }
  for (const t of hideYNumbers(config) ? [] : generateTicks(config.y_min, config.y_max, 5, config.y_tick_step)) {
    if (isTickHidden(config.hidden_y_ticks, t.value)) continue;
    const py = dim.marginTop + (config.y_max - t.value) * scale.yScale;
    add(yAxisX - 8 - tw(t.label, TICK_FS), py - TICK_FS / 2 - 1, yAxisX, py + TICK_FS / 2 + 1);
  }

  for (const sr of config.series) {
    for (const p of sr.data_points) {
      const px = dim.marginLeft + (p.x - config.x_min) * scale.xScale;
      const py = dim.marginTop + (config.y_max - p.y) * scale.yScale;
      if (p.x_name) { const n = p.x_name.replace(/[_{}]/g, ''); const w = tw(n, NAME_FS); add(px - w / 2, xAxisY, px + w / 2, xAxisY + 5 + NAME_FS + 6 + shifts.x(px, n.length)); }
      if (p.y_name) add(yAxisX - 8 - shifts.y(py) - tw(p.y_name.replace(/[_{}]/g, ''), NAME_FS), py - NAME_FS / 2 - 3, yAxisX, py + NAME_FS / 2 + 3);
    }
  }

  for (const m of getMovableLabels(config)) add(m.x, m.y, m.x + m.w, m.y + m.h);

  // axis labels (bold 12px; x is vertically centred, y sits on its baseline)
  add(xPos.x, xPos.y - AXIS_LABEL_FS * 0.6, xPos.x + tw(config.x_label, AXIS_LABEL_FS, 600), xPos.y + AXIS_LABEL_FS * 0.6);
  add(yPos.x, yPos.y - AXIS_LABEL_FS * 0.8, yPos.x + tw(config.y_label, AXIS_LABEL_FS, 600), yPos.y + AXIS_LABEL_FS * 0.25);

  for (const t of config.texts ?? []) {
    const px = dim.marginLeft + (t.x - config.x_min) * scale.xScale;
    const py = dim.marginTop + (config.y_max - t.y) * scale.yScale;
    add(px, py - 8, px + tw(t.text, 12), py + 8);
  }

  return { x: x0 - CROP_PAD, y: y0 - CROP_PAD, w: x1 - x0 + 2 * CROP_PAD, h: y1 - y0 + 2 * CROP_PAD };
}

export function getLabelPositions(config: GraphConfig) {
  const d = getDefaultLabelPositions(config);
  return {
    xLabel: { x: d.xLabel.x + (config.x_label_offset?.x ?? 0), y: d.xLabel.y + (config.x_label_offset?.y ?? 0) },
    yLabel: { x: d.yLabel.x + (config.y_label_offset?.x ?? 0), y: d.yLabel.y + (config.y_label_offset?.y ?? 0) },
  };
}

export function generateGraphSVG(config: GraphConfig, forExport = false, skipLabels = false): string {
  const dim = getGraphDimensions(config);
  const scale = getScaleInfo(config, dim);

  const xTicks = generateTicks(config.x_min, config.x_max, 5, config.x_tick_step);
  const yTicks = generateTicks(config.y_min, config.y_max, 5, config.y_tick_step);

  const xRange = config.x_max - config.x_min;
  const yRange = config.y_max - config.y_min;

  const xOriginPx = dim.marginLeft + ((0 - config.x_min) / xRange) * dim.plotWidth;
  const yOriginPx = dim.marginTop + ((config.y_max - 0) / yRange) * dim.plotHeight;

  const xAxisY = Math.min(Math.max(yOriginPx, dim.marginTop), dim.marginTop + dim.plotHeight);
  const yAxisX = Math.min(Math.max(xOriginPx, dim.marginLeft), dim.marginLeft + dim.plotWidth);

  const b = getContentBounds(config);
  const shifts = nameShifts(config);
  const sizeAttrs = forExport ? `width="${b.w.toFixed(1)}" height="${b.h.toFixed(1)}" ` : '';
  const lines: string[] = [];

  lines.push(
    `<svg ${sizeAttrs}viewBox="${b.x.toFixed(1)} ${b.y.toFixed(1)} ${b.w.toFixed(1)} ${b.h.toFixed(1)}" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;display:block;background:white;overflow:visible;">`
  );

  // ── Defs ─────────────────────────────────────────────────────────────────
  lines.push(
    `<defs>` +
    `<clipPath id="plot-area"><rect x="${dim.marginLeft - CLIP_PAD}" y="${dim.marginTop - CLIP_PAD}" width="${dim.plotWidth + 2 * CLIP_PAD}" height="${dim.plotHeight + 2 * CLIP_PAD}"/></clipPath>` +
    `<marker id="arr" markerWidth="9" markerHeight="7" refX="9" refY="3.5" orient="auto">` +
    `<path d="M 0 0 L 9 3.5 L 0 7 Z" fill="#2c2c2c"/>` +
    `</marker>` +
    `</defs>`
  );

  // ── Grid lines ────────────────────────────────────────────────────────────
  lines.push('<g stroke="#d4d4d4" stroke-width="1">');
  const gm = getGridMode(config);
  for (const tick of gm === 'both' || gm === 'vertical' ? xTicks : []) {
    const px = dim.marginLeft + (tick.value - config.x_min) * scale.xScale;
    if (px > dim.marginLeft + 0.5 && px < dim.marginLeft + dim.plotWidth - 0.5)
      lines.push(`<line x1="${px.toFixed(1)}" y1="${dim.marginTop}" x2="${px.toFixed(1)}" y2="${dim.marginTop + dim.plotHeight}"/>`);
  }
  for (const tick of gm === 'both' || gm === 'horizontal' ? yTicks : []) {
    const py = dim.marginTop + (config.y_max - tick.value) * scale.yScale;
    if (py > dim.marginTop + 0.5 && py < dim.marginTop + dim.plotHeight - 0.5)
      lines.push(`<line x1="${dim.marginLeft}" y1="${py.toFixed(1)}" x2="${dim.marginLeft + dim.plotWidth}" y2="${py.toFixed(1)}"/>`);
  }
  lines.push('</g>');

  // ── Axes as rays with arrowheads ──────────────────────────────────────────
  lines.push('<g stroke="#2c2c2c" stroke-width="1.5" stroke-linecap="round">');
  lines.push(
    `<line x1="${dim.marginLeft}" y1="${xAxisY.toFixed(1)}" ` +
    `x2="${(dim.marginLeft + dim.plotWidth + ARROW_EXT).toFixed(1)}" y2="${xAxisY.toFixed(1)}" ` +
    `marker-end="url(#arr)"/>`
  );
  lines.push(
    `<line x1="${yAxisX.toFixed(1)}" y1="${(dim.marginTop + dim.plotHeight).toFixed(1)}" ` +
    `x2="${yAxisX.toFixed(1)}" y2="${(dim.marginTop - ARROW_EXT).toFixed(1)}" ` +
    `marker-end="url(#arr)"/>`
  );
  lines.push('</g>');

  // ── Tick marks + labels ───────────────────────────────────────────────────
  lines.push(`<g font-family="Inter, system-ui, sans-serif" font-size="${TICK_FS}" fill="#2c2c2c" text-anchor="middle">`);
  for (const tick of hideXNumbers(config) ? [] : xTicks) {
    const px = dim.marginLeft + (tick.value - config.x_min) * scale.xScale;
    lines.push(`<line x1="${px.toFixed(1)}" y1="${xAxisY.toFixed(1)}" x2="${px.toFixed(1)}" y2="${(xAxisY + 5).toFixed(1)}" stroke="#2c2c2c" stroke-width="1"/>`);
    if (!isTickHidden(config.hidden_x_ticks, tick.value))
      lines.push(`<text x="${(px + lo(config, 'tx:' + tick.value).x).toFixed(1)}" y="${(xAxisY + 5 + TICK_FS + lo(config, 'tx:' + tick.value).y).toFixed(1)}">${tick.label}</text>`);
  }
  lines.push('</g>');

  lines.push(`<g font-family="Inter, system-ui, sans-serif" font-size="${TICK_FS}" fill="#2c2c2c" text-anchor="end">`);
  for (const tick of hideYNumbers(config) ? [] : yTicks) {
    const py = dim.marginTop + (config.y_max - tick.value) * scale.yScale;
    lines.push(`<line x1="${(yAxisX - 5).toFixed(1)}" y1="${py.toFixed(1)}" x2="${yAxisX.toFixed(1)}" y2="${py.toFixed(1)}" stroke="#2c2c2c" stroke-width="1"/>`);
    if (!isTickHidden(config.hidden_y_ticks, tick.value))
      lines.push(`<text x="${(yAxisX - 8 + lo(config, 'ty:' + tick.value).x).toFixed(1)}" y="${(py + lo(config, 'ty:' + tick.value).y).toFixed(1)}" dominant-baseline="central">${tick.label}</text>`);
  }
  lines.push('</g>');

  // ── Axis labels ───────────────────────────────────────────────────────────
  if (!skipLabels) {
    const lp = getLabelPositions(config);
    const xPos = lp.xLabel;
    const yPos = lp.yLabel;
    lines.push(
      `<text x="${xPos.x.toFixed(1)}" y="${xPos.y.toFixed(1)}" ` +
      `font-family="Inter, system-ui, sans-serif" font-size="${AXIS_LABEL_FS}" font-weight="600" ` +
      `fill="#2c2c2c" dominant-baseline="central">${escapeXml(config.x_label)}</text>`
    );
    lines.push(
      `<text x="${yPos.x.toFixed(1)}" y="${yPos.y.toFixed(1)}" ` +
      `font-family="Inter, system-ui, sans-serif" font-size="${AXIS_LABEL_FS}" font-weight="600" ` +
      `fill="#2c2c2c" dominant-baseline="auto">${escapeXml(config.y_label)}</text>`
    );
  }

  // ── Data: one group per series ────────────────────────────────────────────
  for (const series of config.series) {
    if (series.data_points.length === 0) continue;

    lines.push('<g clip-path="url(#plot-area)">');

    if (series.data_points.length > 1) {
      const { solid, dashed } = buildSeriesPaths(series, config, dim, scale);
      for (const d of solid) {
        lines.push(`<path d="${d}" fill="none" stroke="${series.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`);
      }
      for (const d of dashed) {
        lines.push(`<path d="${d}" fill="none" stroke="${series.color}" stroke-width="2.5" stroke-dasharray="6 5" stroke-linecap="butt"/>`);
      }
    }

    // dashed projections + symbolic names on the axes
    for (const p of series.data_points) {
      const c = dataToPixel(p, config, dim, scale);
      const dash = `stroke="${series.color}" stroke-width="1.2" stroke-dasharray="4 3" opacity="0.85"`;
      if (p.x_name) lines.push(`<line x1="${c.px.toFixed(2)}" y1="${c.py.toFixed(2)}" x2="${c.px.toFixed(2)}" y2="${xAxisY.toFixed(2)}" ${dash}/>`);
      if (p.y_name) lines.push(`<line x1="${c.px.toFixed(2)}" y1="${c.py.toFixed(2)}" x2="${yAxisX.toFixed(2)}" y2="${c.py.toFixed(2)}" ${dash}/>`);
    }

    lines.push(`<g fill="${series.color}">`);
    for (const p of series.data_points) {
      const c = dataToPixel(p, config, dim, scale);
      lines.push(`<circle cx="${c.px.toFixed(2)}" cy="${c.py.toFixed(2)}" r="3.5"/>`);
    }
    lines.push('</g>');
    lines.push('</g>');
  }

  // ── Symbolic point names on the axes ─────────────────────────────────────
  const drawnNames = new Set<string>();
  for (const series of config.series) {
    for (const p of series.data_points) {
      const c = dataToPixel(p, config, dim, scale);
      const kx = `x:${c.px.toFixed(1)}:${p.x_name}`;
      const ky = `y:${c.py.toFixed(1)}:${p.y_name}`;
      if (p.x_name && !drawnNames.has(kx)) {
        drawnNames.add(kx);
        lines.push(`<text x="${(c.px + lo(config, 'nx:' + p.id).x).toFixed(1)}" y="${(xAxisY + 5 + NAME_FS + shifts.x(c.px, p.x_name.replace(/[_{}]/g, '').length) + lo(config, 'nx:' + p.id).y).toFixed(1)}" font-family="Inter, system-ui, sans-serif" font-size="${NAME_FS}" font-style="italic" fill="#2c2c2c" text-anchor="middle">${richText(p.x_name)}</text>`);
      }
      if (p.y_name && !drawnNames.has(ky)) {
        drawnNames.add(ky);
        lines.push(`<text x="${(yAxisX - 8 - shifts.y(c.py) + lo(config, 'ny:' + p.id).x).toFixed(1)}" y="${(c.py + lo(config, 'ny:' + p.id).y).toFixed(1)}" font-family="Inter, system-ui, sans-serif" font-size="${NAME_FS}" font-style="italic" fill="#2c2c2c" text-anchor="end" dominant-baseline="central">${richText(p.y_name)}</text>`);
      }
    }
  }

  // ── Text notes ────────────────────────────────────────────────────────────
  if (!skipLabels && config.texts?.length) {
    lines.push('<g font-family="Inter, system-ui, sans-serif" font-size="12" fill="#2c2c2c">');
    for (const t of config.texts) {
      const c = dataToPixel({ id: t.id, x: t.x, y: t.y }, config, dim, scale);
      lines.push(`<text x="${c.px.toFixed(1)}" y="${c.py.toFixed(1)}" dominant-baseline="central">${escapeXml(t.text)}</text>`);
    }
    lines.push('</g>');
  }

  // ── Dashed helper lines (free-form, not data) ────────────────────────────
  if (config.guides?.length) {
    lines.push('<g clip-path="url(#plot-area)" stroke="#444" stroke-width="1.5" stroke-dasharray="6 4" stroke-linecap="butt">');
    for (const g of config.guides) {
      const a = dataToPixel({ id: '', x: g.x1, y: g.y1 }, config, dim, scale);
      const b = dataToPixel({ id: '', x: g.x2, y: g.y2 }, config, dim, scale);
      lines.push(`<line x1="${a.px.toFixed(2)}" y1="${a.py.toFixed(2)}" x2="${b.px.toFixed(2)}" y2="${b.py.toFixed(2)}"/>`);
    }
    lines.push('</g>');
  }

  lines.push('</svg>');
  return lines.join('\n');
}

/** All panels (main + linked) as one SVG: x axes aligned, panels stacked without gaps. */
export function composeSvg(config: GraphConfig, forExport = true): string {
  const panels = [config, ...(config.linked ?? []).map((_, j) => getPanel(config, j + 1))];
  if (panels.length === 1) return generateGraphSVG(config, forExport);
  const info = panels.map(pc => {
    const b = getContentBounds(pc);
    return { pc, b, left: getGraphDimensions(pc).marginLeft - b.x };
  });
  const maxLeft = Math.max(...info.map(i => i.left));
  let y = 0, W = 0;
  const parts: string[] = [];
  for (const { pc, b, left } of info) {
    const x = maxLeft - left;
    const svg = generateGraphSVG(pc, forExport).replace('<svg ', `<svg x="${x.toFixed(1)}" y="${y.toFixed(1)}" `);
    parts.push(svg);
    W = Math.max(W, x + b.w);
    y += b.h;
  }
  return `<svg width="${W.toFixed(1)}" height="${y.toFixed(1)}" viewBox="0 0 ${W.toFixed(1)} ${y.toFixed(1)}" xmlns="http://www.w3.org/2000/svg" style="display:block;background:white;">${parts.join('')}</svg>`;
}

export async function svgToPng(svgString: string, scale = 1): Promise<Blob> {
  // the preview's 100% sizing would override the export width/height
  const sized = svgString
    .replace('width:100%;height:100%;', '')
    .replace(/<svg width="([\d.]+)" height="([\d.]+)"/, (_, w, h) => `<svg width="${w * scale}" height="${h * scale}"`);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) { reject(new Error('No canvas context')); return; }
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('toBlob failed')), 'image/png');
    };
    img.onerror = () => reject(new Error('SVG image load failed'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sized);
  });
}

export function downloadPng(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
