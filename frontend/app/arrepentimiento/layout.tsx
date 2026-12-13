import type { Metadata } from 'next';

// page.tsx es 'use client' y no puede exportar metadata: el canonical propio
// va acá para que no herede el de la home.
export const metadata: Metadata = {
  title: 'Botón de Arrepentimiento',
  description: 'Cómo cancelar tu suscripción a ComarPOS (Resolución 424/2020).',
  alternates: { canonical: '/arrepentimiento' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
