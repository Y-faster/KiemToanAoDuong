"use client";

import { Switch } from "@base-ui/react/switch";
import { useEffect, useSyncExternalStore } from "react";
import { cn } from "../cn.js";
import { FX_STORAGE_KEY as STORAGE_KEY } from "../fx.js";

const CHANGE_EVENT = "kiemtoan:fx-change";
type Fx = "reduced" | "full" | "auto";

function readStored(): Fx {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v === "reduced" || v === "full" ? v : "auto";
  } catch {
    return "auto";
  }
}

function systemPrefersReduced(): boolean {
  const blur = CSS.supports("backdrop-filter", "blur(1px)") || CSS.supports("-webkit-backdrop-filter", "blur(1px)");
  return !blur || window.matchMedia("(prefers-reduced-transparency: reduce)").matches;
}

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia("(prefers-reduced-transparency: reduce)");
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  media.addEventListener("change", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
    media.removeEventListener("change", onChange);
  };
}

/** Ảnh chụp trạng thái dạng chuỗi để useSyncExternalStore so sánh được: "<lựa chọn>|<hệ thống giảm>". */
const snapshot = (): string => `${readStored()}|${systemPrefersReduced() ? 1 : 0}`;
const serverSnapshot = (): string => "auto|0";

/**
 * Công tắc "Giảm hiệu ứng": tắt kính mờ (nền đặc). Tự bật khi hệ điều hành yêu cầu
 * (prefers-reduced-transparency) hoặc trình duyệt không hỗ trợ backdrop-filter; người dùng chọn thì ghi nhớ.
 */
export function FxToggle({ className }: { className?: string }) {
  const [stored, system] = useSyncExternalStore(subscribe, snapshot, serverSnapshot).split("|");
  const fx: Fx = stored === "reduced" || stored === "full" ? stored : "auto";
  const reduced = fx === "reduced" || (fx === "auto" && system === "1");

  useEffect(() => {
    const root = document.documentElement;
    if (fx === "auto") delete root.dataset["fx"];
    else root.dataset["fx"] = fx;
  }, [fx]);

  return (
    <label className={cn("inline-flex cursor-pointer items-center gap-2 text-dense text-ink-2", className)}>
      <Switch.Root
        checked={reduced}
        onCheckedChange={(checked) => {
          try {
            window.localStorage.setItem(STORAGE_KEY, checked ? "reduced" : "full");
          } catch {
            /* trình duyệt chặn localStorage: lựa chọn không được ghi nhớ */
          }
          window.dispatchEvent(new Event(CHANGE_EVENT));
        }}
        className="relative inline-flex h-5 w-9 shrink-0 rounded-pill bg-line-2 p-0.5 transition-colors data-[checked]:bg-primary"
      >
        <Switch.Thumb className="size-4 rounded-pill bg-ink transition-transform data-[checked]:translate-x-4" />
      </Switch.Root>
      Giảm hiệu ứng
    </label>
  );
}
