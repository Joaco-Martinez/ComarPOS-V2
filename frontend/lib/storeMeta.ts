// Datos publicos de una tienda online para armar la vista previa del link
// (WhatsApp, Instagram, Facebook...): se piden del lado del servidor porque
// esos bots no ejecutan JavaScript - con la pagina armada solo en el
// navegador, todos los links mostraban la imagen generica de ComarPOS.

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

export type StoreMeta = {
  storeName: string;
  description: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  accentColor: string | null;
};

export async function getStoreMeta(tenantSlug: string): Promise<StoreMeta | null> {
  try {
    const res = await fetch(`${API_URL}/tienda/${encodeURIComponent(tenantSlug)}/store`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const c = data?.content;
    if (!c || data?.storeUnavailable || !c.storeName) return null;
    return {
      storeName: String(c.storeName),
      description: c.description ?? null,
      logoUrl: c.logoUrl ?? null,
      bannerUrl: c.bannerUrl ?? null,
      accentColor: c.accentColor ?? null,
    };
  } catch {
    return null;
  }
}

// Los logos viven en Cloudinary: se piden convertidos a PNG (el generador de
// imagenes no lee WebP/AVIF) y con un tamano acotado.
export function pngImageUrl(url: string, maxPx = 800): string {
  if (/res\.cloudinary\.com\/.+\/image\/upload\//.test(url)) {
    return url.replace('/image/upload/', `/image/upload/f_png,c_limit,w_${maxPx},h_${maxPx}/`);
  }
  return url;
}
