import { z } from "zod";

/**
 * Hợp đồng đầu vào sơ bộ của lõi tccs39 (P0). Đơn vị nội bộ: m, MPa, kN, °C/m.
 * P1 có thể bổ sung trường nhưng không đổi đơn vị hay ý nghĩa của trường đã có
 * mà không cập nhật golden kèm ghi chú.
 */
export const roadClassSchema = z.enum(["expressway", "I", "II", "III", "IV", "V", "VI"]);
export const aggregateSchema = z.enum(["silica", "sandstone", "silica-sandstone", "gravel", "granite", "limestone"]);
export const baseTypeSchema = z.enum(["granular", "cement-treated", "lean-concrete", "asphalt", "old-asphalt-deflection"]);
export const shoulderSchema = z.enum(["same-thickness", "thinner", "flexible"]);
export const trafficClassSchema = z.enum(["light", "medium", "heavy", "very-heavy", "extreme"]);

const positive = z.number().positive();

export const pavementInputSchema = z.object({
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
  shoulder: shoulderSchema,
  slab: z.object({
    hc: positive,
    fr: positive,
    EcTest: positive.nullable().optional(),
    muC: z.number().min(0).max(0.5),
    aggregate: aggregateSchema,
    /** Ghi đè α_c (1/°C) khi có căn cứ khác Bảng 10; phải ghi nguồn ở tầng ứng dụng. */
    alphaCOverride: positive.optional()
  }),
  base: z.object({
    type: baseTypeSchema,
    hb: positive,
    Eb: positive,
    muB: z.number().min(0).max(0.5).optional(),
    fbr: positive.optional(),
    asphaltInterlayer: z.boolean().optional()
  }),
  subbase: z.object({ hsb: positive, Esb: positive }).nullable(),
  /** E_0 (MPa) – Phụ lục B TCCS 38. */
  E0: positive,
  joints: z.object({ tieBars: z.boolean(), dowels: z.boolean() }).optional()
});

export type PavementInput = z.infer<typeof pavementInputSchema>;
