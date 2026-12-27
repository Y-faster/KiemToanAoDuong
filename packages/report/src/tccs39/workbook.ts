import ExcelJS from "exceljs";
import type { TraceEntry } from "@kiemtoan/pave-common";
import { CalcError } from "@kiemtoan/pave-common";
import { coefficient, loadTccs39Data, type CheckStatus, type Tccs39Data } from "@kiemtoan/tccs39";
import { dateText } from "../format.js";
import { AGGREGATE_LABEL, BASE_TYPE_LABEL, CHECK_STATUS_TEXT, ROAD_CLASS_LABEL, SHOULDER_LABEL, SUBBASE_MATERIAL_LABEL, TRAFFIC_CLASS_LABEL } from "./labels.js";
import type { RigidReportInput } from "./types.js";
import { publicWording } from "./wording.js";

/*
 * File Excel thẩm tra: tính lại toàn bộ chuỗi cường độ bằng công thức Excel thật, độc lập với lõi, và đặt cạnh kết quả lõi.
 * Sửa ô nhập (nền vàng) thì mọi công thức tính lại, kể cả đổi loại móng (mô hình 8.3 ↔ 8.4).
 *
 * Quy ước:
 * - Mỗi đại lượng có tên vùng trùng ký hiệu (h_c, E_t, σ_pr → sigma_pr) nên công thức đọc được như trong tiêu chuẩn.
 * - Chỉ dùng hàm có từ Excel 2007, không LET, XLOOKUP, IFS, TEXT (docs/plan.md, P5).
 * - Tra bảng ngoài khoảng → ô báo lỗi (#N/A), không lấy giá trị gần nhất.
 */

export interface WorkbookOptions {
  /**
   * true (mặc định): ghi sẵn kết quả lõi vào ô công thức để xem được ở nơi không tính lại (Protected View, xem trước email).
   * false: để trống, buộc chương trình mở file phải tự tính – dùng cho test đối chiếu.
   */
  cachedResults?: boolean;
}

const INPUT = "Đầu vào";
const TABLES = "Bảng tra";
const TRAFFIC = "Quy đổi N_e";
const CHECK = "Kiểm toán";
const DETAIL = "Cấu tạo";
const QUANTITY = "Khối lượng";
/** Sai lệch cho phép khi đối chiếu công thức với lõi (tiêu chí của dự án: 0,1%). */
const MATCH_TOL = 0.001;
/** Như limitState của lõi: kết luận không phụ thuộc làm tròn dấu phẩy động khi tỷ lệ sát 1. */
const EPS = "1E-9";

const FILL = {
  head: { type: "pattern", pattern: "solid", fgColor: { argb: "FFE7E7E7" } },
  input: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF6D6" } }
} as const;
const THIN = { style: "thin", color: { argb: "FF9A9A9A" } } as const;
const BORDER = { top: THIN, bottom: THIN, left: THIN, right: THIN };

type Scalar = number | string;

/** Định dạng hiển thị cho số lẻ dài; ô vẫn giữ đủ số, chỉ phần nhìn thấy được rút gọn. */
function displayFormat(value: Scalar | null): string {
  if (typeof value !== "number" || String(value).length <= 7) return "General";
  const abs = Math.abs(value);
  return abs >= 1000 ? "#,##0.0" : abs >= 0.01 ? "0.0000" : "0.000E+00";
}

