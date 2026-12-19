import { cn } from "../cn.js";
import { formatNumber } from "../number.js";
import { NEAR_LIMIT_DEFAULT, type DisplayStatus } from "../status.js";

const FILL: Record<DisplayStatus, string> = { pass: "bg-pass", near: "bg-near", fail: "bg-fail", na: "bg-na" };

export interface UtilizationBarProps {
  /** Tỷ lệ sử dụng = vế trái / vế phải (từ lõi). */
  ratio: number;
  status: DisplayStatus;
  nearLimit?: number;
  /** Tên cho trình đọc màn hình, ví dụ "Tỷ lệ sử dụng ĐK2". */
  label?: string;
  className?: string;
}

/** Thanh tỷ lệ sử dụng, thang 0–120%, vạch ở ngưỡng sát (95%) và 100%. */
export function UtilizationBar({ ratio, status, nearLimit = NEAR_LIMIT_DEFAULT, label = "Tỷ lệ sử dụng", className }: UtilizationBarProps) {
  const scale = 1.2;
  const pct = (x: number) => `${(Math.min(Math.max(x, 0), scale) / scale) * 100}%`;
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={scale * 100}
      aria-valuenow={Math.min(Math.max(ratio, 0), scale) * 100}
      aria-valuetext={formatNumber(ratio, { style: "percent", maximumFractionDigits: 1 })}
      className={cn("relative h-2 overflow-hidden rounded-pill bg-line", className)}
    >
      <div className={cn("h-full rounded-pill", FILL[status])} style={{ width: pct(ratio) }} />
      <div aria-hidden className="absolute inset-y-0 w-px bg-near" style={{ left: pct(nearLimit) }} />
      <div aria-hidden className="absolute inset-y-0 w-px bg-ink" style={{ left: pct(1) }} />
    </div>
  );
}
