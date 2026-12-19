"use client";

import { Collapsible } from "@base-ui/react/collapsible";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../cn.js";

export interface FieldGroupProps {
  title: ReactNode;
  /** Tóm tắt khi thu gọn, ví dụ "h_c = 0,25 m · f_r = 5,0 MPa". */
  summary?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
}

/** Nhóm nhập liệu thu gọn được (Đường & giao thông, Tấm BTXM, Móng trên…). */
export function FieldGroup({ title, summary, defaultOpen = true, children, className }: FieldGroupProps) {
  return (
    <Collapsible.Root defaultOpen={defaultOpen} className={cn("border-b border-line last:border-b-0", className)}>
      <Collapsible.Trigger className="group flex w-full items-center gap-2 py-2.5 text-left">
        <ChevronRight aria-hidden size={16} className="text-ink-2 transition-transform group-data-[panel-open]:rotate-90" />
        <span className="font-semibold text-ink">{title}</span>
        {summary !== undefined && <span className="ml-auto truncate text-dense text-ink-2 group-data-[panel-open]:hidden">{summary}</span>}
      </Collapsible.Trigger>
      <Collapsible.Panel keepMounted className="grid min-w-0 grid-cols-1 gap-3 pb-4 pl-6">{children}</Collapsible.Panel>
    </Collapsible.Root>
  );
}
