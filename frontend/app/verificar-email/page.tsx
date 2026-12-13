'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import api from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { getLandingHref } from '@/lib/landing';
import { CheckCircle2, MailWarning } from 'lucide-react';

// Destino del link del mail de confirmacion de cuenta (ver
// backend/src/services/emailVerification.service.ts). Confirma el email,
// deja la sesion iniciada y manda al panel (o al checkout de Mercado Pago si
// el alta fue "suscribirme ahora": ?next=checkout).
function VerifyEmailInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { setUser } = useAuthStore();
  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading');
  const [message, setMessage] = useState('');
  const started = useRef(false);

  useEffect(() => {
    // StrictMode monta dos veces en dev: el token es de un solo uso.
    if (started.current) return;
    started.current = true;

    const token = params.get('token') ?? '';
    const next = params.get('next');

    if (!token) {
      setStatus('error');
      setMessage('El link de confirmación está incompleto.');
      return;
    }

    (async () => {
      try {
        const { data } = await api.post('/auth/verify-email', { token });
        const user = data.content ?? data;
        setUser(user);
        setStatus('ok');

        if (next === 'checkout') {
          try {
            const { data: checkoutData } = await api.post('/billing/checkout');
            const initPoint = (checkoutData.content ?? checkoutData)?.initPoint;
            if (!initPoint) throw new Error('sin link de pago');
            window.location.href = initPoint;
          } catch {
            router.replace('/suscripcion');
          }
          return;
        }

        router.replace(await getLandingHref(user));
      } catch (err: any) {
        setStatus('error');
        setMessage(err?.response?.data?.message ?? 'No pudimos confirmar tu email. Probá de nuevo.');
      }
    })();
  }, [params, router, setUser]);

  return (
    <div className="card" style={{ padding: 28, maxWidth: 420, width: '100%', textAlign: 'center' }}>
      {status === 'loading' && (
        <>
          <div className="spinner" style={{ margin: '0 auto 16px' }} />
          <p style={{ fontSize: 14, color: 'var(--text2)' }}>Confirmando tu email…</p>
        </>
      )}
      {status === 'ok' && (
        <>
          <CheckCircle2 size={36} style={{ color: 'var(--success)', margin: '0 auto 12px' }} />
          <h2 style={{ fontSize: 18, fontWeight: 800, marginBottom: 6 }}>¡Email confirmado!</h2>
          <p style={{ fontSize: 13, color: 'var(--text3)' }}>Te estamos llevando a tu cuenta…</p>
        </>
      )}
      {status === 'error' && (
        <>
          <MailWarning size={36} style={{ color: 'var(--danger)', margin: '0 auto 12px' }} />
          <h2 style={{ fontSize: 18, fontWeight: 800, marginBottom: 6 }}>No pudimos confirmar tu email</h2>
          <p style={{ fontSize: 13, color: 'var(--text3)', marginBottom: 18 }}>{message}</p>
          <Link href="/login" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }}>
            Ir a iniciar sesión
          </Link>
          <p style={{ fontSize: 12, color: 'var(--text3)', marginTop: 10 }}>
            Desde ahí podés pedir que te reenviemos el mail.
          </p>
        </>
      )}
    </div>
  );
}

export default function VerificarEmailPage() {
  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <Suspense fallback={<div className="spinner" />}>
        <VerifyEmailInner />
      </Suspense>
    </div>
  );
}
