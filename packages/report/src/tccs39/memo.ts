import { CalcError, compareClose, type CalcWarning, type TraceEntry } from "@kiemtoan/pave-common";
import { coefficient, hasInterlayer, loadTccs39Data, type CheckStatus, type ConstructiveValues, type Tccs39Data } from "@kiemtoan/tccs39";
import { verbatim, type Block, type Cell, type ReportDocument, type TableBlock, type Tone } from "../document.js";
import { dateText, entered, fixed, num, ratioText, scientific, scientificEntered, upTo } from "../format.js";
import { AGGREGATE_LABEL, BASE_TYPE_LABEL, CHECK_STATUS_TEXT, EB_BASIS, ROAD_CLASS_LABEL, SHOULDER_LABEL, SUBBASE_MATERIAL_LABEL, SUBBASE_MODULUS_BASIS, SUBGRADE_BASIS, TRAFFIC_CLASS_LABEL } from "./labels.js";
import { pointsTable, sectionCheckBlocks, sectionModulusBlocks } from "./deflection.js";
import { sectionDrawing } from "./section-drawing.js";
import type { RigidReportInput } from "./types.js";
import { publicWording } from "./wording.js";

/*
 * Thuyết minh kiểm toán áo đường cứng, 8 mục như sheet "Thuyet Minh Kiem Toan" của bảng tính gốc, thêm các phụ lục:
 * nhận định kỹ thuật và số do kỹ sư chọn, bảng truy vết, chi phí (tùy chọn), phiên bản.
 * Kết luận, công thức và số điều khoản lấy từ kết quả và truy vết của lõi; ở đây chỉ đặt tên và trình bày.
 */

type Row = [name: string, symbol: string, value: string | Cell, unit: string, basis: string];

const VERDICT: Record<"pass" | "fail" | "not-required", Cell> = {
  pass: { text: "ĐẠT", tone: "pass" },
  fail: { text: "KHÔNG ĐẠT", tone: "fail" },
  "not-required": { text: "KHÔNG YÊU CẦU" }
};
const statusCell = (s: CheckStatus): Cell => ({ text: CHECK_STATUS_TEXT[s].toUpperCase(), tone: s === "pass" ? "pass" : s === "fail" ? "fail" : s === "warning" ? "strong" : "normal" });
const same = (a: number, b: number): boolean => compareClose(a, b, { rel: 1e-9 }).ok;
const missing = "(chưa nhập)";
const orMissing = (s: string): string => (s.trim() === "" ? missing : s.trim());
/** Mét → cm, in đủ số nhập (h_tk = 0,2315 m là 23,15 cm). */
const cm = (m: number): string => `${entered(m * 100)} cm`;

/** Đánh số liên tục qua các mục như bảng tính. */
class Numbering {
  private n = 0;
  table(rows: readonly Row[]): TableBlock {
    return {
      kind: "table",
      head: ["STT", "Thông số / Đại lượng", "Ký hiệu", "Giá trị", "Đơn vị", "Công thức / Căn cứ"],
      widths: [7, 27, 11, 16, 11, 28],
      rows: rows.map(([name, symbol, value, unit, basis]) => [
        { text: String(++this.n), align: "center" },
        name,
        { text: symbol, align: "center" },
        typeof value === "string" ? { text: value, align: "center" } : { align: "center", ...value },
        { text: unit, align: "center" },
        basis
      ])
    };
  }
}

function finder(trace: readonly TraceEntry[]): (symbol: string) => TraceEntry {
  return (symbol) => {
    const t = trace.find((e) => e.symbol === symbol);
    if (t === undefined) throw new Error(`Truy vết của lõi thiếu ${symbol}`);
    return t;
  };
}

/** Công thức và căn cứ của một dòng truy vết: "k_r·k_f·k_c·σ_ps; BT (10)". */
const basisOf = (t: TraceEntry): string => `${publicWording(t.formula)}; ${publicWording(t.clause)}`;

/** Số có 5 chữ số có nghĩa; quá nhỏ thì ghi lũy thừa. */
const five = (x: number): string => (x !== 0 && Math.abs(x) < 1e-3 ? scientific(x, 4) : num(x, { maximumSignificantDigits: 5 }));

/** Giá trị số trong bảng truy vết: 6 chữ số có nghĩa, số rất lớn hoặc rất nhỏ ghi dạng lũy thừa. */
function traceValue(t: TraceEntry): string {
  if (typeof t.value === "boolean") return t.value ? "có" : "không";
  if (typeof t.value === "string") {
    if (t.symbol === "mô hình") return `Điều ${t.value}`;
    const v: Record<string, string> = { pass: "đạt", fail: "không đạt", warning: "cảnh báo", required: "bắt buộc" };
    // Chuỗi số ghép (61.5–82) dựng từ số thô của lõi: rút về 1 số lẻ khi in.
    return v[t.value] ?? publicWording(t.value.replace(/\d+\.\d{2,}/g, (x) => String(Number(Number(x).toFixed(1)))));
  }
  const abs = Math.abs(t.value);
  return abs !== 0 && (abs < 1e-3 || abs >= 1e7) ? scientific(t.value, 4) : num(t.value, { maximumSignificantDigits: 6 });
}

