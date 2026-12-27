"use client";

import { coefficient, loadTccs39Data } from "@kiemtoan/tccs39";
import { Button, ClauseHint, NumberField, Panel, ProvenanceTag, StatusBadge, formatNumber } from "@kiemtoan/ui";
import { BookOpen, ListPlus, Plus, Trash2 } from "lucide-react";
import { useMemo } from "react";
import type { BuildResult } from "../lib/build-input";
import { navigate } from "../lib/browser";
import { assignPrice, candidates, createMissingPrices, evaluateCost, type CostRow } from "../lib/cost";
import { PRICE_STATUS_LABEL, PRICE_UNIT_LABEL, fieldLabel } from "../lib/labels";
import { newId, type AlternativeDraft, type CostOptionsDraft, type Pricing, type UserLineDraft } from "../lib/model";
import { REFERENCE_PRICES, applyReferencePrices } from "../lib/reference-prices";
import { formatRoute } from "../lib/route";
import { SelectField, TextField } from "./fields";
import { useFieldErrors, useNumberBinding, withoutRow } from "./number-binding";
import { IssueList } from "./ResultsPanel";

const BASIS_OPTIONS = [
  { value: "calc-thickness", label: "h_c (chiều dày kiểm toán)" },
  { value: "design-thickness", label: "h_tk = h_c + 6 mm" }
] as const;
const UNIT_OPTIONS = (["m3", "m2", "m", "kg", "t", "cái"] as const).map((value) => ({ value, label: PRICE_UNIT_LABEL[value] }));
const NO_SUGGESTIONS = {};
const vnd = (x: number) => formatNumber(x, { maximumFractionDigits: 0 });

export interface CostPanelProps {
  projectId: string;
  pricing: Pricing;
  /** Phương án đã điền số giao thông của đoạn. */
  resolved: AlternativeDraft;
  build: BuildResult;
  /** Form nhập liệu đang có ô gõ sai: ẩn chi phí của số cũ, giống panel kết luận. */
  hidden: boolean;
  onPricingChange: (next: Pricing) => void;
  onCostChange: (next: CostOptionsDraft) => void;
}

