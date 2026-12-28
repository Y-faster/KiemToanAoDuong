import { coefficient, sweepThickness, loadTccs39Data, type Tccs39Data } from "@kiemtoan/tccs39";
import type { RigidReportInput } from "@kiemtoan/report";
import { evaluateCost } from "./cost";
import { evaluateDeflection } from "./deflection";
import { overallVerdict, run } from "./evaluate";
import { fieldLabel } from "./labels";
import type { AlternativeDraft, Project, Segment } from "./model";
import { coreVersion, fileSlug } from "./project-file";
import { evaluateInSegment, evaluateSources } from "./traffic";

/*
 * Gom kết quả của lõi cho một phương án thành dữ liệu hồ sơ (packages/report). Không tính thêm: hồ sơ in đúng những gì
 * màn hình phương án đang hiện. Thiếu đầu vào hoặc bảng tra chưa được kỹ sư soát thì không xuất, trả lý do.
 */

/** Các chiều dày h_c xét để ghi "h_c nhỏ nhất đạt": 18–35 cm, bước 1 cm. */
const SWEEP_HC = Array.from({ length: 18 }, (_, i) => (18 + i) / 100);

export type ReportBuild =
  | { ok: true; input: RigidReportInput; /** Phần còn thiếu nhưng không chặn xuất (tên dự án, nguồn số liệu, đơn giá…). */ gaps: string[] }
  | { ok: false; problems: string[] };

export function buildReport(project: Project, segment: Segment, alternative: AlternativeDraft, data: Tccs39Data = loadTccs39Data()): ReportBuild {
  // construction-lifts chỉ phục vụ màn Tối ưu, không vào hồ sơ.
  const old = alternative.base.type === "old-asphalt";
  // deflection-processing chỉ dùng khi tấm đặt trên mặt đường nhựa cũ.
  const used = Object.values(data).filter((f) => f.id !== "construction-lifts" && (old || f.id !== "deflection-processing"));
  const unreviewed = used.filter((f) => !f.reviewedByEngineer);
  if (unreviewed.length > 0) return { ok: false, problems: unreviewed.map((f) => `Bảng tra chưa được kỹ sư soát: ${f.title}`) };

  const sources = evaluateSources(segment, data);
  const { traffic } = sources;
  // Cột tham khảo hệ số K của TCVN 8867 theo cấp đường của chính phương án này; E_t không phụ thuộc cấp đường.
  const deflection = evaluateDeflection(segment.deflection, alternative.roadClass, data);
  const { resolved, evaluation: ev, trafficAlerts, deflectionAlerts } = evaluateInSegment(alternative, sources, data);
  if (!ev.build.ok) return { ok: false, problems: [...ev.build.missing.map((m) => `Chưa nhập: ${fieldLabel(m)}`), ...ev.build.issues.map((i) => `${fieldLabel(i.path)}: ${i.message}`)] };
  const failed = [ev.strength, ev.constructive, ev.joints].flatMap((o) => (o !== null && !o.ok ? [o.message] : []));
  const overall = overallVerdict(ev);
  if (ev.strength?.ok !== true || ev.joints?.ok !== true || overall === "error") return { ok: false, problems: failed };
  const input = ev.build.input;
  // Khối lượng dùng đúng tùy chọn của bảng chi phí (h_c hay h_tk, chiều dài dải đổ, hạng mục thêm).
  const costing = evaluateCost(project.pricing, resolved, ev.build);
  if (costing.state !== "ok") return { ok: false, problems: [costing.state === "error" ? costing.message : "Chưa đủ số liệu tính khối lượng"] };
  const sweep = run(() => sweepThickness(input, SWEEP_HC, data));

  const gaps: string[] = [];
  const { dossier } = project;
  const need = (value: string, label: string) => {
    if (value.trim() === "") gaps.push(label);
  };
  need(project.name, "Tên dự án");
  need(project.owner, "Chủ đầu tư");
  need(project.location, "Địa điểm");
  need(dossier.company, "Đơn vị lập");
  need(project.preparedBy, "Người lập");
  need(project.checkedBy, "Người kiểm tra");
  need(dossier.documentDate, "Ngày lập");
  need(dossier.revision, "Phiên bản hồ sơ");

  const linked = alternative.trafficLinked && traffic.build.ok && traffic.outcome?.ok === true;
  if (!linked) gaps.push("Bảng quy đổi trục xe (N_e đang nhập trực tiếp)");
  else if ((segment.traffic?.sourceNote ?? "").trim() === "") gaps.push("Nguồn số liệu trục xe");
  gaps.push(...trafficAlerts.map((w) => `Xử lý cảnh báo số liệu trục xe: ${w.message}`));

  if (old) {
    if ((segment.deflection?.sourceNote ?? "").trim() === "") gaps.push("Nguồn số liệu đo võng");
    gaps.push(...deflectionAlerts.map((w) => `Xử lý cảnh báo số liệu đo võng: ${w.message}`));
  }

  let cost: RigidReportInput["cost"] = null;
  if (dossier.includeCost) {
    if (costing.result !== null) cost = { result: costing.result, date: project.pricing.costDate, region: project.pricing.region };
    else gaps.push("Phụ lục chi phí (chưa đủ đơn giá nên hồ sơ không kèm)");
  }

  return {
    ok: true,
    gaps,
    input: {
      header: {
        projectName: project.name,
        owner: project.owner,
        location: project.location,
        company: dossier.company,
        logo: dossier.logo,
        preparedBy: project.preparedBy,
        checkedBy: project.checkedBy,
        segmentName: segment.name,
        chainage: segment.chainage,
        alternativeName: alternative.name,
        documentDate: dossier.documentDate,
        revision: dossier.revision,
        extraBases: dossier.extraBases.split("\n").filter((x) => x.trim() !== "")
      },
      engine: { coreVersion: coreVersion(), data: used.map((f) => ({ id: f.id, dataVersion: f.dataVersion })) },
      input,
      strength: ev.strength.result,
      constructive: ev.constructive?.ok === true ? ev.constructive.result : null,
      constructiveTraffic: ev.build.traffic,
      joints: ev.joints.result,
      traffic: linked && traffic.build.ok && traffic.outcome?.ok === true ? { input: traffic.build.input, result: traffic.outcome.result, sourceNote: segment.traffic?.sourceNote ?? "" } : null,
      deflection: old && deflection.build.ok && deflection.outcome?.ok === true ? { input: deflection.build.input, result: deflection.outcome.result, sourceNote: segment.deflection?.sourceNote ?? "" } : null,
      warnings: ev.warnings,
      trafficAlerts,
      overall,
      sweep: sweep.ok ? sweep.result : null,
      quantities: costing.rows.map((r) => r.line),
      pourLength: { value: resolved.cost.pourLengthPerDay ?? coefficient(data, "pourLengthPerDay").value, entered: resolved.cost.pourLengthPerDay !== null },
      cost
    }
  };
}

export function reportFileName(project: Project, alternative: AlternativeDraft, kind: "thuyet-minh" | "tham-tra", extension: "docx" | "xlsx"): string {
  return `${[fileSlug(project.name) || "du-an", fileSlug(alternative.name) || "phuong-an", kind].join("_")}.${extension}`;
}
