import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { CalcError } from "@kiemtoan/pave-common";

/** Thư mục data/ của package (bảng tra TCCS 39:2022 có phiên bản và nguồn). */
export const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "data");

const nonEmpty = z.string().trim().min(1);

/** Mọi bản ghi phải có `source` (bảng/điều) – không có hằng số ẩn. */
const recordSchema = z.looseObject({ source: nonEmpty, note: z.string().optional() });

export const dataFileSchema = z.looseObject({
  id: nonEmpty,
  title: nonEmpty,
  standard: z.literal("TCCS 39:2022/TCĐBVN"),
  dataVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  source: nonEmpty,
  extractedAt: z.iso.date(),
  reviewedByEngineer: z.boolean(),
  note: z.string().optional(),
  records: z.array(recordSchema).min(1)
});
export type DataFile = z.infer<typeof dataFileSchema>;

export const concreteModulusSchema = dataFileSchema.extend({
  id: z.literal("concrete-modulus"),
  records: z.array(z.object({ frMPa: z.number(), RcMPa: z.number(), EcMPa: z.number(), source: nonEmpty })).min(2)
});

export const thermalExpansionSchema = dataFileSchema.extend({
  id: z.literal("thermal-expansion"),
  records: z.array(z.object({ aggregate: nonEmpty, label: nonEmpty, alphaC: z.number().positive(), source: nonEmpty }))
});

export const trafficClassesSchema = dataFileSchema.extend({
  id: z.literal("traffic-classes"),
  records: z.array(
    z.object({
      key: nonEmpty,
      label: nonEmpty,
      NeMin: z.number().nullable(),
      NeMax: z.number().nullable(),
      source: nonEmpty
    })
  )
});

/** Đọc và kiểm tra schema một file data/<id>.json. Ném CalcError nếu thiếu hoặc sai. */
export function readDataFile(id: string): DataFile {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(join(DATA_DIR, `${id}.json`), "utf8"));
  } catch (cause) {
    throw new CalcError("MISSING_DATA", `Không đọc được data/${id}.json`, { id, cause: String(cause) });
  }
  const parsed = dataFileSchema.safeParse(raw);
  if (!parsed.success) {
    throw new CalcError("DATA_SCHEMA", `data/${id}.json sai schema`, { id, issues: parsed.error.issues });
  }
  return parsed.data;
}

export function listDataFiles(): string[] {
  return readdirSync(DATA_DIR)
    .filter((f) => f.endsWith(".json") && !f.endsWith(".schema.json"))
    .map((f) => f.replace(/\.json$/, ""))
    .sort();
}
