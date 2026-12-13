import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { Analytics } from '@vercel/analytics/next';
import { Toaster } from 'react-hot-toast';
import PwaRegister from '@/components/PwaRegister';
import KeyboardInsetWatcher from '@/components/KeyboardInsetWatcher';
import GoogleAnalytics from '@/components/GoogleAnalytics';
import CookieBanner from '@/components/CookieBanner';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap' });

const SITE_URL = 'https://www.comarpos.com';
const SITE_DESCRIPTION = 'Punto de venta, facturación electrónica AFIP, stock, caja y reportes en un solo sistema. Para kioscos, veterinarias, ferreterías y cualquier otro rubro.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'ComarPOS — Sistema de gestión para comercios', template: '%s | ComarPOS' },
  description: SITE_DESCRIPTION,
  keywords: [
    'sistema de gestión', 'punto de venta', 'software POS Argentina', 'facturación electrónica AFIP',
    'facturación ARCA', 'control de stock', 'ERP para comercios', 'sistema para kiosco',
    'sistema para veterinaria', 'sistema para ferretería',
  ],
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'ComarPOS',
  },
  robots: { index: true, follow: true },
  // Sin `alternates.canonical` acá a propósito: Next hereda la metadata del
  // layout en toda página que no defina la suya, y un canonical '/' en el
  // root hacía que /terminos, /prueba-gratis, etc. le dijeran a Google "soy
  // un duplicado de la home" (Search Console: "Página alternativa con
  // etiqueta canónica adecuada"). Cada página indexable declara el suyo.
  openGraph: {
    type: 'website',
    locale: 'es_AR',
    url: SITE_URL,
    siteName: 'ComarPOS',
    title: 'ComarPOS — Sistema de gestión para comercios',
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ComarPOS — Sistema de gestión para comercios',
    description: SITE_DESCRIPTION,
  },
  // Opt-in: sin estos env vars no se emite el meta tag (no hay nada que
  // verificar todavia). Se cargan desde Google Search Console / Bing
  // Webmaster Tools una vez que el dominio este en produccion.
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
    other: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION
      ? { 'msvalidate.01': process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION }
      : undefined,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0C0F14',
};

// contactPoint/address con los mismos datos que ya son publicos en
// /contact, /about y el footer del sitio (components/landing/siteConfig.ts,
// components/landing/SiteFooter.tsx) -- no hay nada nuevo acá, solo se
// estructura como datos para que los agentes puedan verificarlo sin tener
// que parsear el footer.
const ORG_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'ComarPOS',
  url: SITE_URL,
  logo: `${SITE_URL}/brand/isologo.png`,
  description: SITE_DESCRIPTION,
  email: 'info.comarpos@gmail.com',
  contactPoint: {
    '@type': 'ContactPoint',
    contactType: 'customer support',
    email: 'info.comarpos@gmail.com',
    telephone: '+54-9-3546-541413',
    areaServed: 'AR',
    availableLanguage: ['es'],
  },
  address: {
    '@type': 'PostalAddress',
    addressLocality: 'Córdoba',
    addressCountry: 'AR',
  },
};

const WEBSITE_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'ComarPOS',
  url: SITE_URL,
  inLanguage: 'es-AR',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR" className={`${inter.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `(function(){try{var t=localStorage.getItem('comarpos-theme');if(t==='light')document.documentElement.classList.add('light');}catch(e){}})();` }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ORG_JSON_LD) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(WEBSITE_JSON_LD) }} />
      </head>
      <body>
        {children}
        <PwaRegister />
        <KeyboardInsetWatcher />
        <GoogleAnalytics />
        <Analytics />
        <CookieBanner />
        {/* z-index al maximo entero seguro a proposito: tiene que ganarle
            siempre a .modal-overlay (hasta 2147483021, ver globals.css y
            ClientFormModal.tsx) para que un toast disparado con un modal
            abierto (ej. error de un formulario) se vea.
            top-right (no bottom-right) porque en mobile el toast se pintaba
            justo sobre la bottom-nav y el carrito del POS -- arriba a la
            derecha no choca con nada fijo. El offset de "top" deja lugar al
            app-header (56px + 14px de aire, mismo criterio que el toast
            local de POS en pos/page.tsx) mas el safe-area del notch. */}
        <Toaster
          position="top-right"
          containerStyle={{ zIndex: 2147483647, top: 'calc(70px + env(safe-area-inset-top, 0px))' }}
          toastOptions={{
            duration: 3500,
            style: {
              background: 'var(--surface2)',
              color: 'var(--text)',
              border: '1px solid var(--border2)',
              borderRadius: 8,
              padding: '10px 14px',
              fontSize: 13,
              fontFamily: 'var(--sans)',
              boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
            },
            success: { iconTheme: { primary: 'var(--success)', secondary: 'var(--surface2)' } },
            error: { iconTheme: { primary: 'var(--danger)', secondary: 'var(--surface2)' } },
          }}
        />
      </body>
    </html>
  );
}
