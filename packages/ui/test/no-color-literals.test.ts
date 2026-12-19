import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * ESLint chặn mã màu trong TS/TSX; test này chặn trong CSS của apps/web và packages/ui.
 * Màu (kể cả tên màu như white, black) chỉ khai báo ở packages/ui/src/styles/tokens.css.
 */
const roots = [resolve(import.meta.dirname, "../../../apps/web"), resolve(import.meta.dirname, "..")];
const COLOR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab)\(|:\s*(?:white|black)\s*;/;
const ALLOWED = resolve(import.meta.dirname, "../src/styles/tokens.css");

function cssFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return ["node_modules", ".next", "out", "test-results"].includes(e.name) ? [] : cssFiles(join(dir, e.name));
    return e.name.endsWith(".css") ? [join(dir, e.name)] : [];
  });
}

const files = roots.flatMap(cssFiles).filter((f) => f !== ALLOWED);

describe("không viết mã màu trực tiếp trong CSS ngoài tokens.css", () => {
  it("có file để kiểm", () => {
    expect(files.length).toBeGreaterThanOrEqual(4);
  });
  it.each(files)("%s", (file) => {
    const offending = readFileSync(file, "utf8")
      .split("\n")
      .filter((line) => COLOR.test(line));
    expect(offending).toEqual([]);
  });
});
