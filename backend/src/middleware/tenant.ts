/**
 * Resolucion de tenant para requests sin autenticar (doc seccion 6 -
 * multi-tenant). Ya NO se resuelve por subdominio/Host header - eso se saco
 * a proposito (era fragil: dependia de DNS/hosting y no tiene sentido para
 * como se despliega esta app). El tenant "base" para rutas publicas/anonimas
 * (catalog.routes.ts, auth.routes.ts /register) es siempre DEFAULT_TENANT_SLUG,
 * salvo que se fuerce explicitamente con el header X-Tenant-Slug (solo fuera
 * de produccion, para poder probar un tenant distinto sin tocar DNS).
 *
 * En rutas autenticadas esto ni siquiera importa: authMiddleware pisa este
 * contexto con el tenantId que trae el JWT (ver runWithAuthenticatedTenant en
 * middleware/auth.ts) - ese es el que manda, siempre.
 */
import { Request, Response, NextFunction } from "express";
import prisma from "../prisma";
import { runWithTenant } from "../context/tenantContext";

type TenantRecord = {
  id: string;
  slug: string;
  name: string;
  isActive: boolean;
  subscriptionStatus: string;
  trialEndsAt: Date | null;
  paidUntil: Date | null;
  // Cuando informó la transferencia todavia sin revisar (ver
  // TenantTransferReport / billing.service.ts#reportTransfer), null si no
  // tiene ninguna pendiente. Durante PENDING_TRANSFER_GRACE_DAYS desde esa
  // fecha no se le corta el servicio por vencimiento -- ver getTenantBlock.
  // Se guarda la fecha (no un booleano) para que el tope se cumpla solo
  // aunque el registro quede en el cache en memoria.
  pendingTransferAt?: Date | null;
};

const TENANT_SELECT = {
  id: true,
  slug: true,
  name: true,
  isActive: true,
  subscriptionStatus: true,
  trialEndsAt: true,
  paidUntil: true,
  transferReports: {
    where: { status: "PENDING" as const },
    select: { createdAt: true },
    orderBy: { createdAt: "desc" as const },
    take: 1,
  },
};

function toTenantRecord(
  t: (Omit<TenantRecord, "pendingTransferAt"> & { transferReports: { createdAt: Date }[] }) | null
): TenantRecord | null {
  if (!t) return null;
  const { transferReports, ...rest } = t;
  return { ...rest, pendingTransferAt: transferReports[0]?.createdAt ?? null };
}

// Tope de la gracia por transferencia informada: evita que alguien avise
// una transferencia falsa y siga usando el sistema indefinidamente si el
// super-admin no llega a revisarla.
export const PENDING_TRANSFER_GRACE_DAYS = 15;

export function hasPendingTransferGrace(pendingTransferAt: Date | null | undefined, now = Date.now()): boolean {
  return !!pendingTransferAt && now - pendingTransferAt.getTime() < PENDING_TRANSFER_GRACE_DAYS * 24 * 60 * 60 * 1000;
}

// "grupo-vj" (tenant original, epoca pre-multi-tenant) ya no existe en la
// base - "demo-qwq" (tenant de demo "Demo1") es el fallback de codigo si
// DEFAULT_TENANT_SLUG no esta seteado en el entorno.
const DEFAULT_TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG || "demo-qwq";

// Cache en memoria: los tenants cambian con muy poca frecuencia y esto evita
// una query extra por request (el pedido explicito de "que los endpoints
// funcionen rapido"). Dos mapas porque hay dos formas de llegar a un tenant:
// por slug (tenant default para rutas publicas/anonimas) y por id
// (authMiddleware, a partir del tenantId embebido en el JWT).
const tenantCache = new Map<string, TenantRecord | null>();
const tenantByIdCache = new Map<string, TenantRecord | null>();

// Exportado ademas de para uso interno acá: storefrontTenant.ts (tienda
// online publica por :tenantSlug) lo reusa para resolver el tenant REAL de
// la URL en vez de depender del default (ver doc "tienda online por tenant").
export async function resolveTenantBySlug(slug: string): Promise<TenantRecord | null> {
  if (tenantCache.has(slug)) {
    return tenantCache.get(slug) ?? null;
  }

  const tenant = toTenantRecord(await prisma.tenant.findUnique({ where: { slug }, select: TENANT_SELECT }));

  tenantCache.set(slug, tenant);
  return tenant;
}

// Usado por authMiddleware: el tenant autoritativo de un request autenticado
// es el que viene en el JWT (tenantId), no el resuelto por subdominio.
export async function resolveTenantById(id: string): Promise<TenantRecord | null> {
  if (tenantByIdCache.has(id)) {
    return tenantByIdCache.get(id) ?? null;
  }

  const tenant = toTenantRecord(await prisma.tenant.findUnique({ where: { id }, select: TENANT_SELECT }));

  tenantByIdCache.set(id, tenant);
  return tenant;
}

/**
 * Adjunta req.tenant / req.tenantId con el tenant "base" (DEFAULT_TENANT_SLUG),
 * salvo que se fuerce con el header X-Tenant-Slug (solo fuera de produccion).
 * Solo importa para requests sin autenticar - ver comentario arriba.
 */
