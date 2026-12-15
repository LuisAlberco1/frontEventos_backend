import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AuthProvider } from '../lib/auth';
import Nav from '../components/Nav';
import './globals.css';

export const metadata: Metadata = {
  title: 'Agenda de Eventos',
  description: 'Front de la Evaluación Sumativa 4 · Programación Back End (TI3041)',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>
        <AuthProvider>
          <Nav />
          <main>{children}</main>
        </AuthProvider>
      </body>
    </html>
  );
}
