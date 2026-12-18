import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'Entretenimiento | Sandbox', description: 'Plataforma de juegos con créditos virtuales de prueba.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="es"><body>{children}</body></html>; }
