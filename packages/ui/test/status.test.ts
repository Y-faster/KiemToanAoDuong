import { describe, expect, it } from "vitest";
import { NEAR_LIMIT_DEFAULT, displayStatus } from "../src/status.js";

describe("displayStatus: kết luận lấy từ lõi, UI chỉ thêm mức sát ngưỡng", () => {
  it("ngưỡng sát mặc định 95% (design system 10/12/2026, không phải hệ số TCCS)", () => {
    expect(NEAR_LIMIT_DEFAULT).toBe(0.95);
  });

  it.each([
    ["pass", 0.5, "pass"],
    ["pass", 0.949, "pass"],
    ["pass", 0.95, "near"],
    ["pass", 0.979, "near"],
    ["pass", 1.0000000001, "near"],
    ["fail", 1.064, "fail"],
    ["fail", 0.5, "fail"],
    ["not-required", null, "na"]
  ] as const)("verdict %s, tỷ lệ %s → %s", (verdict, ratio, expected) => {
    expect(displayStatus(verdict, ratio)).toBe(expected);
  });

  it("verdict của lõi luôn thắng: không tự so tỷ lệ với 1", () => {
    expect(displayStatus("pass", 1.0000000001)).not.toBe("fail");
    expect(displayStatus("fail", 0.99)).toBe("fail");
  });

  it("ngưỡng tùy chỉnh", () => {
    expect(displayStatus("pass", 0.91, 0.9)).toBe("near");
  });
});
