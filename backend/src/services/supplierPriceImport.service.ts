/**
 * Actualizacion de precios de un proveedor desde el Excel que manda el
 * proveedor. preview() no escribe nada; apply() recalcula lo mismo a partir
 * del mismo archivo y opciones (no confia en precios que mande el cliente) y
 * guarda todo en una sola transaccion: o se actualizan todos o ninguno.
 */
import ExcelJS from "exceljs";
import { Prisma } from "@prisma/client";
import prisma from "../prisma";
import { tenantScope } from "../utils/tenantScope";
import { currentTenantId } from "../context/tenantContext";
import { priceListService } from "./priceList.service";
import { propagateParentToVariants } from "./product/product.variants";
import { costDiffersFromParent, pricesDifferFromParent } from "./product/product.variants.helpers";
import {
  buildImportPlan,
  buildMatcher,
  columnLetter,
  detectHeader,
  ImportProduct,
  MAX_IMPORT_ROWS,
  PriceOptions,
  readSheetRows,
} from "./supplierPriceImport.helpers";

const MAX_LISTED_ROWS = 200;

type UploadedFile = Express.Multer.File | undefined;

const badRequest = (message: string, status = 400) => Object.assign(new Error(message), { status });

function parsePct(raw: unknown, label: string) {
  if (raw === undefined || raw === null || raw === "") return 0;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= -100 || n > 10000) throw badRequest(`${label}: porcentaje inválido`);
  return n;
}

// undefined = no vino (se detecta sola); null = "ninguna".
function parseColumn(raw: unknown): number | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === "" || raw === null) return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw badRequest("Columna inválida");
  return n;
}

function parseOptions(body: any): PriceOptions {
  return {
    target: body.target === "sale" ? "sale" : "cost",
    saleMode: body.saleMode === "proportional" || body.saleMode === "markup" ? body.saleMode : "keep",
    markupPct: parsePct(body.markupPct, "Ganancia"),
    adjustPct: parsePct(body.adjustPct, "Ajuste"),
  };
}

async function loadWorkbook(buffer: Buffer) {
  // Firma OLE2: .xls de Excel 97-2003, o un .xlsx con contraseña.
  if (buffer.subarray(0, 4).toString("hex") === "d0cf11e0") {
    throw badRequest(
      "El archivo está en el formato viejo de Excel (.xls) o tiene contraseña. Abrilo en Excel, elegí Guardar como → Libro de Excel (.xlsx) y volvé a subirlo."
    );
  }
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as any);
  } catch {
    throw badRequest("No se pudo leer el archivo. Tiene que ser un Excel .xlsx.");
  }
  return workbook;
}

async function analyze(supplierId: string, file: UploadedFile, body: any) {
  if (!file) throw badRequest("Elegí un archivo de Excel");
  const options = parseOptions(body);

  const supplier = await prisma.supplier.findFirst({ where: { id: supplierId, ...tenantScope() } });
  if (!supplier) throw badRequest("Proveedor no encontrado", 404);

  const workbook = await loadWorkbook(file.buffer);
  const sheets = workbook.worksheets
    .map((ws) => ({ name: ws.name, rows: readSheetRows(ws) }))
    .filter((s) => s.rows.length > 0);
  if (sheets.length === 0) throw badRequest("El archivo está vacío");

  const sheet = body.sheet
    ? sheets.find((s) => s.name === body.sheet)
    : sheets.find((s) => detectHeader(s.rows)) ?? sheets[0];
  if (!sheet) throw badRequest("No se encontró esa hoja en el archivo");
  if (sheet.rows.length > MAX_IMPORT_ROWS) {
    throw badRequest(`La hoja tiene demasiadas filas (máximo ${MAX_IMPORT_ROWS})`);
  }

  const products: ImportProduct[] = await prisma.product.findMany({
    where: { isActive: true, ...tenantScope() },
    select: {
      id: true, name: true, sku: true, saleUnit: true, price: true, pricePerKg: true,
      purchasePrice: true, supplierId: true, parentId: true, hasVariants: true,
    },
  });

  const header = detectHeader(sheet.rows);
  const dataRows = header ? sheet.rows.slice(header.index + 1) : sheet.rows;

  // Con varias columnas de codigo (interno, EAN...) sirve la que mas
  // coincide con los SKU cargados.
  let detectedCode = header?.codes[0] ?? null;
  if (header && header.codes.length > 1) {
    const match = buildMatcher(products.filter((p) => p.supplierId === supplierId));
    let best = 0;
    for (const col of header.codes) {
      const hits = dataRows.filter((r) => match(r.cells[col] ?? null, null)).length;
      if (hits > best) {
        best = hits;
        detectedCode = col;
      }
    }
  }

  const given = {
    code: parseColumn(body.codeCol),
    name: parseColumn(body.nameCol),
    price: parseColumn(body.priceCol),
  };
  const columns = {
    code: given.code === undefined ? detectedCode : given.code,
    name: given.name === undefined ? header?.name ?? null : given.name,
    price: given.price === undefined ? header?.price ?? null : given.price,
  };
  const ready = columns.price !== null && (columns.code !== null || columns.name !== null);

  const width = sheet.rows.reduce((max, r) => Math.max(max, r.cells.length), 0);
  const availableColumns = Array.from({ length: width }, (_, index) => ({
    index,
    title: header ? sheet.rows[header.index].cells[index] : null,
    sample: dataRows.find((r) => r.cells[index] != null)?.cells[index],
  }))
    .filter((c) => c.title != null || c.sample != null)
    .map((c) => ({
      index: c.index,
      label: `${columnLetter(c.index)}: ${String(c.title ?? `ej. ${c.sample}`).slice(0, 40)}`,
    }));

  return {
    options,
    sheetNames: sheets.map((s) => s.name),
    sheet: sheet.name,
    availableColumns,
    columns,
    plan: ready ? buildImportPlan(dataRows, columns, products, supplierId, options) : null,
    productsById: new Map(products.map((p) => [p.id, p])),
  };
}

