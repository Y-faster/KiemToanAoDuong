import { compareClose } from "@kiemtoan/pave-common";
import { describe, expect, it } from "vitest";
import { checkRigidPavement, listGoldenFiles, pavementInputSchema, readGoldenFile } from "../../src/index.js";

/**
 * Golden test của lõi tccs39. Ở P0 lõi chưa cài đặt nên các test này ĐỎ có chủ đích.
 * P1 phải làm xanh G1, G2, G3, G5; P2 làm xanh G4, G6 (xem docs/plan.md).
 * Không sửa file golden để test qua – xem CLAUDE.md.
 */
const pavementCases = listGoldenFiles().filter((f) => /^G[123]/.test(f));

describe.each(pavementCases)("%s", (file) => {
  const golden = readGoldenFile(file);
  const input = pavementInputSchema.parse(golden.input);
  const entries = Object.entries(golden.expected ?? {});

  it.each(entries)("%s", (key, entry) => {
    const result = checkRigidPavement(input);
    const actual = result.values[key];
    if (typeof entry.value === "number") {
      expect(typeof actual, `${key} phải là số`).toBe("number");
      const res = compareClose(Number(actual), entry.value, { rel: golden.tolerance.rel });
      expect(res.ok, `${key}: lõi ${String(actual)}, golden ${entry.value} (${entry.ref ?? ""})`).toBe(true);
    } else {
      expect(actual).toBe(entry.value);
    }
  });
});
