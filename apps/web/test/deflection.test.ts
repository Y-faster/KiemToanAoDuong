import { buildRigidMemo } from "@kiemtoan/report";
import { deflectionInputSchema, loadTccs39Data, type Tccs39Data } from "@kiemtoan/tccs39";
import { compareClose } from "@kiemtoan/pave-common";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { compareColumns, otherDifferences, sensitivityOf } from "../lib/compare";
import { buildDeflection, draftFromDeflection, evaluateDeflection, parseBoundaries, parseChainage, parsePastedPoints, suggestBoundaries } from "../lib/deflection";
import { overallVerdict } from "../lib/evaluate";
import { deflectionDraftSchema, draftFromInput, newDeflection, projectSchema, type DeflectionDraft, type Segment } from "../lib/model";
import { buildGrid, optimize, planName, suggestSpace } from "../lib/optimize";
import { parseProjectFile, serializeProject } from "../lib/project-file";
import { buildReport } from "../lib/report";
import { formatRoute, parseRoute } from "../lib/route";
import { sampleProject, sampleRehabilitation } from "../lib/sample";
import { evaluateInSegment, evaluateSources } from "../lib/traffic";
import { g3Input, g3Traffic } from "./g3";
import { readGolden } from "./golden";

const caseSchema = z.looseObject({ input: z.looseObject({ doVong: z.unknown(), tam: z.unknown() }), independent: z.looseObject({ sections: z.array(z.looseObject({ Et: z.number() })) }) });
const g7 = z.looseObject({ cases: z.looseObject({ A_benkelman: caseSchema, B_fwd: caseSchema }) }).parse(readGolden("G7-deflection.json"));
type CaseId = "A_benkelman" | "B_fwd";
const draftOf = (id: CaseId): DeflectionDraft => draftFromDeflection(deflectionInputSchema.parse(g7.cases[id].input.doVong), "Số liệu giả định");

const segment = (): Segment => sampleRehabilitation();
const first = (s: Segment) => {
  const a = s.alternatives[0];
  if (a === undefined) throw new Error("thiếu phương án");
  return a;
};
const evaluated = (s: Segment) => evaluateInSegment(first(s), evaluateSources(s));

describe("bảng đo võng của đoạn", () => {
  it.each(["A_benkelman", "B_fwd"] as const)("G7 %s: E_t qua đường giao diện khớp số tính độc lập trong 0,1%%", (id) => {
    const ev = evaluateDeflection(draftOf(id), "III");
    if (ev.outcome?.ok !== true) throw new Error(JSON.stringify(ev));
    const golden = g7.cases[id].independent.sections;
    expect(ev.outcome.result.sections).toHaveLength(golden.length);
    ev.outcome.result.sections.forEach((s, i) => expect(compareClose(s.Et, golden[i]?.Et ?? 0, { rel: 1e-3 }).ok).toBe(true));
  });

  it("bản nháp dựng lại đúng đầu vào lõi", () => {
    for (const id of ["A_benkelman", "B_fwd"] as const) {
      const input = deflectionInputSchema.parse(g7.cases[id].input.doVong);
      expect(buildDeflection(draftFromDeflection(input, ""), input.roadClass)).toEqual({ ok: true, input });
    }
  });

  it("bảng trống: báo đủ ô bắt buộc, không tự đặt giá trị", () => {
    expect(buildDeflection(null, null)).toMatchObject({ ok: false, missing: ["deflection"] });
    expect(buildDeflection(newDeflection(), null)).toEqual({ ok: false, issues: [], missing: ["method", "points", "surface", "surfaceCondition", "milledAfterMeasurement"] });
  });

  it("nhập một trong hai số của xe đo thì phải nhập số còn lại; để trống cả hai là xe tiêu chuẩn", () => {
    const d = draftOf("A_benkelman");
    expect(buildDeflection({ ...d, contactAreaCm2: null }, null)).toMatchObject({ ok: false, missing: ["contactAreaCm2"] });
    const ev = evaluateDeflection({ ...d, axleLoadKN: null, contactAreaCm2: null }, null);
    expect(ev.outcome?.ok === true && ev.outcome.result.warnings.map((w) => w.code)).toContain("AXLE-ASSUMED");
  });

  it("đổi sang FWD rồi đổi lại: giữ cách hiệu chỉnh đã chọn", () => {
    const d = draftOf("A_benkelman");
    const fwd = buildDeflection({ ...d, method: "fwd", loadKN: 50, plateRadius: 0.15 }, null);
    expect(fwd.ok && [fwd.input.temperature.mode, fwd.input.season.mode]).toEqual(["none", "none"]);
    expect(d.temperatureMode).toBe("formula");
  });

  it("file cũ chưa có loại móng trên của mặt đường cũ: vẫn mở được, báo thiếu ô này", () => {
    const { oldUpperBase, ...old } = draftOf("A_benkelman");
    expect(oldUpperBase).toBe("granular");
    const d = deflectionDraftSchema.parse(old);
    expect(d.oldUpperBase).toBeNull();
    expect(buildDeflection(d, null)).toMatchObject({ ok: false, missing: ["oldUpperBase"] });
    expect(buildDeflection({ ...d, temperatureMode: "none" }, null).ok).toBe(true);
  });

  it("cào bóc sau khi đo: lõi từ chối", () => {
    const ev = evaluateDeflection({ ...draftOf("A_benkelman"), milledAfterMeasurement: true }, null);
    expect(ev.outcome).toMatchObject({ ok: false, message: expect.stringContaining("phải đo lại") });
  });

  it("gợi ý ranh giới không tự áp vào kết quả", () => {
    const d = { ...draftOf("A_benkelman"), boundaries: [] };
    const ev = evaluateDeflection(d, null);
    const s = suggestBoundaries(ev.build);
    expect(s?.ok === true && s.result.boundaries.length).toBeGreaterThan(0);
    expect(ev.outcome?.ok === true && ev.outcome.result.sections).toHaveLength(1);
  });
});

