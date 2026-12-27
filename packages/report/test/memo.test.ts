import { checkConstructive, computeNe, designJoints } from "@kiemtoan/tccs39";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { docxBytes } from "../src/docx.js";
import { buildRigidMemo, publicWording, sectionDrawing, type ReportDocument, type RigidReportInput } from "../src/index.js";
import { CASES, goldenInput, goldenTraffic, report } from "./fixtures.js";

const G3 = goldenInput("G3-sheet-current.json");

/** Mọi chuỗi chữ của hồ sơ, đúng như người thẩm tra đọc. */
function texts(doc: ReportDocument): string[] {
  const out = [doc.title, doc.subtitle, doc.footer, ...doc.meta.flat()];
  for (const b of doc.blocks) {
    if (b.kind === "heading" || b.kind === "paragraph") out.push(b.text);
    else if (b.kind === "bullets") out.push(...b.items);
    else if (b.kind === "table") out.push(...b.head, ...b.rows.flat().map((c) => (typeof c === "string" ? c : c.text)));
    else if (b.kind === "figure") out.push(b.caption, b.alt, ...b.svg.replace(/<[^>]+>/g, "\n").split("\n"));
    else out.push(...b.columns.flatMap((c) => [c.role, c.name]));
  }
  return out.filter((t) => t !== "");
}
const h1 = (doc: ReportDocument) => doc.blocks.flatMap((b) => (b.kind === "heading" && b.level === 1 ? [b.text] : []));
const has = (doc: ReportDocument, part: string) => texts(doc).some((t) => t.includes(part));

