export type Verdict = "pass" | "fail";

export interface LimitState {
  /** Vế trái (MPa). */
  stress: number;
  /** Vế phải: cường độ (MPa). */
  resistance: number;
  /** Tỷ lệ sử dụng = vế trái / vế phải (để hiển thị, không có trong tiêu chuẩn). */
  ratio: number;
  verdict: Verdict;
}

/** Điều kiện giới hạn dạng γ_r·Σσ ≤ R, BT (6), (7), (8). */
export function limitState(gammaR: number, stresses: readonly number[], resistance: number): LimitState {
  const stress = gammaR * stresses.reduce((s, x) => s + x, 0);
  return { stress, resistance, ratio: stress / resistance, verdict: stress <= resistance ? "pass" : "fail" };
}
