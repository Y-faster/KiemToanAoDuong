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

/**
 * Sai số máy cho phép khi so vế trái với vế phải: đạt khi tỷ lệ ≤ 1 + 1e-9. Quy ước số học
 * để kết luận không phụ thuộc làm tròn dấu phẩy động khi tỷ lệ sát 1; không phải hệ số của tiêu chuẩn.
 */
const RATIO_EPS = 1e-9;

/** Điều kiện giới hạn dạng γ_r·Σσ ≤ R, BT (6), (7), (8). */
export function limitState(gammaR: number, stresses: readonly number[], resistance: number): LimitState {
  const stress = gammaR * stresses.reduce((s, x) => s + x, 0);
  const ratio = stress / resistance;
  return { stress, resistance, ratio, verdict: ratio <= 1 + RATIO_EPS ? "pass" : "fail" };
}
