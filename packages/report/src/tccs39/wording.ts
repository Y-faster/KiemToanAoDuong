import { AGGREGATE_LABEL, BASE_TYPE_LABEL, ROAD_CLASS_LABEL, SHOULDER_LABEL, TRAFFIC_CLASS_LABEL } from "./labels.js";

/*
 * Lời văn của lõi viết cho kỹ sư dùng app: có mã việc nội bộ (U-04…), ô bảng tính (D112), ngày chốt và khóa tiếng Anh.
 * Hồ sơ gửi thẩm tra không mang các dấu vết đó; bản chất "nhận định kỹ thuật, ngoài quy định của tiêu chuẩn" thì giữ nguyên.
 */

const JUDGMENT = "nhận định kỹ thuật";
const RULES: ReadonlyArray<readonly [RegExp, string]> = [
  [/ là phương pháp của bảng tính;/g, ` là ${JUDGMENT};`],
  [/theo quy ước của bảng tính/g, "theo quy ước tính toán"],
  [/\(quy tắc của bảng tính, /g, `(${JUDGMENT}, `],
  [/ \(bảng tính cũng chưa kiểm tra\)/g, ""],
  [/; bảng tính D\d+ chỉ xét P_m nên cho [\d.,]+ MPa/g, ""],
  [/, kỹ sư chốt \d+\/\d+\/\d+\); bảng tính/g, "); bảng tính"],
  [/\(nhận định của bảng tính D\d+, kỹ sư chốt \d+\/\d+\/\d+\)/g, `(${JUDGMENT})`],
  [/\(kỹ sư chốt, khác bảng tính\)/g, `(${JUDGMENT})`],
  [/ \(U-\d+, kỹ sư chốt \d+\/\d+\/\d+\)/g, ""],
  [/; U-\d+, kỹ sư chốt \d+\/\d+\/\d+\)/g, ")"],
  [/quy tắc do kỹ sư chốt \d+\/\d+\/\d+/g, JUDGMENT],
  [/cách hiểu do kỹ sư chốt \d+\/\d+\/\d+/g, `cách hiểu này là ${JUDGMENT}`],
  [/, kỹ sư chốt \d+\/\d+\/\d+/g, ""],
  [/, kỹ sư chấp nhận \d+\/\d+\/\d+/g, ""],
  [/giả định U-\d+/g, "giả định"],
  [/ \(U-\d+\)/g, ""],
  [/bảng tính D\d+/g, "làm tròn để tra bảng"],
  [/Mục VII bảng tính/g, "Tổng hợp các kiểm tra cấu tạo"]
];

const lower = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
const KEYS: ReadonlyArray<readonly [string, string]> = [
  ...Object.entries(BASE_TYPE_LABEL).map(([k, v]) => [k, v] as const),
  ...Object.entries(TRAFFIC_CLASS_LABEL).map(([k, v]) => [k, lower(v)] as const),
  ...Object.entries(AGGREGATE_LABEL).map(([k, v]) => [k, lower(v)] as const),
  ...Object.entries(SHOULDER_LABEL).map(([k, v]) => [k, lower(v)] as const),
  ["expressway", lower(ROAD_CLASS_LABEL.expressway)],
  ["not-required", "không bắt buộc"],
  ["not-evaluated", "chưa đánh giá"],
  ["required", "bắt buộc"],
  ["dowel", "thanh truyền lực"]
];
// Khóa dài xét trước (very-heavy trước heavy, not-required trước required).
const KEY_LABEL = new Map(KEYS);
const KEY_PATTERN = new RegExp(`(?<![\\w-])(${[...KEY_LABEL.keys()].sort((a, b) => b.length - a.length).join("|")})(?![\\w-])`, "g");

/** Dấu chấm thập phân của JS → dấu phẩy, chừa số điều khoản (Điều 9.2; Điều 8.4.5, 9.2; mô hình 8.3). */
function decimalComma(text: string): string {
  return text.replace(/\d+(?:\.\d+)+/g, (token: string, offset: number) => {
    const isClause = token.split(".").length > 2 || /(?:Điều|Bảng|mô hình|mục)\s+[\dA-Z., ]*$/i.test(text.slice(0, offset));
    return isClause ? token : token.replace(".", ",");
  });
}

export function publicWording(text: string): string {
  let out = text;
  for (const [re, to] of RULES) out = out.replace(re, to);
  // Số thô 64 bit lõi ghép vào chuỗi (L/B = 1.2857142857142858): in 6 chữ số có nghĩa.
  out = out.replace(/\d+\.\d{7,}/g, (x) => String(Number(Number(x).toPrecision(6))));
  out = out.replace(KEY_PATTERN, (k) => KEY_LABEL.get(k) ?? k);
  // Nhãn lề đã bắt đầu bằng "lề".
  out = out.replace(/(?<!\p{L})lề lề(?!\p{L})/gu, "lề");
  // Nhãn đã có chữ "đường"; khoảng Ø suy biến ghi một số.
  out = out.replace(/cấp đường đường cao tốc/g, "đường cao tốc").replace(/Ø(\d+)–\1(?!\d)/g, "Ø$1");
  return decimalComma(out);
}
