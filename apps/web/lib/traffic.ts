import { compareClose, type CalcWarning } from "@kiemtoan/pave-common";
import { coefficient, computeNe, loadTccs39Data, trafficInputSchema, type Tccs39Data, type TrafficInput, type TrafficResult } from "@kiemtoan/tccs39";
import { formatInput, formatNumber, parseNumber } from "@kiemtoan/ui";
import { toIssue, type InputIssue } from "./build-input";
import { evaluateAlternative, run, type Evaluation, type Outcome } from "./evaluate";
import type { AlternativeDraft, Segment, TrafficDraft } from "./model";

/*
 * Quy đổi trục xe ra N_e cho một đoạn tuyến (Phụ lục A, lõi computeNe) và nối kết quả vào các phương án.
 * Phương án `trafficLinked` không lưu bản sao N_e, t, η, trục đơn nặng nhất: các giá trị đó tính lại từ bảng của đoạn
 * mỗi lần đánh giá, nên sửa bảng trục xe thì mọi phương án nối theo, không có số cũ sót lại.
 */

export type TrafficBuild = { ok: true; input: TrafficInput } | { ok: false; missing: string[]; issues: InputIssue[] };

/** Bản nháp → đầu vào computeNe. Chỉ đưa bảng của cách đang chọn; thiếu ô nào báo ô đó. */
export function buildTraffic(t: TrafficDraft | null): TrafficBuild {
  if (t === null) return { ok: false, missing: ["traffic"], issues: [] };
  const missing: string[] = [];
  const need = (path: string, v: number | null): number => {
    if (v === null) {
      missing.push(path);
      return Number.NaN;
    }
    return v;
  };
  const common = {
    ADTT: need("ADTT", t.ADTT),
    designLife: need("designLife", t.designLife),
    gr: need("gr", t.gr),
    kch: need("kch", t.kch),
    fL: need("fL", t.fL),
    eta: need("eta", t.eta)
  };
  let candidate: unknown;
  if (t.axleSource === "axle-spectrum") {
    if (t.axleSpectrum.length === 0) missing.push("axleSpectrum");
    candidate = {
      ...common,
      axleSource: t.axleSource,
      nPer3000: need("nPer3000", t.nPer3000),
      axleSpectrum: t.axleSpectrum.map((g, i) => ({ p: need(`axleSpectrum.${i}.p`, g.p), P: need(`axleSpectrum.${i}.P`, g.P) }))
    };
  } else if (t.axleSource === "vehicle-mix") {
    if (t.vehicleMix.length === 0) missing.push("vehicleMix");
    candidate = {
      ...common,
      axleSource: t.axleSource,
      vehicleMix: t.vehicleMix.map((v, i) => {
        if (v.name.trim() === "") missing.push(`vehicleMix.${i}.name`);
        if (v.axles.length === 0) missing.push(`vehicleMix.${i}.axles`);
        return { name: v.name, q: need(`vehicleMix.${i}.q`, v.q), axles: v.axles };
      })
    };
  } else {
    missing.push("axleSource");
  }
  if (missing.length > 0) return { ok: false, missing, issues: [] };
  const parsed = trafficInputSchema.safeParse(candidate);
  return parsed.success ? { ok: true, input: parsed.data } : { ok: false, missing: [], issues: parsed.error.issues.map(toIssue) };
}

export interface TrafficEvaluation {
  build: TrafficBuild;
  outcome: Outcome<TrafficResult> | null;
}

export function evaluateTraffic(t: TrafficDraft | null, data?: Tccs39Data): TrafficEvaluation {
  const build = buildTraffic(t);
  return { build, outcome: build.ok ? run(() => computeNe(build.input, data)) : null };
}

/** Bốn ô phương án lấy từ bảng quy đổi của đoạn. */
export const LINKED_FIELDS = ["Ne", "designLife", "eta", "maxAxleLoad"] as const;
export type LinkedValues = Pick<AlternativeDraft, (typeof LINKED_FIELDS)[number]>;

const NOTHING: LinkedValues = { Ne: null, designLife: null, eta: null, maxAxleLoad: null };

export function linkedValues(ev: TrafficEvaluation): LinkedValues {
  if (!ev.build.ok || ev.outcome === null || !ev.outcome.ok) return NOTHING;
  const { designLife, eta } = ev.build.input;
  const { Ne, maxAxleLoad } = ev.outcome.result.values;
  return { Ne, designLife, eta, maxAxleLoad };
}

/** Phương án với bốn ô giao thông đã điền từ bảng của đoạn (phương án không nối thì giữ nguyên). */
export function resolveAlternative(alt: AlternativeDraft, ev: TrafficEvaluation): AlternativeDraft {
  return alt.trafficLinked ? { ...alt, ...linkedValues(ev) } : alt;
}

/** Nối vào bảng của đoạn: xóa bốn số nhập tay để file không còn giá trị không dùng. */
export function linkAlternative(alt: AlternativeDraft): AlternativeDraft {
  return { ...alt, ...NOTHING, trafficLinked: true };
}

