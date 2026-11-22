import type { Metadata } from 'next';
import { Antonio, Inter } from 'next/font/google';
import { Providers } from '@/components/providers';
import './globals.css';

// Favorit (comercial) → Inter, el sustituto que indica DESIGN.md
const favorit = Inter({ subsets: ['latin'], weight: ['300', '400', '700'], variable: '--font-favorit' });
// Foggy (comercial) → Antonio Bold, solo para titulares display
const foggy = Antonio({ subsets: ['latin'], weight: ['700'], variable: '--font-foggy' });

export const metadata: Metadata = {
  title: 'Taskmaster · Gestión ágil',
  description: 'Gestión de proyectos Scrum/Kanban con automatización de flujos de trabajo.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX" className={`${favorit.variable} ${foggy.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
