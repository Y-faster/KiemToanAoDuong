import { compareClose } from "@kiemtoan/pave-common";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GOLDEN_DIR, computeNe, sweepThickness } from "../../src/index.js";

// Đọc thô vì G5/G6 có cấu trúc riêng (rows / cases); schema chung đã kiểm ở golden-files.test.ts.
const read = (name: string): unknown => JSON.parse(readFileSync(join(GOLDEN_DIR, name), "utf8"));

describe("G5-hc-sweep (P1)", () => {
  const g5 = read("G5-hc-sweep.json");
  it("khớp từng dòng quét h_c 0,18–0,35 m", () => {
    if (typeof g5 !== "object" || g5 === null || !("rows" in g5) || !Array.isArray(g5.rows)) throw new Error("G5 sai cấu trúc");
    const rows: unknown[] = g5.rows;
    const hc = rows.map((r) => (typeof r === "object" && r !== null && "hc" in r ? Number(r.hc) : Number.NaN));
    const actual = sweepThickness("input" in g5 ? g5.input : undefined, hc);
    rows.forEach((row, i) => {
      if (typeof row !== "object" || row === null) return;
      for (const [k, v] of Object.entries(row)) {
        if (typeof v !== "number" || k === "row") continue;
        expect(compareClose(Number(actual[i]?.[k]), v, { rel: 0.001 }).ok, `h_c=${hc[i]} ${k}`).toBe(true);
      }
    });
  });
});

describe("G6-ne (P2)", () => {
  const g6 = read("G6-ne.json");
  it.each(["vehicle-mix", "axle-spectrum"])("N_e theo cách %s", (method) => {
    if (typeof g6 !== "object" || g6 === null || !("cases" in g6)) throw new Error("G6 sai cấu trúc");
    const cases: unknown = g6.cases;
    const c: unknown = typeof cases === "object" && cases !== null ? Object.entries(cases).find(([k]) => k === method)?.[1] : undefined;
    if (typeof c !== "object" || c === null || !("input" in c) || !("expected" in c)) throw new Error("thiếu case");
    const expected: unknown = c.expected;
    const res = computeNe(c.input);
    if (typeof expected !== "object" || expected === null) throw new Error("thiếu expected");
    for (const key of ["ADTTlane", "Ns1", "Ne"]) {
      const v: unknown = Object.entries(expected).find(([k]) => k === key)?.[1];
      expect(compareClose(Number(res[key]), Number(v), { rel: 0.001 }).ok, key).toBe(true);
    }
  });
});
