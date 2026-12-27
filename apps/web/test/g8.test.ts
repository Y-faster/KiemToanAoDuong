import { buildG8Workbook, g8Bytes } from "@kiemtoan/report/g8";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { buildInput } from "../lib/build-input";
import { evaluateCost } from "../lib/cost";
import { G8_NORMS, buildG8 } from "../lib/g8";
import { draftFromInput, newPricing, newProject, newSegment, type Pricing } from "../lib/model";
import { REFERENCE_PRICES, applyReferencePrices } from "../lib/reference-prices";
import { g3Input, g3Traffic } from "./g3";

const plain = draftFromInput(g3Input, g3Traffic, "PA1", "a");
const alt = { ...plain, subbaseLayers: plain.subbaseLayers.map((l) => ({ ...l, material: "granular" as const })) };
function costing(pricing: Pricing) {
  const build = buildInput(alt);
  const ev = evaluateCost(pricing, alt, build);
  if (!build.ok || ev.state !== "ok") throw new Error("không tính được khối lượng");
  return { rows: ev.rows, input: build.input };
}
const empty = newPricing("2026-12-27");
const book = applyReferencePrices(empty, costing(empty).rows, costing(empty).input, "2026-12-27");
const make = (area: number, pricing: Pricing = book) => buildG8(newProject("Dự án mẫu"), newSegment("Đoạn 1"), alt, costing(pricing).rows, pricing, area);

describe("file nhập G8", () => {
  it("bảng mã khớp đơn vị quy đổi của bộ đơn giá mẫu", () => {
    for (const r of REFERENCE_PRICES.items.filter((i) => i.normCode !== undefined)) {
      expect(G8_NORMS.norms.find((n) => n.code === r.normCode), r.normCode).toMatchObject({ unit: r.unit, unitsPerNorm: r.unitsPerNorm });
    }
    expect(G8_NORMS.normDocument).toBe(REFERENCE_PRICES.normDocument);
  });

  it("khối lượng theo đơn vị định mức, diễn giải ra đúng khối lượng", () => {
    const { sheet } = make(1000);
    const get = (code: string) => sheet.lines.find((l) => l.code === code);
    expect(get("AD.11232")).toMatchObject({ unit: "100m3", quantity: 1.5, expression: "1000*0,15/100 = 1,5" });
    expect(get("AF.38216")).toMatchObject({ unit: "m3", quantity: 240, normCode: "AF.38210", mortarCode: "C3226" });
    expect(get("AF.82411")?.quantity).toBeCloseTo(1.024, 7);
    expect(get("AF.69210")?.unit).toBe("tấn");
    expect(get("TT")).toMatchObject({ unit: "m2", quantity: 1000, laborPrice: 5000 });
    for (const l of sheet.lines) {
      const [left = "", right = ""] = l.expression.replaceAll(",", ".").split(" = ");
      const [product = "", per = "1"] = left.split("/");
      const value = product.split("*").reduce((a, x) => a * Number(x), 1) / Number(per);
      expect(Number(right)).toBeCloseTo(l.quantity, 7);
      expect(value).toBeCloseTo(l.quantity, 6);
    }
  });

  it("mã lạ, khác đơn vị hoặc chưa gán: ghi dòng tạm tính và báo, không đoán đơn vị", () => {
    const strange: Pricing = { ...book, items: book.items.map((i) => (i.id === "ref-curing" ? { ...i, normCode: "XX.00000" } : i)) };
    const { sheet, notes } = make(1000, strange);
    const curing = sheet.lines.find((l) => l.name.startsWith("Bảo dưỡng"));
    expect(curing).toMatchObject({ code: "TT", unit: "m2", quantity: 1000 });
    expect(curing?.laborPrice).toBeUndefined();
    expect(notes.some((n) => n.includes("XX.00000"))).toBe(true);
    expect(make(1000, empty).sheet.lines.every((l) => l.code === "TT" && l.laborPrice === undefined)).toBe(true);
  });

  it("bố cục sheet Công trình đúng file đã nhập được vào G8", async () => {
    const { sheet } = make(1);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(new Uint8Array(await g8Bytes(sheet)).buffer);
    const ws = wb.getWorksheet("Công trình");
    if (ws === undefined) throw new Error("thiếu sheet");
    const v = (a: string) => ws.getCell(a).value;
    expect(v("E4")).toBe("Mã hiệu\ncông tác");
    expect(v("P4")).toBe("Khối lượng");
    expect(v("E6")).toBe("HM");
    ws.eachRow((r) => r.eachCell((c) => expect(c.font.name, c.address).toBe("Times New Roman")));
    const row = [7, 9, 11, 13, 15, 17, 19, 21, 23, 25].find((r) => v(`E${r}`) === "AD.11232") ?? 0;
    expect(v(`G${row}`)).toBe("100m3");
    expect(v(`P${row}`)).toEqual({ formula: `ROUND(SUM(O${row}:O${row + 1}),7)`, result: 0.0015 });
    expect(v(`F${row + 1}`)).toBe("KL: 1*0,15/100 = 0,0015");
    expect(v(`O${row + 1}`)).toBe(0.0015);
    const end = 7 + 2 * sheet.lines.length;
    expect(v(`E${end}`)).toBe("THM");
    expect(buildG8Workbook(sheet).worksheets).toHaveLength(1);
  });
});
