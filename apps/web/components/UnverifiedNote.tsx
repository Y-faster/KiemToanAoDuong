import { StatusBadge } from "@kiemtoan/ui";
import { UNVERIFIED_LABEL, UNVERIFIED_NOTE } from "../lib/deflection";

/** Nhãn bắt buộc cạnh mọi kết quả cải tạo mặt đường nhựa cũ (xem UNVERIFIED_LABEL). */
export function UnverifiedNote() {
  return (
    <div role="note" className="mb-3 grid gap-2 text-dense text-ink" data-testid="unverified">
      <p className="flex flex-wrap items-center gap-2">
        <StatusBadge status="near" label={UNVERIFIED_LABEL.toUpperCase()} /> {UNVERIFIED_NOTE}
      </p>
    </div>
  );
}
