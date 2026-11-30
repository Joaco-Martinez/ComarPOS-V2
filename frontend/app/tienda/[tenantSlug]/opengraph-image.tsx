import { ImageResponse } from 'next/og';
import { getStoreMeta, pngImageUrl } from '@/lib/storeMeta';

// Imagen que muestran WhatsApp / redes al compartir el link de la tienda:
// el logo del negocio y su nombre. Aplica tambien a las paginas internas
// (productos, carrito...). Sin logo se usa la inicial con el color de la
// tienda.

export const alt = 'Tienda online';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

async function loadLogo(url: string): Promise<string | null> {
  try {
    const res = await fetch(pngImageUrl(url), { signal: AbortSignal.timeout(5000), next: { revalidate: 3600 } });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    if (!/image\/(png|jpe?g|gif)/.test(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return `data:${type.split(';')[0]};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

export default async function Image({ params }: { params: Promise<{ tenantSlug: string }> }) {
  const { tenantSlug } = await params;
  const store = await getStoreMeta(tenantSlug);
  const name = store?.storeName ?? 'Tienda online';
  const accent = store?.accentColor && /^#[0-9a-fA-F]{6}$/.test(store.accentColor) ? store.accentColor : '#0D59E7';
  const logo = store?.logoUrl ? await loadLogo(store.logoUrl) : null;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%', height: '100%', display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', background: '#FFFFFF',
          fontFamily: 'sans-serif', position: 'relative',
        }}
      >
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 14, background: accent, display: 'flex' }} />
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" width={640} height={380} style={{ objectFit: 'contain' }} />
        ) : (
          <div
            style={{
              width: 260, height: 260, borderRadius: 130, background: accent, color: '#FFFFFF',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 140, fontWeight: 800,
            }}
          >
            {name.trim().charAt(0).toUpperCase() || 'T'}
          </div>
        )}
        <div
          style={{
            display: 'flex', marginTop: 36, fontSize: 56, fontWeight: 800, color: '#172033',
            maxWidth: 1080, textAlign: 'center', lineHeight: 1.15,
          }}
        >
          {name.length > 48 ? `${name.slice(0, 47)}…` : name}
        </div>
      </div>
    ),
    { ...size }
  );
}
