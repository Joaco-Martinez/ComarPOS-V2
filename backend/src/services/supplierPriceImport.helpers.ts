/**
 * Importacion de precios de un proveedor desde Excel: funciones puras
 * (lectura de celdas, deteccion de columnas, cruce con productos y calculo de
 * precios). La parte que toca la DB vive en supplierPriceImport.service.ts.
 */
import ExcelJS from "exceljs";
import { normalizeSku } from "./product/product.helpers";

export const MAX_IMPORT_ROWS = 20000;
const MAX_IMPORT_COLUMNS = 60;
const HEADER_SCAN_ROWS = 40;
// Variacion a partir de la cual se avisa en la vista previa.
const BIG_CHANGE_PCT = 50;

export type CellValue = string | number | null;
export type SheetRow = { rowNumber: number; cells: CellValue[] };

export type ImportTarget = "cost" | "sale";
export type SaleMode = "keep" | "proportional" | "markup";
export type PriceOptions = {
  target: ImportTarget;
  /** Solo con target "cost": que hacer con el precio de venta. */
  saleMode: SaleMode;
  markupPct: number;
  /** % que se suma/resta al precio del archivo (ej. 21 si viene sin IVA). */
  adjustPct: number;
};

export type ImportProduct = {
  id: string;
  name: string;
  sku: string | null;
  saleUnit: "UNIT" | "KG";
  price: number;
  pricePerKg: number | null;
  purchasePrice: number;
  supplierId: string | null;
  parentId: string | null;
  hasVariants: boolean;
};

export type Columns = { code: number | null; name: number | null; price: number | null };

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function normalizeText(raw: unknown): string {
  return String(raw ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function cellToValue(value: ExcelJS.CellValue): CellValue {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") return value.trim() || null;
  if (typeof value !== "object" || value instanceof Date) return null;
  if ("richText" in value) return value.richText.map((t) => t.text).join("").trim() || null;
  if ("result" in value) return cellToValue(value.result as ExcelJS.CellValue);
  if ("text" in value) return cellToValue(value.text as ExcelJS.CellValue);
  return null;
}

export function readSheetRows(sheet: ExcelJS.Worksheet): SheetRow[] {
  const rows: SheetRow[] = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    const cells: CellValue[] = [];
    const last = Math.min(row.cellCount, MAX_IMPORT_COLUMNS);
    for (let c = 1; c <= last; c++) cells.push(cellToValue(row.getCell(c).value));
    if (cells.some((c) => c !== null)) rows.push({ rowNumber, cells });
  });
  return rows;
}

/**
 * Precio escrito como numero o como texto ("$ 1.234,56", "1234.56",
 * "1.234"). Con un solo separador manda el uso argentino: la coma es decimal
 * y el punto seguido de 3 digitos es de miles. Devuelve null si no es un
 * precio en pesos valido (incluye los que vienen marcados en dolares).
 */
export function parsePrice(value: CellValue): number | null {
  if (typeof value === "number") return value > 0 ? value : null;
  if (!value) return null;

  let s = value
    .replace(/\s/g, "")
    .replace(/^(ars|ar\$|\$)/i, "")
    .replace(/(ars|\$|,-|\.-)$/i, "");
  if (!/^\d[\d.,]*$/.test(s)) return null;

  const comma = s.lastIndexOf(",");
  const dot = s.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) {
    s = comma > dot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (comma >= 0) {
    s = s.indexOf(",") === comma ? s.replace(",", ".") : s.replace(/,/g, "");
  } else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, "");
  }

  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

// En orden de preferencia.
const PRICE_HEADERS = [/\bcosto\b/, /\bneto\b/, /\bprecio\b/, /\bp\.? ?unit/, /\bimporte\b/, /\bprecios\b|\blista\b|\bvalor\b/];
const PUBLIC_PRICE = /sugerido|publico|pvp|venta/;
const CODE_HEADERS = /\b(sku|ean\d*|codigos?|cod|barras?|ref|referencia|art)\b/;
const NAME_HEADERS = [/\bdescripcion\b/, /\bproductos?\b|\bnombre\b/, /\bdetalle\b|\barticulos?\b/];