/** Chi phí trực tiếp cho 1 m² mặt đường: khối lượng của lõi × đơn giá trong sổ của dự án. */
export function CostPanel({ projectId, pricing, resolved, build, hidden, onPricingChange, onCostChange }: CostPanelProps) {
  const c = resolved.cost;
  const pour = useMemo(() => coefficient(loadTccs39Data(), "pourLengthPerDay"), []);
  const { invalid, onFieldError, onRemapErrors } = useFieldErrors();
  const { bind } = useNumberBinding<CostOptionsDraft>(NO_SUGGESTIONS, onCostChange, onFieldError);
  const ev = useMemo(() => evaluateCost(pricing, resolved, build), [pricing, resolved, build]);
  const setLine = (i: number, patch: Partial<UserLineDraft>): CostOptionsDraft => ({ ...c, userLines: c.userLines.map((u, k) => (k === i ? { ...u, ...patch } : u)) });
  const errors = Object.entries(invalid);
  const withReference = useMemo(() => (build.ok && ev.state === "ok" ? applyReferencePrices(pricing, ev.rows, build.input) : null), [build, ev, pricing]);
  const hasReference = pricing.items.some((i) => REFERENCE_PRICES.items.some((r) => r.id === i.id));
  const priceRoute = { view: "prices", projectId } as const;

  return (
    <Panel
      title="Chi phí trực tiếp cho 1 m²"
      data-testid="cost-panel"
      actions={
        <a href={formatRoute(priceRoute)} className="text-dense text-primary-text underline-offset-4 hover:underline">
          Mở sổ đơn giá
        </a>
      }
    >
      {hidden || errors.length > 0 ? (
        <IssueList title="Sửa ô nhập có lỗi để tính chi phí" items={errors.map(([p, message]) => ({ label: fieldLabel(p), message }))} />
      ) : ev.state === "no-input" ? (
        <p className="text-dense text-ink-2">Nhập đủ các ô còn thiếu ở phần Kết luận (kể cả N_e) để tính khối lượng và chi phí.</p>
      ) : ev.state === "error" ? (
        <IssueList title="Không tính được khối lượng" items={[{ label: ev.message }]} />
      ) : (
        <div className="grid grid-cols-1 gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {ev.result !== null ? (
              <>
                <p className="tabular text-title font-semibold text-ink" data-testid="cost-total" data-value={ev.result.total}>
                  {vnd(ev.result.total)} đ/m²
                </p>
                {ev.result.provisional && <StatusBadge status="near" label="SƠ BỘ" />}
                {ev.result.provisional && <span className="text-dense text-ink-2">Có đơn giá giả định hoặc ngoài thời gian hiệu lực, chỉ để so sánh sơ bộ.</span>}
              </>
            ) : (
              <>
                <StatusBadge status="na" label="Chưa có tổng" />
                <span className="text-dense text-ink-2" data-testid="cost-progress">
                  Đã có đơn giá cho {ev.priced}/{ev.needed} công tác.
                </span>
                {withReference !== null && Object.keys(withReference.map).length > Object.keys(pricing.map).length && (
                  <Button onClick={() => onPricingChange(withReference)}>
                    <BookOpen aria-hidden size={16} /> Dùng đơn giá mẫu (tạm tính)
                  </Button>
                )}
                {ev.rows.some((r) => r.priceId === null && r.line.quantity > 0) && (
                  <Button
                    onClick={() => {
                      onPricingChange(createMissingPrices(pricing, ev.rows));
                      navigate(priceRoute);
                    }}
                  >
                    <ListPlus aria-hidden size={16} /> Tạo đơn giá cho công tác chưa gán
                  </Button>
                )}
              </>
            )}
          </div>
          {hasReference && (
            <p className="text-dense text-ink-2" data-testid="reference-price-note">
              Sổ có đơn giá mẫu ({REFERENCE_PRICES.region}). {REFERENCE_PRICES.basis} Công tác khác vật liệu với dự toán mẫu thì để trống, cần nhập hoặc chọn đơn giá.
            </p>
          )}
          {ev.issues.length > 0 && <IssueList title="Còn thiếu" items={ev.issues.map((label) => ({ label }))} />}
          <CostTable rows={ev.rows} pricing={pricing} onPricingChange={onPricingChange} />
          <p className="text-caption text-ink-2">
            Đơn giá gán theo công tác và vật liệu (f_r, cốt liệu, loại móng, mô đun; hạng mục thêm theo tên và đơn vị), dùng chung cho mọi phương án của dự án. Chưa gồm: thanh liên kết khe dọc, khe dãn, khe với lề gia cố, mở rộng
            móng, phần nền; nhập ở hạng mục thêm nếu cần.
          </p>
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-3 border-t border-line pt-4 sm:grid-cols-3">
        <SelectField
          label="Khối lượng BTXM tính theo"
          value={c.basis}
          options={BASIS_OPTIONS}
          onChange={(v) => onCostChange({ ...c, basis: v ?? "calc-thickness" })}
          hint={<ClauseHint clause="Điều 4.1.2">Mặc định h_c theo quyết định của kỹ sư ngày 11/12/2026.</ClauseHint>}
        />
        <NumberField
          label="Chiều dài mép ván khuôn (để trống = tự suy)"
          unit="m/m²"
          range={{ min: 0 }}
          {...bind("cost.formEdgeLengthPerM2", c.formEdgeLengthPerM2, (v) => ({ ...c, formEdgeLengthPerM2: v }))}
          hint={<ClauseHint clause="Giả định U-15">Để trống: lõi suy từ bề rộng phần xe chạy, chiều rộng tấm và khe ngừng. Máy rải ván khuôn trượt: nhập 0.</ClauseHint>}
        />
        <NumberField
          label={`Dải đổ một ngày L_đổ (để trống = ${formatNumber(pour.value)} m)`}
          unit="m"
          {...bind("cost.pourLengthPerDay", c.pourLengthPerDay, (v) => ({ ...c, pourLengthPerDay: v }))}
          hint={<ClauseHint clause="Giả định U-15">Chỉnh theo năng lực, điều kiện thi công; quyết định số khe ngừng.</ClauseHint>}
        />
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3">
        {c.userLines.map((u, i) => (
          <div key={u.id} className="grid grid-cols-1 gap-3 rounded-control border border-line p-3 sm:grid-cols-[minmax(0,5fr)_minmax(0,2fr)_minmax(0,3fr)_auto]">
            <TextField label={`Hạng mục thêm ${i + 1}`} value={u.description} placeholder="Lu lèn nền K98" onChange={(description) => onCostChange(setLine(i, { description }))} />
            <SelectField label="Đơn vị" value={u.unit} options={UNIT_OPTIONS} required onChange={(unit) => onCostChange(setLine(i, { unit }))} />
            <NumberField label="Khối lượng cho 1 m²" required range={{ min: 0 }} {...bind(`userLines.${i}.quantity`, u.quantity, (quantity) => setLine(i, { quantity }))} />
            <Button
              variant="ghost"
              className="self-start sm:mt-6"
              aria-label={`Xóa hạng mục thêm ${i + 1}`}
              onClick={() => {
                onRemapErrors(withoutRow("userLines", i));
                onCostChange({ ...c, userLines: c.userLines.filter((_, k) => k !== i) });
              }}
            >
              <Trash2 aria-hidden size={16} />
            </Button>
          </div>
        ))}
        <div>
          <Button variant="ghost" onClick={() => onCostChange({ ...c, userLines: [...c.userLines, { id: newId(), description: "", unit: null, quantity: null }] })}>
            <Plus aria-hidden size={16} /> Thêm hạng mục (lu nền, vải địa…)
          </Button>
        </div>
      </div>
    </Panel>
  );
}

