import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { compareClose } from "../src/index.js";

describe("compareClose", () => {
  it("chấp nhận sai lệch trong dung sai tương đối", () => {
    expect(compareClose(100.05, 100, { rel: 0.001 }).ok).toBe(true);
    expect(compareClose(100.2, 100, { rel: 0.001 }).ok).toBe(false);
  });

  it("dùng sai số tuyệt đối khi kỳ vọng bằng 0", () => {
    expect(compareClose(0, 0, { rel: 0.001 }).ok).toBe(true);
    expect(compareClose(1e-9, 0, { rel: 0.001, abs: 1e-6 }).ok).toBe(true);
    expect(compareClose(1e-3, 0, { rel: 0.001, abs: 1e-6 }).ok).toBe(false);
  });

  it("không bao giờ chấp nhận NaN hoặc vô cùng", () => {
    expect(compareClose(Number.NaN, 1, { rel: 1 }).ok).toBe(false);
    expect(compareClose(Number.POSITIVE_INFINITY, 1, { rel: 1 }).ok).toBe(false);
  });

  it("đối xứng với chính nó (property)", () => {
    fc.assert(
      fc.property(fc.double({ min: -1e9, max: 1e9, noNaN: true }), (x) => compareClose(x, x, { rel: 0 }).ok)
    );
  });
});
