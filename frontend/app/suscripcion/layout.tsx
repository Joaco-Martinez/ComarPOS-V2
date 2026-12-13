import type { Metadata } from 'next';

// page.tsx es 'use client' y no puede exportar metadata: el canonical propio
// va acá para que no herede el de la home.
export const metadata: Metadata = {
  title: 'Suscripción',
  description: 'Elegí y pagá tu plan de ComarPOS.',
  alternates: { canonical: '/suscripcion' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
