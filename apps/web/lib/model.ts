import {
  aggregateSchema,
  axleSourceSchema,
  baseTypeSchema,
  deflectionInputSchema,
  roadClassSchema,
  seasonMonthsSchema,
  oldUpperBaseSchema,
  seasonRegionSchema,
  seasonSurfaceSchema,
  shoulderSchema,
  subbaseMaterialSchema,
  type PavementInput
} from "@kiemtoan/tccs39";
import { priceSourceSchema, priceUnitSchema } from "@kiemtoan/pave-common";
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

/** Quy đổi trục xe ra N_e (Phụ lục A), khai báo một lần cho cả đoạn tuyến. */
export const axleGroupDraftSchema = z.strictObject({ id: z.string().min(1), p: num, P: num });
export const vehicleDraftSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string(),
  q: num,
  /** Tải từng trục đơn (kN); rỗng = chưa nhập. */
  axles: z.array(z.number().finite())
});
export const trafficDraftSchema = z.strictObject({
  ADTT: num,
  designLife: num,
  gr: num,
  kch: num,
  fL: num,
  nPer3000: num,
  eta: num,
  axleSource: axleSourceSchema.nullable(),
  axleSpectrum: z.array(axleGroupDraftSchema),
  vehicleMix: z.array(vehicleDraftSchema),
  /** Nguồn số liệu đếm xe, cân trục, tải trục giả định (phải ghi trong thuyết minh, U-09). */
  sourceNote: z.string()
});

/** Đo võng mặt đường nhựa cũ (Điều 8.3.4), khai báo một lần cho cả đoạn tuyến; mỗi bảng một làn, một phương pháp đo. */
export const deflectionPointDraftSchema = z.strictObject({
  id: z.string().min(1),
  /** Lý trình (m). */
  chainage: num,
  /** Độ võng đo được (0,01 mm). */
  deflection: num,
  /** Nhiệt độ mặt đường (°C). */
  temperature: num,
  /** Lực FWD riêng của điểm (kN); null = lực chung của bảng. */
  loadKN: num,
  /** Kỹ sư loại điểm này khỏi tính toán. */
  excluded: z.boolean()
});
export const deflectionDraftSchema = z.strictObject({
  method: z.enum(["fwd", "benkelman"]).nullable(),
  /** FWD: lực và bán kính bản ép (m). */
  loadKN: num,
  plateRadius: num,
  /** Cần Benkelman: trục sau và vệt bánh đôi của xe đo; cả hai trống = coi là xe tiêu chuẩn. */
  axleLoadKN: num,
  contactAreaCm2: num,
  surface: deflectionInputSchema.shape.surface.nullable(),
  temperatureMode: z.enum(["formula", "manual", "none"]),
  asphaltThickness: num,
  /** Móng trên của mặt đường cũ, chọn toán đồ K(t); file lưu trước bản 0.10 chưa có. */
  oldUpperBase: oldUpperBaseSchema.nullable().default(null),
  Kt: num,
  KtSource: z.string(),
  seasonMode: z.enum(["table", "manual", "none"]),
  seasonRegion: seasonRegionSchema.nullable(),
  seasonSurface: seasonSurfaceSchema.nullable(),
  seasonMonths: seasonMonthsSchema.nullable(),
  Km: num,
  KmSource: z.string(),
  surfaceCondition: z.string(),
  /** null = chưa trả lời. */
  milledAfterMeasurement: z.boolean().nullable(),
  points: z.array(deflectionPointDraftSchema),
  /** Ranh giới đoạn đồng nhất (m) kỹ sư đã xác nhận. */
  boundaries: z.array(z.number().finite()),
  /** Nguồn số liệu đo: đơn vị đo, ngày đo, làn đo. */
  sourceNote: z.string()
});

