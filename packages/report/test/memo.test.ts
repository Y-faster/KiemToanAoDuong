import { checkConstructive, computeNe, designJoints } from "@kiemtoan/tccs39";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { BRAND, FONT, PT, logoSize, readLogo, splitSymbols } from "../src/brand.js";
import { docxBytes } from "../src/docx.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildRigidWorkbook, xlsxBytes } from "../src/tccs39/workbook.js";
import { buildRigidMemo, chainageText, parseInline, publicWording, sectionDrawing, sectionLayers, type ReportDocument, type RigidReportInput } from "../src/index.js";
import { CASES, goldenInput, goldenTraffic, oldAsphaltReport, report } from "./fixtures.js";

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
      "1. Căn cứ tính toán",
      "2. Số liệu giao thông và quy đổi tải trọng trục",
      "3. Vật liệu và kết cấu áo đường dự kiến",
      "4. Tính toán ứng suất trong tấm BTXM",
      "5. Kiểm toán các điều kiện giới hạn (cường độ)",
      "6. Kiểm tra cấu tạo và phạm vi áp dụng",
      "7. Cấu tạo khe nối đề xuất",
      "8. Kết luận và kiến nghị",
      "Phụ lục A. Nhận định kỹ thuật và giá trị do kỹ sư chọn",
      "Phụ lục B. Bảng truy vết tính toán"
    ]);
    expect(doc.blocks.some((b) => b.kind === "figure")).toBe(true);
  });

  // Kỹ sư chốt 27/12/2026: thuyết minh nộp không nhắc phần mềm, phiên bản lõi hay bảng tra; cảnh báo chỉ hiện trên màn hình.
  it.each(Object.keys(CASES))("%s: không nhắc phần mềm và phiên bản", (id) => {
    const make = CASES[id];
    if (make === undefined) throw new Error(id);
    const all = texts(buildRigidMemo(make())).join("\n");
    expect(all).not.toMatch(/phần mềm|lõi tính|0\.0\.0\+test/i);
  });

  describe("đặt tấm trên mặt đường nhựa cũ (KB3)", () => {
    const r = oldAsphaltReport("A_benkelman");
    const doc = buildRigidMemo(r);
    it("có bảng E_t từng đoạn, kết quả từng đoạn và phụ lục số liệu đo", () => {
      expect(h1(doc)).toContain("Phụ lục C. Số liệu đo võng mặt đường nhựa cũ");
      expect(has(doc, "Kết quả trên từng đoạn")).toBe(true);
      expect(has(doc, "Đoạn bất lợi nhất: Đoạn 2")).toBe(true);
      expect(has(doc, "TCVN 8867:2025, áo đường mềm, xác định độ võng đàn hồi")).toBe(true);
      expect(has(doc, "Km0+825 – Km1+725")).toBe(true);
    });
    it("in mọi điểm đo, kể cả điểm đã loại", () => {
      const table = doc.blocks.flatMap((b) => (b.kind === "table" && b.head[0] === "Lý trình" ? [b] : []))[0];
      expect(table?.rows).toHaveLength(r.deflection?.result.points.length ?? -1);
      const removed = r.deflection?.input.points.filter((p) => p.excluded).length ?? 0;
      expect(removed).toBeGreaterThan(0);
      expect(table?.rows.filter((row) => row.some((c) => typeof c !== "string" && c.text === "Đã loại"))).toHaveLength(removed);
    });
    it("không ghi h_b, E_b, E_0; mục móng là do kỹ sư xác nhận, không phải thiếu số liệu", () => {
      expect(has(doc, "Mô đun đàn hồi nền đất")).toBe(false);
      expect(has(doc, "Chiều dày móng trên")).toBe(true); // dòng kiểm tra cấu tạo, chưa đánh giá
      expect(has(doc, "Tiêu chuẩn không quy định cho mặt đường nhựa cũ, kỹ sư xác nhận")).toBe(true);
      expect(sectionLayers(r.input, 0.266).map((l) => l.name)).toEqual(["Tầng mặt BTXM", "Mặt đường nhựa cũ", "Móng và nền hiện hữu"]);
    });
    it("chiều sâu cắt khe dọc giả ghi căn cứ Hình 6(b) và kỹ sư chọn, cả thuyết minh và Excel", () => {
      const row = doc.blocks.flatMap((b) => (b.kind === "table" ? b.rows : [])).map((x) => x.map((c) => (typeof c === "string" ? c : c.text))).find((x) => x.includes("Chiều sâu cắt khe dọc giả"));
      expect(row?.slice(-3)).toEqual(["89", "mm", "Hình 6(b), kỹ sư chọn"]);
      const basis: unknown[] = [];
      buildRigidWorkbook(r).getWorksheet("Cấu tạo")?.eachRow((x) => {
        if (x.getCell(1).value === "Chiều sâu cắt khe dọc giả") basis.push(x.getCell(6).value);
      });
      expect(basis).toEqual(["Hình 6(b), kỹ sư chọn"]);
    });
    it("thiếu số liệu đo võng thì không dựng hồ sơ", () => {
      expect(() => buildRigidMemo({ ...r, deflection: null })).toThrow(/đo võng/);
      expect(() => buildRigidWorkbook({ ...r, deflection: null })).toThrow(/đo võng/);
    });
    it("lớp nhựa mỏng hơn 5 cm: ghi K_t = 1, không ghi hiệu chỉnh theo nhiệt độ", () => {
      const thin = buildRigidMemo(oldAsphaltReport("A_benkelman", (d) => ({ ...d, temperature: { mode: "formula", asphaltThickness: 0.03, upperBase: "granular" } })));
      expect(has(thin, "K_t = 1; lớp nhựa cũ dày 3 cm")).toBe(true);
      expect(has(thin, "theo nhiệt độ từng điểm")).toBe(false);
    });
    it("FWD ghi lực riêng từng điểm: phụ lục có cột lực, mục 3 không ghi một lực chung", () => {
      const loads = buildRigidMemo(oldAsphaltReport("B_fwd", (d) => ({ ...d, points: d.points.map((p, i) => ({ ...p, loadKN: i % 2 === 0 ? 40 : 60 })) })));
      expect(has(loads, "lực đo từng điểm xem phụ lục")).toBe(true);
      expect(has(loads, "Lực đo (kN)")).toBe(true);
      const same = buildRigidMemo(oldAsphaltReport("B_fwd", (d) => ({ ...d, points: d.points.map((p) => ({ ...p, loadKN: 50 })) })));
      expect(has(same, "Lực đo (kN)")).toBe(false);
      expect(has(same, "lực đo 50 kN")).toBe(true);
    });
    it("lý trình làm tròn lên đủ 1000 m thì sang km kế tiếp", () => {
      expect(chainageText(999.996)).toBe("Km1+000");
      expect(chainageText(1012.5)).toBe("Km1+012,5");
    });
    it("nhãn chưa đối chiếu hồ sơ thực tế chỉ ở ngoài vùng in của Excel, không vào thuyết minh", () => {
      expect(has(doc, "chưa đối chiếu")).toBe(false);
      const ws = buildRigidWorkbook(r).getWorksheet("Đo võng");
      const cells: string[] = [];
      ws?.eachRow((row) => row.eachCell((c) => c.master === c && String(c.value).includes("chưa đối chiếu hồ sơ thực tế") && cells.push(String(c.col))));
      expect(cells).toEqual(["18"]);
      expect(ws?.pageSetup.printArea).toMatch(/^A\$1:O\$/);
    });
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

describe("Sửa theo thẩm tra độc lập: căn cứ, số nhập, cảnh báo", () => {
  const rowOf = (doc: ReportDocument, symbol: string): string[] => {
    for (const b of doc.blocks) {
      if (b.kind !== "table") continue;
      for (const r of b.rows) {
        const cells = r.map((c) => (typeof c === "string" ? c : c.text));
        if (cells[2] === symbol) return cells;
      }
    }
    throw new Error(symbol);
  };
  const appendixA = (doc: ReportDocument): string[] => {
    const from = doc.blocks.findIndex((b) => b.kind === "heading" && b.text.startsWith("Phụ lục A"));
    const to = doc.blocks.findIndex((b) => b.kind === "heading" && b.text.startsWith("Phụ lục B"));
    return doc.blocks.slice(from, to).flatMap((b) => (b.kind === "table" ? b.rows.map((r) => r.map((c) => (typeof c === "string" ? c : c.text)).join(" | ")) : []));
  };
  const G3B = goldenInput("G3b-lean-concrete.json");
  if (G3B.base.type !== "lean-concrete") throw new Error("G3b");
  const lean = G3B.base;

  it("số nhập in đủ: f_r = 4,96 không thành 5,0, f_br = 2,46 không thành 2,5, h_tk = 23,15 cm", () => {
    const doc = buildRigidMemo(report({ ...G3B, slab: { ...G3B.slab, fr: 4.96, hc: 0.2255 }, base: { ...lean, fbr: 2.46 } }));
    expect(rowOf(doc, "f_r")[3]).toBe("4,96");
    expect(rowOf(doc, "f_br")[3]).toBe("2,46");
    expect(has(doc, "f_r = 4,96 MPa, dày h_tk = 23,15 cm")).toBe(true);
    expect(texts(doc).some((t) => /f_br ≥ 2,46 MPa/.test(t))).toBe(true);
  });

  it("μ_b khác trị số của điều khoản: ghi kỹ sư nhập và liệt kê ở Phụ lục A; đúng 0,15 thì dẫn điều khoản", () => {
    const at = (muB: number) => buildRigidMemo(report({ ...G3B, base: { ...lean, muB } }));
    expect(rowOf(at(0.2), "μ_b")[5]).toBe("Kỹ sư nhập; Điều 8.4.1 nêu 0,15");
    expect(appendixA(at(0.2)).some((t) => t.startsWith("μ_b | 0,2"))).toBe(true);
    expect(rowOf(at(0.15), "μ_b")[5]).toBe("Điều 8.4.1");
    expect(appendixA(at(0.15)).some((t) => t.startsWith("μ_b"))).toBe(false);
  });

  it("E_b dẫn đúng điều khoản theo loại móng", () => {
    expect(rowOf(buildRigidMemo(report(G3B)), "E_b")[5]).toContain("Điều 9.5");
    expect(rowOf(buildRigidMemo(report(G3)), "E_b")[5]).toContain("Điều 9.3");
    expect(rowOf(buildRigidMemo(report(goldenInput("G3e-asphalt-base.json"))), "E_b")[5]).toContain("Điều 9.2");
    expect(rowOf(buildRigidMemo(report(goldenInput("G1-B1.json"))), "E_b")[5]).toContain("Điều 9.1");
  });

  it("α_c nhập đè: ghi nhập thay Bảng 10, đủ chữ số", () => {
    const row = rowOf(buildRigidMemo(report({ ...G3, slab: { ...G3.slab, alphaCOverride: 1.15e-5 } })), "α_c");
    expect(row[3]).toBe("1,15·10^−5");
    expect(row[5]).toBe("Kỹ sư nhập thay Bảng 10");
  });

  it("η, k_ch, f_L, L_đổ có trong Phụ lục A", () => {
    const base = report(G3, goldenTraffic("vehicle-mix"));
    const cost = { result: { lines: [], total: 0, currency: "VND", provisional: false }, date: "2026-12-27", region: "vùng_1" };
    const rows = appendixA(buildRigidMemo({ ...base, cost: cost as unknown as RigidReportInput["cost"] }));
    for (const s of ["η", "k_ch", "f_L", "L_đổ"]) expect(rows.some((t) => t.startsWith(`${s} |`)), s).toBe(true);
    expect(appendixA(buildRigidMemo(base)).some((t) => t.startsWith("L_đổ"))).toBe(false);
  });

  it("tổng tỷ lệ xe khác 100%: cảnh báo ngay sau kết luận", () => {
    const doc = buildRigidMemo(CASES["tổng tỷ lệ xe khác 100%"]?.() ?? report(G3));
    const i = doc.blocks.findIndex((b) => b.kind === "paragraph" && /^(KẾT LUẬN|CHƯA KẾT LUẬN)/.test(b.text));
    const next = doc.blocks[i + 1];
    expect(next?.kind === "paragraph" ? next.text : "").toContain("khác 100");
  });

  it("móng BT nghèo quy mô rất nặng, f_br dưới 2,5 MPa: kết luận không đạt cấu tạo, nêu trị số tối thiểu", () => {
    const doc = buildRigidMemo(report({ ...G3B, Ne: 3e7, base: { ...lean, fbr: 2.46 } }));
    expect(rowOf(doc, "f_br,min")[3]).toBe("2,5");
    expect(rowOf(doc, "CK f_br")[3]).toBe("KHÔNG ĐẠT");
    expect(texts(doc).some((x) => x.startsWith("KẾT LUẬN: KHÔNG ĐẠT") && x.includes("cấu tạo (1 mục)"))).toBe(true);
    expect(rowOf(buildRigidMemo(report(G3)), "CK f_br")[3]).toBe("KHÔNG XÉT");
  });

  it("h_c nhỏ nhất ngay dòng đầu khoảng quét: không khẳng định là nhỏ nhất", () => {
    const r = report(G3);
    if (r.sweep === null) throw new Error("sweep");
    const first = r.sweep.rows[0]?.hc ?? 0;
    expect(has(buildRigidMemo({ ...r, sweep: { ...r.sweep, hcMin: first } }), "không lớn hơn 18 cm, là cận dưới của khoảng quét")).toBe(true);
  });

  it("chữ người dùng nhập giữ nguyên dấu gạch dưới và dấu mũ", () => {
    const base = report(G3, goldenTraffic("vehicle-mix"));
    const doc = buildRigidMemo({ ...base, header: { ...base.header, extraBases: ["Báo cáo 12_2026/HS_KS_01"] }, traffic: base.traffic === null ? null : { ...base.traffic, sourceNote: "Đếm xe 3^2_a" } });
    const plain = texts(doc).map((t) => parseInline(t).map((x) => (x.pos === "normal" ? x.text : `<${x.text}>`)).join(""));
    expect(plain).toContain("Báo cáo 12_2026/HS_KS_01");
    expect(plain).toContain("Nguồn số liệu: Đếm xe 3^2_a.");
    expect(plain.join("")).not.toMatch(/[\uE000\uE001]/);
  });

  it("đường cao tốc, đường kính một trị số: không lặp chữ", () => {
    expect(publicWording("cấp đường expressway")).toBe("đường cao tốc");
    expect(publicWording("Ø32–32 × 450 @ 300")).toBe("Ø32 × 450 @ 300");
    expect(publicWording("Ø32–34 × 450")).toBe("Ø32–34 × 450");
  });
});

describe("Excel thẩm tra: chữ hiển thị", () => {
  it.each(Object.keys(CASES))("%s: không lộ mã nội bộ, khóa tiếng Anh", (id) => {
    const r = CASES[id]?.();
    if (r === undefined) throw new Error(id);
    buildRigidWorkbook(r).eachSheet((ws) =>
      ws.eachRow((row) =>
        row.eachCell((c) => {
          if (c.master !== c) return;
          const t = String(c.type === ExcelJS.ValueType.Formula ? c.result : c.value);
          expect(t, `${ws.name}!${c.address}`).not.toMatch(/\bU-\d+|bảng tính|kỹ sư chốt|kỹ sư chấp nhận|undefined|NaN|\[object/i);
          expect(t, `${ws.name}!${c.address}`).not.toMatch(/\b(granular|cement-treated|lean-concrete|asphalt|very-heavy|heavy|medium|light|required|warning|pass|fail|expressway|dowel)\b/);
        })
      )
    );
  });
});

describe("Excel thẩm tra: trang in", () => {
  // Kỹ sư chốt 27/12/2026: giữ phiên bản và cột đối chiếu phần mềm trong file, không đưa vào trang in.
  it.each(Object.keys(CASES))("%s: vùng in không có phiên bản, cột đối chiếu, chữ phần mềm; phần này vẫn còn trong file", (id) => {
    const r = CASES[id]?.();
    if (r === undefined) throw new Error(id);
    const outside: string[] = [];
    buildRigidWorkbook(r).eachSheet((ws) => {
      const area = /^A\$1:([A-Z]+)\$(\d+)$/.exec(ws.pageSetup.printArea ?? "");
      const lastCol = area?.[1] === undefined ? Infinity : ws.getColumn(area[1]).number;
      if (area !== null) expect(Number(area[2]), ws.name).toBe(ws.rowCount);
      ws.eachRow((row) =>
        row.eachCell((c) => {
          if (c.master !== c) return;
          const t = c.type === ExcelJS.ValueType.Formula ? `${c.formula} ${String(c.result)}` : String(c.value);
          if (Number(c.col) > lastCol) outside.push(t);
          else expect(t, `${ws.name}!${c.address}`).not.toMatch(/phần mềm|(?<!\p{L})lõi(?!\p{L})|sai lệch|sailech|đối chiếu|0\.0\.0\+test/iu);
        })
      );
    });
    expect(outside).toContain("0.0.0+test");
    expect(outside).toContain("Lõi tính");
    expect(outside.some((t) => t.endsWith("KHỚP"))).toBe(true);
  });
});

it("Excel thẩm tra: vùng in ghi trong file là tham chiếu tuyệt đối", async () => {
  const zip = await JSZip.loadAsync(await xlsxBytes(report(G3, goldenTraffic("vehicle-mix"))));
  const xml = (await zip.file("xl/workbook.xml")?.async("string")) ?? "";
  const areas = [...xml.matchAll(/_xlnm\.Print_Area"[^>]*>([^<]+)</g)].map((m) => m[1] ?? "");
  expect(areas).toHaveLength(4);
  for (const a of areas) expect(a).toMatch(/!\$A\$1:\$[A-Z]+\$\d+$/);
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

  it("mở được, có đủ chữ, khổ A4, phông thương hiệu nhúng kèm, chỉ số dưới thật và ảnh nhúng", async () => {
    const doc = buildRigidMemo(report(G3, goldenTraffic("vehicle-mix")));
    const zip = await JSZip.loadAsync(await docxBytes(doc, { rasterize: () => Promise.resolve(PNG) }));
    const xml = (await zip.file("word/document.xml")?.async("string")) ?? "";
    const styles = (await zip.file("word/styles.xml")?.async("string")) ?? "";
    const plain = xml.replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, "");
    expect(plain).toContain("8. Kết luận và kiến nghị");
    expect(plain).toContain("tỷ lệ sử dụng 9");
    expect(plain).not.toContain("σ_pr");
    expect(xml.includes('w:vertAlign w:val="subscript"')).toBe(true);
    const page = /<w:pgSz [^>]*>/.exec(xml)?.[0] ?? "";
    expect(page).toContain('w:w="11906"');
    expect(page).toContain('w:h="16838"');
    expect(styles.includes(FONT)).toBe(true);
    // Chữ Hy Lạp không có trong phông thương hiệu: phải chỉ định phông thay thế.
    expect(xml).toMatch(/<w:rFonts[^>]*w:ascii="Arial"[^>]*\/>(?:(?!<\/w:r>).)*σ/);
    const footer = (await zip.file("word/footer1.xml")?.async("string")) ?? "";
    expect(footer).toContain(`w:fill="${BRAND.navy}"`);
    expect(footer).toContain("TCCS 39:2022/TCĐBVN");
    expect((await zip.file("word/header1.xml")?.async("string")) ?? "").toContain("Đơn vị tư vấn mẫu");
    expect(Object.keys(zip.files).some((f) => f.startsWith("word/media/") && f.endsWith(".png"))).toBe(true);
  });

  it("có logo thì đầu trang đặt logo, phông nhúng đủ hai độ đậm", async () => {
    const base = report(G3);
    const logo = `data:image/png;base64,${Buffer.from(PNG).toString("base64")}`;
    const doc = buildRigidMemo({ ...base, header: { ...base.header, logo } });
    const zip = await JSZip.loadAsync(await docxBytes(doc, { fonts: { regular: new Uint8Array(64), bold: new Uint8Array(64) } }));
    expect((await zip.file("word/header1.xml")?.async("string")) ?? "").toContain("<w:drawing>");
    const table = (await zip.file("word/fontTable.xml")?.async("string")) ?? "";
    expect(table).toContain("w:embedRegular");
    expect(table).toContain("w:embedBold");
    const wb = buildRigidWorkbook({ ...base, header: { ...base.header, logo } });
    for (const ws of wb.worksheets) expect(ws.getImages(), ws.name).toHaveLength(1);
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

  it("ký hiệu vật liệu theo mẫu đã duyệt", () => {
    const hatches = (base: RigidReportInput["input"]["base"], material?: "granular" | "cement-treated") =>
      sectionLayers({ ...G3, base, subbaseLayers: [{ h: 0.15, E: 260, ...(material === undefined ? {} : { material }) }] }, 0.246).map((l) => l.hatch);
    const common = { hb: 0.18, muB: 0.2 };
    expect(hatches({ type: "granular", hb: 0.18, Eb: 300 }, "granular")).toEqual(["hatch-btxm", "hatch-cpdd1", "hatch-cpdd2", null]);
    expect(hatches({ type: "cement-treated", ...common, Eb: 1300, asphaltInterlayer: true }, "cement-treated")).toEqual(["hatch-btxm", "hatch-btn-fine", "hatch-cpdd-cem", "hatch-cpdd-cem", null]);
    expect(hatches({ type: "lean-concrete", ...common, Eb: 21000, fbr: 2.5, asphaltInterlayer: false })).toEqual(["hatch-btxm", "hatch-lean-concrete", "hatch-cpdd2", null]);
    expect(hatches({ type: "asphalt", ...common, Eb: 4000, asphaltInterlayer: false })).toEqual(["hatch-btxm", "hatch-btn-medium", "hatch-cpdd2", null]);
  });
});

describe("Nhận diện hồ sơ", () => {
  it("màu, cỡ chữ của Word, Excel trùng token bản in", () => {
    const css = readFileSync(join(import.meta.dirname, "../../ui/src/styles/tokens.css"), "utf8");
    const token = (name: string) => new RegExp(`--print-${name}: ([^;]+);`).exec(css)?.[1];
    expect(token("head")).toBe(`#${BRAND.navy.toLowerCase()}`);
    expect(token("accent")).toBe(`#${BRAND.red.toLowerCase()}`);
    expect(token("muted")).toBe(`#${BRAND.steel.toLowerCase()}`);
    expect(token("ink")).toBe(`#${BRAND.ink.toLowerCase()}`);
    expect([token("title"), token("heading"), token("size"), token("table")]).toEqual([PT.title, PT.heading, PT.body, PT.small].map((x) => `${x}pt`));
    expect(token("font")).toContain(FONT);
  });

  it("tách ký hiệu không có trong phông thương hiệu", () => {
    expect(splitSymbols("ứng suất σ ≤ 1")).toEqual([
      { text: "ứng suất ", symbol: false },
      { text: "σ", symbol: true },
      { text: " ≤ 1", symbol: false }
    ]);
  });

  it("logo giữ tỷ lệ trong khung 60 × 12 mm; dữ liệu không phải PNG thì bỏ qua", () => {
    expect(logoSize({ bytes: new Uint8Array(), base64: "", width: 870, height: 100 })).toEqual({ width: 227, height: 26 });
    expect(logoSize({ bytes: new Uint8Array(), base64: "", width: 268, height: 100 })).toEqual({ width: 122, height: 45 });
    for (const bad of ["", "data:image/png;base64,AAAA", "data:image/png;base64,***", "https://example.com/a.png"]) expect(readLogo(bad)).toBeNull();
  });
});
