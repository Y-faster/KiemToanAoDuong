"use client";

import { useSyncExternalStore } from "react";
import { newId } from "./model";
import { WORKSPACE_STORAGE_KEY, type Workspace } from "./workspace";

/*
 * Cả danh sách dự án nằm trong một khóa localStorage nên hai thẻ cùng ghi sẽ đè dữ liệu của nhau.
 * Chỉ thẻ mở sau cùng được ghi; thẻ cũ khóa lại, muốn dùng tiếp thì tải lại để nhận dữ liệu mới nhất.
 */

export const ACTIVE_TAB_KEY = "kiemtoan.active-tab.v1";

const tabId = newId();
/** Đã mất quyền thì khóa đến khi tải lại, kể cả khi dữ liệu trình duyệt bị xóa: bản trong bộ nhớ của thẻ này đã cũ. */
let lost = false;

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
  if (lost) return false;
  try {
    const owner = window.localStorage.getItem(ACTIVE_TAB_KEY);
    lost = owner !== null && owner !== tabId;
    return !lost;
  } catch {
    return true;
  }
}

// `storage` báo thẻ khác vừa mở; focus, pageshow phòng khi trình duyệt treo thẻ nền hoặc khôi phục trang từ bộ nhớ đệm.
const EVENTS = ["storage", "focus", "pageshow"] as const;

function subscribe(onChange: () => void): () => void {
  EVENTS.forEach((e) => window.addEventListener(e, onChange));
  listeners.add(onChange);
  return () => {
    EVENTS.forEach((e) => window.removeEventListener(e, onChange));
    listeners.delete(onChange);
  };
}

export function useIsActiveTab(): boolean {
  return useSyncExternalStore(subscribe, isActiveTab, () => true);
}

export interface SaveState {
  /** Bản đã ghi xuống trình duyệt gần nhất; khác bản trong bộ nhớ nghĩa là còn phần chưa lưu. */
  saved: Workspace | null;
  /** Lần ghi gần nhất thất bại (hết dung lượng, trình duyệt chặn lưu). */
  failed: boolean;
}

let saveState: SaveState = { saved: null, failed: false };
const listeners = new Set<() => void>();

function setSaveState(next: SaveState): void {
  saveState = next;
  listeners.forEach((f) => f());
}

/** Ghi danh sách dự án nếu thẻ này còn quyền; mất quyền thì không ghi và phần thay đổi được tính là chưa lưu. */
export function saveWorkspace(workspace: Workspace): void {
  if (!isActiveTab()) {
    // Mất quyền mà chưa nhận sự kiện nào: báo để giao diện khóa ngay.
    listeners.forEach((f) => f());
    return;
  }
  try {
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspace));
    setSaveState({ saved: workspace, failed: false });
  } catch {
    setSaveState({ ...saveState, failed: true });
  }
}

export function useSaveState(): SaveState {
  return useSyncExternalStore(subscribeSave, () => saveState, () => saveState);
}

function subscribeSave(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}
