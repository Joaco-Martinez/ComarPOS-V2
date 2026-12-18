import { Request, Response, NextFunction } from "express";
import multer from "multer";
import { currentTenantId, runWithTenant } from "../context/tenantContext";

const MAX_FILE_MB = 10;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: 1 },
}).single("file");

/**
 * Sube un Excel a memoria. Se monta DESPUES de authMiddleware (asi nadie sin
 * sesion puede mandar archivos) y por eso restablece el contexto de tenant,
 * que multer puede perder (ver comentario en product.routes.ts).
 */
export function excelUpload(req: Request, res: Response, next: NextFunction) {
  const tenantId = currentTenantId();
  upload(req, res, (err: any) =>
    runWithTenant(tenantId, () => {
      if (!err) return next();
      const message =
        err.code === "LIMIT_FILE_SIZE" ? `El archivo supera los ${MAX_FILE_MB} MB` : "No se pudo recibir el archivo";
      return next(Object.assign(new Error(message), { status: 400 }));
    })
  );
}
