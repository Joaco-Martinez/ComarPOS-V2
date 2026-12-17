import { Router } from "express";
import multer from "multer";
import path from "path";
import { platformAdminController } from "../controllers/platformAdmin.controller";
import { salesLeadController } from "../controllers/salesLead.controller";
import { printboxFirmwareController } from "../controllers/printboxFirmware.controller";
import { platformAuthMiddleware } from "../middleware/platformAuth";
import { loginRateLimiter } from "../middleware/rateLimit";
import { integrationKeyMiddleware } from "../middleware/integrationKey";
import { financeIntegrationService } from "../services/financeIntegration.service";
import { platformTenantService } from "../services/platformTenant.service";
import prisma from "../prisma";

const router = Router();

// El .bin mas grande de las dos variantes hoy ronda 1.2MB (ver
// printbox/README.md) -- 4MB de margen alcanza y sobra, y de paso pone un
// techo sensato aunque alguien suba cualquier cosa por error.
const uploadFirmware = multer({
  dest: "uploads/",
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (path.extname(file.originalname).toLowerCase() !== ".bin") {
      const err: any = new Error("El firmware tiene que ser un archivo .bin (el que genera `pio run` en printbox/.pio/build/<env>/firmware.bin).");
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  },
});

function uploadFirmwareMiddleware(req: any, res: any, next: any) {
  uploadFirmware.single("firmware")(req, res, (err: any) => {
    if (err) {
      if (err.code === "LIMIT_FILE_SIZE") err.message = "El .bin no puede superar los 4MB";
      err.status = err.status || 400;
      return next(err);
    }
    next();
  });
}

// Lectura server-to-server para el sistema de mensualidades (negocios,
// precio mensual y pagos de los ultimos 12 meses) -- auth por clave en
// header, no por sesion de super-admin. Ver middleware/integrationKey.ts.
router.get("/integration/finance", integrationKeyMiddleware, async (_req, res, next) => {
  try {
    res.json(await financeIntegrationService.getFinanceSummary());
  } catch (err) {
    next(err);
  }
});

// Confirmar/rechazar desde mensualidades una transferencia informada por un
// negocio -- mismo efecto que el boton de /platform-admin (ver
// platformTenant.service.ts#reviewTransferReport), sin super-admin asociado.
router.post("/integration/transfer-reports/:reportId/review", integrationKeyMiddleware, async (req, res, next) => {
  try {
    const reportId = String(req.params.reportId);
    const report = await prisma.tenantTransferReport.findUnique({ where: { id: reportId }, select: { tenantId: true } });
    if (!report) return res.status(404).json({ message: "Transferencia no encontrada" });
    const note = typeof req.body?.note === "string" ? req.body.note.slice(0, 500) : undefined;
    await platformTenantService.reviewTransferReport(report.tenantId, reportId, {
      approve: req.body?.approve === true,
      note,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post("/auth/login", loginRateLimiter, platformAdminController.login);
router.post("/auth/logout", platformAdminController.logout);
router.get("/auth/me", platformAuthMiddleware, platformAdminController.me);

router.get("/tenants", platformAuthMiddleware, platformAdminController.listTenants);
router.get("/tenants/:id", platformAuthMiddleware, platformAdminController.getTenantById);
router.patch(
  "/tenants/:id/subscription",
  platformAuthMiddleware,
  platformAdminController.updateSubscription
);
// Confirmar/rechazar una transferencia informada por el tenant (ver
// platformTenant.service.ts#reviewTransferReport).
router.post(
  "/tenants/:id/transfer-reports/:reportId/review",
  platformAuthMiddleware,
  platformAdminController.reviewTransferReport
);
router.post("/tenants", platformAuthMiddleware, platformAdminController.createTenant);
// Cuenta demo de 7 dias (distinta de POST /tenants, que crea gratis pero
// ACTIVA sin trial) - ver platformTenant.service.ts#createDemoTenant. Sin
// rate limiter propio: lo llama un super-admin autenticado, no un visitante
// anonimo (a diferencia de /trial-signup).
router.post("/tenants/demo", platformAuthMiddleware, platformAdminController.createDemoTenant);
// Borrado REAL en cascada, no reversible - ver
// platformTenant.service.ts#deleteTenant.
router.delete("/tenants/:id", platformAuthMiddleware, platformAdminController.deleteTenant);
router.post(
  "/tenants/:id/impersonate",
  platformAuthMiddleware,
  platformAdminController.impersonateTenant
);
router.patch(
  "/tenants/:id/feature-overrides",
  platformAuthMiddleware,
  platformAdminController.updateTenantFeatureOverride
);
router.patch(
  "/tenants/:id/pos-checkout-modal",
  platformAuthMiddleware,
  platformAdminController.updateTenantPosCheckoutModal
);
router.patch(
  "/tenants/:id/custom-price",
  platformAuthMiddleware,
  platformAdminController.updateTenantCustomPrice
);
router.patch(
  "/tenants/:id/billing-payment-method",
  platformAuthMiddleware,
  platformAdminController.updateTenantBillingPaymentMethod
);
router.patch(
  "/tenants/:id/multi-invoicing",
  platformAuthMiddleware,
  platformAdminController.updateTenantMultiInvoicing
);

// Cuenta bancaria para cobrar el servicio por transferencia (ver
// platformSettings.service.ts) -- se edita desde /platform-admin/cobros.
router.get("/settings/transfer-account", platformAuthMiddleware, platformAdminController.getTransferAccount);
router.put("/settings/transfer-account", platformAuthMiddleware, platformAdminController.updateTransferAccount);
router.get("/settings/billing-reminders", platformAuthMiddleware, platformAdminController.getBillingReminders);
router.put("/settings/billing-reminders", platformAuthMiddleware, platformAdminController.updateBillingReminders);

router.get("/mp-plans", platformAuthMiddleware, platformAdminController.listMpPlans);
router.post("/mp-plans/sync", platformAuthMiddleware, platformAdminController.syncMpPlans);

router.get("/plans", platformAuthMiddleware, platformAdminController.listPlans);
router.patch(
  "/plan-features/:planId",
  platformAuthMiddleware,
  platformAdminController.updatePlanFeature
);
router.patch(
  "/plan-price/:planId",
  platformAuthMiddleware,
  platformAdminController.updatePlanPrice
);

// Catalogo de firmware OTA del PrintBox (global, ver
// printboxFirmware.service.ts) -- publicar sube el .bin compilado a mano
// con `pio run` y lo registra; los ESP32 emparejados lo descubren solos via
// GET /printbox/devices/:id/firmware-check.
router.get("/printbox-firmware", platformAuthMiddleware, printboxFirmwareController.list);
router.post(
  "/printbox-firmware",
  platformAuthMiddleware,
  uploadFirmwareMiddleware,
  printboxFirmwareController.publish
);
router.delete("/printbox-firmware/:id", platformAuthMiddleware, printboxFirmwareController.remove);

// CRM de prospeccion (doc: visitas a locales en persona) - ver salesLead.service.ts.
router.get("/sales-leads", platformAuthMiddleware, salesLeadController.list);
router.post("/sales-leads", platformAuthMiddleware, salesLeadController.create);
router.patch("/sales-leads/:id", platformAuthMiddleware, salesLeadController.update);
router.delete("/sales-leads/:id", platformAuthMiddleware, salesLeadController.remove);

export default router;
