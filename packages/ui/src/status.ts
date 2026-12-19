/*
 * Trạng thái hiển thị của một điều kiện kiểm toán (design system, duyệt 10/12/2026):
 * xanh = đạt, vàng = đạt nhưng tỷ lệ sử dụng ≥ ngưỡng sát (mặc định 95%), đỏ = không đạt.
 * Kết luận đạt/không đạt luôn lấy từ lõi (verdict), UI không tự so tỷ lệ với 1.
 * Ngưỡng 95% là quy ước hiển thị của design system, không phải hệ số của TCCS 39:2022.
 */

export type DisplayStatus = "pass" | "near" | "fail" | "na";
export type CoreVerdict = "pass" | "fail" | "not-required";

export const NEAR_LIMIT_DEFAULT = 0.95;

export function displayStatus(verdict: CoreVerdict, ratio: number | null, nearLimit = NEAR_LIMIT_DEFAULT): DisplayStatus {
  if (verdict === "not-required") return "na";
  if (verdict === "fail") return "fail";
  return ratio !== null && ratio >= nearLimit ? "near" : "pass";
}

export const STATUS_LABEL: Record<DisplayStatus, string> = {
  pass: "ĐẠT",
  near: "ĐẠT · sát ngưỡng",
  fail: "KHÔNG ĐẠT",
  na: "Không xét"
};
