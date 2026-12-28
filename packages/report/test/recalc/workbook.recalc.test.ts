import ExcelJS from "exceljs";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildRigidWorkbook, xlsxBytes } from "../../src/tccs39/workbook.js";
import { checkConstructive, type PavementInput } from "@kiemtoan/tccs39";
import type { RigidReportInput } from "../../src/index.js";
import { CASES, classLimit, goldenInput, goldenTraffic, oldAsphaltReport, report } from "../fixtures.js";

/*
 * Tiêu chí P5: XLSX tính lại trong LibreOffice khớp lõi. File được ghi KHÔNG kèm kết quả sẵn, nên mọi số đọc lại
 * là do LibreOffice tính từ công thức. Máy không có soffice thì bỏ qua; CI đặt REQUIRE_SOFFICE=1 để thiếu là đỏ.
 */
const hasSoffice = spawnSync("soffice", ["--version"]).status === 0;
if (!hasSoffice && process.env["REQUIRE_SOFFICE"] === "1") throw new Error("Thiếu LibreOffice (soffice) để tính lại XLSX");

const dir = mkdtempSync(join(tmpdir(), "kcad-recalc-"));
const books = new Map<string, ExcelJS.Workbook>();

/** Đọc một ô đã tính theo tên vùng. */
function named(wb: ExcelJS.Workbook, name: string): unknown {
  const ref = wb.definedNames.getRanges(name).ranges[0];
  if (ref === undefined) throw new Error(`Thiếu tên vùng ${name}`);
  const m = /^'?(.+?)'?!\$?([A-Z]+)\$?(\d+)$/.exec(ref);
  const cell = wb.getWorksheet(m?.[1] ?? "")?.getCell(`${m?.[2] ?? ""}${m?.[3] ?? ""}`);
  if (cell === undefined) throw new Error(`Không đọc được ${name} (${ref})`);
  return cell.result ?? cell.value;
}

function convert(files: readonly string[]): void {
  execFileSync("soffice", [`-env:UserInstallation=file://${dir}/profile`, "--headless", "--convert-to", "xlsx", "--outdir", join(dir, "out"), ...files], { stdio: "pipe", timeout: 180_000 });
}

async function load(id: string): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(join(dir, "out", `${id}.xlsx`));
  return wb;
}

const close = (actual: unknown, expected: number, label: string) => {
  expect(typeof actual, `${label}: ${JSON.stringify(actual)}`).toBe("number");
  // Lõi và Excel cùng dùng số thực 64 bit: khớp chặt hơn nhiều so với tiêu chí 0,1%.
  expect(Math.abs(Number(actual) - expected), `${label}: ${String(actual)} ≠ ${expected}`).toBeLessThanOrEqual(1e-9 * Math.max(1e-3, Math.abs(expected)));
};

const NUMBERS: ReadonlyArray<readonly [name: string, pick: (r: RigidReportInput) => number | null]> = [
  ["E_c", (r) => r.strength.values.Ec],
  ["alpha_c", (r) => r.strength.values.alphaC],
  ["h_x", (r) => r.strength.values.hx],
  ["E_t", (r) => r.strength.values.Et],
  ["D_c", (r) => r.strength.values.Dc],
  ["r_g", (r) => r.strength.values.r],
  ["k_r", (r) => r.strength.values.kr],
  ["k_c", (r) => r.strength.values.kc],
  ["k_f", (r) => r.strength.values.kf],
  ["sigma_ps", (r) => r.strength.values.sigmaPs],
  ["sigma_pr", (r) => r.strength.values.sigmaPr],
  ["sigma_pmax", (r) => r.strength.values.sigmaPmax],
  ["C_L", (r) => r.strength.values.CL],
  ["B_L", (r) => r.strength.values.BL],
  ["sigma_tmax", (r) => r.strength.values.sigmaTmax],
  ["k_t", (r) => r.strength.values.kt],
  ["sigma_tr", (r) => r.strength.values.sigmaTr],
  ["DK1_tyle", (r) => r.strength.values.dk1Ratio],
  ["DK2_tyle", (r) => r.strength.values.dk2Ratio],
  ["DK3_tyle", (r) => r.strength.values.dk3Ratio],
  ["h_tk", (r) => r.strength.values.hDesign],
  ["N_e", (r) => r.input.Ne],
  ["cat_khe_co_min", (r) => r.joints.values.contractionCutDepth.minMm],
  ["cat_khe_co_max", (r) => r.joints.values.contractionCutDepth.maxMm]
];
const CUTS: typeof NUMBERS = [
  ["cat_khe_doc_min", (r) => r.joints.values.longitudinalCutDepth.depthMm],
  ["cat_khe_ngung_min", (r) => r.joints.values.constructionJoint.cutDepth.minMm],
  ["cat_khe_ngung_max", (r) => r.joints.values.constructionJoint.cutDepth.maxMm]
];

