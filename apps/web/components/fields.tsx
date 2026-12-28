"use client";

import { cn } from "@kiemtoan/ui";
import { useId, type ReactNode } from "react";

/* Ô chọn, ô chữ, ô đánh dấu cùng kiểu với NumberField của @kiemtoan/ui (màu chỉ từ token). */

const FRAME = "flex h-row items-center rounded-control border border-line-2 bg-plate px-2.5 focus-within:border-selection-ring";

export interface SelectFieldProps<T extends string> {
  label: ReactNode;
  value: T | null;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T | null) => void;
  /** Chữ khi chưa chọn; bắt buộc chọn thì ô viền đỏ khi trống. */
  placeholder?: string;
  required?: boolean;
  hint?: ReactNode;
  /** Nội dung dưới ô (gợi ý nhập). */
  below?: ReactNode;
  className?: string;
}

export function SelectField<T extends string>({ label, value, options, onChange, placeholder = "— Chọn —", required, hint, below, className }: SelectFieldProps<T>) {
  const id = useId();
  const empty = value === null;
  return (
    <div className={cn("grid min-w-0 grid-cols-1 content-start gap-1", className)} data-level={required && empty ? "error" : "ok"}>
      <div className="flex items-center gap-1.5 text-dense text-ink-2">
        <label htmlFor={id}>{label}</label>
        {hint}
      </div>
      <div className={cn(FRAME, required && empty && "border-fail")}>
        <select
          id={id}
          className="min-w-0 flex-1 bg-transparent text-body text-ink outline-none"
          value={value ?? ""}
          aria-invalid={required && empty ? true : undefined}
          onChange={(e) => {
            const v = options.find((o) => o.value === e.target.value);
            onChange(v === undefined ? null : v.value);
          }}
        >
          <option value="" className="bg-plate">
            {placeholder}
          </option>
          {options.map((o) => (
            <option key={o.value} value={o.value} className="bg-plate">
              {o.label}
            </option>
          ))}
        </select>
      </div>
      {below}
    </div>
  );
}

export interface TextFieldProps {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  /** "date": giá trị dạng yyyy-mm-dd, trống là "". */
  type?: "text" | "date";
  placeholder?: string;
  className?: string;
}

export function TextField({ label, value, onChange, type = "text", placeholder, className }: TextFieldProps) {
  const id = useId();
  return (
    <div className={cn("grid min-w-0 content-start gap-1", className)}>
      <label htmlFor={id} className="text-dense text-ink-2">
        {label}
      </label>
      <div className={FRAME}>
        <input
          id={id}
          type={type}
          className="min-w-0 flex-1 bg-transparent text-body text-ink outline-none"
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  );
}

export interface CheckboxFieldProps {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: ReactNode;
  description?: ReactNode;
}

export function CheckboxField({ label, checked, onChange, hint, description }: CheckboxFieldProps) {
  const id = useId();
  return (
    <div className="grid gap-0.5">
      <div className="flex items-center gap-2">
        <input id={id} type="checkbox" className="size-4 accent-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <label htmlFor={id} className="text-body text-ink">
          {label}
        </label>
        {hint}
      </div>
      {description !== undefined && <p className="pl-6 text-caption text-ink-2">{description}</p>}
    </div>
  );
}

export interface SuggestProps {
  /** Gợi ý từ lib/suggestions (số liệu đã tra theo cấp đường, quy mô). */
  suggestion: { text: string; source: string; fills: ReadonlyArray<{ label: string; value: number }> } | undefined;
  /** Bấm nút điền nhanh: giá trị đơn vị nội bộ. */
  onFill?: (value: number) => void;
  testId?: string;
}

/** Dòng gợi ý nhập luôn hiện dưới ô: số liệu tra bảng kèm căn cứ, nút điền nhanh (không phải giá trị mặc định). */
export function Suggest({ suggestion, onFill, testId }: SuggestProps) {
  if (suggestion === undefined) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-dense text-ink-2" data-testid={testId}>
      <span>
        <span className="text-info">Gợi ý ({suggestion.source}):</span> {suggestion.text}
      </span>
      {onFill !== undefined &&
        suggestion.fills.map((f) => (
          <button
            key={f.value}
            type="button"
            className="rounded-pill border border-line-2 px-2 py-0.5 text-dense text-ink hover:border-selection-ring"
            aria-label={`Điền ${f.label}`}
            onClick={() => onFill(f.value)}
          >
            {f.label}
          </button>
        ))}
    </div>
  );
}
