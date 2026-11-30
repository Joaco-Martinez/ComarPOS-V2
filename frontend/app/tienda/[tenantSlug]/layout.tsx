import type { Metadata } from 'next';
import { getStoreMeta } from '@/lib/storeMeta';
import TiendaShell from './TiendaShell';

// Server component solo para la vista previa del link (titulo, descripcion e
// imagen con el logo del negocio - ver opengraph-image.tsx). Toda la tienda
// sigue siendo client-side en TiendaShell.

type Props = { params: Promise<{ tenantSlug: string }>; children: React.ReactNode };

export async function generateMetadata({ params }: { params: Promise<{ tenantSlug: string }> }): Promise<Metadata> {
  const { tenantSlug } = await params;
  const store = await getStoreMeta(tenantSlug);
  const path = `/tienda/${tenantSlug}`;
  if (!store) {
    return { title: { absolute: 'Tienda online' }, alternates: { canonical: path } };
  }
  const title = store.storeName;
  const description = store.description?.trim() || `Mirá los productos de ${store.storeName} y hacé tu pedido online.`;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'website',
      locale: 'es_AR',
      url: path,
      siteName: store.storeName,
      title,
      description,
    },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default function TiendaLayout({ children }: Props) {
  return <TiendaShell>{children}</TiendaShell>;
}