export function buildRigidMemo(r: RigidReportInput, data: Tccs39Data = loadTccs39Data()): ReportDocument {
  const { header: h, input, strength } = r;
  const v = strength.values;
  if ((input.base.type === "old-asphalt") !== (r.deflection !== null)) throw new CalcError("INVALID_INPUT", "Hồ sơ đặt tấm trên mặt đường nhựa cũ phải kèm số liệu đo võng và ngược lại");
  const tr = finder(strength.trace);
  const no = new Numbering();
  const blocks: Block[] = [];
  const h1 = (text: string, pageBreakBefore = false) => blocks.push({ kind: "heading", level: 1, text, ...(pageBreakBefore ? { pageBreakBefore } : {}) });
  const p = (text: string, tone: Tone = "normal") => blocks.push({ kind: "paragraph", text, tone });

  // 1 ------------------------------------------------------------------------------------------
  h1("1. Căn cứ tính toán");
  blocks.push({ kind: "bullets", items: legalBases(r) });

  // 2 ------------------------------------------------------------------------------------------
  h1("2. Số liệu giao thông và quy đổi tải trọng trục");
  blocks.push(no.table(trafficRows(r)));
  if (r.traffic === null) {
    p("N_e nhập trực tiếp, thuyết minh này không kèm bảng quy đổi trục xe. Hồ sơ cần đính kèm tính toán N_e theo Phụ lục A TCCS 39:2022.");
  } else {
    blocks.push(...axleTable(r.traffic));
  }

  // 3 ------------------------------------------------------------------------------------------
  h1("3. Vật liệu và kết cấu áo đường dự kiến");
  blocks.push(no.table(materialRows(r, data)));
  if (r.deflection !== null) blocks.push(...sectionModulusBlocks(r.deflection));
  const drawing = sectionDrawing(input, v.hDesign);
  blocks.push({ kind: "figure", ...drawing, caption: "Hình 1. Mặt cắt kết cấu áo đường", alt: "Mặt cắt các lớp kết cấu áo đường kèm chiều dày" });

  // 4 ------------------------------------------------------------------------------------------
  h1("4. Tính toán ứng suất trong tấm BTXM");
  if (v.governingSection !== null && (v.sections?.length ?? 0) > 1) p(`Trình bày cho đoạn bất lợi nhất (${v.governingSection}); kết quả các đoạn khác ở mục 5.`);
  const twoLayer = v.model === "8.4";
  const calc = (name: string, symbol: string, digits: number): Row => {
    const t = tr(symbol);
    return [name, symbol, typeof t.value === "number" ? fixed(t.value, digits) : traceValue(t), t.unit, basisOf(t)];
  };
  const stress: Row[] = [
    ["Mô hình tính toán", "Mô hình", twoLayer ? "Điều 8.4, tấm 2 lớp tách rời" : "Điều 8.3, tấm 1 lớp", "-", tr("mô hình").clause],
    ...(r.deflection === null ? [calc("Tổng chiều dày các lớp hạt tính đổi", "h_x", 3)] : [])
  ];
  if (v.Ex !== null) stress.push(calc("Mô đun bình quân các lớp hạt", "E_x", 1), calc("Số mũ quy đổi", "α", 3));
  stress.push(calc("Mô đun đàn hồi chung của móng và nền", "E_t", 2), calc("Độ cứng chống uốn của tấm BTXM", "D_c", 3));
  if (twoLayer) stress.push(calc("Độ cứng chống uốn của lớp móng trên", "D_b", 3));
  stress.push(calc("Bán kính độ cứng tương đối", twoLayer ? "r_g" : "r", 3));
  if (twoLayer) stress.push(calc("Độ cứng tiếp xúc giữa hai lớp", "k_n", 1), calc("Tham số độ cứng tiếp xúc", "r_β", 3), calc("Hệ số kết cấu tấm 2 lớp", "ζ", 3));
  stress.push(
    calc("Hệ số triết giảm ứng suất do khe nối, lề", "k_r", 2),
    calc("Hệ số tổng hợp xét động lực và sai khác", "k_c", 2),
    calc("Hệ số mỏi do tải trọng", "k_f", 3),
    calc("Ứng suất kéo uốn do trục tiêu chuẩn P_s", "σ_ps", 3),
    calc("Ứng suất kéo uốn mỏi do tải trọng", "σ_pr", 3),
    calc("Ứng suất do trục nặng nhất P_m", "σ_pm", 3),
    calc("Ứng suất tải trọng lớn nhất", "σ_pmax", 3),
    calc("Tỷ số L/(3r)", "t", 3),
    calc("Hệ số ứng suất uốn vồng", "C_L", 3),
    calc("Hệ số ứng suất nhiệt tổng hợp", "B_L", 3),
    calc("Ứng suất nhiệt lớn nhất", "σ_tmax", 3),
    calc("Hệ số mỏi nhiệt độ", "k_t", 3),
    calc("Ứng suất nhiệt mỏi", "σ_tr", 3)
  );
  if (v.sigmaBps !== null) stress.push(calc("Hệ số mỏi của lớp móng", "k_f,b", 3), calc("Ứng suất trong móng do trục P_s", "σ_bps", 3));
  blocks.push(no.table(stress));

  // 5 ------------------------------------------------------------------------------------------
  h1("5. Kiểm toán các điều kiện giới hạn (cường độ)");
  const fr = `f_r = ${entered(input.slab.fr, 1)} MPa`;
  const limits: Row[] = [
    [`ĐK1, mỏi tổng hợp: ${tr("ĐK1").formula}`, "ĐK1", fixed(v.dk1Stress, 3), "MPa", `${tr("ĐK1").clause}; ${fr}; tỷ lệ sử dụng ${ratioText(v.dk1Ratio)}`],
    ["Kết quả ĐK1", "ĐK1", VERDICT[v.dk1], "-", tr("ĐK1").clause],
    [`ĐK2, tải và nhiệt cực đại: ${tr("ĐK2").formula}`, "ĐK2", fixed(v.dk2Stress, 3), "MPa", `${tr("ĐK2").clause}; ${fr}; tỷ lệ sử dụng ${ratioText(v.dk2Ratio)}`],
    ["Kết quả ĐK2", "ĐK2", VERDICT[v.dk2], "-", tr("ĐK2").clause]
  ];
  if (v.dk3Stress !== null && v.dk3Ratio !== null && input.base.type === "lean-concrete") {
    limits.push(
      [`ĐK3, mỏi lớp móng: ${tr("ĐK3").formula}`, "ĐK3", fixed(v.dk3Stress, 3), "MPa", `${tr("ĐK3").clause}; f_br = ${entered(input.base.fbr, 1)} MPa; tỷ lệ sử dụng ${ratioText(v.dk3Ratio)}`],
      ["Kết quả ĐK3", "ĐK3", VERDICT[v.dk3], "-", tr("ĐK3").clause]
    );
  } else {
    limits.push(["ĐK3, mỏi lớp móng bê tông nghèo, BT đầm lăn", "ĐK3", VERDICT["not-required"], "-", "Chỉ áp dụng khi móng trên là bê tông nghèo, BT đầm lăn; BT (8)"]);
  }
  limits.push(["KẾT LUẬN VỀ CƯỜNG ĐỘ", "KL", { ...VERDICT[v.strengthOk] }, "-", "Điều 8.2.2"]);
  blocks.push(no.table(limits), ...sectionCheckBlocks(strength));

  // 6 ------------------------------------------------------------------------------------------
  h1("6. Kiểm tra cấu tạo và phạm vi áp dụng");
  if (r.constructive === null || r.constructiveTraffic === null) {
    p("Chưa đánh giá: thiếu thời hạn phục vụ, hệ số phân bố ngang η hoặc trục đơn nặng nhất của phổ trục.", "strong");
  } else {
    blocks.push(no.table(constructiveRows(r, r.constructive.values, r.constructive.trace)));
  }

  // 7 ------------------------------------------------------------------------------------------
  h1("7. Cấu tạo khe nối đề xuất");
  blocks.push(no.table(jointRows(r)));

  // 8 ------------------------------------------------------------------------------------------
  h1("8. Kết luận và kiến nghị");
  blocks.push(...conclusion(r));
  blocks.push({
    kind: "signatures",
    columns: [
      { role: "NGƯỜI LẬP", name: h.preparedBy.trim() },
      { role: "NGƯỜI KIỂM TRA", name: h.checkedBy.trim() }
    ]
  });

  // Phụ lục --------------------------------------------------------------------------------------
  const letters = ["A", "B", "C", "D"];
  const appendix = (title: string, pageBreak = false) => h1(`Phụ lục ${letters.shift() ?? ""}. ${title}`, pageBreak);
  const allTrace = [...(r.traffic?.result.trace ?? []), ...(r.deflection?.result.trace ?? []), ...strength.trace, ...(r.constructive?.trace ?? []), ...r.joints.trace];

  appendix("Nhận định kỹ thuật và giá trị do kỹ sư chọn", true);
  p("Các mục dưới đây không phải quy định trực tiếp của TCCS 39:2022, đơn vị thẩm tra cần xem xét riêng.");
  blocks.push({ kind: "heading", level: 2, text: "Nhận định kỹ thuật ngoài quy định của tiêu chuẩn" });
  blocks.push(judgmentTable(r.warnings, allTrace));
  const others = r.warnings.filter((w) => w.engineeringJudgment !== true);
  if (others.length > 0) {
    blocks.push({ kind: "heading", level: 2, text: "Lưu ý khác của phép tính" });
    blocks.push({ kind: "bullets", items: others.map((w) => `${publicWording(w.message)}${w.clause === undefined ? "" : ` [${publicWording(w.clause)}]`}`) });
  }
  const chosen = uniqueBySymbol(allTrace.filter((t) => t.basis === "engineer-choice"));
  blocks.push({ kind: "heading", level: 2, text: "Giá trị do kỹ sư chọn hoặc nhập thay giá trị tra bảng" });
  blocks.push({
    kind: "table",
    head: ["Ký hiệu", "Giá trị", "Đơn vị", "Nội dung", "Căn cứ"],
    widths: [14, 16, 14, 32, 24],
    rows: [
      ...engineerValues(r, data),
      ...chosen.map((t) => [t.symbol, traceValue(t), t.unit, publicWording(t.formula), publicWording(t.clause)])
    ]
  });

  appendix("Bảng truy vết tính toán", true);
  p("Giá trị ghi 6 chữ số có nghĩa; chuỗi tính không làm tròn trung gian. File Excel thẩm tra kèm theo có công thức để tính lại từng dòng.");
  blocks.push({
    kind: "table",
    head: ["Ký hiệu", "Giá trị", "Đơn vị", "Công thức", "Căn cứ"],
    widths: [14, 16, 16, 34, 20],
    rows: [...(r.traffic?.result.trace.filter((t) => t.symbol !== "quy mô") ?? []), ...(r.deflection?.result.trace ?? []), ...strength.trace].map((t) => [
      t.symbol,
      { text: traceValue(t), align: "right" },
      t.unit,
      publicWording(t.formula),
      publicWording(t.clause)
    ])
  });

  if (r.deflection !== null) {
    appendix("Số liệu đo võng mặt đường nhựa cũ", true);
    blocks.push(...pointsTable(r.deflection));
  }

  if (r.cost !== null) {
    appendix("Chi phí trực tiếp cho 1 m² mặt đường", true);
    blocks.push(...costBlocks(r.cost));
  }

  return {
    title: "Thuyết minh tính toán kiểm toán kết cấu áo đường cứng (mặt đường BTXM)",
    subtitle: "Theo TCCS 39:2022/TCĐBVN: Điều 8 (kiểm toán cường độ) và Phụ lục A (quy đổi tải trọng trục)",
    meta: [
      ["Dự án / Công trình", orMissing(h.projectName)],
      ["Chủ đầu tư", orMissing(h.owner)],
      ["Địa điểm", orMissing(h.location)],
      ["Hạng mục / Lý trình", [h.segmentName, h.chainage].filter((x) => x.trim() !== "").join(", ") || missing],
      ["Phương án", orMissing(h.alternativeName)],
      ["Đơn vị lập", orMissing(h.company)],
      ["Người lập / Kiểm tra", `${orMissing(h.preparedBy)} / ${orMissing(h.checkedBy)}`],
      ["Ngày lập / Phiên bản", `${h.documentDate === "" ? missing : dateText(h.documentDate)} / ${orMissing(h.revision)}`]
    ],
    blocks,
    letterhead: { name: h.company.trim(), logo: h.logo },
    footer: "TCCS 39:2022/TCĐBVN"
  };
}