// Rutas que deben seguir funcionando aunque el tenant este suspendido:
// healthcheck de infraestructura, el panel de super-admin (cross-tenant por
// diseno, no depende del estado de ningun tenant de negocio), el alta de
// prueba gratis (crea un tenant nuevo, no depende del tenant default
// resuelto por tenantMiddleware) y /billing (el propio mecanismo para que un
// tenant bloqueado se desbloquee pagando via Mercado Pago - status/checkout
// necesitan poder llamarse estando bloqueado, y el webhook lo llama MP
// directo sin sesion). /auth/login NO se exime a proposito: asi el 403 de
// suspension se ve ahi en vez de un generico "credenciales invalidas".
// /auth/logout si se exime para poder cerrar sesion limpio con un tenant
// recien suspendido. /tienda tambien se exime del chequeo basado en el
// tenant DEFAULT: esas rutas resuelven su propio tenant real por
// :tenantSlug (ver storefrontTenant.ts) y hacen su propio chequeo de
// suspension sobre ESE tenant, no sobre el default.
export function isSuspensionExempt(path: string): boolean {
  return (
    path === "/" ||
    path.startsWith("/platform-admin") ||
    path === "/auth/logout" ||
    path.startsWith("/trial-signup") ||
    path.startsWith("/billing") ||
    path.startsWith("/tienda")
  );
}

export function isTenantSuspended(tenant: Pick<TenantRecord, "isActive" | "subscriptionStatus">): boolean {
  return tenant.subscriptionStatus === "SUSPENDED" || !tenant.isActive;
}

export function isTrialExpired(tenant: Pick<TenantRecord, "subscriptionStatus" | "trialEndsAt">): boolean {
  return (
    tenant.subscriptionStatus === "TRIAL" &&
    !!tenant.trialEndsAt &&
    tenant.trialEndsAt.getTime() < Date.now()
  );
}

// Tenant ACTIVE cuyo periodo pago (paidUntil) ya paso sin renovarse -- el
// caso principal es la baja self-service (ver POST /billing/cancel,
// billing.service.ts cancelSubscription): cancela el auto-cobro en Mercado
// Pago pero deja seguir usando el sistema hasta el vencimiento ya pagado,
// asi que hace falta este chequeo (antes no existia ningun corte automatico
// por fecha) para que el acceso se corte solo despues, sin intervencion
// manual del super-admin. paidUntil null (tenants gratis/manuales del
// super-admin, o que nunca pagaron via MP) NUNCA cuenta como vencido aca --
// null significa "sin fecha de corte", no "vencido".
export function isSubscriptionExpired(tenant: Pick<TenantRecord, "subscriptionStatus" | "paidUntil">): boolean {
  return (
    tenant.subscriptionStatus === "ACTIVE" &&
    !!tenant.paidUntil &&
    tenant.paidUntil.getTime() < Date.now()
  );
}

// Un solo lugar que decide si un tenant bloquea el request y con que
// codigo/mensaje - usado tanto por tenantMiddleware (tenant default, rutas
// sin autenticar) como por runWithAuthenticatedTenant en middleware/auth.ts
// (tenant real del JWT), asi los dos caminos responden igual.
//
// Transferencia informada pendiente de confirmar: el negocio ya avisó que
// pagó, pero el super-admin puede tardar dias en verla y confirmarla contra
// el extracto. Mientras tanto (hasta PENDING_TRANSFER_GRACE_DAYS desde que
// la informó) NO se le corta el servicio por vencimiento (prueba terminada
// o periodo pago vencido) -- si se RECHAZA la transferencia o pasa el tope
// sin confirmarse, vuelve a aplicar el bloqueo. Una suspension explicita
// (SUSPENDED / isActive=false, puesta a mano o por MP) se respeta igual.
export function getTenantBlock(
  tenant: Pick<TenantRecord, "isActive" | "subscriptionStatus" | "trialEndsAt" | "paidUntil" | "pendingTransferAt">
): { code: string; message: string } | null {
  if (isTenantSuspended(tenant)) {
    return {
      code: "TENANT_SUSPENDED",
      message: "Esta cuenta está suspendida. Contactá a soporte para reactivarla.",
    };
  }

  if (hasPendingTransferGrace(tenant.pendingTransferAt)) {
    return null;
  }

  if (isTrialExpired(tenant)) {
    return {
      code: "TRIAL_EXPIRED",
      message: "Tu prueba gratis terminó. Contactá a soporte para seguir usando ComarPOS.",
    };
  }

  if (isSubscriptionExpired(tenant)) {
    return {
      code: "SUBSCRIPTION_EXPIRED",
      message: "Tu período pago terminó. Renová tu suscripción desde Suscripción para seguir usando ComarPOS.",
    };
  }

  return null;
}

export async function tenantMiddleware(req: Request, res: Response, next: NextFunction) {
  try {
    const overrideSlug =
      process.env.NODE_ENV !== "production"
        ? (req.headers["x-tenant-slug"] as string | undefined)
        : undefined;

    const slug = overrideSlug || DEFAULT_TENANT_SLUG;

    const tenant = await resolveTenantBySlug(slug);

    (req as any).tenant = tenant;
    (req as any).tenantId = tenant?.id;

    if (!tenant) {
      console.warn(`⚠️ No se pudo resolver el tenant default (slug "${slug}")`);
    }

    // tenantMiddleware se monta global (sin prefijo) asi que req.path ya es
    // la ruta completa hoy, pero se usa req.originalUrl igual que en
    // middleware/auth.ts para que el chequeo no dependa de eso.
    const fullPath = req.originalUrl.split("?")[0];

    if (tenant && !isSuspensionExempt(fullPath)) {
      const block = getTenantBlock(tenant);
      if (block) {
        return res.status(403).json(block);
      }
    }

    runWithTenant(tenant?.id, next);
  } catch (err) {
    console.error("❌ Error resolviendo tenant:", err);
    next();
  }
}

export function invalidateTenantCache(slug?: string, id?: string) {
  if (!slug && !id) {
    tenantCache.clear();
    tenantByIdCache.clear();
    return;
  }

  if (slug) tenantCache.delete(slug);
  if (id) tenantByIdCache.delete(id);
}