describe("dán số liệu từ Excel", () => {
  const values = (text: string, method: DeflectionDraft["method"] = "benkelman") => {
    const r = parsePastedPoints(text, method);
    if (!r.ok) throw new Error(r.problems.join("; "));
    return r.points.map(({ chainage, deflection, temperature, loadKN }) => [chainage, deflection, temperature, loadKN]);
  };
  it("bỏ dòng tiêu đề, nhận lý trình Km và số thập phân kiểu Việt Nam, cột nhiệt độ có thể trống", () => {
    expect(values("Lý trình\tĐộ võng (0,01 mm)\tNhiệt độ\n\nKm0+050\t32,5\t27,1\nKm1+012,5\t40\t\r\n1250\t38\n")).toEqual([
      [50, 32.5, 27.1, null],
      [1012.5, 40, null, null],
      [1250, 38, null, null]
    ]);
    expect(values("0\t30\t28\t49,5", "fwd")).toEqual([[0, 30, 28, 49.5]]);
  });
  it("một ô sai thì không nhận cả bảng và nêu đúng dòng", () => {
    expect(parsePastedPoints("0\t32\n50\tabc\n100\t", "benkelman")).toEqual({ ok: false, problems: ["Dòng 2: độ võng “abc” không đọc được", "Dòng 3: độ võng để trống"] });
    expect(parsePastedPoints("0\t32\t27\t50", "benkelman")).toMatchObject({ ok: false, problems: [expect.stringContaining("thừa cột")] });
    expect(parsePastedPoints("ghi chú", "fwd").ok).toBe(false);
    // Dòng đầu có số đo mà thiếu lý trình không được bỏ như dòng tiêu đề.
    expect(parsePastedPoints("\t90\t27\n50\t32\t27", "benkelman")).toEqual({ ok: false, problems: ["Dòng 1: lý trình để trống"] });
    expect(parsePastedPoints("đầu tuyến\t90\t27\n50\t32\t27", "benkelman").ok).toBe(false);
    expect(parsePastedPoints("50m\t32mm\n100\t40", "benkelman").ok).toBe(false);
    expect(parsePastedPoints("0*\t90*\n50\t32", "benkelman").ok).toBe(false);
    // Có tab thì dấu cách thừa cuối ô không tách thành cột mới.
    expect(values("50\t32  \t27", "fwd")).toEqual([[50, 32, 27, null]]);
  });
  it("1.250 không đoán là 1,25 m hay 1250 m", () => {
    expect(parseChainage("1.250")).toBeNull();
    expect(parseChainage("Km1+250")).toBe(1250);
    expect(parseChainage("km 2 + 005,5")).toBe(2005.5);
    expect(parseChainage("Km5")).toBeNull();
  });
  it("ranh giới đoạn", () => {
    expect(parseBoundaries("Km1+725; 825; ")).toEqual({ ok: true, boundaries: [825, 1725] });
    expect(parseBoundaries("")).toEqual({ ok: true, boundaries: [] });
    expect(parseBoundaries("825, 1725").ok).toBe(false);
  });
});

