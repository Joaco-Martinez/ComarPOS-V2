import type { Metadata } from 'next';

// page.tsx es 'use client' y no puede exportar metadata: el canonical propio
// va acá para que no herede el de la home.
export const metadata: Metadata = {
  title: 'Probá gratis 7 días',
  description: 'Creá tu cuenta de ComarPOS y probá punto de venta, facturación AFIP y stock 7 días gratis, sin tarjeta.',
  alternates: { canonical: '/prueba-gratis' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
