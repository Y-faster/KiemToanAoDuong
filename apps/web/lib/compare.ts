import { sensitivity, type SensitivityParameter, type SensitivityRow } from "@kiemtoan/optimizer";
import type { PavementInput } from "@kiemtoan/tccs39";
import { evaluateCost, type CostEvaluation } from "./cost";
import { fieldLabel } from "./labels";
import { overallVerdict, type OverallVerdict } from "./evaluate";
import type { AlternativeDraft, Pricing, Segment } from "./model";
import { maxRatioOf, strengthCheck } from "./optimize";
import { evaluateInSegment, evaluateTraffic, type SegmentEvaluation } from "./traffic";

/* So sánh 2–6 phương án đã lưu của một đoạn (KB6) và độ nhạy từng tham số (KB7). */

export const MIN_COMPARE = 2;
export const MAX_COMPARE = 6;

export interface CompareColumn extends SegmentEvaluation {
  alternative: AlternativeDraft;
  verdict: OverallVerdict;
  maxRatio: number | null;
  cost: CostEvaluation;
  total: number | null;
}

export function compareColumns(segment: Segment, ids: readonly string[], pricing: Pricing): CompareColumn[] {
  const traffic = evaluateTraffic(segment.traffic);
  return ids.flatMap((id): CompareColumn[] => {
    const alternative = segment.alternatives.find((a) => a.id === id);
    if (alternative === undefined) return [];
    const ev = evaluateInSegment(alternative, traffic);
    const { strength, build } = ev.evaluation;
    const cost = evaluateCost(pricing, ev.resolved, build);
    return [
      {
        ...ev,
        alternative,
        verdict: overallVerdict(ev.evaluation),
        maxRatio: strength?.ok === true ? maxRatioOf(strength.result.values) : null,
        cost,
        total: cost.state === "ok" ? (cost.result?.total ?? null) : null
      }
    ];
  });
}

/** Chênh lệch so với phương án gốc; null khi thiếu một trong hai số. */
export function delta(value: number | null, baseline: number | null): number | null {
  return value === null || baseline === null ? null : value - baseline;
}

/** Những ô đã có dòng riêng trong bảng so sánh, hoặc không ảnh hưởng kết quả (mã, tên, ghi chú, cách nối số giao thông). */
const SHOWN = new Set([
  ...["id", "name", "note", "trafficLinked"],
  ...["roadClass", "gammaR", "Tg", "shoulder", "L", "B", "Ne", "Pm", "E0"],
  ...["slab.fr", "slab.hc", "slab.EcTest", "slab.aggregate", "base.type", "base.hb", "base.Eb", "base.asphaltInterlayer", "cost.basis"]
]);

/** Mọi ô của phương án theo đường dẫn; mảng và khai báo khe nối so cả cụm. */
function leaves(d: AlternativeDraft): Map<string, unknown> {
  const { slab, base, cost, subbaseLayers, ...top } = d;
  const group = (prefix: string, o: object): Array<[string, unknown]> => Object.entries(o).map(([k, v]) => [`${prefix}.${k}`, v]);
  return new Map<string, unknown>([
    ...Object.entries(top),
    ...group("slab", slab),
    ...group("base", base),
    ...group("cost", { ...cost, userLines: cost.userLines.map(({ description, unit, quantity }) => ({ description, unit, quantity })) }),
    // Chiều dày và mô đun có dòng riêng; vật liệu chỉ dùng cho kiểm tra cấu tạo và đơn giá.
    ...subbaseLayers.map((l, i): [string, unknown] => [`subbaseLayers.${i}.material`, l.material])
  ]);
}

/** Nhãn các ô khác phương án gốc mà bảng không có dòng riêng, để chênh lệch kết quả không bị hiểu là chỉ do kết cấu. */
export function otherDifferences(d: AlternativeDraft, baseline: AlternativeDraft): string[] {
  const a = leaves(d);
  const b = leaves(baseline);
  return [...new Set([...a.keys(), ...b.keys()])].filter((k) => !SHOWN.has(k) && JSON.stringify(a.get(k)) !== JSON.stringify(b.get(k))).map(fieldLabel);
}

const SENSITIVITY_PARAMETERS: ReadonlyArray<SensitivityParameter<PavementInput>> = [
  { id: "Ne", scale: (i, f) => ({ ...i, Ne: i.Ne * f }) },
  { id: "Pm", scale: (i, f) => ({ ...i, Pm: i.Pm * f }) },
  { id: "E0", scale: (i, f) => ({ ...i, E0: i.E0 * f }) },
  // E_c đi theo f_r qua Bảng 11 (trừ khi có E_c thí nghiệm); vượt Bảng 11 thì phía đó không tính được.
  { id: "slab.fr", scale: (i, f) => ({ ...i, slab: { ...i.slab, fr: i.slab.fr * f } }) }
];

/** ĐK1–3 khi đổi N_e, P_m, E_0, f_r đi ±margin, mỗi lần một tham số. null khi phương án chưa đủ số liệu. */
export function sensitivityOf(c: CompareColumn, margin: number): SensitivityRow[] | null {
  const { build } = c.evaluation;
  return build.ok ? sensitivity(build.input, SENSITIVITY_PARAMETERS, margin, strengthCheck) : null;
}
