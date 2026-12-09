import type { Metadata } from 'next';
import '../globals.css';

export const metadata: Metadata = {
  title: 'Grafikograf',
  description: 'Interaktivni pripomoček za ustvarjanje grafov za domače naloge iz fizike',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sl" suppressHydrationWarning>
      <head>
        <link rel="stylesheet" href="/theme.css" />
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.dataset.theme=localStorage.getItem('app-theme')||'dark';" }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
