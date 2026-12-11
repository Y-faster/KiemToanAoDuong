import { z } from "zod";
import { CalcError } from "./errors.js";

/*
 * Sổ đơn giá (docs/plan.md, mục "Sổ đơn giá và xuất sang dự toán"). Dùng chung cho TCCS 39 và TCCS 38.
 * Ba loại giá không thay thế được cho nhau; module chi phí giai đoạn 1 chỉ nhận đơn giá tổng hợp theo công tác.
 * Đơn giá luôn kèm nguồn, kỳ công bố, ngày hiệu lực; thiếu thì là "giả định" (CLAUDE.md).
 */

/** Nguồn mặc định khi nạp giá công bố (quyết định trong plan.md). */
export const DEFAULT_PRICE_ISSUER = "Sở Xây dựng TP.HCM";

export const priceTypeSchema = z.enum([
  /** Giá vật liệu công bố của Sở Xây dựng – chưa phải giá công tác. */
  "published-material",
  /** Báo giá nhà cung cấp – riêng tư theo người dùng. */
  "supplier-quote",
  /** Đơn giá tổng hợp theo công tác (từ dự toán: định mức × giá) – đầu vào của module chi phí. */
  "composite-work"
]);
export type PriceType = z.infer<typeof priceTypeSchema>;

export const priceUnitSchema = z.enum(["m3", "m2", "m", "kg", "t", "cái"]);
export type PriceUnit = z.infer<typeof priceUnitSchema>;

export const priceSourceSchema = z.strictObject({
  kind: z.enum(["department-of-construction", "supplier", "estimate-g8", "other"]),
  /** Cơ quan/đơn vị phát hành: Sở Xây dựng nào, tên nhà cung cấp, tên file dự toán G8… */
  issuer: z.string().trim().min(1),
  /** Số văn bản công bố / số báo giá. */
  documentNo: z.string().trim().min(1).optional(),
  /** Kỳ công bố, ví dụ "Quý IV/2026" hoặc "Tháng 11/2026". */
  period: z.string().trim().min(1).optional(),
  /** Ngày báo giá hoặc ngày lập dự toán (ISO). */
  issuedOn: z.iso.date().optional()
});
export type PriceSource = z.infer<typeof priceSourceSchema>;

export const priceItemSchema = z
  .strictObject({
    id: z.string().trim().min(1),
    /** Tên công tác hoặc vật liệu. */
    name: z.string().trim().min(1),
    unit: priceUnitSchema,
    /** Đơn giá (đồng / đơn vị), chưa gồm VAT trừ khi ghi chú khác. */
    unitPrice: z.number().nonnegative(),
    priceType: priceTypeSchema,
    /** Không có nguồn thì phải đánh dấu giả định (assumption = true). */
    source: priceSourceSchema.optional(),
    effectiveFrom: z.iso.date().optional(),
    effectiveTo: z.iso.date().optional(),
    /** Mã hiệu định mức liên quan (ví dụ AF.15416) và văn bản định mức (ví dụ 38/2026/TT-BXD). */
    normCode: z.string().trim().min(1).optional(),
    normDocument: z.string().trim().min(1).optional(),
    enteredBy: z.string().trim().min(1).optional(),
    /** Đơn giá giả định (chưa có nguồn hoặc kỹ sư tự ước tính). */
    assumption: z.boolean(),
    note: z.string().optional()
  })
  .superRefine((item, ctx) => {
    if (!item.assumption && item.source === undefined) {
      ctx.addIssue({ code: "custom", path: ["source"], message: "Đơn giá không giả định phải có nguồn" });
    }
    if (!item.assumption && item.source !== undefined && item.source.period === undefined && item.source.issuedOn === undefined) {
      ctx.addIssue({ code: "custom", path: ["source", "period"], message: "Đơn giá không giả định phải có kỳ công bố (period) hoặc ngày báo giá/lập dự toán (issuedOn)" });
    }
    if (!item.assumption && item.effectiveFrom === undefined) {
      ctx.addIssue({ code: "custom", path: ["effectiveFrom"], message: "Đơn giá không giả định phải có ngày hiệu lực" });
    }
    if (item.effectiveFrom !== undefined && item.effectiveTo !== undefined && item.effectiveTo < item.effectiveFrom) {
      ctx.addIssue({ code: "custom", path: ["effectiveTo"], message: "Ngày hết hiệu lực trước ngày hiệu lực" });
    }
  });
export type PriceItem = z.infer<typeof priceItemSchema>;

export const priceBookSchema = z
  .strictObject({
    id: z.string().trim().min(1),
    title: z.string().trim().min(1),
    /** Địa bàn áp dụng, ví dụ "TP.HCM". */
    region: z.string().trim().min(1),
    currency: z.literal("VND"),
    items: z.array(priceItemSchema)
  })
  .superRefine((book, ctx) => {
    const seen = new Set<string>();
    book.items.forEach((item, i) => {
      if (seen.has(item.id)) ctx.addIssue({ code: "custom", path: ["items", i, "id"], message: `Trùng mã đơn giá ${item.id}` });
      seen.add(item.id);
    });
  });
export type PriceBook = z.infer<typeof priceBookSchema>;

/** Trạng thái một đơn giá tại ngày tính. */
export type PriceStatus = "valid" | "assumption" | "expired" | "not-yet-effective";

/** Kiểm schema sổ đơn giá; ném CalcError(INVALID_INPUT) nếu sai. */
export function parsePriceBook(raw: unknown): PriceBook {
  const parsed = priceBookSchema.safeParse(raw);
  if (!parsed.success) throw new CalcError("INVALID_INPUT", "Sổ đơn giá sai schema", { issues: parsed.error.issues });
  return parsed.data;
}

/**
 * Trạng thái đơn giá tại ngày `onDate` (ISO yyyy-mm-dd). Giả định được ưu tiên báo trước,
 * sau đó đến hiệu lực theo ngày. So sánh chuỗi ISO cùng định dạng là so sánh theo ngày.
 */
export function priceStatus(item: PriceItem, onDate: string): PriceStatus {
  if (item.assumption) return "assumption";
  if (item.effectiveFrom !== undefined && onDate < item.effectiveFrom) return "not-yet-effective";
  if (item.effectiveTo !== undefined && onDate > item.effectiveTo) return "expired";
  return "valid";
}

export function findPrice(book: PriceBook, id: string): PriceItem {
  const item = book.items.find((i) => i.id === id);
  if (item === undefined) throw new CalcError("MISSING_DATA", `Sổ đơn giá không có mã ${id}`, { id, book: book.id });
  return item;
}