/** Trạng thái từng mục cấu tạo, đọc ở cột E (công thức) hoặc F (lõi). */
function checks(wb: ExcelJS.Workbook, col: "E" | "G"): Record<string, unknown> {
  const m = /^'(.+)'!\$[A-Z]+\$(\d+):\$[A-Z]+\$(\d+)$/.exec(wb.definedNames.getRanges("khop_cautao").ranges[0] ?? "");
  const ws = wb.getWorksheet(m?.[1] ?? "");
  const out: Record<string, unknown> = {};
  for (let i = Number(m?.[2]); i <= Number(m?.[3]); i++) {
    const c = ws?.getCell(`${col}${i}`);
    out[String(ws?.getCell(`A${i}`).value)] = c?.result ?? c?.value;
  }
  return out;
}

function cellOf(wb: ExcelJS.Workbook, name: string): ExcelJS.Cell {
  const direct = /^(.+)!([A-Z]+)(\d+)$/.exec(name);
  const m = direct ?? /^'(.+)'!\$([A-Z]+)\$(\d+)/.exec(wb.definedNames.getRanges(name).ranges[0] ?? "");
  const cell = wb.getWorksheet(m?.[1] ?? "")?.getCell(`${m?.[2] ?? ""}${m?.[3] ?? ""}`);
  if (cell === undefined) throw new Error(`Thiếu ô ${name}`);
  return cell;
}

