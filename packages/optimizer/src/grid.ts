import { CalcError } from "@kiemtoan/pave-common";

/** Số giá trị tối đa trên một trục: chặn bước quá nhỏ (gõ nhầm) làm treo trình duyệt. */
const MAX_AXIS_VALUES = 1000;

/**
 * Các giá trị from, from + step, … ≤ to (cận trên thuộc lưới khi khoảng chia hết cho bước).
 * Mỗi giá trị được đưa về số thập phân gần nhất (12 chữ số) để 0,2 + 2·0,01 là 0,22 chứ không phải 0,22000000000000003:
 * đây là giá trị đầu vào của phương án, không phải làm tròn trong chuỗi tính.
 */
export function gridAxis(from: number, to: number, step: number): number[] {
  if (![from, to, step].every(Number.isFinite) || step <= 0 || to < from) {
    throw new CalcError("INVALID_INPUT", "Khoảng duyệt không hợp lệ: cần từ ≤ đến và bước > 0", { from, to, step });
  }
  const count = Math.floor((to - from) / step + 1e-9) + 1;
  if (count > MAX_AXIS_VALUES) throw new CalcError("INVALID_INPUT", `Khoảng duyệt có ${count} giá trị, tối đa ${MAX_AXIS_VALUES}: tăng bước`, { from, to, step });
  return Array.from({ length: count }, (_, i) => Number((from + i * step).toPrecision(12)));
}

/** Tích Descartes của các trục có tên, trục sau chạy nhanh hơn trục trước. */
export function gridProduct<K extends string>(axes: Readonly<Record<K, readonly number[]>>, order: readonly K[]): Array<Map<K, number>> {
  return order.reduce<Array<Map<K, number>>>((acc, key) => acc.flatMap((m) => axes[key].map((v) => new Map(m).set(key, v))), [new Map<K, number>()]);
}
