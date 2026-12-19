import { describe, expect, it } from "vitest";
import { coefficient, loadTccs39Data, rawTccs39Data, tccs39DataSchema } from "../src/index.js";

describe("data/*.json – bảng tra TCCS 39:2022", () => {
  it("cả 11 file đúng schema chặt (strictObject)", () => {
    const parsed = tccs39DataSchema.safeParse(rawTccs39Data);
    expect(parsed.success, JSON.stringify(parsed.error?.issues.slice(0, 5))).toBe(true);
  });

  it("gõ sai tên trường thì schema bắt được", () => {
    const tieBars: unknown = JSON.parse(JSON.stringify(rawTccs39Data.tieBars).replace('"diameterMm"', '"diametreMm"'));
    expect(tccs39DataSchema.shape.tieBars.safeParse(tieBars).success).toBe(false);
  });

  it("kỹ sư đã soát cả 11 file (reviewedBy, reviewedAt)", () => {
    for (const file of Object.values(loadTccs39Data())) {
      expect(file.reviewedByEngineer).toBe(true);
      expect(file.reviewedBy).toBe("anh Yan (kỹ sư)");
      expect(file.reviewedAt).toBe("2026-12-19");
    }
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
