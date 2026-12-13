import { Router } from "express";
import { authController } from "../controllers/auth.controller";
import { authMiddleware, requireRole } from "../middleware/auth";
import { loginRateLimiter, emailVerificationRateLimiter } from "../middleware/rateLimit";

const router = Router();

router.post("/register", loginRateLimiter, authController.register);
router.post("/login", loginRateLimiter, authController.login);
// Ingreso con Google (ID token de Google Identity Services, ver
// services/googleAuth.service.ts).
router.post("/google", loginRateLimiter, authController.loginWithGoogle);
// Confirmacion de email del alta self-service (ver
// services/emailVerification.service.ts).
router.post("/verify-email", loginRateLimiter, authController.verifyEmail);
router.post("/resend-verification", emailVerificationRateLimiter, authController.resendVerification);
router.post("/logout", authController.logout);
router.get("/me", authController.me);
router.post("/change-password", authMiddleware, authController.changePassword);
router.patch("/me/quick-access", authMiddleware, authController.updateQuickAccess);
// Contador con acceso a varios negocios: listar y cambiar de negocio sin
// cerrar sesion (ver services/tenantAccess.service.ts).
router.get("/tenants", authMiddleware, authController.listTenants);
router.post("/switch-tenant", authMiddleware, authController.switchTenant);

router.delete(
  "/:id",
  authMiddleware,
  requireRole("ADMIN"),
  authController.deleteUser
);

export default router;
