import { aggregateSchema, baseTypeSchema, roadClassSchema, shoulderSchema, subbaseMaterialSchema, type PavementInput } from "@kiemtoan/tccs39";
import { z } from "zod";

/*
 * Mô hình dữ liệu của giao diện: Dự án → Đoạn tuyến → Phương án.
 * Phương án lưu ở dạng "bản nháp": mọi ô số có thể còn trống (null) khi đang nhập. Đầu vào của lõi
 * (PavementInput) chỉ được dựng khi đủ dữ liệu và qua pavementInputSchema (xem build-input.ts).
 * Đơn vị lưu là đơn vị nội bộ của lõi (m, MPa, kN, °C/m); quy đổi chỉ ở ô nhập.
 * Phương án mới để trống mọi ô: giao diện không tự đặt hệ số hay giá trị mặc định (CLAUDE.md).
 */

const num = z.number().finite().nullable();

export const subbaseLayerDraftSchema = z.strictObject({
  /** Mã ổn định trong phương án (khóa React, theo dõi ô lỗi khi xóa lớp); không vào lõi. */
  id: z.string().min(1),
  h: num,
  E: num,
  /** Vật liệu (Điều 5.2.6), chỉ để kiểm tra chiều dày; null = chưa khai báo. */
  material: subbaseMaterialSchema.nullable()
});

export const alternativeDraftSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string(),
  note: z.string(),
  roadClass: roadClassSchema.nullable(),
  gammaR: num,
  Ne: num,
  /** Số liệu giao thông cho kiểm tra cấu tạo (Bảng 9, A.2, Điều 8.2.3). */
  designLife: num,
  eta: num,
  maxAxleLoad: num,
  Pm: num,
  /** null = theo Điều 8.2.6 (lõi lấy P_s từ data). */
  Ps: num,
  Tg: num,
  L: num,
  B: num,
  carriagewayWidth: num,
  pavingWidth: num,
  shoulder: shoulderSchema.nullable(),
  slab: z.strictObject({
    hc: num,
    fr: num,
    /** null = tra Bảng 11 theo f_r. */
    EcTest: num,
    muC: num,
    aggregate: aggregateSchema.nullable()
  }),
  base: z.strictObject({
    type: baseTypeSchema.nullable(),
    hb: num,
    Eb: num,
    muB: num,
    fbr: num,
    asphaltInterlayer: z.boolean()
  }),
  subbaseLayers: z.array(subbaseLayerDraftSchema),
  E0: num,
  /** null = không khai báo (lõi tự xét thanh truyền lực theo quy mô giao thông). */
  joints: z.strictObject({ tieBars: z.boolean(), dowels: z.boolean() }).nullable()
});

export const segmentSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string(),
  /** Lý trình, ghi tự do (ví dụ Km0+000 – Km0+850). */
  chainage: z.string(),
  alternatives: z.array(alternativeDraftSchema)
});

export const projectSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string(),
  owner: z.string(),
  location: z.string(),
  preparedBy: z.string(),
  checkedBy: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  segments: z.array(segmentSchema)
});

export type SubbaseLayerDraft = z.infer<typeof subbaseLayerDraftSchema>;
export type AlternativeDraft = z.infer<typeof alternativeDraftSchema>;
export type Segment = z.infer<typeof segmentSchema>;
export type Project = z.infer<typeof projectSchema>;

export function newId(): string {
  return globalThis.crypto.randomUUID();
}

export function newAlternative(name: string, id: string = newId()): AlternativeDraft {
  return {
    id,
    name,
    note: "",
    roadClass: null,
    gammaR: null,
    Ne: null,
    designLife: null,
    eta: null,
    maxAxleLoad: null,
    Pm: null,
    Ps: null,
    Tg: null,
    L: null,
    B: null,
    carriagewayWidth: null,
    pavingWidth: null,
    shoulder: null,
    slab: { hc: null, fr: null, EcTest: null, muC: null, aggregate: null },
    base: { type: null, hb: null, Eb: null, muB: null, fbr: null, asphaltInterlayer: false },
    subbaseLayers: [],
    E0: null,
    joints: null
  };
}

export function newSegment(name: string, id: string = newId()): Segment {
  return { id, name, chainage: "", alternatives: [] };
}

export function newProject(name: string, now: Date = new Date(), id: string = newId()): Project {
  const t = now.toISOString();
  return { id, name, owner: "", location: "", preparedBy: "", checkedBy: "", createdAt: t, updatedAt: t, segments: [] };
}

/** Bản sao phương án với id mới (nhân bản để thử phương án khác). */
export function cloneAlternative(alt: AlternativeDraft, name: string, id: string = newId()): AlternativeDraft {
  return { ...structuredClone(alt), id, name };
}

/** Đầu vào lõi (đã hợp lệ) → bản nháp, dùng khi nạp ví dụ hoặc golden. Ngược với buildInput. */
export function draftFromInput(
  input: PavementInput,
  traffic: { designLife: number; eta: number; maxAxleLoad: number } | null,
  name: string,
  id: string = newId()
): AlternativeDraft {
  const b = input.base;
  return {
    ...newAlternative(name, id),
    roadClass: input.roadClass,
    gammaR: input.gammaR,
    Ne: input.Ne,
    designLife: traffic?.designLife ?? input.designLife ?? null,
    eta: traffic?.eta ?? null,
    maxAxleLoad: traffic?.maxAxleLoad ?? null,
    Pm: input.Pm,
    Ps: input.Ps ?? null,
    Tg: input.Tg,
    L: input.L,
    B: input.B,
    carriagewayWidth: input.carriagewayWidth ?? null,
    pavingWidth: input.pavingWidth ?? null,
    shoulder: input.shoulder,
    slab: { hc: input.slab.hc, fr: input.slab.fr, EcTest: input.slab.EcTest, muC: input.slab.muC, aggregate: input.slab.aggregate },
    base: {
      type: b.type,
      hb: b.hb,
      Eb: b.Eb,
      muB: b.type === "granular" ? null : b.muB,
      fbr: b.type === "lean-concrete" ? b.fbr : null,
      asphaltInterlayer: b.type === "granular" ? false : b.asphaltInterlayer
    },
    subbaseLayers: input.subbaseLayers.map((l, i) => ({ id: `L${i + 1}`, h: l.h, E: l.E, material: l.material ?? null })),
    E0: input.E0,
    joints: input.joints === undefined ? null : { ...input.joints }
  };
}
