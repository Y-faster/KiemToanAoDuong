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
  className?: string;
}

export function SelectField<T extends string>({ label, value, options, onChange, placeholder = "— Chọn —", required, hint, className }: SelectFieldProps<T>) {
  const id = useId();
  const empty = value === null;
  return (
    <div className={cn("grid gap-1", className)} data-level={required && empty ? "error" : "ok"}>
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
    </div>
  );
}

export interface TextFieldProps {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export function TextField({ label, value, onChange, placeholder, className }: TextFieldProps) {
  const id = useId();
  return (
    <div className={cn("grid gap-1", className)}>
      <label htmlFor={id} className="text-dense text-ink-2">
        {label}
      </label>
      <div className={FRAME}>
        <input
          id={id}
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