describe("Thuyết minh áo đường cứng", () => {
  it("đủ 8 mục theo thứ tự của mẫu, kèm phụ lục nhận định kỹ thuật và truy vết", () => {
    const doc = buildRigidMemo(report(G3, goldenTraffic("vehicle-mix")));
    expect(h1(doc)).toEqual([
      "1. CĂN CỨ TÍNH TOÁN",
      "2. SỐ LIỆU GIAO THÔNG VÀ QUY ĐỔI TẢI TRỌNG TRỤC",
      "3. VẬT LIỆU VÀ KẾT CẤU ÁO ĐƯỜNG DỰ KIẾN",
      "4. TÍNH TOÁN ỨNG SUẤT TRONG TẤM BTXM",
      "5. KIỂM TOÁN CÁC ĐIỀU KIỆN GIỚI HẠN (CƯỜNG ĐỘ)",
      "6. KIỂM TRA CẤU TẠO VÀ PHẠM VI ÁP DỤNG",
      "7. CẤU TẠO KHE NỐI ĐỀ XUẤT",
      "8. KẾT LUẬN VÀ KIẾN NGHỊ",
      "PHỤ LỤC A. NHẬN ĐỊNH KỸ THUẬT VÀ GIÁ TRỊ DO KỸ SƯ CHỌN",
      "PHỤ LỤC B. BẢNG TRUY VẾT TÍNH TOÁN",
      "PHỤ LỤC C. PHIÊN BẢN PHẦN MỀM VÀ BẢNG TRA"
    ]);
    expect(doc.blocks.some((b) => b.kind === "figure")).toBe(true);
  });

  it("G3: tỷ lệ sử dụng 97,9% và 90,7% như bảng tính gốc", () => {
    const doc = buildRigidMemo(report(G3));
    expect(has(doc, "tỷ lệ sử dụng 97,9%")).toBe(true);
    expect(has(doc, "tỷ lệ sử dụng 90,7%")).toBe(true);
  });

  it("đánh số dòng liên tục từ mục 2 đến mục 7", () => {
    const doc = buildRigidMemo(report(G3, goldenTraffic("axle-spectrum")));
    const stt = doc.blocks.flatMap((b) => (b.kind === "table" && b.head[1] === "Thông số / Đại lượng" ? b.rows.map((r) => (typeof r[0] === "object" ? r[0].text : r[0])) : []));
    expect(stt).toEqual(stt.map((_, i) => String(i + 1)));
    expect(stt.length).toBeGreaterThan(60);
  });

  describe.each(Object.keys(CASES))("%s", (id) => {
    const make = (): RigidReportInput => {
      const r = CASES[id]?.();
      if (r === undefined) throw new Error(id);
      return r;
    };

    it("không lộ mã việc nội bộ, ô bảng tính, ngày chốt, khóa tiếng Anh hay số chưa định dạng", () => {
      for (const t of texts(buildRigidMemo(make()))) {
        expect(t).not.toMatch(/\bU-\d+|bảng tính|kỹ sư chốt|kỹ sư chấp nhận|undefined|NaN|\bnull\b|\[object/i);
        expect(t).not.toMatch(/\b(granular|cement-treated|lean-concrete|asphalt|very-heavy|heavy|medium|light|required|warning|pass|fail|expressway|dowel)\b/);
        expect(t, "số lẻ dài").not.toMatch(/\d[.,]\d{9,}/);
      }
    });

    it("mọi cảnh báo engineeringJudgment có trong Phụ lục A", () => {
      const r = make();
      const doc = buildRigidMemo(r);
      const all = texts(doc);
      for (const w of r.warnings) expect(all.some((t) => t.includes(publicWording(w.message))), w.code).toBe(true);
    });

    it("mỗi bảng có số ô bằng số cột và bề rộng cộng 100%", () => {
      for (const b of buildRigidMemo(make()).blocks) {
        if (b.kind !== "table") continue;
        expect(b.widths.reduce((s, w) => s + w, 0)).toBe(100);
        for (const row of b.rows) expect(row).toHaveLength(b.head.length);
        expect(b.widths).toHaveLength(b.head.length);
      }
    });
  });

  it("không đạt: kết luận nêu đúng điều kiện không đạt", () => {
    const r = CASES["f_r nội suy, không đạt"]?.();
    if (r === undefined) throw new Error("thiếu case");
    expect(r.strength.values.strengthOk).toBe("fail");
    const doc = buildRigidMemo(r);
    expect(has(doc, "KẾT LUẬN: KHÔNG ĐẠT ĐK1")).toBe(true);
    expect(has(doc, "KẾT LUẬN: ĐẠT")).toBe(false);
  });

  it("thiếu số liệu giao thông: ghi CHƯA KẾT LUẬN, không ghi đạt", () => {
    const doc = buildRigidMemo(report(G3, undefined, { constructive: null, constructiveTraffic: null, overall: "incomplete" }));
    expect(has(doc, "CHƯA KẾT LUẬN")).toBe(true);
    expect(has(doc, "KẾT LUẬN: ĐẠT")).toBe(false);
  });

  it("thiếu tên dự án, nguồn phổ trục: ghi rõ là chưa nhập", () => {
    const base = report(G3, goldenTraffic("vehicle-mix"));
    const doc = buildRigidMemo({ ...base, header: { ...base.header, projectName: " " }, traffic: base.traffic === null ? null : { ...base.traffic, sourceNote: "" } });
    expect(doc.meta[0]).toEqual(["Dự án / Công trình", "(chưa nhập)"]);
    expect(has(doc, "chưa ghi nguồn")).toBe(true);
  });
});

describe("publicWording trên mọi công thức, căn cứ của lõi", () => {
  it("giữ số điều khoản, đổi dấu thập phân", () => {
    expect(publicWording("Điều 8.4.5, 9.2; h = 0.22 m")).toBe("Điều 8.4.5, 9.2; h = 0,22 m");
    expect(publicWording("mô hình 8.3")).toBe("mô hình 8.3");
  });
  it("không còn dấu vết nội bộ trong truy vết cấu tạo, khe nối, N_e", () => {
    const ne = computeNe(goldenTraffic("vehicle-mix"));
    const context = { designLife: 20, eta: 0.35, maxAxleLoad: 140 };
    for (const t of [...ne.trace, ...checkConstructive(G3, context).trace, ...designJoints(G3).trace]) expect(publicWording(`${t.formula}; ${t.clause}`), t.symbol).not.toMatch(/U-\d+|bảng tính|kỹ sư ch/i);
  });
});

describe("DOCX", () => {
  const PNG = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));

  it("mở được, có đủ chữ, khổ A4, phông Times New Roman, chỉ số dưới thật và ảnh nhúng", async () => {
    const doc = buildRigidMemo(report(G3, goldenTraffic("vehicle-mix")));
    const zip = await JSZip.loadAsync(await docxBytes(doc, { rasterize: () => Promise.resolve(PNG) }));
    const xml = (await zip.file("word/document.xml")?.async("string")) ?? "";
    const styles = (await zip.file("word/styles.xml")?.async("string")) ?? "";
    const plain = xml.replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, "");
    expect(plain).toContain("8. KẾT LUẬN VÀ KIẾN NGHỊ");
    expect(plain).toContain("tỷ lệ sử dụng 9");
    expect(plain).not.toContain("σ_pr");
    expect(xml.includes('w:vertAlign w:val="subscript"')).toBe(true);
    const page = /<w:pgSz [^>]*>/.exec(xml)?.[0] ?? "";
    expect(page).toContain('w:w="11906"');
    expect(page).toContain('w:h="16838"');
    expect(styles.includes("Times New Roman")).toBe(true);
    expect(Object.keys(zip.files).some((f) => f.startsWith("word/media/") && f.endsWith(".png"))).toBe(true);
  });

  it("không vẽ được hình thì ghi chú, không bỏ im lặng", async () => {
    const zip = await JSZip.loadAsync(await docxBytes(buildRigidMemo(report(G3))));
    expect(await zip.file("word/document.xml")?.async("string")).toContain("Hình không nhúng được");
  });
});

describe("Sơ đồ kết cấu", () => {
  it("SVG hợp lệ cho mọi loại móng, có chiều dày từng lớp", () => {
    for (const make of Object.values(CASES)) {
      const r = make();
      const d = sectionDrawing(r.input, r.strength.values.hDesign);
      expect(d.svg.startsWith("<svg")).toBe(true);
      expect(d.svg).not.toMatch(/NaN|undefined/);
      expect(d.heightPx).toBeGreaterThan(0);
    }
  });
});
