import { compareClose } from "@kiemtoan/pave-common";
import { describe, expect, it } from "vitest";
import { evaluateDeflection } from "../lib/deflection";
import { draftFromInput, newSegment, newTraffic, type AlternativeDraft } from "../lib/model";
import { vehicleTemplate } from "../lib/sample";
import {
  buildTraffic,
  evaluateInSegment,
  evaluateTraffic,
  formatAxleList,
  linkAlternative,
  parseAxleList,
  segmentRoad,
  unlinkAlternative,
  zeroShareGoverning,
  type TrafficEvaluation
} from "../lib/traffic";
import { g3Input, g3Traffic } from "./g3";
import { g6Of, trafficDraftOf } from "./golden";

const mix = trafficDraftOf(g6Of("vehicle-mix").input);
/** Đoạn không có số liệu đo võng: chỉ xét phần giao thông. */
const inSegment = (alt: AlternativeDraft, traffic: TrafficEvaluation) => evaluateInSegment(alt, { traffic, deflection: evaluateDeflection(null, null) });
const manual = draftFromInput(g3Input, g3Traffic, "PA", "a");

describe("bảng quy đổi trục xe của đoạn", () => {
  it.each(["vehicle-mix", "axle-spectrum"] as const)("G6 %s: N_e qua đường giao diện khớp golden trong 0,1%%", (source) => {
    const g = g6Of(source);
    const ev = evaluateTraffic(trafficDraftOf(g.input));
    if (ev.outcome?.ok !== true) throw new Error(JSON.stringify(ev));
    expect(compareClose(ev.outcome.result.values.Ne, g.Ne, { rel: 1e-3 }).ok).toBe(true);
  });

  it("bảng trống: báo đủ ô thiếu, không có giá trị mặc định", () => {
    const b = buildTraffic(newTraffic());
    expect(b).toEqual({ ok: false, issues: [], missing: ["ADTT", "designLife", "gr", "kch", "fL", "eta", "axleSource"] });
  });

  it("phổ trục thiếu n/3000 → còn thiếu (U-11)", () => {
    const b = buildTraffic({ ...trafficDraftOf(g6Of("axle-spectrum").input), nPer3000: null });
    expect(b).toMatchObject({ ok: false, missing: ["nPer3000"] });
  });

  it("chỉ bảng của cách đang chọn phải đủ", () => {
    expect(buildTraffic({ ...mix, nPer3000: null, axleSpectrum: [{ id: "x", p: null, P: null }] }).ok).toBe(true);
  });

  it("danh mục xe của bảng tính gốc để trống tỷ lệ", () => {
    const b = buildTraffic({ ...mix, vehicleMix: vehicleTemplate() });
    expect(b).toMatchObject({ ok: false, missing: vehicleTemplate().map((_, i) => `vehicleMix.${i}.q`) });
  });
});

