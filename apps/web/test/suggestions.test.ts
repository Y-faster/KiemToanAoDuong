import { loadTccs39Data } from "@kiemtoan/tccs39";
import { describe, expect, it } from "vitest";
import { newAlternative } from "../lib/model";
import { sampleProject } from "../lib/sample";
import { fieldSuggestions, sci, trafficSuggestions } from "../lib/suggestions";
import { evaluateTraffic, resolveAlternative } from "../lib/traffic";

const data = loadTccs39Data();

function g3Draft() {
  const segment = sampleProject().segments[0];
  const alt = segment?.alternatives[0];
  if (segment === undefined || alt === undefined) throw new Error("thiếu phương án");
  return resolveAlternative(alt, evaluateTraffic(segment.traffic));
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

  it("đường cấp V quy mô nhẹ: f_r,min 4,0 khi không có trục đơn > 100 kN, 4,5 khi có; thời hạn 10–15 năm", () => {
    const base = { ...g3Draft(), roadClass: "V" as const, Ne: 20000, Pm: 80, maxAxleLoad: 80 };
    const light = fieldSuggestions(data, base);
    expect(light["slab.fr"]?.fills.map((f) => f.value)).toEqual([4]);
    expect(light["slab.fr"]?.text).toContain("U-14");
    expect(light.designLife?.fills.map((f) => f.value)).toEqual([10, 15]);
    expect(light["slab.hc"]?.text).toContain("0,18 – 0,2 m");
    const heavyAxle = fieldSuggestions(data, { ...base, Pm: 120 });
    expect(heavyAxle["slab.fr"]?.fills.map((f) => f.value)).toEqual([4.5]);
  });

  it("P_m không có nút điền (số liệu dự án); η chưa có bề rộng thì liệt kê các dòng", () => {
    const s = fieldSuggestions(data, { ...g3Draft(), carriagewayWidth: null });
    expect(s.Pm?.fills).toEqual([]);
    expect(s.eta?.fills).toEqual([]);
    expect(s.eta?.text).toContain("Nhập bề rộng phần xe chạy");
  });

  it("móng BTN: nhắc E_b ở 10–15 °C", () => {
    const d = g3Draft();
    const s = fieldSuggestions(data, { ...d, base: { ...d.base, type: "asphalt" } });
    expect(s["base.Eb"]?.text).toContain("10–15 °C");
  });

  it("màn quy đổi trục xe: f_L theo Bảng A.1, k_ch theo Điều A.2, η và t theo cấp đường chung của đoạn", () => {
    const s = trafficSuggestions(data, { roadClass: "III", carriagewayWidth: 12 });
    expect(s.kch?.fills.map((f) => f.value)).toEqual([0.5, 0.6]);
    expect(s.fL?.text).toContain("2 làn: 0,5 – 0,75");
    expect(s.eta?.fills.map((f) => f.value)).toEqual([0.34, 0.39]);
    expect(trafficSuggestions(data, { roadClass: "expressway", carriagewayWidth: null }).fL?.text).toContain("2 làn: 0,7 – 0,85");
    const unknown = trafficSuggestions(data, { roadClass: null, carriagewayWidth: null });
    expect(unknown.fL?.text).toMatch(/Đường cao tốc – .*2 làn: 0,7 – 0,85.*Đường khác – .*2 làn: 0,5 – 0,75/);
    expect(unknown.eta?.fills).toEqual([]);
  });
});
