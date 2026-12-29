"use client";

import type { VariantOutcome } from "@kiemtoan/optimizer";
import { NumberField, Panel, StatusBadge, UtilizationBar, displayStatus, formatNumber, formatRatio, type CoreVerdict } from "@kiemtoan/ui";
import { useMemo, useState, type ReactNode } from "react";
import { MAX_COMPARE, MIN_COMPARE, compareColumns, delta, otherDifferences, sensitivityOf, type CompareColumn } from "../../lib/compare";
import { SUPERSEDED_NOTE, UNVERIFIED_LABEL, UNVERIFIED_NOTE } from "../../lib/deflection";
import type { OverallVerdict } from "../../lib/evaluate";
import { AGGREGATE_LABEL, BASE_TYPE_LABEL, ROAD_CLASS_LABEL, SHOULDER_LABEL, fieldLabel } from "../../lib/labels";
import type { Project, Segment } from "../../lib/model";
import { formatRoute } from "../../lib/route";
import type { SuggestionMap } from "../../lib/suggestions";
import type { AppContext } from "../App";
import { CheckboxField, SelectField } from "../fields";
import { useFieldErrors, useNumberBinding } from "../number-binding";

const vnd = (x: number): string => formatNumber(x, { maximumFractionDigits: 0 });
const num = (x: number | null): string => (x === null ? "—" : formatNumber(x, { maximumFractionDigits: 3 }));
const VERDICT: Record<OverallVerdict, { status: "pass" | "fail" | "na"; label: string }> = {
  pass: { status: "pass", label: "ĐẠT" },
  fail: { status: "fail", label: "KHÔNG ĐẠT" },
  incomplete: { status: "na", label: "Chưa đủ dữ liệu" },
  error: { status: "fail", label: "Lỗi đầu vào" }
};
const SENSITIVITY_HINT: SuggestionMap = {
  margin: { text: "Đổi từng tham số một; TCCS 39 không quy định biên này.", source: "kỹ sư chọn", fills: [0.1, 0.2].map((value) => ({ label: `±${formatRatio(value)}`, value })) }
};

/** So sánh 2–6 phương án đã lưu của đoạn, tô chênh lệch so với phương án gốc, kèm độ nhạy tham số. */
export function CompareView({ project, segment }: { ctx: AppContext; project: Project; segment: Segment }) {
  const [ids, setIds] = useState<string[]>(() => segment.alternatives.slice(0, MAX_COMPARE).map((a) => a.id));
  const [baselineId, setBaselineId] = useState<string | null>(segment.alternatives[0]?.id ?? null);
  const columns = useMemo(() => compareColumns(segment, ids, project.pricing), [segment, ids, project.pricing]);
  const baseline = columns.find((c) => c.alternative.id === baselineId) ?? columns[0];
  const full = ids.length >= MAX_COMPARE;

  return (
    <div className="grid grid-cols-1 gap-4">
      <Panel title={`Chọn ${MIN_COMPARE}–${MAX_COMPARE} phương án`}>
        <div className="grid gap-4">
          <div className="flex flex-wrap gap-x-5 gap-y-2" data-testid="compare-pick">
            {segment.alternatives.map((a) => (
              <CheckboxField
                key={a.id}
                label={a.name || "Chưa đặt tên"}
                checked={ids.includes(a.id)}
                // Giữ thứ tự của đoạn tuyến để cột không nhảy chỗ khi bỏ chọn rồi chọn lại.
                onChange={(on) => setIds((cur) => (on ? (full ? cur : segment.alternatives.map((x) => x.id).filter((id) => id === a.id || cur.includes(id))) : cur.filter((id) => id !== a.id)))}
              />
            ))}
          </div>
          {full && segment.alternatives.length > MAX_COMPARE && <p className="text-dense text-ink-2">Đang chọn tối đa {MAX_COMPARE} phương án: bỏ bớt một phương án để chọn phương án khác.</p>}
          {columns.length > 0 && (
            <SelectField label="So với phương án" className="sm:max-w-sm" value={baseline?.alternative.id ?? null} options={columns.map((c) => ({ value: c.alternative.id, label: c.alternative.name || "Chưa đặt tên" }))} onChange={setBaselineId} />
          )}
        </div>
      </Panel>
      {columns.length < MIN_COMPARE || baseline === undefined ? (
        <p className="glass rounded-card p-5 text-ink-2">Chọn ít nhất {MIN_COMPARE} phương án để so sánh.</p>
      ) : (
        <>
          <CompareTable columns={columns} baseline={baseline} href={(id) => formatRoute({ view: "alternative", projectId: project.id, segmentId: segment.id, alternativeId: id })} />
          <Sensitivity columns={columns} />
        </>
      )}
    </div>
  );
}

