import type { CalcWarning } from "@kiemtoan/pave-common";
import {
  checkConstructive,
  checkRigidPavement,
  computeNe,
  designJoints,
  pavementInputSchema,
  rigidQuantities,
  sweepThickness,
  trafficInputSchema,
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
    warnings: [...seen.values()],
    overall: strength.values.strengthOk === "pass" && constructive.values.constructiveOk === "pass" ? "pass" : "fail",
    sweep: sweepThickness(input, Array.from({ length: 18 }, (_, i) => (18 + i) / 100)),
    quantities: rigidQuantities(input),
    cost: null,
    ...patch
  };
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
  "quy mô nhẹ, đường cấp IV": () => report({ ...goldenInput("G1-B1.json"), roadClass: "IV", gammaR: 1.05, Ne: 20000, Pm: 100 })
};