describe("phương án nối với bảng của đoạn", () => {
  it("G6 thành phần xe + G3: tự nhận N_e, t, η, trục nặng nhất; kết quả bằng nhập tay", () => {
    const ev = evaluateTraffic(mix);
    const linked = linkAlternative(manual);
    expect(linked).toMatchObject({ Ne: null, designLife: null, eta: null, maxAxleLoad: null });
    const a = inSegment(linked, ev);
    const b = inSegment(manual, ev);
    expect(a.resolved.maxAxleLoad).toBe(140);
    expect(a.evaluation.constructive?.ok && a.evaluation.constructive.result.values).toEqual(b.evaluation.constructive?.ok && b.evaluation.constructive.result.values);
    if (a.evaluation.strength?.ok !== true || b.evaluation.strength?.ok !== true) throw new Error("không tính được");
    expect(compareClose(a.evaluation.strength.result.values.dk1Ratio, b.evaluation.strength.result.values.dk1Ratio, { rel: 1e-9 }).ok).toBe(true);
    // Cảnh báo tải trục giả định của phần quy đổi đi theo phương án nối, không áp cho phương án nhập tay.
    expect(a.evaluation.warnings.map((w) => w.code)).toContain("U-09");
    expect(b.evaluation.warnings.map((w) => w.code)).not.toContain("U-09");
  });

  it("sửa bảng của đoạn thì phương án nối đổi theo, phương án nhập tay giữ nguyên", () => {
    const more = evaluateTraffic({ ...mix, ADTT: 600 });
    expect(inSegment(linkAlternative(manual), more).resolved.Ne).toBeGreaterThan(1.9 * (manual.Ne ?? 0));
    expect(inSegment(manual, more).resolved.Ne).toBe(manual.Ne);
  });

  it("bảng chưa đủ → phương án nối báo thiếu N_e, không dùng số cũ", () => {
    const { evaluation } = inSegment(linkAlternative(manual), evaluateTraffic({ ...mix, ADTT: null }));
    expect(evaluation.build).toMatchObject({ ok: false, missing: ["Ne"] });
  });

  it("bỏ nối giữ nguyên số đang dùng", () => {
    const ev = evaluateTraffic(mix);
    const linked = linkAlternative(manual);
    const un = unlinkAlternative(linked, ev);
    expect(un.trafficLinked).toBe(false);
    expect(un).toEqual({ ...inSegment(linked, ev).resolved, trafficLinked: false });
  });

  it("Σ tỷ lệ khác 100 % và P_s nhập đè: báo cạnh kết luận", () => {
    const ev = evaluateTraffic({ ...mix, vehicleMix: mix.vehicleMix.slice(1) });
    const codes = inSegment({ ...linkAlternative(manual), Ps: 120 }, ev).trafficAlerts.map((w) => w.code);
    expect(codes).toEqual(["SUM-Q", "PS-MISMATCH"]);
    expect(inSegment({ ...manual, Ps: 120 }, ev).trafficAlerts).toEqual([]);
    expect(inSegment({ ...linkAlternative(manual), Ps: 100 }, evaluateTraffic(mix)).trafficAlerts).toEqual([]);
  });
});

describe("tiện ích nhập trục", () => {
  it("đọc danh sách tải trục", () => {
    expect(parseAxleList("60 + 90+90")).toEqual({ ok: true, axles: [60, 90, 90] });
    expect(parseAxleList("60; 97,5")).toEqual({ ok: true, axles: [60, 97.5] });
    expect(parseAxleList("  ")).toEqual({ ok: true, axles: [] });
  });
  it.each(["60 100", "60, 90, 90", "60 +", "60,90", "60,100", "60.100.120", "60 + 0", "a"])("từ chối %s", (s) => expect(parseAxleList(s).ok).toBe(false));
  it("ghi rồi đọc lại", () => expect(parseAxleList(formatAxleList([60, 97.5]))).toEqual({ ok: true, axles: [60, 97.5] }));
  it("nhắc khi trục nặng nhất thuộc xe có tỷ lệ 0", () => {
    expect(zeroShareGoverning(mix)).toBeNull();
    const vehicleMix = mix.vehicleMix.map((v) => (v.axles.includes(140) ? { ...v, q: 0 } : v));
    expect(zeroShareGoverning({ ...mix, vehicleMix })).toContain("Xe ben 4 trục");
    const spectrum = trafficDraftOf(g6Of("axle-spectrum").input);
    expect(zeroShareGoverning({ ...spectrum, axleSpectrum: [...spectrum.axleSpectrum, { id: "z", p: 0, P: 200 }] })).toBe("Trục 200 kN");
  });
  it("cấp đường của đoạn: chỉ lấy khi các phương án giống nhau", () => {
    const s = { ...newSegment("Đ", "s"), alternatives: [manual, { ...manual, id: "b" }] };
    expect(segmentRoad(s)).toEqual({ roadClass: "III", carriagewayWidth: 12 });
    expect(segmentRoad({ ...s, alternatives: [manual, { ...manual, id: "b", roadClass: "IV" }] }).roadClass).toBeNull();
  });
});
