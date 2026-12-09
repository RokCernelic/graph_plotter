import { GraphConfig, LinkedPanel, Series, SERIES_COLORS } from '@/types';
import { autoFitAxes, optimizeAxes } from '@/utils/graphCalculations';

/** Keys that belong to one panel; every other key (x axis, width, grid, page …) is shared and lives on the main graph. */
export const PANEL_KEYS = [
  'series', 'y_label', 'y_min', 'y_max', 'y_tick_step', 'hidden_y_ticks', 'height_cm',
  'x_label_offset', 'y_label_offset', 'texts', 'guides', 'hide_y_numbers', 'label_off',
] as const;

export const panelCount = (c: GraphConfig) => 1 + (c.linked?.length ?? 0);

/** Effective config of panel i (0 = main graph). */
export function getPanel(c: GraphConfig, i: number): GraphConfig {
  if (i <= 0 || !c.linked || !c.linked[i - 1]) return c;
  const p = c.linked[i - 1];
  const out: GraphConfig = { ...c, linked: undefined, id: p.id };
  for (const k of PANEL_KEYS) (out as unknown as Record<string, unknown>)[k] = (p as unknown as Record<string, unknown>)[k];
  return out;
}

/** Write an effective panel config back: panel keys go to the panel, the rest to the main graph. */
export function putPanel(c: GraphConfig, i: number, pc: GraphConfig): GraphConfig {
  if (i <= 0 || !c.linked || !c.linked[i - 1]) return { ...pc, linked: c.linked };
  const panel: LinkedPanel = { ...c.linked[i - 1] };
  for (const k of PANEL_KEYS) (panel as unknown as Record<string, unknown>)[k] = (pc as unknown as Record<string, unknown>)[k];
  const main: GraphConfig = { ...c };
  const keys = new Set([...Object.keys(pc), ...Object.keys(c)]);
  for (const k of keys) {
    if (k === 'linked' || k === 'id' || (PANEL_KEYS as readonly string[]).includes(k)) continue;
    const v = (pc as unknown as Record<string, unknown>)[k];
    if (v !== (c as unknown as Record<string, unknown>)[k]) (main as unknown as Record<string, unknown>)[k] = v;
  }
  main.linked = c.linked.map((q, j) => (j === i - 1 ? panel : q));
  return main;
}

export function panelIndexOfSeries(c: GraphConfig, sid: string): number {
  if (c.series.some(s => s.id === sid)) return 0;
  const j = (c.linked ?? []).findIndex(p => p.series.some(s => s.id === sid));
  return j < 0 ? -1 : j + 1;
}

const allSeries = (c: GraphConfig): Series[] => [...c.series, ...(c.linked ?? []).flatMap(p => p.series)];

/** Fit y of panel i to its own data and the shared x axis to the data of all panels. */
export function fitPartial(c: GraphConfig, i: number): Partial<GraphConfig> {
  const y = autoFitAxes(getPanel(c, i).series);
  const x = autoFitAxes(allSeries(c));
  const out: Partial<GraphConfig> = {};
  if (x.x_min !== undefined) { out.x_min = x.x_min; out.x_max = x.x_max; }
  if (y.y_min !== undefined) { out.y_min = y.y_min; out.y_max = y.y_max; }
  return out;
}

export function updatePanelSeries(c: GraphConfig, i: number, fn: (s: Series[]) => Series[], fit: boolean): GraphConfig {
  const pc = getPanel(c, i);
  let next = putPanel(c, i, { ...pc, series: fn(pc.series) });
  if (fit) next = putPanel(next, i, { ...getPanel(next, i), ...fitPartial(next, i) });
  return next;
}

export function optimizePanel(c: GraphConfig, i: number): GraphConfig {
  const y = optimizeAxes(getPanel(c, i).series);
  const x = optimizeAxes(allSeries(c));
  const patch: Partial<GraphConfig> = { x_tick_step: undefined, y_tick_step: undefined };
  if (x.x_min !== undefined) { patch.x_min = x.x_min; patch.x_max = x.x_max; }
  if (y.y_min !== undefined) { patch.y_min = y.y_min; patch.y_max = y.y_max; }
  return putPanel(c, i, { ...getPanel(c, i), ...patch });
}

export function addLinked(c: GraphConfig): { config: GraphConfig; seriesId: string } {
  const seriesId = crypto.randomUUID();
  const last = c.linked?.[c.linked.length - 1];
  const panel: LinkedPanel = {
    id: crypto.randomUUID(),
    series: [{ id: seriesId, name: 'Serija 1', color: SERIES_COLORS[1], smooth: false, data_points: [] }],
    y_label: 'Y os',
    y_min: 0, y_max: 10,
    height_cm: last?.height_cm ?? c.height_cm,
  };
  return { config: { ...c, linked: [...(c.linked ?? []), panel] }, seriesId };
}

export function removeLinked(c: GraphConfig, panelId: string): GraphConfig {
  const rest = (c.linked ?? []).filter(p => p.id !== panelId);
  return { ...c, linked: rest.length ? rest : undefined };
}
