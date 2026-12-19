import { CircleCheck, CircleMinus, CircleX, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "../cn.js";
import { STATUS_LABEL, type DisplayStatus } from "../status.js";

const STYLE: Record<DisplayStatus, { icon: LucideIcon; className: string }> = {
  pass: { icon: CircleCheck, className: "bg-pass-bg text-pass" },
  near: { icon: TriangleAlert, className: "bg-near-bg text-near" },
  fail: { icon: CircleX, className: "bg-fail-bg text-fail" },
  na: { icon: CircleMinus, className: "bg-line text-na" }
};

export interface StatusBadgeProps {
  status: DisplayStatus;
  /** Ghi đè chữ mặc định (ĐẠT / ĐẠT · sát ngưỡng / KHÔNG ĐẠT / Không xét). */
  label?: string;
  className?: string;
}

/** Trạng thái luôn có cả màu, chữ và biểu tượng (không dựa riêng vào màu). */
export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  const { icon: Icon, className: tone } = STYLE[status];
  return (
    <span
      data-status={status}
      className={cn("inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill px-2.5 py-0.5 text-dense font-semibold", tone, className)}
    >
      <Icon aria-hidden size={14} strokeWidth={2.25} />
      {label ?? STATUS_LABEL[status]}
    </span>
  );
}
