import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

export const GOLDEN_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "golden");

const scalar = z.union([z.number(), z.string(), z.boolean()]);
export const expectedEntrySchema = z.looseObject({
  value: z.union([scalar, z.null()]),
  unit: z.string().optional(),
  ref: z.string().optional(),
  cell: z.string().optional(),
  printed: z.string().optional(),
  erratum: z.string().optional(),
  /** Dung sai riêng của khóa, chặt hơn dung sai chung (ví dụ kết quả cuối của G1/G2 giữ 0,1%). */
  tolerance: z.object({ rel: z.number().positive() }).optional()
});

export const goldenFileSchema = z.looseObject({
  id: z.string().min(1),
  group: z.enum(["G1", "G2", "G3", "G4", "G5", "G6", "G7"]),
  title: z.string().min(1),
  source: z.looseObject({ type: z.enum(["standard-example", "spreadsheet", "independent-calculation"]), extractedAt: z.iso.date() }),
  tolerance: z.object({ rel: z.number().positive().max(0.01), reason: z.string().min(1) }),
  input: z.unknown().optional(),
  expected: z.record(z.string(), expectedEntrySchema).optional(),
  expectedConstructive: z.record(z.string(), expectedEntrySchema).optional(),
  expectedJoints: z.record(z.string(), expectedEntrySchema).optional(),
  /** Ma trận nhiều case (G3m): mỗi case có đầu vào, số liệu giao thông và kết quả cấu tạo/khe nối. */
  cases: z
    .record(
      z.string(),
      z.looseObject({
        input: z.unknown(),
        trafficContext: z.looseObject({ designLife: z.number(), eta: z.number(), maxAxleLoad: z.number() }).optional(),
        expectedConstructive: z.record(z.string(), expectedEntrySchema).optional(),
        expectedJoints: z.record(z.string(), expectedEntrySchema).optional()
      })
    )
    .optional(),
  spreadsheetCrossCheck: z.object({ note: z.string(), source: z.unknown(), values: z.record(z.string(), z.union([scalar, z.null()])), constructiveConclusion: z.string() }).optional(),
  errata: z
    .array(z.object({ id: z.string(), description: z.string(), decision: z.string(), needsEngineerConfirmation: z.boolean() }))
    .optional()
});
export type GoldenFile = z.infer<typeof goldenFileSchema>;

export function listGoldenFiles(): string[] {
  return readdirSync(GOLDEN_DIR)
    .filter((f) => /^G\d.*\.json$/.test(f))
    .sort();
}

export function readGoldenFile(name: string): GoldenFile {
  return goldenFileSchema.parse(JSON.parse(readFileSync(join(GOLDEN_DIR, name), "utf8")));
}
