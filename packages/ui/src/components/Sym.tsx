import type { ReactNode } from "react";
import { cn } from "../cn.js";

export interface SymProps {
  /** Ký hiệu chính, giữ đúng như tiêu chuẩn: σ, k, E, h… */
  children: ReactNode;
  sub?: ReactNode;
  sup?: ReactNode;
  className?: string;
}

/**
 * Ký hiệu kỹ thuật. Plus Jakarta Sans không có chữ Hy Lạp nên ký hiệu dùng phông serif
 * (--font-symbol), nghiêng như cách viết trong tiêu chuẩn; chỉ số dưới/trên viết thẳng.
 */
export function Sym({ children, sub, sup, className }: SymProps) {
  return (
    <span className={cn("font-symbol whitespace-nowrap", className)}>
      <i>{children}</i>
      {sub !== undefined && <sub className="font-sans text-[0.72em] not-italic">{sub}</sub>}
      {sup !== undefined && <sup className="font-sans text-[0.72em] not-italic">{sup}</sup>}
    </span>
  );
}
