'use client';

import React from 'react';

export interface HomeDoc { id: string; type: 'graf' | 'optika' | 'vektorji'; title: string }

// Podappi: dodaj novega tu (npr. { title, desc, icon, onClick }), prikazal se bo na začetni strani.
export default function HomePage({ docs, onOpen, onNew }: {
  docs: HomeDoc[];
  onOpen: (id: string) => void;
  onNew: (type: 'graf' | 'optika' | 'vektorji') => void;
}) {
  const apps = [
    {
      type: 'graf' as const,
      title: 'Grafi',
      desc: 'Risanje grafov za pouk fizike: točke, trendne črte, osi, mreža. Izvoz kot slika.',
      icon: <polyline points="3,17 9,11 13,15 21,6" />,
    },
    {
      type: 'optika' as const,
      title: 'Optika',
      desc: 'Simulator odboja, loma in preslikav z lečami. Narišeš žarke, zrcala, leče in izvoziš sliko.',
      icon: <><circle cx="5" cy="12" r="2" /><path d="M9 12h12" /><path d="M16 7l5 5-5 5" /></>,
    },
    {
      type: 'vektorji' as const,
      title: 'Vektorji',
      desc: 'Risanje in seštevanje vektorjev (sile, hitrosti): glava–rep, paralelogram, komponente.',
      icon: <><line x1="4" y1="20" x2="19" y2="5" /><polyline points="10,5 19,5 19,14" /></>,
    },
  ];
  return (
    <main style={{ flex: 1, overflow: 'auto', padding: '40px 32px' }}>
      <div style={{ maxWidth: 920, margin: '0 auto' }}>
        <h1 style={{ fontSize: 26, fontWeight: 600, color: 'var(--ink)', marginBottom: 4 }}>Grafikograf</h1>
        <p style={{ color: 'var(--muted)', marginBottom: 28 }}>Pripomočki za pouk fizike. Izberi, kaj želiš narediti.</p>

        <p className="section-label">Začni nov dokument</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14, marginBottom: 32 }}>
          {apps.map(a => (
            <button key={a.type} onClick={() => onNew(a.type)} className="home-card">
              <span className="home-card-icon">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{a.icon}</svg>
              </span>
              <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)' }}>{a.title}</span>
              <span style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.45 }}>{a.desc}</span>
              <span style={{ fontSize: 12, color: 'var(--forest-lt)', marginTop: 4 }}>+ Nov dokument</span>
            </button>
          ))}
          <div className="home-card" style={{ borderStyle: 'dashed', cursor: 'default', opacity: 0.7 }}>
            <span className="home-card-icon" style={{ color: 'var(--muted)' }}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
            </span>
            <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)' }}>Kmalu več</span>
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>Tu bodo še drugi pripomočki.</span>
          </div>
        </div>

        <p className="section-label">Odprti dokumenti</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {docs.map(d => (
            <button key={d.id} onClick={() => onOpen(d.id)} className="btn btn-secondary" style={{ justifyContent: 'flex-start', padding: '10px 14px' }}>
              <span style={{ color: 'var(--forest-lt)', display: 'flex' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  {apps.find(a => a.type === d.type)?.icon}
                </svg>
              </span>
              {d.title}
              <span style={{ color: 'var(--muted)', marginLeft: 'auto', fontSize: 12 }}>{d.type === 'graf' ? 'Graf' : d.type === 'optika' ? 'Risba' : 'Vektorji'}</span>
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}