export const supplierPriceImportService = {
  async preview(supplierId: string, file: UploadedFile, body: any) {
    const { plan, sheetNames, sheet, availableColumns, columns } = await analyze(supplierId, file, body);
    const listed = <T>(rows: T[]) => ({ count: rows.length, rows: rows.slice(0, MAX_LISTED_ROWS) });

    return {
      sheets: sheetNames,
      sheet,
      availableColumns,
      columns,
      result: plan && {
        changes: plan.changes.filter((c) => c.changed),
        unchangedCount: plan.changes.filter((c) => !c.changed).length,
        unmatched: listed(plan.unmatched),
        notLinked: listed(plan.notLinked),
        invalid: listed(plan.invalid),
        conflicts: listed(plan.conflicts),
        missingFromFile: plan.missingFromFile,
        linkedCount: plan.linkedCount,
      },
    };
  },

  async apply(supplierId: string, file: UploadedFile, body: any) {
    const { plan, options, productsById } = await analyze(supplierId, file, body);
    if (!plan) throw badRequest("Elegí la columna del precio y la del código o el nombre");

    let excluded: Set<string>;
    try {
      excluded = new Set<string>(JSON.parse(body.excludedIds || "[]"));
    } catch {
      throw badRequest("Lista de productos excluidos inválida");
    }

    const included = plan.changes.filter((c) => !excluded.has(c.productId));
    const changed = included.filter((c) => c.changed);
    if (changed.length === 0) throw badRequest("No hay precios para actualizar");

    // Al actualizar un producto principal su precio baja a las variantes; las
    // que tienen fila propia se reescriben despues aunque no cambien, si no
    // quedarian pisadas por el del principal.
    const changedIds = new Set(changed.map((c) => c.productId));
    const parentIdOf = (id: string) => productsById.get(id)?.parentId ?? null;
    const toWrite = included
      .filter((c) => c.changed || changedIds.has(parentIdOf(c.productId) ?? ""))
      .sort((a, b) => Number(Boolean(parentIdOf(a.productId))) - Number(Boolean(parentIdOf(b.productId))));

    const defaultList = await priceListService.ensureDefaultPriceList(currentTenantId());

    await prisma.$transaction(
      async (tx) => {
        const sellableIds = new Set<string>();

        for (const change of toWrite) {
          const parentId = parentIdOf(change.productId);
          const data: Prisma.ProductUncheckedUpdateInput = {};

          if (change.newCost !== null) data.purchasePrice = change.newCost;
          if (change.newSale !== null) {
            // Mismos espejos que product.write.ts / bulkPriceUpdate.
            if (change.saleUnit === "KG") {
              data.pricePerKg = data.clientPricePerKg = data.wholesalePricePerKg = change.newSale;
            } else {
              data.price = data.clientPrice = data.wholesalePrice = change.newSale;
            }
          }

          const parent = parentId ? await tx.product.findUnique({ where: { id: parentId } }) : null;
          if (parent && change.newCost !== null) {
            data.customCost = costDiffersFromParent(parent, change.newCost);
          }
          if (parent && change.newSale !== null) {
            data.customPrice = pricesDifferFromParent(
              parent,
              change.saleUnit === "KG"
                ? { pricePerKg: change.newSale, wholesalePricePerKg: change.newSale }
                : { price: change.newSale, wholesalePrice: change.newSale }
            );
          }

          await tx.product.update({ where: { id: change.productId }, data });

          if (productsById.get(change.productId)?.hasVariants) {
            for (const id of await propagateParentToVariants(tx, change.productId)) sellableIds.add(id);
          } else {
            sellableIds.add(change.productId);
          }
        }

        // La lista default espeja el precio del producto (el producto
        // principal no tiene fila: no se vende).
        if (options.target === "sale" || options.saleMode !== "keep") {
          const rows = await tx.product.findMany({
            where: { id: { in: [...sellableIds] } },
            select: { id: true, price: true, pricePerKg: true },
          });
          for (const { id, price, pricePerKg } of rows) {
            await tx.priceListItem.upsert({
              where: { priceListId_productId: { priceListId: defaultList.id, productId: id } },
              update: { price, pricePerKg },
              create: { priceListId: defaultList.id, productId: id, price, pricePerKg },
            });
          }
        }
      },
      { timeout: 120000, maxWait: 15000 }
    );

    return { ok: true, count: changed.length };
  },
};
