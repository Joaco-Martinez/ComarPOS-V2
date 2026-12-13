/**
 * Ingreso / alta con Google (Google Identity Services). El frontend obtiene
 * un ID token (credential) con el boton de Google y lo manda al backend, que
 * lo verifica contra GOOGLE_CLIENT_ID (firma, audiencia, vencimiento) con
 * google-auth-library. Solo se aceptan cuentas con email_verified=true.
 *
 * Opt-in como SENTRY_DSN/MP_ACCESS_TOKEN: sin GOOGLE_CLIENT_ID, /auth/google
 * responde un error claro y el resto del login sigue igual.
 */
import { OAuth2Client } from "google-auth-library";

let client: OAuth2Client | null = null;

export function isGoogleAuthConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID);
}

export async function verifyGoogleCredential(credential: string) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new Error("El ingreso con Google no está configurado");
  if (!credential || typeof credential !== "string") throw new Error("Falta la credencial de Google");

  if (!client) client = new OAuth2Client(clientId);

  let payload;
  try {
    const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
    payload = ticket.getPayload();
  } catch {
    throw new Error("No pudimos validar tu cuenta de Google. Probá de nuevo.");
  }

  if (!payload?.email || !payload.email_verified) {
    throw new Error("Tu cuenta de Google no tiene un email verificado");
  }

  return {
    email: payload.email.trim().toLowerCase(),
    name: payload.name?.trim() || payload.given_name?.trim() || payload.email.split("@")[0],
    sub: payload.sub,
  };
}
