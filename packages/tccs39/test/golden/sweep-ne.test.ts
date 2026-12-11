import { compareClose } from "@kiemtoan/pave-common";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { computeNe, pavementInputSchema, sweepThickness, trafficInputSchema } from "../../src/index.js";
import { GOLDEN_DIR } from "../helpers/golden.js";

const read = (name: string): unknown => JSON.parse(readFileSync(join(GOLDEN_DIR, name), "utf8"));
const cell = z.union([z.number(), z.string(), z.null()]);

/** So một giá trị: số theo sai số tương đối, chuỗi (đạt/không đạt, quy mô…) phải trùng. */
function expectMatch(actual: unknown, expected: number | string | null, label: string): void {
  if (typeof expected === "number") {
    expect(typeof actual, `${label} phải là số`).toBe("number");
    expect(compareClose(Number(actual), expected, { rel: 0.001 }).ok, `${label}: ${String(actual)} ≠ ${expected}`).toBe(true);
  } else {
    expect(actual, label).toBe(expected);
  }
}

const g5 = z
  .looseObject({
    input: z.unknown(),
    rows: z.array(z.record(z.string(), cell)).length(18),
    expected: z.record(z.string(), z.looseObject({ value: cell }))
  })
  .parse(read("G5-hc-sweep.json"));

describe("G5-hc-sweep (P1)", () => {
  const input = pavementInputSchema.parse(g5.input);
  const hcs = g5.rows.map((r) => Number(r.hc));
  const sweep = sweepThickness(input, hcs);

  it.each(g5.rows.map((r, i): [number | string | null | undefined, number] => [r.hc, i]))("h_c = %s m", (hc, i) => {
    const row = g5.rows[i] ?? {};
    const found = sweep.rows.find((r) => compareClose(r.hc, Number(hc), { rel: 1e-12 }).ok);
    expect(found, `thiếu dòng h_c=${String(hc)}`).toBeDefined();
    const actual: Record<string, unknown> = found ?? {};
    for (const [key, expected] of Object.entries(row)) {
      if (key === "row" || expected === null) continue;
      expectMatch(actual[key], expected, `h_c=${String(hc)} ${key}`);
    }
  });

  it.each(Object.entries(g5.expected))("%s", (key, entry) => {
    const summary: Record<string, unknown> = { hcMin: sweep.hcMin, hDesignFromMin: sweep.hDesignFromMin, kfBase: sweep.kfBase };
    expectMatch(summary[key], entry.value, key);
  });
});

const axleRow = z.looseObject({ p: z.number(), P: z.number(), kp: z.number(), kpTimesP: z.number() });
const vehicleRow = z.looseObject({ name: z.string(), q: z.number(), nAxles: z.number(), K: z.number(), contribution: z.number() });
const neCase = z.looseObject({
  input: z.unknown(),
  expected: z.looseObject({ axleSpectrum: z.array(axleRow), vehicleMix: z.array(vehicleRow) }).catchall(z.unknown())
});
const g6 = z.looseObject({ cases: z.record(z.string(), neCase) }).parse(read("G6-ne.json"));

describe("G6-ne (P2)", () => {
  describe.each(Object.keys(g6.cases))("N_e theo cách %s", (method) => {
    const c = g6.cases[method];
    if (c === undefined) throw new Error(`thiếu case ${method}`);
    const res = computeNe(trafficInputSchema.parse(c.input)).values;
    const values: Record<string, unknown> = res;

    it.each(["sumP", "sumKpP", "sumQ", "meanAxlesPerVehicle", "meanKPerAxle", "sumQK", "ADTTlane", "Ns1", "Ne", "trafficClass"])("%s", (key) => {
      expectMatch(values[key], cell.parse(c.expected[key]), key);
    });

    it("phổ trục Mục II từng dòng", () => {
      expect(res.axleSpectrum).toHaveLength(c.expected.axleSpectrum.length);
      c.expected.axleSpectrum.forEach((row, i) => {
        const got = res.axleSpectrum[i];
        for (const key of ["p", "P", "kp", "kpTimesP"] as const) expectMatch(got?.[key], row[key], `dòng ${i + 1} ${key}`);
      });
    });

    it("thành phần xe Mục IV từng dòng", () => {
      expect(res.vehicleMix).toHaveLength(c.expected.vehicleMix.length);
      c.expected.vehicleMix.forEach((row, i) => {
        const got = res.vehicleMix[i];
        expect(got?.name).toBe(row.name);
        for (const key of ["q", "nAxles", "K", "contribution"] as const) expectMatch(got?.[key], row[key], `${row.name} ${key}`);
      });
    });
  });
});
