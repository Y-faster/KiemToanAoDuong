import { draftFromInput, newProject, newSegment, type Project } from "./model";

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
    segments: [{ ...newSegment("Đoạn 1"), chainage: "Km0+000 – Km0+500", alternatives: [alt] }]
  };
}
