import ExcelJS from "exceljs";
import {
  buildImportPlan,
  computeNewPrices,
  detectHeader,
  ImportProduct,
  parsePrice,
  PriceOptions,
  readSheetRows,
} from "../supplierPriceImport.helpers";

const product = (over: Partial<ImportProduct>): ImportProduct => ({
  id: "p", name: "Producto", sku: null, saleUnit: "UNIT", price: 200, pricePerKg: null,
  purchasePrice: 100, supplierId: "s1", parentId: null, hasVariants: false, ...over,
});
const costOnly: PriceOptions = { target: "cost", saleMode: "keep", markupPct: 0, adjustPct: 0 };

describe("parsePrice", () => {
  it.each([
    [1234.5, 1234.5],
    ["$ 1.234,56", 1234.56],
    ["1,234.56", 1234.56],
    ["1234.56", 1234.56],
    ["1.234", 1234],
    ["1.234.567", 1234567],
    ["0.500", 0.5],
    ["950,5", 950.5],
    ["$1500.-", 1500],
  ])("%p -> %p", (input, expected) => expect(parsePrice(input)).toBe(expected));

  it.each([[null], [0], [-5], ["consultar"], ["USD 10"], ["U$S 10"], ["10%"]])("rechaza %p", (input) =>
    expect(parsePrice(input)).toBeNull()
  );
});

describe("readSheetRows + detectHeader", () => {
  it("encuentra los titulos debajo del encabezado del proveedor", () => {
    const ws = new ExcelJS.Workbook().addWorksheet("Lista");
    ws.addRow(["DISTRIBUIDORA SA"]);
    ws.addRow([]);
    ws.addRow(["Código", "Descripción", "Precio sugerido", "Precio neto"]);
    ws.addRow(["A-1", { richText: [{ text: "Yer" }, { text: "ba" }] }, 300, { formula: "C4/2", result: 150 }]);
    const rows = readSheetRows(ws);
    expect(detectHeader(rows)).toEqual({ index: 1, codes: [0], name: 1, price: 3 });
    expect(rows[2]).toEqual({ rowNumber: 4, cells: ["A-1", "Yerba", 300, 150] });
  });

  it("toma Articulo como codigo si hay Descripcion, y como nombre si no", () => {
    const detect = (cells: string[]) => detectHeader([{ rowNumber: 1, cells }]);
    expect(detect(["Artículo", "Descripción", "Precio"])).toMatchObject({ codes: [0], name: 1, price: 2 });
    expect(detect(["Artículo", "PVP"])).toMatchObject({ codes: [], name: 0, price: 1 });
  });

  it("devuelve null sin titulos reconocibles", () => {
    expect(detectHeader([{ rowNumber: 1, cells: ["A1", "Yerba", 150] }])).toBeNull();
  });
});

describe("computeNewPrices", () => {
  it("solo costo no toca la venta", () => {
    expect(computeNewPrices(product({}), 120, costOnly)).toEqual({ cost: 120, sale: null });
  });

  it("suma el ajuste (IVA) al precio del archivo", () => {
    expect(computeNewPrices(product({}), 100, { ...costOnly, adjustPct: 21 })).toEqual({ cost: 121, sale: null });
  });

  it("proporcional mantiene el margen y no toca la venta sin costo previo", () => {
    const options: PriceOptions = { ...costOnly, saleMode: "proportional" };
    expect(computeNewPrices(product({}), 110, options)).toEqual({ cost: 110, sale: 220 });
    expect(computeNewPrices(product({ purchasePrice: 0 }), 110, options)).toEqual({ cost: 110, sale: null });
    const kg = product({ saleUnit: "KG", price: 0, pricePerKg: 500 });
    expect(computeNewPrices(kg, 110, options)).toEqual({ cost: 110, sale: 550 });
  });

  it("ganancia fija sobre el costo nuevo", () => {
    expect(computeNewPrices(product({}), 100, { ...costOnly, saleMode: "markup", markupPct: 40 })).toEqual({
      cost: 100,
      sale: 140,
    });
  });
});

describe("buildImportPlan", () => {
  const products = [
    product({ id: "1", name: "Yerba 1kg", sku: "ABC123" }),
    product({ id: "2", name: "Azúcar", sku: "00045" }),
    product({ id: "3", name: "Fideos", sku: "F1" }),
    product({ id: "4", name: "Arroz", sku: "R1" }),
    product({ id: "5", name: "No viene", sku: "N1" }),
    product({ id: "6", name: "De otro", sku: "X9", supplierId: "s2" }),
    product({ id: "7", name: "Igual", sku: "I1" }),
  ];
  const cells = [
    ["ALMACÉN", null, null],
    ["abc-123", "otra cosa", 150],
    [45, "Azucar comun", 110],
    ["ZZZ", "  FIDEOS ", "$ 260,00"],
    ["R1", "Arroz", 100],
    ["R1", "Arroz", 130],
    ["X9", "De otro", 99],
    ["NUEVO", "Producto nuevo", 80],
    ["I1", "Igual", 100],
    ["I1", "Igual", 100],
  ];
  const plan = buildImportPlan(
    cells.map((c, i) => ({ rowNumber: i + 1, cells: c })),
    { code: 0, name: 1, price: 2 },
    products,
    "s1",
    costOnly
  );

  it("cruza por codigo, sin ceros a la izquierda y por nombre", () => {
    expect(
      plan.changes.filter((c) => c.changed).map((c) => [c.productId, c.matchedBy, c.newCost, c.bigChange])
    ).toEqual([
      ["1", "code", 150, false],
      ["2", "code", 110, false],
      ["3", "name", 260, true],
    ]);
    expect(plan.changes.find((c) => c.productId === "7")?.changed).toBe(false);
  });

  it("no toca repetidos con distinto precio, ajenos ni desconocidos", () => {
    expect(plan.conflicts.map((r) => r.rowNumber)).toEqual([5, 6]);
    expect(plan.notLinked.map((r) => r.productId)).toEqual(["6"]);
    expect(plan.unmatched.map((r) => r.code)).toEqual(["NUEVO"]);
    expect(plan.missingFromFile).toBe(1);
  });
});
