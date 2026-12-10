/**
 * Puente interno para ComarPOS Gastro (servidor a servidor, NO para el
 * navegador). Gastro no tiene las claves de encriptacion de V2, asi que lo
 * que necesita secretos de V2 pasa por aca:
 *  - Mercado Pago del tenant (el access token vive encriptado en V2)
 *  - Comandas a la PrintBox (cola PrintJob + firma HMAC del device)
 *
 * Auth: Authorization: Bearer <JWT corto firmado con JWT_SECRET> con
 * { purpose: "gastro-bridge", tenantId }. Todo corre dentro de ese tenant.
 */
import { Router, Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import prisma from "../prisma";
import { runWithTenant } from "../context/tenantContext";
import { printboxService } from "../services/printbox/printbox.service";
import { tenantMpConfigService } from "../services/tenantMpConfig.service";
import { storefrontMercadoPagoService } from "../services/storefrontMercadoPago.service";

const router = Router();

// Version de firmware desde la que la PrintBox entiende payloads kind=COMANDA.
const COMANDA_MIN_FIRMWARE = 2;

function bridgeAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET as string) as { purpose?: string; tenantId?: string };
    if (payload?.purpose !== "gastro-bridge" || !payload.tenantId) throw new Error("bad purpose");
    (req as any).bridgeTenantId = payload.tenantId;
    runWithTenant(payload.tenantId, () => next());
  } catch {
    res.status(401).json({ code: "BRIDGE_UNAUTHORIZED", message: "No autorizado" });
  }
}

const tenantOf = (req: Request) => (req as any).bridgeTenantId as string;

router.use(bridgeAuth);

// ---------- PrintBox ----------
router.get("/printbox/devices", async (req, res, next) => {
  try {
    const devices = await printboxService.listDevices(tenantOf(req));
    res.json(
      devices.map((d: any) => ({
        id: d.id,
        name: d.name,
        status: d.status,
        firmwareVersion: d.firmwareVersion ?? null,
        supportsComanda: (d.firmwareVersion ?? 0) >= COMANDA_MIN_FIRMWARE,
        lastSeenAt: d.lastSeenAt,
      }))
    );
  } catch (err) {
    next(err);
  }
});

router.post("/printbox/comanda", async (req, res, next) => {
  try {
    const tenantId = tenantOf(req);
    const deviceId = typeof req.body?.deviceId === "string" ? req.body.deviceId : null;
    const device = deviceId
      ? await prisma.printboxDevice.findFirst({ where: { id: deviceId, tenantId, status: "ACTIVE" } })
      : await printboxService.resolveDefaultDevice(tenantId);
    if (!device) return res.status(404).json({ code: "NO_PRINTBOX", message: "No hay una PrintBox activa para imprimir la comanda" });
    if ((device.firmwareVersion ?? 0) < COMANDA_MIN_FIRMWARE) {
      return res.status(409).json({
        code: "FIRMWARE_OUTDATED",
        message: `La PrintBox "${device.name}" necesita actualizarse para imprimir comandas`,
      });
    }
    const payload = req.body?.payload;
    if (!payload || typeof payload !== "object") return res.status(400).json({ code: "VALIDATION_ERROR", message: "Comanda vacía" });
    const job = await printboxService.publishTicket({ tenantId, deviceId: device.id, payload: { ...payload, kind: "COMANDA" } });
    res.json({ printJobId: job.id, deviceName: device.name });
  } catch (err) {
    next(err);
  }
});

// ---------- Mercado Pago del tenant ----------
router.get("/mp/status", async (req, res, next) => {
  try {
    const token = await tenantMpConfigService.getActiveAccessToken(tenantOf(req));
    res.json({ active: Boolean(token) });
  } catch (err) {
    next(err);
  }
});

router.post("/mp/preference", async (req, res, next) => {
  try {
    const accessToken = await tenantMpConfigService.getActiveAccessToken(tenantOf(req));
    if (!accessToken) return res.status(409).json({ code: "MP_NOT_CONFIGURED", message: "El local no tiene Mercado Pago configurado" });
    const { reference, items, backUrl, notificationUrl, payerEmail } = req.body ?? {};
    if (typeof reference !== "string" || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ code: "VALIDATION_ERROR", message: "Datos de pago inválidos" });
    }
    const pref = await storefrontMercadoPagoService.createPreference({
      accessToken,
      orderId: reference,
      items: items.map((i: any) => ({ title: String(i.title).slice(0, 120), quantity: Math.max(1, Math.trunc(Number(i.quantity) || 1)), unitPrice: Math.round(Number(i.unitPrice) * 100) / 100 })),
      payerEmail: typeof payerEmail === "string" ? payerEmail : undefined,
      backUrl: String(backUrl),
      notificationUrl: String(notificationUrl),
    });
    res.json({ id: pref.id, initPoint: pref.init_point ?? pref.sandbox_init_point ?? null });
  } catch (err: any) {
    if (err?.response) return res.status(502).json({ code: "MP_ERROR", message: "Mercado Pago rechazó el pedido de cobro" });
    next(err);
  }
});

router.get("/mp/payment/:id", async (req, res, next) => {
  try {
    const accessToken = await tenantMpConfigService.getActiveAccessToken(tenantOf(req));
    if (!accessToken) return res.status(409).json({ code: "MP_NOT_CONFIGURED", message: "El local no tiene Mercado Pago configurado" });
    const p = await storefrontMercadoPagoService.getPayment(accessToken, String(req.params.id));
    res.json({ id: String(p.id), status: p.status, statusDetail: p.status_detail ?? null, reference: p.external_reference ?? null, amount: p.transaction_amount ?? null });
  } catch (err: any) {
    if (err?.response?.status === 404) return res.status(404).json({ code: "NOT_FOUND", message: "Pago no encontrado" });
    next(err);
  }
});

export default router;