function legalBases({ input, header, deflection }: RigidReportInput): string[] {
  const usesCement = input.base.type === "cement-treated" || input.subbaseLayers.some((l) => l.material === "cement-treated");
  const usesGranular = input.base.type === "granular" || input.subbaseLayers.some((l) => l.material === "granular");
  return [
    "TCCS 39:2022/TCĐBVN, thiết kế mặt đường bê tông xi măng (các điều kiện giới hạn (6), (7), (8); Phụ lục A).",
    ...(deflection === null
      ? ["TCCS 38:2022/TCĐBVN, mô đun đàn hồi của nền đất và vật liệu các lớp móng."]
      : ["TCVN 8867:2011, xác định mô đun đàn hồi chung của kết cấu áo đường mềm bằng cần Benkelman (hiệu chỉnh độ võng, chia đoạn đồng nhất, loại sai số thô)."]),
    ...(usesCement ? ["TCVN 8858:2023, móng cấp phối đá dăm gia cố xi măng."] : []),
    ...(usesGranular ? ["TCVN 8859:2023, lớp móng cấp phối đá dăm."] : []),
    "Thông tư 12/2025/TT-BXD, sửa đổi bởi Thông tư 19/2026/TT-BXD, giới hạn tải trọng trục xe.",
    ...header.extraBases.map((b) => b.trim()).filter((b) => b !== "").map(verbatim)
  ];
}

