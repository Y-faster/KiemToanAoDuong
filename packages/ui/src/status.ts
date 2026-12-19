/*
 * Trạng thái hiển thị của một điều kiện kiểm toán (design system, duyệt 10/12/2026):
 * xanh = đạt, vàng = đạt nhưng tỷ lệ sử dụng ≥ ngưỡng sát (mặc định 95%), đỏ = không đạt.
 * Kết luận đạt/không đạt luôn lấy từ lõi (verdict), UI không tự so tỷ lệ với 1.
 * Ngưỡng 95% là quy ước hiển thị của design system, không phải hệ số của TCCS 39:2022.
 */
import { formatNumber } from "./number.js";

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

/** Tỷ lệ sử dụng dạng %. Sát 100% thì 2 chữ số thập phân để 99,96% (đạt) và 100,04% (không đạt) không cùng hiện "100%". */
export function formatRatio(ratio: number): string {
  const digits = ratio >= 0.995 && ratio < 1.005 ? 2 : 1;
  return formatNumber(ratio, { style: "percent", maximumFractionDigits: digits });
}

/**
 * Trạng thái một kiểm tra cấu tạo của lõi (`CheckStatus` của tccs39). Không có tỷ lệ sử dụng nên không có mức
 * "sát ngưỡng"; `warning` (ngoài khoảng tham khảo, không chặn kết luận – U-07) dùng màu vàng kèm chữ "CẢNH BÁO",
 * `not-evaluated` (thiếu số liệu để xét) tách khỏi `not-required` (tiêu chuẩn không yêu cầu) bằng chữ.
 */
export type ConstructiveCheckStatus = "pass" | "fail" | "warning" | "not-required" | "not-evaluated";

export const CONSTRUCTIVE_STATUS: Record<ConstructiveCheckStatus, { status: DisplayStatus; label: string }> = {
  pass: { status: "pass", label: "ĐẠT" },
  fail: { status: "fail", label: "KHÔNG ĐẠT" },
  warning: { status: "near", label: "CẢNH BÁO" },
  "not-required": { status: "na", label: "Không xét" },
  "not-evaluated": { status: "na", label: "Chưa đánh giá" }
};
