/**
 * Confirmacion de email del alta self-service (/trial-signup). El ADMIN que
 * se crea ahi arranca con User.emailVerified=false y auth.service.ts#login
 * lo rechaza (403 EMAIL_NOT_VERIFIED) hasta que abre el link del mail. El
 * token viaja en claro solo en el mail; en la DB queda su sha256, asi un
 * dump de la tabla no sirve para confirmar cuentas ajenas.
 *
 * Un alta con Google (googleCredential en /trial-signup) no pasa por aca:
 * Google ya confirmo que el email es de quien se registra.
 */
import crypto from "crypto";
import prisma from "../prisma";
import { sendEmailVerificationEmail } from "../utils/mailer";

const TOKEN_TTL_MS = 48 * 60 * 60 * 1000;

export function hashVerificationToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function newVerificationToken() {
  const token = crypto.randomBytes(32).toString("hex");
  return {
    token,
    tokenHash: hashVerificationToken(token),
    expires: new Date(Date.now() + TOKEN_TTL_MS),
  };
}

export const emailVerificationService = {
  /**
   * Genera un token nuevo (invalida el anterior) y manda el mail. Tira si el
   * mail no se pudo mandar, para que el caller decida que hacer.
   */
  async sendForUser(userId: string, mode?: "trial" | "direct") {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { tenant: { select: { name: true } } },
    });
    if (!user || user.emailVerified) return;

    const { token, tokenHash, expires } = newVerificationToken();
    await prisma.user.update({
      where: { id: user.id },
      data: { emailVerificationToken: tokenHash, emailVerificationExpires: expires },
    });

    await sendEmailVerificationEmail({
      to: user.email,
      name: user.name,
      token,
      businessName: user.tenant?.name,
      mode,
    });
  },

  /**
   * Reenvio publico (pantalla de login / "revisá tu mail"). Nunca revela si
   * el email existe o si ya estaba confirmado: siempre responde igual.
   */
  async resend(emailValue: string) {
    const email = String(emailValue || "").trim().toLowerCase();
    if (!email) throw new Error("El email es obligatorio");

    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, emailVerified: true } });
    if (!user || user.emailVerified) return;

    try {
      await this.sendForUser(user.id);
    } catch (err) {
      console.error("No se pudo reenviar el mail de confirmación:", err);
    }
  },

  /** Marca el email como confirmado y devuelve el id del usuario. */
  async verify(tokenValue: string) {
    const token = String(tokenValue || "").trim();
    if (!token) throw new Error("Link de confirmación inválido");

    const user = await prisma.user.findUnique({
      where: { emailVerificationToken: hashVerificationToken(token) },
      select: { id: true, emailVerificationExpires: true },
    });

    if (!user) throw new Error("El link de confirmación no es válido o ya fue usado");
    if (!user.emailVerificationExpires || user.emailVerificationExpires < new Date()) {
      throw new Error("El link de confirmación venció. Pedí uno nuevo desde el inicio de sesión.");
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: true, emailVerificationToken: null, emailVerificationExpires: null },
    });

    return user.id;
  },
};
