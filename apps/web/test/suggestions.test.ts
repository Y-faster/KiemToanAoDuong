import { loadTccs39Data } from "@kiemtoan/tccs39";
import { describe, expect, it } from "vitest";
import { newAlternative } from "../lib/model";
import { sampleProject } from "../lib/sample";
import { fieldSuggestions, sci } from "../lib/suggestions";

const data = loadTccs39Data();

function g3Draft() {
  const alt = sampleProject().segments[0]?.alternatives[0];
  if (alt === undefined) throw new Error("thiếu phương án");
  return alt;
}

describe("gợi ý nhập", () => {
  it("định dạng ranh giới Bảng 1", () => {
    expect(sci(30000)).toBe("3·10⁴");
    expect(sci(1e6)).toBe("10⁶");
    expect(sci(2e7)).toBe("2·10⁷");
    expect(sci(1e10)).toBe("10¹⁰");
  });

  it("phương án G3 (cấp III, quy mô nặng): số liệu tra bảng", () => {
    const s = fieldSuggestions(data, g3Draft());
    expect(s.gammaR?.text).toContain("1,08 – 1,13");
    expect(s.gammaR?.fills.map((f) => f.value)).toEqual([1.08, 1.13]);
    expect(s.designLife?.fills.map((f) => f.value)).toEqual([20]);
    expect(s.Ne?.text).toContain("Đang xếp quy mô Nặng");
    expect(s["slab.hc"]?.text).toContain("0,24 – 0,27 m");
    expect(s["slab.fr"]?.fills.map((f) => f.value)).toEqual([5]);
    expect(s["slab.EcTest"]?.text).toContain("E_c =");
    // T_g: nút điền nhanh mang giá trị nội bộ °C/m, chữ theo °C/cm.
    expect(s.Tg?.fills).toEqual([
      { label: "Bắc 0,86", value: 86 },
      { label: "Nam 0,92", value: 92 }
    ]);
    expect(s.eta?.text).toContain("> 7 m");
    expect(s.eta?.fills.map((f) => f.value)).toEqual([0.34, 0.39]);
    expect(s["base.type"]?.text).toContain("CPĐD gia cố xi măng");
    expect(s["base.hb"]?.text).toContain("0,15 – 0,25 m");
    expect(s.subbase?.text).toContain("phải có móng dưới");
    expect(s.pavingWidth?.text).toContain("4,5 m");
  });

  it("phương án trống: không đoán, chỉ nhắc chọn cấp đường / nhập N_e", () => {
    const s = fieldSuggestions(data, newAlternative("PA"));
    expect(s.gammaR?.fills).toEqual([]);
    expect(s.gammaR?.text).toContain("Chọn cấp đường");
    expect(s["slab.hc"]?.fills).toEqual([]);
    expect(s["slab.fr"]?.fills).toEqual([]);
    expect(s.Tg?.fills.length).toBe(2);
  });
});
