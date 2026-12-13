import { Request, Response, NextFunction } from "express";
import { trialSignupService } from "../services/trialSignup.service";
import { authService } from "../services/auth.service";

export const trialSignupController = {
  async signup(req: Request, res: Response, next: NextFunction) {
    try {
      const { businessName, adminName, adminEmail, adminPassword, phone, planId, businessType, presetSelection, googleCredential, mode } = req.body;

      const { tenant, admin, requiresEmailVerification, emailSent } = await trialSignupService.signup({
        businessName,
        adminName,
        adminEmail,
        adminPassword,
        phone,
        planId,
        businessType,
        presetSelection,
        googleCredential: typeof googleCredential === "string" ? googleCredential : undefined,
        mode: mode === "direct" ? "direct" : "trial",
      });

      // Alta con Google: el email ya esta verificado, se deja la sesion
      // iniciada directamente (mismo resultado que /auth/google).
      let user = null;
      if (googleCredential && !requiresEmailVerification) {
        user = await authService.loginWithGoogle(googleCredential, res);
      }

      res.status(201).json({
        ok: true,
        content: {
          tenantSlug: tenant.slug,
          tenantName: tenant.name,
          trialEndsAt: tenant.trialEndsAt,
          email: admin.email,
          requiresEmailVerification,
          emailSent,
          user,
        },
      });
    } catch (err) {
      next(err);
    }
  },
};
