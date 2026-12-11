import { compareClose } from "@kiemtoan/pave-common";
import { describe, expect, it } from "vitest";
import { checkRigidPavement, pavementInputSchema } from "../../src/index.js";
import { listGoldenFiles, readGoldenFile } from "../helpers/golden.js";

/**
 * Golden test của lõi tccs39: P1 làm xanh G1, G2, G2b, G3 (G3b, G3c) và G5 (sweep-ne.test.ts);
 * P2 làm xanh G4, G6 và phần cấu tạo, khe nối (xem docs/plan.md).
 * Không sửa file golden để test qua – xem CLAUDE.md.
 */
const pavementCases = listGoldenFiles().filter((f) => /^G[123]/.test(f));

describe.each(pavementCases)("%s", (file) => {
  const golden = readGoldenFile(file);
  const input = pavementInputSchema.parse(golden.input);
  const entries = Object.entries(golden.expected ?? {});

  it.each(entries)("%s", (key, entry) => {
    const values: Record<string, unknown> = checkRigidPavement(input).values;
    const actual = values[key];
    if (typeof entry.value === "number") {
      expect(typeof actual, `${key} phải là số`).toBe("number");
      const rel = entry.tolerance?.rel ?? golden.tolerance.rel;
      const res = compareClose(Number(actual), entry.value, { rel });
      expect(res.ok, `${key}: lõi ${String(actual)}, golden ${entry.value} (${entry.ref ?? ""})`).toBe(true);
    } else {
      expect(actual).toBe(entry.value);
    }
  });

  const constructive = Object.keys(golden.expectedConstructive ?? {});
  const joints = Object.keys(golden.expectedJoints ?? {});
  if (constructive.length > 0) it.todo(`P2 – kiểm tra cấu tạo (${constructive.length} mục: ${constructive.join(", ")})`);
  if (joints.length > 0) it.todo(`P2 – khe nối (${joints.length} mục: ${joints.join(", ")})`);
});
