/* Định dạng số vi-VN cho hồ sơ. Chỉ tạo chuỗi hiển thị, không làm tròn giá trị tính. */

const cache = new Map<string, Intl.NumberFormat>();

export function num(value: number, options: Intl.NumberFormatOptions = {}): string {
  if (!Number.isFinite(value)) return "–";
  const key = JSON.stringify(options);
  let f = cache.get(key);
  if (f === undefined) {
    f = new Intl.NumberFormat("vi-VN", options);
    cache.set(key, f);
  }
  return f.format(value).replace(/-/g, "−");
}

/** Số thập phân cố định, ví dụ fixed(4.8969, 3) → "4,897". */
export const fixed = (x: number, digits: number): string => num(x, { minimumFractionDigits: digits, maximumFractionDigits: digits });
/** Số nhập: tối đa `digits` số lẻ, bỏ số 0 cuối. */
export const upTo = (x: number, digits = 3): string => num(x, { maximumFractionDigits: digits });
/** Số do người dùng nhập: in đủ số đã nhập để không che mất giá trị sát ngưỡng (4,96 không in thành 5,0). */
export const entered = (x: number, minDigits = 0): string => num(x, { minimumFractionDigits: minDigits, maximumFractionDigits: 10 });
/** Đại lượng nhỏ hoặc rất lớn: a·10^n (dấu ^ được trình bày thành số mũ). */
export function scientific(x: number, digits = 2): string {
  if (x === 0) return "0";
  const [mantissa = "0", exponent = "0"] = x.toExponential(digits).split("e");
  return `${fixed(Number(mantissa), digits)}·10^${exponent.replace("+", "").replace("-", "−")}`;
}

/** Như scientific nhưng in đủ chữ số của số nhập: 1.15e-5 → 1,15·10^−5. */
export function scientificEntered(x: number): string {
  const digits = (x.toExponential().split("e")[0] ?? "").replace("-", "").replace(".", "").length - 1;
  return scientific(x, Math.min(10, Math.max(1, digits)));
}

/** Tỷ lệ sử dụng, 1 số lẻ; sát 100 % mà làm tròn che mất kết luận thì thêm số lẻ (100,04 % không in thành 100,0 %). */
export function ratioText(ratio: number): string {
  for (let digits = 1; digits <= 6; digits++) {
    const rounded = Number((ratio * 100).toFixed(digits));
    if (rounded !== 100 || Math.abs(ratio - 1) <= 1e-9) return `${fixed(ratio * 100, digits)}%`;
  }
  return `${fixed(ratio * 100, 6)}%`;
}

/** yyyy-mm-dd → dd/mm/yyyy; chuỗi khác giữ nguyên. */
export function dateText(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m === null ? iso : `${m[3]}/${m[2]}/${m[1]}`;
}
