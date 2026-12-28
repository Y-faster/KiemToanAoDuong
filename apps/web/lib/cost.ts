import {
  computeCost,
  priceItemSchema,
  type CostLine,
  type CostResult,
  type PriceBook,
  type PriceItem,
  type PriceUnit,
  type QuantityLine
} from "@kiemtoan/pave-common";
import { rigidQuantities, type PavementInput } from "@kiemtoan/tccs39";
import { formatNumber } from "@kiemtoan/ui";
import { z } from "zod";
import type { BuildResult } from "./build-input";
import { run } from "./evaluate";
import { AGGREGATE_LABEL, SUBBASE_MATERIAL_LABEL } from "./labels";
import { localDate, newPriceItem, type AlternativeDraft, type PriceItemDraft, type Pricing } from "./model";

/*
 * Chi phí trực tiếp /m² của một phương án: khối lượng do lõi sinh (rigidQuantities) × đơn giá trong sổ của dự án
 * (computeCost). Giao diện không tự nhân: chỉ gom sổ đơn giá, ánh xạ công tác → đơn giá và báo phần còn thiếu.
 * Chưa đủ đơn giá thì không có tổng (tránh đọc nhầm một phần chi phí là chi phí phương án).
 */

export type PriceItemBuild = { ok: true; item: PriceItem } | { ok: false; problems: string[] };

const PRICE_FIELD_LABEL: Record<string, string> = {
  name: "Tên công tác",
  unit: "Đơn vị",
  unitPrice: "Đơn giá",
  source: "Nguồn",
  "source.kind": "Loại nguồn",
  "source.issuer": "Tên nguồn",
  "source.issuedOn": "Ngày lập / báo giá",
  "source.period": "Kỳ giá",
  effectiveFrom: "Hiệu lực từ",
  effectiveTo: "Hiệu lực đến"
};

/** Bản nháp → PriceItem. Ô chữ để trống thì bỏ; hợp lệ hay không do priceItemSchema quyết định. */
export function buildPriceItem(d: PriceItemDraft): PriceItemBuild {
  const problems: string[] = [];
  if (d.name.trim() === "") problems.push("Chưa nhập tên công tác");
  if (d.unit === null) problems.push("Chưa chọn đơn vị");
  if (d.unitPrice === null) problems.push("Chưa nhập đơn giá");
  const text = (key: string, v: string) => (v.trim() === "" ? {} : { [key]: v });
  const hasSource = d.sourceKind !== null || [d.issuer, d.documentNo, d.period, d.issuedOn].some((x) => x.trim() !== "");
  if (hasSource && (d.sourceKind === null || d.sourceKind === "department-of-construction")) problems.push("Chưa chọn loại nguồn");
  if (hasSource && d.issuer.trim() === "") problems.push("Chưa nhập tên nguồn");
  if (problems.length > 0) return { ok: false, problems };
  const parsed = priceItemSchema.safeParse({
    id: d.id,
    name: d.name,
    unit: d.unit,
    unitPrice: d.unitPrice,
    priceType: "composite-work",
    ...(hasSource
      ? { source: { kind: d.sourceKind, issuer: d.issuer, ...text("documentNo", d.documentNo), ...text("period", d.period), ...text("issuedOn", d.issuedOn) } }
      : {}),
    ...text("effectiveFrom", d.effectiveFrom),
    ...text("effectiveTo", d.effectiveTo),
    ...text("normCode", d.normCode),
    ...text("normDocument", d.normDocument),
    ...text("enteredBy", d.enteredBy),
    assumption: d.assumption,
    ...text("note", d.note)
  });
  if (parsed.success) return { ok: true, item: parsed.data };
  return {
    ok: false,
    problems: parsed.error.issues.map((i) => (i.code === "custom" ? i.message : `${PRICE_FIELD_LABEL[i.path.join(".")] ?? i.path.join(".")} không hợp lệ`))
  };
}

export interface PriceKey {
  key: string;
  /** Đặc trưng vật liệu quyết định đơn giá, để hiện cạnh tên công tác. */
  detail: string;
  /** Tên gợi ý cho đơn giá mới khi mô tả khối lượng mang số riêng của một phương án (số lớp, đường kính theo h). */
  priceName?: string;
}

