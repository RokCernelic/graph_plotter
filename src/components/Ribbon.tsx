'use client';

import React from 'react';

// Ribbon building blocks in the style of the SolidCraft / Fusion toolbar:
// tab pills on top, groups of icon-over-label buttons, group name underneath.

export function Ribbon({ children }: { children: React.ReactNode }) {
  return (
    <div className="ribbon no-print">
      <div className="ribbon-body">{children}</div>
    </div>
  );
}

export function RibbonGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="ribbon-group">
      <div className="ribbon-items">{children}</div>
      <div className="ribbon-group-label">{label}</div>
    </div>
  );
}

export function RibbonButton({ icon, label, onClick, active, disabled, title, accent }: {
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  title?: string;
  accent?: boolean;
}) {
  return (
    <button className={`rbtn${active ? ' on' : ''}${accent ? ' accent' : ''}`} onClick={onClick} disabled={disabled} title={title ?? label}>
      <span className="rbtn-icon">{icon}</span>
      <span className="rbtn-label">{label}</span>
    </button>
  );
}

export function RibbonDropdown({ icon, label, title, disabled, items }: {
  icon: React.ReactNode;
  label: string;
  title?: string;
  disabled?: boolean;
  items: Array<{ label: string; checked?: boolean; onSelect: () => void } | '-'>;
}) {
  const [pos, setPos] = React.useState<{ x: number; y: number } | null>(null);
  React.useEffect(() => {
    if (!pos) return;
    const off = () => setPos(null);
    const t = setTimeout(() => window.addEventListener('pointerdown', off, true), 0);
    return () => { clearTimeout(t); window.removeEventListener('pointerdown', off, true); };
  }, [pos]);
  return (
    <>
      <button className="rbtn dd" disabled={disabled} title={title ?? label}
        onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setPos({ x: r.left, y: r.bottom + 2 }); }}>
        <span className="rbtn-icon">{icon}</span>
        <span className="rbtn-label">{label}</span>
      </button>
      {pos && (
        <div className="rmenu" style={{ left: pos.x, top: pos.y }} onPointerDown={e => e.stopPropagation()}>
          {items.map((it, i) => it === '-'
            ? <hr key={i} />
            : <button key={i} className={it.checked ? 'chk' : undefined} onClick={() => { setPos(null); it.onSelect(); }}>{it.label}</button>)}
        </div>
      )}
    </>
  );
}

const I = ({ children }: { children: React.ReactNode }) => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
);

export const Icons = {
  save: <I><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" /><polyline points="17,21 17,13 7,13 7,21" /><polyline points="7,3 7,8 15,8" /></I>,
  open: <I><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></I>,
  zoomOut: <I><circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16" y2="16" /><line x1="8" y1="11" x2="14" y2="11" /></I>,
  zoomIn: <I><circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16" y2="16" /><line x1="8" y1="11" x2="14" y2="11" /><line x1="11" y1="8" x2="11" y2="14" /></I>,
  home: <I><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /></I>,
  undo: <I><polyline points="9,14 4,9 9,4" /><path d="M20 20v-7a4 4 0 0 0-4-4H4" /></I>,
  redo: <I><polyline points="15,14 20,9 15,4" /><path d="M4 20v-7a4 4 0 0 1 4-4h12" /></I>,
  print: <I><polyline points="6,9 6,2 18,2 18,9" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect x="6" y="14" width="12" height="8" /></I>,
  download: <I><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7,10 12,15 17,10" /><line x1="12" y1="15" x2="12" y2="3" /></I>,
  copy: <I><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></I>,
  text: <I><polyline points="4,7 4,4 20,4 20,7" /><line x1="9" y1="20" x2="15" y2="20" /><line x1="12" y1="4" x2="12" y2="20" /></I>,
  series: <I><polyline points="3,17 9,11 13,15 21,6" /><line x1="18" y1="3" x2="18" y2="9" /><line x1="15" y1="6" x2="21" y2="6" /></I>,
  gridBoth: <I><rect x="3" y="3" width="18" height="18" /><line x1="9" y1="3" x2="9" y2="21" /><line x1="15" y1="3" x2="15" y2="21" /><line x1="3" y1="9" x2="21" y2="9" /><line x1="3" y1="15" x2="21" y2="15" /></I>,
  gridV: <I><rect x="3" y="3" width="18" height="18" /><line x1="9" y1="3" x2="9" y2="21" /><line x1="15" y1="3" x2="15" y2="21" /></I>,
  gridH: <I><rect x="3" y="3" width="18" height="18" /><line x1="3" y1="9" x2="21" y2="9" /><line x1="3" y1="15" x2="21" y2="15" /></I>,
  gridNone: <I><rect x="3" y="3" width="18" height="18" strokeDasharray="2 3" /></I>,
  size: <I><rect x="4" y="4" width="16" height="16" rx="1" /><polyline points="15,20 20,20 20,15" /></I>,
  noNumX: <I><line x1="3" y1="18" x2="21" y2="18" /><polyline points="18,15 21,18 18,21" /><line x1="7" y1="14" x2="7" y2="18" /><line x1="12" y1="14" x2="12" y2="18" /><line x1="17" y1="14" x2="17" y2="18" /><line x1="3" y1="4" x2="21" y2="12" stroke="#f87171" /></I>,
  noNumY: <I><line x1="6" y1="21" x2="6" y2="3" /><polyline points="3,6 6,3 9,6" /><line x1="6" y1="8" x2="10" y2="8" /><line x1="6" y1="13" x2="10" y2="13" /><line x1="6" y1="18" x2="10" y2="18" /><line x1="12" y1="4" x2="20" y2="20" stroke="#f87171" /></I>,
  fit: <I><polyline points="4,9 4,4 9,4" /><polyline points="20,9 20,4 15,4" /><polyline points="4,15 4,20 9,20" /><polyline points="20,15 20,20 15,20" /><rect x="9" y="9" width="6" height="6" /></I>,
  clear: <I><polyline points="3,6 5,6 21,6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6M14 11v6" /><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></I>,
  demo: <I><polygon points="6,4 20,12 6,20" /></I>,
  tasks: <I><line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><circle cx="4" cy="6" r="1" /><circle cx="4" cy="12" r="1" /><circle cx="4" cy="18" r="1" /></I>,
  angles: <I><path d="M4 20L20 20" /><path d="M4 20L16 6" /><path d="M10 20a6 6 0 0 0-1.5-4" /></I>,
  eyeOff: <I><path d="M17.9 17.9A10 10 0 0 1 12 20C5 20 1 12 1 12a18 18 0 0 1 5-5.9" /><path d="M9.9 4.2A9 9 0 0 1 12 4c7 0 11 8 11 8a18 18 0 0 1-2.2 3.2" /><line x1="1" y1="1" x2="23" y2="23" /></I>,
  snap: <I><circle cx="6" cy="6" r="1.5" /><circle cx="12" cy="6" r="1.5" /><circle cx="18" cy="6" r="1.5" /><circle cx="6" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" fill="currentColor" /><circle cx="18" cy="12" r="1.5" /><circle cx="6" cy="18" r="1.5" /><circle cx="12" cy="18" r="1.5" /><circle cx="18" cy="18" r="1.5" /></I>,
  eye: <I><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z" /><circle cx="12" cy="12" r="3" /></I>,
  rainbow: <I><path d="M3 18a9 9 0 0 1 18 0" /><path d="M7 18a5 5 0 0 1 10 0" /></I>,
  paper: <I><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><polyline points="14,3 14,9 20,9" /></I>,
};
