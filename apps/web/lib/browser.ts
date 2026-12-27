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

/** Phông thương hiệu (TTF) để nhúng vào Word. */
export async function loadBrandFonts(): Promise<{ regular: Uint8Array; bold: Uint8Array }> {
  const load = async (url: URL): Promise<Uint8Array> => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Không tải được phông chữ (${response.status})`);
    return new Uint8Array(await response.arrayBuffer());
  };
  const [regular, bold] = await Promise.all([
    load(new URL("@kiemtoan/ui/fonts/BeVietnamPro-Regular.ttf", import.meta.url)),
    load(new URL("@kiemtoan/ui/fonts/BeVietnamPro-Bold.ttf", import.meta.url))
  ]);
  return { regular, bold };
}

/** Rộng 900 px trên khung 60 mm là khoảng 380 dpi, đủ nét để in. */
const LOGO_MAX_WIDTH = 900;

/** Đọc file logo (PNG, JPG, SVG…), thu nhỏ và đổi thành PNG dạng data URL. */
export async function readLogoFile(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { naturalWidth: w, naturalHeight: h } = image;
    if (w === 0 || h === 0) throw new Error("ảnh không có kích thước");
    // SVG vẽ lại ở cỡ lớn vẫn nét; ảnh điểm thì không phóng to.
    const scale = file.type === "image/svg+xml" ? LOGO_MAX_WIDTH / w : Math.min(1, LOGO_MAX_WIDTH / w);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const context = canvas.getContext("2d");
    if (context === null) throw new Error("trình duyệt không vẽ được hình");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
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
