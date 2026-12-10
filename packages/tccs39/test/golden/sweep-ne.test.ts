import { compareClose } from "@kiemtoan/pave-common";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { computeNe, pavementInputSchema, sweepThickness } from "../../src/index.js";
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

const neCase = z.looseObject({ input: z.unknown(), expected: z.record(z.string(), z.unknown()) });
const g6 = z.looseObject({ cases: z.record(z.string(), neCase) }).parse(read("G6-ne.json"));

// P2: computeNe chưa cài đặt. Đổi describe.skip → describe khi làm P2 (docs/plan.md). Không sửa golden.
describe.skip("G6-ne (P2)", () => {
  it.each(Object.keys(g6.cases))("N_e theo cách %s", (method) => {
    const c = g6.cases[method];
    if (c === undefined) throw new Error(`thiếu case ${method}`);
    const res = computeNe(c.input);
    for (const key of ["ADTTlane", "Ns1", "Ne", "trafficClass"]) {
      expectMatch(res[key], cell.parse(c.expected[key]), key);
    }
  });
});
