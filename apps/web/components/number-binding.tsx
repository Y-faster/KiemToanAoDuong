"use client";

import type { FieldState } from "@kiemtoan/ui";
import { useCallback, useState } from "react";
import type { SuggestionMap } from "../lib/suggestions";
import { Suggest } from "./fields";

export type FieldErrorHandler = (path: string, message: string | null) => void;

/** Danh sách ô đang gõ sai (đường dẫn → thông báo); giá trị lỗi không vào bản nháp (ADR 0004, mục 5). */
export function useFieldErrors() {
  const [invalid, setInvalid] = useState<Record<string, string>>({});
  const onFieldError = useCallback<FieldErrorHandler>((path, message) => {
    setInvalid((cur) => {
      if (message === null) {
        if (!(path in cur)) return cur;
        return Object.fromEntries(Object.entries(cur).filter(([k]) => k !== path));
      }
      return cur[path] === message ? cur : { ...cur, [path]: message };
    });
  }, []);
  /** Đổi đường dẫn các ô lỗi (null = bỏ lỗi) khi cấu trúc form đổi: xóa dòng, đổi loại. */
  const onRemapErrors = useCallback((map: (path: string) => string | null) => {
    setInvalid((cur) => {
      const next: Record<string, string> = {};
      for (const [k, msg] of Object.entries(cur)) {
        const to = map(k);
        if (to !== null) next[to] = msg;
      }
      return next;
    });
  }, []);
  return { invalid, onFieldError, onRemapErrors };
}

/** Bỏ lỗi của dòng `index` trong mảng `prefix` và dời số thứ tự lỗi của các dòng phía sau. */
export function withoutRow(prefix: string, index: number): (path: string) => string | null {
  return (path) => {
    const [head, k, ...rest] = path.split(".");
    if (head !== prefix || k === undefined || rest.length === 0) return path;
    const row = Number(k);
    return row === index ? null : row > index ? [prefix, row - 1, ...rest].join(".") : path;
  };
}

/**
 * Nối ô số với bản nháp kiểu T: giá trị lỗi chỉ báo qua onFieldError, ô xóa trắng ghi null.
 * `field` kèm dòng gợi ý và nút điền nhanh; `bind` chỉ nối giá trị.
 */
export function useNumberBinding<T>(suggestions: SuggestionMap, onChange: (next: T) => void, onFieldError: FieldErrorHandler) {
  /** Số lần bấm điền nhanh theo ô: buộc ô hiển thị lại giá trị kể cả khi giá trị không đổi mà ô đang có chữ gõ sai. */
  const [fillRevision, setFillRevision] = useState<Partial<Record<string, number>>>({});

  /** Dòng gợi ý dưới ô; có `set` thì kèm nút điền nhanh (đi qua cùng đường với gõ tay, bỏ lỗi đang hiện). */
  const suggest = (path: string, set?: (v: number) => T) => (
    <Suggest
      suggestion={suggestions[path]}
      testId={`suggest-${path}`}
      {...(set === undefined
        ? {}
        : {
            onFill: (v: number) => {
              onFieldError(path, null);
              setFillRevision((r) => ({ ...r, [path]: (r[path] ?? 0) + 1 }));
              onChange(set(v));
            }
          })}
    />
  );

  const bind = (path: string, value: number | null, set: (v: number | null) => T) => ({
    value,
    name: path,
    onValueChange: (v: number | null, state: FieldState) => {
      if (state.empty === true) {
        // Ô trống: ghi null để bản nháp, file JSON và panel kết luận đều thấy "còn thiếu", không giữ số cũ.
        onFieldError(path, null);
        onChange(set(null));
        return;
      }
      if (state.level === "error") {
        onFieldError(path, state.message ?? "Giá trị không hợp lệ");
        return;
      }
      onFieldError(path, null);
      onChange(set(v));
    }
  });

  const field = (path: string, value: number | null, set: (v: number | null) => T) => ({
    ...bind(path, value, set),
    revision: fillRevision[path] ?? 0,
    below: suggest(path, (v) => set(v))
  });

  return { bind, field, suggest };
}
