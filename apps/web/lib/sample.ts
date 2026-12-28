import { deflectionInputSchema, pavementInputSchema } from "@kiemtoan/tccs39";
import oldAsphalt from "../data/sample-old-asphalt.json";
import { draftFromDeflection } from "./deflection";
import { draftFromInput, newId, newProject, newSegment, type Project, type Segment, type TrafficDraft, type VehicleDraft } from "./model";
import { linkAlternative } from "./traffic";

/*
 * Dự án mẫu để làm quen giao diện: số liệu ví dụ của bảng tính hiện hành (golden G3 – đường cấp III,
 * P_m = 180 kN, móng CPĐD gia cố XM). Đây là ví dụ, KHÔNG phải giá trị mặc định: phương án mới luôn để trống.
 * test/sample.test.ts giữ số liệu này trùng golden G3.
 */
export const SAMPLE_G3 = {
  input: {
    roadClass: "III",
    gammaR: 1.13,
    Ne: 6349626.909776813,
    Pm: 180,
    Tg: 92,
    L: 4.5,
    B: 3.5,
    carriagewayWidth: 12,
    shoulder: "same-thickness",
    slab: { hc: 0.24, fr: 5, EcTest: null, muC: 0.15, aggregate: "granite" },
    base: { type: "cement-treated", hb: 0.18, Eb: 1300, muB: 0.2, asphaltInterlayer: false },
    subbaseLayers: [{ h: 0.15, E: 260 }],
    E0: 40
  },
  traffic: { designLife: 20, eta: 0.35, maxAxleLoad: 140 }
} as const;

/**
 * Loại xe và tải trục của bảng tính gốc (golden G6, cách "thành phần xe"). Tải trục là giả định của bảng tính, không phải
 * số của TCCS 39 (U-09); test/sample.test.ts giữ trùng golden.
 */
export const SAMPLE_VEHICLES: ReadonlyArray<{ name: string; q: number; axles: readonly number[] }> = [
  { name: "Xe tải nhẹ 2 trục 6 bánh (≈ 3,5–5 t hàng), đầy tải", q: 0.35, axles: [30, 65] },
  { name: "Xe tải trung 2 trục (tổng ≤ 16 t), đầy tải đúng giới hạn", q: 0.25, axles: [60, 100] },
  { name: "Xe khách lớn 2 trục, chở đầy", q: 0, axles: [60, 100] },
  { name: "Xe tải 3 trục (trục trước + cụm trục kép sau), đầy tải", q: 0.1, axles: [60, 90, 90] },
  { name: "Xe tải 4 trục (2 trục trước + cụm trục kép sau), đầy tải", q: 0.1, axles: [60, 60, 90, 90] },
  { name: "Đầu kéo + sơ mi rơ moóc 5 trục (container 40'), đầy tải", q: 0.05, axles: [60, 90, 90, 90, 90] },
  { name: "Đầu kéo + sơ mi rơ moóc 6 trục (SMRM cụm trục ba), đầy tải", q: 0.08, axles: [60, 90, 90, 80, 80, 80] },
  { name: "Xe ben 4 trục / xe chở vật liệu, vượt tải ≈ 40% (kịch bản)", q: 0.02, axles: [70, 70, 140, 140] },
  { name: "Đầu kéo + SMRM 5 trục chở container rỗng (chiều về)", q: 0.05, axles: [55, 45, 45, 25, 25] }
];

/** Danh mục xe của bảng tính gốc với tỷ lệ để trống: người dùng nhập tỷ lệ theo số liệu đếm xe của tuyến. */
export function vehicleTemplate(): VehicleDraft[] {
  return SAMPLE_VEHICLES.map((v) => ({ id: newId(), name: v.name, q: null, axles: [...v.axles] }));
}

export function sampleTraffic(): TrafficDraft {
  return {
    ADTT: 300,
    designLife: 20,
    gr: 0.05,
    kch: 0.55,
    fL: 1,
    nPer3000: null,
    eta: 0.35,
    axleSource: "vehicle-mix",
    axleSpectrum: [],
    vehicleMix: SAMPLE_VEHICLES.map((v) => ({ id: newId(), name: v.name, q: v.q, axles: [...v.axles] })),
    sourceNote: "Ví dụ của bảng tính gốc, tải trục giả định"
  };
}

/**
 * Đoạn cải tạo mẫu: tấm BTXM trên mặt đường nhựa cũ, số đo võng giả định (golden G7, trường hợp A). η, t, trục nặng nhất
 * nhập thêm để xem được phần cấu tạo.
 */
export function sampleRehabilitation(): Segment {
  // E_t thật lấy từ bảng đo võng của đoạn; trị số trong `sections` chỉ để qua schema rồi bị draftFromInput bỏ.
  const input = pavementInputSchema.parse({ ...oldAsphalt.slab, base: { type: "old-asphalt", sections: [{ name: "Đoạn 1", Et: 1 }] }, subbaseLayers: [], E0: null });
  return {
    ...newSegment("Đoạn 2 – cải tạo mặt đường nhựa cũ (số liệu giả định)"),
    chainage: "Km0+000 – Km2+400",
    deflection: draftFromDeflection(deflectionInputSchema.parse(oldAsphalt.deflection), "Số liệu giả định, không phải số đo của công trình nào"),
    alternatives: [draftFromInput(input, { designLife: 20, eta: 0.54, maxAxleLoad: 140 }, "PA1 – tấm BTXM trên mặt đường nhựa cũ")]
  };
}

export function sampleProject(now: Date = new Date()): Project {
  const p = newProject("Dự án mẫu – đường KCN mẫu", now);
  const { input, traffic } = SAMPLE_G3;
  const alt = draftFromInput(
    {
      ...input,
      slab: { ...input.slab },
      base: { ...input.base },
      subbaseLayers: input.subbaseLayers.map((l) => ({ ...l }))
    },
    traffic,
    "PA1 – theo bảng tính hiện hành"
  );
  return {
    ...p,
    owner: "CĐT",
    segments: [{ ...newSegment("Đoạn 1"), chainage: "Km0+000 – Km0+500", traffic: sampleTraffic(), alternatives: [linkAlternative(alt)] }, sampleRehabilitation()]
  };
}
