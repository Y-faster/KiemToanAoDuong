/*
 * Mô hình tấm hai lớp tách rời trên nền đàn hồi, Điều 8.4 (KB2).
 * Hằng số trong thân biểu thức để trong code theo CLAUDE.md, ghi số hiệu BT cạnh.
 */

/** r_g = 1,21·[(D_c + D_b)/E_t]^(1/3) (m), BT (25). */
export function twoLayerRadius(Dc: number, Db: number, Et: number): number {
  return 1.21 * Math.cbrt((Dc + Db) / Et); // BT (25)
}

/** σ_ps = 1,45·10⁻³/(1 + D_b/D_c)·r_g^0,65·h_c⁻²·P^0,94 (MPa), BT (25). */
export function loadStress84(Dc: number, Db: number, rg: number, hc: number, P: number): number {
  return (1.45e-3 / (1 + Db / Dc)) * rg ** 0.65 * hc ** -2 * P ** 0.94; // BT (25)
}

/** σ_bps = 1,41·10⁻³/(1 + D_c/D_b)·r_g^0,68·h_b⁻²·P_s^0,94 (MPa), BT (27). */
export function baseLoadStress(Dc: number, Db: number, rg: number, hb: number, Ps: number): number {
  return (1.41e-3 / (1 + Dc / Db)) * rg ** 0.68 * hb ** -2 * Ps ** 0.94; // BT (27)
}

/** k_n = ½·(h_c/E_c + h_b/E_b)⁻¹ (MPa/m), BT (28). Có lớp BTN cách ly thì lấy giá trị Điều 8.4.5 (data). */
export function interlayerStiffness(hc: number, Ec: number, hb: number, Eb: number): number {
  return 0.5 / (hc / Ec + hb / Eb); // BT (28)
}

/** r_β = [D_c·D_b / ((D_c + D_b)·k_n)]^(1/4) (m), BT (28). */
export function rBetaOf(Dc: number, Db: number, kn: number): number {
  return ((Dc * Db) / ((Dc + Db) * kn)) ** 0.25; // BT (28)
}

/** ζ = −[(k_n·r_g⁴ − D_c)·r_β³] / [(k_n·r_β⁴ − D_c)·r_g³], BT (28). */
export function zetaOf(kn: number, rg: number, rBeta: number, Dc: number): number {
  return -((kn * rg ** 4 - Dc) * rBeta ** 3) / ((kn * rBeta ** 4 - Dc) * rg ** 3); // BT (28)
}
