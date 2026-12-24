"use client";

import { priceStatus } from "@kiemtoan/pave-common";
import { Button, FieldGroup, NumberField, Panel, StatusBadge, formatNumber } from "@kiemtoan/ui";
import { Plus, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { buildPriceItem, removePrice } from "../../lib/cost";
import { PRICE_SOURCE_LABEL, PRICE_STATUS_LABEL, PRICE_UNIT_LABEL } from "../../lib/labels";
import { newPriceItem, type PriceItemDraft, type Pricing, type Project } from "../../lib/model";
import type { AppContext } from "../App";
import { CheckboxField, SelectField, TextField } from "../fields";
import { useFieldErrors, useNumberBinding, withoutRow } from "../number-binding";
import { IssueList } from "../ResultsPanel";

const UNIT_OPTIONS = (["m3", "m2", "m", "kg", "t", "cái"] as const).map((value) => ({ value, label: PRICE_UNIT_LABEL[value] }));
const SOURCE_OPTIONS = (["estimate-g8", "supplier", "other"] as const).map((value) => ({ value, label: PRICE_SOURCE_LABEL[value] }));
const NO_SUGGESTIONS = {};

/** Sổ đơn giá của dự án: đơn giá tổng hợp theo công tác, nhập tay từ dự toán G8 hoặc nguồn khác, luôn kèm nguồn. */
export function PriceBookView({ ctx, project }: { ctx: AppContext; project: Project }) {
  const { pricing } = project;
  const onChange = (next: Pricing) => ctx.dispatch({ type: "update-project", projectId: project.id, patch: { pricing: next } });
  const { invalid, onFieldError, onRemapErrors } = useFieldErrors();
  const { bind } = useNumberBinding<Pricing>(NO_SUGGESTIONS, onChange, onFieldError);
  const setItem = (i: number, patch: Partial<PriceItemDraft>): Pricing => ({ ...pricing, items: pricing.items.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
  const used = useMemo(() => new Set(Object.values(pricing.map)), [pricing.map]);

  return (
    <div className="grid grid-cols-1 gap-4">
      <Panel title="Sổ đơn giá của dự án">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <TextField label="Địa bàn áp dụng giá" value={pricing.region} placeholder="TP.HCM" onChange={(region) => onChange({ ...pricing, region })} />
          <TextField label="Ngày tính chi phí" type="date" value={pricing.costDate} onChange={(costDate) => onChange({ ...pricing, costDate })} />
        </div>
        <p className="mt-3 text-dense text-ink-2">
          Nhập đơn giá tổng hợp theo công tác (vật liệu, nhân công, máy), lấy từ dự toán G8. Giá vật liệu Sở Xây dựng công bố chưa phải đơn giá công tác nên không nhập ở đây. Các đơn giá phải
          thống nhất gồm hoặc chưa gồm VAT. Hiệu lực của đơn giá xét tại ngày tính chi phí.
        </p>
      </Panel>
      <Panel
        title="Đơn giá công tác"
        actions={
          <Button variant="primary" onClick={() => onChange({ ...pricing, items: [...pricing.items, newPriceItem()] })}>
            <Plus aria-hidden size={16} /> Thêm đơn giá
          </Button>
        }
      >
        {pricing.items.length === 0 && (
          <p className="text-dense text-ink-2">Chưa có đơn giá. Có thể mở một phương án, xuống phần Chi phí và bấm “Tạo đơn giá cho công tác chưa gán” để có sẵn tên và đơn vị.</p>
        )}
        <div data-testid="price-items">
          {pricing.items.map((d, i) => (
            <FieldGroup
              key={d.id}
              title={d.name || `Đơn giá ${i + 1}`}
              summary={d.unitPrice === null || d.unit === null ? "Chưa đủ" : `${money(d.unitPrice)} đ/${PRICE_UNIT_LABEL[d.unit]}`}
            >
              <PriceItemStatus draft={d} costDate={pricing.costDate} error={invalid[`items.${i}.unitPrice`]} used={used.has(d.id)} />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4" data-price={d.name}>
                <TextField label="Tên công tác" className="sm:col-span-2" value={d.name} onChange={(name) => onChange(setItem(i, { name }))} />
                <SelectField label="Đơn vị" value={d.unit} options={UNIT_OPTIONS} required onChange={(unit) => onChange(setItem(i, { unit }))} />
                <NumberField label="Đơn giá" unit="đ" required thousands range={{ min: 0 }} {...bind(`items.${i}.unitPrice`, d.unitPrice, (unitPrice) => setItem(i, { unitPrice }))} />
                <SelectField label="Loại nguồn" value={sourceOf(d)} options={SOURCE_OPTIONS} onChange={(sourceKind) => onChange(setItem(i, { sourceKind }))} />
                <TextField label="Tên nguồn" value={d.issuer} placeholder="Tên file dự toán G8" onChange={(issuer) => onChange(setItem(i, { issuer }))} />
                <TextField label="Số văn bản, số báo giá" value={d.documentNo} onChange={(documentNo) => onChange(setItem(i, { documentNo }))} />
                <TextField label="Kỳ giá" value={d.period} placeholder="Quý IV/2026" onChange={(period) => onChange(setItem(i, { period }))} />
                <TextField label="Ngày lập / báo giá" type="date" value={d.issuedOn} onChange={(issuedOn) => onChange(setItem(i, { issuedOn }))} />
                <TextField label="Hiệu lực từ" type="date" value={d.effectiveFrom} onChange={(effectiveFrom) => onChange(setItem(i, { effectiveFrom }))} />
                <TextField label="Hiệu lực đến" type="date" value={d.effectiveTo} onChange={(effectiveTo) => onChange(setItem(i, { effectiveTo }))} />
                <TextField label="Mã hiệu định mức" value={d.normCode} onChange={(normCode) => onChange(setItem(i, { normCode }))} />
                <TextField label="Văn bản định mức" value={d.normDocument} onChange={(normDocument) => onChange(setItem(i, { normDocument }))} />
                <TextField label="Người nhập" value={d.enteredBy} onChange={(enteredBy) => onChange(setItem(i, { enteredBy }))} />
                <TextField label="Ghi chú" className="sm:col-span-2" value={d.note} onChange={(note) => onChange(setItem(i, { note }))} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <CheckboxField
                  label="Giá giả định (chưa có nguồn chính thức)"
                  checked={d.assumption}
                  onChange={(assumption) => onChange(setItem(i, { assumption }))}
                  description="Tính được chi phí nhưng kết quả ghi là sơ bộ."
                />
                <Button
                  variant="ghost"
                  onClick={() => {
                    if (used.has(d.id) && !window.confirm(`"${d.name}" đang gán cho công tác. Xóa thì công tác đó mất đơn giá. Vẫn xóa?`)) return;
                    onRemapErrors(withoutRow("items", i));
                    onChange(removePrice(pricing, d.id));
                  }}
                >
                  <Trash2 aria-hidden size={16} /> Xóa đơn giá
                </Button>
              </div>
            </FieldGroup>
          ))}
        </div>
      </Panel>
    </div>
  );
}

const money = (x: number) => formatNumber(x, { maximumFractionDigits: 2 });

/** File có thể mang loại nguồn không dùng cho đơn giá công tác: coi như chưa chọn. */
function sourceOf(d: PriceItemDraft): (typeof SOURCE_OPTIONS)[number]["value"] | null {
  return d.sourceKind === "department-of-construction" ? null : d.sourceKind;
}

function PriceItemStatus({ draft, costDate, error, used }: { draft: PriceItemDraft; costDate: string; error: string | undefined; used: boolean }) {
  const built = buildPriceItem(draft);
  if (error !== undefined) return <IssueList title="Đơn giá gõ sai, đang giữ giá trị hợp lệ gần nhất" items={[{ label: "Đơn giá", message: error }]} />;
  if (!built.ok) return <IssueList title="Chưa dùng được" items={built.problems.map((label) => ({ label }))} />;
  const s = priceStatus(built.item, costDate);
  return (
    <p className="flex flex-wrap items-center gap-2 text-dense text-ink-2">
      {costDate !== "" && <StatusBadge status={s === "valid" ? "pass" : "near"} label={PRICE_STATUS_LABEL[s]} />}
      {!used && "Chưa gán cho công tác nào"}
    </p>
  );
}