function findByPreference(headers: string[], patterns: RegExp[], skip: (h: string, i: number) => boolean) {
  for (const pattern of patterns) {
    const i = headers.findIndex((h, idx) => h && !skip(h, idx) && pattern.test(h));
    if (i >= 0) return i;
  }
  return null;
}

/** Busca la fila de titulos (los proveedores suelen poner logo/fecha arriba). */
export function detectHeader(rows: SheetRow[]) {
  for (let index = 0; index < Math.min(rows.length, HEADER_SCAN_ROWS); index++) {
    const headers = rows[index].cells.map((c) => (typeof c === "string" && c.length <= 40 ? normalizeText(c) : ""));

    // "Articulo" es el codigo cuando ademas hay una columna "Descripcion".
    const hasDescription = headers.some((h) => /\bdescripcion\b/.test(h));
    const codes = headers.flatMap((h, i) =>
      CODE_HEADERS.test(h) || (hasDescription && /^articulo$/.test(h)) ? [i] : []
    );
    const isCode = (_h: string, i: number) => codes.includes(i);
    const price =
      findByPreference(headers, PRICE_HEADERS, (h, i) => isCode(h, i) || PUBLIC_PRICE.test(h)) ??
      findByPreference(headers, [...PRICE_HEADERS, /pvp/], isCode);
    const name = findByPreference(headers, NAME_HEADERS, (h, i) => isCode(h, i) || i === price);

    if (price !== null && (codes.length > 0 || name !== null)) return { index, codes, name, price };
  }
  return null;
}

