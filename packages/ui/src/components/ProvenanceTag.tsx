import { cn } from "../cn.js";

/**
 * Nguồn gốc số liệu. Bốn nhãn của design system (Theo TCCS, Nhận định kỹ thuật, Giả định, Khác ví dụ)
 * cộng "Kỹ sư chọn" (anh Yan đồng ý 19/12/2026) cho giá trị kỹ sư chọn trong khoảng tiêu chuẩn cho phép (ValueBasis
 * "engineer-choice" của lõi, CLAUDE.md phân biệt ba loại theo TCCS / kỹ sư chọn / ngoài TCCS).
 */
export type Provenance = "standard" | "engineer-choice" | "engineering-judgment" | "assumption" | "errata";

const TAG: Record<Provenance, { label: string; className: string; title: string }> = {
  standard: { label: "Theo TCCS", className: "border-line-2 text-ink", title: "Lấy theo điều khoản, bảng tra của tiêu chuẩn" },
  "engineer-choice": {
    label: "Kỹ sư chọn",
    className: "border-dashed border-line-2 text-ink",
    title: "Kỹ sư chọn trong khoảng tiêu chuẩn cho phép"
  },
  "engineering-judgment": {
    label: "Nhận định kỹ thuật",
    className: "border-near text-near",
    title: "Ngoài TCCS: quy tắc do kỹ sư chốt, có cảnh báo"
  },
  assumption: { label: "Giả định", className: "border-line-2 text-ink-2", title: "Giá trị giả định, cần xác nhận" },
  errata: { label: "Khác ví dụ", className: "border-fail text-fail", title: "Khác số in trong ví dụ của tiêu chuẩn (xem errata)" }
};

export function ProvenanceTag({ kind, className }: { kind: Provenance; className?: string }) {
  const t = TAG[kind];
  return (
    <span
      data-provenance={kind}
      title={t.title}
      className={cn("inline-flex items-center rounded-pill border px-2 py-px text-caption font-medium whitespace-nowrap", t.className, className)}
    >
      {t.label}
    </span>
  );
}
