import { describe, expect, it } from "vitest";
import { formatRatio } from "../src/components/CheckCard.js";

describe("formatRatio", () => {
  it("1 chữ số thập phân thông thường", () => {
    expect(formatRatio(0.979)).toBe("97,9%");
    expect(formatRatio(1.064)).toBe("106,4%");
  });
  it("sát 100% thì 2 chữ số, đạt và không đạt không trùng chữ", () => {
    expect(formatRatio(0.9996)).toBe("99,96%");
    expect(formatRatio(1.0004)).toBe("100,04%");
  });
});
