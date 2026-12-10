import { CalcError } from "@kiemtoan/pave-common";

/**
 * Hệ số C_L, BT (23) (mô hình 8.3, ζ = 0) và BT (28) (mô hình 8.4):
 * C_L = 1 − [1/(1+ζ)]·(sh t·cos t + ch t·sin t)/(cos t·sin t + sh t·ch t), t = L/(3r).
 */
export function curlingFactor(t: number, zeta = 0): number {
  const num = Math.sinh(t) * Math.cos(t) + Math.cosh(t) * Math.sin(t);
  const den = Math.cos(t) * Math.sin(t) + Math.sinh(t) * Math.cosh(t);
  return 1 - (1 / (1 + zeta)) * (num / den); // BT (23), (28)
}

/** B_L = 1,77·e^(−4,48·h_c)·C_L − 0,131·(1 − C_L), BT (23). */
export function curlingStressFactor(hc: number, CL: number): number {
  return 1.77 * Math.exp(-4.48 * hc) * CL - 0.131 * (1 - CL); // BT (23)
}

/** σ_tmax = α_c·h_c·E_c·T_g/2·B_L (MPa), BT (22); T_g theo °C/m. */
export function maxThermalStress(alphaC: number, hc: number, Ec: number, Tg: number, BL: number): number {
  return ((alphaC * hc * Ec * Tg) / 2) * BL; // BT (22)
}

export interface KtRegressionSet {
  at: number;
  bt: number;
  ct: number;
}

export interface ThermalFatigue {
  kt: number;
  /** k_t theo từng bộ hệ số của Điều 8.3.7 (null khi σ_tmax ≤ 0). */
  perSet: (number | null)[];
  /** true khi kết quả đã bị đặt bằng 0 (σ_tmax ≤ 0 hoặc BT (24) cho số âm) – nhận định U-03. */
  clamped: boolean;
}

/**
 * k_t = (f_r/σ_tmax)·[a_t·(σ_tmax/f_r)^b_t − c_t], BT (24); tính với cả hai bộ hệ số và lấy lớn hơn (Điều 8.3.7).
 * σ_tmax ≤ 0 → k_t = 0 và k_t < 0 → 0: nhận định của bảng tính (U-03), không có trong tiêu chuẩn.
 */
export function thermalFatigueFactor(sigmaTmax: number, fr: number, sets: readonly KtRegressionSet[]): ThermalFatigue {
  if (sets.length === 0) throw new CalcError("MISSING_DATA", "Thiếu bộ hệ số k_t (Điều 8.3.7)");
  if (sigmaTmax <= 0) return { kt: 0, perSet: sets.map(() => null), clamped: true };
  const s = sigmaTmax / fr;
  const perSet = sets.map(({ at, bt, ct }) => (1 / s) * (at * s ** bt - ct)); // BT (24)
  const best = Math.max(...perSet);
  return best < 0 ? { kt: 0, perSet, clamped: true } : { kt: best, perSet, clamped: false };
}
