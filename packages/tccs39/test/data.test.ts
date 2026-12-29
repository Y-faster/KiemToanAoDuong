import { describe, expect, it } from "vitest";
import { coefficient, loadTccs39Data, rawTccs39Data, tccs39DataSchema } from "../src/index.js";

describe("data/*.json – bảng tra TCCS 39:2022", () => {
  it("cả 13 file đúng schema chặt (strictObject)", () => {
    const parsed = tccs39DataSchema.safeParse(rawTccs39Data);
    expect(parsed.success, JSON.stringify(parsed.error?.issues.slice(0, 5))).toBe(true);
  });

  it("gõ sai tên trường thì schema bắt được", () => {
    const tieBars: unknown = JSON.parse(JSON.stringify(rawTccs39Data.tieBars).replace('"diameterMm"', '"diametreMm"'));
    expect(tccs39DataSchema.shape.tieBars.safeParse(tieBars).success).toBe(false);
  });

  // File đang chờ kỹ sư soát lại sau khi sửa data. 19/12/2026: trống – ba file thêm Điều 5.2.4, 6.1.2, 6.2.2, 6.2.5 đã được
  // anh Yan ký soát (đối chiếu độc lập với ảnh trang PDF tr. 12, 18–21: 19/20 đạt, 0 sai, bỏ câu viện dẫn chưa kiểm chứng).
  const PENDING_REVIEW = new Set<string>();
  // construction-lifts (TCVN 8858, 8859): anh Yan ghi nhận 27/12/2026 theo báo cáo đối chiếu của agent độc lập với bản đăng trên mạng.
  // deflection-processing (TCVN 8867): bản 2025 anh Yan ghi nhận 29/12/2026 theo báo cáo đối chiếu của agent độc lập (Bảng E.1 159/159, toán đồ đọc lại 32 điểm).
  const REVIEWED_AT = new Map<string, string>([["construction-lifts", "2026-12-27"], ["deflection-processing", "2026-12-29"]]);

  it("kỹ sư đã soát các file chưa sửa (reviewedBy, reviewedAt); file vừa sửa chờ soát lại", () => {
    for (const file of Object.values(loadTccs39Data())) {
      if (PENDING_REVIEW.has(file.id)) {
        expect(file.reviewedByEngineer, file.id).toBe(false);
        continue;
      }
      expect(file.reviewedByEngineer, file.id).toBe(true);
      expect(file.reviewedBy).toBe("anh Yan (kỹ sư)");
      expect(file.reviewedAt, file.id).toBe(REVIEWED_AT.get(file.id) ?? "2026-12-19");
    }
  });

  it("Điều 5.2.4, 6.1.2, 6.2.2, 6.2.5 có trong data, kèm nguồn", () => {
    const data = loadTccs39Data();
    const layers = Object.fromEntries(data.baseRequirements.baseSurfaceLayers.map((r) => [r.baseType, r]));
    expect(layers["lean-concrete"]?.options[0]?.minThicknessM).toBe(0.03);
    expect(layers["cement-treated"]?.options.map((o) => [o.minThicknessM, o.minRateLPerM2, o.applications])).toEqual([
      [0.01, undefined, undefined],
      [undefined, 0.2, 2]
    ]);
    expect(layers["granular"]?.work).toBe("separation-layer");
    expect(layers["asphalt"]).toBeUndefined();
    expect(data.dowels.requiredWhen.joints.map((j) => [j.joint, j.source])).toEqual([
      ["construction", "Điều 6.2.2, Hình 7"],
      ["expansion", "Điều 6.2.5, Hình 10"]
    ]);
    expect(coefficient(data, "longitudinalFalseJointPavingWidth").value).toBe(4.5);
    const cj = coefficient(data, "constructionJointCutDepthRatio");
    expect([cj.min, cj.max, cj.source]).toEqual([0.2, 0.25, "Điều 6.2.2, Hình 7"]);
    const cw = coefficient(data, "constructionJointCutWidthMm");
    expect([cw.min, cw.max]).toEqual([3, 8]);
  });

  it("reviewedByEngineer = true mà thiếu reviewedBy hoặc reviewedAt thì schema báo lỗi", () => {
    const withTieBars = (tieBars: unknown): boolean => tccs39DataSchema.safeParse({ ...rawTccs39Data, tieBars }).success;
    const json = JSON.stringify(rawTccs39Data.tieBars);
    expect(withTieBars(JSON.parse(json))).toBe(true);
    expect(withTieBars(JSON.parse(json.replace('"reviewedBy":"anh Yan (kỹ sư)",', "")))).toBe(false);
    expect(withTieBars(JSON.parse(json.replace('"reviewedAt":"2026-12-19",', "")))).toBe(false);
  });

  it("giá trị ngoài TCCS 39 có cờ: L_đổ giả định, khối lượng riêng thép theo TCVN, f_r,min có nhận định U-14", () => {
    const data = loadTccs39Data();
    expect(coefficient(data, "pourLengthPerDay").assumption).toBe(true);
    expect(coefficient(data, "steelDensity").outsideStandard).toBe(true);
    expect(coefficient(data, "frMin").engineeringJudgment).toBe(true);
  });

  it("mọi bản ghi có source", () => {
    const data = loadTccs39Data();
    for (const file of Object.values(data)) {
      for (const record of file.records) expect(record.source.trim().length).toBeGreaterThan(0);
    }
  });

  it("Bảng 11: E_c tăng đơn điệu theo f_r", () => {
    const rows = loadTccs39Data().concreteModulus.records;
    rows.slice(1).forEach((cur, i) => {
      const prev = rows[i];
      expect(cur.frMPa).toBeGreaterThan(prev?.frMPa ?? Number.POSITIVE_INFINITY);
      expect(cur.EcMPa).toBeGreaterThan(prev?.EcMPa ?? Number.POSITIVE_INFINITY);
    });
  });

  it("Bảng 10: granit 10·10^-6, cuội sỏi 11·10^-6, đá vôi 7·10^-6", () => {
    const byKey = new Map(loadTccs39Data().thermalExpansion.records.map((r) => [r.aggregate, r.alphaC]));
    expect(byKey.get("granite")).toBe(10e-6);
    expect(byKey.get("gravel")).toBe(11e-6);
    expect(byKey.get("limestone")).toBe(7e-6);
  });

  it("Bảng 1: các cấp quy mô nối tiếp, không hở", () => {
    const rows = loadTccs39Data().trafficClasses.records;
    rows.slice(1).forEach((cur, i) => expect(cur.NeMin).toBe(rows[i]?.NeMax));
  });

  it("tra hệ số theo key (Điều 8.3.1, 8.3.7)", () => {
    const data = loadTccs39Data();
    expect(coefficient(data, "kc").cases.III).toBe(1.05);
    expect(coefficient(data, "kr").cases["same-thickness"]).toBe(0.87);
    expect(coefficient(data, "ktRegression").sets).toHaveLength(2);
  });
});
