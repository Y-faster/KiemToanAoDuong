import { describe, expect, it } from "vitest";
import { constructionLifts } from "../../src/index.js";

describe("số lớp thi công của lớp móng (TCVN 8858, TCVN 8859)", () => {
  it.each([
    ["cement-treated", 0.15, 1],
    ["cement-treated", 0.18, 1],
    ["cement-treated", 0.19, 2],
    ["cement-treated", 0.36, 2],
    ["cement-treated", 0.37, 3],
    ["granular", 0.2, 1],
    ["granular", 0.1 + 0.2, 2],
    ["granular", 0.6, 3]
  ] as const)("%s dày %d m → %d lớp", (material, h, n) => expect(constructionLifts(material, h)).toBe(n));
  it("vật liệu chưa khai báo hoặc chưa có căn cứ: không suy đoán", () => {
    expect(constructionLifts(undefined, 0.2)).toBeNull();
    expect(constructionLifts("lean-concrete", 0.2)).toBeNull();
    expect(constructionLifts("asphalt", 0.1)).toBeNull();
  });
});
