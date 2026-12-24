"use client";

import { useId, useState, type ReactNode } from "react";
import { cn } from "../cn.js";
import { evaluateField, type FieldRules, type FieldState } from "../field-state.js";
import { formatInput, formatThousandsInput, parseNumber, scaleBy, unscaleBy } from "../number.js";

export interface NumberFieldProps extends FieldRules {
  label: ReactNode;
  /** Đơn vị hiển thị (sau quy đổi factor); được đọc kèm nhãn bởi trình đọc màn hình. */
  unit?: ReactNode;
  /** Giá trị nội bộ (đơn vị của lõi). */
  value: number | null;
  /**
   * Gọi mỗi lần gõ. `state.level === "error"` (gõ sai, thiếu, ngoài khoảng cho phép) thì nơi gọi
   * KHÔNG được đưa giá trị vào lõi để tính. Nơi gọi có thể lưu hoặc bỏ qua giá trị lỗi; ô nhập vẫn giữ
   * nguyên chữ người dùng đang gõ trong cả hai trường hợp.
   */
  onValueChange: (value: number | null, state: FieldState) => void;
  /** Chú thích điều khoản, thường là <ClauseHint/>. */
  hint?: ReactNode;
  /** Nội dung dưới ô, sau dòng thông báo (ví dụ gợi ý nhập kèm nút điền nhanh). */
  below?: ReactNode;
  /** Tăng số này để buộc ô hiển thị lại theo `value` (ví dụ bấm nút điền nhanh khi ô đang có chữ gõ sai). */
  revision?: number;
  name?: string;
  className?: string;
}

const LEVEL_RING = {
  ok: "border-line-2 focus-within:border-selection-ring",
  warn: "border-near",
  error: "border-fail"
} as const;

function toText(value: number | null, factor: number, thousands: boolean): string {
  if (value === null) return "";
  const shown = scaleBy(value, factor);
  return thousands ? formatThousandsInput(shown) : formatInput(shown);
}

/**
 * Ô nhập số: nhận 0,25 và 0.25; tô vàng/đỏ ngay khi gõ; khi rời ô thì hiển thị lại theo kiểu Việt Nam.
 * Giá trị đưa ra ngoài là số đơn vị nội bộ, không làm tròn.
 */
export function NumberField({ label, unit, value, onValueChange, hint, below, revision = 0, name, className, ...rules }: NumberFieldProps) {
  const id = useId();
  const factor = rules.factor ?? 1;
  const thousands = rules.thousands === true;
  const [text, setText] = useState(() => toText(value, factor, thousands));
  const state = evaluateField(text, rules);

  // Đồng bộ khi prop value hoặc hệ số quy đổi đổi (mở file, hoàn tác, đổi đơn vị); `seen` chỉ theo prop,
  // nên nơi gọi bỏ qua giá trị lỗi thì chữ đang gõ không bị ghi đè. Không ghi đè khi chữ đã biểu diễn đúng giá trị.
  const [seen, setSeen] = useState({ value, factor, revision });
  if (!Object.is(value, seen.value) || factor !== seen.factor || revision !== seen.revision) {
    const forced = factor !== seen.factor || revision !== seen.revision;
    setSeen({ value, factor, revision });
    const current = parseNumber(text, { thousands });
    const same = value === null ? !current.ok : current.ok && unscaleBy(current.value, factor) === value;
    if (forced || !same) setText(toText(value, factor, thousands));
  }

  const unitId = `${id}-unit`;
  const messageId = `${id}-msg`;
  const message = [state.message, state.note].filter((m) => m !== undefined).join(" · ");

  return (
    <div className={cn("grid min-w-0 grid-cols-1 content-start gap-1", className)} data-level={state.level}>
      <div className="flex items-center gap-1.5 text-dense text-ink-2">
        <label htmlFor={id}>{label}</label>
        {hint}
      </div>
      <div className={cn("flex h-row items-center rounded-control border bg-plate px-2.5 transition-colors", LEVEL_RING[state.level])}>
        <input
          id={id}
          name={name}
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          className="tabular min-w-0 flex-1 bg-transparent text-body text-ink outline-none"
          value={text}
          aria-invalid={state.level === "error"}
          aria-describedby={[unit === undefined ? undefined : unitId, messageId].filter((x) => x !== undefined).join(" ")}
          onChange={(e) => {
            const next = e.target.value;
            setText(next);
            const nextState = evaluateField(next, rules);
            onValueChange(nextState.value, nextState);
          }}
          onBlur={() => {
            if (state.value !== null) setText(toText(state.value, factor, thousands));
          }}
        />
        {unit !== undefined && (
          <span id={unitId} className="ml-2 shrink-0 text-dense text-ink-2">
            {unit}
          </span>
        )}
      </div>
      {/* Luôn có trong DOM để aria-live đọc được thông báo xuất hiện khi gõ. */}
      <p
        id={messageId}
        aria-live="polite"
        className={cn(
          "text-caption empty:hidden",
          state.level === "error" ? "text-fail" : state.level === "warn" ? "text-near" : "text-ink-2"
        )}
      >
        {message}
      </p>
      {below}
    </div>
  );
}
