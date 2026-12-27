import type { G8Line, G8Sheet } from "@kiemtoan/report/g8";
import { priceUnitSchema, type QuantityLine } from "@kiemtoan/pave-common";
import { z } from "zod";
import raw from "../data/g8-norms.json";
import type { CostRow } from "./cost";
import type { AlternativeDraft, PriceItemDraft, Pricing, Project, Segment } from "./model";
import { REFERENCE_PRICES } from "./reference-prices";
import { fileSlug } from "./project-file";

/*
 * Khối lượng của phương án → dòng công tác của file nhập G8. Mã định mức lấy từ đơn giá kỹ sư đã gán trong sổ; đơn vị định
 * mức chỉ lấy từ bảng mã đã đối chiếu trong G8 (data/g8-norms.json). Mã chưa có trong bảng thì ghi dòng tạm tính và báo,
 * không đoán đơn vị.
 */

const normsSchema = z.strictObject({
  normDocument: z.string().min(1),
  checkedOn: z.iso.date(),
  norms: z.array(
    z.strictObject({
      code: z.string().min(1),
      /** Đơn vị khối lượng của lõi. */
      unit: priceUnitSchema,
      g8Unit: z.string().min(1),
      unitsPerNorm: z.number().positive(),
      normCode: z.string().min(1).optional(),
      mortarCode: z.string().min(1).optional()
    })
  )
});
export const G8_NORMS = normsSchema.parse(raw);

/** Chuỗi đơn vị G8 cho dòng tạm tính. */
const G8_UNIT = { m3: "m3", m2: "m2", m: "m", kg: "kg", t: "tấn", "cái": "cái" } as const;

const round7 = (x: number): number => Math.round((x + Number.EPSILON) * 1e7) / 1e7;
const text = (x: number): string => new Intl.NumberFormat("vi-VN", { useGrouping: false, maximumFractionDigits: 7 }).format(x);

export interface G8Export {
  sheet: G8Sheet;
  /** Việc kỹ sư cần xử lý sau khi nhập vào G8. */
  notes: string[];
}

/** Lớp kết cấu có khối lượng m³ trên 1 m² chính là chiều dày: ghi chiều dày thật của phương án vào tên công tác. */
function thicknessText(line: QuantityLine): string {
  return line.unit === "m3" && /^(slab-concrete|base:|subbase:)/.test(line.work) ? `, dày ${text(line.quantity * 100)} cm` : "";
}

/** Mã BTXM đã gồm công tác này (đơn giá mẫu bằng 0, người dùng chưa sửa giá). */
function includedIn(price: PriceItemDraft | undefined): string | undefined {
  return price?.unitPrice === 0 ? REFERENCE_PRICES.items.find((r) => r.id === price.id)?.includedIn : undefined;
}

/** G8 làm tròn khối lượng 4 số lẻ; lệch quá mức này thì báo. */
const ROUNDING_LIMIT = 0.005;

export function buildG8(project: Project, segment: Segment, alternative: AlternativeDraft, rows: readonly CostRow[], pricing: Pricing, area: number): G8Export {
  const notes: string[] = [];
  const lines: G8Line[] = [];
  const slabPrice = rows.find((r) => r.line.work === "slab-concrete")?.priceId;
  const slabCode = pricing.items.find((i) => i.id === slabPrice)?.normCode.trim().toUpperCase();
  for (const { line, priceId } of rows) {
    if (line.quantity === 0) continue;
    const assigned = pricing.items.find((i) => i.id === priceId);
    // Đơn giá khác đơn vị công tác là gán sai: không lấy mã hay giá của nó.
    const price = assigned?.unit === line.unit ? assigned : undefined;
    const included = includedIn(price);
    if (included !== undefined && included === slabCode) {
      notes.push(`${line.description}: đã gồm trong ${included}, không ghi dòng riêng.`);
      continue;
    }
    const code = price?.normCode.trim().toUpperCase() ?? "";
    const norm = G8_NORMS.norms.find((n) => n.code === code && n.unit === line.unit);
    const perM2 = round7(line.quantity);
    const per = norm?.unitsPerNorm ?? 1;
    const quantity = round7((area * perM2) / per);
    const name = `${price === undefined || price.name.trim() === "" ? line.description : price.name}${thicknessText(line)}`;
    const base = { name, quantity, expression: `${text(area)}*${text(perM2)}${per === 1 ? "" : `/${text(per)}`} = ${text(quantity)}` };
    if (Math.abs(Math.round(quantity * 1e4) / 1e4 / quantity - 1) > ROUNDING_LIMIT) notes.push(`${name}: G8 làm tròn khối lượng 4 số lẻ nên lệch trên 0,5%, hãy nhập diện tích lớn hơn.`);
    if (norm !== undefined) {
      const document = price?.normDocument.trim() ?? "";
      if (document !== "" && document !== G8_NORMS.normDocument) notes.push(`${name}: sổ đơn giá ghi định mức ${document}, đơn vị trong file lấy theo ${G8_NORMS.normDocument}, kiểm tra lại trong G8.`);
      lines.push({
        ...base,
        code: norm.code,
        normCode: norm.normCode ?? norm.code,
        ...(norm.mortarCode === undefined ? {} : { mortarCode: norm.mortarCode }),
        unit: norm.g8Unit
      });
      if (norm.mortarCode !== undefined) notes.push(`${name}: G8 không đọc mã vữa từ file, vào Công trình > Chuyển đổi Vữa để chọn độ sụt và cỡ đá.`);
      continue;
    }
    const hasPrice = price !== undefined && price.unitPrice !== null;
    lines.push({ ...base, code: "TT", unit: G8_UNIT[line.unit], note: hasPrice ? "Tạm tính, đơn giá trong sổ chưa đưa vào file" : "Tạm tính, chưa có đơn giá" });
    const reason = code !== "" ? `mã ${code} chưa có trong bảng mã đã đối chiếu (hoặc khác đơn vị)` : "chưa có mã định mức";
    notes.push(`${name}: ${reason}, file ghi dòng tạm tính TT. Nhập mã hoặc đơn giá trong G8.`);
  }
  const item = [segment.name, alternative.name].filter((x) => x.trim() !== "").join(" – ") || "Áo đường BTXM";
  return { sheet: { project: project.name, item, lines }, notes };
}

export function g8FileName(project: Project, alternative: AlternativeDraft): string {
  return `${[fileSlug(project.name) || "du-an", fileSlug(alternative.name) || "phuong-an", "nhap-g8"].join("_")}.xlsx`;
}
