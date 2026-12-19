import type { ReactNode } from "react";
import { cn } from "../cn.js";
import { formatNumber } from "../number.js";
import { displayStatus, type CoreVerdict } from "../status.js";
import { StatusBadge } from "./StatusBadge.js";
import { UtilizationBar } from "./UtilizationBar.js";

export interface CheckCardProps {
  /** Ví dụ "ĐK1". */
  code: string;
  /** Ví dụ "Mỏi do tải trọng và nhiệt". */
  title: ReactNode;
  verdict: CoreVerdict;
  ratio: number | null;
  /** Biểu thức kiểm toán đã thay số, ví dụ γ_r(σ_pr + σ_tr) ≤ f_r. */
  formula?: ReactNode;
  nearLimit?: number;
  className?: string;
}

/** Thẻ kết luận một điều kiện ĐK1–3: tỷ lệ sử dụng, trạng thái theo verdict của lõi. */
export function CheckCard({ code, title, verdict, ratio, formula, nearLimit, className }: CheckCardProps) {
  const status = displayStatus(verdict, ratio, nearLimit);
  return (
    <article data-check={code} data-status={status} className={cn("glass rounded-card grid gap-2 p-4", className)}>
      <header className="flex items-start justify-between gap-2">
        <div>
          <div className="text-caption font-semibold tracking-wide text-ink-2">{code}</div>
          <div className="text-body font-medium text-ink">{title}</div>
        </div>
        <StatusBadge status={status} />
      </header>
      <div className="tabular text-display leading-none font-semibold text-ink" data-ratio={ratio ?? undefined}>
        {ratio === null ? "—" : formatNumber(ratio, { style: "percent", maximumFractionDigits: 1 })}
      </div>
      {ratio !== null && <UtilizationBar ratio={ratio} status={status} {...(nearLimit === undefined ? {} : { nearLimit })} />}
      {formula !== undefined && <div className="text-dense text-ink-2">{formula}</div>}
    </article>
  );
}
