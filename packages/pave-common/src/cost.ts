import { z } from "zod";
import { CalcError } from "./errors.js";
import { findPrice, priceStatus, priceUnitSchema, type PriceBook, type PriceStatus, type PriceUnit } from "./price-book.js";
import type { CalcWarning } from "./trace.js";

/*
 * Chi phí trực tiếp theo công tác = Σ khối lượng × đơn giá tổng hợp (docs/plan.md, mục Tối ưu: hàm mục tiêu
 * chi phí trực tiếp /m²). Không tự xây bộ dự toán (định mức × giá) – việc đó của G8.
 */

/** Một dòng khối lượng do module của tiêu chuẩn sinh ra (ví dụ tccs39.rigidQuantities). */
export const quantityLineSchema = z.strictObject({
  /** Mã công tác nội bộ, ví dụ "slab-concrete". */
  work: z.string().trim().min(1),
  description: z.string().trim().min(1),
  unit: priceUnitSchema,
  quantity: z.number().nonnegative(),
  /** Diễn giải khối lượng để in và để xuất dòng "KL: …" sang G8. */
  formula: z.string().trim().min(1)
});
export type QuantityLine = z.infer<typeof quantityLineSchema>;

export interface CostLine extends QuantityLine {
  priceId: string;
  unitPrice: number;
  amount: number;
  priceStatus: PriceStatus;
  normCode?: string;
}

export interface CostResult {
  lines: CostLine[];
  total: number;
  /** true khi có đơn giá giả định, quá kỳ hoặc chưa hiệu lực: kết quả chi phí chỉ để so sánh sơ bộ. */
  provisional: boolean;
  warnings: CalcWarning[];
}

/**
 * Tính chi phí từ khối lượng và sổ đơn giá. `priceMap` ánh xạ mã công tác → mã đơn giá (kỹ sư quản lý).
 * Ném CalcError khi thiếu ánh xạ, thiếu đơn giá, sai đơn vị hoặc dùng loại giá không phải đơn giá công tác.
 */
export function computeCost(
  quantities: readonly QuantityLine[],
  book: PriceBook,
  priceMap: Readonly<Record<string, string>>,
  onDate: string
): CostResult {
  if (!z.iso.date().safeParse(onDate).success) {
    throw new CalcError("INVALID_INPUT", "Ngày tính chi phí phải dạng yyyy-mm-dd", { onDate });
  }
  const warnings: CalcWarning[] = [];
  const lines = quantities.map((raw): CostLine => {
    const parsed = quantityLineSchema.safeParse(raw);
    if (!parsed.success) throw new CalcError("INVALID_INPUT", "Dòng khối lượng sai schema", { issues: parsed.error.issues });
    const q = parsed.data;
    const priceId = priceMap[q.work];
    if (priceId === undefined) throw new CalcError("MISSING_DATA", `Chưa gán đơn giá cho công tác ${q.work}`, { work: q.work });
    const item = findPrice(book, priceId);
    if (item.priceType !== "composite-work") {
      throw new CalcError("INVALID_INPUT", `Đơn giá ${priceId} là ${item.priceType}; module chi phí chỉ dùng đơn giá tổng hợp theo công tác`, { priceId, priceType: item.priceType });
    }
    assertUnit(q.unit, item.unit, q.work, priceId);
    const status = priceStatus(item, onDate);
    if (status !== "valid") {
      warnings.push({ code: `PRICE-${status.toUpperCase()}`, message: `Đơn giá ${priceId} (${item.name}): ${STATUS_TEXT[status]} tại ngày ${onDate}.` });
    }
    const line: CostLine = { ...q, priceId, unitPrice: item.unitPrice, amount: q.quantity * item.unitPrice, priceStatus: status };
    if (item.normCode !== undefined) line.normCode = item.normCode;
    return line;
  });
  const total = lines.reduce((s, l) => s + l.amount, 0);
  return { lines, total, provisional: lines.some((l) => l.priceStatus !== "valid"), warnings };
}

const STATUS_TEXT: Record<Exclude<PriceStatus, "valid">, string> = {
  assumption: "giá giả định",
  expired: "đã quá kỳ hiệu lực",
  "not-yet-effective": "chưa đến ngày hiệu lực"
};

function assertUnit(qUnit: PriceUnit, pUnit: PriceUnit, work: string, priceId: string): void {
  if (qUnit !== pUnit) {
    throw new CalcError("INVALID_INPUT", `Đơn vị khối lượng ${qUnit} của ${work} khác đơn vị đơn giá ${pUnit} (${priceId})`, { work, priceId, qUnit, pUnit });
  }
}