const G3 = goldenInput("G3-sheet-current.json");
const G3B = goldenInput("G3b-lean-concrete.json");
const baseThickness = (i: PavementInput): number => {
  if (i.base.type === "old-asphalt") throw new Error("không có h_b");
  return i.base.hb;
};
const heavier = classLimit("heavy") * 1.5;
/** Ngữ cảnh giao thông mặc định của fixtures: t = 20 năm, η = 0,35, trục nặng nhất 140 kN. */
const recheck = (input: PavementInput, patch: { designLife?: number; eta?: number; maxAxleLoad?: number }): RigidReportInput => {
  const context = { designLife: 20, eta: 0.35, maxAxleLoad: 140, ...patch };
  return report(input, undefined, { constructiveTraffic: context, constructive: checkConstructive(input, context) });
};
/** Ô của sheet Đo võng: cột `col` ở dòng điểm đo có lý trình `chainage`, hoặc ô "Từ" của đoạn thứ `section`. */
const KB3 = oldAsphaltReport("A_benkelman");
function surveyCell(find: { chainage: number; col: string } | { section: string }): string {
  let row = 0;
  const label = "chainage" in find ? find.chainage : find.section;
  const all: number[] = [];
  buildRigidWorkbook(KB3).getWorksheet("Đo võng")?.eachRow((r, n) => {
    if (r.getCell(1).value === label) all.push(n);
  });
  row = ("chainage" in find ? all.at(-1) : all[0]) ?? 0;
  if (row === 0) throw new Error(String(label));
  return `Đo võng!${"chainage" in find ? find.col : "B"}${row}`;
}
const GOVERNING_POINT = 1000;
const EDITS: ReadonlyArray<{ name: string; from: RigidReportInput; set: Record<string, string | number | null>; to: RigidReportInput | null }> = [
  {
    name: "móng hạt, h_c, E_b",
    from: report(G3),
    set: { loai_mong: "Cấp phối đá dăm (móng hạt)", E_b: 300, h_c: 0.26 },
    to: report({ ...G3, slab: { ...G3.slab, hc: 0.26 }, base: { type: "granular", hb: baseThickness(G3), Eb: 300 } })
  },
  { name: "cấp đường cao tốc", from: report(G3), set: { cap_duong: "Đường cao tốc" }, to: report({ ...G3, roadClass: "expressway" }) },
  { name: "cấp IV, quy mô nhẹ, P_m 100", from: report(G3), set: { cap_duong: "Cấp IV", N_e: 20000, P_m: 100, f_r: 4.2, gamma_r: 1.05 }, to: report({ ...G3, roadClass: "IV", gammaR: 1.05, Ne: 20000, Pm: 100, slab: { ...G3.slab, fr: 4.2 } }) },
  { name: "cấp IV, quy mô nhẹ, không trục nặng", from: report(G3), set: { cap_duong: "Cấp IV", N_e: 20000, P_m: 100, f_r: 4.2, P_max_photruc: 95 }, to: recheck({ ...G3, roadClass: "IV", Ne: 20000, Pm: 100, slab: { ...G3.slab, fr: 4.2 } }, { maxAxleLoad: 95 }) },
  { name: "quy mô rất nặng", from: report(G3), set: { N_e: heavier }, to: report({ ...G3, Ne: heavier }) },
  { name: "BT nghèo, sửa lên quy mô rất nặng", from: report(G3B), set: { N_e: heavier }, to: report({ ...G3B, Ne: heavier }) },
  { name: "BT nghèo rất nặng, f_br 2,4", from: report(G3B), set: { N_e: heavier, f_br: 2.4 }, to: G3B.base.type === "lean-concrete" ? report({ ...G3B, Ne: heavier, base: { ...G3B.base, fbr: 2.4 } }) : null },
  { name: "trục nặng nhất vượt P_m", from: report(G3), set: { P_max_photruc: 260 }, to: recheck(G3, { maxAxleLoad: 260 }) },
  { name: "T_g miền Bắc, L = 5 m", from: report(G3), set: { T_g: 86, L_tam: 5 }, to: report({ ...G3, Tg: 86, L: 5 }) },
  { name: "T_g miền Nam, L = 5 m", from: report(G3), set: { T_g: 92, L_tam: 5 }, to: report({ ...G3, Tg: 92, L: 5 }) },
  { name: "bề rộng 12 m, η, lề mềm", from: report(G3), set: { cap_duong: "Cấp III", be_rong_xe_chay: 12, eta: 0.5, loai_le: "Lề mềm (BTN hoặc lề đất)", t_phucvu: 15 }, to: recheck({ ...G3, roadClass: "III", carriagewayWidth: 12, shoulder: "flexible" }, { eta: 0.5, designLife: 15 }) },
  { name: "bỏ lớp BTN cách ly trên BT nghèo", from: report(G3B), set: { btn_cachly: "Không" }, to: G3B.base.type === "lean-concrete" ? report({ ...G3B, base: { ...G3B.base, asphaltInterlayer: false } }) : null },
  {
    name: "KB3: sửa độ võng một điểm",
    from: KB3,
    set: { [surveyCell({ chainage: GOVERNING_POINT, col: "B" })]: 90 },
    to: oldAsphaltReport("A_benkelman", (d) => ({ ...d, points: d.points.map((p) => (p.chainage === GOVERNING_POINT ? { ...p, deflection: 90 } : p)) }))
  },
  {
    name: "KB3: loại một điểm",
    from: KB3,
    set: { [surveyCell({ chainage: GOVERNING_POINT, col: "E" })]: 0 },
    to: oldAsphaltReport("A_benkelman", (d) => ({ ...d, points: d.points.map((p) => (p.chainage === GOVERNING_POINT ? { ...p, excluded: true } : p)) }))
  },
  {
    name: "KB3: dời ranh giới đoạn",
    from: KB3,
    set: { [surveyCell({ section: "Đoạn 2" })]: 625 },
    to: oldAsphaltReport("A_benkelman", (d) => ({ ...d, boundaries: d.boundaries.map((b, k) => (k === 0 ? 625 : b)) }))
  },
  { name: "KB3: h_c = 0,30 m", from: KB3, set: { h_c: 0.3 }, to: oldAsphaltReport("A_benkelman", undefined, (x) => ({ ...x, slab: { ...x.slab, hc: 0.3 } })) },
  {
    name: "KB3: đổi sang móng hạt",
    from: KB3,
    set: { loai_mong: "Cấp phối đá dăm (móng hạt)", h_b: 0.2, E_b: 300, E_0: 45 },
    to: report({ ...KB3.input, base: { type: "granular", hb: 0.2, Eb: 300 }, E0: 45 })
  },
  { name: "KB3: thiếu nhiệt độ một điểm", from: KB3, set: { [surveyCell({ chainage: GOVERNING_POINT, col: "C" })]: null }, to: null },
  { name: "KB3: khai thêm lớp móng dưới", from: KB3, set: { h_lop: 0.2, E_lop: 300 }, to: null },
  { name: "μ_b trống", from: report(G3), set: { mu_b: null }, to: null },
  { name: "γ_r trống", from: report(G3), set: { gamma_r: null }, to: null },
  { name: "P_m trống", from: report(G3), set: { P_m: null }, to: null },
  { name: "T_g trống", from: report(G3), set: { T_g: null }, to: null },
  { name: "loại móng trống (BT nghèo không đạt ĐK3)", from: report(G3B), set: { loai_mong: null }, to: null },
  { name: "N_e trống", from: report(G3), set: { N_e: null }, to: null },
  { name: "P_max trống", from: report(G3), set: { P_max_photruc: null }, to: null },
  { name: "η trống", from: report(G3), set: { eta: null }, to: null },
  { name: "t là dấu cách", from: report(G3), set: { t_phucvu: " " }, to: null },
  ...(["B", "C", "F"] as const).map((col) => ({ name: `thành phần xe: xóa ô cột ${col}`, from: report(G3, goldenTraffic("vehicle-mix")), set: { [`Quy đổi N_e!${col}14`]: null }, to: null })),
  ...(["B", "C"] as const).map((col) => ({ name: `phổ trục: xóa ô cột ${col}`, from: report(G3, goldenTraffic("axle-spectrum")), set: { [`Quy đổi N_e!${col}14`]: null }, to: null })),
  { name: "lớp móng dưới thiếu E", from: report(G3), set: { E_lop: null }, to: null }
];
const VERDICT = { pass: "ĐẠT", fail: "KHÔNG ĐẠT", "not-required": "KHÔNG YÊU CẦU" } as const;
const ids = Object.keys(CASES);