export function columnLetter(index: number): string {
  let n = index + 1;
  let out = "";
  while (n > 0) {
    out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

const skuKey = (raw: unknown) => normalizeSku(String(raw ?? "")).toUpperCase();
const stripZeros = (key: string) => key.replace(/^0+(?=.)/, "");

function indexBy(products: ImportProduct[], key: (p: ImportProduct) => string) {
  const map = new Map<string, ImportProduct[]>();
  for (const p of products) {
    const k = key(p);
    if (!k) continue;
    const list = map.get(k);
    if (list) list.push(p);
    else map.set(k, [p]);
  }
  return map;
}

/**
 * Cruza por codigo (SKU) y, si no aparece, por nombre exacto. Solo acepta
 * coincidencias unicas: ante la duda no se toca ningun precio. Los ceros a
 * la izquierda se ignoran como segunda opcion porque Excel los come.
 */
export function buildMatcher(products: ImportProduct[]) {
  const bySku = indexBy(products, (p) => skuKey(p.sku));
  const bySkuNoZeros = indexBy(products, (p) => stripZeros(skuKey(p.sku)));
  const byName = indexBy(products, (p) => normalizeText(p.name));
  const only = (list?: ImportProduct[]) => (list?.length === 1 ? list[0] : null);

  return (code: CellValue, name: CellValue): { product: ImportProduct; by: "code" | "name" } | null => {
    const key = skuKey(code);
    const byCode = key ? only(bySku.get(key)) ?? only(bySkuNoZeros.get(stripZeros(key))) : null;
    if (byCode) return { product: byCode, by: "code" };
    const text = normalizeText(name);
    const named = text ? only(byName.get(text)) : null;
    return named ? { product: named, by: "name" } : null;
  };
}

export function currentSalePrice(p: Pick<ImportProduct, "saleUnit" | "price" | "pricePerKg">) {
  return p.saleUnit === "KG" ? p.pricePerKg ?? 0 : p.price;
}

/** null = ese campo no se toca. */
export function computeNewPrices(product: ImportProduct, filePrice: number, options: PriceOptions) {
  const value = round2(filePrice * (1 + options.adjustPct / 100));
  if (options.target === "sale") return { cost: null, sale: value };

  let sale: number | null = null;
  if (options.saleMode === "markup") {
    sale = round2(value * (1 + options.markupPct / 100));
  } else if (options.saleMode === "proportional" && product.purchasePrice > 0) {
    sale = round2((currentSalePrice(product) * value) / product.purchasePrice);
  }
  return { cost: value, sale: sale !== null && sale > 0 ? sale : null };
}

export type PriceChange = {
  productId: string;
  name: string;
  sku: string | null;
  saleUnit: "UNIT" | "KG";
  rowNumber: number;
  matchedBy: "code" | "name";
  currentCost: number;
  newCost: number | null;
  currentSale: number;
  newSale: number | null;
  changed: boolean;
  bigChange: boolean;
};

export type FileRow = { rowNumber: number; code: string; name: string };

const differs = (next: number | null, current: number) => next !== null && Math.abs(next - current) >= 0.005;
const isBig = (next: number | null, current: number) =>
  next !== null && current > 0 && Math.abs(next / current - 1) * 100 > BIG_CHANGE_PCT;

/**
 * Arma el resultado completo de la importacion. `products` son todos los
 * activos del negocio: los de otro proveedor (o sin proveedor) no se
 * actualizan, pero se informan aparte para que se los pueda vincular.
 */
export function buildImportPlan(
  rows: SheetRow[],
  columns: Columns,
  products: ImportProduct[],
  supplierId: string,
  options: PriceOptions
) {
  const own = products.filter((p) => p.supplierId === supplierId);
  const matchOwn = buildMatcher(own);
  const matchOther = buildMatcher(products.filter((p) => p.supplierId !== supplierId));

  const matched = new Map<string, { product: ImportProduct; price: number; row: FileRow; by: "code" | "name" }>();
  const conflictIds = new Set<string>();
  const seenIds = new Set<string>();
  const conflicts: FileRow[] = [];
  const invalid: FileRow[] = [];
  const unmatched: FileRow[] = [];
  const notLinked: (FileRow & { productId: string })[] = [];

  for (const { rowNumber, cells } of rows) {
    const at = (i: number | null) => (i === null ? null : cells[i] ?? null);
    const code = at(columns.code);
    const name = at(columns.name);
    if (code === null && name === null) continue;

    const row: FileRow = { rowNumber, code: String(code ?? ""), name: String(name ?? "") };
    const price = parsePrice(at(columns.price));
    const match = matchOwn(code, name);

    if (!match) {
      if (price === null) continue; // titulos de rubro, notas al pie, etc.
      const other = matchOther(code, name);
      if (other) notLinked.push({ ...row, productId: other.product.id });
      else unmatched.push(row);
      continue;
    }

    const { product, by } = match;
    seenIds.add(product.id);
    if (price === null) {
      invalid.push(row);
      continue;
    }

    const previous = matched.get(product.id);
    if (!previous) {
      matched.set(product.id, { product, price, row, by });
    } else if (Math.abs(previous.price - price) >= 0.005) {
      if (!conflictIds.has(product.id)) conflicts.push(previous.row);
      conflictIds.add(product.id);
      conflicts.push(row);
    }
  }

  const changes: PriceChange[] = [];
  for (const { product, price, row, by } of matched.values()) {
    if (conflictIds.has(product.id)) continue;
    const next = computeNewPrices(product, price, options);
    const currentSale = currentSalePrice(product);
    changes.push({
      productId: product.id,
      name: product.name,
      sku: product.sku,
      saleUnit: product.saleUnit,
      rowNumber: row.rowNumber,
      matchedBy: by,
      currentCost: product.purchasePrice,
      newCost: next.cost,
      currentSale,
      newSale: next.sale,
      changed: differs(next.cost, product.purchasePrice) || differs(next.sale, currentSale),
      bigChange: isBig(next.cost, product.purchasePrice) || isBig(next.sale, currentSale),
    });
  }

  return {
    changes,
    unmatched,
    notLinked,
    invalid,
    conflicts,
    // Una variante no "falta" si en el archivo vino su producto principal.
    missingFromFile: own.filter((p) => !seenIds.has(p.id) && !(p.parentId && seenIds.has(p.parentId))).length,
    linkedCount: own.length,
  };
}
