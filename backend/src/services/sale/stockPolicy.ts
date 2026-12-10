/**
 * Politica de stock por request (AsyncLocalStorage). Por defecto una venta
 * sin stock suficiente se rechaza (comportamiento de siempre). ComarPOS
 * Gastro puede pedir "permitir negativo" al cobrar una mesa (la comida ya se
 * sirvio): manda el header X-Gastro-Stock-Override con un JWT corto firmado
 * con el mismo JWT_SECRET (purpose "gastro-stock-override", mismo tenant).
 * En ese caso el faltante se descuenta igual de la ubicacion de la venta
 * (queda negativo) y se informa en stockShortages.
 */
import { AsyncLocalStorage } from "async_hooks";
import jwt from "jsonwebtoken";

export type StockShortage = {
  productId: string;
  productName: string;
  locationName: string;
  missing: number;
  missingKg: number;
};

type StockPolicy = { allowNegative: boolean; shortages: StockShortage[] };

const storage = new AsyncLocalStorage<StockPolicy>();

export function runWithStockPolicy<T>(policy: { allowNegative: boolean }, fn: () => Promise<T>): Promise<T> {
  return storage.run({ allowNegative: policy.allowNegative, shortages: [] }, fn);
}

export function currentStockPolicy(): StockPolicy | undefined {
  return storage.getStore();
}

export function recordStockShortage(s: StockShortage) {
  const policy = storage.getStore();
  if (!policy) return;
  // allocateStockLines corre dos veces por venta (validacion + descuento): sin duplicar.
  const existing = policy.shortages.find((x) => x.productId === s.productId);
  if (existing) {
    existing.missing = Math.max(existing.missing, s.missing);
    existing.missingKg = Math.max(existing.missingKg, s.missingKg);
  } else {
    policy.shortages.push(s);
  }
}

/** true si el header trae un override valido de Gastro para este tenant. */
export function isValidGastroStockOverride(header: unknown, tenantId: string | null | undefined): boolean {
  if (typeof header !== "string" || !header || !tenantId || !process.env.JWT_SECRET) return false;
  try {
    const payload = jwt.verify(header, process.env.JWT_SECRET) as { purpose?: string; tenantId?: string };
    return payload?.purpose === "gastro-stock-override" && payload.tenantId === tenantId;
  } catch {
    return false;
  }
}
