import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/* ESLint chặn mã màu trong TS/TSX; test này chặn trong CSS của apps/web: màu chỉ khai báo ở tokens.css. */
const webRoot = resolve(import.meta.dirname, "../../../apps/web");
const COLOR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab)\(/;

function cssFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return ["node_modules", ".next", "out", "test-results"].includes(e.name) ? [] : cssFiles(join(dir, e.name));
    return e.name.endsWith(".css") ? [join(dir, e.name)] : [];
  });
}

describe("apps/web không viết mã màu trực tiếp trong CSS", () => {
  it.each(cssFiles(webRoot))("%s", (file) => {
    const offending = readFileSync(file, "utf8")
      .split("\n")
      .filter((line) => COLOR.test(line));
    expect(offending).toEqual([]);
  });
});
