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
  downloadBlob(fileName, new Blob([text], { type: mime }));
}

export function downloadBlob(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Vẽ SVG tự chứa thành PNG (gấp 3 để in rõ), dùng nhúng hình vào Word. */
export async function rasterizeSvg(svg: string, widthPx: number, heightPx: number): Promise<Uint8Array> {
  const scale = 3;
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = widthPx * scale;
  canvas.height = heightPx * scale;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("Trình duyệt không vẽ được hình (canvas)");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (blob === null) throw new Error("Trình duyệt không xuất được hình PNG");
  return new Uint8Array(await blob.arrayBuffer());
}