class Sheet {
  readonly ws: ExcelJS.Worksheet;
  row = 1;
  constructor(
    private readonly wb: ExcelJS.Workbook,
    readonly name: string,
    widths: readonly number[],
    private readonly cached: boolean
  ) {
    this.ws = wb.addWorksheet(name, { pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    widths.forEach((w, i) => (this.ws.getColumn(i + 1).width = w));
  }
  title(text: string, note?: string): void {
    this.ws.getCell(this.row, 1).value = text;
    this.ws.getCell(this.row, 1).font = { name: "Times New Roman", size: 14, bold: true };
    this.row++;
    if (note !== undefined) this.note(note);
    this.row++;
  }
  note(text: string): void {
    const c = this.ws.getCell(this.row, 1);
    c.value = text;
    c.font = { name: "Times New Roman", size: 11, italic: true };
    this.row++;
  }
  section(text: string): void {
    const c = this.ws.getCell(this.row, 1);
    c.value = text;
    c.font = { name: "Times New Roman", size: 12, bold: true };
    this.row++;
  }
  head(cells: readonly string[]): void {
    cells.forEach((text, i) => {
      const c = this.cell(this.row, i + 1, text);
      c.font = { name: "Times New Roman", size: 11, bold: true };
      c.fill = FILL.head;
      c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    });
    this.row++;
  }
  cell(row: number, col: number, value: Scalar | null, name?: string): ExcelJS.Cell {
    const c = this.ws.getCell(row, col);
    c.value = value;
    this.style(c, name);
    c.numFmt = displayFormat(value);
    // Ký hiệu, đơn vị, kết luận ngắn: canh giữa cho dễ đọc.
    if (typeof value === "string" && value.length <= 12 && col > 1 && (this.ws.getColumn(col).width ?? 0) < 20) c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    return c;
  }
  formula(row: number, col: number, formula: string, result: Scalar | null, name?: string): ExcelJS.Cell {
    const c = this.ws.getCell(row, col);
    c.value = this.cached && result !== null ? { formula, result, date1904: false } : { formula, date1904: false };
    this.style(c, name);
    c.numFmt = displayFormat(result);
    if (typeof result === "string") c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    return c;
  }
  input(row: number, col: number, value: Scalar | null, name?: string): ExcelJS.Cell {
    const c = this.cell(row, col, value, name);
    c.fill = FILL.input;
    return c;
  }
  private style(c: ExcelJS.Cell, name: string | undefined): void {
    c.font = { name: "Times New Roman", size: 11 };
    c.border = BORDER;
    c.alignment = { vertical: "middle", wrapText: true };
    if (name !== undefined) this.wb.definedNames.add(this.ref(c.address, c.address), name);
  }
  /** Tham chiếu tuyệt đối có tên sheet: 'Bảng tra'!$A$5:$A$9. */
  ref(from: string, to: string): string {
    const abs = (a: string) => a.replace(/^([A-Z]+)(\d+)$/, "$$$1$$$2");
    return from === to ? `'${this.name}'!${abs(from)}` : `'${this.name}'!${abs(from)}:${abs(to)}`;
  }
  defineRange(name: string, col: string, from: number, to: number): void {
    this.wb.definedNames.add(this.ref(`${col}${from}`, `${col}${to}`), name);
  }
}

const passText = (v: "pass" | "fail" | "not-required"): string => (v === "pass" ? "ĐẠT" : v === "fail" ? "KHÔNG ĐẠT" : "KHÔNG YÊU CẦU");

export function buildRigidWorkbook(r: RigidReportInput, options: WorkbookOptions = {}, data: Tccs39Data = loadTccs39Data()): ExcelJS.Workbook {
  const cached = options.cachedResults ?? true;
  const wb = new ExcelJS.Workbook();
  wb.creator = "KiemToanAoDuong";
  // Excel tính lại toàn bộ khi mở, không tin kết quả ghi sẵn.
  wb.calcProperties.fullCalcOnLoad = true;
  const sheets = {
    input: new Sheet(wb, INPUT, [38, 14, 24, 11, 48], cached),
    traffic: r.traffic === null ? null : new Sheet(wb, TRAFFIC, [44, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14], cached),
    check: new Sheet(wb, CHECK, [40, 11, 18, 11, 46, 22, 18, 13], cached),
    detail: new Sheet(wb, DETAIL, [40, 13, 13, 13, 18, 18, 10, 48], cached),
    quantity: new Sheet(wb, QUANTITY, [52, 10, 14, 16, 16, 60], cached),
    tables: new Sheet(wb, TABLES, [34, 16, 16, 16, 40], cached)
  };
  tablesSheet(sheets.tables, data);
  inputSheet(sheets.input, r, data);
  if (sheets.traffic !== null && r.traffic !== null) trafficSheet(sheets.traffic, r.traffic);
  checkSheet(sheets.check, r);
  detailSheet(sheets.detail, r, data);
  quantitySheet(sheets.quantity, r);
  for (const ws of wb.worksheets) {
    ws.headerFooter.oddFooter = "&C&9Trang &P/&N";
    ws.views = [{ showGridLines: false }];
  }
  return wb;
}

// --- Bảng tra --------------------------------------------------------------------------------------

function tablesSheet(s: Sheet, data: Tccs39Data): void {
  s.title("BẢNG TRA VÀ HỆ SỐ TCCS 39:2022/TCĐBVN", "Trích từ bảng tra của phần mềm, chỉ gồm các giá trị file này dùng để tính lại.");
  const pairs = (title: string, head: string, rows: ReadonlyArray<readonly [string, number]>, name: string, source: string) => {
    s.section(title);
    s.head([head, "Giá trị", "", "", "Căn cứ"]);
    const from = s.row;
    for (const [k, value] of rows) {
      s.cell(s.row, 1, k);
      s.cell(s.row, 2, value);
      s.cell(s.row, 5, source);
      s.row++;
    }
    s.defineRange(`${name}_khoa`, "A", from, s.row - 1);
    s.defineRange(`${name}_giatri`, "B", from, s.row - 1);
    s.row++;
  };
  const kr = coefficient(data, "kr");
  const kc = coefficient(data, "kc");
  pairs("Hệ số k_r theo loại lề", "Loại lề", entries(SHOULDER_LABEL).map(([k, label]) => [label, kr.cases[k]]), "bang_kr", kr.source);
  pairs("Hệ số k_c theo cấp đường", "Cấp đường", entries(ROAD_CLASS_LABEL).map(([k, label]) => [label, kc.cases[k]]), "bang_kc", kc.source);
  pairs("Hệ số giãn nở nhiệt α_c (1/°C)", "Cốt liệu", data.thermalExpansion.records.map((x) => [AGGREGATE_LABEL[x.aggregate], x.alphaC]), "bang_alpha", "Bảng 10");

  s.section("Mô đun đàn hồi E_c theo f_r (nội suy tuyến tính là nhận định kỹ thuật)");
  s.head(["f_r (MPa)", "E_c (MPa)", "", "", "Căn cứ"]);
  const from = s.row;
  for (const x of [...data.concreteModulus.records].sort((a, b) => a.frMPa - b.frMPa)) {
    s.cell(s.row, 1, x.frMPa);
    s.cell(s.row, 2, x.EcMPa);
    s.cell(s.row, 5, "Bảng 11, Điều 9.5");
    s.row++;
  }
  s.defineRange("bang11_fr", "A", from, s.row - 1);
  s.defineRange("bang11_Ec", "B", from, s.row - 1);
  s.row++;

  s.section("Quy mô giao thông theo N_e");
  s.head(["Quy mô", "N_e đến", "", "", "Căn cứ"]);
  for (const x of data.trafficClasses.records) {
    s.cell(s.row, 1, TRAFFIC_CLASS_LABEL[x.key], `quymo_${x.key.replace("-", "_")}`);
    s.cell(s.row, 2, x.NeMax ?? "không giới hạn", x.NeMax === null ? undefined : `Ne_max_${x.key.replace("-", "_")}`);
    s.cell(s.row, 5, x.source);
    s.row++;
  }
  s.row++;

  s.section("Hệ số hồi quy k_t, BT (24)");
  s.head(["Bộ hệ số", "a_t", "b_t", "c_t", "Căn cứ"]);
  const kt = coefficient(data, "ktRegression");
  kt.sets.forEach((x, i) => {
    s.cell(s.row, 1, `Bộ ${i + 1}`);
    s.cell(s.row, 2, x.at, `a_t_${i + 1}_`);
    s.cell(s.row, 3, x.bt, `b_t_${i + 1}_`);
    s.cell(s.row, 4, x.ct, `c_t_${i + 1}_`);
    s.cell(s.row, 5, kt.source);
    s.row++;
  });
  s.row++;

  s.section("Hệ số khác");
  s.head(["Hệ số", "Giá trị", "Đơn vị", "", "Căn cứ"]);
  const lambda = coefficient(data, "lambda");
  const Ps = coefficient(data, "Ps");
  const m = coefficient(data, "axleEquivalenceExponent");
  const kn = coefficient(data, "knWithAsphaltInterlayer");
  const wear = coefficient(data, "abrasionAllowance");
  const rows: ReadonlyArray<readonly [string, number, string, string, string]> = [
    ["Trục tiêu chuẩn", Ps.value, "kN", Ps.source, "P_tc"],
    ["Số mũ quy đổi trục", m.value, "-", m.source, "m_quydoi"],
    ["λ của tấm BTXM", lambda.cases.slab, "-", lambda.source, "lambda_tam"],
    ["λ của móng bê tông nghèo", lambda.cases["lean-concrete-base"], "-", lambda.source, "lambda_mong"],
    ["k_n khi có lớp BTN cách ly", kn.value, "MPa/m", kn.source, "k_n_BTN"],
    ["Dự phòng mài mòn", wear.value, "m", wear.source, "h_maimon"]
  ];
  for (const [label, value, unit, source, name] of rows) {
    s.cell(s.row, 1, label);
    s.cell(s.row, 2, value, name);
    s.cell(s.row, 3, unit);
    s.cell(s.row, 5, source);
    s.row++;
  }
}

function entries<K extends string, V>(o: Readonly<Record<K, V>>): Array<[K, V]> {
  const out: Array<[K, V]> = [];
  for (const k in o) out.push([k, o[k]]);
  return out;
}

// --- Đầu vào ----------------------------------------------------------------------------------------

/** Số hàng lớp móng dưới luôn chừa sẵn, để người thẩm tra thêm lớp mà không phải sửa công thức. */
const MIN_LAYER_ROWS = 4;
const YES = "Có";
const NO = "Không";

function inputSheet(s: Sheet, r: RigidReportInput, data: Tccs39Data): void {
  const { header: h, input } = r;
  const { slab, base } = input;
  s.title("FILE THẨM TRA KIỂM TOÁN ÁO ĐƯỜNG CỨNG THEO TCCS 39:2022/TCĐBVN", "Ô nền vàng là số nhập, sửa được. Các sheet còn lại tính bằng công thức từ những ô này.");
  const info: ReadonlyArray<readonly [string, string]> = [
    ["Dự án", h.projectName],
    ["Hạng mục / Lý trình", [h.segmentName, h.chainage].filter((x) => x !== "").join(", ")],
    ["Phương án", h.alternativeName],
    ["Ngày lập / Phiên bản", [dateText(h.documentDate), h.revision].filter((x) => x !== "").join(" / ")],
    ["Lõi tính", r.engine.coreVersion]
  ];
  for (const [k, value] of info) {
    s.cell(s.row, 1, k);
    s.ws.mergeCells(s.row, 2, s.row, 5);
    s.cell(s.row, 2, value).alignment = { horizontal: "left", vertical: "middle", wrapText: true };
    s.row++;
  }
  s.row++;
  s.head(["Thông số", "Ký hiệu", "Giá trị", "Đơn vị", "Căn cứ / Ghi chú"]);
  const list = (values: readonly string[]) => ({ type: "list" as const, allowBlank: true, formulae: [`"${values.join(",")}"`] });
  const put = (label: string, symbol: string, value: Scalar | null, unit: string, note: string, name: string, options?: { list?: readonly string[]; range?: string }) => {
    s.cell(s.row, 1, label);
    s.cell(s.row, 2, symbol);
    const c = s.input(s.row, 3, value, name);
    if (options?.list !== undefined) c.dataValidation = list(options.list);
    if (options?.range !== undefined) c.dataValidation = { type: "list", allowBlank: false, formulae: [options.range] };
    s.cell(s.row, 4, unit);
    s.cell(s.row, 5, note);
    s.row++;
  };
  put("Cấp đường", "-", ROAD_CLASS_LABEL[input.roadClass], "-", "Hồ sơ thiết kế", "cap_duong", { range: "bang_kc_khoa" });
  put("Hệ số độ tin cậy", "γ_r", input.gammaR, "-", "Bảng 9", "gamma_r");
  if (r.traffic === null) {
    put("Số trục tiêu chuẩn tích lũy", "N_e", input.Ne, "lần/làn", "Nhập trực tiếp", "N_e");
  } else {
    s.cell(s.row, 1, "Số trục tiêu chuẩn tích lũy");
    s.cell(s.row, 2, "N_e");
    s.formula(s.row, 3, "N_e_quydoi", input.Ne, "N_e");
    s.cell(s.row, 4, "lần/làn");
    s.cell(s.row, 5, `Từ sheet ${TRAFFIC}`);
    s.row++;
  }
  put("Tải trọng trục tiêu chuẩn", "P_s", input.Ps ?? coefficient(data, "Ps").value, "kN", "Điều 8.2.6", "P_s");
  put("Tải trọng trục nặng nhất", "P_m", input.Pm, "kN", "Điều 8.2.7", "P_m");
  put("Gradien nhiệt độ lớn nhất", "T_g", input.Tg, "°C/m", "Điều 8.2.8 (chia 100 ra °C/cm)", "T_g");
  put("Chiều dài tấm", "L", input.L, "m", "Điều 5.1.1", "L_tam");
  put("Chiều rộng tấm", "B", input.B, "m", "Điều 5.1.1", "B_tam");
  put("Loại lề", "-", SHOULDER_LABEL[input.shoulder], "-", "Điều 8.3.1", "loai_le", { range: "bang_kr_khoa" });
  put("Chiều dày tính toán của tấm", "h_c", slab.hc, "m", "Kiểm toán lặp", "h_c");
  put("Cường độ kéo uốn BTXM", "f_r", slab.fr, "MPa", "Điều 8.2.3", "f_r");
  put("E_c thí nghiệm (nếu có)", "E_c,tn", slab.EcTest, "MPa", "Để trống: tra Bảng 11", "E_c_thinghiem");
  put("Hệ số Poisson BTXM", "μ_c", slab.muC, "-", "Điều 8.3.2", "mu_c");
  put("Loại cốt liệu", "-", AGGREGATE_LABEL[slab.aggregate], "-", "Bảng 10", "cot_lieu", { range: "bang_alpha_khoa" });
  put("α_c nhập thay bảng (nếu có)", "α_c", slab.alphaCOverride ?? null, "1/°C", "Để trống: tra Bảng 10", "alpha_c_nhap");
  put("Loại móng trên", "-", BASE_TYPE_LABEL[base.type], "-", "Móng hạt: mô hình 8.3; còn lại: mô hình 8.4", "loai_mong", { list: Object.values(BASE_TYPE_LABEL) });
  put("Chiều dày móng trên", "h_b", base.hb, "m", "Điều 5.2.2", "h_b");
  put("Mô đun đàn hồi móng trên", "E_b", base.Eb, "MPa", "Thí nghiệm hoặc TCCS 38", "E_b");
  put("Hệ số Poisson móng trên", "μ_b", base.type === "granular" ? null : base.muB, "-", "Chỉ dùng cho mô hình 8.4", "mu_b");
  put("Lớp BTN cách ly", "-", base.type !== "granular" && base.asphaltInterlayer ? YES : NO, "-", "Điều 8.4.5; không áp dụng khi móng trên là BTN", "btn_cachly", { list: [YES, NO] });
  put("Cường độ kéo uốn móng BT nghèo", "f_br", base.type === "lean-concrete" ? base.fbr : null, "MPa", "Chỉ dùng cho ĐK3", "f_br");
  put("Mô đun đàn hồi nền đất", "E_0", input.E0, "MPa", "TCCS 38, khảo sát", "E_0");
  s.row++;
  s.section("Các lớp móng dưới, từ trên xuống");
  s.head(["Lớp", "h (m)", "E (MPa)", "", "Vật liệu"]);
  const from = s.row;
  for (let i = 0; i < Math.max(MIN_LAYER_ROWS, input.subbaseLayers.length); i++) {
    const l = input.subbaseLayers[i];
    s.cell(s.row, 1, `Lớp ${i + 1}`);
    s.input(s.row, 2, l?.h ?? null);
    s.input(s.row, 3, l?.E ?? null);
    s.cell(s.row, 5, l?.material === undefined ? "" : SUBBASE_MATERIAL_LABEL[l.material]);
    s.row++;
  }
  s.defineRange("h_lop", "B", from, s.row - 1);
  s.defineRange("E_lop", "C", from, s.row - 1);
}

// --- Quy đổi N_e --------------------------------------------------------------------------------------

function trafficSheet(s: Sheet, { input: t, result, sourceNote }: NonNullable<RigidReportInput["traffic"]>): void {
  const v = result.values;
  s.title("QUY ĐỔI TẢI TRỌNG TRỤC RA N_e (PHỤ LỤC A)", sourceNote.trim() === "" ? "Chưa ghi nguồn số liệu trục xe." : `Nguồn số liệu: ${sourceNote.trim()}`);
  s.head(["Thông số", "Ký hiệu", "Giá trị", "Đơn vị"]);
  const put = (label: string, symbol: string, value: number, unit: string, name: string) => {
    s.cell(s.row, 1, label);
    s.cell(s.row, 2, symbol);
    s.input(s.row, 3, value, name);
    s.cell(s.row, 4, unit);
    s.row++;
  };
  put("Lưu lượng xe nặng 2 chiều, năm đầu", "ADTT", t.ADTT, "xe/ng.đ", "ADTT_");
  put("Thời hạn phục vụ", "t", t.designLife, "năm", "t_phucvu");
  put("Suất tăng trưởng", "g_r", t.gr, "-", "g_r");
  put("Hệ số phân chiều", "k_ch", t.kch, "-", "k_ch");
  put("Hệ số phân phối làn", "f_L", t.fL, "-", "f_L");
  put("Hệ số phân bố ngang", "η", t.eta, "-", "eta");
  s.row++;

  let nPer: string;
  let kMean: string;
  let maxAxle: string;
  if (t.axleSource === "axle-spectrum") {
    s.head(["Nhóm trục", "p_i", "P_i (kN)", "k_pi", "k_pi·p_i"]);
    const from = s.row;
    v.axleSpectrum.forEach((g, i) => {
      s.cell(s.row, 1, `Nhóm ${i + 1}`);
      s.input(s.row, 2, g.p);
      s.input(s.row, 3, g.P);
      s.formula(s.row, 4, `(C${s.row}/P_tc)^m_quydoi`, g.kp);
      s.formula(s.row, 5, `D${s.row}*B${s.row}`, g.kpTimesP);
      s.row++;
    });
    const to = s.row - 1;
    s.cell(s.row, 1, "Tổng tỷ lệ (phải bằng 1)");
    s.formula(s.row, 2, `SUM(B${from}:B${to})`, v.sumP);
    s.row += 2;
    kMean = `SUM(E${from}:E${to})`;
    maxAxle = `MAX(C${from}:C${to})`;
    nPer = "n_3000_nhap";
  } else {
    const FIRST = 6; // cột F: trục 1
    const count = Math.max(...v.vehicleMix.map((x) => x.axles.length));
    const lastCol = s.ws.getColumn(FIRST + count - 1).letter;
    s.head(["Loại xe", "q_j", "n_j", "K_j", "q_j·K_j", ...Array.from({ length: count }, (_, i) => `Trục ${i + 1} (kN)`)]);
    const from = s.row;
    for (const x of v.vehicleMix) {
      const range = `F${s.row}:${lastCol}${s.row}`;
      s.cell(s.row, 1, x.name);
      s.input(s.row, 2, x.q);
      s.formula(s.row, 3, `COUNT(${range})`, x.nAxles);
      s.formula(s.row, 4, `SUMPRODUCT((${range}/P_tc)^m_quydoi)`, x.K);
      s.formula(s.row, 5, `B${s.row}*D${s.row}`, x.q * x.K);
      for (let i = 0; i < count; i++) s.input(s.row, FIRST + i, x.axles[i] ?? null);
      s.row++;
    }
    const to = s.row - 1;
    s.cell(s.row, 1, "Tổng tỷ lệ (phải bằng 1)");
    s.formula(s.row, 2, `SUM(B${from}:B${to})`, v.sumQ);
    s.row += 2;
    nPer = `SUMPRODUCT(B${from}:B${to},C${from}:C${to})`;
    kMean = `SUM(E${from}:E${to})/n_3000`;
    maxAxle = `MAX(F${from}:${lastCol}${to})`;
  }
  s.head(["Kết quả", "Ký hiệu", "Giá trị", "Đơn vị", "Công thức", "Lõi tính", "Sai lệch"]);
  const from = s.row;
  const line = (label: string, symbol: string, formula: string, value: number, unit: string, note: string, name: string) => {
    s.cell(s.row, 1, label);
    s.cell(s.row, 2, symbol);
    s.formula(s.row, 3, formula, value, name);
    s.cell(s.row, 4, unit);
    s.cell(s.row, 5, note);
    s.cell(s.row, 6, value);
    s.formula(s.row, 7, deviation(s.row, "C", "F"), 0).numFmt = "0.000%";
    s.row++;
  };
  line("Số xe nặng/ngày trên làn thiết kế", "ADTT_làn", "ADTT_*k_ch*f_L", v.ADTTlane, "xe/ng.làn", "Điều A.2", "ADTT_lan");
  if (t.axleSource === "axle-spectrum") {
    s.cell(s.row, 1, "Số trục đơn bình quân 1 xe nặng (nhập)");
    s.cell(s.row, 2, "n/3000");
    s.input(s.row, 3, v.nPer3000Used, "n_3000_nhap");
    s.row++;
  }
  line("Số trục đơn bình quân 1 xe nặng", "n/3000", nPer, v.nPer3000Used, "trục/xe", "BT (A.2)", "n_3000");
  line("Hệ số quy đổi bình quân 1 trục", "Σk_pi·p_i", kMean, v.kMeanUsed, "-", "BT (A.1)", "k_binhquan");
  line("Trục đơn nặng nhất", "P_max", maxAxle, v.maxAxleLoad, "kN", "Điều A.5", "P_max_photruc");
  line("Số trục tiêu chuẩn/ngày, năm đầu", "N_s1", "ADTT_lan*n_3000*k_binhquan", v.Ns1, "trục/ng.làn", "BT (A.2)", "N_s1_");
  line("Số trục tiêu chuẩn tích lũy", "N_e", "IF(g_r=0,N_s1_*365*t_phucvu*eta,N_s1_*((1+g_r)^t_phucvu-1)*365/g_r*eta)", v.Ne, "lần/làn", "BT (A.3)", "N_e_quydoi");
  s.defineRange("sailech_Ne", "G", from, s.row - 1);
}

/** Sai lệch tương đối so với lõi; lõi bằng 0 thì lấy sai lệch tuyệt đối; hàng không áp dụng thì để trống. */
const deviation = (row: number, value: string, core: string): string =>
  `IF(AND(ISNUMBER(${value}${row}),ISNUMBER(${core}${row})),IF(${core}${row}=0,ABS(${value}${row}),ABS(${value}${row}/${core}${row}-1)),IF(${value}${row}=${core}${row},0,1))`;

// --- Kiểm toán ------------------------------------------------------------------------------------------

function checkSheet(s: Sheet, r: RigidReportInput): void {
  const { input, strength } = r;
  const v = strength.values;
  const two = v.model === "8.4";
  const lean = input.base.type === "lean-concrete";
  const NA = "-";
  const trace = (symbol: string): TraceEntry | undefined => strength.trace.find((e) => e.symbol === symbol);
  const from: number[] = [];

  s.title("KIỂM TOÁN CƯỜNG ĐỘ: CÔNG THỨC TÍNH LẠI VÀ ĐỐI CHIẾU VỚI LÕI");
  const summaryRow = s.row;
  s.row += 2;
  s.head(["Đại lượng", "Ký hiệu", "Giá trị", "Đơn vị", "Công thức theo tiêu chuẩn", "Căn cứ", "Lõi tính", "Sai lệch"]);
  const line = (label: string, symbol: string, formula: string, value: Scalar, unit: string, name: string, text?: { formula: string; clause: string }) => {
    const t = trace(symbol);
    s.cell(s.row, 1, label);
    s.cell(s.row, 2, symbol);
    s.formula(s.row, 3, formula, value, name);
    s.cell(s.row, 4, unit);
    s.cell(s.row, 5, text?.formula ?? (t === undefined ? "" : publicWording(t.formula)));
    s.cell(s.row, 6, text?.clause ?? (t === undefined ? "" : publicWording(t.clause)));
    s.cell(s.row, 7, value);
    s.formula(s.row, 8, deviation(s.row, "C", "G"), 0).numFmt = "0.000%";
    from.push(s.row);
    s.row++;
  };
  const only84 = (f: string): string => `IF(mo_hinh="8.4",${f},"${NA}")`;
  const granular = BASE_TYPE_LABEL.granular;
  const leanLabel = BASE_TYPE_LABEL["lean-concrete"];
  const asphaltLabel = BASE_TYPE_LABEL.asphalt;

  s.section("Giao thông, vật liệu, nền tương đương");
  line(
    "Quy mô giao thông",
    "quy mô",
    "IF(N_e<Ne_max_light,quymo_light,IF(N_e<=Ne_max_medium,quymo_medium,IF(N_e<=Ne_max_heavy,quymo_heavy,IF(N_e<=Ne_max_very_heavy,quymo_very_heavy,quymo_extreme))))",
    TRAFFIC_CLASS_LABEL[v.trafficClass],
    "-",
    "quy_mo"
  );
  line("Mô hình tính", "mô hình", `IF(loai_mong="${granular}","8.3","8.4")`, v.model, "-", "mo_hinh", { formula: "Móng hạt: tấm 1 lớp; móng có chất liên kết: 2 lớp tách rời", clause: "Điều 8.2.1" });
  // Bảng 11: đúng cột thì lấy cột, giữa hai cột thì nội suy; ngoài bảng → #N/A hoặc #REF!.
  const i = "MATCH(f_r,bang11_fr,1)";
  line(
    "Mô đun đàn hồi BTXM",
    "E_c",
    `IF(E_c_thinghiem<>"",E_c_thinghiem,IF(INDEX(bang11_fr,${i})=f_r,INDEX(bang11_Ec,${i}),INDEX(bang11_Ec,${i})+(f_r-INDEX(bang11_fr,${i}))/(INDEX(bang11_fr,${i}+1)-INDEX(bang11_fr,${i}))*(INDEX(bang11_Ec,${i}+1)-INDEX(bang11_Ec,${i}))))`,
    v.Ec,
    "MPa",
    "E_c"
  );
  line("Hệ số giãn nở nhiệt", "α_c", `IF(alpha_c_nhap<>"",alpha_c_nhap,INDEX(bang_alpha_giatri,MATCH(cot_lieu,bang_alpha_khoa,0)))`, v.alphaC, "1/°C", "alpha_c");
  line("Tổng chiều dày lớp hạt", "h_x", `SUM(h_lop)+IF(mo_hinh="8.3",h_b,0)`, v.hx, "m", "h_x");
  line("Mô đun bình quân lớp hạt", "E_x", `IF(h_x=0,"${NA}",(SUMPRODUCT(h_lop*h_lop*E_lop)+IF(mo_hinh="8.3",h_b^2*E_b,0))/(SUMSQ(h_lop)+IF(mo_hinh="8.3",h_b^2,0)))`, v.Ex ?? NA, "MPa", "E_x", {
    formula: "Σh_i²E_i / Σh_i²",
    clause: "BT (13)"
  });
  line("Số mũ quy đổi", "α", `IF(h_x=0,"${NA}",0.86+0.26*LN(h_x))`, v.alpha ?? NA, "-", "alpha_x", { formula: "0,86 + 0,26·ln h_x", clause: "BT (14)" });
  line("Mô đun tương đương của móng và nền", "E_t", "IF(h_x=0,E_0,(E_x/E_0)^alpha_x*E_0)", v.Et, "MPa", "E_t");

  s.section("Ứng suất do tải trọng");
  line("Độ cứng uốn tấm", "D_c", "E_c*h_c^3/(12*(1-mu_c^2))", v.Dc, "MN.m", "D_c");
  line("Độ cứng uốn móng trên", "D_b", only84("E_b*h_b^3/(12*(1-mu_b^2))"), two ? v.Db : NA, "MN.m", "D_b", { formula: "E_b·h_b³/[12(1−μ_b²)]", clause: "BT (25)" });
  line("Bán kính độ cứng tương đối", two ? "r_g" : "r", `IF(mo_hinh="8.4",1.21*((D_c+D_b)/E_t)^(1/3),1.21*(D_c/E_t)^(1/3))`, v.r, "m", "r_g");
  line("Hệ số khe nối, lề", "k_r", "INDEX(bang_kr_giatri,MATCH(loai_le,bang_kr_khoa,0))", v.kr, "-", "k_r");
  line("Hệ số tổng hợp", "k_c", "INDEX(bang_kc_giatri,MATCH(cap_duong,bang_kc_khoa,0))", v.kc, "-", "k_c");
  line("Hệ số mỏi", "k_f", "N_e^lambda_tam", v.kf, "-", "k_f");
  const load = (P: string) => `IF(mo_hinh="8.4",1.45E-3/(1+D_b/D_c)*r_g^0.65/h_c^2*${P}^0.94,1.47E-3*r_g^0.7/h_c^2*${P}^0.94)`;
  line("Ứng suất do trục P_s", "σ_ps", load("P_s"), v.sigmaPs, "MPa", "sigma_ps");
  line("Ứng suất mỏi do tải trọng", "σ_pr", "k_r*k_f*k_c*sigma_ps", v.sigmaPr, "MPa", "sigma_pr");
  line("Ứng suất do trục P_m", "σ_pm", load("P_m"), v.sigmaPm, "MPa", "sigma_pm");
  line("Ứng suất tải trọng lớn nhất", "σ_pmax", "k_r*k_c*sigma_pm", v.sigmaPmax, "MPa", "sigma_pmax");

  s.section("Ứng suất nhiệt");
  line("Độ cứng tiếp xúc giữa hai lớp", "k_n", only84(`IF(AND(btn_cachly="${YES}",loai_mong<>"${asphaltLabel}"),k_n_BTN,0.5/(h_c/E_c+h_b/E_b))`), two ? v.kn : NA, "MPa/m", "k_n", { formula: "½·(h_c/E_c + h_b/E_b)⁻¹; có lớp BTN cách ly thì theo Điều 8.4.5", clause: "BT (28)" });
  line("Tham số độ cứng tiếp xúc", "r_β", only84("(D_c*D_b/((D_c+D_b)*k_n))^0.25"), two ? v.rBeta : NA, "m", "r_beta", { formula: "[D_c·D_b/((D_c+D_b)·k_n)]^(1/4)", clause: "BT (28)" });
  line("Hệ số kết cấu tấm 2 lớp", "ζ", `IF(mo_hinh="8.4",-((k_n*r_g^4-D_c)*r_beta^3)/((k_n*r_beta^4-D_c)*r_g^3),0)`, v.zeta, "-", "zeta_", { formula: "−[(k_n·r_g⁴−D_c)·r_β³]/[(k_n·r_β⁴−D_c)·r_g³]; mô hình 8.3 lấy 0", clause: "BT (28)" });
  line("Tỷ số L/(3r)", "t", "L_tam/(3*r_g)", v.t, "-", "t_nhiet");
  line("Hệ số uốn vồng", "C_L", "1-1/(1+zeta_)*(SINH(t_nhiet)*COS(t_nhiet)+COSH(t_nhiet)*SIN(t_nhiet))/(COS(t_nhiet)*SIN(t_nhiet)+SINH(t_nhiet)*COSH(t_nhiet))", v.CL, "-", "C_L");
  line("Hệ số ứng suất nhiệt", "B_L", "1.77*EXP(-4.48*h_c)*C_L-0.131*(1-C_L)", v.BL, "-", "B_L");
  line("Ứng suất nhiệt lớn nhất", "σ_tmax", "alpha_c*h_c*E_c*T_g/2*B_L", v.sigmaTmax, "MPa", "sigma_tmax");
  const set = (k: number) => `(a_t_${k}_*(sigma_tmax/f_r)^b_t_${k}_-c_t_${k}_)`;
  line("Hệ số mỏi nhiệt", "k_t", `IF(sigma_tmax<=0,0,MAX(0,f_r/sigma_tmax*MAX(${set(1)},${set(2)})))`, v.kt, "-", "k_t");
  line("Ứng suất nhiệt mỏi", "σ_tr", "k_t*sigma_tmax", v.sigmaTr, "MPa", "sigma_tr");

  s.section("Điều kiện giới hạn");
  const dk = (n: 1 | 2 | 3, formula: string, resistance: string, stress: number | null, ratio: number | null, verdict: "pass" | "fail" | "not-required", text?: { formula: string; clause: string }) => {
    const wrap = (f: string, otherwise = NA) => (n === 3 ? `IF(loai_mong="${leanLabel}",${f},"${otherwise}")` : f);
    line(`ĐK${n}: vế trái`, `ĐK${n}`, wrap(formula), stress ?? NA, "MPa", `DK${n}_ungsuat`, text);
    line(`ĐK${n}: tỷ lệ sử dụng`, "", wrap(`DK${n}_ungsuat/${resistance}`), ratio ?? NA, "-", `DK${n}_tyle`, { formula: "Vế trái / cường độ", clause: "" });
    s.ws.getCell(s.row - 1, 3).numFmt = "0.0%";
    s.ws.getCell(s.row - 1, 7).numFmt = "0.0%";
    line(`ĐK${n}: kết quả`, "", wrap(`IF(DK${n}_tyle<=1+${EPS},"ĐẠT","KHÔNG ĐẠT")`, "KHÔNG YÊU CẦU"), passText(verdict), "-", `DK${n}_ketqua`, { formula: "", clause: "" });
    s.ws.getCell(s.row - 1, 3).font = { name: "Times New Roman", size: 11, bold: true };
  };
  dk(1, "gamma_r*(sigma_pr+sigma_tr)", "f_r", v.dk1Stress, v.dk1Ratio, v.dk1);
  dk(2, "gamma_r*(sigma_pmax+MAX(sigma_tmax,0))", "f_r", v.dk2Stress, v.dk2Ratio, v.dk2);
  line("Hệ số mỏi của móng", "k_f,b", `IF(loai_mong="${leanLabel}",N_e^lambda_mong,"${NA}")`, v.kfBase ?? NA, "-", "k_f_mong", { formula: "N_e^λ với λ của móng bê tông nghèo", clause: "BT (16)" });
  line("Ứng suất trong móng do P_s", "σ_bps", `IF(loai_mong="${leanLabel}",1.41E-3/(1+D_c/D_b)*r_g^0.68/h_b^2*P_s^0.94,"${NA}")`, v.sigmaBps ?? NA, "MPa", "sigma_bps", { formula: "1,41·10⁻³/(1+D_c/D_b)·r_g^0,68·h_b⁻²·P_s^0,94", clause: "BT (27)" });
  dk(3, "gamma_r*k_f_mong*k_c*sigma_bps", "f_br", v.dk3Stress, v.dk3Ratio, v.dk3, { formula: "γ_r·k_f·k_c·σ_bps ≤ f_br", clause: "BT (26), (8)" });
  if (lean !== (v.dk3 !== "not-required")) throw new CalcError("INVALID_INPUT", "Kết quả ĐK3 không khớp loại móng của đầu vào");
  line("KẾT LUẬN CƯỜNG ĐỘ", "KL", `IF(OR(DK1_ketqua="KHÔNG ĐẠT",DK2_ketqua="KHÔNG ĐẠT",DK3_ketqua="KHÔNG ĐẠT"),"KHÔNG ĐẠT","ĐẠT")`, passText(v.strengthOk), "-", "ket_luan_cuongdo", { formula: "", clause: "Điều 8.2.2" });
  s.ws.getCell(s.row - 1, 3).font = { name: "Times New Roman", size: 11, bold: true };
  line("Chiều dày thiết kế", "h_tk", "h_c+h_maimon", v.hDesign, "m", "h_tk", { formula: "h_c + dự phòng mài mòn", clause: "Điều 4.1.2" });

  const first = from[0] ?? s.row;
  s.defineRange("sailech_kiemtoan", "H", first, s.row - 1);
  s.cell(summaryRow, 1, "Đối chiếu công thức với lõi");
  const worst = r.traffic === null ? "MAX(sailech_kiemtoan)" : "MAX(sailech_kiemtoan,sailech_Ne)";
  s.formula(summaryRow, 2, worst, 0, "sailech_max").numFmt = "0.000%";
  s.formula(summaryRow, 3, `IF(sailech_max<=${MATCH_TOL},"KHỚP","KHÁC LÕI")`, "KHỚP", "doi_chieu");
  s.ws.mergeCells(summaryRow, 4, summaryRow, 8);
  s.cell(summaryRow, 4, "Sai lệch lớn nhất, cho phép 0,1%. Khi sửa số nhập, cột Lõi tính vẫn là kết quả của số liệu gốc nên sẽ báo KHÁC LÕI.");
}

// --- Cấu tạo ---------------------------------------------------------------------------------------------

function detailSheet(s: Sheet, r: RigidReportInput, data: Tccs39Data): void {
  const { input } = r;
  s.title("KIỂM TRA CẤU TẠO VÀ KHE NỐI", "Mục có giới hạn bằng số kiểm tra lại bằng công thức; mục tra bảng theo điều kiện ghi kết quả của lõi.");
  if (r.constructive === null || r.constructiveTraffic === null) {
    s.note("Chưa đánh giá cấu tạo: thiếu thời hạn phục vụ, η hoặc trục đơn nặng nhất của phổ trục.");
    s.row++;
  } else {
    const c = r.constructive.values;
    const trace = (symbol: string): TraceEntry | undefined => r.constructive?.trace.find((t) => t.symbol === symbol);
    const label = (x: CheckStatus) => CHECK_STATUS_TEXT[x];
    s.head(["Kiểm tra", "Giá trị", "Từ", "Đến", "Kết quả", "Lõi tính", "Khớp", "Điều kiện, căn cứ"]);
    const from = s.row;
    const describe = (symbol: string) => {
      const t = trace(symbol);
      return t === undefined ? "" : `${publicWording(t.formula)}; ${publicWording(t.clause)}`;
    };
    const range = (name: string, symbol: string, formula: string, value: number, min: number | null, max: number | null, status: CheckStatus, otherwise: "fail" | "warning") => {
      const n = s.row;
      s.cell(n, 1, name);
      s.formula(n, 2, formula, value);
      s.cell(n, 3, min);
      s.cell(n, 4, max);
      const tests = [min === null ? "" : `B${n}>=C${n}*(1-${EPS})`, max === null ? "" : `B${n}<=D${n}*(1+${EPS})`].filter((x) => x !== "");
      s.formula(n, 5, `IF(AND(${tests.join(",")}),"${label("pass")}","${label(otherwise)}")`, label(status));
      s.cell(n, 6, label(status));
      s.formula(n, 7, `IF(E${n}=F${n},1,0)`, 1);
      s.cell(n, 8, describe(symbol));
      s.row++;
    };
    const fixedRow = (name: string, symbol: string, status: CheckStatus) => {
      s.cell(s.row, 1, name);
      for (const col of [2, 3, 4]) s.cell(s.row, col, null);
      s.cell(s.row, 5, "theo lõi");
      s.cell(s.row, 6, label(status));
      s.cell(s.row, 7, null);
      s.cell(s.row, 8, describe(symbol));
      s.row++;
    };
    const t = r.constructiveTraffic;
    const rel = data.reliability.records.find((x) => x.roadClasses.includes(input.roadClass));
    const hb = data.baseRequirements.baseThicknessRangesM.find((x) => x.baseType === input.base.type);
    if (rel === undefined || hb === undefined) throw new CalcError("MISSING_DATA", "Thiếu Bảng 9 hoặc Điều 5.2.2 cho phương án", {});
    const len = coefficient(data, "slabLength");
    const wid = coefficient(data, "slabWidth");
    const south = input.Tg >= coefficient(data, "Tg").cases.south;
    range("Hệ số độ tin cậy γ_r", "CK γ_r", "gamma_r", input.gammaR, c.gammaRRange.min, c.gammaRRange.max, c.gammaRCheck, "fail");
    range("Thời hạn phục vụ t (năm)", "CK t", r.traffic === null ? String(t.designLife) : "t_phucvu", t.designLife, rel.designLifeYears.min, null, c.designLifeCheck, "fail");
    range("Cường độ kéo uốn f_r (MPa)", "CK f_r", "f_r", input.slab.fr, c.frMin, null, c.frCheck, "fail");
    range("P_m so với trục nặng nhất phổ trục (kN)", "CK P_m", "P_m", input.Pm, t.maxAxleLoad, null, c.PmCheck, "fail");
    range("Chiều dày móng trên h_b (m)", "CK h_b", "h_b", input.base.hb, hb.min, hb.max, c.hbCheck, "warning");
    range("Chiều dài tấm L (m)", "CK L", "L_tam", input.L, len.min, south ? len.southMax : len.max, c.LCheck, "warning");
    range("Chiều rộng tấm B (m)", "CK B", "B_tam", input.B, wid.min, wid.max, c.BCheck, "warning");
    range("Tỷ số L/B", "CK L/B", "L_tam/B_tam", input.L / input.B, null, coefficient(data, "slabLengthWidthRatioMax").value, c.LBCheck, "warning");
    s.defineRange("khop_cautao", "G", from, s.row - 1);
    fixedRow("Loại móng trên", "CK móng trên", c.baseCheck);
    fixedRow("Có lớp móng dưới", "CK móng dưới", c.subbaseCheck);
    fixedRow("Chiều dày lớp móng dưới", "CK h móng dưới", c.subbaseThicknessCheck);
    fixedRow("Cấu tạo lề", "CK lề", c.shoulderCheck);
    fixedRow("Hệ số phân bố ngang η", "CK η", c.etaCheck);
    fixedRow("Lớp BTN cách ly", "CK BTN cách ly", c.interlayerCheck);
    s.cell(s.row, 1, "KẾT LUẬN CẤU TẠO (theo lõi)").font = { name: "Times New Roman", size: 11, bold: true };
    s.cell(s.row, 6, passText(c.constructiveOk)).font = { name: "Times New Roman", size: 11, bold: true };
    s.row += 2;
  }

  const j = r.joints.values;
  s.section("Khe nối");
  s.head(["Hạng mục", "Từ", "Đến", "Đơn vị", "Lõi: từ", "Lõi: đến", "", "Căn cứ"]);
  const jt = (symbol: string) => publicWording(r.joints.trace.find((t) => t.symbol === symbol)?.clause ?? "");
  const cut = (name: string, ratio: { min: number; max: number }, min: number, max: number, id: string, clause: string) => {
    s.cell(s.row, 1, name);
    s.formula(s.row, 2, `h_tk*1000*${ratio.min}`, min, `${id}_min`);
    s.formula(s.row, 3, `h_tk*1000*${ratio.max}`, max, `${id}_max`);
    s.cell(s.row, 4, "mm");
    s.cell(s.row, 5, min);
    s.cell(s.row, 6, max);
    s.cell(s.row, 8, clause);
    for (const col of [2, 3, 5, 6]) s.ws.getCell(s.row, col).numFmt = "0";
    s.row++;
  };
  cut("Chiều sâu cắt khe co giả", j.contractionCutDepth.ratio, j.contractionCutDepth.minMm, j.contractionCutDepth.maxMm, "cat_khe_co", jt("cắt khe co"));
  const lr = j.longitudinalCutDepth;
  cut("Chiều sâu cắt khe dọc giả", { min: lr.ratio, max: lr.ratio }, lr.depthMm, lr.depthMm, "cat_khe_doc", jt("cắt khe dọc"));
  cut("Chiều sâu cắt khe ngừng", j.constructionJoint.cutDepth.ratio, j.constructionJoint.cutDepth.minMm, j.constructionJoint.cutDepth.maxMm, "cat_khe_ngung", jt("cắt khe ngừng"));
  const text = (name: string, value: string, clause: string) => {
    s.cell(s.row, 1, name);
    s.ws.mergeCells(s.row, 2, s.row, 7);
    s.cell(s.row, 2, value);
    s.cell(s.row, 8, clause);
    s.row++;
  };
  text("Thanh truyền lực", `Ø${j.dowel.diameterMm.min}–${j.dowel.diameterMm.max}, dài ≥ ${j.dowel.minLengthMm} mm, cách ≤ ${j.dowel.maxSpacingMm} mm`, jt("thanh truyền lực"));
  text("Thanh liên kết", `Ø${j.tieBar.diameterMm}, dài ${j.tieBar.lengthMm} mm, cách ${j.tieBar.spacingMm} mm`, jt("thanh liên kết"));
}

// --- Khối lượng -------------------------------------------------------------------------------------------

const UNIT_TEXT: Record<string, string> = { m3: "m³", m2: "m²" };

function quantitySheet(s: Sheet, r: RigidReportInput): void {
  s.title("KHỐI LƯỢNG VÀ CHI PHÍ TRỰC TIẾP CHO 1 m² MẶT ĐƯỜNG", "Khối lượng do lõi tính theo kết cấu, chưa gồm hao hụt và định mức.");
  const priced = r.cost !== null;
  s.head(["Công tác", "Đơn vị", "Khối lượng", "Đơn giá (đ)", "Thành tiền (đ)", "Diễn giải khối lượng"]);
  const from = s.row;
  for (const q of r.cost?.result.lines ?? r.quantities) {
    const cost = r.cost?.result.lines.find((l) => l.work === q.work);
    s.cell(s.row, 1, publicWording(q.description));
    s.cell(s.row, 2, UNIT_TEXT[q.unit] ?? q.unit);
    s.input(s.row, 3, q.quantity).numFmt = "0.0000";
    s.input(s.row, 4, cost?.unitPrice ?? null).numFmt = "#,##0";
    if (cost === undefined) s.cell(s.row, 5, null);
    else s.formula(s.row, 5, `C${s.row}*D${s.row}`, cost.amount).numFmt = "#,##0";
    s.cell(s.row, 6, publicWording(q.formula));
    s.row++;
  }
  if (!priced) {
    s.note("Hồ sơ không kèm đơn giá.");
    return;
  }
  s.cell(s.row, 1, "Tổng cộng cho 1 m²").font = { name: "Times New Roman", size: 11, bold: true };
  s.formula(s.row, 5, `SUM(E${from}:E${s.row - 1})`, r.cost?.result.total ?? 0, "chi_phi_m2").numFmt = "#,##0";
  s.row++;
  if (r.cost?.result.provisional === true) s.note("Kết quả sơ bộ: có đơn giá giả định hoặc ngoài thời gian hiệu lực.");
}

/** XLSX dạng byte (trình duyệt và Node). */
export async function xlsxBytes(r: RigidReportInput, options?: WorkbookOptions): Promise<Uint8Array> {
  return new Uint8Array(await buildRigidWorkbook(r, options).xlsx.writeBuffer());
}
