import { CalcError } from "@kiemtoan/pave-common";

/* Kiểm tra bền vững (KB5, mục 5) và độ nhạy từng tham số (KB7). Đánh giá lại bằng lõi, không ngoại suy. */

export interface VariantCheck {
  /** Kết luận của lõi. */
  pass: boolean;
  ratio: number;
  /** Lý do không đạt ngoài tỷ lệ sử dụng (ví dụ cấu tạo), để hiển thị. */
  reason?: string;
}
export type VariantOutcome = ({ state: "ok" } & VariantCheck) | { state: "not-evaluated"; reason: string };

function attempt<C>(variant: C, check: (c: C) => VariantCheck): VariantOutcome {
  try {
    return { state: "ok", ...check(variant) };
  } catch (e) {
    if (!(e instanceof CalcError)) throw e;
    return { state: "not-evaluated", reason: e.message };
  }
}

export interface StressScenario<C> {
  id: string;
  /** Phương án trong điều kiện bất lợi, hoặc lý do chưa xét được (thiếu số liệu). */
  apply: (candidate: C) => { ok: true; candidate: C } | { ok: false; reason: string };
}

/** robust: đạt mọi tình huống · sensitive: có tình huống không đạt · not-evaluated: chưa xét đủ và chưa thấy tình huống nào không đạt. */
export type StressVerdict = "robust" | "sensitive" | "not-evaluated";
export interface StressResult {
  verdict: StressVerdict;
  outcomes: Array<{ id: string; outcome: VariantOutcome }>;
}

export function stressTest<C>(candidate: C, scenarios: ReadonlyArray<StressScenario<C>>, check: (c: C) => VariantCheck): StressResult {
  const outcomes = scenarios.map((s) => {
    const v = s.apply(candidate);
    const outcome: VariantOutcome = v.ok ? attempt(v.candidate, check) : { state: "not-evaluated", reason: v.reason };
    return { id: s.id, outcome };
  });
  const failed = outcomes.some((o) => o.outcome.state === "ok" && !o.outcome.pass);
  const complete = outcomes.length > 0 && outcomes.every((o) => o.outcome.state === "ok");
  return { verdict: failed ? "sensitive" : complete ? "robust" : "not-evaluated", outcomes };
}

export interface SensitivityParameter<C> {
  id: string;
  /** Phương án với tham số nhân hệ số `factor` (1 ± biên). */
  scale: (candidate: C, factor: number) => C;
}
export interface SensitivityRow {
  id: string;
  low: VariantOutcome;
  high: VariantOutcome;
}

/** Đổi từng tham số −margin và +margin (ví dụ 0,1 = ±10%), giữ các tham số khác. */
export function sensitivity<C>(candidate: C, parameters: ReadonlyArray<SensitivityParameter<C>>, margin: number, check: (c: C) => VariantCheck): SensitivityRow[] {
  if (!(margin > 0 && margin < 1)) throw new CalcError("INVALID_INPUT", "Biên độ nhạy phải trong khoảng 0–100%", { margin });
  return parameters.map((p) => ({
    id: p.id,
    low: attempt(p.scale(candidate, 1 - margin), check),
    high: attempt(p.scale(candidate, 1 + margin), check)
  }));
}