describe.skipIf(!hasSoffice)("XLSX thẩm tra tính lại bằng LibreOffice", () => {
  beforeAll(async () => {
    mkdirSync(join(dir, "in"));
    const files: string[] = [];
    for (const [i, id] of ids.entries()) {
      const file = join(dir, "in", `case${i}.xlsx`);
      writeFileSync(file, await xlsxBytes(CASES[id]?.() ?? report(goldenInput("G1-B1.json")), { cachedResults: false }));
      files.push(file);
    }
    for (const [i, e] of EDITS.entries()) {
      const wb = buildRigidWorkbook(e.from, { cachedResults: false });
      for (const [name, value] of Object.entries(e.set)) cellOf(wb, name).value = value;
      const file = join(dir, "in", `edit${i}.xlsx`);
      await wb.xlsx.writeFile(file);
      files.push(file);
    }
    convert(files);
    for (const [i, id] of ids.entries()) books.set(id, await load(`case${i}`));
    for (const [i, e] of EDITS.entries()) books.set(e.name, await load(`edit${i}`));
  }, 240_000);
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const book = (id: string): ExcelJS.Workbook => {
    const wb = books.get(id);
    if (wb === undefined) throw new Error(`Thiếu file ${id}`);
    return wb;
  };

  describe.each(ids)("%s", (id) => {
    it("mọi đại lượng trùng lõi, ô đối chiếu báo KHỚP", () => {
      const r = CASES[id]?.();
      if (r === undefined) throw new Error(id);
      const wb = book(id);
      for (const [name, pick] of [...NUMBERS, ...CUTS]) {
        const expected = pick(r);
        if (expected === null) expect(named(wb, name), name).toBe("-");
        else close(named(wb, name), expected, name);
      }
      const v = r.strength.values;
      expect(named(wb, "mo_hinh")).toBe(v.model);
      expect(named(wb, "DK1_ketqua")).toBe(VERDICT[v.dk1]);
      expect(named(wb, "DK2_ketqua")).toBe(VERDICT[v.dk2]);
      expect(named(wb, "DK3_ketqua")).toBe(VERDICT[v.dk3]);
      expect(named(wb, "ket_luan_cuongdo")).toBe(VERDICT[v.strengthOk]);
      expect(named(wb, "doi_chieu")).toBe("KHỚP");
      expect(Number(named(wb, "sailech_max"))).toBeLessThan(1e-9);
      expect(named(wb, "thieu_nhap")).toBe(0);
      expect(checks(wb, "E")).toEqual(checks(wb, "G"));
      if (r.constructive !== null) expect(named(wb, "ket_luan_cautao")).toBe(VERDICT[r.constructive.values.constructiveOk]);
    });

    it("không ô nào lỗi công thức", () => {
      const wb = book(id);
      const errors: string[] = [];
      let formulas = 0;
      wb.eachSheet((ws) =>
        ws.eachRow((row) =>
          row.eachCell((c) => {
            if (c.type !== ExcelJS.ValueType.Formula) return;
            formulas++;
            const result: unknown = c.result;
            if (result === undefined || (typeof result === "object" && result !== null && "error" in result)) errors.push(`${ws.name}!${c.address}: ${JSON.stringify(result)}`);
          })
        )
      );
      expect(errors).toEqual([]);
      expect(formulas).toBeGreaterThan(60);
    });
  });

  // Người thẩm tra sửa ô nhập: mọi công thức phải ra đúng kết quả lõi tính cho số liệu mới, kể cả giới hạn và kết luận cấu tạo.
  it.each(EDITS.filter((e) => e.to !== null).map((e) => [e.name, e] as const))("sửa ô nhập: %s", (_, e) => {
    if (e.to === null) return;
    const wb = book(e.name);
    for (const [name, pick] of [...NUMBERS, ...CUTS]) {
      const expected = pick(e.to);
      if (expected !== null) close(named(wb, name), expected, name);
    }
    expect(named(wb, "ket_luan_cuongdo")).toBe(VERDICT[e.to.strength.values.strengthOk]);
    // Trục nặng nhất của phổ trục chỉ vào kiểm tra cấu tạo, không đổi chuỗi cường độ.
    expect(named(wb, "doi_chieu")).toBe("P_max_photruc" in e.set && Object.keys(e.set).length === 1 ? "KHỚP" : "KHÁC LÕI");
    const c = e.to.constructive;
    if (c === null) throw new Error("thiếu cấu tạo");
    expect(named(wb, "ket_luan_cautao")).toBe(VERDICT[c.values.constructiveOk]);
    // Cột E (công thức, file đã sửa) so với cột F (lõi, file dựng từ số liệu mới).
    const fresh = buildRigidWorkbook(e.to);
    expect(checks(wb, "E")).toEqual(checks(fresh, "G"));
  });

  it.each(EDITS.filter((e) => e.to === null).map((e) => [e.name] as const))("ô bắt buộc để trống: %s → #N/A, không kết luận đạt", (name) => {
    const wb = book(name);
    expect(Number(named(wb, "thieu_nhap"))).toBeGreaterThan(0);
    expect(named(wb, "DK1_ketqua")).toEqual({ error: "#N/A" });
    expect(named(wb, "ket_luan_cuongdo")).toEqual({ error: "#N/A" });
    expect(named(wb, "ket_luan_cautao")).toEqual({ error: "#N/A" });
  });

  it("tổng tỷ lệ xe khác 100%: báo cạnh kết luận cường độ", () => {
    expect(named(book("tổng tỷ lệ xe khác 100%"), "canhbao_tyle")).toBe("TỔNG TỶ LỆ KHÁC 100%");
    expect(named(book("G3 + N_e theo thành phần xe"), "canhbao_tyle")).toBe("Bằng 100%");
  });

  it("đổi h_c: kích thước thanh truyền lực báo phải tra lại bảng", () => {
    const found: string[] = [];
    book("móng hạt, h_c, E_b").getWorksheet("Cấu tạo")?.eachRow((row) => {
      if (row.getCell(1).value === "Thanh truyền lực") found.push(String(row.getCell(2).result));
    });
    expect(found).toEqual(["Đã đổi h_c hoặc B: tra lại Bảng 5, Bảng 6"]);
  });
});