function trafficRows(r: RigidReportInput): Row[] {
  const { input } = r;
  const v = r.strength.values;
  const rows: Row[] = [["Cấp hạng đường thiết kế", "Cấp đường", ROAD_CLASS_LABEL[input.roadClass], "-", "Hồ sơ thiết kế"]];
  if (r.traffic !== null) {
    const t = r.traffic.input;
    const res = r.traffic.result.values;
    const of = finder(r.traffic.result.trace);
    rows.push(
      ["Lưu lượng xe nặng 2 chiều, năm đầu", "ADTT", entered(t.ADTT), "xe/ng.đ", "Dự báo giao thông; Điều A.1"],
      ["Thời hạn phục vụ thiết kế", "t", entered(t.designLife), "năm", "Bảng 9"],
      ["Suất tăng trưởng xe nặng", "g_r", `${entered(t.gr * 100)}%`, "/năm", "Điều A.4"],
      ["Hệ số phân phối theo chiều", "k_ch", entered(t.kch), "-", "Điều A.2"],
      ["Hệ số phân phối làn", "f_L", entered(t.fL), "-", "Bảng A.1"],
      ["Hệ số phân bố ngang vệt bánh", "η", entered(t.eta), "-", "Bảng A.2"],
      ["Nguồn phổ trục", "Nguồn", t.axleSource === "axle-spectrum" ? "Phổ trục cân xe" : "Suy từ thành phần xe", "-", "Điều A.5"],
      ["Số trục đơn bình quân 1 xe nặng", "n/3000", fixed(res.nPer3000Used, 3), "trục/xe", basisOf(of("n/3000"))],
      ["Hệ số quy đổi bình quân 1 trục", "Σk_pi·p_i", fixed(res.kMeanUsed, 4), "-", basisOf(of("Σk_pi·p_i"))],
      ["Số xe nặng/ngày trên làn thiết kế", "ADTT_làn", fixed(res.ADTTlane, 1), "xe/ng.làn", basisOf(of("ADTT_làn"))],
      ["Số trục tiêu chuẩn/ngày, năm đầu", "N_s1", fixed(res.Ns1, 1), "trục/\u200bng.làn", basisOf(of("N_s1"))],
      ["Số lần tác dụng tích lũy của trục tiêu chuẩn", "N_e", scientific(res.Ne), "lần/làn", basisOf(of("N_e"))]
    );
  } else {
    const c = r.constructiveTraffic;
    if (c !== null) {
      rows.push(["Thời hạn phục vụ thiết kế", "t", entered(c.designLife), "năm", "Bảng 9"], ["Hệ số phân bố ngang vệt bánh", "η", entered(c.eta), "-", "Bảng A.2"]);
    }
    rows.push(["Số lần tác dụng tích lũy của trục tiêu chuẩn", "N_e", scientific(input.Ne), "lần/làn", "Nhập trực tiếp; BT (A.3)"]);
  }
  rows.push(
    ["Quy mô giao thông", "Quy mô", TRAFFIC_CLASS_LABEL[v.trafficClass], "-", "Theo N_e; Bảng 1"],
    ["Hệ số độ tin cậy", "γ_r", entered(input.gammaR), "-", "Bảng 9"]
  );
  if (r.constructiveTraffic !== null) rows.push(["Trục đơn nặng nhất trong phổ trục", "P_max", entered(r.constructiveTraffic.maxAxleLoad), "kN", "Điều A.5"]);
  rows.push(["Tải trọng trục đơn nặng nhất dùng tính toán", "P_m", entered(input.Pm), "kN", "Điều 8.2.7"]);
  return rows;
}

function axleTable({ input, result, sourceNote }: NonNullable<RigidReportInput["traffic"]>): Block[] {
  const v = result.values;
  const table: TableBlock =
    input.axleSource === "axle-spectrum"
      ? {
          kind: "table",
          head: ["Tải trục P_i (kN)", "Tỷ lệ p_i", "k_pi = (P_i/P_s)^16", "k_pi·p_i"],
          widths: [25, 25, 25, 25],
          rows: v.axleSpectrum.map((g) => [entered(g.P), `${entered(g.p * 100)}%`, five(g.kp), five(g.kpTimesP)].map((text) => ({ text, align: "center" as const })))
        }
      : {
          kind: "table",
          head: ["Loại xe", "Tỷ lệ q_j", "Tải từng trục (kN)", "K_j = Σ(P/P_s)^16", "Đóng góp vào N_e"],
          widths: [38, 11, 23, 14, 14],
          rows: v.vehicleMix.map((x) => [
            verbatim(x.name),
            { text: `${entered(x.q * 100)}%`, align: "center" },
            { text: x.axles.map((a) => entered(a)).join(" + "), align: "center" },
            { text: five(x.K), align: "center" },
            { text: `${fixed(x.contribution * 100, 1)}%`, align: "center" }
          ])
        };
  return [
    { kind: "heading", level: 2, text: input.axleSource === "axle-spectrum" ? "Phổ trục cân xe" : "Thành phần xe và tải trục" },
    table,
    { kind: "paragraph", text: `Nguồn số liệu: ${sourceNote.trim() === "" ? "chưa ghi nguồn, cần bổ sung trước khi phát hành" : verbatim(sourceNote.trim())}.`, tone: sourceNote.trim() === "" ? "strong" : "normal" }
  ];
}

