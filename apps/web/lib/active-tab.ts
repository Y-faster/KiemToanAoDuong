"use client";

import { useSyncExternalStore } from "react";
import { newId } from "./model";

/*
 * Cả danh sách dự án nằm trong một khóa localStorage nên hai thẻ cùng ghi sẽ đè dữ liệu của nhau.
 * Chỉ thẻ mở sau cùng được ghi; thẻ cũ khóa lại, muốn dùng tiếp thì tải lại để nhận dữ liệu mới nhất.
 */

export const ACTIVE_TAB_KEY = "kiemtoan.active-tab.v1";

const tabId = newId();

/** Nhận quyền ghi cho thẻ này; gọi một lần khi mở app, trước khi đọc dữ liệu đã lưu. */
export function claimTab(): void {
  try {
    window.localStorage.setItem(ACTIVE_TAB_KEY, tabId);
  } catch {
    // Trình duyệt chặn lưu: không thẻ nào ghi được nên không có gì để tranh nhau.
  }
}

/** Thẻ này còn quyền ghi (không thẻ nào khác mở app sau nó). */
export function isActiveTab(): boolean {
  try {
    const owner = window.localStorage.getItem(ACTIVE_TAB_KEY);
    return owner === null || owner === tabId;
  } catch {
    return true;
  }
}

// `storage` báo thẻ khác vừa mở; focus, pageshow phòng khi trình duyệt treo thẻ nền hoặc khôi phục trang từ bộ nhớ đệm.
const EVENTS = ["storage", "focus", "pageshow"] as const;

function subscribe(onChange: () => void): () => void {
  EVENTS.forEach((e) => window.addEventListener(e, onChange));
  return () => EVENTS.forEach((e) => window.removeEventListener(e, onChange));
}

export function useIsActiveTab(): boolean {
  return useSyncExternalStore(subscribe, isActiveTab, () => true);
}
