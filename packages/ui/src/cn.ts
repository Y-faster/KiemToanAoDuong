import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/* tailwind-merge cần biết các cỡ chữ riêng (text-dense…) để không nhầm với lớp màu text-…. */
const merge = extendTailwindMerge({
  extend: { classGroups: { "font-size": [{ text: ["display", "title", "body", "dense", "caption"] }] } }
});

export function cn(...inputs: ClassValue[]): string {
  return merge(clsx(inputs));
}