/** Hạng mục người dùng nhập thêm vào chi phí (lu nền, vải địa…, U-15). */
export const userLineDraftSchema = z.strictObject({
  id: z.string().min(1),
  description: z.string(),
  unit: priceUnitSchema.nullable(),
  quantity: num
});
export const costOptionsDraftSchema = z.strictObject({
  /** Kỹ sư chốt 11/12/2026: mặc định theo h_c; h_tk chỉ khi người dùng chọn. */
  basis: z.enum(["calc-thickness", "design-thickness"]),
  /** null = lõi tự suy từ bề rộng phần xe chạy và B. */
  formEdgeLengthPerM2: num,
  /** null = mặc định U-15 trong data của lõi. */
  pourLengthPerDay: num,
  userLines: z.array(userLineDraftSchema)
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
  joints: z.strictObject({ tieBars: z.boolean(), dowels: z.boolean() }).nullable(),
  /** true: N_e, t, η, trục đơn nặng nhất lấy từ bảng quy đổi của đoạn (các ô đó để null, xem lib/traffic.ts). */
  trafficLinked: z.boolean().default(false),
  cost: costOptionsDraftSchema.default(newCostOptions)
});

export const segmentSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string(),
  /** Lý trình, ghi tự do (ví dụ Km0+000 – Km0+850). */
  chainage: z.string(),
  /** null = đoạn chưa lập bảng quy đổi trục xe. */
  traffic: trafficDraftSchema.nullable().default(null),
  /** null = đoạn không có số liệu đo võng (làm mới, không phải cải tạo mặt đường nhựa cũ). */
  deflection: deflectionDraftSchema.nullable().default(null),
  alternatives: z.array(alternativeDraftSchema)
});

/** Một đơn giá công tác đang nhập; hợp lệ hay không do priceItemSchema của pave-common quyết định (lib/cost.ts). */
export const priceItemDraftSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string(),
  unit: priceUnitSchema.nullable(),
  unitPrice: num,
  assumption: z.boolean(),
  sourceKind: priceSourceSchema.shape.kind.nullable(),
  issuer: z.string(),
  documentNo: z.string(),
  period: z.string(),
  issuedOn: z.string(),
  effectiveFrom: z.string(),
  effectiveTo: z.string(),
  normCode: z.string(),
  normDocument: z.string(),
  enteredBy: z.string(),
  note: z.string()
});
export const pricingSchema = z.strictObject({
  /** Địa bàn áp dụng giá. */
  region: z.string(),
  /** Ngày tính chi phí (yyyy-mm-dd), để xét hiệu lực đơn giá; "" = chưa nhập. */
  costDate: z.string(),
  items: z.array(priceItemDraftSchema),
  /** Khóa công tác kèm đặc trưng vật liệu (lib/cost.ts, priceKey) → mã đơn giá. Dùng chung cho cả dự án. */
  map: z.record(z.string(), z.string())
});

/** Dự án lưu trong localStorage (khoảng 5 MB) nên giới hạn dung lượng logo. */
export const LOGO_MAX_CHARS = 400_000;

/** Thông tin chỉ dùng cho hồ sơ xuất (thuyết minh, Excel thẩm tra); chung cho mọi phương án của dự án. */
export const dossierSchema = z.strictObject({
  /** Đơn vị lập hồ sơ. */
  company: z.string(),
  /** Logo đơn vị lập ở đầu trang: PNG dạng data URL đã thu nhỏ (lib/browser.ts); "" = không có. */
  logo: z.string().max(LOGO_MAX_CHARS).regex(/^(data:image\/png;base64,[A-Za-z0-9+/=]+)?$/).default(""),
  /** yyyy-mm-dd; "" = chưa nhập. */
  documentDate: z.string(),
  revision: z.string(),
  /** Căn cứ thêm của dự án, mỗi dòng một căn cứ. */
  extraBases: z.string(),
  /** Kèm phụ lục chi phí /m². */
  includeCost: z.boolean()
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
  segments: z.array(segmentSchema),
  pricing: pricingSchema.default(() => newPricing("")),
  dossier: dossierSchema.default(newDossier)
});

export type SubbaseLayerDraft = z.infer<typeof subbaseLayerDraftSchema>;
export type AlternativeDraft = z.infer<typeof alternativeDraftSchema>;
export type AxleGroupDraft = z.infer<typeof axleGroupDraftSchema>;
export type VehicleDraft = z.infer<typeof vehicleDraftSchema>;
export type TrafficDraft = z.infer<typeof trafficDraftSchema>;
export type DeflectionPointDraft = z.infer<typeof deflectionPointDraftSchema>;
export type DeflectionDraft = z.infer<typeof deflectionDraftSchema>;
/**
 * Phương án đã điền số lấy từ bảng của đoạn (lib/traffic.ts). E_t của mặt đường nhựa cũ không lưu trong phương án: luôn tính
 * lại từ bảng đo võng, nên sửa số đo thì mọi phương án cải tạo đổi theo.
 */
