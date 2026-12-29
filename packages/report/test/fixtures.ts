import type { CalcWarning } from "@kiemtoan/pave-common";
import {
  checkConstructive,
  checkRigidPavement,
  computeNe,
  deflectionInputSchema,
  deflectionSections,
  designJoints,
  loadTccs39Data,
  pavementInputSchema,
  rigidQuantities,
  sweepThickness,
  trafficInputSchema,
  type DeflectionInput,
  type PavementInput,
  type TrafficInput
} from "@kiemtoan/tccs39";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { RigidReportInput } from "../src/index.js";

const GOLDEN = join(import.meta.dirname, "..", "..", "tccs39", "test", "golden");
const read = (file: string): unknown => JSON.parse(readFileSync(join(GOLDEN, file), "utf8"));

export function goldenInput(file: string): PavementInput {
  return pavementInputSchema.parse(z.looseObject({ input: z.unknown() }).parse(read(file)).input);
}

export function goldenTraffic(method: "vehicle-mix" | "axle-spectrum"): TrafficInput {
  const g6 = z.looseObject({ cases: z.record(z.string(), z.looseObject({ input: z.unknown() })) }).parse(read("G6-ne.json"));
  return trafficInputSchema.parse(g6.cases[method]?.input);
}

/** Dựng hồ sơ từ đầu vào lõi. Có `traffic` thì N_e lấy từ bảng quy đổi. */
export function report(base: PavementInput, traffic?: TrafficInput, patch: Partial<RigidReportInput> = {}): RigidReportInput {
  const ne = traffic === undefined ? null : computeNe(traffic);
  const input: PavementInput = ne === null ? base : { ...base, Ne: ne.values.Ne };
  const context = { designLife: traffic?.designLife ?? 20, eta: traffic?.eta ?? 0.35, maxAxleLoad: ne?.values.maxAxleLoad ?? 140 };
  const strength = checkRigidPavement(input);
  const constructive = checkConstructive(input, context);
  const joints = designJoints(input);
  const seen = new Map<string, CalcWarning>();
  for (const w of [...(ne?.warnings ?? []), ...strength.warnings, ...constructive.warnings, ...joints.warnings]) seen.set(w.code, w);
  return {
    header: {
      projectName: "Dự án mẫu",
      owner: "CĐT",
      location: "",
      company: "Đơn vị tư vấn mẫu",
      logo: "",
      preparedBy: "Người lập mẫu",
      checkedBy: "",
      segmentName: "Đoạn 1",
      chainage: "Km0+000 – Km0+500",
      alternativeName: "PA1",
      documentDate: "2026-12-27",
      revision: "01",
      extraBases: []
    },
    engine: { coreVersion: "0.0.0+test", data: [{ id: "coefficients", dataVersion: "0.4.0" }] },
    input,
    strength,
    constructive,
    constructiveTraffic: context,
    joints,
    traffic: traffic === undefined || ne === null ? null : { input: traffic, result: ne, sourceNote: "Tải trục giả định, ví dụ" },
    deflection: null,
    warnings: [...seen.values()],
    trafficAlerts: (ne?.warnings ?? []).filter((w) => w.code === "SUM-P" || w.code === "SUM-Q"),
    overall: strength.values.strengthOk === "pass" && constructive.values.constructiveOk === "pass" ? "pass" : "fail",
    sweep: sweepThickness(input, Array.from({ length: 18 }, (_, i) => (18 + i) / 100)),
    quantities: rigidQuantities(input),
    pourLength: { value: 100, entered: false },
    cost: null,
    ...patch
  };
}

/** Hồ sơ KB3 dựng từ golden G7 (số liệu đo võng giả định). */
export function oldAsphaltReport(name: "A_benkelman" | "B_fwd" | "C_benkelman_cemented", edit: (d: DeflectionInput) => DeflectionInput = (d) => d, editSlab: (i: PavementInput) => PavementInput = (i) => i): RigidReportInput {
  const g7 = z.looseObject({ cases: z.record(z.string(), z.looseObject({ input: z.strictObject({ doVong: z.unknown(), tam: z.looseObject({}) }) })) }).parse(read("G7-deflection.json"));
  const raw = g7.cases[name]?.input;
  const input = edit(deflectionInputSchema.parse(raw?.doVong));
  const result = deflectionSections(input);
  const slab = pavementInputSchema.parse({ ...raw?.tam, base: { type: "old-asphalt", sections: result.sections.map((s) => ({ name: s.name, Et: s.Et })) }, subbaseLayers: [], E0: null });
  const r = report(editSlab(slab), undefined, { deflection: { input, result, sourceNote: "Số liệu đo giả định, ví dụ" } });
  return { ...r, warnings: [...result.warnings, ...r.warnings] };
}

/** Cận trên N_e của một quy mô trong Bảng 1. */
export function classLimit(key: "light" | "medium" | "heavy"): number {
  const max = loadTccs39Data().trafficClasses.records.find((x) => x.key === key)?.NeMax;
  if (max == null) throw new Error(key);
  return max;
}