/** Bỏ nối: chép số đang dùng vào ô nhập tay, kết quả kiểm toán không đổi khi vừa bỏ nối. */
export function unlinkAlternative(alt: AlternativeDraft, ev: TrafficEvaluation): AlternativeDraft {
  return { ...resolveAlternative(alt, ev), trafficLinked: false };
}

/** Cảnh báo của phần quy đổi mà phương án nối phải mang theo, thêm cảnh báo khi P_s nhập đè khác P_s đã dùng để quy đổi. */
export function linkedWarnings(alt: AlternativeDraft, ev: TrafficEvaluation, data: Tccs39Data = loadTccs39Data()): CalcWarning[] {
  if (!alt.trafficLinked || ev.outcome === null || !ev.outcome.ok) return [];
  const out = [...ev.outcome.result.warnings];
  const Ps = coefficient(data, "Ps");
  if (alt.Ps !== null && !compareClose(alt.Ps, Ps.value, { rel: 1e-9 }).ok) {
    out.push({
      code: "PS-MISMATCH",
      message: `N_e của đoạn quy đổi về trục ${formatNumber(Ps.value)} kN, còn phương án nhập P_s = ${formatNumber(alt.Ps)} kN: hai số không cùng trục tiêu chuẩn.`,
      clause: Ps.source
    });
  }
  return out;
}

export interface SegmentEvaluation {
  /** Phương án đã điền số từ bảng của đoạn. */
  resolved: AlternativeDraft;
  evaluation: Evaluation;
  /** Cảnh báo quy đổi làm sai lệch N_e (Σ tỷ lệ khác 100 %, P_s lệch): hiện ngay cạnh kết luận. */
  trafficAlerts: CalcWarning[];
}

const ALERT_CODES: ReadonlySet<string> = new Set(["SUM-P", "SUM-Q", "PS-MISMATCH"]);

export function evaluateInSegment(alt: AlternativeDraft, traffic: TrafficEvaluation, data?: Tccs39Data): SegmentEvaluation {
  const resolved = resolveAlternative(alt, traffic);
  const warnings = linkedWarnings(alt, traffic, data);
  return { resolved, evaluation: evaluateAlternative(resolved, data, warnings), trafficAlerts: warnings.filter((w) => ALERT_CODES.has(w.code)) };
}

/**
 * Loại xe (hoặc nhóm trục) có tỷ lệ 0 nhưng tải trục lớn hơn mọi trục đang có tỷ lệ: lõi vẫn lấy tải trục đó làm trục đơn
 * nặng nhất. Trả tên dòng để nhắc xóa.
 */
export function zeroShareGoverning(t: TrafficDraft): string | null {
  if (t.axleSource === "axle-spectrum") {
    const active = Math.max(0, ...t.axleSpectrum.map((g) => (g.p === 0 ? 0 : (g.P ?? 0))));
    const g = t.axleSpectrum.find((x) => x.p === 0 && (x.P ?? 0) > active);
    return g?.P == null ? null : `Trục ${formatNumber(g.P)} kN`;
  }
  if (t.axleSource !== "vehicle-mix") return null;
  const top = (list: TrafficDraft["vehicleMix"]) => Math.max(0, ...list.flatMap((v) => v.axles));
  const active = top(t.vehicleMix.filter((v) => v.q !== 0));
  return t.vehicleMix.find((v) => v.q === 0 && top([v]) > active)?.name ?? null;
}

/** Cấp đường chung của các phương án trong đoạn (để gợi ý tra bảng); khác nhau hoặc chưa chọn thì null. */
export function segmentRoad(s: Segment): Pick<AlternativeDraft, "roadClass" | "carriagewayWidth"> {
  const common = <T,>(xs: readonly T[]): T | null => {
    const set = new Set(xs.filter((x) => x !== null));
    return set.size === 1 ? ([...set][0] ?? null) : null;
  };
  return { roadClass: common(s.alternatives.map((a) => a.roadClass)), carriagewayWidth: common(s.alternatives.map((a) => a.carriagewayWidth)) };
}

export type AxleListParse = { ok: true; axles: number[] } | { ok: false; message: string };

/** "60 + 90 + 90" hoặc "60; 90; 90" → tải từng trục (kN). Dấu phẩy là dấu thập phân nên không dùng để ngăn cách. */
export function parseAxleList(text: string): AxleListParse {
  if (text.trim() === "") return { ok: true, axles: [] };
  const axles: number[] = [];
  for (const raw of text.split(/[;+]/)) {
    const token = raw.trim();
    // Tối đa 3 chữ số và 1 số lẻ: "60,90" (dấu phẩy định để ngăn cách) phải báo lỗi, không đọc thành một trục 60,9 kN.
    const n = /^\d{1,3}([.,]\d)?$/.test(token) ? parseNumber(token) : null;
    if (n === null || !n.ok) return { ok: false, message: "Ngăn cách các trục bằng dấu + hoặc dấu ; mỗi tải trục tối đa 1 số lẻ (ví dụ 60 + 97,5)" };
    if (!(n.value > 0)) return { ok: false, message: "Tải trục phải > 0" };
    axles.push(n.value);
  }
  return { ok: true, axles };
}

export function formatAxleList(axles: readonly number[]): string {
  return axles.map(formatInput).join(" + ");
}
