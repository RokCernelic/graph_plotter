'use client';

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { GraphConfig, Series, SERIES_COLORS, DEFAULT_GRAPH_CONFIG } from '@/types';
import DataTable from '@/components/DataTable';
import Controls from '@/components/Controls';
import GraphPreview from '@/components/GraphPreview';
import AiGraph from '@/components/AiGraph';
import { Ribbon, RibbonGroup, RibbonButton, Icons } from '@/components/Ribbon';
import { composeSvg, svgToPng, downloadPng } from '@/utils/svgGenerator';
import { getSavedGraphs, saveGraph, deleteGraph, getGraphNames } from '@/utils/storage';
import { optimizeAxes, autoFitAxes, getGridMode, hideXNumbers, hideYNumbers } from '@/utils/graphCalculations';
import type { GridMode, PageSize } from '@/types';
import { getPanel, putPanel, panelCount, panelIndexOfSeries, updatePanelSeries, optimizePanel, addLinked, removeLinked } from '@/utils/panels';
import { getPage, PAGE_SIZES } from '@/utils/page';

export default function GraphDoc({ docId, visible }: { docId: string; visible: boolean }) {
  const [config, setConfigState] = useState<GraphConfig>(DEFAULT_GRAPH_CONFIG);
  const [activeSeries, setActiveSeries] = useState<string>(DEFAULT_GRAPH_CONFIG.series[0].id);

  // ── Undo / redo ──────────────────────────────────────────────────────────
  // Changes arriving within 500 ms of each other (typing, dragging) form one undo step.
  const configRef = useRef<GraphConfig>(DEFAULT_GRAPH_CONFIG);
  const past = useRef<GraphConfig[]>([]);
  const future = useRef<GraphConfig[]>([]);
  const lastChange = useRef(0);
  const [flags, setFlags] = useState({ undo: false, redo: false });
  const syncFlags = () => setFlags({ undo: past.current.length > 0, redo: future.current.length > 0 });

  const setConfig = useCallback((u: GraphConfig | ((prev: GraphConfig) => GraphConfig)) => {
    const prev = configRef.current;
    const next = typeof u === 'function' ? u(prev) : u;
    if (next === prev) return;
    const now = Date.now();
    if (now - lastChange.current > 500) {
      past.current.push(prev);
      if (past.current.length > 100) past.current.shift();
    }
    lastChange.current = now;
    future.current = [];
    configRef.current = next;
    setConfigState(next);
    setFlags({ undo: past.current.length > 0, redo: false });
  }, []);

  const restore = useCallback((target: GraphConfig) => {
    configRef.current = target;
    lastChange.current = 0;
    setConfigState(target);
    setActiveSeries(cur => target.series.some(x => x.id === cur) ? cur : target.series[0].id);
    syncFlags();
  }, []);

  const undo = useCallback(() => {
    const target = past.current.pop();
    if (!target) return;
    future.current.push(configRef.current);
    restore(target);
  }, [restore]);

  const redo = useCallback(() => {
    const target = future.current.pop();
    if (!target) return;
    past.current.push(configRef.current);
    restore(target);
  }, [restore]);

  // ── Autosave: restore last session on load, save on every change ────────
  const AUTOSAVE_KEY = docId === 'graf-main' ? 'grafikograf_autosave' : `grafikograf_autosave_${docId}`;
  const [restored, setRestored] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [textMode, setTextMode] = useState(false);
  const [saveState, setSaveState] = useState(false);
  const [openDlg, setOpenDlg] = useState(false);
  const [savedNames, setSavedNames] = useState<string[]>([]);
  const [sideW, setSideW] = useState(280);
  useEffect(() => {
    const w = parseInt(localStorage.getItem('app-panel-w-graf') || '280', 10);
    if (w >= 200 && w <= 600) setSideW(w);
  }, []);
  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const left = el.parentElement!.getBoundingClientRect().left;
    let cur = sideW;
    const move = (ev: PointerEvent) => { cur = Math.max(200, Math.min(600, ev.clientX - left)); setSideW(cur); };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      localStorage.setItem('app-panel-w-graf', String(cur));
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  };
  const handleSave = () => {
    const name = (prompt('Ime grafa:', config.name ?? '') ?? '').trim();
    if (!name) return;
    saveGraph(name, config);
    handleUpdateConfig({ name });
    setSaveState(true);
    setTimeout(() => setSaveState(false), 2500);
  };
  const handleOpenList = () => { setSavedNames(getGraphNames()); setOpenDlg(true); };
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copyGraph = async () => {
    try {
      // the promise goes straight into ClipboardItem so Safari still treats this as a user click
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': svgToPng(composeSvg(config, true), 3) })]);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
    setTimeout(() => setCopyState('idle'), 2500);
  };

  useEffect(() => {
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as { config?: GraphConfig; activeSeries?: string };
        if (saved.config && Array.isArray(saved.config.series) && saved.config.series.length > 0) {
          configRef.current = saved.config;
          setConfigState(saved.config);
          const ids = saved.config.series.map(x => x.id);
          setActiveSeries(saved.activeSeries && ids.includes(saved.activeSeries) ? saved.activeSeries : ids[0]);
        }
      }
    } catch { /* corrupt or unavailable storage: start fresh */ }
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored) return;
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ config, activeSeries }));
    } catch { /* storage full or blocked */ }
  }, [config, activeSeries, restored]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!visible || !(e.metaKey || e.ctrlKey)) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [undo, redo, visible]);

  // ── Panels: 0 = main graph, 1.. = linked graphs below (x axis shared) ────
  const [selPanel, setSelPanel] = useState(0);
  const sel = Math.min(selPanel, panelCount(config) - 1);
  const selCfg = getPanel(config, sel);

  const handleUpdatePanel = useCallback((i: number, updates: Partial<GraphConfig>) => {
    setConfig(prev => putPanel(prev, i, { ...getPanel(prev, i), ...updates }));
  }, [setConfig]);

  const handleSelectPanel = useCallback((i: number) => {
    setSelPanel(i);
    const pc = getPanel(configRef.current, i);
    setActiveSeries(cur => pc.series.some(x => x.id === cur) ? cur : (pc.series[0]?.id ?? cur));
  }, []);

  const handleAddLinked = useCallback(() => {
    const r = addLinked(configRef.current);
    setConfig(r.config);
    setSelPanel(panelCount(r.config) - 1);
    setActiveSeries(r.seriesId);
  }, [setConfig]);

  const handleRemoveLinked = useCallback((panelId: string) => {
    if (!confirm('Odstranim ta graf?')) return;
    setConfig(prev => removeLinked(prev, panelId));
    setSelPanel(0);
    setActiveSeries(configRef.current.series[0].id);
  }, [setConfig]);

  // ── Series management (always inside the panel that owns the series) ─────
  const editSeries = useCallback((seriesId: string, fn: (s: Series[]) => Series[], fit = false) => {
    setConfig(prev => {
      const i = panelIndexOfSeries(prev, seriesId);
      return i < 0 ? prev : updatePanelSeries(prev, i, fn, fit);
    });
  }, [setConfig]);

  const handleAddSeries = useCallback(() => {
    setConfig(prev => {
      const i = Math.min(selPanel, panelCount(prev) - 1);
      const cur = getPanel(prev, i).series;
      const newId = crypto.randomUUID();
      const color = SERIES_COLORS[cur.length % SERIES_COLORS.length];
      setActiveSeries(newId);
      return updatePanelSeries(prev, i, s => [...s, { id: newId, name: `Serija ${cur.length + 1}`, color, smooth: false, data_points: [] }], false);
    });
  }, [setConfig, selPanel]);

  const handleRemoveSeries = useCallback((id: string) => {
    setConfig(prev => {
      const i = panelIndexOfSeries(prev, id);
      if (i < 0 || getPanel(prev, i).series.length <= 1) return prev;
      const rest = getPanel(prev, i).series.filter(s => s.id !== id);
      setActiveSeries(rest[0].id);
      return updatePanelSeries(prev, i, () => rest, true);
    });
  }, [setConfig]);

  const handleUpdateSeriesColor = useCallback((id: string, color: string) => editSeries(id, ss => ss.map(s => s.id === id ? { ...s, color } : s)), [editSeries]);
  const handleUpdateSeriesName = useCallback((id: string, name: string) => editSeries(id, ss => ss.map(s => s.id === id ? { ...s, name } : s)), [editSeries]);
  const handleUpdateSeriesSmooth = useCallback((id: string, smooth: boolean) => editSeries(id, ss => ss.map(s => s.id === id ? { ...s, smooth } : s)), [editSeries]);

  // ── Point management ─────────────────────────────────────────────────────
  const handleAddPoint = useCallback((seriesId: string) =>
    editSeries(seriesId, ss => ss.map(s => s.id === seriesId ? { ...s, data_points: [...s.data_points, { id: crypto.randomUUID(), x: 0, y: 0 }] } : s), true), [editSeries]);

  // A line drawn from an existing point extends that series; a disconnected one starts a new series.
  const handleAddPoints = useCallback((seriesId: string, pts: Array<{ x: number; y: number }>) => {
    setConfig(prev => {
      const i = panelIndexOfSeries(prev, seriesId);
      if (i < 0) return prev;
      const ss = getPanel(prev, i).series;
      const active = ss.find(s => s.id === seriesId);
      const start = pts[0];
      const connected = !active || active.data_points.length === 0 ||
        active.data_points.some(q => q.x === start.x && q.y === start.y);
      if (!connected && ss.length < SERIES_COLORS.length) {
        const newId = crypto.randomUUID();
        setActiveSeries(newId);
        const created: Series = {
          id: newId, name: `Serija ${ss.length + 1}`, color: SERIES_COLORS[ss.length % SERIES_COLORS.length], smooth: false,
          data_points: pts.map(p => ({ id: crypto.randomUUID(), x: p.x, y: p.y })),
        };
        return updatePanelSeries(prev, i, s => [...s, created], false);
      }
      return updatePanelSeries(prev, i, all => all.map(s => {
        if (s.id !== seriesId) return s;
        const next = [...s.data_points];
        for (const p of pts) if (!next.some(q => q.x === p.x && q.y === p.y)) next.push({ id: crypto.randomUUID(), x: p.x, y: p.y });
        return { ...s, data_points: next };
      }), false);
    });
  }, [setConfig]);

  const mapPoint = (seriesId: string, pointId: string, fn: (p: import('@/types').DataPoint) => import('@/types').DataPoint | null) =>
    (ss: Series[]) => ss.map(s => s.id !== seriesId ? s : { ...s, data_points: s.data_points.flatMap(p => { if (p.id !== pointId) return [p]; const r = fn(p); return r ? [r] : []; }) });

  const handleMovePoint = useCallback((seriesId: string, pointId: string, x: number, y: number) =>
    editSeries(seriesId, mapPoint(seriesId, pointId, p => ({ ...p, x, y }))), [editSeries]);
  const handleUpdatePointNames = useCallback((seriesId: string, pointId: string, patch: { x_name?: string; y_name?: string }) =>
    editSeries(seriesId, mapPoint(seriesId, pointId, p => ({ ...p, ...patch }))), [editSeries]);
  const handleDeletePoint = useCallback((seriesId: string, pointId: string) =>
    editSeries(seriesId, mapPoint(seriesId, pointId, () => null)), [editSeries]);
  const handleRemovePoint = useCallback((seriesId: string, pointId: string) =>
    editSeries(seriesId, mapPoint(seriesId, pointId, () => null), true), [editSeries]);
  const handleUpdatePoint = useCallback((seriesId: string, id: string, x: number, y: number) =>
    editSeries(seriesId, mapPoint(seriesId, id, p => ({ ...p, x, y })), true), [editSeries]);

  // ── Config / export ──────────────────────────────────────────────────────
  const handleUpdateConfig = useCallback((updates: Partial<GraphConfig>) => handleUpdatePanel(selPanel, updates), [handleUpdatePanel, selPanel]);

  const handleLoadGraph = useCallback((loaded: GraphConfig) => {
    // Migrate old saved graphs that stored data_points at the top level
    type OldConfig = GraphConfig & { data_points?: Array<{ id: string; x: number; y: number }> };
    const old = loaded as OldConfig;
    let migrated = loaded;
    if (!loaded.series && old.data_points) {
      migrated = {
        ...loaded,
        series: [{
          id: '1', name: 'Serija 1', color: SERIES_COLORS[0], smooth: false,
          data_points: old.data_points,
        }],
      };
    }
    setConfig(migrated);
    setActiveSeries(migrated.series?.[0]?.id ?? '1');
  }, []);

  const handleApplyAi = useCallback((graph: Partial<GraphConfig>) => {
    setConfig(prev => ({ ...prev, ...graph }));
    if (graph.series?.[0]) setActiveSeries(graph.series[0].id);
  }, []);

  const handleExportPng = useCallback(async () => {
    try {
      const blob = await svgToPng(composeSvg(config, true));
      downloadPng(blob, config.name ? `${config.name}.png` : `graf_${new Date().toISOString().split('T')[0]}.png`);
    } catch {
      alert('Napaka pri izvažanju. Prosim poskusite ponovno.');
    }
  }, [config]);

  return (
    <div style={{ display: visible ? 'flex' : 'none', flexDirection: 'column', flex: 1, minHeight: 0, background: 'var(--surface)' }}>

      {(
        <Ribbon>
          <>
              <RibbonGroup label="Vstavi">
                <RibbonButton icon={Icons.series} label="Nova serija" onClick={handleAddSeries} />
                <RibbonButton icon={Icons.text} label="Besedilo" active={textMode} onClick={() => setTextMode(m => !m)} title="Besedilo: klikni na graf, da dodaš besedilo" />
              </RibbonGroup>
              <RibbonGroup label="Uredi">
                <RibbonButton icon={Icons.undo} label="Razveljavi" onClick={undo} disabled={!flags.undo} title="Razveljavi (Ctrl/⌘ + Z)" />
                <RibbonButton icon={Icons.redo} label="Uveljavi" onClick={redo} disabled={!flags.redo} title="Uveljavi (Ctrl/⌘ + Shift + Z)" />
              </RibbonGroup>
              <RibbonGroup label="Datoteka">
                <RibbonButton icon={Icons.save} label={saveState ? 'Shranjeno ✓' : 'Shrani'} onClick={handleSave} />
                <RibbonButton icon={Icons.open} label="Odpri" onClick={handleOpenList} />
                <RibbonButton icon={Icons.copy} label={copyState === 'copied' ? 'Kopirano ✓' : copyState === 'failed' ? 'Ni uspelo' : 'Kopiraj sliko'} onClick={copyGraph} title="Kopiraj sliko v odložišče" />
                <RibbonButton icon={Icons.download} label="Prenesi PNG" onClick={handleExportPng} />
                <RibbonButton icon={Icons.print} label="Natisni" onClick={() => window.print()} />
              </RibbonGroup>
              <RibbonGroup label="Pogled">
                <RibbonButton icon={Icons.zoomOut} label="Pomanjšaj" onClick={() => setZoom(z => Math.max(0.5, z - 0.25))} />
                <div className="rbtn" style={{ cursor: 'default', minWidth: 52 }}>
                  <span className="rbtn-icon" style={{ height: 22, alignItems: 'center', fontSize: 14, color: 'var(--ink)' }}>{Math.round(zoom * 100)} %</span>
                  <span className="rbtn-label">Povečava</span>
                </div>
                <RibbonButton icon={Icons.zoomIn} label="Povečaj" onClick={() => setZoom(z => Math.min(2, z + 0.25))} />
                <RibbonButton icon={Icons.home} label="Ponastavi pogled" onClick={() => setZoom(1)} />
                <RibbonButton icon={Icons.fit} label="Optimiziraj" onClick={() => setConfig(prev => optimizePanel(prev, sel))}
                  disabled={selCfg.series.every(x => x.data_points.length === 0)} title="Prilagodi osi narisanim točkam: skrči prazen prostor" />
              </RibbonGroup>
              <RibbonGroup label="List">
                <RibbonButton icon={Icons.size} label={config.page_hidden ? 'Prikaži list' : 'Skrij list'} active={!config.page_hidden}
                  onClick={() => handleUpdatePanel(0, { page_hidden: !config.page_hidden })} title="Prikaži ali skrij list (A4 …); brez lista se graf prikaže in natisne samostojno" />
                <div className="rbtn" style={{ cursor: 'default', gap: 3 }}>
                  <select value={getPage(config).size} disabled={!!config.page_hidden} title="Velikost lista"
                    onChange={e => handleUpdatePanel(0, { page_size: e.target.value as PageSize, pos_x: undefined, pos_y: undefined })}
                    style={{ fontSize: 12, padding: '2px 4px', minWidth: 62 }}>
                    {PAGE_SIZES.map(sz => <option key={sz} value={sz}>{sz}</option>)}
                  </select>
                  <select value={getPage(config).orient} disabled={!!config.page_hidden} title="Usmerjenost lista"
                    onChange={e => handleUpdatePanel(0, { page_orient: e.target.value as 'portrait' | 'landscape' })}
                    style={{ fontSize: 12, padding: '2px 4px', minWidth: 62 }}>
                    <option value="portrait">Pokončno</option>
                    <option value="landscape">Ležeče</option>
                  </select>
                  <span className="rbtn-label">Format</span>
                </div>
              </RibbonGroup>
              <RibbonGroup label="Mreža">
                {([['both', 'Obe', Icons.gridBoth], ['vertical', 'Navpična', Icons.gridV], ['horizontal', 'Vodoravna', Icons.gridH], ['none', 'Brez', Icons.gridNone]] as [GridMode, string, React.ReactNode][]).map(([m, l, ic]) => (
                  <RibbonButton key={m} icon={ic} label={l} active={getGridMode(selCfg) === m} onClick={() => handleUpdateConfig({ grid_mode: m, hide_grid: false })} />
                ))}
              </RibbonGroup>
              <RibbonGroup label="Velikost">
                {([['8×8', 8, 8], ['10×10', 10, 10], ['12×8', 12, 8], ['15×10', 15, 10]] as [string, number, number][]).map(([l, w, h]) => (
                  <RibbonButton key={l} icon={Icons.size} label={l} active={selCfg.width_cm === w && selCfg.height_cm === h} onClick={() => handleUpdateConfig({ width_cm: w, height_cm: h })} />
                ))}
              </RibbonGroup>
              <RibbonGroup label="Številke na oseh">
                <RibbonButton icon={Icons.noNumX} label="Brez številk X" active={hideXNumbers(selCfg)}
                  onClick={() => handleUpdateConfig({ hide_x_numbers: !hideXNumbers(selCfg), hide_y_numbers: hideYNumbers(selCfg), hide_numbers: undefined })} />
                <RibbonButton icon={Icons.noNumY} label="Brez številk Y" active={hideYNumbers(selCfg)}
                  onClick={() => handleUpdateConfig({ hide_y_numbers: !hideYNumbers(selCfg), hide_x_numbers: hideXNumbers(selCfg), hide_numbers: undefined })} />
              </RibbonGroup>
          </>
        </Ribbon>
      )}

      {/* Body: sidebar + main */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>

        {/* Sidebar */}
        <aside className="sidebar no-print" style={{
          width: sideW,
          flexShrink: 0,
          background: 'var(--canvas)',
          borderRight: '1px solid var(--hairline)',
          overflowY: 'auto',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 0,
        }}>
          <AiGraph onApply={handleApplyAi} />
          <hr className="divider" />
          <Controls config={selCfg} onUpdateConfig={handleUpdateConfig} />
          <hr className="divider" />
          <DataTable
            series={selCfg.series}
            activeSeries={activeSeries}
            onSelectSeries={setActiveSeries}
            onAddSeries={handleAddSeries}
            onRemoveSeries={handleRemoveSeries}
            onUpdateSeriesColor={handleUpdateSeriesColor}
            onUpdateSeriesName={handleUpdateSeriesName}
            onUpdateSeriesSmooth={handleUpdateSeriesSmooth}
            onAddPoint={handleAddPoint}
            onRemovePoint={handleRemovePoint}
            onUpdatePoint={handleUpdatePoint}
            onUpdatePointNames={handleUpdatePointNames}
          />
        </aside>
        <div className="splitter no-print" onPointerDown={startResize} title="Povleci za spremembo širine" />

        {/* Main graph area */}
        <main style={{ flex: 1, overflow: 'auto', padding: 32, display: 'flex', alignItems: 'flex-start', justifyContent: 'center' }}>
          {/* client-only: crop uses measured text widths, which the server cannot reproduce */}
          {restored && <GraphPreview config={config} onUpdatePanel={handleUpdatePanel} selPanel={sel} onSelectPanel={handleSelectPanel} onAddLinked={handleAddLinked} onRemoveLinked={handleRemoveLinked} activeSeries={activeSeries} onAddPoints={handleAddPoints} onMovePoint={handleMovePoint} onDeletePoint={handleDeletePoint} zoom={zoom} textMode={textMode} setTextMode={setTextMode} />}
        </main>
      </div>


      {openDlg && (
        <div className="no-print" onClick={() => setOpenDlg(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div onClick={e => e.stopPropagation()} style={{ width: 380, maxHeight: '70vh', overflow: 'auto', background: 'var(--canvas)', border: '1px solid var(--hairline)', borderRadius: 'var(--r-lg)', boxShadow: 'var(--shadow-md)', padding: 16 }}>
            <p className="section-label">Shranjeni grafi</p>
            {savedNames.length === 0 && <p style={{ color: 'var(--muted)', fontSize: 13 }}>Še ni shranjenih grafov.</p>}
            {savedNames.map(n => (
              <div key={n} style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                <button className="btn btn-secondary" style={{ flex: 1, justifyContent: 'flex-start' }}
                  onClick={() => { const g = getSavedGraphs()[n]; if (g) handleLoadGraph(g); setOpenDlg(false); }}>{n}</button>
                <button className="btn btn-ghost" title="Izbriši" onClick={() => { deleteGraph(n); setSavedNames(getGraphNames()); }}>✕</button>
              </div>
            ))}
            <button className="btn btn-secondary" style={{ marginTop: 8 }} onClick={() => setOpenDlg(false)}>Zapri</button>
          </div>
        </div>
      )}
    </div>
  );
}
