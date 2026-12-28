import { priceUnitSchema } from "@kiemtoan/pave-common";
import type { PavementInput } from "@kiemtoan/tccs39";
import { z } from "zod";
import raw from "../data/reference-prices.json";
import { assignPrice, type CostRow } from "./cost";
import { localDate, newPriceItem, type PriceItemDraft, type Pricing } from "./model";

/*
 * Bộ đơn giá mẫu (data/reference-prices.json): đơn giá tổng hợp lấy từ dự toán mẫu lập bằng G8, chỉ để ước tính sơ bộ.
 * Mọi đơn giá đều là giả định nên chi phí luôn ghi "SƠ BỘ". Chỉ tự gán khi vật liệu đúng với dự toán mẫu;
 * vật liệu khác thì để trống, không suy giá.
 */

const money = z.number().nonnegative();
const referenceSchema = z.strictObject({
  title: z.string().min(1),
  issuer: z.string().min(1),
  region: z.string().min(1),
  period: z.string().min(1),
  issuedOn: z.iso.date(),
  normDocument: z.string().min(1),
  basis: z.string().min(1),
  items: z.array(
    z.strictObject({
      id: z.string().startsWith("ref-"),
      name: z.string().min(1),
      unit: priceUnitSchema,
      /** Bỏ trống khi chưa có mã định mức phù hợp. */
      normCode: z.string().min(1).optional(),
      /** Công tác đã nằm trong thành phần công việc của mã này nên đơn giá riêng bằng 0. */
      includedIn: z.string().min(1).optional(),
      /** Số đơn vị khối lượng của phần mềm trong một đơn vị định mức (100 m³, tấn, 10 m). */
      unitsPerNorm: z.number().positive(),
      /** Vật liệu, nhân công, máy cho một đơn vị định mức (đồng). */
      material: money,
      labor: money,
      machine: money,
      note: z.string(),
      appliesTo: z.strictObject({
        work: z.string().min(1),
        fr: z.number().optional(),
        Eb: z.number().optional(),
        /** Mô đun đàn hồi lớp móng dưới (MPa). */
        E: z.number().optional(),
        subbaseMaterial: z.enum(["granular", "cement-treated"]).optional()
      })
    })
  )
});

export const REFERENCE_PRICES = referenceSchema.parse(raw);
type ReferenceItem = (typeof REFERENCE_PRICES)["items"][number];

function toDraft(r: ReferenceItem): PriceItemDraft {
  const { issuer, period, issuedOn, normDocument, basis } = REFERENCE_PRICES;
  return {
    ...newPriceItem(r.name, r.unit, r.id),
    unitPrice: (r.material + r.labor + r.machine) / r.unitsPerNorm,
    assumption: true,
    sourceKind: "estimate-g8",
    issuer,
    period,
    issuedOn,
    normCode: r.normCode ?? "",
    normDocument: r.normCode === undefined ? "" : normDocument,
    note: r.note === "" ? basis : `${r.note} ${basis}`
  };
}

function matches(r: ReferenceItem, work: string, input: PavementInput): boolean {
  const a = r.appliesTo;
  const layer = /^subbase:(\d+)$/.exec(work);
  if (layer !== null) {
    const l = input.subbaseLayers[Number(layer[1]) - 1];
    return a.work === "subbase" && l !== undefined && l.material === a.subbaseMaterial && (a.E === undefined || a.E === l.E);
  }
  return a.work === work && (a.fr === undefined || a.fr === input.slab.fr) && (a.Eb === undefined || (input.base.type !== "old-asphalt" && a.Eb === input.base.Eb));
}

/**
 * Thêm bộ đơn giá mẫu vào sổ và gán cho các công tác chưa có đơn giá, đúng vật liệu. Không đổi đơn giá, địa bàn, phép gán
 * người dùng đã nhập; đơn giá mẫu không khớp vật liệu vẫn có trong sổ để người dùng tự chọn.
 */
export function applyReferencePrices(pricing: Pricing, rows: readonly CostRow[], input: PavementInput, today: string = localDate()): Pricing {
  const have = new Set(pricing.items.map((i) => i.id));
  let next: Pricing = {
    ...pricing,
    region: pricing.region.trim() === "" ? REFERENCE_PRICES.region : pricing.region,
    costDate: pricing.costDate === "" ? today : pricing.costDate,
    items: [...pricing.items, ...REFERENCE_PRICES.items.filter((r) => !have.has(r.id)).map(toDraft)]
  };
  // Công tác "đã gồm trong mã BTXM" chỉ gán khi chính tấm BTXM dùng mã đó; khối lượng tấm luôn đứng đầu danh sách của lõi.
  const slab = rows.find((r) => r.line.work === "slab-concrete");
  for (const row of rows) {
    if (row.priceId !== null || row.line.quantity === 0) continue;
    const found = REFERENCE_PRICES.items.find((r) => matches(r, row.line.work, input));
    if (found?.includedIn !== undefined && next.items.find((i) => slab !== undefined && i.id === next.map[slab.key.key])?.normCode !== found.includedIn) continue;
    if (found !== undefined && next.items.some((i) => i.id === found.id && i.unit === row.line.unit)) next = assignPrice(next, row.key.key, found.id);
  }
  return next;
}