/** μ có trị số nêu trong điều khoản: nhập khác thì ghi rõ là kỹ sư nhập, không dẫn điều khoản như thể đó là quy định. */
function poissonBasis(value: number, record: { value: number; source: string }): string {
  return same(value, record.value) ? record.source : `Kỹ sư nhập; ${record.source} nêu ${entered(record.value)}`;
}

/** Số kỹ sư chọn trong khoảng của tiêu chuẩn hoặc nhập khác trị số tiêu chuẩn nêu (phần truy vết của lõi không gắn cờ). */
function engineerValues({ input, traffic, constructiveTraffic, cost, pourLength }: RigidReportInput, data: Tccs39Data): string[][] {
  const { slab, base } = input;
  const rows: string[][] = [];
  if (traffic !== null) {
    const { kch, fL } = traffic.input;
    const { min, max, source } = data.laneDistribution.directionFactor;
    rows.push(["k_ch", entered(kch), "-", `hệ số phân chiều, điều khoản nêu khoảng ${entered(min)}–${entered(max)}`, source]);
    rows.push(["f_L", entered(fL), "-", "hệ số phân phối làn, chọn theo số làn", "Bảng A.1"]);
  }
  if (constructiveTraffic !== null) rows.push(["η", entered(constructiveTraffic.eta), "-", "hệ số phân bố ngang, chọn trong khoảng theo cấp đường và bề rộng phần xe chạy", "Bảng A.2"]);
  rows.push(["γ_r", entered(input.gammaR), "-", "chọn trong khoảng theo cấp đường", "Bảng 9, Điều 8.2.4"], ["T_g", entered(input.Tg / 100), "°C/cm", "gradien nhiệt độ lớn nhất", coefficient(data, "Tg").source]);
  const poisson = (symbol: string, value: number, record: { value: number; source: string }) => {
    if (!same(value, record.value)) rows.push([symbol, entered(value), "-", `nhập khác trị số ${entered(record.value)} nêu trong điều khoản`, record.source]);
  };
  poisson("μ_c", slab.muC, coefficient(data, "muCDefault"));
  if ("muB" in base) poisson("μ_b", base.muB, coefficient(data, "muBClause"));
  if (cost !== null) rows.push(["L_đổ", entered(pourLength.value), "m", `chiều dài một dải đổ trong một ngày, ${pourLength.entered ? "kỹ sư nhập" : "giả định"}; dùng tính khối lượng khe ngừng`, "Ngoài tiêu chuẩn"]);
  return rows;
}

function materialRows(r: RigidReportInput, data: Tccs39Data): Row[] {
  const { input } = r;
  const { slab, base } = input;
  const v = r.strength.values;
  const tr = finder(r.strength.trace);
  const rows: Row[] = [
    ["Chiều dày tính toán của tấm BTXM", "h_c", entered(slab.hc), "m", "Giả định, kiểm toán lặp"],
    ["Chiều dày thiết kế của tấm BTXM", "h_tk", entered(v.hDesign), "m", "h_c + dự phòng mài mòn; Điều 4.1.2"],
    ["Cường độ kéo uốn thiết kế BTXM", "f_r", entered(slab.fr, 1), "MPa", "Điều 8.2.3"],
    ["Mô đun đàn hồi BTXM", "E_c", upTo(v.Ec, 0), "MPa", basisOf(tr("E_c"))],
    ["Hệ số Poisson BTXM", "μ_c", entered(slab.muC), "-", poissonBasis(slab.muC, coefficient(data, "muCDefault"))],
    ["Hệ số giãn nở nhiệt BTXM", "α_c", scientificEntered(v.alphaC), "1/°C", slab.alphaCOverride === undefined ? `${AGGREGATE_LABEL[slab.aggregate]}; ${tr("α_c").clause}` : "Kỹ sư nhập thay Bảng 10"],
    ["Chiều dài × chiều rộng tấm", "L × B", `${entered(input.L, 2)} × ${entered(input.B, 2)}`, "m", "Điều 5.1.1"],
    ["Gradien nhiệt độ lớn nhất", "T_g", entered(input.Tg / 100), "°C/cm", "Điều 8.2.8"],
    ["Kết cấu lề", "Lề", SHOULDER_LABEL[input.shoulder], "-", "Điều 5.4.1, 8.3.1"],
    [base.type === "old-asphalt" ? "Kết cấu dưới tấm" : "Loại móng trên", base.type === "old-asphalt" ? "Dưới tấm" : "Móng trên", BASE_TYPE_LABEL[base.type], "-", base.type === "old-asphalt" ? EB_BASIS[base.type] : "Bảng 3"]
  ];
  if (base.type === "old-asphalt") return rows;
  rows.push(["Chiều dày móng trên", "h_b", entered(base.hb), "m", "Điều 5.2.2"], ["Mô đun đàn hồi móng trên", "E_b", entered(base.Eb), "MPa", EB_BASIS[base.type]]);
  if (base.type !== "granular") {
    rows.push(["Hệ số Poisson móng trên", "μ_b", entered(base.muB), "-", poissonBasis(base.muB, coefficient(data, "muBClause"))], ["Lớp BTN cách ly", "BTN", base.asphaltInterlayer ? "Có" : "Không", "-", "Điều 5.2.4"]);
  }
  if (base.type === "lean-concrete") rows.push(["Cường độ kéo uốn móng trên", "f_br", entered(base.fbr, 1), "MPa", "Điều 8.2.3, Bảng 3"]);
  input.subbaseLayers.forEach((l, i) => {
    const name = input.subbaseLayers.length > 1 ? `Móng dưới lớp ${i + 1}` : "Móng dưới";
    const material = l.material === undefined ? "" : ` (${SUBBASE_MATERIAL_LABEL[l.material].toLowerCase()})`;
    rows.push([`${name}${material}: chiều dày; mô đun`, "h; E", `${entered(l.h)} m; ${entered(l.E)} MPa`, "-", `Điều 5.2.6; ${SUBBASE_MODULUS_BASIS}`]);
  });
  if (input.E0 !== null) rows.push(["Mô đun đàn hồi nền đất", "E_0", entered(input.E0), "MPa", SUBGRADE_BASIS]);
  return rows;
}