const n = (x: number): string => formatNumber(x, { maximumFractionDigits: 3 });

/**
 * Khóa gán đơn giá = công tác + đặc trưng vật liệu (f_r và cốt liệu của BTXM, loại và mô đun của lớp móng). Nhờ vậy một phép gán dùng
 * chung cho mọi phương án của dự án, còn đổi f_r hay vật liệu móng thì phải chọn lại đơn giá, không giữ giá của vật liệu cũ.
 */
export function priceKey(line: Pick<QuantityLine, "work" | "description" | "unit">, input: PavementInput): PriceKey {
  const { work } = line;
  // Hạng mục người dùng nhập: khóa theo tên và đơn vị, vì phương án nhân bản giữ nguyên id của dòng.
  if (work.startsWith("user:")) return { key: `user|${line.description.trim()}|${line.unit}`, detail: "" };
  if (work === "slab-concrete") {
    const { fr, aggregate } = input.slab;
    return { key: `${work}|fr=${fr}|${aggregate}`, detail: `f_r = ${n(fr)} MPa, cốt liệu ${AGGREGATE_LABEL[aggregate].toLowerCase()}` };
  }
  if (work.startsWith("base:") && input.base.type !== "old-asphalt") {
    const b = input.base;
    const fbr = b.type === "lean-concrete" ? { key: `|fbr=${b.fbr}`, detail: `, f_br = ${n(b.fbr)} MPa` } : { key: "", detail: "" };
    return { key: `${work}|Eb=${b.Eb}${fbr.key}`, detail: `E_b = ${n(b.Eb)} MPa${fbr.detail}` };
  }
  const layer = /^subbase:(\d+)$/.exec(work);
  const l = layer === null ? undefined : input.subbaseLayers[Number(layer[1]) - 1];
  if (l !== undefined) {
    const material = l.material === undefined ? "chưa khai báo vật liệu" : SUBBASE_MATERIAL_LABEL[l.material].toLowerCase();
    return { key: `subbase|${l.material ?? "unspecified"}|E=${l.E}`, detail: `${material}, E = ${n(l.E)} MPa`, priceName: "Móng dưới" };
  }
  // Thép tính theo kg: một đơn giá cho mọi đường kính của Bảng 6.
  if (work === "dowel-bars") return { key: work, detail: "", priceName: "Thép thanh truyền lực" };
  return { key: work, detail: "" };
}

export interface CostRow {
  line: QuantityLine;
  key: PriceKey;
  /** Mã đơn giá đang gán (còn trong sổ), null = chưa gán. */
  priceId: string | null;
  cost: CostLine | null;
  problem: string | null;
}

export type CostEvaluation =
  | { state: "no-input" }
  | { state: "error"; message: string }
  | {
      state: "ok";
      rows: CostRow[];
      /** Chỉ có khi mọi công tác có khối lượng đều có đơn giá dùng được. */
      result: CostResult | null;
      issues: string[];
      /** Số công tác có khối lượng và số công tác đã có đơn giá. */
      needed: number;
      priced: number;
    };

function bookOf(pricing: Pricing, items: PriceItem[]): PriceBook {
  return { id: "project", title: "Sổ đơn giá của dự án", region: pricing.region.trim() === "" ? "chưa ghi địa bàn" : pricing.region, currency: "VND", items };
}

