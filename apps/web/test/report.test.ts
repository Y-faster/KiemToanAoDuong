import { buildRigidMemo } from "@kiemtoan/report";
import { loadTccs39Data, type Tccs39Data } from "@kiemtoan/tccs39";
import { describe, expect, it } from "vitest";
import { createMissingPrices, evaluateCost } from "../lib/cost";
import { newAlternative, type Project } from "../lib/model";
import { buildReport, reportFileName } from "../lib/report";
import { formatRoute, parseRoute } from "../lib/route";
import { sampleProject } from "../lib/sample";
import { evaluateInSegment, evaluateSources, evaluateTraffic, unlinkAlternative } from "../lib/traffic";

function parts(p: Project) {
  const segment = p.segments[0];
  const alternative = segment?.alternatives[0];
  if (segment === undefined || alternative === undefined) throw new Error("dự án mẫu thiếu phương án");
  return { segment, alternative };
}
function build(p: Project = sampleProject()) {
  const { segment, alternative } = parts(p);
  const r = buildReport(p, segment, alternative);
  if (!r.ok) throw new Error(r.problems.join("; "));
  return r;
}

describe("dữ liệu hồ sơ của phương án", () => {
  it("dự án mẫu: kết quả trùng màn hình phương án, kèm bảng quy đổi trục xe, liệt kê phần còn thiếu", () => {
    const p = sampleProject();
    const { segment, alternative } = parts(p);
    const r = build(p);
    const { evaluation } = evaluateInSegment(alternative, evaluateSources(segment));
    if (evaluation.strength?.ok !== true) throw new Error("lõi lỗi");
    expect(r.input.strength).toEqual(evaluation.strength.result);
    expect(r.input.overall).toBe("pass");
    expect(r.input.traffic?.result.values.Ne).toBe(r.input.input.Ne);
    expect(r.input.warnings).toEqual(evaluation.warnings);
    expect(r.gaps).toEqual(["Địa điểm", "Đơn vị lập", "Người lập", "Người kiểm tra", "Ngày lập", "Phiên bản hồ sơ"]);
    expect(buildRigidMemo(r.input).blocks.length).toBeGreaterThan(20);
  });

  it("phương án nhập N_e trực tiếp: không gắn bảng quy đổi của đoạn vào hồ sơ", () => {
    const p = sampleProject();
    const { segment, alternative } = parts(p);
    const manual = unlinkAlternative(alternative, evaluateTraffic(segment.traffic));
    const r = buildReport(p, segment, manual);
    if (!r.ok) throw new Error("phải xuất được");
    expect(r.input.traffic).toBeNull();
    expect(r.gaps).toContain("Bảng quy đổi trục xe (N_e đang nhập trực tiếp)");
  });

  it("tổng tỷ lệ xe khác 100%: cảnh báo vào danh sách còn thiếu và ngay sau kết luận", () => {
    const p = sampleProject();
    const { segment, alternative } = parts(p);
    if (segment.traffic === null) throw new Error("dự án mẫu thiếu bảng quy đổi");
    const vehicleMix = segment.traffic.vehicleMix.map((x, i) => (i === 0 ? { ...x, q: (x.q ?? 0) / 2 } : x));
    const r = buildReport(p, { ...segment, traffic: { ...segment.traffic, vehicleMix } }, alternative);
    if (!r.ok) throw new Error(r.problems.join("; "));
    expect(r.gaps.some((g) => g.startsWith("Xử lý cảnh báo số liệu trục xe"))).toBe(true);
    expect(buildRigidMemo(r.input).blocks.some((b) => b.kind === "paragraph" && b.text.startsWith("Số liệu quy đổi trục xe còn cảnh báo"))).toBe(true);
  });

  it("thiếu số liệu: không xuất, nêu ô còn thiếu", () => {
    const p = sampleProject();
    const r = buildReport(p, parts(p).segment, newAlternative("PA2"));
    if (r.ok) throw new Error("không được xuất");
    expect(r.problems).toContain("Chưa nhập: Cấp đường");
  });

  it("bảng tra chưa được kỹ sư soát: không xuất", () => {
    const p = sampleProject();
    const { segment, alternative } = parts(p);
    const data = loadTccs39Data();
    const bad: Tccs39Data = { ...data, coefficients: { ...data.coefficients, reviewedByEngineer: false } };
    const r = buildReport(p, segment, alternative, bad);
    expect(r).toMatchObject({ ok: false, problems: [expect.stringContaining("chưa được kỹ sư soát")] });
  });

  it("chi phí: chỉ kèm khi người dùng chọn và đủ đơn giá", () => {
    const p = sampleProject();
    const { segment, alternative } = parts(p);
    expect(build(p).input.cost).toBeNull();
    const asked = { ...p, dossier: { ...p.dossier, includeCost: true } };
    expect(build(asked).gaps.some((g) => g.startsWith("Phụ lục chi phí"))).toBe(true);
    const { evaluation, resolved } = evaluateInSegment(alternative, evaluateSources(segment));
    const c = evaluateCost(p.pricing, resolved, evaluation.build);
    if (c.state !== "ok") throw new Error(c.state);
    const pricing = createMissingPrices(p.pricing, c.rows);
    const priced = { ...asked, pricing: { ...pricing, items: pricing.items.map((i) => ({ ...i, unitPrice: 1000, assumption: true })) } };
    const r = build(priced);
    expect(r.input.cost?.result.total).toBeGreaterThan(0);
    const memo = buildRigidMemo(r.input);
    expect(memo.blocks.some((b) => b.kind === "heading" && b.text.startsWith("Phụ lục C. Chi phí"))).toBe(true);
    expect(memo.blocks.some((b) => b.kind === "paragraph" && b.text.startsWith("Kết quả sơ bộ"))).toBe(true);
  });

  it("tên file, đường dẫn", () => {
    const p = sampleProject();
    expect(reportFileName(p, parts(p).alternative, "thuyet-minh", "docx")).toBe("du-an-mau-duong-kcn-mau_pa1-theo-bang-tinh-hien-hanh_thuyet-minh.docx");
    const route = { view: "report", projectId: "p 1", segmentId: "s", alternativeId: "a" } as const;
    expect(parseRoute(formatRoute(route))).toEqual(route);
  });
});