type StatusKey = { [K in keyof ConstructiveValues]: ConstructiveValues[K] extends CheckStatus ? K : never }[keyof ConstructiveValues];

function constructiveRows(r: RigidReportInput, c: ConstructiveValues, trace: readonly TraceEntry[]): Row[] {
  const tc = finder(trace);
  const check = (name: string, symbol: string, key: StatusKey): Row => [name, symbol, statusCell(c[key]), "-", basisOf(tc(symbol))];
  const ref = c.hcReference;
  return [
    ["Khoảng hệ số độ tin cậy theo cấp đường", "γ_r", `${upTo(c.gammaRRange.min)} – ${upTo(c.gammaRRange.max)}`, "-", "Bảng 9"],
    check("Hệ số độ tin cậy nằm trong khoảng", "CK γ_r", "gammaRCheck"),
    check("Thời hạn phục vụ", "CK t", "designLifeCheck"),
    ["Cường độ kéo uốn tối thiểu của BTXM", "f_r,min", fixed(c.frMin, 1), "MPa", tc("f_r,min").clause],
    check("Cường độ kéo uốn của BTXM", "CK f_r", "frCheck"),
    check("Loại móng trên theo quy mô giao thông", "CK móng trên", "baseCheck"),
    ...(c.fbrMin === null ? [] : [["Cường độ kéo uốn tối thiểu của móng trên", "f_br,min", entered(c.fbrMin, 1), "MPa", tc("CK f_br").clause] satisfies Row]),
    check("Cường độ kéo uốn của móng trên", "CK f_br", "fbrCheck"),
    check("Có lớp móng dưới", "CK móng dưới", "subbaseCheck"),
    check("Chiều dày lớp móng dưới", "CK h móng dưới", "subbaseThicknessCheck"),
    check("Cấu tạo lề", "CK lề", "shoulderCheck"),
    ["Chiều dày tấm tham khảo", "h_c", ref === null ? "Không quy định" : ref.max === null ? `≥ ${cm(ref.min)}` : `${upTo(ref.min * 100, 1)} – ${cm(ref.max)}`, "-", "Bảng 2, Điều 5.1.4"],
    ["Chiều dày tấm so với trị số tham khảo", "h_c", statusCell(c.hcReferenceCheck), "-", "Chỉ để tham khảo; Điều 5.1.4"],
    check("Hệ số phân bố ngang", "CK η", "etaCheck"),
    check("Tải trọng trục P_m so với phổ trục", "CK P_m", "PmCheck"),
    check("Lớp BTN cách ly trên móng BT nghèo", "CK BTN cách ly", "interlayerCheck"),
    check("Chiều dày móng trên", "CK h_b", "hbCheck"),
    check("Chiều dài tấm", "CK L", "LCheck"),
    check("Chiều rộng tấm", "CK B", "BCheck"),
    check("Tỷ số chiều dài / chiều rộng tấm", "CK L/B", "LBCheck"),
    ["KẾT LUẬN VỀ CẤU TẠO", "KL", { ...VERDICT[c.constructiveOk] }, "-", `${c.failCount} không đạt, ${c.warningCount} cảnh báo`]
  ];
}

const REQUIRED_TEXT = { required: "BẮT BUỘC", "not-required": "KHÔNG BẮT BUỘC", "not-evaluated": "CHƯA ĐÁNH GIÁ" } as const;
const mm = (min: number, max: number, digits = 0): string => (min === max ? num(min, { maximumFractionDigits: digits }) : `${num(min, { maximumFractionDigits: digits })} – ${num(max, { maximumFractionDigits: digits })}`);

function jointRows(r: RigidReportInput): Row[] {
  const j = r.joints.values;
  const tc = finder(r.joints.trace);
  const clause = (symbol: string) => publicWording(tc(symbol).clause);
  const d = j.dowel;
  const e = j.expansionJoint;
  return [
    ["Chiều dày tấm dùng chọn cấu tạo khe (h_tk)", "h", num(j.hJointMm), "mm", "Làm tròn đến mm để tra Bảng 5, Bảng 6"],
    ["Thanh truyền lực tại khe co", "Khe co", REQUIRED_TEXT[j.dowelRequired], "-", clause("dowel khe co")],
    ["Kích thước thanh truyền lực (đường kính × dài @ khoảng cách)", "Ø × ℓ @ a", `Ø${mm(d.diameterMm.min, d.diameterMm.max)} × ${num(d.minLengthMm)} @ ${num(d.maxSpacingMm)}`, "mm", `Dài tối thiểu, khoảng cách tối đa; ${clause("thanh truyền lực")}`],
    ["Thanh liên kết khe dọc", "Ø × ℓ @ a", `Ø${num(j.tieBar.diameterMm)} × ${num(j.tieBar.lengthMm)} @ ${num(j.tieBar.spacingMm)}`, "mm", clause("thanh liên kết")],
    ["Chiều sâu cắt khe co giả", "Khe co", mm(j.contractionCutDepth.minMm, j.contractionCutDepth.maxMm), "mm", basisOf(tc("cắt khe co"))],
    ["Chiều rộng cắt khe co", "Khe co", mm(j.contractionCutWidthMm.min, j.contractionCutWidthMm.max), "mm", clause("cắt khe co")],
    ["Khe dọc giả có thanh liên kết", "Khe dọc", REQUIRED_TEXT[j.longitudinalFalseJoint.status], "-", `Khi vệt rải rộng hơn ${upTo(j.longitudinalFalseJoint.pavingWidthThresholdM)} m; ${clause("khe dọc giả")}`],
    ["Chiều sâu cắt khe dọc giả", "Khe dọc", num(j.longitudinalCutDepth.depthMm, { maximumFractionDigits: 0 }), "mm", clause("cắt khe dọc")],
    ["Khe ngừng thi công tại khe co: thanh truyền lực", "Khe ngừng", REQUIRED_TEXT[j.constructionJoint.dowelRequired], "-", clause("cắt khe ngừng")],
    ["Khe ngừng thi công: chiều sâu cắt", "Khe ngừng", mm(j.constructionJoint.cutDepth.minMm, j.constructionJoint.cutDepth.maxMm), "mm", clause("cắt khe ngừng")],
    ["Chiều rộng tấm làn ngoài khi tiếp giáp lề đất", "B ngoài", fixed(j.outerSlabWidth, 2), "m", clause("B ngoài")],
    ["Khe dãn: chiều rộng", "Khe dãn", mm(e.widthMm.min, e.widthMm.max), "mm", clause("khe dãn")],
    ["Khe dãn: khoảng cách không nhỏ hơn", "Khe dãn", mm(e.minSpacingM.min, e.minSpacingM.max, 1), "m", `12–15 lần chiều dài tấm; ${clause("khe dãn")}`]
  ];
}

