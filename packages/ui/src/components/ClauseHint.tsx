"use client";

import { Popover } from "@base-ui/react/popover";
import { Info } from "lucide-react";
import type { ReactNode } from "react";

export interface ClauseHintProps {
  /** Điều khoản, ví dụ "Điều 8.2.3, Bảng 7". */
  clause: string;
  children?: ReactNode;
}

/**
 * Chú thích điều khoản khi rê chuột hoặc chạm. Dùng Popover (openOnHover) thay Tooltip để
 * người dùng cảm ứng và trình đọc màn hình vẫn mở được (khuyến nghị của Base UI).
 */
export function ClauseHint({ clause, children }: ClauseHintProps) {
  return (
    <Popover.Root>
      <Popover.Trigger
        openOnHover
        delay={200}
        aria-label={`Căn cứ: ${clause}`}
        className="inline-flex size-4 items-center justify-center rounded-pill text-ink-2 hover:text-ink"
      >
        <Info aria-hidden size={13} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={6}>
          <Popover.Popup className="plate max-w-72 rounded-control px-3 py-2 text-dense text-ink">
            <Popover.Title className="font-semibold text-info">{clause}</Popover.Title>
            {children !== undefined && <Popover.Description className="mt-1 text-ink-2">{children}</Popover.Description>}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