function Ratio({ verdict, ratio }: { verdict: CoreVerdict; ratio: number | null }) {
  const status = displayStatus(verdict, ratio);
  if (ratio === null) return <StatusBadge status={status} />;
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className="tabular">{formatRatio(ratio)}</span>
      <StatusBadge status={status} />
    </span>
  );
}

function strengthOf(c: CompareColumn) {
  return c.evaluation.strength?.ok === true ? c.evaluation.strength.result.values : null;
}

function subbaseText(c: CompareColumn): string {
  const layers = c.resolved.subbaseLayers;
  return layers.length === 0 ? "không" : layers.map((l) => `${num(l.h)} (E ${num(l.E)})`).join(" + ");
}

function CompareTable({ columns, baseline, href }: { columns: readonly CompareColumn[]; baseline: CompareColumn; href: (id: string) => string }) {
  /** Hàng số liệu đầu vào: chữ khác phương án gốc thì in đậm và có dấu ≠. */
  const plain = (label: string, text: (c: CompareColumn) => string) => (
    <Row label={label} columns={columns}>
      {(c) => {
        const differs = c !== baseline && text(c) !== text(baseline);
        return (
          <span className={differs ? "font-semibold text-ink" : "text-ink-2"}>
            {differs && <span title="Khác phương án gốc">≠ </span>}
            {text(c)}
          </span>
        );
      }}
    </Row>
  );
  const totals = columns.flatMap((c) => (c.total === null ? [] : [c.total]));
  const maxTotal = Math.max(0, ...totals);
  return (
    <Panel title="Bảng so sánh">
      <div className="plate overflow-x-auto rounded-control">
        <table className="w-full text-dense" data-testid="compare-table">
          <thead>
            <tr className="border-b border-line text-left align-top">
              <th className="px-3 py-2 font-medium text-ink-2">Chỉ tiêu</th>
              {columns.map((c) => (
                <th key={c.alternative.id} className="min-w-44 px-3 py-2 font-semibold text-ink">
                  <a href={href(c.alternative.id)} className="hover:text-primary-text">
                    {c.alternative.name || "Chưa đặt tên"}
                  </a>
                  {c === baseline && <span className="block text-caption font-normal text-ink-2">phương án gốc</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <Row label="Kết luận" columns={columns}>
              {(c) => <StatusBadge status={VERDICT[c.verdict].status} label={VERDICT[c.verdict].label} />}
            </Row>
            <Row label="Chi phí /m²" columns={columns} testId="compare-cost">
              {(c) => <CostCell c={c} baseline={baseline} max={maxTotal} />}
            </Row>
            <Row label="Tỷ lệ sử dụng lớn nhất" columns={columns} testId="compare-ratio">
              {(c) => {
                const v = strengthOf(c);
                if (v === null || c.maxRatio === null) return <span className="text-ink-2">—</span>;
                const d = delta(c.maxRatio, baseline.maxRatio);
                return (
                  <div className="grid gap-1.5">
                    <span className="tabular text-ink">{formatRatio(c.maxRatio)}</span>
                    <UtilizationBar className="w-40" ratio={c.maxRatio} status={displayStatus(v.strengthOk, c.maxRatio)} label={`Tỷ lệ sử dụng lớn nhất, ${c.alternative.name}`} />
                    {c !== baseline && d !== null && <Delta value={d} zero={5e-4} text={`${formatNumber(Math.abs(d) * 100, { maximumFractionDigits: 1 })} điểm %`} />}
                  </div>
                );
              }}
            </Row>
            <Row label="ĐK1 (mỏi)" columns={columns}>{(c) => { const v = strengthOf(c); return v === null ? "—" : <Ratio verdict={v.dk1} ratio={v.dk1Ratio} />; }}</Row>
            <Row label="ĐK2 (trục nặng nhất)" columns={columns}>{(c) => { const v = strengthOf(c); return v === null ? "—" : <Ratio verdict={v.dk2} ratio={v.dk2Ratio} />; }}</Row>
            <Row label="ĐK3 (móng BT nghèo)" columns={columns}>{(c) => { const v = strengthOf(c); return v === null ? "—" : <Ratio verdict={v.dk3} ratio={v.dk3Ratio} />; }}</Row>
            <Row label="Cấu tạo" columns={columns}>
              {(c) => {
                const k = c.evaluation.constructive;
                if (k === null) return <StatusBadge status="na" label="Chưa đánh giá" />;
                if (!k.ok) return <StatusBadge status="fail" label="Lỗi" />;
                const { constructiveOk, warningCount } = k.result.values;
                return (
                  <span className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={constructiveOk} />
                    {warningCount > 0 && <span className="text-near">{warningCount} cảnh báo</span>}
                  </span>
                );
              }}
            </Row>
            {plain("f_r (MPa)", (c) => num(c.resolved.slab.fr))}
            {plain("Chiều dày tấm h_c (m)", (c) => num(c.resolved.slab.hc))}
            {plain("E_c (MPa)", (c) => (c.resolved.slab.EcTest === null ? "tra Bảng 11" : `thí nghiệm ${vnd(c.resolved.slab.EcTest)}`))}
            {plain("Cốt liệu", (c) => (c.resolved.slab.aggregate === null ? "—" : AGGREGATE_LABEL[c.resolved.slab.aggregate]))}
            {plain("Móng trên", (c) => (c.resolved.base.type === null ? "—" : BASE_TYPE_LABEL[c.resolved.base.type]))}
            {plain("h_b (m) · E_b (MPa)", (c) => `${num(c.resolved.base.hb)} · ${num(c.resolved.base.Eb)}`)}
            {columns.some((c) => c.resolved.oldAsphaltSections !== undefined) && plain("E_t từ đo võng (MPa)", (c) => c.resolved.oldAsphaltSections?.map((s) => `${s.name}: ${formatNumber(s.Et, { maximumFractionDigits: 1 })}`).join("; ") || "—")}
            {plain("Lớp BTN cách ly", (c) => (c.resolved.base.asphaltInterlayer ? "có" : "không"))}
            {plain("Móng dưới (m)", subbaseText)}
            {plain("Tấm L × B (m)", (c) => `${num(c.resolved.L)} × ${num(c.resolved.B)}`)}
            {plain("Lề", (c) => (c.resolved.shoulder === null ? "—" : SHOULDER_LABEL[c.resolved.shoulder]))}
            {plain("Cấp đường", (c) => (c.resolved.roadClass === null ? "—" : ROAD_CLASS_LABEL[c.resolved.roadClass]))}
            {plain("Hệ số độ tin cậy γ_r", (c) => num(c.resolved.gammaR))}
            {plain("T_g (°C/cm)", (c) => num(c.resolved.Tg === null ? null : c.resolved.Tg / 100))}
            {plain("N_e (lần/làn)", (c) => (c.resolved.Ne === null ? "—" : vnd(c.resolved.Ne)))}
            {plain("P_m (kN)", (c) => num(c.resolved.Pm))}
            {plain("E_0 (MPa)", (c) => num(c.resolved.E0))}
            {plain("Khối lượng BTXM tính theo", (c) => (c.resolved.cost.basis === "calc-thickness" ? "h_c" : "h_tk"))}
            <Row label="Còn khác phương án gốc ở" columns={columns} testId="compare-other">
              {(c) => (c === baseline ? "—" : otherDifferences(c.resolved, baseline.resolved).join("; ") || <span className="text-ink-2">không có</span>)}
            </Row>
          </tbody>
        </table>
      </div>
      {columns.some((c) => c.cost.state === "ok" && c.cost.result?.provisional === true) && (
        <p className="mt-2 text-dense text-ink-2">Chi phí ghi “sơ bộ” có đơn giá giả định hoặc ngoài thời gian hiệu lực.</p>
      )}
      {columns.some((c) => c.resolved.oldAsphaltSections !== undefined) && (
        <p className="mt-2 text-dense text-near">
          {UNVERIFIED_LABEL}: {UNVERIFIED_NOTE} {SUPERSEDED_NOTE} {[...new Set(columns.flatMap((c) => c.deflectionAlerts.map((w) => w.message)))].join(" ")}
        </p>
      )}
      {columns.some((c) => c.trafficAlerts.length > 0) && <p className="mt-2 text-dense text-near">{[...new Set(columns.flatMap((c) => c.trafficAlerts.map((w) => w.message)))].join(" ")}</p>}
    </Panel>
  );
}

function Row({ label, columns, children, testId }: { label: string; columns: readonly CompareColumn[]; children: (c: CompareColumn) => ReactNode; testId?: string }) {
  return (
    <tr className="border-b border-line align-top last:border-b-0" data-testid={testId}>
      <th scope="row" className="px-3 py-2 text-left font-medium text-ink-2">
        {label}
      </th>
      {columns.map((c) => (
        <td key={c.alternative.id} className="px-3 py-2 text-ink">
          {children(c)}
        </td>
      ))}
    </tr>
  );
}

/** Chênh lệch: ▼ xanh khi giảm (rẻ hơn, dư hơn), ▲ đỏ khi tăng; luôn kèm mũi tên và chữ. */
function Delta({ value, zero, text }: { value: number; zero: number; text: string }) {
  if (Math.abs(value) < zero) return <span className="text-caption text-ink-2">như phương án gốc</span>;
  return (
    <span className={`tabular text-caption ${value < 0 ? "text-pass" : "text-fail"}`}>
      {value < 0 ? "▼ giảm" : "▲ tăng"} {text}
    </span>
  );
}

function CostCell({ c, baseline, max }: { c: CompareColumn; baseline: CompareColumn; max: number }) {
  if (c.cost.state !== "ok" || c.total === null) {
    return <span className="text-ink-2">{c.cost.state === "ok" ? `Có giá ${c.cost.priced}/${c.cost.needed} công tác` : "—"}</span>;
  }
  const d = delta(c.total, baseline.total);
  return (
    <div className="grid gap-1.5">
      <span className="tabular whitespace-nowrap text-ink">
        {vnd(c.total)} đ{c.cost.result?.provisional === true && <span className="text-near"> · sơ bộ</span>}
      </span>
      {/* Khung rộng cố định: các cột rộng khác nhau vẫn so được chiều dài thanh. */}
      <div aria-hidden className="w-40">
        <div className="h-2 rounded-r-sm bg-opt-feasible" style={{ width: `${max > 0 ? (c.total / max) * 100 : 0}%` }} />
      </div>
      {c !== baseline && d !== null && (
        <Delta value={d} zero={0.5} text={`${vnd(Math.abs(d))} đ${baseline.total !== null && baseline.total > 0 ? ` (${formatNumber(Math.abs(d) / baseline.total, { style: "percent", maximumFractionDigits: 1 })})` : ""}`} />
      )}
    </div>
  );
}

interface MarginDraft {
  margin: number | null;
}

function Sensitivity({ columns }: { columns: readonly CompareColumn[] }) {
  const [draft, setDraft] = useState<MarginDraft>({ margin: null });
  const { invalid, onFieldError } = useFieldErrors();
  const { field } = useNumberBinding<MarginDraft>(SENSITIVITY_HINT, setDraft, onFieldError);
  const margin = Object.keys(invalid).length > 0 ? null : draft.margin;
  const rows = useMemo(() => (margin === null ? null : columns.map((c) => ({ c, rows: sensitivityOf(c, margin) }))), [columns, margin]);
  const ids = [...new Set(rows?.flatMap((r) => r.rows?.map((x) => x.id) ?? []) ?? [])];
  return (
    <Panel title="Độ nhạy tham số">
      <div className="grid gap-4">
        <NumberField className="sm:max-w-sm" label="Biên thay đổi ±" unit="%" factor={100} range={{ min: 0.01, max: 0.5 }} {...field("margin", draft.margin, (m) => ({ margin: m }))} />
        {margin !== null && rows !== null && (
          <>
            <div className="plate overflow-x-auto rounded-control">
              <table className="w-full text-dense" data-testid="sensitivity-table">
                <thead className="text-ink-2">
                  <tr className="border-b border-line text-left align-top">
                    <th className="px-3 py-2 font-medium">Tham số</th>
                    {rows.map(({ c }) => (
                      <th key={c.alternative.id} className="min-w-44 px-3 py-2 font-medium">
                        {c.alternative.name || "Chưa đặt tên"}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-line align-top">
                    <th scope="row" className="px-3 py-2 text-left font-medium text-ink-2">
                      Hiện tại
                    </th>
                    {rows.map(({ c }) => (
                      <td key={c.alternative.id} className="tabular px-3 py-2 text-ink">
                        {c.maxRatio === null ? "—" : formatRatio(c.maxRatio)}
                      </td>
                    ))}
                  </tr>
                  {ids.map((id) => (
                    <tr key={id} className="border-b border-line align-top last:border-b-0" data-parameter={id}>
                      <th scope="row" className="px-3 py-2 text-left font-medium text-ink-2">
                        {fieldLabel(id)}
                      </th>
                      {rows.map(({ c, rows: list }) => {
                        const r = list?.find((x) => x.id === id);
                        return (
                          <td key={c.alternative.id} className="px-3 py-2">
                            {r === undefined ? (
                              "—"
                            ) : (
                              <div className="grid gap-1">
                                <Side sign="−" margin={margin} outcome={r.low} />
                                <Side sign="+" margin={margin} outcome={r.high} />
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-caption text-ink-2">Tỷ lệ sử dụng lớn nhất của ĐK1–3 do lõi tính lại, mỗi lần đổi một tham số. Đổi f_r thì E_c tra lại Bảng 11, trừ phương án dùng E_c thí nghiệm (giữ nguyên E_c). Không xét lại cấu tạo.</p>
          </>
        )}
      </div>
    </Panel>
  );
}

function Side({ sign, margin, outcome }: { sign: "−" | "+"; margin: number; outcome: VariantOutcome }) {
  return (
    <span className="flex flex-wrap items-center gap-2 text-ink">
      <span className="tabular w-12 text-ink-2">
        {sign}
        {formatRatio(margin)}
      </span>
      {outcome.state === "ok" ? (
        <>
          <span className="tabular">{formatRatio(outcome.ratio)}</span>
          <StatusBadge status={displayStatus(outcome.pass ? "pass" : "fail", outcome.ratio)} />
        </>
      ) : (
        <span className="text-ink-2">{outcome.reason}</span>
      )}
    </span>
  );
}