export function evaluateCost(pricing: Pricing, alt: AlternativeDraft, build: BuildResult): CostEvaluation {
  if (!build.ok) return { state: "no-input" };
  const { input } = build;
  const { basis, formEdgeLengthPerM2, pourLengthPerDay } = alt.cost;
  const issues: string[] = [];
  const userLines: QuantityLine[] = [];
  alt.cost.userLines.forEach((u, i) => {
    if (u.description.trim() === "" || u.unit === null || u.quantity === null) {
      issues.push(`Hạng mục thêm ${i + 1}: nhập đủ tên, đơn vị và khối lượng`);
      return;
    }
    userLines.push({ work: `user:${u.id}`, description: u.description, unit: u.unit, quantity: u.quantity, formula: "người dùng nhập" });
  });
  const quantities = run(() =>
    rigidQuantities(input, {
      basis,
      ...(formEdgeLengthPerM2 === null ? {} : { formEdgeLengthPerM2 }),
      ...(pourLengthPerDay === null ? {} : { pourLengthPerDay }),
      userLines
    })
  );
  if (!quantities.ok) return { state: "error", message: `${quantities.message} (${quantities.code})` };

  const dateOk = z.iso.date().safeParse(pricing.costDate).success;
  if (!dateOk) issues.push("Chưa nhập ngày tính chi phí trong sổ đơn giá");
  const built = new Map(pricing.items.map((d) => [d.id, buildPriceItem(d)]));
  const book = bookOf(pricing, [...built.values()].flatMap((b) => (b.ok ? [b.item] : [])));

  const rows = quantities.result.map((line): CostRow => {
    const key = priceKey(line, input);
    const mapped = pricing.map[key.key];
    const item = mapped === undefined ? undefined : built.get(mapped);
    if (mapped === undefined || item === undefined) return { line, key, priceId: null, cost: null, problem: line.quantity === 0 ? null : "Chưa gán đơn giá" };
    if (!item.ok) return { line, key, priceId: mapped, cost: null, problem: `Đơn giá chưa đủ: ${item.problems.join("; ")}` };
    if (!dateOk) return { line, key, priceId: mapped, cost: null, problem: null };
    const one = run(() => computeCost([line], book, { [line.work]: mapped }, pricing.costDate));
    return one.ok ? { line, key, priceId: mapped, cost: one.result.lines[0] ?? null, problem: null } : { line, key, priceId: mapped, cost: null, problem: one.message };
  });

  // Khối lượng 0 (ví dụ khe dọc khi chỉ có một dải) không cần đơn giá.
  const needed = rows.filter((r) => r.line.quantity > 0);
  const priced = needed.filter((r) => r.cost !== null);
  let result: CostResult | null = null;
  if (issues.length === 0 && priced.length === needed.length) {
    const map = Object.fromEntries(needed.map((r) => [r.line.work, r.priceId ?? ""]));
    const total = run(() => computeCost(needed.map((r) => r.line), book, map, pricing.costDate));
    if (total.ok) result = total.result;
    else issues.push(total.message);
  }
  return { state: "ok", rows, result, issues, needed: needed.length, priced: priced.length };
}

/** Đơn giá trong sổ có thể gán cho một công tác: cùng đơn vị. */
export function candidates(pricing: Pricing, unit: PriceUnit): PriceItemDraft[] {
  return pricing.items.filter((i) => i.unit === unit);
}

export function assignPrice(pricing: Pricing, key: string, priceId: string | null): Pricing {
  const rest = Object.fromEntries(Object.entries(pricing.map).filter(([k]) => k !== key));
  return { ...pricing, map: priceId === null ? rest : { ...rest, [key]: priceId } };
}

export function removePrice(pricing: Pricing, id: string): Pricing {
  return { ...pricing, items: pricing.items.filter((i) => i.id !== id), map: Object.fromEntries(Object.entries(pricing.map).filter(([, v]) => v !== id)) };
}

/** Tạo dòng đơn giá trống (tên, đơn vị điền sẵn) cho các công tác chưa gán và gán luôn; người dùng chỉ còn nhập giá và nguồn. */
export function createMissingPrices(pricing: Pricing, rows: readonly CostRow[], today: string = localDate()): Pricing {
  let next: Pricing = pricing.costDate === "" ? { ...pricing, costDate: today } : pricing;
  for (const r of rows) {
    // Hai lớp móng dưới cùng vật liệu có cùng khóa: chỉ tạo một dòng.
    const assigned = next.map[r.key.key];
    if (r.line.quantity === 0 || next.items.some((i) => i.id === assigned)) continue;
    const name = r.key.priceName ?? r.line.description;
    const item = newPriceItem(r.key.detail === "" ? name : `${name} (${r.key.detail})`, r.line.unit);
    next = assignPrice({ ...next, items: [...next.items, item] }, r.key.key, item.id);
  }
  return next;
}
