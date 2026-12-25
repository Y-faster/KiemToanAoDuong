import { formatInput, formatNumber, parseNumber, scaleBy, unscaleBy } from "./number.js";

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
  /** Giá trị hiển thị = giá trị nội bộ × factor (quy đổi đơn vị chỉ ở UI), factor > 0. Mặc định 1. */
  factor?: number;
  /** Đọc "170.000" là 170000 (ô tiền, lưu lượng xe), xem ParseOptions.thousands. */
  thousands?: boolean;
}

export interface FieldState {
  /** Giá trị nội bộ (đơn vị của lõi), null khi chưa nhập hoặc gõ sai. */
  value: number | null;
  level: "ok" | "warn" | "error";
  message?: string;
  /** Ghi chú cách hiểu số đã gõ. */
  note?: string;
  /** Ô đang trống (bắt buộc thì level = "error"): nơi gọi có thể ghi null vào dữ liệu để báo "còn thiếu". */
  empty?: true;
}

function outside(x: number, b: Bounds | undefined): boolean {
  return b !== undefined && ((b.min !== undefined && x < b.min) || (b.max !== undefined && x > b.max));
}

function describe(b: Bounds, factor: number): string {
  // Không phân nhóm hàng nghìn: người dùng gõ lại đúng số trong thông báo thì đọc ra đúng giá trị.
  const f = (x: number) => formatInput(scaleBy(x, factor));
  if (b.min !== undefined && b.max !== undefined) return `${f(b.min)} – ${f(b.max)}`;
  if (b.min !== undefined) return `≥ ${f(b.min)}`;
  return b.max !== undefined ? `≤ ${f(b.max)}` : "";
}

/** Trạng thái một ô nhập số từ chuỗi người dùng gõ. Hàm thuần để test, component chỉ hiển thị. */
export function evaluateField(text: string, rules: FieldRules): FieldState {
  const factor = rules.factor ?? 1;
  if (!(factor > 0) || !Number.isFinite(factor)) throw new RangeError(`factor phải là số dương hữu hạn, nhận ${factor}`);
  const parsed = parseNumber(text, { thousands: rules.thousands === true });
  if (!parsed.ok) {
    if (parsed.reason === "empty") {
      return rules.required ? { value: null, level: "error", message: "Chưa nhập giá trị", empty: true } : { value: null, level: "ok", empty: true };
    }
    return { value: null, level: "error", message: "Không đọc được số" };
  }
  const value = unscaleBy(parsed.value, factor);
  // Một dấu chấm/phẩy và đúng 3 chữ số sau (30.000, 30,000 dán từ Excel): nhắc cách hiểu.
  const sep = /^[+\-\u2212]?\d{1,3}([.,])\d{3}$/.exec(text.trim())?.[1];
  // Ô đọc nhóm hàng nghìn không cần nhắc: rời ô thì số hiện lại có nhóm (170.000).
  const note =
    sep === undefined || rules.thousands === true
      ? undefined
      : `Hiểu là ${formatNumber(parsed.value, { maximumFractionDigits: 6 })} (dấu ${sep === "." ? "chấm" : "phẩy"} là dấu thập phân)`;
  const base = note === undefined ? {} : { note };
  if (rules.range && outside(value, rules.range)) {
    return { value, level: "error", message: `Ngoài khoảng cho phép ${describe(rules.range, factor)}`, ...base };
  }
  if (rules.advisory && outside(value, rules.advisory)) {
    return { value, level: "warn", message: `Ngoài khoảng khuyến nghị ${describe(rules.advisory, factor)}`, ...base };
  }
  return { value, level: "ok", ...base };
}