/** Kiểm tra móng của Bảng 3, Điều 5.2 mà tiêu chuẩn không lập cho mặt đường nhựa cũ. */
const OLD_BASE_ITEMS: ReadonlySet<string> = new Set(["CK móng trên", "CK móng dưới", "CK h móng dưới", "CK h_b"]);

function conclusion(r: RigidReportInput): Block[] {
  const { input, joints } = r;
  const v = r.strength.values;
  const c = r.constructive?.values ?? null;
  const fails = [v.dk1 === "fail" ? "ĐK1" : "", v.dk2 === "fail" ? "ĐK2" : "", v.dk3 === "fail" ? "ĐK3" : "", c?.constructiveOk === "fail" ? `cấu tạo (${c.failCount} mục)` : ""].filter((x) => x !== "");
  const verdict: Block =
    r.overall === "pass"
      ? { kind: "paragraph", text: "KẾT LUẬN: ĐẠT. Kết cấu thỏa mãn các điều kiện cường độ và các yêu cầu cấu tạo đã kiểm tra của TCCS 39:2022/TCĐBVN.", tone: "pass" }
      : r.overall === "fail"
        ? { kind: "paragraph", text: `KẾT LUẬN: KHÔNG ĐẠT ${fails.join(", ")}. Kết cấu phải điều chỉnh và kiểm toán lại.`, tone: "fail" }
        : { kind: "paragraph", text: `CHƯA KẾT LUẬN: cường độ ${v.strengthOk === "pass" ? "đạt" : "không đạt"}, chưa đánh giá cấu tạo do thiếu số liệu giao thông.`, tone: "fail" };
  const { slab, base } = input;
  const j = joints.values;
  const tie = `Ø${num(j.tieBar.diameterMm)} × ${num(j.tieBar.lengthMm)} @ ${num(j.tieBar.spacingMm)} mm`;
  const dowel = `Ø${mm(j.dowel.diameterMm.min, j.dowel.diameterMm.max)} × ${num(j.dowel.minLengthMm)} @ ${num(j.dowel.maxSpacingMm)} mm`;
  const structure = [
    `Tầng mặt BTXM f_r = ${entered(slab.fr, 1)} MPa, dày h_tk = ${cm(v.hDesign)} (h_c = ${cm(slab.hc)} và ${cm(v.hDesign - slab.hc)} dự phòng mài mòn), tấm ${entered(input.L, 2)} × ${entered(input.B, 2)} m.`,
    ...(hasInterlayer(base) ? ["Lớp BTN cách ly giữa tấm và móng trên (Điều 5.2.4)."] : []),
    base.type === "old-asphalt"
      ? "Đặt trực tiếp trên mặt đường nhựa cũ, giữ nguyên bề mặt như khi đo võng; cào bóc hoặc thay đổi bề mặt thì phải đo lại."
      : `Móng trên: ${BASE_TYPE_LABEL[base.type]}, dày ${cm(base.hb)}, E_b ≥ ${entered(base.Eb)} MPa${base.type === "lean-concrete" ? `, f_br ≥ ${entered(base.fbr, 1)} MPa` : ""}.`,
    ...input.subbaseLayers.map((l, i) => `Móng dưới${input.subbaseLayers.length > 1 ? ` lớp ${i + 1}` : ""}${l.material === undefined ? "" : `: ${SUBBASE_MATERIAL_LABEL[l.material].toLowerCase()}`}, dày ${cm(l.h)}, E ≥ ${entered(l.E)} MPa.`),
    ...(input.E0 === null ? [] : [`Nền đất khu vực tác dụng: E_0 ≥ ${entered(input.E0)} MPa.`]),
    `Khe co: ${j.contractionCutDepth.withDowel ? `thanh truyền lực ${dowel}` : "không bắt buộc thanh truyền lực"}; khe dọc: thanh liên kết ${tie}.`
  ];
  const notes: string[] = [];
  if (r.sweep !== null) {
    const { rows, hcMin } = r.sweep;
    const from = rows[0]?.hc;
    const to = rows[rows.length - 1]?.hc;
    if (from !== undefined && to !== undefined) {
      notes.push(
        hcMin === null
          ? `Quét h_c từ ${upTo(from * 100, 1)} đến ${cm(to)}, bước 1 cm, giữ nguyên các thông số khác: không có chiều dày nào đạt các điều kiện cường độ.`
          : same(hcMin, from)
            ? `Chiều dày h_c nhỏ nhất đạt các điều kiện cường độ không lớn hơn ${cm(hcMin)}, là cận dưới của khoảng quét (đến ${cm(to)}, bước 1 cm, giữ nguyên các thông số khác); chưa xét mỏng hơn.`
            : `Chiều dày h_c nhỏ nhất đạt các điều kiện cường độ là ${cm(hcMin)} (quét từ ${upTo(from * 100, 1)} đến ${cm(to)}, bước 1 cm, giữ nguyên các thông số khác).`
      );
    }
  }
  if (c !== null && c.warningCount > 0) notes.push(`Có ${c.warningCount} mục cấu tạo ở mức cảnh báo (mục 6), cần giải trình khi trình duyệt.`);
  const skipped = r.constructive === null || r.constructiveTraffic === null ? [] : constructiveRows(r, r.constructive.values, r.constructive.trace).filter(([, , value]) => typeof value !== "string" && value.text === CHECK_STATUS_TEXT["not-evaluated"].toUpperCase());
  const list = (rows: readonly Row[]) => rows.map(([name]) => name.charAt(0).toLowerCase() + name.slice(1)).join("; ");
  // Bảng 3 và Điều 5.2 không quy định cho mặt đường nhựa cũ: không phải thiếu số liệu.
  const outside = base.type === "old-asphalt" ? skipped.filter(([, symbol]) => OLD_BASE_ITEMS.has(symbol)) : [];
  const lacking = skipped.filter((x) => !outside.includes(x));
  if (outside.length > 0) notes.push(`Tiêu chuẩn không quy định cho mặt đường nhựa cũ, kỹ sư xác nhận theo tình trạng thực tế: ${list(outside)}.`);
  if (lacking.length > 0) notes.push(`Mục cấu tạo chưa đánh giá do thiếu số liệu: ${list(lacking)}. Cần bổ sung trước khi phát hành.`);
  notes.push(
    "N_e phụ thuộc phổ trục và thành phần xe dự báo; cập nhật khi có số liệu đếm xe, cân xe của tuyến.",
    base.type === "old-asphalt"
      ? "E_t chỉ đúng cho mặt đường cũ ở trạng thái khi đo võng; hư hỏng phát sinh sau khi đo phải được xử lý và đo lại."
      : `Mô đun đàn hồi phải được xác nhận trước khi phát hành: móng trên theo ${EB_BASIS[base.type]}; móng dưới và nền đất theo Điều 9.1, thí nghiệm hoặc TCCS 38.`,
    "Các nhận định kỹ thuật ngoài quy định của tiêu chuẩn liệt kê ở Phụ lục A."
  );
  const alerts: Block[] =
    r.trafficAlerts.length === 0
      ? []
      : [{ kind: "paragraph", text: `Số liệu quy đổi trục xe còn cảnh báo, N_e và kết luận trên chỉ có giá trị sau khi xử lý: ${r.trafficAlerts.map((w) => publicWording(w.message)).join(" ")}`, tone: "strong" }];
  return [
    verdict,
    ...alerts,
    { kind: "heading", level: 2, text: r.overall === "pass" ? "Kết cấu kiến nghị" : "Kết cấu đã kiểm toán" },
    { kind: "bullets", items: structure },
    { kind: "heading", level: 2, text: "Lưu ý" },
    { kind: "bullets", items: notes }
  ];
}

