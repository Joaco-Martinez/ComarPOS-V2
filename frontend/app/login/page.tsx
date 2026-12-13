'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth';
import { usePlatformAuthStore } from '@/store/platformAuth';
import { getLandingHref } from '@/lib/landing';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import api from '@/lib/api';
import GoogleSignInButton, { isGoogleSignInEnabled } from '@/components/GoogleSignInButton';

export default function LoginPage() {
  const { user, loading: sessionLoading, me, login, setUser } = useAuthStore();
  const { login: platformLogin } = usePlatformAuthStore();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // Alta self-service sin confirmar el mail (backend: 403 EMAIL_NOT_VERIFIED).
  const [unverifiedEmail, setUnverifiedEmail] = useState('');
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent'>('idle');
  // Ingreso con Google de un email sin cuenta (404 GOOGLE_ACCOUNT_NOT_FOUND).
  const [googleNoAccount, setGoogleNoAccount] = useState(false);

  // Si ya hay sesión activa, redirigir al POS
  useEffect(() => {
    if (sessionLoading) me();
  }, [sessionLoading, me]);

  useEffect(() => {
    if (!sessionLoading && user?.tenantSlug) {
      getLandingHref(user).then(router.replace);
    }
  }, [user, sessionLoading, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!email.trim() || !password.trim()) {
      setError('Completá todos los campos.');
      return;
    }

    setLoading(true);
    setError('');
    setUnverifiedEmail('');
    setGoogleNoAccount(false);
    setResendState('idle');

    try {
      const loggedInUser = await login(email.trim(), password);

      if (!loggedInUser.tenantSlug) {
        setError(
          'Tu usuario no tiene un negocio asignado. Contactá a soporte.'
        );
        return;
      }

      router.replace(await getLandingHref(loggedInUser));
    } catch (err: any) {
      if (err?.response?.data?.code === 'EMAIL_NOT_VERIFIED') {
        setUnverifiedEmail(err.response.data.details?.email ?? email.trim().toLowerCase());
        setError(err.response.data.message);
        return;
      }
      // No es un usuario de negocio (User) - antes de mostrar el error,
      // probamos si es la cuenta de super-admin de la plataforma
      // (PlatformAdmin, login completamente aparte, ver store/platformAuth.ts)
      // para no obligar a entrar por /platform-admin/login a mano.
      try {
        await platformLogin(email.trim(), password);
        router.replace('/platform-admin');
      } catch {
        setError('Email o contraseña incorrectos.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async (credential: string) => {
    setLoading(true);
    setError('');
    setUnverifiedEmail('');
    setGoogleNoAccount(false);
    try {
      const { data } = await api.post('/auth/google', { credential });
      const loggedInUser = data.content ?? data;
      setUser(loggedInUser);
      if (!loggedInUser.tenantSlug) {
        setError('Tu usuario no tiene un negocio asignado. Contactá a soporte.');
        return;
      }
      router.replace(await getLandingHref(loggedInUser));
    } catch (err: any) {
      const code = err?.response?.data?.code;
      if (code === 'GOOGLE_ACCOUNT_NOT_FOUND') {
        setGoogleNoAccount(true);
        setError(`No hay una cuenta de ComarPOS con ${err.response.data.details?.email ?? 'ese email'}.`);
      } else {
        setError(err?.response?.data?.message ?? 'No pudimos ingresar con Google. Probá de nuevo.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!unverifiedEmail || resendState === 'sending') return;
    setResendState('sending');
    try {
      await api.post('/auth/resend-verification', { email: unverifiedEmail });
      setResendState('sent');
    } catch (err: any) {
      setResendState('idle');
      setError(err?.response?.data?.message ?? 'No pudimos reenviar el mail. Probá en un rato.');
    }
  };

  // Mientras se confirma si ya hay sesión activa (o mientras se redirige a
  // /pos porque la hay), no mostrar el formulario: evita el flash de
  // "pantalla de login" cada vez que se abre la PWA ya logueado.
  if (sessionLoading || user?.tenantSlug) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)' }}>
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div
      className="login-root"
      style={{
        minHeight: '100vh',
        background: 'var(--bg)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Grid background */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            'linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
          opacity: 0.4,
          pointerEvents: 'none',
        }}
      />

      {/* Glow principal */}
      <div
        style={{
          position: 'absolute',
          top: '15%',
          left: '50%',
          transform: 'translateX(-50%)',
          width: 640,
          height: 640,
          background:
            'radial-gradient(circle, rgba(13,89,231,0.06) 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      {/* Glow secundario */}
      <div
        style={{
          position: 'absolute',
          bottom: '5%',
          right: '10%',
          width: 320,
          height: 320,
          background:
            'radial-gradient(circle, rgba(0,180,219,0.05) 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      {/* CONTENEDOR PRINCIPAL */}
      <div
        style={{
          width: '100%',
          maxWidth: 400,
          position: 'relative',
          animation: 'fadeIn 0.4s ease',
        }}
      >
        {/* 
          ESPACIO FIJO PARA EL LOGO

          El alto está fijado para que agrandar el logo
          NO empuje el login hacia abajo.
        */}
        <div
          style={{
            height: 175,
            position: 'relative',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            marginBottom: 8,
          }}
        >
          {/* Logo oscuro */}
          <img
            src="/brand/logo-horizontal-negativo.svg"
            alt="ComarPOS"
            className="brand-logo-dark"
            style={{
              position: 'absolute',
              width: 500,
              maxWidth: '95vw',
              height: 'auto',
              objectFit: 'contain',
              display: 'block',
            }}
          />

          {/* Logo claro */}
          <img
            src="/brand/logo-horizontal-positivo.svg"
            alt="ComarPOS"
            className="brand-logo-light"
            style={{
              position: 'absolute',
              width: 500,
              maxWidth: '95vw',
              height: 'auto',
              objectFit: 'contain',
              display: 'block',
            }}
          />
        </div>

        {/* CARD LOGIN */}
        <div
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border2)',
            borderRadius: 'var(--m-radius-lg, 12px)',
            padding: 28,
            boxShadow: 'var(--m-shadow-lg, 0 24px 48px rgba(0,0,0,0.4))',
          }}
        >
          <h2
            style={{
              fontSize: 18,
              fontWeight: 800,
              marginBottom: 4,
            }}
          >
            Iniciar sesión
          </h2>

          <p
            style={{
              fontSize: 12,
              color: 'var(--text3)',
              marginBottom: 24,
            }}
          >
            Ingresá tus credenciales para continuar
          </p>

          {/* ERROR */}
          {error && (
            <div
              style={{
                background: 'var(--danger-dim)',
                border: '1px solid rgba(239,68,68,0.3)',
                borderRadius: 6,
                padding: '9px 12px',
                marginBottom: 16,
                fontSize: 13,
                color: 'var(--danger)',
              }}
            >
              {error}
              {unverifiedEmail && (
                <div style={{ marginTop: 8 }}>
                  {resendState === 'sent' ? (
                    <span style={{ color: 'var(--success)' }}>Listo, te reenviamos el mail a {unverifiedEmail}.</span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResend}
                      disabled={resendState === 'sending'}
                      style={{ background: 'none', border: 'none', padding: 0, color: 'var(--accent)', fontWeight: 600, cursor: 'pointer', fontSize: 13 }}
                    >
                      {resendState === 'sending' ? 'Reenviando…' : 'Reenviar mail de confirmación'}
                    </button>
                  )}
                </div>
              )}
              {googleNoAccount && (
                <div style={{ marginTop: 8 }}>
                  <Link href="/prueba-gratis" style={{ color: 'var(--accent)', fontWeight: 600 }}>
                    Crear mi cuenta gratis
                  </Link>
                </div>
              )}
            </div>
          )}

          {isGoogleSignInEnabled && (
            <>
              <GoogleSignInButton onCredential={handleGoogle} text="signin_with" disabled={loading} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '18px 0', color: 'var(--text3)', fontSize: 11.5 }}>
                <div style={{ flex: 1, height: 1, background: 'var(--border2)' }} />
                o con tu email
                <div style={{ flex: 1, height: 1, background: 'var(--border2)' }} />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit}>
            {/* EMAIL */}
            <div className="form-group">
              <label className="form-label">Email</label>

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@empresa.com"
                required
                autoFocus
                disabled={loading}
              />
            </div>

            {/* PASSWORD */}
            <div className="form-group">
              <label className="form-label">Contraseña</label>

              <div
                style={{
                  position: 'relative',
                }}
              >
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  disabled={loading}
                  style={{
                    paddingRight: 42,
                  }}
                />

                <button
                  type="button"
                  onClick={() => setShowPass((s) => !s)}
                  disabled={loading}
                  style={{
                    position: 'absolute',
                    right: 11,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text3)',
                    cursor: 'pointer',
                    padding: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {showPass ? (
                    <EyeOff size={15} />
                  ) : (
                    <Eye size={15} />
                  )}
                </button>
              </div>
            </div>

            {/* LOGIN BUTTON */}
            <button
              type="submit"
              className="btn btn-primary"
              style={{
                width: '100%',
                marginTop: 6,
                gap: 8,
              }}
              disabled={loading}
            >
              {loading ? (
                <span
                  className="spinner"
                  style={{
                    width: 15,
                    height: 15,
                  }}
                />
              ) : (
                <>
                  <ShieldCheck size={15} />
                  Ingresar
                </>
              )}
            </button>
          </form>
        </div>

        {/* FOOTER */}
        <p
          style={{
            textAlign: 'center',
            fontSize: 11,
            color: 'var(--text3)',
            marginTop: 20,
            fontFamily: 'var(--mono)',
          }}
        >
          © {new Date().getFullYear()} ComarPOS · Sistema ERP
        </p>
      </div>
    </div>
  );
}