'use client';

import { useEffect, useRef, useState } from 'react';

// Boton "Continuar con Google" (Google Identity Services). Devuelve el ID
// token (credential) por onCredential; el backend lo verifica
// (backend/src/services/googleAuth.service.ts). Sin
// NEXT_PUBLIC_GOOGLE_CLIENT_ID no renderiza nada, asi el login con
// email/contraseña sigue igual en entornos donde no se configuro.

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';
const GSI_SRC = 'https://accounts.google.com/gsi/client';

type GoogleId = {
  initialize: (opts: Record<string, unknown>) => void;
  renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
};

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
  }
}

let gsiPromise: Promise<void> | null = null;
function loadGsi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('ssr'));
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gsiPromise) return gsiPromise;
  gsiPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GSI_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiPromise = null;
      reject(new Error('No se pudo cargar Google'));
    };
    document.head.appendChild(script);
  });
  return gsiPromise;
}

export const isGoogleSignInEnabled = Boolean(GOOGLE_CLIENT_ID);

export default function GoogleSignInButton({
  onCredential,
  text = 'continue_with',
  disabled = false,
}: {
  onCredential: (credential: string) => void;
  text?: 'signin_with' | 'signup_with' | 'continue_with';
  disabled?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const callbackRef = useRef(onCredential);
  const [failed, setFailed] = useState(false);

  callbackRef.current = onCredential;

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let cancelled = false;

    loadGsi()
      .then(() => {
        const gid = window.google?.accounts?.id;
        const el = containerRef.current;
        if (cancelled || !gid || !el) return;
        gid.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (resp: { credential?: string }) => {
            if (resp?.credential) callbackRef.current(resp.credential);
          },
          ux_mode: 'popup',
          locale: 'es',
        });
        const isLight = document.documentElement.classList.contains('light') || Boolean(el.closest('.login-root'));
        gid.renderButton(el, {
          type: 'standard',
          theme: isLight ? 'outline' : 'filled_black',
          size: 'large',
          text,
          shape: 'rectangular',
          logo_alignment: 'center',
          width: Math.min(el.offsetWidth || 344, 400),
          locale: 'es',
        });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [text]);

  if (!GOOGLE_CLIENT_ID || failed) return null;

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        minHeight: 44,
        display: 'flex',
        justifyContent: 'center',
        opacity: disabled ? 0.5 : 1,
        pointerEvents: disabled ? 'none' : 'auto',
      }}
    />
  );
}

/** Lee nombre/email del ID token de Google solo para mostrarlos (el backend es quien lo valida). */
export function decodeGoogleCredential(credential: string): { email?: string; name?: string } {
  try {
    const payload = credential.split('.')[1];
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const json = decodeURIComponent(
      atob(padded)
        .split('')
        .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
        .join('')
    );
    const data = JSON.parse(json);
    return { email: data.email, name: data.name };
  } catch {
    return {};
  }
}