function uniqueBySymbol(entries: readonly TraceEntry[]): TraceEntry[] {
  const seen = new Set<string>();
  return entries.filter((t) => !seen.has(t.symbol) && seen.add(t.symbol));
}

/** Mọi nhận định của phương án: cảnh báo gắn cờ engineeringJudgment và dòng truy vết có nguồn gốc nhận định. */
function judgmentTable(warnings: readonly CalcWarning[], trace: readonly TraceEntry[]): TableBlock {
  const rows = [
    ...warnings.filter((w) => w.engineeringJudgment === true).map((w) => [publicWording(w.message), publicWording(w.clause ?? "")]),
    ...uniqueBySymbol(trace.filter((t) => t.basis === "engineering-judgment")).map((t) => [`${t.symbol} = ${traceValue(t)}${t.unit === "-" ? "" : ` ${t.unit}`}: ${publicWording(t.formula)}`, publicWording(t.clause)])
  ];
  return {
    kind: "table",
    head: ["STT", "Nội dung", "Điều khoản liên quan"],
    widths: [7, 68, 25],
    rows: rows.length === 0 ? [["-", "Không có.", "-"]] : rows.map(([text = "", clause = ""], i) => [{ text: String(i + 1), align: "center" }, text, clause])
  };
}

const UNIT_TEXT: Record<string, string> = { m3: "m³", m2: "m²" };
/** Tên công tác; hạng mục người dùng nhập thêm (mã "user:", quy ước của lõi) in đúng nguyên văn. */
const lineName = (l: { work: string; description: string }): string => (l.work.startsWith("user:") ? verbatim(l.description) : publicWording(l.description));

function costBlocks({ result, date, region }: NonNullable<RigidReportInput["cost"]>): Block[] {
  const money = (x: number) => num(x, { maximumFractionDigits: 0 });
  const right = (text: string, tone: Tone = "normal"): Cell => ({ text, align: "right", tone });
  return [
    { kind: "paragraph", text: `Đơn giá tổng hợp theo công tác, địa bàn ${region.trim() === "" ? "chưa ghi" : verbatim(region.trim())}, tính tại ngày ${dateText(date)}.`, tone: "normal" },
    {
      kind: "table",
      head: ["Công tác", "Đơn vị", "Khối lượng", "Đơn giá (đ)", "Thành tiền (đ)"],
      widths: [44, 9, 15, 16, 16],
      rows: [
        ...result.lines.map((l) => [
          `${lineName(l)}${l.priceStatus === "assumption" ? " (đơn giá giả định)" : l.priceStatus === "valid" ? "" : " (đơn giá ngoài thời gian hiệu lực)"}`,
          { text: UNIT_TEXT[l.unit] ?? l.unit, align: "center" as const },
          right(upTo(l.quantity, 4)),
          right(money(l.unitPrice)),
          right(money(l.amount))
        ]),
        [{ text: "Tổng cộng cho 1 m²", tone: "strong" }, "", "", "", right(money(result.total), "strong")]
      ]
    },
    ...(result.provisional ? [{ kind: "paragraph" as const, text: "Kết quả sơ bộ: có đơn giá giả định hoặc ngoài thời gian hiệu lực, chỉ dùng để so sánh phương án.", tone: "strong" as const }] : [])
  ];
}
