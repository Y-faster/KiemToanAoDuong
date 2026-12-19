"use client";

import { useId, useState, type ReactNode } from "react";
import { cn } from "../cn.js";
import { evaluateField, type FieldRules } from "../field-state.js";
import { formatInput, parseNumber, scaleBy } from "../number.js";

export interface NumberFieldProps extends FieldRules {
  label: ReactNode;
  /** Đơn vị hiển thị (sau quy đổi factor). */
  unit?: ReactNode;
  /** Giá trị nội bộ (đơn vị của lõi). */
  value: number | null;
  onValueChange: (value: number | null) => void;
  /** Chú thích điều khoản, thường là <ClauseHint/>. */
  hint?: ReactNode;
  name?: string;
  className?: string;
}

const LEVEL_RING = {
  ok: "border-line-2 focus-within:border-selection-ring",
  warn: "border-near",
  error: "border-fail"
} as const;

function toText(value: number | null, factor: number): string {
  return value === null ? "" : formatInput(scaleBy(value, factor));
}

/**
 * Ô nhập số: nhận 0,25 và 0.25; tô vàng/đỏ ngay khi gõ; khi rời ô thì hiển thị lại theo kiểu Việt Nam.
 * Giá trị đưa ra ngoài là số đơn vị nội bộ, không làm tròn.
 */
export function NumberField({ label, unit, value, onValueChange, hint, name, className, ...rules }: NumberFieldProps) {
  const id = useId();
  const factor = rules.factor ?? 1;
  const [text, setText] = useState(() => toText(value, factor));
  const state = evaluateField(text, rules);

  // Đồng bộ khi giá trị đổi từ bên ngoài (mở file, hoàn tác), không ghi đè lúc người dùng đang gõ cùng giá trị.
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    const current = parseNumber(text);
    const same = value === null ? !current.ok : current.ok && scaleBy(current.value, 1 / factor) === value;
    if (!same) setText(toText(value, factor));
  }

  const messageId = `${id}-msg`;
  const describedBy = state.message !== undefined || state.note !== undefined ? messageId : undefined;

  return (
    <div className={cn("grid gap-1", className)} data-level={state.level}>
      <div className="flex items-center gap-1.5 text-dense text-ink-2">
        <label htmlFor={id}>{label}</label>
        {hint}
      </div>
      <div
        className={cn(
          "flex h-row items-center rounded-control border bg-plate px-2.5 transition-colors",
          LEVEL_RING[state.level]
        )}
      >
        <input
          id={id}
          name={name}
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          className="tabular min-w-0 flex-1 bg-transparent text-body text-ink outline-none"
          value={text}
          aria-invalid={state.level === "error"}
          aria-describedby={describedBy}
          onChange={(e) => {
            const next = e.target.value;
            setText(next);
            const v = evaluateField(next, rules).value;
            setSeen(v);
            onValueChange(v);
          }}
          onBlur={() => {
            if (state.value !== null) setText(toText(state.value, factor));
          }}
        />
        {unit !== undefined && <span className="ml-2 shrink-0 text-dense text-ink-2">{unit}</span>}
      </div>
      {describedBy !== undefined && (
        <p
          id={messageId}
          className={cn("text-caption", state.level === "error" ? "text-fail" : state.level === "warn" ? "text-near" : "text-ink-2")}
        >
          {[state.message, state.note].filter((m) => m !== undefined).join(" · ")}
        </p>
      )}
    </div>
  );
}
