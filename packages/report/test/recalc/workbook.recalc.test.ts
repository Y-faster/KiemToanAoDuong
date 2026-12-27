import ExcelJS from "exceljs";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildRigidWorkbook, xlsxBytes } from "../../src/tccs39/workbook.js";
import type { RigidReportInput } from "../../src/index.js";
import { CASES, goldenInput, report } from "../fixtures.js";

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
    // Sửa ô nhập trong file của móng gia cố xi măng thành móng hạt: công thức phải tự chuyển sang mô hình 8.3.
    const g3 = goldenInput("G3-sheet-current.json");
    const edited = buildRigidWorkbook(report(g3), { cachedResults: false });
    const set = (name: string, value: string | number) => {
      const m = /^'(.+)'!\$([A-Z]+)\$(\d+)$/.exec(edited.definedNames.getRanges(name).ranges[0] ?? "");
      const cell = edited.getWorksheet(m?.[1] ?? "")?.getCell(`${m?.[2] ?? ""}${m?.[3] ?? ""}`);
      if (cell === undefined) throw new Error(`Thiếu ô ${name}`);
      cell.value = value;
    };
    set("loai_mong", "Cấp phối đá dăm (móng hạt)");
    set("E_b", 300);
    set("h_c", 0.26);
    await edited.xlsx.writeFile(join(dir, "in", "edited.xlsx"));
    files.push(join(dir, "in", "edited.xlsx"));
    convert(files);
    for (const [i, id] of ids.entries()) books.set(id, await load(`case${i}`));
    books.set("edited", await load("edited"));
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
      for (const [name, pick] of NUMBERS) {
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
    });

    it("không ô nào lỗi công thức; kiểm tra cấu tạo bằng công thức trùng lõi", () => {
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
      const range = /^'(.+)'!\$([A-Z]+)\$(\d+):\$[A-Z]+\$(\d+)$/.exec(wb.definedNames.getRanges("khop_cautao").ranges[0] ?? "");
      if (range === null) throw new Error("Thiếu khop_cautao");
      const [, sheet = "", col = "", from = "0", to = "0"] = range;
      for (let i = Number(from); i <= Number(to); i++) expect(wb.getWorksheet(sheet)?.getCell(`${col}${i}`).result, `dòng ${i}`).toBe(1);
    });
  });

  it("sửa ô nhập (móng gia cố xi măng → móng hạt, h_c, E_b): công thức ra đúng kết quả lõi của số liệu mới, đối chiếu báo KHÁC LÕI", () => {
    const g3 = goldenInput("G3-sheet-current.json");
    const r = report({ ...g3, slab: { ...g3.slab, hc: 0.26 }, base: { type: "granular", hb: g3.base.hb, Eb: 300 } });
    const wb = book("edited");
    for (const [name, pick] of NUMBERS) {
      const expected = pick(r);
      if (expected !== null) close(named(wb, name), expected, name);
    }
    expect(named(wb, "mo_hinh")).toBe("8.3");
    expect(named(wb, "doi_chieu")).toBe("KHÁC LÕI");
  });
});
