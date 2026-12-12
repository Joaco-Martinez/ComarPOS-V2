/**
 * Resumen de cobranza de ComarPOS para el sistema de mensualidades (ver
 * middleware/integrationKey.ts). Igual que platformTenantService, consulta
 * prisma.tenant cross-tenant a proposito: es una vista de plataforma, no de
 * un negocio. Solo lectura, y sin datos sensibles (ni usuarios ni emails).
 */
import prisma from "../prisma";
import { planFeatureConfigService } from "./planFeatureConfig.service";
import { getMonthlyPrice } from "./billing/billing.service";
import { getEffectivePrice } from "../config/billing";
import { platformTenantService } from "./platformTenant.service";

const MONTHS_BACK = 12;

// El webhook de MP deja el monto en la nota del log ("... acreditado ($15000).")
// -- es el unico lugar donde queda registrado cuanto se cobro por MP.
const MP_AMOUNT_RE = /acreditado \(\$([\d.]+)\)/;

export type IntegrationPayment = {
  date: Date;
  amount: number;
  method: "TRANSFER" | "MERCADOPAGO";
};

export const financeIntegrationService = {
  async getFinanceSummary() {
    const since = new Date();
    since.setMonth(since.getMonth() - MONTHS_BACK);
    since.setDate(1);
    since.setHours(0, 0, 0, 0);

    const tenants = await prisma.tenant.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        isActive: true,
        subscriptionStatus: true,
        planId: true,
        paidUntil: true,
        trialEndsAt: true,
        billingPaymentMethod: true,
        customMonthlyPrice: true,
        mpSubscriptionAmount: true,
        mpPreapprovalId: true,
        createdAt: true,
        transferReports: {
          where: { status: "APPROVED", reviewedAt: { gte: since } },
          select: { amount: true, reviewedAt: true, createdAt: true },
        },
        paymentLogs: {
          where: { createdAt: { gte: since }, note: { startsWith: "Mercado Pago: pago" } },
          select: { note: true, createdAt: true },
        },
      },
    });

    const salesByTenant = await prisma.sale.groupBy({
      by: ["tenantId"],
      where: { tenantId: { in: tenants.map((t) => t.id) } },
      _max: { createdAt: true },
    });
    const lastSaleMap = new Map(salesByTenant.map((s) => [s.tenantId, s._max.createdAt]));

    const planCache = new Map<string, Awaited<ReturnType<typeof planFeatureConfigService.getEffectivePlan>>>();
    async function plan(planId: string) {
      if (!planCache.has(planId)) planCache.set(planId, await planFeatureConfigService.getEffectivePlan(planId));
      return planCache.get(planId)!;
    }

    const result = [];
    for (const t of tenants) {
      const p = await plan(t.planId);
      const payments: IntegrationPayment[] = [
        ...t.transferReports.map((r) => ({
          date: r.reviewedAt ?? r.createdAt,
          amount: r.amount,
          method: "TRANSFER" as const,
        })),
        ...t.paymentLogs.flatMap((l) => {
          const m = l.note?.match(MP_AMOUNT_RE);
          return m ? [{ date: l.createdAt, amount: Number(m[1]), method: "MERCADOPAGO" as const }] : [];
        }),
      ].sort((a, b) => a.date.getTime() - b.date.getTime());

      result.push({
        id: t.id,
        name: t.name,
        slug: t.slug,
        isActive: t.isActive,
        subscriptionStatus: t.subscriptionStatus,
        planId: t.planId,
        planName: p.name,
        monthlyPrice: getMonthlyPrice(t, p),
        planPrice: getEffectivePrice(p),
        hasCustomPrice: t.customMonthlyPrice != null,
        billingPaymentMethod: t.billingPaymentMethod,
        autoRenew: !!t.mpPreapprovalId,
        paidUntil: t.paidUntil,
        trialEndsAt: t.trialEndsAt,
        createdAt: t.createdAt,
        lastSaleAt: lastSaleMap.get(t.id) ?? null,
        payments,
      });
    }

    return { generatedAt: new Date(), tenants: result };
  },

  /**
   * Transferencias que informaron los negocios y todavia nadie reviso, para
   * aprobarlas/rechazarlas desde la pagina de cobros de mensualidades. Sin
   * cache: es una lista de trabajo, tiene que estar al dia.
   */
  async listPendingTransfers() {
    const reports = await prisma.tenantTransferReport.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        amount: true,
        reference: true,
        payerName: true,
        note: true,
        planId: true,
        createdAt: true,
        tenant: {
          select: {
            id: true,
            name: true,
            slug: true,
            subscriptionStatus: true,
            isActive: true,
            paidUntil: true,
            planId: true,
            customMonthlyPrice: true,
          },
        },
      },
    });

    const planCache = new Map<string, Awaited<ReturnType<typeof planFeatureConfigService.getEffectivePlan>>>();
    async function plan(planId: string) {
      if (!planCache.has(planId)) planCache.set(planId, await planFeatureConfigService.getEffectivePlan(planId));
      return planCache.get(planId)!;
    }

    const result = [];
    for (const r of reports) {
      const reportPlan = await plan(r.planId);
      const { customMonthlyPrice: _c, ...tenant } = r.tenant;
      result.push({
        id: r.id,
        amount: r.amount,
        reference: r.reference,
        payerName: r.payerName,
        note: r.note,
        planId: r.planId,
        planName: reportPlan.name,
        // Lo que tendria que haber pagado por el plan que eligio al informar
        // (precio especial del negocio si tiene, si no el del plan)
        expectedAmount: r.tenant.customMonthlyPrice ?? getEffectivePrice(reportPlan),
        createdAt: r.createdAt,
        tenant,
      });
    }
    return { generatedAt: new Date(), transfers: result };
  },

  /**
   * Aprobar/rechazar desde mensualidades: misma logica que el boton del panel
   * de super-admin (un mes mas de servicio, ACTIVE, se levanta la suspension;
   * o rechazo con motivo que el negocio ve en /suscripcion). Devuelve solo el
   * estado resultante, sin datos de usuarios.
   */
  async reviewTransfer(reportId: string, data: { approve: boolean; note?: string }) {
    const report = await prisma.tenantTransferReport.findUnique({
      where: { id: reportId },
      select: { tenantId: true },
    });
    if (!report) throw Object.assign(new Error("Transferencia no encontrada"), { status: 404 });

    await platformTenantService.reviewTransferReport(report.tenantId, reportId, data, undefined, "desde mensualidades");

    const tenant = await prisma.tenant.findUnique({
      where: { id: report.tenantId },
      select: { id: true, name: true, subscriptionStatus: true, paidUntil: true },
    });
    return { id: reportId, status: data.approve ? "APPROVED" : "REJECTED", tenant };
  },
};
