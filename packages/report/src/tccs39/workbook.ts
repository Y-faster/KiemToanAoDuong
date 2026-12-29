import ExcelJS from "exceljs";
import type { TraceEntry } from "@kiemtoan/pave-common";
import { CalcError } from "@kiemtoan/pave-common";
import { coefficient, hasInterlayer, loadTccs39Data, temperatureChartLine, type CheckStatus, type Tccs39Data } from "@kiemtoan/tccs39";
import { BRAND, FALLBACK_FONT, PT, logoSize, readLogo } from "../brand.js";
import { dateText, entered } from "../format.js";
import { AGGREGATE_LABEL, BASE_TYPE_LABEL, CHECK_STATUS_TEXT, EB_BASIS, ROAD_CLASS_LABEL, SHOULDER_LABEL, SUBBASE_MATERIAL_LABEL, SUBGRADE_BASIS, TRAFFIC_CLASS_LABEL } from "./labels.js";
import { DEFLECTION_METHOD_LABEL, OLD_SURFACE_LABEL } from "./deflection.js";
import type { DeflectionReport, RigidReportInput } from "./types.js";
import { publicWording } from "./wording.js";

/*
 * File Excel thẩm tra: tính lại toàn bộ chuỗi cường độ bằng công thức Excel thật, độc lập với lõi, và đặt cạnh kết quả lõi.
 * Sửa ô nhập (nền xám nhạt, chữ xanh) thì mọi công thức tính lại, kể cả đổi loại móng (mô hình 8.3 ↔ 8.4).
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
const DEFLECTION = "Đo võng";
const CHECK = "Kiểm toán";
const DETAIL = "Cấu tạo";
const QUANTITY = "Khối lượng";
/** Sai lệch cho phép khi đối chiếu công thức với lõi (tiêu chí của dự án: 0,1%). */
const MATCH_TOL = 0.001;
/** Như limitState của lõi: kết luận không phụ thuộc làm tròn dấu phẩy động khi tỷ lệ sát 1. */
const EPS = "1E-9";