function CostTable({ rows, pricing, onPricingChange }: { rows: readonly CostRow[]; pricing: Pricing; onPricingChange: (next: Pricing) => void }) {
  return (
    <div className="plate overflow-x-auto rounded-control">
      <table className="w-full text-dense" data-testid="cost-table">
        <thead className="text-ink-2">
          <tr className="border-b border-line text-left">
            <th className="px-3 py-2 font-medium">Công tác</th>
            <th className="px-3 py-2 text-right font-medium">Khối lượng</th>
            <th className="px-3 py-2 font-medium">Đơn giá áp dụng</th>
            <th className="px-3 py-2 text-right font-medium">Đơn giá (đ)</th>
            <th className="px-3 py-2 text-right font-medium">Thành tiền (đ)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const list = candidates(pricing, r.line.unit);
            const current = pricing.items.find((i) => i.id === r.priceId);
            // Đơn giá đã gán mà đổi đơn vị vẫn phải hiện trong ô chọn, để người dùng thấy và chọn lại.
            const options = current === undefined || list.includes(current) ? list : [current, ...list];
            return (
              <tr key={r.line.work} className="border-b border-line align-top last:border-b-0" data-work={r.line.work}>
                <td className="px-3 py-1.5 text-ink">
                  {r.line.description}
                  {r.key.detail !== "" && <span className="text-ink-2"> · {r.key.detail}</span>}
                  <details className="text-caption text-ink-2">
                    <summary className="cursor-pointer">Diễn giải khối lượng</summary>
                    {r.line.formula}
                  </details>
                </td>
                <td className="tabular px-3 py-1.5 text-right whitespace-nowrap text-ink">
                  {formatNumber(r.line.quantity, { maximumFractionDigits: 4 })} {PRICE_UNIT_LABEL[r.line.unit]}
                </td>
                <td className="px-3 py-1.5">
                  <select
                    aria-label={`Đơn giá cho ${r.line.description}`}
                    className="h-row-compact w-full min-w-48 rounded-control border border-line-2 bg-plate px-2 text-ink outline-none focus:border-selection-ring"
                    value={r.priceId ?? ""}
                    onChange={(e) => onPricingChange(assignPrice(pricing, r.key.key, e.target.value === "" ? null : e.target.value))}
                  >
                    <option value="">Chưa gán</option>
                    {options.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name || "Chưa đặt tên"}
                      </option>
                    ))}
                  </select>
                  {r.problem !== null && r.priceId !== null && <p className="mt-1 text-caption text-fail">{r.problem}</p>}
                  {r.cost !== null && r.cost.priceStatus === "assumption" && <ProvenanceTag kind="assumption" className="mt-1" />}
                  {r.cost !== null && (r.cost.priceStatus === "expired" || r.cost.priceStatus === "not-yet-effective") && (
                    <StatusBadge status="near" label={PRICE_STATUS_LABEL[r.cost.priceStatus]} className="mt-1" />
                  )}
                </td>
                <td className="tabular px-3 py-1.5 text-right text-ink">{r.cost === null ? "—" : formatNumber(r.cost.unitPrice, { maximumFractionDigits: 2 })}</td>
                <td className="tabular px-3 py-1.5 text-right text-ink">{r.cost === null ? (r.line.quantity === 0 ? "0" : "—") : vnd(r.cost.amount)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
