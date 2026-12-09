'use client';

import React, { useEffect, useRef, useState } from 'react';
import GraphDoc from '@/components/GraphDoc';
import HomePage from '@/components/HomePage';

type DocType = 'graf' | 'optika' | 'vektorji';
interface Doc { id: string; type: DocType; title: string }

const DOCS_KEY = 'app-docs';
const ACTIVE_KEY = 'app-active-doc';
const DEFAULT_DOCS: Doc[] = [
  { id: 'graf-main', type: 'graf', title: 'Graf 1' },
  { id: 'optika-main', type: 'optika', title: 'Risba 1' },
];

export default function Home() {
  const [docs, setDocs] = useState<Doc[]>(DEFAULT_DOCS);
  const [active, setActive] = useState('graf-main');
  const [opened, setOpened] = useState<string[]>(['graf-main']);
  const [ready, setReady] = useState(false);
  const [home, setHome] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const plusRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const d = JSON.parse(localStorage.getItem(DOCS_KEY) || 'null') as Doc[] | null;
      const list = (Array.isArray(d) && d.length > 0 ? d : DEFAULT_DOCS).map(x => ({ ...x, title: x.title.replace(/^Optika /, 'Risba ') }));
      const a = localStorage.getItem(ACTIVE_KEY);
      const act = a && list.some(x => x.id === a) ? a : list[0].id;
      setDocs(list); setActive(act); setOpened([act]);
    } catch { /* keep defaults */ }
    setTheme(localStorage.getItem('app-theme') === 'light' ? 'light' : 'dark');
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(DOCS_KEY, JSON.stringify(docs));
    localStorage.setItem(ACTIVE_KEY, active);
  }, [docs, active, ready]);

  const sendTheme = (t: string) => {
    document.querySelectorAll('iframe').forEach(f => f.contentWindow?.postMessage({ type: 'theme', theme: t }, '*'));
  };
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('app-theme', theme);
    sendTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (!plusOpen) return;
    const close = (e: MouseEvent) => { if (!plusRef.current?.contains(e.target as Node)) setPlusOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [plusOpen]);

  const select = (id: string) => {
    setHome(false);
    setActive(id);
    setOpened(o => (o.includes(id) ? o : [...o, id]));
  };

  const addDoc = (type: DocType) => {
    const n = docs.filter(d => d.type === type).length + 1;
    const doc: Doc = { id: `${type}-${Date.now().toString(36)}`, type, title: `${({ graf: 'Graf', optika: 'Risba', vektorji: 'Vektorji' } as const)[type]} ${n}` };
    setDocs(d => [...d, doc]);
    select(doc.id);
    setPlusOpen(false);
  };

  const closeDoc = (doc: Doc) => {
    if (docs.length <= 1) return;
    if (!confirm(`Zapri »${doc.title}«? Neshranjene spremembe tega dokumenta bodo izgubljene.`)) return;
    const idx = docs.findIndex(d => d.id === doc.id);
    const rest = docs.filter(d => d.id !== doc.id);
    setDocs(rest);
    setOpened(o => o.filter(x => x !== doc.id));
    if (doc.id !== 'graf-main' && doc.id !== 'optika-main') {
      localStorage.removeItem(`grafikograf_autosave_${doc.id}`);
      localStorage.removeItem(`odboj-svetlobe-stanje-v1-${doc.id}`);
      localStorage.removeItem(`vektorji-stanje-v1-${doc.id}`);
    }
    if (active === doc.id) select(rest[Math.max(0, idx - 1)].id);
  };

  const rename = (doc: Doc) => {
    const t = prompt('Ime dokumenta:', doc.title)?.trim();
    if (t) setDocs(d => d.map(x => (x.id === doc.id ? { ...x, title: t } : x)));
  };

  const typeIcon = (t: DocType) => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {t === 'graf' ? <polyline points="3,17 9,11 13,15 21,6" /> : t === 'optika' ? <><circle cx="5" cy="12" r="2" /><path d="M9 12h12" /><path d="M16 7l5 5-5 5" /></> : <><line x1="4" y1="20" x2="19" y2="5" /><polyline points="10,5 19,5 19,14" /></>}
    </svg>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: 'var(--surface)' }}>
      <header className="no-print" style={{
        background: 'var(--surface)', borderBottom: '1px solid var(--hairline)', padding: '0 14px',
        height: 40, display: 'flex', alignItems: 'flex-end', gap: 14, flexShrink: 0,
      }}>
        <button onClick={() => setHome(true)} title="Začetna stran" aria-label="Začetna stran"
          style={{ display: 'flex', alignItems: 'center', gap: 8, height: '100%', border: 0, background: 'transparent', cursor: 'pointer', padding: 0 }}>
          <div style={{ width: 22, height: 22, borderRadius: 5, background: 'var(--forest)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none">
              <polyline points="1,12 4,7 7,9 10,4 13,6" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--ink)' }}>Grafikograf</span>
        </button>

        <div role="tablist" style={{ display: 'flex', gap: 2, height: 32, alignItems: 'stretch', minWidth: 0, overflowX: 'auto', scrollbarWidth: 'none' }}>
          {docs.map(d => (
            <div key={d.id} role="tab" aria-selected={!home && active === d.id}
              className={`appbar-tab${!home && active === d.id ? ' on' : ''}`}
              style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer', whiteSpace: 'nowrap' }}
              onClick={() => select(d.id)} onDoubleClick={() => rename(d)} title="Dvojni klik: preimenuj">
              {typeIcon(d.type)}
              <span>{d.title}</span>
              {docs.length > 1 && (
                <button aria-label={`Zapri ${d.title}`} onClick={e => { e.stopPropagation(); closeDoc(d); }}
                  style={{ border: 0, background: 'transparent', color: 'var(--muted)', cursor: 'pointer', fontSize: 14, lineHeight: 1, padding: '0 2px' }}>×</button>
              )}
            </div>
          ))}
          <div ref={plusRef} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <button aria-label="Nov dokument" title="Nov graf ali nova risba"
              onClick={() => setPlusOpen(o => !o)}
              style={{ border: 0, background: plusOpen ? 'var(--hover)' : 'transparent', color: 'var(--body)', cursor: 'pointer', width: 28, height: 28, borderRadius: 6, fontSize: 18, lineHeight: 1 }}>+</button>
            {plusOpen && (
              <div style={{
                position: 'absolute', top: 34, left: 0, zIndex: 50, minWidth: 200, padding: 4,
                background: 'var(--canvas)', border: '1px solid var(--hairline)', borderRadius: 'var(--r-md)', boxShadow: 'var(--shadow-md)',
              }}>
                {([['graf', 'Nov graf'], ['optika', 'Nova risba (optika)'], ['vektorji', 'Novi vektorji']] as [DocType, string][]).map(([t, l]) => (
                  <button key={t} onClick={() => addDoc(t)}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', border: 0, background: 'transparent', color: 'var(--body)', padding: '8px 12px', borderRadius: 6, cursor: 'pointer', fontSize: 13 }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'var(--hover)')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                    <span style={{ color: 'var(--forest-lt)', display: 'flex' }}>{typeIcon(t)}</span>{l}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <span style={{ fontSize: 12, color: 'var(--muted)', alignSelf: 'center', marginLeft: 'auto', whiteSpace: 'nowrap' }}>Fizika — razredi 8 in 9</span>
        <button className="btn btn-secondary" style={{ alignSelf: 'center', padding: '4px 10px', fontSize: 12 }}
          onClick={() => setTheme(t => (t === 'dark' ? 'light' : 'dark'))} title="Preklopi med temno in belo temo">
          {theme === 'dark' ? '☀ Bela tema' : '☾ Temna tema'}
        </button>
      </header>

      {ready && home && <HomePage docs={docs} onOpen={select} onNew={addDoc} />}

      {ready && docs.filter(d => opened.includes(d.id)).map(d =>
        d.type === 'graf' ? (
          <GraphDoc key={d.id} docId={d.id} visible={!home && active === d.id} />
        ) : (
          <iframe key={d.id} title={d.title} allow="clipboard-write"
            src={`${d.type === 'vektorji' ? '/vektorji' : '/odboj-svetlobe'}/index.html?doc=${d.id === 'optika-main' ? 'main' : d.id}`}
            onLoad={e => e.currentTarget.contentWindow?.postMessage({ type: 'theme', theme }, '*')}
            style={{ display: !home && active === d.id ? 'block' : 'none', flex: 1, width: '100%', border: 0, minHeight: 0 }} />
        ),
      )}
    </div>
  );
}
