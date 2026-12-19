import { formatNumber, parseNumber, scaleBy } from "./number.js";

export interface Bounds {
  min?: number;
  max?: number;
}

export interface FieldRules {
  required?: boolean;
  /** Khoảng cho phép theo tiêu chuẩn/lõi (đơn vị nội bộ). Ngoài khoảng → lỗi đỏ. */
  range?: Bounds;
  /** Khoảng khuyến nghị (đơn vị nội bộ). Ngoài khoảng → cảnh báo vàng. */
  advisory?: Bounds;
  /** Giá trị hiển thị = giá trị nội bộ × factor (quy đổi đơn vị chỉ ở UI). Mặc định 1. */
  factor?: number;
}

export interface FieldState {
  /** Giá trị nội bộ (đơn vị của lõi), null khi chưa nhập hoặc gõ sai. */
  value: number | null;
  level: "ok" | "warn" | "error";
  message?: string;
  /** Ghi chú cách hiểu số đã gõ. */
  note?: string;
}

function outside(x: number, b: Bounds | undefined): boolean {
  return b !== undefined && ((b.min !== undefined && x < b.min) || (b.max !== undefined && x > b.max));
}

function describe(b: Bounds, factor: number): string {
  const f = (x: number) => formatNumber(scaleBy(x, factor), { maximumFractionDigits: 6 });
  if (b.min !== undefined && b.max !== undefined) return `${f(b.min)} – ${f(b.max)}`;
  if (b.min !== undefined) return `≥ ${f(b.min)}`;
  return b.max !== undefined ? `≤ ${f(b.max)}` : "";
}

/** Trạng thái một ô nhập số từ chuỗi người dùng gõ. Hàm thuần để test, component chỉ hiển thị. */
export function evaluateField(text: string, rules: FieldRules): FieldState {
  const factor = rules.factor ?? 1;
  const parsed = parseNumber(text);
  if (!parsed.ok) {
    if (parsed.reason === "empty") {
      return rules.required ? { value: null, level: "error", message: "Chưa nhập giá trị" } : { value: null, level: "ok" };
    }
    return { value: null, level: "error", message: "Không đọc được số" };
  }
  const value = scaleBy(parsed.value, 1 / factor);
  const note = /^[+\-\u2212]?\d{1,3}\.\d{3}$/.test(text.trim())
    ? `Hiểu là ${formatNumber(parsed.value, { maximumFractionDigits: 6 })} (dấu chấm là dấu thập phân)`
    : undefined;
  const base = note === undefined ? {} : { note };
  if (rules.range && outside(value, rules.range)) {
    return { value, level: "error", message: `Ngoài khoảng cho phép ${describe(rules.range, factor)}`, ...base };
  }
  if (rules.advisory && outside(value, rules.advisory)) {
    return { value, level: "warn", message: `Ngoài khoảng khuyến nghị ${describe(rules.advisory, factor)}`, ...base };
  }
  return { value, level: "ok", ...base };
}
