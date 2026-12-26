import type { Metadata, Viewport } from 'next';
import './globals.css';
export const metadata: Metadata = {
  title: 'PlayZone | Entretenimiento digital',
  description: 'Plataforma de juegos gratuitos con fichas virtuales sin valor monetario.',
  applicationName: 'PlayZone',
};
export const viewport: Viewport = { themeColor: '#080d19' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="es"><body>{children}</body></html>; }
