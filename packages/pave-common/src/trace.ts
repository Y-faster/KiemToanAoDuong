/** Phân loại nguồn gốc của một giá trị (CLAUDE.md, mục Quy tắc miền). */
export type ValueBasis = "standard" | "engineer-choice" | "engineering-judgment";

/** Một dòng truy vết để in thẳng vào thuyết minh. */
export interface TraceEntry {
  symbol: string;
  value: number | string | boolean;
  unit: string;
  formula: string;
  clause: string;
  basis: ValueBasis;
}

export interface CalcWarning {
  code: string;
  message: string;
  clause?: string;
  engineeringJudgment?: boolean;
}
