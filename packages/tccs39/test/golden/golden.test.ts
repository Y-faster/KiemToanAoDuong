import { compareClose } from "@kiemtoan/pave-common";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { checkConstructive, checkRigidPavement, computeNe, designJoints, pavementInputSchema, trafficInputSchema } from "../../src/index.js";
import { GOLDEN_DIR, listGoldenFiles, readGoldenFile } from "../helpers/golden.js";
import { constructiveText, jointsText } from "../helpers/sheet-text.js";

/**
 * Golden test của lõi tccs39: P1 làm xanh G1, G2, G2b, G3 (G3b, G3c) và G5 (sweep-ne.test.ts);
 * P2 làm xanh G6 (sweep-ne.test.ts) và phần cấu tạo, khe nối ở đây. G4 chưa có nguồn (docs/decisions/0002, S-01).
 * Không sửa file golden để test qua – xem CLAUDE.md.
 */
const pavementCases = listGoldenFiles().filter((f) => /^G[123]/.test(f) && readGoldenFile(f).input !== undefined);

/*
 * Số liệu giao thông cho kiểm tra cấu tạo (t, η, trục nặng nhất). Các golden bảng tính (G2b, G3, G3b, G3c) giữ
 * nguyên sheet "Quy Doi Truc Xe (Ne)" (tools/golden-extract: chỉ ghi ô D9 = t, D15 mặc định "Suy từ thành phần xe"),
 * nên lấy từ case vehicle-mix của G6 – cùng bảng tính, cùng trạng thái.
 */
const g6 = z
  .looseObject({ cases: z.looseObject({ "vehicle-mix": z.looseObject({ input: z.unknown() }) }) })
  .parse(JSON.parse(readFileSync(join(GOLDEN_DIR, "G6-ne.json"), "utf8")));
const g6Input = trafficInputSchema.parse(g6.cases["vehicle-mix"].input);
const trafficCtx = { designLife: g6Input.designLife, eta: g6Input.eta, maxAxleLoad: computeNe(g6Input).values.maxAxleLoad };

function expectValue(actual: unknown, expected: string | number | boolean | null, rel: number, label: string): void {
  if (typeof expected === "number") {
    expect(typeof actual, `${label} phải là số`).toBe("number");
    expect(compareClose(Number(actual), expected, { rel }).ok, `${label}: lõi ${String(actual)}, golden ${expected}`).toBe(true);
  } else {
    expect(actual, label).toBe(expected);
  }
}

describe.each(pavementCases)("%s", (file) => {
  const golden = readGoldenFile(file);
  const input = pavementInputSchema.parse(golden.input);
  const entries = Object.entries(golden.expected ?? {});

  it.each(entries)("%s", (key, entry) => {
    const values: Record<string, unknown> = checkRigidPavement(input).values;
    expectValue(values[key], entry.value, entry.tolerance?.rel ?? golden.tolerance.rel, `${key} (${entry.ref ?? ""})`);
  });

  const constructive = Object.entries(golden.expectedConstructive ?? {});
  const joints = Object.entries(golden.expectedJoints ?? {});
  if (constructive.length > 0) {
    it.each(constructive)("cấu tạo: %s", (key, entry) => {
      const res = checkConstructive(input, trafficCtx).values;
      const values: Record<string, unknown> = { ...res, ...constructiveText(res) };
      expectValue(values[key], entry.value, golden.tolerance.rel, `${key} (${entry.cell ?? ""})`);
    });
  }
  if (joints.length > 0) {
    it.each(joints)("khe nối: %s", (key, entry) => {
      const values: Record<string, unknown> = jointsText(designJoints(input).values);
      expectValue(values[key], entry.value, golden.tolerance.rel, `${key} (${entry.cell ?? ""})`);
    });
  }
});

describe("số liệu giao thông dùng cho kiểm tra cấu tạo khớp golden", () => {
  it("G3 trafficContext trùng sheet Ne của G6 (t, η)", () => {
    const g3 = z
      .looseObject({ trafficContext: z.looseObject({ designLife: z.number(), eta: z.number() }) })
      .parse(JSON.parse(readFileSync(join(GOLDEN_DIR, "G3-sheet-current.json"), "utf8")));
    expect(g3.trafficContext.designLife).toBe(trafficCtx.designLife);
    expect(g3.trafficContext.eta).toBe(trafficCtx.eta);
  });
});

describe("G3m-constructive-matrix (P2)", () => {
  const golden = readGoldenFile("G3m-constructive-matrix.json");
  describe.each(Object.entries(golden.cases ?? {}))("%s", (_id, c) => {
    const input = pavementInputSchema.parse(c.input);
    const ctx = c.trafficContext;
    if (ctx === undefined) throw new Error("thiếu trafficContext");
    const cons = checkConstructive(input, { designLife: ctx.designLife, eta: ctx.eta, maxAxleLoad: ctx.maxAxleLoad }).values;
    const consValues: Record<string, unknown> = { ...cons, ...constructiveText(cons) };
    const jointValues: Record<string, unknown> = jointsText(designJoints(input).values);
    it.each(Object.entries(c.expectedConstructive ?? {}))("cấu tạo: %s", (key, entry) => {
      expectValue(consValues[key], entry.value, golden.tolerance.rel, `${key} (${entry.cell ?? ""})`);
    });
    it.each(Object.entries(c.expectedJoints ?? {}))("khe nối: %s", (key, entry) => {
      expectValue(jointValues[key], entry.value, golden.tolerance.rel, `${key} (${entry.cell ?? ""})`);
    });
  });
});
