import { Request, Response, NextFunction } from "express";
import crypto from "crypto";

/**
 * Auth server-to-server para integraciones propias (hoy: el sistema de
 * mensualidades de Joaco, que lee los negocios y sus pagos para llevar los
 * numeros del mes). No usa JWT ni cookies: la otra app manda la clave en el
 * header `x-integration-key`, que tiene que coincidir con
 * MENSUALIDADES_INTEGRATION_KEY. Sin la variable cargada (o con menos de 32
 * caracteres) el endpoint queda apagado (404), asi no queda expuesto por
 * defecto en ningun entorno.
 */
export function integrationKeyMiddleware(req: Request, res: Response, next: NextFunction) {
  const expected = process.env.MENSUALIDADES_INTEGRATION_KEY;
  if (!expected || expected.length < 32) {
    return res.status(404).json({ message: "Not found" });
  }

  const received = req.header("x-integration-key") || "";
  const a = crypto.createHash("sha256").update(received).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  if (!received || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ message: "Clave de integración inválida" });
  }

  next();
}
