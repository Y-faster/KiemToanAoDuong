import type { CalcWarning, TraceEntry, ValueBasis } from "@kiemtoan/pave-common";

/** Bộ ghi truy vết và cảnh báo dùng chung cho một lần kiểm toán. */
export class Recorder {
  readonly trace: TraceEntry[] = [];
  readonly warnings: CalcWarning[] = [];

  /** Ghi một dòng truy vết và trả lại giá trị để viết liền trong biểu thức. */
  record<V extends number | string | boolean>(
    symbol: string,
    value: V,
    unit: string,
    formula: string,
    clause: string,
    basis: ValueBasis = "standard"
  ): V {
    this.trace.push({ symbol, value, unit, formula, clause, basis });
    return value;
  }

  warn(warning: CalcWarning): void {
    if (!this.warnings.some((w) => w.code === warning.code)) this.warnings.push(warning);
  }
}
