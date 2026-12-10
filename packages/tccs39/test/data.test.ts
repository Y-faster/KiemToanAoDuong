import { describe, expect, it } from "vitest";
import {
  concreteModulusSchema,
  listDataFiles,
  readDataFile,
  thermalExpansionSchema,
  trafficClassesSchema
} from "../src/index.js";

describe("data/*.json – bảng tra TCCS 39:2022", () => {
  const ids = listDataFiles();

  it("có đủ các bảng tra P0", () => {
    expect(ids).toEqual(
      expect.arrayContaining([
        "base-requirements",
        "coefficients",
        "concrete-modulus",
        "dowels",
        "lane-distribution",
        "lateral-distribution",
        "reliability",
        "slab-thickness-reference",
        "thermal-expansion",
        "tie-bars",
        "traffic-classes"
      ])
    );
  });

  it.each(ids)("%s: đúng schema, mọi bản ghi có source", (id) => {
    const file = readDataFile(id);
    expect(file.id).toBe(id);
    for (const record of file.records) {
      expect(record.source.trim().length).toBeGreaterThan(0);
    }
  });

  it("Bảng 11: E_c tăng đơn điệu theo f_r", () => {
    const table = concreteModulusSchema.parse(readDataFile("concrete-modulus"));
    for (let i = 1; i < table.records.length; i++) {
      const prev = table.records[i - 1];
      const cur = table.records[i];
      if (prev === undefined || cur === undefined) throw new Error("unreachable");
      expect(cur.frMPa).toBeGreaterThan(prev.frMPa);
      expect(cur.EcMPa).toBeGreaterThan(prev.EcMPa);
    }
  });

  it("Bảng 10: granit 10·10^-6, đá vôi 7·10^-6", () => {
    const table = thermalExpansionSchema.parse(readDataFile("thermal-expansion"));
    const byKey = new Map(table.records.map((r) => [r.aggregate, r.alphaC]));
    expect(byKey.get("granite")).toBe(10e-6);
    expect(byKey.get("limestone")).toBe(7e-6);
  });

  it("Bảng 1: các cấp quy mô nối tiếp, không hở", () => {
    const table = trafficClassesSchema.parse(readDataFile("traffic-classes"));
    for (let i = 1; i < table.records.length; i++) {
      expect(table.records[i]?.NeMin).toBe(table.records[i - 1]?.NeMax);
    }
  });
});