describe("phương án tấm trên mặt đường nhựa cũ", () => {
  it("lấy E_t từng đoạn từ bảng đo võng, kết luận theo đoạn bất lợi nhất", () => {
    const { evaluation: ev, deflectionAlerts } = evaluated(segment());
    if (ev.strength?.ok !== true) throw new Error(JSON.stringify(ev));
    const v = ev.strength.result.values;
    expect(v.governingSection).toBe("Đoạn 2");
    expect(v.sections).toHaveLength(3);
    expect(v.dk1Ratio).toBeCloseTo(0.896, 3);
    expect([v.dk1, v.dk2]).toEqual(["pass", "pass"]);
    // Quy mô nặng phải có lề cùng kết cấu (Điều 5.4.1); số liệu giả định của G7 dùng lề khác kết cấu.
    expect(ev.constructive?.ok === true && ev.constructive.result.values).toMatchObject({ shoulderCheck: "fail", failCount: 1, baseCheck: "not-evaluated" });
    expect(overallVerdict(ev)).toBe("fail");
    expect(deflectionAlerts).toEqual([]);
    expect(ev.warnings.map((w) => w.code)).toContain("OLD-SURFACE-CONDITION");
  });

  it("sửa số đo thì phương án đổi theo; chưa có bảng đo thì báo thiếu E_t, không kiểm toán", () => {
    const s = segment();
    if (s.deflection === null) throw new Error("thiếu bảng đo");
    const weaker = { ...s, deflection: { ...s.deflection, points: s.deflection.points.map((p) => ({ ...p, deflection: (p.deflection ?? 0) * 1.5 })) } };
    const Et = (x: Segment) => evaluated(x).resolved.oldAsphaltSections?.[0]?.Et ?? 0;
    expect(Et(weaker)).toBeLessThan(Et(s));
    expect(evaluated({ ...s, deflection: null }).evaluation).toMatchObject({ build: { ok: false, missing: ["oldAsphaltSections"] }, strength: null });
  });

  it("ô móng, nền còn lại từ loại móng cũ không ảnh hưởng và không hiện ở bảng so sánh", () => {
    const s = segment();
    const dirty = { ...first(s), base: { type: "old-asphalt" as const, hb: 0.2, Eb: 1300, muB: 0.2, fbr: 3, asphaltInterlayer: true }, E0: 40, subbaseLayers: [{ id: "x", h: 0.2, E: 300, material: null }] };
    const sources = evaluateSources(s);
    expect(evaluateInSegment(dirty, sources).resolved).toEqual(evaluateInSegment(first(s), sources).resolved);
  });

  it("chưa hiệu chỉnh nhiệt độ, mùa: cảnh báo đứng cạnh kết luận", () => {
    const s = segment();
    if (s.deflection === null) throw new Error("thiếu bảng đo");
    const codes = evaluated({ ...s, deflection: { ...s.deflection, temperatureMode: "none", seasonMode: "none" } }).deflectionAlerts.map((w) => w.code);
    expect(codes).toEqual(expect.arrayContaining(["KT-ASSUMED", "KM-ASSUMED"]));
  });

  it("so sánh với phương án móng mới; độ nhạy đổi E_t thay cho E_0", () => {
    const s = segment();
    const fresh = draftFromInput(g3Input, g3Traffic, "PA móng mới", "fresh");
    const both = { ...s, alternatives: [first(s), fresh] };
    const [old, newBase] = compareColumns(both, both.alternatives.map((a) => a.id), sampleProject().pricing);
    if (old === undefined || newBase === undefined) throw new Error("thiếu cột");
    expect(sensitivityOf(old, 0.1)?.map((r) => r.id)).toEqual(["Ne", "Pm", "oldAsphaltEt", "slab.fr"]);
    expect(sensitivityOf(newBase, 0.1)?.map((r) => r.id)).toEqual(["Ne", "Pm", "E0", "slab.fr"]);
    const et = sensitivityOf(old, 0.1)?.find((r) => r.id === "oldAsphaltEt");
    expect(et?.low.state === "ok" && et.high.state === "ok" && et.low.ratio !== et.high.ratio).toBe(true);
    expect(otherDifferences(old.resolved, newBase.resolved)).not.toContain("oldAsphaltSections");
  });

  it("tối ưu chỉ đổi f_r, h_c; phương án lưu lại không chép E_t", () => {
    const s = segment();
    const { resolved } = evaluated(s);
    const data = loadTccs39Data();
    const space = { ...suggestSpace(data, resolved), fr: [5], hc: { from: 0.24, to: 0.28, step: 0.01 } };
    const grid = buildGrid(resolved, space);
    if (!grid.ok) throw new Error(grid.problems.join("; "));
    expect(grid.plans).toHaveLength(5);
    expect(planName(grid.plans[0] ?? { fr: 0, hc: 0, hb: 0, hsb: 0 }, [])).toBe("f_r 5 · 24 cm");
    const r = optimize({ base: resolved, space, pricing: sampleProject().pricing });
    if (!r.ok) throw new Error(r.problems.join("; "));
    expect(r.result.errors).toEqual([]);
    const at = (hc: number) => r.result.rows.find((x) => compareClose(x.plan.hc, hc, { rel: 1e-9 }).ok);
    expect(at(0.24)?.status).toBe("infeasible");
    expect(at(0.26)?.assessment?.dk1Ratio).toBeCloseTo(0.896, 3);
  });
});

