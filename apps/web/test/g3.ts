import { pavementInputSchema } from "@kiemtoan/tccs39";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

/*
 * Case G3 (bảng tính hiện hành) dùng cho test giao diện. Số liệu giao thông cho kiểm tra cấu tạo giống
 * golden.test.ts của lõi: t, η lấy từ trafficContext; trục đơn nặng nhất 140 kN là maxAxleLoad của case
 * vehicle-mix trong G6 (cùng bảng tính, cùng trạng thái) – test lõi tính lại bằng computeNe.
 */
const GOLDEN = join(import.meta.dirname, "..", "..", "..", "packages", "tccs39", "test", "golden");

const valueSchema = z.looseObject({ value: z.union([z.number(), z.string(), z.null()]) });
const g3Schema = z.looseObject({
  input: z.unknown(),
  trafficContext: z.looseObject({ designLife: z.number(), eta: z.number() }),
  expected: z.record(z.string(), valueSchema)
});

const raw = g3Schema.parse(JSON.parse(readFileSync(join(GOLDEN, "G3-sheet-current.json"), "utf8")));
export const g3Input = pavementInputSchema.parse(raw.input);
export const g3Traffic = { designLife: raw.trafficContext.designLife, eta: raw.trafficContext.eta, maxAxleLoad: 140 };
export function g3Expected(key: string): number | string | null {
  const v = raw.expected[key];
  if (v === undefined) throw new Error(`G3 thiếu ${key}`);
  return v.value;
}
