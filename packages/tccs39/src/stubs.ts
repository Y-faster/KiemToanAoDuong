import { CalcError } from "@kiemtoan/pave-common";
import type { PavementInput } from "./input.js";

/** Quét h_c (sheet Toi Uu h_c) – P1, golden G5. Mỗi phần tử: khóa như cột của G5 (Dc, r, …, result). */
export function sweepThickness(input: PavementInput, hcValues: readonly number[]): Record<string, number | string>[] {
  throw new CalcError("NOT_IMPLEMENTED", "sweepThickness: chưa cài đặt (P1)", { model: input.base.type, count: hcValues.length });
}

/** Quy đổi N_e theo Phụ lục A (hai cách) – P2, golden G6. n/3000 là đầu vào bắt buộc, không mặc định 1 (U-11). */
export function computeNe(input: unknown): Record<string, number | string> {
  throw new CalcError("NOT_IMPLEMENTED", "computeNe: chưa cài đặt (P2)", { input });
}
