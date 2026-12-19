"use client";

import { useSyncExternalStore } from "react";
import { formatRoute, parseRoute, type Route } from "./route";

/* Tiện ích chỉ chạy trên trình duyệt: hash, tải file xuống, đọc file. */

function subscribeHash(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash, () => "");
  return parseRoute(hash);
}

export function navigate(route: Route): void {
  window.location.hash = formatRoute(route);
}

const noop = () => () => undefined;

/** true sau khi đã chạy trên trình duyệt (bản xuất tĩnh dựng sẵn HTML rỗng, tránh lệch khi hydrate). */
export function useIsClient(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}

export function downloadText(fileName: string, text: string, mime = "application/json"): void {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
