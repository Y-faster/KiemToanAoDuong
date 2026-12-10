/*
 * Mô hình tấm một lớp trên nền đàn hồi, Điều 8.3 (KB1).
 * Hằng số trong thân biểu thức (1,47·10⁻³; 0,70; 0,94; 1,21) để trong code theo CLAUDE.md, ghi số hiệu BT cạnh.
 */

/** Độ cứng chống uốn của tấm D = E·h³ / [12(1 − μ²)] (MN·m), BT (11) cho D_c, BT (25) cho D_b. */
export function flexuralRigidity(E: number, h: number, mu: number): number {
  return (E * h ** 3) / (12 * (1 - mu * mu));
}

/** Bán kính độ cứng tương đối r = 1,21·(D_c/E_t)^(1/3) (m), BT (11). */
export function relativeStiffnessRadius(Dc: number, Et: number): number {
  return 1.21 * Math.cbrt(Dc / Et); // BT (11)
}

/** σ_ps = 1,47·10⁻³·r^0,70·h_c⁻²·P^0,94 (MPa), BT (11). Với P = P_m cho σ_pm (Điều 8.3.5). */
export function loadStress83(r: number, hc: number, P: number): number {
  return 1.47e-3 * r ** 0.7 * hc ** -2 * P ** 0.94; // BT (11)
}

/** Hệ số mỏi k_f = N_e^λ, BT (16). */
export function fatigueFactor(Ne: number, lambda: number): number {
  return Ne ** lambda;
}
