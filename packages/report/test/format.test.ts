import { describe, expect, it } from "vitest";
import { dateText, fixed, ratioText, scientific, upTo } from "../src/format.js";
import { parseInline } from "../src/index.js";

describe("Định dạng số vi-VN", () => {
  it("dấu phẩy thập phân, dấu trừ thật, lũy thừa", () => {
    expect(fixed(4.8969, 3)).toBe("4,897");
    expect(upTo(0.25)).toBe("0,25");
    expect(fixed(-1.5, 1)).toBe("−1,5");
    expect(scientific(1.1e-5, 1)).toBe("1,1·10^−5");
    expect(scientific(2.57e7)).toBe("2,57·10^7");
  });
  it("tỷ lệ sát 100% không bị làm tròn che kết luận", () => {
    expect(ratioText(0.979)).toBe("97,9%");
    expect(ratioText(1.0004)).toBe("100,04%");
    expect(ratioText(0.99996)).toBe("99,996%");
    expect(ratioText(1)).toBe("100,0%");
  });
  it("ngày", () => {
    expect(dateText("2026-12-27")).toBe("27/12/2026");
  });
});

describe("parseInline", () => {
  const show = (s: string) => parseInline(s).map((r) => (r.pos === "normal" ? r.text : `<${r.pos}:${r.text}>`)).join("");
  it("chỉ số dưới, số mũ", () => {
    expect(show("σ_pr = k_r·σ_ps")).toBe("σ<sub:pr> = k<sub:r>·σ<sub:ps>");
    expect(show("f_r,min, γ_r")).toBe("f<sub:r,min>, γ<sub:r>");
    expect(show("N_e^0,057")).toBe("N<sub:e><sup:0,057>");
    expect(show("E_c·h_c³")).toBe("E<sub:c>·h<sub:c>³");
    expect(show("1,1·10^−5")).toBe("1,1·10<sup:−5>");
    expect(show("không có ký hiệu")).toBe("không có ký hiệu");
  });
});
