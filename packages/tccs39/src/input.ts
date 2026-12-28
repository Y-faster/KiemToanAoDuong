import { z } from "zod";

/**
 * Hợp đồng đầu vào của lõi tccs39. Đơn vị nội bộ: m, MPa, kN, °C/m.
 * P1 có thể bổ sung trường nhưng không đổi đơn vị hay ý nghĩa của trường đã có
 * mà không cập nhật golden kèm ghi chú.
 */
export const roadClassSchema = z.enum(["expressway", "I", "II", "III", "IV", "V", "VI"]);
/** Khóa khớp data/thermal-expansion.json (Bảng 10). */
export const aggregateSchema = z.enum(["silica", "sandstone", "gravel", "granite", "limestone"]);
export const baseTypeSchema = z.enum(["granular", "cement-treated", "lean-concrete", "asphalt", "old-asphalt"]);
export const shoulderSchema = z.enum(["same-thickness", "thinner", "flexible"]);
export const trafficClassSchema = z.enum(["light", "medium", "heavy", "very-heavy", "extreme"]);

const positive = z.number().positive();
const poisson = z.number().min(0).max(0.5);

/** Vật liệu lớp móng dưới (Điều 5.2.6), chỉ dùng kiểm tra chiều dày. */
export const subbaseMaterialSchema = z.enum(["granular", "cement-treated"]);

/**
 * Một lớp tính E_x theo BT (13). `material` (tùy chọn) để kiểm tra chiều dày móng dưới theo Điều 5.2.6;
 * không ảnh hưởng tính toán cường độ.
 */
export const granularLayerSchema = z.strictObject({ h: positive, E: positive, material: subbaseMaterialSchema.optional() });

/**
 * Móng trên, phân nhánh theo loại:
 * - granular: thuộc các lớp hạt của BT (13) (mô hình 8.3), không cần μ_b.
 * - có chất liên kết (mô hình 8.4): bắt buộc μ_b (Điều 8.4.1 ghi 0,15, Ví dụ B.2 dùng 0,20 – errata E-B2-muB).
 * - lean-concrete: bắt buộc thêm f_br (ĐK3, BT 8).
 * - old-asphalt (KB3, Điều 8.3.4): tấm đặt trực tiếp trên mặt đường nhựa cũ, mô hình 8.3 với E_t từ đo võng của từng đoạn
 *   đồng nhất (`deflectionSections`); không có lớp móng khác và không dùng E_0.
 */
export const baseSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("granular"), hb: positive, Eb: positive }),
  z.strictObject({
    type: z.literal("cement-treated"),
    hb: positive,
    Eb: positive,
    muB: poisson,
    asphaltInterlayer: z.boolean()
  }),
  z.strictObject({
    type: z.literal("asphalt"),
    hb: positive,
    /** E_b của BTN lấy ở 10–15 °C (Điều 9.2); k_n luôn theo BT (28) (U-12, kỹ sư chốt 14/12/2026). */
    Eb: positive,
    muB: poisson,
    /** Móng trên đã là BTN: không khai báo thêm lớp BTN cách ly (U-12). */
    asphaltInterlayer: z.literal(false, { error: "Móng trên bằng BTN không có lớp BTN cách ly riêng; k_n tính theo BT (28) (U-12)" })
  }),
  z.strictObject({
    type: z.literal("lean-concrete"),
    hb: positive,
    Eb: positive,
    muB: poisson,
    fbr: positive,
    asphaltInterlayer: z.boolean()
  }),
  z.strictObject({
    type: z.literal("old-asphalt"),
    /** E_t (MPa) của từng đoạn đồng nhất; kết cấu phải đạt trên mọi đoạn. */
    sections: z.array(z.strictObject({ name: z.string().trim().min(1), Et: positive })).min(1)
  })
]);

/** Có lớp BTN cách ly riêng giữa tấm và móng trên (Điều 5.2.4). */
export const hasInterlayer = (base: z.infer<typeof baseSchema>): boolean => "asphaltInterlayer" in base && base.asphaltInterlayer;

export const pavementInputSchema = z.strictObject({
  roadClass: roadClassSchema,
  /** γ_r – kỹ sư chọn trong khoảng Bảng 9. */
  gammaR: positive,
  /** N_e (lần/làn) – từ module traffic hoặc nhập trực tiếp. */
  Ne: positive,
  designLife: positive.optional(),
  Ps: positive.optional(),
  /** P_m (kN) – Điều 8.2.7. */
  Pm: positive,
  /** T_g (°C/m) – Điều 8.2.8. */
  Tg: positive,
  /** Chiều dài tấm L (m). */
  L: positive,
  /** Chiều rộng tấm B (m). */
  B: positive,
  carriagewayWidth: positive.optional(),
  /** Chiều rộng vệt rải (m) – xét khe dọc giả theo Điều 6.1.2 (> 4,5 m). Bỏ trống: chưa đánh giá. */
  pavingWidth: positive.optional(),
  shoulder: shoulderSchema,
  slab: z.strictObject({
    hc: positive,
    fr: positive,
    EcTest: positive.nullable(),
    muC: poisson,
    aggregate: aggregateSchema,
    /** Ghi đè α_c (1/°C) khi có căn cứ khác Bảng 10 (errata E-B2-alphaC); phải ghi nguồn ở tầng ứng dụng. */
    alphaCOverride: positive.optional()
  }),
  base: baseSchema,
  /** Các lớp hạt dưới móng trên, từ trên xuống (BT 13: Σ cho n lớp). Mảng rỗng nếu không có. */
  subbaseLayers: z.array(granularLayerSchema),
  /** E_0 (MPa) – Phụ lục B TCCS 38. null khi và chỉ khi đặt trên mặt đường nhựa cũ (E_t đã gồm nền). */
  E0: positive.nullable(),
  joints: z.strictObject({ tieBars: z.boolean(), dowels: z.boolean() }).optional()
}).superRefine((v, ctx) => {
  const old = v.base.type === "old-asphalt";
  if (old && v.subbaseLayers.length > 0) {
    ctx.addIssue({ code: "custom", path: ["subbaseLayers"], message: "Tấm đặt trực tiếp trên mặt đường nhựa cũ (Điều 8.3.4) không khai báo thêm lớp móng" });
  }
  if (old && v.E0 !== null) ctx.addIssue({ code: "custom", path: ["E0"], message: "Không dùng E_0 khi E_t lấy từ đo võng (Điều 8.3.4)" });
  if (!old && v.E0 === null) ctx.addIssue({ code: "custom", path: ["E0"], message: "Bắt buộc nhập E_0" });
});

export type PavementInput = z.infer<typeof pavementInputSchema>;
