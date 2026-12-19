/*
 * Nhập và hiển thị số kiểu Việt Nam (docs/plan.md, "Chi tiết trải nghiệm đáng làm từ đầu"):
 * nhận cả dấu phẩy thập phân (0,25) và dấu chấm quốc tế (0.25); hiển thị thống nhất vi-VN.
 * Chỉ dùng ở biên giao diện. Không làm tròn giá trị đưa vào lõi: formatNumber chỉ tạo chuỗi hiển thị.
 */

export type ParseResult = { ok: true; value: number } | { ok: false; reason: "empty" | "invalid" };

const WHITESPACE = /[\s\u00a0\u202f]/g;
const SPACE_GROUPED = /^[+\-\u2212]?\d{1,3}(?:[\s\u00a0\u202f]\d{3})+(?:[.,]\d*)?(?:[eE][+-]?\d+)?$/;
const SHAPE = /^([+-]?)([0-9.,]*)(?:[eE]([+-]?\d+))?$/;

/** Chuẩn hóa phần định trị về dạng có dấu chấm thập phân, hoặc null nếu không hợp lệ. */
function normalizeMantissa(m: string): string | null {
  if (!/\d/.test(m)) return null;
  const commas = (m.match(/,/g) ?? []).length;
  const dots = (m.match(/\./g) ?? []).length;
  if (commas > 0 && dots > 0) {
    // Có cả hai: dấu xuất hiện sau cùng là dấu thập phân, dấu còn lại là phân nhóm hàng nghìn.
    const decimal = m.lastIndexOf(",") > m.lastIndexOf(".") ? "," : ".";
    const group = decimal === "," ? "\\." : ",";
    const dec = decimal === "," ? "," : "\\.";
    const re = new RegExp(`^\\d{1,3}(?:${group}\\d{3})+${dec}\\d*$`);
    if (!re.test(m)) return null;
    return m.replace(new RegExp(group, "g"), "").replace(decimal, ".");
  }
  if (commas === 1) return m.replace(",", ".");
  if (commas > 1) return null;
  if (dots <= 1) return m;
  // Nhiều dấu chấm, không có dấu phẩy: phân nhóm hàng nghìn kiểu Việt Nam (30.000.000).
  return /^\d{1,3}(?:\.\d{3})+$/.test(m) ? m.replace(/\./g, "") : null;
}

/**
 * Đọc số người dùng gõ. Một dấu chấm hoặc một dấu phẩy duy nhất luôn là dấu thập phân
 * (30.000 → 30, không đoán là ba mươi nghìn); ô nhập hiển thị lại giá trị đã hiểu để người dùng thấy.
 */
export function parseNumber(text: string): ParseResult {
  const trimmed = text.trim();
  // Khoảng trắng bên trong chỉ được là dấu phân nhóm hàng nghìn (30 000), không gộp "1 5" thành 15.
  if (/[\s\u00a0\u202f]/.test(trimmed) && !SPACE_GROUPED.test(trimmed)) return { ok: false, reason: "invalid" };
  const compact = trimmed.replace(/\u2212/g, "-").replace(WHITESPACE, "");
  if (compact === "") return { ok: false, reason: "empty" };
  const shape = SHAPE.exec(compact);
  if (!shape) return { ok: false, reason: "invalid" };
  const [, sign = "", mantissa = "", exponent] = shape;
  const normalized = normalizeMantissa(mantissa);
  if (normalized === null) return { ok: false, reason: "invalid" };
  const value = Number(`${sign}${normalized}${exponent === undefined ? "" : `e${exponent}`}`);
  return Number.isFinite(value) ? { ok: true, value } : { ok: false, reason: "invalid" };
}

const formatters = new Map<string, Intl.NumberFormat>();

/** Định dạng hiển thị vi-VN (1.234,5; 97,9%); dấu trừ U+2212; NaN/∞ → "—". */
export function formatNumber(value: number, options: Intl.NumberFormatOptions = {}): string {
  if (!Number.isFinite(value)) return "—";
  const key = JSON.stringify(options);
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat("vi-VN", options);
    formatters.set(key, f);
  }
  return f.format(value).replace(/-/g, "\u2212");
}

/**
 * Chuỗi đặt vào ô nhập: không phân nhóm hàng nghìn (tránh 30.000 bị đọc lại thành 30), đủ chữ số
 * để parseNumber(formatInput(x)) === x.
 */
export function formatInput(value: number): string {
  if (!Number.isFinite(value)) return "";
  for (let digits = 0; digits <= 20; digits++) {
    const text = formatNumber(value, { useGrouping: false, maximumFractionDigits: digits });
    const back = parseNumber(text);
    if (back.ok && back.value === value) return text;
  }
  return String(value).replace(".", ",").replace(/-/g, "\u2212");
}

/**
 * x × 10^k tính trên biểu diễn thập phân ngắn nhất của x, để quy đổi đơn vị lũy thừa 10
 * không sinh sai số dấu phẩy động (0,29 °C/cm → 29 °C/m, không phải 28,999999999999996).
 */
export function shiftDecimal(x: number, k: number): number {
  if (!Number.isFinite(x) || x === 0 || k === 0) return x;
  const [mantissa = "0", exponent = "0"] = x.toExponential().split("e");
  return Number(`${mantissa}e${Number(exponent) + k}`);
}

function powerOfTen(factor: number): number | null {
  const k = Math.round(Math.log10(factor));
  return 10 ** k === factor || 10 ** -k === 1 / factor ? k : null;
}

/** x × factor: dịch dấu thập phân khi hệ số là lũy thừa của 10, ngược lại nhân thường. */
export function scaleBy(x: number, factor: number): number {
  const k = powerOfTen(factor);
  return k === null ? x * factor : shiftDecimal(x, k);
}

/** x ÷ factor (phép ngược của scaleBy), chia trực tiếp thay vì nhân với nghịch đảo đã làm tròn. */
export function unscaleBy(x: number, factor: number): number {
  const k = powerOfTen(factor);
  return k === null ? x / factor : shiftDecimal(x, -k);
}
