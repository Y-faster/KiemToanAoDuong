import { describe, expect, it } from "vitest";
import { buildInput } from "../lib/build-input";
import { draftFromInput, newAlternative } from "../lib/model";
import { g3Input, g3Traffic } from "./g3";

describe("buildInput: bản nháp → đầu vào lõi", () => {
  it("G3: dựng lại đúng đầu vào golden và số liệu giao thông", () => {
    const r = buildInput(draftFromInput(g3Input, g3Traffic, "G3"));
    if (!r.ok) throw new Error(JSON.stringify(r));
    // t không ảnh hưởng tính cường độ; đưa vào đầu vào để file và thuyết minh có đủ.
    expect(r.input).toEqual({ ...g3Input, designLife: g3Traffic.designLife });
    expect(r.traffic).toEqual(g3Traffic);
    expect(r.trafficMissing).toEqual([]);
  });

  it("phương án mới: không tự đặt giá trị, liệt kê mọi ô bắt buộc còn thiếu", () => {
    const r = buildInput(newAlternative("PA"));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.missing).toEqual(
      expect.arrayContaining(["roadClass", "shoulder", "slab.aggregate", "base.type", "gammaR", "Ne", "Pm", "Tg", "L", "B", "slab.hc", "slab.fr", "slab.muC", "base.hb", "base.Eb", "E0"])
    );
    // Ô tùy chọn để trống không bị coi là thiếu.
    for (const k of ["Ps", "pavingWidth", "carriagewayWidth", "slab.EcTest", "designLife"]) expect(r.missing).not.toContain(k);
  });

  it("móng hạt không cần μ_b; móng gia cố cần μ_b; BT nghèo cần thêm f_br", () => {
    const d = draftFromInput(g3Input, g3Traffic, "G3");
    const granular = buildInput({ ...d, base: { ...d.base, type: "granular", muB: null } });
    expect(granular.ok).toBe(true);
    const ct = buildInput({ ...d, base: { ...d.base, muB: null } });
    expect(ct.ok === false && ct.missing).toEqual(["base.muB"]);
    const lean = buildInput({ ...d, base: { ...d.base, type: "lean-concrete", fbr: null } });
    expect(lean.ok === false && lean.missing).toEqual(["base.fbr"]);
  });

  it("móng BTN: luôn không có lớp BTN cách ly (U-12) dù bản nháp còn đánh dấu", () => {
    const d = draftFromInput(g3Input, g3Traffic, "G3");
    const r = buildInput({ ...d, base: { ...d.base, type: "asphalt", asphaltInterlayer: true } });
    expect(r.ok && r.input.base).toMatchObject({ type: "asphalt", asphaltInterlayer: false });
  });

  it("ô tùy chọn: nhập thì đưa vào, để trống thì bỏ khỏi đầu vào", () => {
    const d = draftFromInput(g3Input, g3Traffic, "G3");
    const withPaving = buildInput({ ...d, pavingWidth: 3.5, Ps: 100 });
    expect(withPaving.ok && withPaving.input.pavingWidth).toBe(3.5);
    expect(withPaving.ok && withPaving.input.Ps).toBe(100);
    const without = buildInput(d);
    expect(without.ok && "pavingWidth" in without.input).toBe(false);
    expect(without.ok && "Ps" in without.input).toBe(false);
  });

  it("schema của lõi quyết định hợp lệ: lỗi trả về theo đường dẫn ô nhập", () => {
    const d = draftFromInput(g3Input, g3Traffic, "G3");
    const r = buildInput({ ...d, slab: { ...d.slab, hc: -0.24, muC: 0.7 } });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.issues.map((i) => i.path).sort()).toEqual(["slab.hc", "slab.muC"]);
  });

  it("thiếu số liệu giao thông: vẫn tính cường độ, kiểm tra cấu tạo chưa đánh giá", () => {
    const d = draftFromInput(g3Input, g3Traffic, "G3");
    const r = buildInput({ ...d, maxAxleLoad: null, eta: null });
    expect(r.ok && r.traffic).toBeNull();
    expect(r.ok && r.trafficMissing).toEqual(["eta", "maxAxleLoad"]);
    const bad = buildInput({ ...d, eta: 1.5 });
    expect(bad.ok && bad.traffic).toBeNull();
    expect(bad.ok && bad.trafficIssues.map((i) => i.path)).toEqual(["eta"]);
  });
});

describe("thông báo lỗi khoảng giá trị bằng tiếng Việt", () => {
  it("h_c ≤ 0 và μ_c > 0,5", () => {
    const d = draftFromInput(g3Input, g3Traffic, "G3");
    const r = buildInput({ ...d, slab: { ...d.slab, hc: 0, muC: 0.7 } });
    if (r.ok) throw new Error("phải lỗi");
    expect(r.issues).toEqual(
      expect.arrayContaining([
        { path: "slab.hc", message: "phải > 0" },
        { path: "slab.muC", message: "phải ≤ 0,5" }
      ])
    );
  });
});