describe("file dự án và hồ sơ của phương án cải tạo", () => {
  const reviewed = (): Tccs39Data => {
    const data = loadTccs39Data();
    return { ...data, deflectionProcessing: { ...data.deflectionProcessing, reviewedByEngineer: true } };
  };

  it("lưu rồi mở giữ nguyên bảng đo; file không chứa bản sao E_t", () => {
    const p = projectSchema.parse(sampleProject());
    const text = serializeProject(p);
    expect(text).not.toContain("oldAsphaltSections");
    const r = parseProjectFile(text);
    if (!r.ok) throw new Error(r.message);
    expect(r.project).toEqual(p);
    const v3 = JSON.parse(text);
    v3.formatVersion = 3;
    for (const s of v3.project.segments) delete s.deflection;
    const old = parseProjectFile(JSON.stringify(v3));
    expect(old.ok && old.project.segments.every((s) => s.deflection === null)).toBe(true);
  });

  it("bảng tra đo võng chưa soát: chặn hồ sơ cải tạo, không chặn hồ sơ khác", () => {
    const p = sampleProject();
    const [normal, rehab] = p.segments;
    if (normal === undefined || rehab === undefined) throw new Error("thiếu đoạn");
    const data = { ...reviewed(), deflectionProcessing: { ...reviewed().deflectionProcessing, reviewedByEngineer: false } };
    expect(buildReport(p, rehab, first(rehab), data)).toMatchObject({ ok: false, problems: [expect.stringContaining("đo võng")] });
    const r = buildReport(p, normal, first(normal), data);
    if (!r.ok) throw new Error(r.problems.join("; "));
    expect(r.input.deflection).toBeNull();
    expect(r.input.engine.data.map((d) => d.id)).not.toContain("deflection-processing");
  });

  it("cột tham khảo hệ số K theo cấp đường của chính phương án", () => {
    const p = sampleProject();
    const rehab = p.segments[1];
    if (rehab === undefined) throw new Error("thiếu đoạn");
    const other = { ...first(rehab), id: "khac", roadClass: "I" as const };
    const r = buildReport(p, { ...rehab, alternatives: [first(rehab), other] }, first(rehab), reviewed());
    expect(r.ok && r.input.deflection?.result.sections[0]?.reference?.K).toBe(1.3);
  });

  it("khi bảng tra đã soát: hồ sơ có số liệu đo võng, thiếu nguồn số liệu thì nhắc", () => {
    const p = sampleProject();
    const rehab = p.segments[1];
    if (rehab?.deflection == null) throw new Error("thiếu đoạn");
    const r = buildReport(p, { ...rehab, deflection: { ...rehab.deflection, sourceNote: "" } }, first(rehab), reviewed());
    if (!r.ok) throw new Error(r.problems.join("; "));
    expect(r.gaps).toContain("Nguồn số liệu đo võng");
    expect(r.input.deflection?.result.sections).toHaveLength(3);
    expect(buildRigidMemo(r.input).blocks.some((b) => b.kind === "heading" && b.text.includes("đo võng"))).toBe(true);
  });

  it("đường dẫn màn đo võng", () => {
    const route = { view: "deflection", projectId: "p 1", segmentId: "s" } as const;
    expect(parseRoute(formatRoute(route))).toEqual(route);
  });

  it("dự án mẫu cải tạo trùng golden G7", () => {
    const built = buildDeflection(segment().deflection, "III");
    expect(built).toEqual({ ok: true, input: deflectionInputSchema.parse(g7.cases.A_benkelman.input.doVong) });
    expect(first(segment()).slab.hc).toBe(z.looseObject({ slab: z.looseObject({ hc: z.number() }) }).parse(g7.cases.A_benkelman.input.tam).slab.hc);
  });
});
