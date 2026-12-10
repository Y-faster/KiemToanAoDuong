import { CalcError } from "@kiemtoan/pave-common";

/** Quét h_c (sheet Toi Uu h_c) – P1, golden G5. */
export function sweepThickness(input: unknown, hcValues: readonly number[]): Record<string, number | string>[] {
  throw new CalcError("NOT_IMPLEMENTED", "sweepThickness: chưa cài đặt (P1)", { input, count: hcValues.length });
}

/** Quy đổi N_e theo Phụ lục A (hai cách) – P2, golden G6. */
export function computeNe(input: unknown): Record<string, number> {
  throw new CalcError("NOT_IMPLEMENTED", "computeNe: chưa cài đặt (P2)", { input });
}