function skewedMix(): TrafficInput {
  const t = goldenTraffic("vehicle-mix");
  if (t.vehicleMix === undefined) throw new Error("vehicle-mix");
  return { ...t, vehicleMix: t.vehicleMix.map((x, i) => (i === 0 ? { ...x, q: x.q / 2 } : x)) };
}

const G3 = goldenInput("G3-sheet-current.json");
const G3b = goldenInput("G3b-lean-concrete.json");
/** Các nhánh của lõi: 8.3 / 8.4, ĐK3, BTN cách ly, móng BTN, không lớp hạt, σ_tmax < 0, E_c thí nghiệm, không đạt, hai cách N_e. */
export const CASES: Record<string, () => RigidReportInput> = {
  "G1 (8.3, móng hạt)": () => report(goldenInput("G1-B1.json")),
  "G2 (8.4, α_c nhập)": () => report(goldenInput("G2-B2.json")),
  "G2b (8.4, α_c tra bảng)": () => report(goldenInput("G2b-alpha-table.json")),
  "G3 + N_e theo thành phần xe": () => report(G3, goldenTraffic("vehicle-mix")),
  "G3 + N_e theo phổ trục": () => report(G3, goldenTraffic("axle-spectrum")),
  "G3b (ĐK3, BTN cách ly)": () => report(G3b),
  "G3b không BTN cách ly": () => report({ ...G3b, base: { type: "lean-concrete", hb: 0.18, Eb: 21000, muB: 0.2, fbr: 2.5, asphaltInterlayer: false } }),
  "G3c (8.3, nhiều lớp hạt)": () => report(goldenInput("G3c-granular-two-layers.json")),
  "G3e (móng BTN)": () => report(goldenInput("G3e-asphalt-base.json")),
  "h_x = 0": () => report({ ...G3, subbaseLayers: [] }),
  "σ_tmax < 0": () => report({ ...G3, slab: { ...G3.slab, hc: 0.35 } }),
  "f_r nội suy, E_c thí nghiệm": () => report({ ...G3, slab: { ...G3.slab, fr: 4.7, EcTest: 30500 } }),
  "f_r nội suy, không đạt": () => report({ ...G3, slab: { ...G3.slab, fr: 4.7, hc: 0.2 } }),
  "f_r ở cột cuối Bảng 11": () => report({ ...G3, slab: { ...G3.slab, fr: 5.5 } }),
  "BTN cách ly trên móng gia cố xi măng": () => report({ ...G3, base: { type: "cement-treated", hb: 0.18, Eb: 1500, muB: 0.2, asphaltInterlayer: true } }),
  "P_s khác 100 kN": () => report({ ...G3, Ps: 120 }),
  "suất tăng trưởng 0": () => report(G3, { ...goldenTraffic("vehicle-mix"), gr: 0 }),
  "tổng tỷ lệ xe khác 100%": () => report(G3, skewedMix()),
  "N_e đúng ranh giới nặng – rất nặng": () => report({ ...G3, Ne: classLimit("heavy") }),
  "N_e đúng ranh giới nhẹ – trung bình": () => report({ ...G3, Ne: classLimit("light") }),
  "đường cao tốc, móng BT nghèo, quy mô rất nặng": () => report({ ...G3b, roadClass: "expressway", gammaR: 1.4, Ne: classLimit("heavy") * 2 }),
  "đường cấp III, có bề rộng phần xe chạy, khai báo móng dưới": () =>
    report({ ...G3, roadClass: "III", gammaR: 1.1, carriagewayWidth: 7, subbaseLayers: [{ h: 0.15, E: 300, material: "granular" }], joints: { tieBars: true, dowels: true } }),
  "KB3 Benkelman (K_t theo điểm, ba đoạn)": () => oldAsphaltReport("A_benkelman"),
  "KB3 Benkelman (Hình D.2, đo cả dưới 20 °C)": () => oldAsphaltReport("C_benkelman_cemented"),
  "KB3 FWD": () => oldAsphaltReport("B_fwd"),
  "KB3 FWD, lực khác 50 kN, một đoạn": () => oldAsphaltReport("B_fwd", (d) => ({ ...d, boundaries: [], points: d.points.map((p, i) => ({ ...p, loadKN: 48 + (i % 5) })) })),
  "KB3 Benkelman, xe tiêu chuẩn, không hiệu chỉnh": () =>
    oldAsphaltReport("A_benkelman", (d) => ({ ...d, roadClass: null, measurement: { method: "benkelman" }, temperature: { mode: "none" }, season: { mode: "none" } })),
  "quy mô nhẹ, đường cấp IV": () => report({ ...goldenInput("G1-B1.json"), roadClass: "IV", gammaR: 1.05, Ne: 20000, Pm: 100 })
};
