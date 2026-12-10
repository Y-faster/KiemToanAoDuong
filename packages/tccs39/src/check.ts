import { CalcError, type CalcWarning, type TraceEntry } from "@kiemtoan/pave-common";
import type { PavementInput } from "./input.js";

export interface PavementResult {
  /** Đại lượng trung gian và kết quả, khóa trùng tên khóa trong golden (Et, r, sigmaPr, …). */
  values: Record<string, number | string | null>;
  trace: TraceEntry[];
  warnings: CalcWarning[];
}

/**
 * Kiểm toán kết cấu áo đường cứng theo TCCS 39:2022 (KB1, KB2). Cài đặt ở P1.
 * Ném CalcError khi thiếu dữ liệu hoặc đầu vào ngoài khoảng tiêu chuẩn.
 */
export function checkRigidPavement(input: PavementInput): PavementResult {
  throw new CalcError("NOT_IMPLEMENTED", "checkRigidPavement: chưa cài đặt (P1)", { model: input.base.type });
}