const argb = (rgb: string) => ({ argb: `FF${rgb}` });
const solid = (rgb: string) => ({ type: "pattern", pattern: "solid", fgColor: argb(rgb) }) as const;
const FILL = { head: solid(BRAND.navy), input: solid(BRAND.mist) };
// Excel không nhúng được phông nên dùng phông thay thế của guideline, máy nào cũng có.
const font = (size: number, color: string, bold = false) => ({ name: FALLBACK_FONT, size, bold, color: argb(color) });
const TEXT = {
  title: font(PT.heading, BRAND.navy, true),
  section: font(11, BRAND.navy, true),
  head: font(10, BRAND.white, true),
  body: font(10, BRAND.ink),
  strong: font(10, BRAND.ink, true),
  input: font(10, BRAND.blue),
  note: font(PT.small, BRAND.steel)
};
const THIN = { style: "thin", color: argb(BRAND.steel) } as const;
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
  /** Hàng 1 dành cho đầu trang (letterhead). */
  row = 2;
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
    const c = this.ws.getCell(this.row, 1);
    c.font = TEXT.title;
    c.alignment = { vertical: "middle" };
    this.ws.getRow(this.row).height = 28;
    this.row++;
    if (note !== undefined) this.note(note);
    this.row++;
  }
  note(text: string): void {
    const c = this.ws.getCell(this.row, 1);
    c.value = text;
    c.font = TEXT.note;
    this.row++;
  }
  section(text: string): void {
    const c = this.ws.getCell(this.row, 1);
    c.value = text;
    c.font = TEXT.section;
    this.row++;
  }
  /** Hàng 1: logo hoặc tên đơn vị lập, vạch đỏ bên dưới. */
  letterhead(name: string, logo: { imageId: number; ext: { width: number; height: number } } | null): void {
    const row = this.ws.getRow(1);
    row.height = 42;
    if (logo === null) {
      const c = row.getCell(1);
      c.value = name;
      c.font = TEXT.section;
      c.alignment = { vertical: "middle" };
    } else {
      this.ws.addImage(logo.imageId, { tl: { col: 0, row: 0.06 }, ext: logo.ext, editAs: "oneCell" });
    }
    const area = /^A\$1:([A-Z]+)/.exec(this.ws.pageSetup.printArea ?? "")?.[1];
    const last = area === undefined ? this.ws.columnCount : this.ws.getColumn(area).number;
    for (let col = 1; col <= last; col++) row.getCell(col).border = { bottom: { style: "medium", color: argb(BRAND.red) } };
  }
  /** Ô nào ra KHÔNG ĐẠT thì chữ đỏ, kể cả sau khi sửa số nhập. */
  flagFailures(): void {
    this.ws.addConditionalFormatting({
      ref: `A2:${this.ws.getColumn(this.ws.columnCount).letter}${this.ws.rowCount}`,
      rules: [{ type: "cellIs", operator: "equal", priority: 1, formulae: ['"KHÔNG ĐẠT"'], style: { font: { bold: true, color: argb(BRAND.red) } } }]
    });
  }
  /** Vùng in từ ô A1 đến cột `lastCol`, hàng cuối đã ghi. Phiên bản và kết quả đối chiếu phần mềm nằm bên phải vùng này. */
  printTo(lastCol: number): void {
    // ExcelJS chỉ tự thêm "$" trước cột; thiếu "$" trước hàng thì LibreOffice bỏ qua vùng in.
    this.ws.pageSetup.printArea = `A$1:${this.ws.getColumn(lastCol).letter}$${this.ws.rowCount}`;
  }
  head(cells: readonly string[], firstCol = 1): void {
    cells.forEach((text, i) => {
      const c = this.cell(this.row, firstCol + i, text);
      c.font = TEXT.head;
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
    c.font = TEXT.input;
    return c;
  }
  private style(c: ExcelJS.Cell, name: string | undefined): void {
    c.font = TEXT.body;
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

const OLD_ASPHALT = BASE_TYPE_LABEL["old-asphalt"];
/** Công thức chỉ đúng khi không đặt trên mặt đường nhựa cũ; hồ sơ không có số liệu đo võng thì giữ nguyên công thức. */
const exceptOld = (r: RigidReportInput, formula: string, otherwise: string): string => (r.deflection === null ? formula : `IF(loai_mong="${OLD_ASPHALT}",${otherwise},${formula})`);

const passText = (v: "pass" | "fail" | "not-required"): string => (v === "pass" ? "ĐẠT" : v === "fail" ? "KHÔNG ĐẠT" : "KHÔNG YÊU CẦU");

export function buildRigidWorkbook(r: RigidReportInput, options: WorkbookOptions = {}, data: Tccs39Data = loadTccs39Data()): ExcelJS.Workbook {
  const cached = options.cachedResults ?? true;
  if ((r.input.base.type === "old-asphalt") !== (r.deflection !== null)) throw new CalcError("INVALID_INPUT", "Hồ sơ đặt tấm trên mặt đường nhựa cũ phải kèm số liệu đo võng và ngược lại");
  const wb = new ExcelJS.Workbook();
  wb.creator = "KiemToanAoDuong";
  // Excel tính lại toàn bộ khi mở, không tin kết quả ghi sẵn.
  wb.calcProperties.fullCalcOnLoad = true;
  const sheets = {
    input: new Sheet(wb, INPUT, [38, 14, 24, 11, 48, 4, 18, 26], cached),
    traffic: r.traffic === null ? null : new Sheet(wb, TRAFFIC, [44, ...Array.from({ length: 14 }, () => 14)], cached),
    deflection: r.deflection === null ? null : new Sheet(wb, DEFLECTION, [20, ...Array.from({ length: 14 }, () => 12), 4, 14, 13, 60], cached),
    check: new Sheet(wb, CHECK, [40, 11, 18, 11, 46, 22, 18, 13, 4, 60], cached),
    detail: new Sheet(wb, DETAIL, [40, 13, 13, 13, 18, 48, 18, 13], cached),
    quantity: new Sheet(wb, QUANTITY, [52, 10, 14, 16, 16, 60], cached),
    tables: new Sheet(wb, TABLES, [34, 16, 16, 16, 40, 12, 12, 12, 12, 12], cached)
  };
  tablesSheet(sheets.tables, data, r.input.base.type === "old-asphalt");
  inputSheet(sheets.input, r, data);
  if (sheets.traffic !== null && r.traffic !== null) trafficSheet(sheets.traffic, r.traffic, r.trafficAlerts);
  if (sheets.deflection !== null && r.deflection !== null) deflectionSheet(sheets.deflection, r, r.deflection, data);
  checkSheet(sheets.check, r);
  detailSheet(sheets.detail, r, data);
  quantitySheet(sheets.quantity, r);
  const image = readLogo(r.header.logo);
  const logo = image === null ? null : { imageId: wb.addImage({ base64: image.base64, extension: "png" }), ext: logoSize(image) };
  for (const s of Object.values(sheets)) {
    if (s === null) continue;
    s.letterhead(r.header.company.trim(), logo);
    s.flagFailures();
    s.ws.headerFooter.oddFooter = `&L&8&K${BRAND.steel}TCCS 39:2022/TCĐBVN&R&8&K${BRAND.steel}Trang &P/&N`;
    s.ws.views = [{ showGridLines: false }];
  }
  return wb;
}

// --- Bảng tra --------------------------------------------------------------------------------------

function tablesSheet(s: Sheet, data: Tccs39Data, oldAsphalt: boolean): void {
  s.title("Bảng tra và hệ số TCCS 39:2022/TCĐBVN", "Chỉ gồm các giá trị file này dùng để tính lại.");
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
  s.row++;
  detailTables(s, data, oldAsphalt);
}

/** Điều kiện cấu tạo và khe nối; 1 = có, 0 = không. Cột E để căn cứ cho mọi bảng. */
function detailTables(s: Sheet, data: Tccs39Data, oldAsphalt: boolean): void {
  type Column = readonly [head: string, id: string];
  const table = (title: string, id: string, columns: readonly Column[], rows: ReadonlyArray<readonly [key: string, ...values: number[]]>, source: string) => {
    const colOf = (i: number) => (i < 3 ? i + 2 : i + 3); // B, C, D rồi F trở đi, chừa cột E ghi căn cứ
    s.section(title);
    const headers = ["", "", "", "", "Căn cứ"];
    columns.forEach(([head], i) => (headers[colOf(i) - 1] = head));
    s.head(headers);
    const from = s.row;
    for (const [key, ...values] of rows) {
      s.cell(s.row, 1, key);
      values.forEach((x, i) => s.cell(s.row, colOf(i), x));
      s.cell(s.row, 5, source);
      s.row++;
    }
    s.defineRange(`${id}_khoa`, "A", from, s.row - 1);
    columns.forEach(([, name], i) => s.defineRange(`${id}_${name}`, s.ws.getColumn(colOf(i)).letter, from, s.row - 1));
    s.row++;
  };
  const flag = (x: boolean): number => (x ? 1 : 0);
  const missing = (what: string): never => {
    throw new CalcError("MISSING_DATA", `Bảng tra thiếu ${what}`);
  };
  const [high, light, other] = coefficient(data, "frMin").cases;
  if (high === undefined || !("roadClasses" in high) || light === undefined || !("singleAxleMaxKN" in light) || other === undefined) return missing("f_r,min, Điều 8.2.3");
  const shoulder = coefficient(data, "shoulderSameStructure");

  table(
    "Yêu cầu theo cấp đường",
    "bang_cap",
    [["γ_r từ", "gr_min"], ["γ_r đến", "gr_max"], ["t tối thiểu", "t_min"], ["f_r mức cao", "fr_cao"], ["Lề như mặt đường", "le_giaco"], ["η xét bề rộng", "eta_xet_rong"], ["η hẹp, từ", "eta_hep_min"], ["η hẹp, đến", "eta_hep_max"], ["η rộng, từ", "eta_rong_min"], ["η rộng, đến", "eta_rong_max"]],
    entries(ROAD_CLASS_LABEL).map(([k, label]) => {
      const rel = data.reliability.records.find((x) => x.roadClasses.includes(k)) ?? missing("Bảng 9");
      const eta = etaRanges(data, k);
      return [label, rel.gammaR.min, rel.gammaR.max, rel.designLifeYears.min, flag(high.roadClasses.includes(k)), flag(shoulder.roadClasses.includes(k)), flag(eta.byWidth), eta.narrow.min, eta.narrow.max, eta.wide.min, eta.wide.max] as const;
    }),
    "Bảng 9; Điều 8.2.3, 5.4.1; Bảng A.2"
  );
  const rank = data.baseRequirements.baseTypeRank.value;
  table(
    "Yêu cầu theo quy mô giao thông",
    "bang_qm",
    [["Hạng móng tối thiểu", "hang_mong"], ["Phải có móng dưới", "mong_duoi"], ["Thanh truyền lực", "thanh_tl"], ["f_r mức cao", "fr_cao"], ["f_r mức nhẹ", "fr_nhe"], ["Lề như mặt đường", "le_giaco"], ["f_br tối thiểu (MPa)", "fbr_min"]],
    data.trafficClasses.records.map(({ key }) => {
      const rule = data.baseRequirements.records.find((x) => x.trafficClasses.includes(key)) ?? missing("Bảng 3");
      return [
        TRAFFIC_CLASS_LABEL[key],
        Math.min(...rule.allowedBaseTypes.map((b) => rank[b])),
        flag(data.baseRequirements.subbase.requiredForTrafficClasses.includes(key)),
        flag(data.dowels.requiredWhen.trafficClasses.includes(key)),
        flag(high.trafficClasses.includes(key)),
        flag(light.trafficClasses.includes(key)),
        flag(shoulder.trafficClasses.includes(key)),
        rule.requirements.fbrMinMPa ?? 0
      ] as const;
    }),
    "Bảng 3; Điều 5.2.5, 6.2.3, 8.2.3, 5.4.1"
  );
  table(
    "Yêu cầu theo loại móng trên (xếp hạng là nhận định kỹ thuật)",
    "bang_mong",
    [["h_b từ (m)", "h_min"], ["h_b đến (m)", "h_max"], ["Hạng móng", "hang"], ["Phải có BTN cách ly", "btn"]],
    data.baseRequirements.baseThicknessRangesM.map((x) => [
      BASE_TYPE_LABEL[x.baseType],
      x.min,
      x.max,
      rank[x.baseType],
      flag(data.baseRequirements.baseSurfaceLayers.some((l) => l.baseType === x.baseType && l.work === "asphalt-interlayer"))
    ] as const),
    "Điều 5.2.2, 5.2.4; Bảng 3"
  );

  s.section("Giới hạn cấu tạo và tỷ lệ cắt khe");
  s.head(["Giới hạn", "Giá trị", "Đơn vị", "", "Căn cứ"]);
  const put = (label: string, value: number, unit: string, source: string, name: string) => {
    s.cell(s.row, 1, label);
    s.cell(s.row, 2, value, name);
    s.cell(s.row, 3, unit);
    s.cell(s.row, 5, source);
    s.row++;
  };
  const fr = coefficient(data, "frMin").source;
  put("f_r tối thiểu, mức cao", high.value, "MPa", fr, "f_r_min_cao");
  put("f_r tối thiểu, quy mô nhẹ không có trục nặng", light.value, "MPa", fr, "f_r_min_nhe");
  put("f_r tối thiểu, các trường hợp khác", other.value, "MPa", fr, "f_r_min_khac");
  put("Trục đơn lớn nhất của mức nhẹ", light.singleAxleMaxKN, "kN", fr, "P_truc_nhe");
  const len = coefficient(data, "slabLength");
  const wid = coefficient(data, "slabWidth");
  put("Chiều dài tấm nhỏ nhất", len.min, "m", len.source, "L_min");
  put("Chiều dài tấm lớn nhất", len.max, "m", len.source, "L_max");
  put("Chiều dài tấm lớn nhất, miền Nam", len.southMax, "m", len.source, "L_max_mien_nam");
  put("T_g coi là miền Nam, từ", coefficient(data, "Tg").cases.south, "°C/m", coefficient(data, "Tg").source, "T_g_mien_nam");
  put("Chiều rộng tấm nhỏ nhất", wid.min, "m", wid.source, "B_min");
  put("Chiều rộng tấm lớn nhất", wid.max, "m", wid.source, "B_max");
  const lb = coefficient(data, "slabLengthWidthRatioMax");
  put("L/B lớn nhất", lb.value, "-", lb.source, "LB_max");
  put("Bề rộng phần xe chạy phân khoảng η", etaRanges(data, "III").widthM, "m", "Bảng A.2", "eta_be_rong");
  for (const [material, id] of [["granular", "hat"], ["cement-treated", "giaco"]] as const) {
    const x = data.baseRequirements.subbase.thicknessRangesM.find((y) => y.material === material) ?? missing("Điều 5.2.6");
    put(`Móng dưới ${SUBBASE_MATERIAL_LABEL[material].toLowerCase()}, h từ`, x.min, "m", x.source, `h_${id}_min`);
    put(`Móng dưới ${SUBBASE_MATERIAL_LABEL[material].toLowerCase()}, h đến`, x.max, "m", x.source, `h_${id}_max`);
  }
  const cut = coefficient(data, "contractionCutDepthRatio");
  put("Cắt khe co có thanh truyền lực, từ", cut.cases.withDowel.min, "h", cut.source, "khe_co_tl_min");
  put("Cắt khe co có thanh truyền lực, đến", cut.cases.withDowel.max, "h", cut.source, "khe_co_tl_max");
  put("Cắt khe co không thanh truyền lực, từ", cut.cases.withoutDowel.min, "h", cut.source, "khe_co_min");
  put("Cắt khe co không thanh truyền lực, đến", cut.cases.withoutDowel.max, "h", cut.source, "khe_co_max");
  const long = coefficient(data, "longitudinalCutDepthRatio");
  put("Cắt khe dọc, móng hạt", long.cases.granular, "h", long.source, "khe_doc_hat");
  put("Cắt khe dọc, móng có chất liên kết", long.cases.bound, "h", long.source, "khe_doc_lienket");
  if (oldAsphalt) put("Cắt khe dọc, mặt đường nhựa cũ", data.deflectionProcessing.longitudinalCutDepth.ratio, "h", "Hình 6(b), kỹ sư chọn", "khe_doc_nhuacu");
  const stop = coefficient(data, "constructionJointCutDepthRatio");
  put("Cắt khe ngừng thi công, từ", stop.min, "h", stop.source, "khe_ngung_min");
  put("Cắt khe ngừng thi công, đến", stop.max, "h", stop.source, "khe_ngung_max");
}

function entries<K extends string, V>(o: Readonly<Record<K, V>>): Array<[K, V]> {
  const out: Array<[K, V]> = [];
  for (const k in o) out.push([k, o[k]]);
  return out;
}

/** 1 khi ô trống, là chữ, báo lỗi hoặc không dương; 0 khi hợp lệ. */
const notPositive = (cell: string): string => `IF(ISNUMBER(${cell}),IF(${cell}<=0,1,0),1)`;

// --- Đầu vào ----------------------------------------------------------------------------------------

/** Số hàng lớp móng dưới luôn chừa sẵn, để người thẩm tra thêm lớp mà không phải sửa công thức. */
const MIN_LAYER_ROWS = 4;
const YES = "Có";
const NO = "Không";

function inputSheet(s: Sheet, r: RigidReportInput, data: Tccs39Data): void {
  const { header: h, input } = r;
  const { slab, base } = input;
  s.title("File thẩm tra kiểm toán áo đường cứng theo TCCS 39:2022/TCĐBVN", "Ô nền xám nhạt, chữ xanh là số nhập, sửa được. Các sheet còn lại tính bằng công thức từ những ô này.");
  const info: ReadonlyArray<readonly [string, string]> = [
    ["Dự án", h.projectName],
    ["Hạng mục / Lý trình", [h.segmentName, h.chainage].filter((x) => x !== "").join(", ")],
    ["Phương án", h.alternativeName],
    ["Ngày lập / Phiên bản", [dateText(h.documentDate), h.revision].filter((x) => x !== "").join(" / ")]
  ];
  s.cell(s.row, 7, "Lõi tính (không in)");
  s.cell(s.row, 8, r.engine.coreVersion);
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
  put("Loại móng trên", "-", BASE_TYPE_LABEL[base.type], "-", r.deflection === null ? "Móng hạt: mô hình 8.3; còn lại: mô hình 8.4" : "Móng hạt, mặt đường nhựa cũ: mô hình 8.3; còn lại: mô hình 8.4", "loai_mong", { list: Object.values(BASE_TYPE_LABEL).filter((x) => x !== OLD_ASPHALT || r.deflection !== null) });
  put("Chiều dày móng trên", "h_b", base.type === "old-asphalt" ? null : base.hb, "m", "Điều 5.2.2", "h_b");
  put("Mô đun đàn hồi móng trên", "E_b", base.type === "old-asphalt" ? null : base.Eb, "MPa", "", "E_b");
  // Căn cứ đổi theo loại móng đang chọn.
  s.formula(s.row - 1, 5, entries(EB_BASIS).filter(([k]) => k !== "old-asphalt" || r.deflection !== null).reduce((rest, [k, basis]) => `IF(loai_mong="${BASE_TYPE_LABEL[k]}","${basis}",${rest})`, '""'), EB_BASIS[base.type]).alignment = { vertical: "middle", wrapText: true };
  put("Hệ số Poisson móng trên", "μ_b", "muB" in base ? base.muB : null, "-", `Chỉ dùng cho mô hình 8.4; Điều 8.4.1 nêu ${entered(coefficient(data, "muBClause").value)}`, "mu_b");
  put("Lớp BTN cách ly", "-", hasInterlayer(base) ? YES : NO, "-", "Điều 8.4.5; không áp dụng khi móng trên là BTN", "btn_cachly", { list: [YES, NO] });
  put("Cường độ kéo uốn móng BT nghèo", "f_br", base.type === "lean-concrete" ? base.fbr : null, "MPa", "Chỉ dùng cho móng BT nghèo: ĐK3 và Bảng 3", "f_br");
  put("Mô đun đàn hồi nền đất", "E_0", input.E0, "MPa", r.deflection === null ? SUBGRADE_BASIS : `Để trống khi đặt trên mặt đường nhựa cũ: E_t lấy từ sheet ${DEFLECTION}`, "E_0");
  put("Bề rộng phần xe chạy", "W", input.carriagewayWidth ?? null, "m", "Để kiểm tra η theo Bảng A.2", "be_rong_xe_chay");
  put("Đặt thanh truyền lực ở khe co dù không bắt buộc", "-", input.joints?.dowels === true ? YES : NO, "-", "Điều 6.2.3, 6.2.4", "thanh_tl_chon", { list: [YES, NO] });
  if (r.traffic === null && r.constructiveTraffic !== null) {
    const t = r.constructiveTraffic;
    put("Thời hạn phục vụ", "t", t.designLife, "năm", "Bảng 9", "t_phucvu");
    put("Hệ số phân bố ngang", "η", t.eta, "-", "Bảng A.2", "eta");
    put("Trục đơn nặng nhất của phổ trục", "P_max", t.maxAxleLoad, "kN", "Điều A.5", "P_max_photruc");
  }
  s.row++;
  s.section("Các lớp móng dưới, từ trên xuống");
  s.head(["Lớp", "h (m)", "E (MPa)", "", "Vật liệu"]);
  const from = s.row;
  for (let i = 0; i < Math.max(MIN_LAYER_ROWS, input.subbaseLayers.length); i++) {
    const l = input.subbaseLayers[i];
    s.cell(s.row, 1, `Lớp ${i + 1}`);
    s.input(s.row, 2, l?.h ?? null);
    s.input(s.row, 3, l?.E ?? null);
    s.input(s.row, 5, l?.material === undefined ? null : SUBBASE_MATERIAL_LABEL[l.material]).dataValidation = list(Object.values(SUBBASE_MATERIAL_LABEL));
    s.row++;
  }
  s.defineRange("vatlieu_lop", "E", from, s.row - 1);
  s.defineRange("h_lop", "B", from, s.row - 1);
  s.defineRange("E_lop", "C", from, s.row - 1);
  s.row++;
  // Ô trống được Excel coi là 0, ô chữ lớn hơn mọi số: đều có thể làm kết luận thành ĐẠT sai.
  // Đếm ô bắt buộc còn trống hoặc không hợp lệ; khác 0 thì điều kiện giới hạn và hai kết luận báo #N/A.
  const needed = ["gamma_r", "N_e", "P_s", "P_m", "T_g", "L_tam", "B_tam", "h_c", "f_r", ...(r.constructiveTraffic === null ? [] : ["t_phucvu", "eta", "P_max_photruc"])].map(notPositive).concat(["h_b", "E_b", "E_0"].map((x) => exceptOld(r, notPositive(x), "0")));
  const known = (["cap_duong:bang_cap", "loai_mong:bang_mong", "loai_le:bang_kr"] as const).map((x) => {
    const [cell = "", table = ""] = x.split(":");
    const unknown = `ISNA(MATCH(${cell},${table}_khoa,0))*1`;
    return cell === "loai_mong" ? exceptOld(r, unknown, "0") : unknown;
  });
  const bound = exceptOld(r, `IF(loai_mong="${BASE_TYPE_LABEL.granular}",0,(1-ISNUMBER(mu_b))+(btn_cachly<>"${YES}")*(btn_cachly<>"${NO}"))`, "0");
  const lean = `IF(loai_mong="${BASE_TYPE_LABEL["lean-concrete"]}",${notPositive("f_br")},0)`;
  const layers = "SUMPRODUCT(--((h_lop>0)<>(E_lop>0)))+SUMPRODUCT(--ISTEXT(h_lop))+SUMPRODUCT(--ISTEXT(E_lop))";
  s.cell(s.row, 1, "Số ô bắt buộc còn trống hoặc không hợp lệ");
  s.cell(s.row, 2, null);
  s.formula(s.row, 3, [...needed, "(1-ISNUMBER(mu_c))", ...known, bound, lean, layers, ...(r.traffic === null ? [] : ["thieu_quydoi"]), ...(r.deflection === null ? [] : [`IF(loai_mong="${OLD_ASPHALT}",thieu_dovong+COUNT(h_lop),0)`])].join("+"), 0, "thieu_nhap");
  s.cell(s.row, 4, "ô");
  s.cell(s.row, 5, "Phải bằng 0; khác 0 thì điều kiện giới hạn và kết luận báo #N/A");
  s.printTo(5);
}

// --- Quy đổi N_e --------------------------------------------------------------------------------------

function trafficSheet(s: Sheet, { input: t, result, sourceNote }: NonNullable<RigidReportInput["traffic"]>, alerts: RigidReportInput["trafficAlerts"]): void {
  const v = result.values;
  s.title("Quy đổi tải trọng trục ra N_e (Phụ lục A)", sourceNote.trim() === "" ? "Chưa ghi nguồn số liệu trục xe." : `Nguồn số liệu: ${sourceNote.trim()}`);
  for (const w of alerts) s.note(`Cảnh báo: ${publicWording(w.message)}`);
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

  /** Số ô trống hoặc sai của từng dòng; cộng lại thành thieu_quydoi. */
  const gaps = [...["ADTT_", "t_phucvu", "k_ch", "f_L", "eta"].map(notPositive), "(1-ISNUMBER(g_r))"];
  let sum: string;
  let nPer: string;
  let kMean: string;
  let maxAxle: string;
  /** Cột cuối của vùng in; bảng thành phần xe có thể rộng hơn theo số trục. */
  let lastPrinted = 7;
  if (t.axleSource === "axle-spectrum") {
    s.head(["Nhóm trục", "p_i", "P_i (kN)", "k_pi", "k_pi·p_i"]);
    const from = s.row;
    v.axleSpectrum.forEach((g, i) => {
      s.cell(s.row, 1, `Nhóm ${i + 1}`);
      s.input(s.row, 2, g.p);
      s.input(s.row, 3, g.P);
      s.formula(s.row, 4, `(C${s.row}/P_tc)^m_quydoi`, g.kp);
      s.formula(s.row, 5, `D${s.row}*B${s.row}`, g.kpTimesP);
      gaps.push(`(1-ISNUMBER(B${s.row}))`, notPositive(`C${s.row}`));
      s.row++;
    });
    const to = s.row - 1;
    s.cell(s.row, 1, "Tổng tỷ lệ (phải bằng 1)");
    s.formula(s.row, 2, `SUM(B${from}:B${to})`, v.sumP, "tong_tyle");
    sum = "p_i";
    gaps.push(notPositive("n_3000_nhap"));
    s.row += 2;
    kMean = `SUM(E${from}:E${to})`;
    maxAxle = `MAX(C${from}:C${to})`;
    nPer = "n_3000_nhap";
  } else {
    const FIRST = 6; // cột F: trục 1
    const count = Math.max(...v.vehicleMix.map((x) => x.axles.length));
    const lastCol = s.ws.getColumn(FIRST + count - 1).letter;
    lastPrinted = Math.max(lastPrinted, FIRST + count - 1);
    s.head(["Loại xe", "q_j", "n_j", "K_j", "q_j·K_j", ...Array.from({ length: count }, (_, i) => `Trục ${i + 1} (kN)`)]);
    const from = s.row;
    for (const x of v.vehicleMix) {
      const range = `F${s.row}:${lastCol}${s.row}`;
      s.cell(s.row, 1, x.name);
      s.input(s.row, 2, x.q);
      // Số trục nhập riêng để đối chiếu với số ô tải trục đã điền: xóa sót một trục thì bị đếm là thiếu.
      s.input(s.row, 3, x.nAxles);
      gaps.push(`(1-ISNUMBER(B${s.row}))`, notPositive(`C${s.row}`), `(COUNT(${range})<>C${s.row})`, `COUNTIF(${range},"<=0")`);
      s.formula(s.row, 4, `SUMPRODUCT((${range}/P_tc)^m_quydoi)`, x.K);
      s.formula(s.row, 5, `B${s.row}*D${s.row}`, x.q * x.K);
      for (let i = 0; i < count; i++) s.input(s.row, FIRST + i, x.axles[i] ?? null);
      s.row++;
    }
    const to = s.row - 1;
    s.cell(s.row, 1, "Tổng tỷ lệ (phải bằng 1)");
    s.formula(s.row, 2, `SUM(B${from}:B${to})`, v.sumQ, "tong_tyle");
    sum = "q_j";
    s.row += 2;
    nPer = `SUMPRODUCT(B${from}:B${to},C${from}:C${to})`;
    kMean = `SUM(E${from}:E${to})/n_3000`;
    maxAxle = `MAX(F${from}:${lastCol}${to})`;
  }
  const core = lastPrinted + 2;
  const coreCol = s.ws.getColumn(core).letter;
  s.head(["Lõi tính", "Sai lệch"], core);
  s.row--;
  s.head(["Kết quả", "Ký hiệu", "Giá trị", "Đơn vị", "Công thức"]);
  const from = s.row;
  const line = (label: string, symbol: string, formula: string, value: number, unit: string, note: string, name: string) => {
    s.cell(s.row, 1, label);
    s.cell(s.row, 2, symbol);
    s.formula(s.row, 3, formula, value, name);
    s.cell(s.row, 4, unit);
    s.cell(s.row, 5, note);
    s.cell(s.row, core, value);
    s.formula(s.row, core + 1, deviation(s.row, "C", coreCol), 0).numFmt = "0.000%";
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
  s.defineRange("sailech_Ne", s.ws.getColumn(core + 1).letter, from, s.row - 1);
  s.row++;
  s.cell(s.row, 1, "Số ô trống hoặc sai của bảng này");
  s.cell(s.row, 2, null);
  s.formula(s.row, 3, gaps.join("+"), 0, "thieu_quydoi");
  s.row++;
  s.note(sum === "q_j" ? "n_j là số trục của loại xe, phải bằng số ô tải trục đã điền; thêm hoặc bớt trục thì sửa cả n_j." : "Bỏ một nhóm trục thì nhập tỷ lệ 0, không xóa trống ô.");
  s.printTo(lastPrinted);
}

/** Sai lệch tương đối so với lõi; lõi bằng 0 thì lấy sai lệch tuyệt đối; hàng không áp dụng thì để trống. */
const deviation = (row: number, value: string, core: string): string =>
  `IF(AND(ISNUMBER(${value}${row}),ISNUMBER(${core}${row})),IF(${core}${row}=0,ABS(${value}${row}),ABS(${value}${row}/${core}${row}-1)),IF(${value}${row}=${core}${row},0,1))`;

// --- Đo võng --------------------------------------------------------------------------------------------

/**
 * E_t từng đoạn từ số liệu đo võng (Điều 8.3.4) và kiểm toán riêng từng đoạn; sheet Kiểm toán lấy E_t của đoạn bất lợi nhất.
 * Chuỗi ứng suất mỗi đoạn là một hàng, dùng chung các đại lượng không phụ thuộc E_t của sheet Kiểm toán (D_c, k_r, k_c, k_f, α_c).
 */
function deflectionSheet(s: Sheet, r: RigidReportInput, d: DeflectionReport, data: Tccs39Data): void {
  const { input, result } = d;
  const { points, sections } = result;
  const dp = data.deflectionProcessing;
  const m = input.measurement;
  const PRINTED = 15;
  const CORE = PRINTED + 2;
  const coreCol = s.ws.getColumn(CORE).letter;
  s.title("E_t từ đo võng mặt đường nhựa cũ (Điều 8.3.4)", d.sourceNote.trim() === "" ? "Chưa ghi nguồn số liệu đo." : `Nguồn số liệu: ${d.sourceNote.trim()}`);
  s.cell(s.row, CORE, "Lưu ý (không in)");
  s.ws.mergeCells(s.row, CORE + 1, s.row, CORE + 2);
  s.cell(s.row, CORE + 1, "Phần đo võng chưa đối chiếu hồ sơ thực tế: mới kiểm chứng bằng số liệu giả định do bên độc lập tính lại.");
  s.note(`Thiết bị: ${DEFLECTION_METHOD_LABEL[m.method]}. Lớp mặt cũ: ${OLD_SURFACE_LABEL[input.surface]}. Tình trạng: ${input.surfaceCondition}.`);
  s.row++;

  const wide = (text: string) => {
    s.ws.mergeCells(s.row, 5, s.row, PRINTED);
    s.cell(s.row, 5, text).alignment = { vertical: "middle", wrapText: true };
  };
  const label = (text: string, symbol: string, unit: string, basis: string) => {
    s.ws.mergeCells(s.row, 1, s.row, 2);
    s.cell(s.row, 1, `${text}, ${symbol}`);
    s.cell(s.row, 4, unit);
    wide(basis);
    s.row++;
  };
  const put = (text: string, symbol: string, value: number, unit: string, basis: string, name: string) => {
    s.input(s.row, 3, value, name);
    label(text, symbol, unit, basis);
  };
  const constant = (text: string, symbol: string, value: number, unit: string, basis: string, name: string) => {
    s.cell(s.row, 3, value, name);
    label(text, symbol, unit, basis);
  };
  s.head(["Thông số", "", "Giá trị", "Đơn vị", "Căn cứ", ...Array.from({ length: PRINTED - 5 }, () => "")]);
  const gaps: string[] = [];
  const first = points[0];
  if (m.method === "fwd") {
    constant("Lực tiêu chuẩn", "P", dp.fwd.loadKN, "kN", dp.fwd.source, "P_FWD_chuan");
  } else if (m.axle === undefined) {
    put("Hệ số quy đổi tải trọng trục", "K_q", 1, "-", "Coi là xe đo tiêu chuẩn", "K_q");
    gaps.push(notPositive("K_q"));
  } else {
    const a = dp.standardAxle;
    put("Tải trọng trục xe đo", "Q", m.axle.loadKN, "kN", "Số liệu xe đo", "Q_xedo");
    put("Diện tích vệt bánh đôi", "F", m.axle.contactAreaCm2, "cm²", "Số liệu xe đo", "F_vetbanh");
    gaps.push(notPositive("Q_xedo"), notPositive("F_vetbanh"));
    const factor = first === undefined ? 1 : 1 / first.loadFactor;
    s.formula(s.row, 3, `(10*Q_xedo/(2*F_vetbanh))*(${a.contactDiameterFactor}*SQRT(F_vetbanh))^${a.diameterExponent}/(${a.pressureMPa}*${a.diameterCm}^${a.diameterExponent})`, factor, "K_q");
    label("Hệ số quy đổi tải trọng trục", "K_q", "-", "TCVN 8867:2025 CT (1), (2), (4)");
  }
  const t = input.temperature;
  const byPoint = t.mode === "formula" && !result.warnings.some((w) => w.code === "KT-THIN");
  if (byPoint) {
    const { chart } = dp.temperature;
    const line = temperatureChartLine(t.asphaltThickness, t.upperBase, data);
    const basis = `${chart[t.upperBase].source}, lớp nhựa cũ dày ${entered(t.asphaltThickness * 100)} cm`;
    constant("K(t) tại đầu lạnh toán đồ", "K_1", line.cold, "-", basis, "K_lanh");
    constant("K(t) tại đầu nóng toán đồ", "K_2", line.hot, "-", basis, "K_nong");
    constant("Nhiệt độ đầu lạnh toán đồ", "t_1", chart.coldC, "°C", chart[t.upperBase].source, "T_lanh");
    constant("Nhiệt độ đầu nóng toán đồ", "t_2", chart.hotC, "°C", chart[t.upperBase].source, "T_nong");
    constant("Nhiệt độ có K(t) = 1", "t_0", chart.pivotC, "°C", "TCVN 8867:2025 CT (D-1)", "T_goc");
    constant("Nhiệt độ quy về", "T_c", dp.temperature.referenceC, "°C", dp.temperature.source, "T_chuan");
  } else {
    put("Hệ số hiệu chỉnh nhiệt độ", "K_t", first?.Kt ?? 1, "-", input.temperature.mode === "manual" ? input.temperature.source : "Không hiệu chỉnh", "K_t_chung");
    gaps.push(notPositive("K_t_chung"));
  }
  put("Hệ số hiệu chỉnh mùa", "K_m", first?.Km ?? 1, "-", input.season.mode === "manual" ? input.season.source : input.season.mode === "table" ? "TCVN 8867:2025 Bảng D.2" : "Không hiệu chỉnh", "K_m");
  gaps.push(notPositive("K_m"));
  const w0 = coefficient(data, "deflectionCharacteristic");
  constant("Hệ số của S_w trong W_0", "-", w0.value.stdMultiplier, "-", w0.source, "hs_W0");
  let modulus: (W: string) => string;
  if (m.method === "fwd") {
    const c = coefficient(data, "deflectionFWD");
    constant("Tử số của E_t = a/W_0", "a", c.value.numerator, "-", c.source, "hs_Et");
    modulus = (W) => `hs_Et/${W}`;
  } else {
    const c = coefficient(data, "deflectionBenkelman");
    constant("Hệ số của E_t = a·W_0^b", "a", c.value.coefficient, "-", c.source, "hs_Et");
    constant("Số mũ của E_t = a·W_0^b", "b", c.value.exponent, "-", c.source, "mu_Et");
    modulus = (W) => `hs_Et*${W}^mu_Et`;
  }
  s.row++;

  // Bảng điểm đo đặt dưới cùng nên vị trí tính trước để bảng đoạn tham chiếu được.
  const nSec = sections.length;
  const secFrom = s.row + 2;
  const secTo = secFrom + nSec - 1;
  const chainFrom = secTo + 4;
  const chainTo = chainFrom + nSec - 1;
  const ptFrom = chainTo + 7;
  const ptTo = ptFrom + points.length - 1;
  const col = (letter: string) => `$${letter}$${ptFrom}:$${letter}$${ptTo}`;
  const [X, USED, W, SECTION] = [col("A"), col("E"), col("I"), col("J")];
  const from = `$B$${secFrom}:$B$${secTo}`;
  const dev = (value: string) => (s.formula(s.row, CORE + 1, deviation(s.row, value, coreCol), 0).numFmt = "0.000%");

  s.section("Độ võng đại diện và E_t từng đoạn đồng nhất (độ võng: 0,01 mm)");
  s.head(["Đoạn", "Từ (m)", "Số điểm dùng", "W̄", "S_w", "W_0", "E_t (MPa)"]);
  s.row--;
  s.head(["Lõi: E_t", "Sai lệch"], CORE);
  sections.forEach((x, i) => {
    const n = s.row;
    const mine = `(${SECTION}=${i + 1})*(${USED}=1)`;
    s.cell(n, 1, x.name);
    s.input(n, 2, x.from);
    s.formula(n, 3, `SUMPRODUCT(${mine})`, x.nUsed);
    s.formula(n, 4, `SUMPRODUCT(${mine}*${W})/C${n}`, x.mean);
    s.formula(n, 5, `SQRT(SUMPRODUCT(${mine}*(${W}-D${n})^2)/(C${n}-1))`, x.std);
    s.formula(n, 6, `D${n}+hs_W0*E${n}`, x.W0);
    s.formula(n, 7, modulus(`F${n}`), x.Et);
    s.cell(n, CORE, x.Et);
    dev("G");
    s.row++;
  });
  s.row++;

  const checks = r.strength.values.sections ?? [];
  if (s.row !== chainFrom - 2 || checks.length !== nSec) throw new CalcError("INVALID_INPUT", "Kết quả từng đoạn không khớp số liệu đo võng");
  s.section("Kiểm toán từng đoạn, mô hình 8.3 (công thức như sheet Kiểm toán)");
  s.head(["Đoạn", "r (m)", "σ_ps", "σ_pr", "σ_pm", "σ_pmax", "t", "C_L", "B_L", "σ_tmax", "k_t", "σ_tr", "Tỷ lệ ĐK1", "Tỷ lệ ĐK2", "Kết quả"]);
  s.row--;
  s.head(["Lõi: tỷ lệ lớn nhất", "Sai lệch"], CORE);
  checks.forEach((c, i) => {
    const n = s.row;
    const load = (P: string) => `1.47E-3*B${n}^0.7/h_c^2*${P}^0.94`;
    const kt = (k: number) => `(a_t_${k}_*(J${n}/f_r)^b_t_${k}_-c_t_${k}_)`;
    s.cell(n, 1, c.name);
    s.formula(n, 2, `1.21*(D_c/G${secFrom + i})^(1/3)`, c.r);
    s.formula(n, 3, load("P_s"), c.sigmaPs);
    s.formula(n, 4, `k_r*k_f*k_c*C${n}`, c.sigmaPr);
    s.formula(n, 5, load("P_m"), c.sigmaPm);
    s.formula(n, 6, `k_r*k_c*E${n}`, c.sigmaPmax);
    s.formula(n, 7, `L_tam/(3*B${n})`, c.t);
    s.formula(n, 8, `1-(SINH(G${n})*COS(G${n})+COSH(G${n})*SIN(G${n}))/(COS(G${n})*SIN(G${n})+SINH(G${n})*COSH(G${n}))`, c.CL);
    s.formula(n, 9, `1.77*EXP(-4.48*h_c)*H${n}-0.131*(1-H${n})`, c.BL);
    s.formula(n, 10, `alpha_c*h_c*E_c*T_g/2*I${n}`, c.sigmaTmax);
    s.formula(n, 11, `IF(J${n}<=0,0,MAX(0,f_r/J${n}*MAX(${kt(1)},${kt(2)})))`, c.kt);
    s.formula(n, 12, `K${n}*J${n}`, c.sigmaTr);
    s.formula(n, 13, `gamma_r*(D${n}+L${n})/f_r`, c.dk1Ratio).numFmt = "0.0%";
    s.formula(n, 14, `gamma_r*(F${n}+MAX(J${n},0))/f_r`, c.dk2Ratio).numFmt = "0.0%";
    s.formula(n, 15, `IF(MAX(M${n}:N${n})<=1+${EPS},"ĐẠT","KHÔNG ĐẠT")`, passText(c.strengthOk));
    for (const k of [2, 3, 5, 7, 8, 9, 11]) s.ws.getCell(n, k).numFmt = "0.0000";
    s.cell(n, CORE, Math.max(c.dk1Ratio, c.dk2Ratio)).numFmt = "0.0%";
    // Tỷ lệ lớn nhất của đoạn, ngoài vùng in: dùng chọn đoạn bất lợi nhất.
    s.formula(n, PRINTED + 1, `MAX(M${n}:N${n})`, Math.max(c.dk1Ratio, c.dk2Ratio)).numFmt = "0.0%";
    dev(s.ws.getColumn(PRINTED + 1).letter);
    s.row++;
  });
  s.defineRange("sailech_dovong", s.ws.getColumn(CORE + 1).letter, secFrom, chainTo);
  const ratioCol = s.ws.getColumn(PRINTED + 1).letter;
  const worst = `MATCH(MAX($${ratioCol}$${chainFrom}:$${ratioCol}$${chainTo}),$${ratioCol}$${chainFrom}:$${ratioCol}$${chainTo},0)`;
  s.cell(s.row, 1, "Đoạn bất lợi nhất").font = TEXT.strong;
  s.formula(s.row, 2, `INDEX($A$${chainFrom}:$A$${chainTo},${worst})`, r.strength.values.governingSection, "doan_batloi").font = TEXT.strong;
  s.cell(s.row, 3, "E_t (MPa)");
  s.formula(s.row, 4, `INDEX($G$${secFrom}:$G$${secTo},${worst})`, r.strength.values.Et, "E_t_dovong").font = TEXT.strong;
  s.row++;
  s.cell(s.row, 1, "Số ô trống hoặc sai");
  const numeric = (range: string) => `SUMPRODUCT(1-ISNUMBER(${range}))`;
  gaps.push(numeric(X), numeric(col("B")), `SUMPRODUCT(--(${col("B")}<=0))`, ...(byPoint ? [numeric(col("C"))] : []), ...(m.method === "fwd" ? [`SUMPRODUCT(--(${col("D")}<=0))`] : []), numeric(USED), `SUMPRODUCT((${USED}<>0)*(${USED}<>1))`, numeric(from), `SUMPRODUCT(--($C$${secFrom}:$C$${secTo}<2))`);
  if (nSec > 1) gaps.push(`SUMPRODUCT(--($B$${secFrom + 1}:$B$${secTo}<=$B$${secFrom}:$B$${secTo - 1}))`);
  s.formula(s.row, 2, gaps.join("+"), 0, "thieu_dovong");
  s.row += 2;

  s.section("Số liệu đo (cột Dùng: 1 = dùng, 0 = đã loại vì sai số thô)");
  s.note("Thêm điểm đo thì chèn hàng vào giữa bảng rồi chép công thức; ranh giới đoạn sửa ở cột Từ của bảng trên.");
  s.head(["Lý trình (m)", "Độ võng đo", "Nhiệt độ (°C)", "Lực (kN)", "Dùng", "Hệ số tải", "K_t", "K_m", "Độ võng tính toán", "Đoạn"]);
  if (s.row !== ptFrom) throw new CalcError("INVALID_INPUT", "Bảng điểm đo lệch vị trí dự kiến");
  const raw = new Map(input.points.map((p) => [p.chainage, p]));
  // K(t) là hai đoạn thẳng gặp nhau tại (T_goc; 1); ngoài trục toán đồ → #N/A như lõi báo lỗi.
  const chartK = (T: string) => `IF(${T}<T_lanh,NA(),IF(${T}>T_nong,NA(),IF(${T}<T_goc,1+(K_lanh-1)*(${T}-T_goc)/(T_lanh-T_goc),1+(K_nong-1)*(${T}-T_goc)/(T_nong-T_goc))))`;
  for (const p of points) {
    const n = s.row;
    const source = raw.get(p.chainage);
    s.input(n, 1, p.chainage);
    s.input(n, 2, p.measured);
    s.input(n, 3, source?.temperature ?? null);
    s.input(n, 4, m.method === "fwd" ? (source?.loadKN ?? m.loadKN) : null);
    s.input(n, 5, p.excluded ? 0 : 1);
    s.formula(n, 6, m.method === "fwd" ? `P_FWD_chuan/D${n}` : "1/K_q", p.loadFactor);
    s.formula(n, 7, byPoint ? `${chartK(`C${n}`)}/${chartK("T_chuan")}` : "K_t_chung", p.Kt);
    s.formula(n, 8, "K_m", p.Km);
    s.formula(n, 9, `F${n}*G${n}*H${n}*B${n}`, p.corrected);
    s.formula(n, 10, `MATCH(A${n},${from},1)`, p.section + 1);
    s.row++;
  }
  s.printTo(PRINTED);
}

// --- Kiểm toán ------------------------------------------------------------------------------------------

function checkSheet(s: Sheet, r: RigidReportInput): void {
  const { input, strength } = r;
  const v = strength.values;
  const two = v.model === "8.4";
  const lean = input.base.type === "lean-concrete";
  const NA = "-";
  const trace = (symbol: string): TraceEntry | undefined => strength.trace.find((e) => e.symbol === symbol);
  const from: number[] = [];

  s.title("Kiểm toán cường độ: công thức tính lại");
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
  line("Mô hình tính", "mô hình", exceptOld(r, `IF(loai_mong="${granular}","8.3","8.4")`, '"8.3"'), v.model, "-", "mo_hinh", { formula: `Móng hạt${r.deflection === null ? "" : ", mặt đường nhựa cũ"}: tấm 1 lớp; móng có chất liên kết: 2 lớp tách rời`, clause: r.deflection === null ? "Điều 8.2.1" : "Điều 8.2.1, 8.3.4" });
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
  line("Tổng chiều dày lớp hạt", "h_x", exceptOld(r, `SUM(h_lop)+IF(mo_hinh="8.3",h_b,0)`, "0"), v.hx, "m", "h_x");
  line("Mô đun bình quân lớp hạt", "E_x", `IF(h_x=0,"${NA}",(SUMPRODUCT(h_lop*h_lop*E_lop)+IF(mo_hinh="8.3",h_b^2*E_b,0))/(SUMSQ(h_lop)+IF(mo_hinh="8.3",h_b^2,0)))`, v.Ex ?? NA, "MPa", "E_x", {
    formula: "Σh_i²E_i / Σh_i²",
    clause: "BT (13)"
  });
  line("Số mũ quy đổi", "α", `IF(h_x=0,"${NA}",0.86+0.26*LN(h_x))`, v.alpha ?? NA, "-", "alpha_x", { formula: "0,86 + 0,26·ln h_x", clause: "BT (14)" });
  line("Mô đun tương đương của móng và nền", "E_t", exceptOld(r, "IF(h_x=0,E_0,(E_x/E_0)^alpha_x*E_0)", "E_t_dovong"), v.Et, "MPa", "E_t");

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
    const guarded = `IF(thieu_nhap>0,NA(),${formula})`;
    const wrap = (f: string, otherwise = NA) => (n === 3 ? `IF(loai_mong="${leanLabel}",${f},"${otherwise}")` : f);
    line(`ĐK${n}: vế trái`, `ĐK${n}`, wrap(guarded), stress ?? NA, "MPa", `DK${n}_ungsuat`, text);
    line(`ĐK${n}: tỷ lệ sử dụng`, "", wrap(`DK${n}_ungsuat/${resistance}`), ratio ?? NA, "-", `DK${n}_tyle`, { formula: "Vế trái / cường độ", clause: "" });
    s.ws.getCell(s.row - 1, 3).numFmt = "0.0%";
    s.ws.getCell(s.row - 1, 7).numFmt = "0.0%";
    line(`ĐK${n}: kết quả`, "", wrap(`IF(DK${n}_tyle<=1+${EPS},"ĐẠT","KHÔNG ĐẠT")`, "KHÔNG YÊU CẦU"), passText(verdict), "-", `DK${n}_ketqua`, { formula: "", clause: "" });
    s.ws.getCell(s.row - 1, 3).font = TEXT.strong;
  };
  dk(1, "gamma_r*(sigma_pr+sigma_tr)", "f_r", v.dk1Stress, v.dk1Ratio, v.dk1);
  dk(2, "gamma_r*(sigma_pmax+MAX(sigma_tmax,0))", "f_r", v.dk2Stress, v.dk2Ratio, v.dk2);
  line("Hệ số mỏi của móng", "k_f,b", `IF(loai_mong="${leanLabel}",N_e^lambda_mong,"${NA}")`, v.kfBase ?? NA, "-", "k_f_mong", { formula: "N_e^λ với λ của móng bê tông nghèo", clause: "BT (16)" });
  line("Ứng suất trong móng do P_s", "σ_bps", `IF(loai_mong="${leanLabel}",1.41E-3/(1+D_c/D_b)*r_g^0.68/h_b^2*P_s^0.94,"${NA}")`, v.sigmaBps ?? NA, "MPa", "sigma_bps", { formula: "1,41·10⁻³/(1+D_c/D_b)·r_g^0,68·h_b⁻²·P_s^0,94", clause: "BT (27)" });
  dk(3, "gamma_r*k_f_mong*k_c*sigma_bps", "f_br", v.dk3Stress, v.dk3Ratio, v.dk3, { formula: "γ_r·k_f·k_c·σ_bps ≤ f_br", clause: "BT (26), (8)" });
  if (lean !== (v.dk3 !== "not-required")) throw new CalcError("INVALID_INPUT", "Kết quả ĐK3 không khớp loại móng của đầu vào");
  line("KẾT LUẬN CƯỜNG ĐỘ", "KL", `IF(OR(DK1_ketqua="KHÔNG ĐẠT",DK2_ketqua="KHÔNG ĐẠT",DK3_ketqua="KHÔNG ĐẠT"),"KHÔNG ĐẠT","ĐẠT")`, passText(v.strengthOk), "-", "ket_luan_cuongdo", { formula: "", clause: "Điều 8.2.2" });
  s.ws.getCell(s.row - 1, 3).font = TEXT.strong;
  line("Chiều dày thiết kế", "h_tk", "h_c+h_maimon", v.hDesign, "m", "h_tk", { formula: "h_c + dự phòng mài mòn", clause: "Điều 4.1.2" });

  if (r.traffic !== null) {
    // Lõi vẫn tính khi tổng tỷ lệ khác 100% (dung sai 0,0001) nhưng cảnh báo; Excel phải nói ngay cạnh kết luận.
    const off = Math.abs((r.traffic.input.axleSource === "axle-spectrum" ? r.traffic.result.values.sumP : r.traffic.result.values.sumQ) - 1) > 1e-4;
    const warn = "TỔNG TỶ LỆ KHÁC 100%";
    s.cell(s.row, 1, "Tổng tỷ lệ xe hoặc nhóm trục (N_e chỉ đúng khi bằng 100%)");
    s.cell(s.row, 2, null);
    s.formula(s.row, 3, `IF(ABS(tong_tyle-1)>1E-4,"${warn}","Bằng 100%")`, off ? warn : "Bằng 100%", "canhbao_tyle").font = TEXT.strong;
    for (const col of [4, 5, 6]) s.cell(s.row, col, null);
    s.row++;
  }

  const first = from[0] ?? s.row;
  s.defineRange("sailech_kiemtoan", "H", first, from[from.length - 1] ?? first);
  // Đối chiếu phần mềm nằm ở cột G trở đi, ngoài vùng in.
  s.cell(summaryRow, 7, "Sai lệch lớn nhất");
  const worst = `MAX(${["sailech_kiemtoan", ...(r.traffic === null ? [] : ["sailech_Ne"]), ...(r.deflection === null ? [] : ["sailech_dovong"])].join(",")})`;
  s.formula(summaryRow, 8, worst, 0, "sailech_max").numFmt = "0.000%";
  s.cell(summaryRow + 1, 7, "Đối chiếu với lõi");
  s.formula(summaryRow + 1, 8, `IF(sailech_max<=${MATCH_TOL},"KHỚP","KHÁC LÕI")`, "KHỚP", "doi_chieu");
  s.ws.mergeCells(summaryRow, 10, summaryRow + 1, 10);
  s.cell(summaryRow, 10, "Cột G trở đi không in. Sai lệch cho phép 0,1%. Khi sửa số nhập, cột Lõi tính vẫn là kết quả của số liệu gốc nên sẽ báo KHÁC LÕI.");
  s.printTo(6);
}

// --- Cấu tạo ---------------------------------------------------------------------------------------------

/** Vùng của một cột trong bảng tra, dòng ứng với khóa đang nhập. */
const lookup = (table: string, column: string, key: string): string => `INDEX(${table}_${column},MATCH(${key},${table}_khoa,0))`;

function detailSheet(s: Sheet, r: RigidReportInput, data: Tccs39Data): void {
  const { input } = r;
  s.title("Kiểm tra cấu tạo và khe nối", "Giới hạn và kết quả đều tính bằng công thức từ sheet Đầu vào và Bảng tra, sửa số nhập thì kiểm tra lại theo.");
  if (r.constructive === null || r.constructiveTraffic === null) {
    s.note("Chưa đánh giá cấu tạo: thiếu thời hạn phục vụ, η hoặc trục đơn nặng nhất của phổ trục.");
    s.row++;
  } else {
    const c = r.constructive.values;
    const { trace } = r.constructive;
    const label = (x: CheckStatus) => CHECK_STATUS_TEXT[x];
    s.head(["Kiểm tra", "Giá trị", "Từ", "Đến", "Kết quả", "Căn cứ", "Lõi tính", "Khớp"]);
    const from = s.row;
    type Limit = { formula: string; value: Scalar | null } | null;
    const row = (name: string, symbol: string, value: { formula: string; value: Scalar } | null, min: Limit, max: Limit, result: string, status: CheckStatus) => {
      const n = s.row;
      s.cell(n, 1, name);
      [value, min, max].forEach((x, i) => (x === null ? s.cell(n, i + 2, null) : s.formula(n, i + 2, x.formula, x.value)));
      s.formula(n, 5, result, label(status));
      s.cell(n, 7, label(status));
      s.formula(n, 8, `IF(E${n}=G${n},1,0)`, 1);
      s.cell(n, 6, publicWording(trace.find((t) => t.symbol === symbol)?.clause ?? ""));
      s.row++;
    };
    /** Kiểm tra bằng khoảng số; `missing`: điều kiện coi là chưa đánh giá. */
    const range = (name: string, symbol: string, formula: string, value: Scalar, min: Limit, max: Limit, status: CheckStatus, otherwise: "fail" | "warning", missing?: string) => {
      const n = s.row;
      const tests = [min === null ? "" : `B${n}>=C${n}*(1-${EPS})`, max === null ? "" : `B${n}<=D${n}*(1+${EPS})`].filter((x) => x !== "");
      const result = `IF(AND(${tests.join(",")}),"${label("pass")}","${label(otherwise)}")`;
      row(name, symbol, { formula, value }, min, max, missing === undefined ? result : `IF(${missing},"${label("not-evaluated")}",${result})`, status);
    };
    /** Kiểm tra theo điều kiện: chỉ xét khi `required`. */
    const conditional = (name: string, symbol: string, required: string, ok: string, status: CheckStatus, onOldAsphalt?: CheckStatus) => {
      const result = `IF(${required},IF(${ok},"${label("pass")}","${label("fail")}"),"${label("not-required")}")`;
      row(name, symbol, null, null, null, onOldAsphalt === undefined ? result : exceptOld(r, result, `"${label(onOldAsphalt)}"`), status);
    };
    const at = (formula: string, value: Scalar | null): Limit => ({ formula, value });

    const t = r.constructiveTraffic;
    const rel = data.reliability.records.find((x) => x.roadClasses.includes(input.roadClass));
    const hb = data.baseRequirements.baseThicknessRangesM.find((x) => x.baseType === input.base.type);
    const eta = etaRanges(data, input.roadClass);
    if (rel === undefined || (hb === undefined && input.base.type !== "old-asphalt")) throw new CalcError("MISSING_DATA", "Thiếu Bảng 9 hoặc Điều 5.2.2 cho phương án", {});
    const len = coefficient(data, "slabLength");
    const wid = coefficient(data, "slabWidth");
    const wide = input.carriagewayWidth !== undefined && input.carriagewayWidth > eta.widthM;
    const etaNow = wide ? eta.wide : eta.narrow;

    range("Hệ số độ tin cậy γ_r", "CK γ_r", "gamma_r", input.gammaR, at(lookup("bang_cap", "gr_min", "cap_duong"), c.gammaRRange.min), at(lookup("bang_cap", "gr_max", "cap_duong"), c.gammaRRange.max), c.gammaRCheck, "fail");
    range("Thời hạn phục vụ t (năm)", "CK t", "t_phucvu", t.designLife, at(lookup("bang_cap", "t_min", "cap_duong"), rel.designLifeYears.min), null, c.designLifeCheck, "fail");
    range(
      "Cường độ kéo uốn f_r (MPa)",
      "CK f_r",
      "f_r",
      input.slab.fr,
      at(
        `IF(OR(${lookup("bang_cap", "fr_cao", "cap_duong")}=1,${lookup("bang_qm", "fr_cao", "quy_mo")}=1),f_r_min_cao,IF(AND(${lookup("bang_qm", "fr_nhe", "quy_mo")}=1,MAX(P_m,P_max_photruc)<=P_truc_nhe),f_r_min_nhe,f_r_min_khac))`,
        c.frMin
      ),
      null,
      c.frCheck,
      "fail"
    );
    range("P_m so với trục nặng nhất phổ trục (kN)", "CK P_m", "P_m", input.Pm, at("P_max_photruc", t.maxAxleLoad), null, c.PmCheck, "fail", "P_max_photruc<=0");
    range(
      "Hệ số phân bố ngang η",
      "CK η",
      "eta",
      t.eta,
      at(`IF(be_rong_xe_chay>eta_be_rong,${lookup("bang_cap", "eta_rong_min", "cap_duong")},${lookup("bang_cap", "eta_hep_min", "cap_duong")})`, etaNow.min),
      at(`IF(be_rong_xe_chay>eta_be_rong,${lookup("bang_cap", "eta_rong_max", "cap_duong")},${lookup("bang_cap", "eta_hep_max", "cap_duong")})`, etaNow.max),
      c.etaCheck,
      "warning",
      `AND(${lookup("bang_cap", "eta_xet_rong", "cap_duong")}=1,be_rong_xe_chay="")`
    );
    range(
      "Chiều dày móng trên h_b (m)",
      "CK h_b",
      exceptOld(r, "h_b", '"-"'),
      input.base.type === "old-asphalt" ? "-" : input.base.hb,
      at(exceptOld(r, lookup("bang_mong", "h_min", "loai_mong"), '"-"'), hb?.min ?? "-"),
      at(exceptOld(r, lookup("bang_mong", "h_max", "loai_mong"), '"-"'), hb?.max ?? "-"),
      c.hbCheck,
      "warning",
      r.deflection === null ? undefined : `loai_mong="${OLD_ASPHALT}"`
    );
    range("Chiều dài tấm L (m)", "CK L", "L_tam", input.L, at("L_min", len.min), at(`IF(T_g>=T_g_mien_nam*(1-${EPS}),L_max_mien_nam,L_max)`, input.Tg >= coefficient(data, "Tg").cases.south ? len.southMax : len.max), c.LCheck, "warning");
    range("Chiều rộng tấm B (m)", "CK B", "B_tam", input.B, at("B_min", wid.min), at("B_max", wid.max), c.BCheck, "warning");
    range("Tỷ số L/B", "CK L/B", "L_tam/B_tam", input.L / input.B, null, at("LB_max", coefficient(data, "slabLengthWidthRatioMax").value), c.LBCheck, "warning");
    row(
      "Loại móng trên theo quy mô",
      "CK móng trên",
      null,
      null,
      null,
      exceptOld(r, `IF(${lookup("bang_mong", "hang", "loai_mong")}>=${lookup("bang_qm", "hang_mong", "quy_mo")},"${label("pass")}","${label("fail")}")`, `"${label("not-evaluated")}"`),
      c.baseCheck
    );
    const fbrMin = lookup("bang_qm", "fbr_min", "quy_mo");
    const fbrApplies = `AND(loai_mong="${BASE_TYPE_LABEL["lean-concrete"]}",${fbrMin}>0)`;
    const fbrValue = input.base.type === "lean-concrete" && c.fbrMin !== null ? input.base.fbr : "-";
    row(
      "Cường độ kéo uốn móng trên f_br (MPa)",
      "CK f_br",
      { formula: `IF(${fbrApplies},f_br,"-")`, value: fbrValue },
      { formula: `IF(${fbrApplies},${fbrMin},"-")`, value: c.fbrMin ?? "-" },
      null,
      `IF(${fbrApplies},IF(f_br>=${fbrMin}*(1-${EPS}),"${label("pass")}","${label("fail")}"),"${label("not-required")}")`,
      c.fbrCheck
    );
    conditional("Có lớp móng dưới", "CK móng dưới", `${lookup("bang_qm", "mong_duoi", "quy_mo")}=1`, "COUNT(h_lop)>0", c.subbaseCheck, "not-evaluated");
    const outside = (material: "granular" | "cement-treated", id: string) => `SUMPRODUCT((vatlieu_lop="${SUBBASE_MATERIAL_LABEL[material]}")*((h_lop<h_${id}_min*(1-${EPS}))+(h_lop>h_${id}_max*(1+${EPS}))))`;
    row(
      "Chiều dày lớp móng dưới",
      "CK h móng dưới",
      null,
      null,
      null,
      `IF(COUNT(h_lop)=0,"${label("not-required")}",IF(SUMPRODUCT((h_lop>0)*(vatlieu_lop<>""))=0,"${label("not-evaluated")}",IF(${outside("granular", "hat")}+${outside("cement-treated", "giaco")}=0,"${label("pass")}","${label("warning")}")))`,
      c.subbaseThicknessCheck
    );
    conditional("Cấu tạo lề", "CK lề", `OR(${lookup("bang_cap", "le_giaco", "cap_duong")}=1,${lookup("bang_qm", "le_giaco", "quy_mo")}=1)`, `loai_le="${SHOULDER_LABEL["same-thickness"]}"`, c.shoulderCheck);
    conditional("Lớp BTN cách ly", "CK BTN cách ly", `${lookup("bang_mong", "btn", "loai_mong")}=1`, `btn_cachly="${YES}"`, c.interlayerCheck, "not-required");
    const to = s.row - 1;
    s.defineRange("khop_cautao", "H", from, to);
    const bold = TEXT.strong;
    const n = s.row;
    s.cell(n, 1, "KẾT LUẬN CẤU TẠO").font = bold;
    s.formula(n, 5, `IF(thieu_nhap>0,NA(),IF(COUNTIF(E${from}:E${to},"${label("fail")}")=0,IF(SUMPRODUCT(--ISERROR(E${from}:E${to}))=0,"${passText("pass")}",NA()),"${passText("fail")}"))`, passText(c.constructiveOk), "ket_luan_cautao").font = bold;
    s.cell(n, 6, null);
    s.cell(n, 7, passText(c.constructiveOk)).font = bold;
    s.formula(n, 8, `IF(E${n}=G${n},1,0)`, 1);
    s.row++;
    s.row++;
  }

  const j = r.joints.values;
  s.section("Khe nối");
  s.head(["Hạng mục", "Từ", "Đến", "Đơn vị", "", "Căn cứ", "Lõi: từ", "Lõi: đến"]);
  const jt = (symbol: string) => publicWording(r.joints.trace.find((t) => t.symbol === symbol)?.clause ?? "");
  const cut = (name: string, ratio: (end: "min" | "max") => string, min: number, max: number, id: string, clause: string) => {
    s.cell(s.row, 1, name);
    s.formula(s.row, 2, `h_tk*1000*${ratio("min")}`, min, `${id}_min`);
    s.formula(s.row, 3, `h_tk*1000*${ratio("max")}`, max, `${id}_max`);
    s.cell(s.row, 4, "mm");
    s.cell(s.row, 5, null);
    s.cell(s.row, 6, clause);
    s.cell(s.row, 7, min);
    s.cell(s.row, 8, max);
    for (const col of [2, 3, 7, 8]) s.ws.getCell(s.row, col).numFmt = "0";
    s.row++;
  };
  const dowels = `OR(${lookup("bang_qm", "thanh_tl", "quy_mo")}=1,thanh_tl_chon="${YES}")`;
  cut("Chiều sâu cắt khe co giả", (e) => `IF(${dowels},khe_co_tl_${e},khe_co_${e})`, j.contractionCutDepth.minMm, j.contractionCutDepth.maxMm, "cat_khe_co", jt("cắt khe co"));
  const long = j.longitudinalCutDepth.depthMm;
  const longCut = `IF(loai_mong="${BASE_TYPE_LABEL.granular}",khe_doc_hat,khe_doc_lienket)`;
  cut("Chiều sâu cắt khe dọc giả", () => (input.base.type === "old-asphalt" ? `IF(loai_mong="${OLD_ASPHALT}",khe_doc_nhuacu,${longCut})` : longCut), long, long, "cat_khe_doc", jt("cắt khe dọc"));
  cut("Chiều sâu cắt khe ngừng", (e) => `khe_ngung_${e}`, j.constructionJoint.cutDepth.minMm, j.constructionJoint.cutDepth.maxMm, "cat_khe_ngung", jt("cắt khe ngừng"));
  // Kích thước thanh tra Bảng 5, 6 theo h và B: chỉ đúng cho số liệu gốc, đổi h hoặc B thì báo phải tra lại bảng.
  const text = (name: string, value: string, clause: string) => {
    s.cell(s.row, 1, name);
    s.ws.mergeCells(s.row, 2, s.row, 5);
    s.formula(s.row, 2, `IF(AND(ROUND(h_tk*1000,0)=${j.hJointMm},ABS(B_tam-${input.B})<1E-9),"${value}","Đã đổi h_c hoặc B: tra lại Bảng 5, Bảng 6")`, value);
    s.cell(s.row, 6, clause);
    s.row++;
  };
  const { min: dMin, max: dMax } = j.dowel.diameterMm;
  text("Thanh truyền lực", `Ø${dMin === dMax ? dMin : `${dMin}–${dMax}`}, dài ≥ ${j.dowel.minLengthMm} mm, cách ≤ ${j.dowel.maxSpacingMm} mm`, jt("thanh truyền lực"));
  text("Thanh liên kết", `Ø${j.tieBar.diameterMm}, dài ${j.tieBar.lengthMm} mm, cách ${j.tieBar.spacingMm} mm`, jt("thanh liên kết"));
  s.printTo(6);
}

/** Khoảng η của Bảng A.2 theo cấp đường (không kể trạm thu phí); cấp không phân theo bề rộng thì hai khoảng như nhau. */
function etaRanges(data: Tccs39Data, roadClass: RigidReportInput["input"]["roadClass"]) {
  const records = data.lateralDistribution.records.filter((x) => !x.tollPlaza);
  const widthM = records.flatMap((x) => (x.carriagewayWidthM?.gt == null ? [] : [x.carriagewayWidthM.gt]))[0];
  const own = records.filter((x) => x.roadClasses.includes(roadClass));
  const any = own.find((x) => x.carriagewayWidthM === null);
  const narrow = any ?? own.find((x) => x.carriagewayWidthM?.lte === widthM);
  const wide = any ?? own.find((x) => x.carriagewayWidthM?.gt === widthM);
  if (widthM === undefined || narrow === undefined || wide === undefined) throw new CalcError("MISSING_DATA", "Bảng A.2 thiếu khoảng η cho cấp đường", { roadClass });
  return { widthM, byWidth: any === undefined, narrow: narrow.eta, wide: wide.eta };
}

// --- Khối lượng -------------------------------------------------------------------------------------------

const UNIT_TEXT: Record<string, string> = { m3: "m³", m2: "m²" };

function quantitySheet(s: Sheet, r: RigidReportInput): void {
  s.title("Khối lượng và chi phí trực tiếp cho 1 m² mặt đường", "Khối lượng tính theo kết cấu, chưa gồm hao hụt và định mức.");
  const priced = r.cost !== null;
  s.head(["Công tác", "Đơn vị", "Khối lượng", "Đơn giá (đ)", "Thành tiền (đ)", "Diễn giải khối lượng"]);
  const from = s.row;
  for (const q of r.cost?.result.lines ?? r.quantities) {
    const cost = r.cost?.result.lines.find((l) => l.work === q.work);
    s.cell(s.row, 1, q.work.startsWith("user:") ? q.description : publicWording(q.description));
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
  s.cell(s.row, 1, "Tổng cộng cho 1 m²").font = TEXT.strong;
  s.formula(s.row, 5, `SUM(E${from}:E${s.row - 1})`, r.cost?.result.total ?? 0, "chi_phi_m2").numFmt = "#,##0";
  s.row++;
  if (r.cost?.result.provisional === true) s.note("Kết quả sơ bộ: có đơn giá giả định hoặc ngoài thời gian hiệu lực.");
}

/** XLSX dạng byte (trình duyệt và Node). */
export async function xlsxBytes(r: RigidReportInput, options?: WorkbookOptions): Promise<Uint8Array> {
  return new Uint8Array(await buildRigidWorkbook(r, options).xlsx.writeBuffer());
}