export type ResolvedAlternative = AlternativeDraft & { oldAsphaltSections?: Array<{ name: string; Et: number }> };
export type UserLineDraft = z.infer<typeof userLineDraftSchema>;
export type CostOptionsDraft = z.infer<typeof costOptionsDraftSchema>;
export type PriceItemDraft = z.infer<typeof priceItemDraftSchema>;
export type Pricing = z.infer<typeof pricingSchema>;
export type Dossier = z.infer<typeof dossierSchema>;
export type Segment = z.infer<typeof segmentSchema>;
export type Project = z.infer<typeof projectSchema>;

export function newId(): string {
  return globalThis.crypto.randomUUID();
}

export function newTraffic(): TrafficDraft {
  return {
    ADTT: null,
    designLife: null,
    gr: null,
    kch: null,
    fL: null,
    nPer3000: null,
    eta: null,
    axleSource: null,
    axleSpectrum: [],
    vehicleMix: [],
    sourceNote: ""
  };
}

export function newDeflection(): DeflectionDraft {
  return {
    method: null,
    loadKN: null,
    plateRadius: null,
    axleLoadKN: null,
    contactAreaCm2: null,
    surface: null,
    temperatureMode: "none",
    asphaltThickness: null,
    oldUpperBase: null,
    Kt: null,
    KtSource: "",
    seasonMode: "none",
    seasonRegion: null,
    seasonSurface: null,
    seasonMonths: null,
    Km: null,
    KmSource: "",
    surfaceCondition: "",
    milledAfterMeasurement: null,
    points: [],
    boundaries: [],
    sourceNote: ""
  };
}

export function newCostOptions(): CostOptionsDraft {
  return { basis: "calc-thickness", formEdgeLengthPerM2: null, pourLengthPerDay: null, userLines: [] };
}

export function newPricing(costDate: string): Pricing {
  return { region: "", costDate, items: [], map: {} };
}

export function newDossier(): Dossier {
  return { company: "", logo: "", documentDate: "", revision: "", extraBases: "", includeCost: false };
}

export function newPriceItem(name = "", unit: PriceItemDraft["unit"] = null, id: string = newId()): PriceItemDraft {
  return {
    id,
    name,
    unit,
    unitPrice: null,
    assumption: false,
    sourceKind: null,
    issuer: "",
    documentNo: "",
    period: "",
    issuedOn: "",
    effectiveFrom: "",
    effectiveTo: "",
    normCode: "",
    normDocument: "",
    enteredBy: "",
    note: ""
  };
}

/** Ngày theo giờ máy người dùng, dạng yyyy-mm-dd (không dùng toISOString vì lệch ngày theo UTC). */
export function localDate(d: Date = new Date()): string {
  const two = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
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
    joints: null,
    trafficLinked: false,
    cost: newCostOptions()
  };
}

export function newSegment(name: string, id: string = newId()): Segment {
  return { id, name, chainage: "", traffic: null, deflection: null, alternatives: [] };
}

export function newProject(name: string, now: Date = new Date(), id: string = newId()): Project {
  const t = now.toISOString();
  return { id, name, owner: "", location: "", preparedBy: "", checkedBy: "", createdAt: t, updatedAt: t, segments: [], pricing: newPricing(localDate(now)), dossier: newDossier() };
}

/** Bản sao phương án với id mới (nhân bản để thử phương án khác). */
export function cloneAlternative(alt: AlternativeDraft, name: string, id: string = newId()): AlternativeDraft {
  return { ...structuredClone(alt), id, name };
}

/**
 * Đầu vào lõi (đã hợp lệ) → bản nháp, dùng khi nạp ví dụ hoặc golden. Ngược với buildInput, trừ E_t của mặt đường nhựa cũ:
 * số đó thuộc bảng đo võng của đoạn, không thuộc phương án.
 */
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
    base:
      b.type === "old-asphalt"
        ? { type: b.type, hb: null, Eb: null, muB: null, fbr: null, asphaltInterlayer: false }
        : {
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
