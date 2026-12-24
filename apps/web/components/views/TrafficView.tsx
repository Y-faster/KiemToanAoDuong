"use client";

import { loadTccs39Data, type TrafficResult } from "@kiemtoan/tccs39";
import { Button, ClauseHint, NumberField, Panel, StatusBadge, Sym, TabsList, TabsPanel, TabsRoot, TabsTab, cn, formatNumber } from "@kiemtoan/ui";
import { ListPlus, Plus, Trash2 } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { AXLE_SOURCE_LABEL, TRAFFIC_CLASS_LABEL, fieldLabel } from "../../lib/labels";
import { newId, newTraffic, type Project, type Segment, type TrafficDraft, type VehicleDraft } from "../../lib/model";
import { formatRoute } from "../../lib/route";
import { vehicleTemplate } from "../../lib/sample";
import { trafficSuggestions } from "../../lib/suggestions";
import { evaluateTraffic, formatAxleList, linkAlternative, parseAxleList, segmentRoad, zeroShareGoverning, type TrafficEvaluation } from "../../lib/traffic";
import type { AppContext } from "../App";
import { SelectField, TextField } from "../fields";
import { useFieldErrors, useNumberBinding, withoutRow } from "../number-binding";
import { IssueList, KV, TraceTable, WarningList } from "../ResultsPanel";

const SOURCE_OPTIONS = (["vehicle-mix", "axle-spectrum"] as const).map((value) => ({ value, label: AXLE_SOURCE_LABEL[value] }));
const SHARE = { min: 0, max: 1 };
const n = (x: number, digits = 3) => formatNumber(x, { maximumFractionDigits: digits });
const sig = (x: number) => formatNumber(x, { maximumSignificantDigits: 4 });
const percent = (x: number) => formatNumber(x, { style: "percent", maximumFractionDigits: 2 });

/** Quy đổi trục xe ra N_e cho cả đoạn tuyến (Phụ lục A); phương án nối vào thì tự nhận N_e, t, η, trục đơn nặng nhất. */
export function TrafficView({ ctx, project, segment }: { ctx: AppContext; project: Project; segment: Segment }) {
  const data = useMemo(() => loadTccs39Data(), []);
  const t = useMemo(() => segment.traffic ?? newTraffic(), [segment.traffic]);
  const onChange = (next: TrafficDraft) => ctx.dispatch({ type: "update-segment", projectId: project.id, segmentId: segment.id, patch: { traffic: next } });
  const { invalid, onFieldError, onRemapErrors } = useFieldErrors();
  const suggestions = useMemo(() => trafficSuggestions(data, segmentRoad(segment)), [data, segment]);
  const { bind, field } = useNumberBinding<TrafficDraft>(suggestions, onChange, onFieldError);
  const evaluation = useMemo(() => evaluateTraffic(segment.traffic), [segment.traffic]);

  const setVehicle = (i: number, patch: Partial<VehicleDraft>): TrafficDraft => ({ ...t, vehicleMix: t.vehicleMix.map((v, k) => (k === i ? { ...v, ...patch } : v)) });
  const setGroup = (i: number, patch: Partial<TrafficDraft["axleSpectrum"][number]>): TrafficDraft => ({
    ...t,
    axleSpectrum: t.axleSpectrum.map((g, k) => (k === i ? { ...g, ...patch } : g))
  });
  const zeroShare = zeroShareGoverning(t);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
      <div className="grid min-w-0 grid-cols-1 gap-4">
        <Panel title="Lưu lượng và hệ số">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" data-testid="traffic-form">
            <NumberField
              label="Lưu lượng xe nặng năm đầu, hai chiều (ADTT)"
              unit="xe/ngày.đêm"
              required
              thousands
              range={{ min: 0 }}
              {...field("ADTT", t.ADTT, (v) => ({ ...t, ADTT: v }))}
              hint={<ClauseHint clause="Điều A.1">Số xe nặng trung bình ngày đêm của năm đầu khai thác.</ClauseHint>}
            />
            <NumberField
              label={<>Suất tăng trưởng xe nặng <Sym sub="r">g</Sym></>}
              unit="%/năm"
              factor={100}
              required
              range={{ min: 0 }}
              {...field("gr", t.gr, (v) => ({ ...t, gr: v }))}
              hint={<ClauseHint clause="Điều A.4" />}
            />
            <NumberField
              label={<>Hệ số phân chiều <Sym sub="ch">k</Sym></>}
              required
              range={SHARE}
              advisory={{ min: data.laneDistribution.directionFactor.min, max: data.laneDistribution.directionFactor.max }}
              {...field("kch", t.kch, (v) => ({ ...t, kch: v }))}
              hint={<ClauseHint clause="Điều A.2" />}
            />
            <NumberField
              label={<>Hệ số phân phối làn <Sym sub="L">f</Sym></>}
              required
              range={SHARE}
              {...field("fL", t.fL, (v) => ({ ...t, fL: v }))}
              hint={<ClauseHint clause="Bảng A.1, Điều A.3" />}
            />
            <NumberField
              label="Thời hạn phục vụ t"
              unit="năm"
              required
              {...field("designLife", t.designLife, (v) => ({ ...t, designLife: v }))}
              hint={<ClauseHint clause="Bảng 9">Dùng để tính N_e và kiểm tra cấu tạo của các phương án nối theo.</ClauseHint>}
            />
            <NumberField
              label={<>Hệ số phân bố ngang <Sym>η</Sym></>}
              required
              range={SHARE}
              {...field("eta", t.eta, (v) => ({ ...t, eta: v }))}
              hint={<ClauseHint clause="Bảng A.2, Điều A.8" />}
            />
          </div>
        </Panel>

        <Panel title="Trục xe">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SelectField
              label="Cách lấy phổ trục"
              value={t.axleSource}
              options={SOURCE_OPTIONS}
              required
              onChange={(v) => {
                // Bảng của cách không chọn bị ẩn: bỏ lỗi đang gõ của bảng đó.
                onRemapErrors((p) => (/^(axleSpectrum\.|vehicleMix\.|nPer3000$)/.test(p) ? null : p));
                onChange({ ...t, axleSource: v });
              }}
              hint={<ClauseHint clause="Điều A.5">Có số liệu cân trục thì dùng phổ trục; chỉ có đếm xe theo loại thì suy từ thành phần xe, tải trục là giả định phải ghi nguồn.</ClauseHint>}
            />
            <TextField
              label="Nguồn số liệu (đếm xe, cân trục, tải trục giả định)"
              value={t.sourceNote}
              onChange={(sourceNote) => onChange({ ...t, sourceNote })}
            />
            {t.axleSource === "axle-spectrum" && (
              <NumberField
                label="Số trục đơn bình quân một xe nặng (n/3000)"
                unit="trục/xe"
                required
                {...field("nPer3000", t.nPer3000, (v) => ({ ...t, nPer3000: v }))}
                hint={<ClauseHint clause="BT (A.2)">Bắt buộc nhập từ số liệu cân xe (U-11).</ClauseHint>}
              />
            )}
          </div>

          {t.axleSource === "vehicle-mix" && (
            <div className="mt-4 grid grid-cols-1 gap-3" data-testid="vehicle-mix">
              {t.vehicleMix.length === 0 && <p className="text-dense text-ink-2">Chưa có loại xe nào. Tỷ lệ q tính trên tổng số xe nặng, cộng lại phải đủ 100 %.</p>}
              {t.vehicleMix.map((v, i) => (
                <div key={v.id} className="grid grid-cols-1 gap-3 rounded-control border border-line p-3 sm:grid-cols-[minmax(0,5fr)_minmax(0,2fr)_minmax(0,4fr)_auto]">
                  <TextField label={`Loại xe ${i + 1}`} value={v.name} onChange={(name) => onChange(setVehicle(i, { name }))} />
                  <NumberField label="Tỷ lệ q" unit="%" factor={100} required range={SHARE} {...bind(`vehicleMix.${i}.q`, v.q, (q) => setVehicle(i, { q }))} />
                  <AxleListField
                    name={`vehicleMix.${i}.axles`}
                    value={v.axles}
                    onChange={(axles) => {
                      onFieldError(`vehicleMix.${i}.axles`, null);
                      onChange(setVehicle(i, { axles }));
                    }}
                    onError={(message) => onFieldError(`vehicleMix.${i}.axles`, message)}
                  />
                  <Button
                    variant="ghost"
                    className="self-start sm:mt-6"
                    aria-label={`Xóa loại xe ${i + 1}`}
                    onClick={() => {
                      onRemapErrors(withoutRow("vehicleMix", i));
                      onChange({ ...t, vehicleMix: t.vehicleMix.filter((_, k) => k !== i) });
                    }}
                  >
                    <Trash2 aria-hidden size={16} />
                  </Button>
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => onChange({ ...t, vehicleMix: [...t.vehicleMix, { id: newId(), name: "", q: null, axles: [] }] })}>
                  <Plus aria-hidden size={16} /> Thêm loại xe
                </Button>
                {t.vehicleMix.length === 0 && (
                  <Button
                    variant="ghost"
                    onClick={() => onChange({ ...t, vehicleMix: vehicleTemplate(), sourceNote: t.sourceNote === "" ? "Tải trục giả định theo danh mục xe của bảng tính gốc" : t.sourceNote })}
                  >
                    <ListPlus aria-hidden size={16} /> Lấy danh mục xe của bảng tính gốc
                  </Button>
                )}
              </div>
              <p className="text-caption text-ink-2">
                Tải từng trục đơn, cụm trục kép hoặc ba chia đều cho từng trục. Danh mục của bảng tính gốc chỉ có tên xe và tải trục giả định (không phải số của TCCS 39), tỷ lệ còn trống
                để nhập theo số liệu đếm xe; loại xe không có trên tuyến thì xóa dòng.
              </p>
            </div>
          )}

          {t.axleSource === "axle-spectrum" && (
            <div className="mt-4 grid grid-cols-1 gap-3" data-testid="axle-spectrum">
              {t.axleSpectrum.length === 0 && <p className="text-dense text-ink-2">Chưa có nhóm trục nào. Tỷ lệ p tính trên tổng số trục đơn, cộng lại phải đủ 100 %.</p>}
              {t.axleSpectrum.map((g, i) => (
                <div key={g.id} className="grid grid-cols-1 gap-3 rounded-control border border-line p-3 sm:grid-cols-[1fr_1fr_auto]">
                  <NumberField label={`Nhóm trục ${i + 1}: tỷ lệ p`} unit="%" factor={100} required range={SHARE} {...bind(`axleSpectrum.${i}.p`, g.p, (p) => setGroup(i, { p }))} />
                  <NumberField label={`Nhóm trục ${i + 1}: tải trục P`} unit="kN" required {...bind(`axleSpectrum.${i}.P`, g.P, (P) => setGroup(i, { P }))} />
                  <Button
                    variant="ghost"
                    className="self-start sm:mt-6"
                    aria-label={`Xóa nhóm trục ${i + 1}`}
                    onClick={() => {
                      onRemapErrors(withoutRow("axleSpectrum", i));
                      onChange({ ...t, axleSpectrum: t.axleSpectrum.filter((_, k) => k !== i) });
                    }}
                  >
                    <Trash2 aria-hidden size={16} />
                  </Button>
                </div>
              ))}
              <div>
                <Button onClick={() => onChange({ ...t, axleSpectrum: [...t.axleSpectrum, { id: newId(), p: null, P: null }] })}>
                  <Plus aria-hidden size={16} /> Thêm nhóm trục
                </Button>
              </div>
            </div>
          )}
        </Panel>
      </div>

      <div className="order-first grid min-w-0 grid-cols-1 gap-4 lg:sticky lg:top-4 lg:order-none">
        <TrafficResultPanel evaluation={evaluation} invalid={invalid} zeroShare={zeroShare} />
        <LinkPanel ctx={ctx} project={project} segment={segment} />
      </div>
    </div>
  );
}

function TrafficResultPanel({ evaluation: ev, invalid, zeroShare }: { evaluation: TrafficEvaluation; invalid: Record<string, string>; zeroShare: string | null }) {
  const errors = Object.entries(invalid);
  if (errors.length > 0) {
    return (
      <Panel title="Kết quả quy đổi" data-testid="traffic-results" data-state="error">
        <IssueList title="Ô nhập có lỗi (chưa đưa vào tính toán)" items={errors.map(([p, message]) => ({ label: fieldLabel(p), message }))} />
      </Panel>
    );
  }
  if (!ev.build.ok) {
    return (
      <Panel title="Kết quả quy đổi" data-testid="traffic-results" data-state="incomplete">
        {ev.build.missing.length > 0 && !ev.build.missing.includes("traffic") && <IssueList title="Còn thiếu" items={ev.build.missing.map((p) => ({ label: fieldLabel(p) }))} />}
        {ev.build.missing.includes("traffic") && <p className="text-dense text-ink-2">Nhập lưu lượng, hệ số và bảng trục xe để tính N_e.</p>}
        {ev.build.issues.length > 0 && <IssueList title="Giá trị không hợp lệ" items={ev.build.issues.map((i) => ({ label: fieldLabel(i.path), message: i.message }))} />}
      </Panel>
    );
  }
  if (ev.outcome === null || !ev.outcome.ok) {
    return (
      <Panel title="Kết quả quy đổi" data-testid="traffic-results" data-state="error">
        {ev.outcome !== null && <IssueList title={`Lõi báo lỗi (${ev.outcome.code})`} items={[{ label: ev.outcome.message }]} />}
      </Panel>
    );
  }
  const { values: v, trace, warnings } = ev.outcome.result;
  return (
    <Panel title="Kết quả quy đổi" data-testid="traffic-results" data-state="ok">
      <p className="text-dense text-ink-2">
        <Sym sub="e">N</Sym> tích lũy trên làn thiết kế
      </p>
      <p className="tabular text-title font-semibold text-ink" data-testid="traffic-ne" data-value={v.Ne}>
        {n(v.Ne, 0)} <span className="text-dense font-normal text-ink-2">lần/làn · quy mô {TRAFFIC_CLASS_LABEL[v.trafficClass]} (Bảng 1)</span>
      </p>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-dense">
        <KV k="Trục đơn nặng nhất" v={`${n(v.maxAxleLoad)} kN`} testId="traffic-max-axle" />
        <KV k={<>Xe nặng trên làn thiết kế</>} v={`${n(v.ADTTlane, 1)} xe/ngày`} />
        <KV k={<><Sym sub="s1">N</Sym> năm đầu</>} v={`${n(v.Ns1, 1)} trục/ngày.làn`} />
        <KV k="n/3000 đã dùng" v={`${n(v.nPer3000Used)} trục/xe`} />
      </dl>
      {zeroShare !== null && (
        <p className="mt-3 text-dense text-near" data-testid="zero-share">
          Trục nặng nhất đang lấy từ “{zeroShare}” có tỷ lệ 0 %. Xe này không có trên tuyến thì xóa dòng.
        </p>
      )}
      <TabsRoot defaultValue="share" className="mt-4">
        <TabsList>
          <TabsTab value="share">Đóng góp</TabsTab>
          <TabsTab value="warnings">Cảnh báo ({warnings.length})</TabsTab>
          <TabsTab value="trace">Truy vết</TabsTab>
        </TabsList>
        <TabsPanel value="share">
          <ShareTable v={v} />
        </TabsPanel>
        <TabsPanel value="warnings">
          <WarningList warnings={warnings} />
        </TabsPanel>
        <TabsPanel value="trace">
          <TraceTable entries={trace} />
        </TabsPanel>
      </TabsRoot>
      {warnings
        .filter((w) => w.code === "SUM-P" || w.code === "SUM-Q")
        .map((w) => (
          <p key={w.code} className="mt-3 flex flex-wrap items-center gap-2 text-dense text-ink" role="status" data-testid="traffic-sum-warning">
            <StatusBadge status="near" label="CẢNH BÁO" /> {w.message}
          </p>
        ))}
    </Panel>
  );
}

/** Xe hoặc nhóm trục nào quyết định N_e: hệ số quy đổi và phần đóng góp. */
function ShareTable({ v }: { v: TrafficResult["values"] }) {
  const mix = v.axleSource === "vehicle-mix";
  const rows = mix
    ? v.vehicleMix.map((x) => ({ name: x.name, share: x.q, k: x.K, part: x.contribution }))
    : v.axleSpectrum.map((x) => ({ name: `Trục ${n(x.P)} kN`, share: x.p, k: x.kp, part: v.sumKpP === 0 ? 0 : x.kpTimesP / v.sumKpP }));
  return (
    <div className="plate overflow-x-auto rounded-control">
      <table className="w-full text-dense" data-testid="traffic-share">
        <thead className="text-ink-2">
          <tr className="border-b border-line text-left">
            <th className="px-3 py-2 font-medium">{mix ? "Loại xe" : "Nhóm trục"}</th>
            <th className="px-3 py-2 text-right font-medium">Tỷ lệ</th>
            <th className="px-3 py-2 text-right font-medium">{mix ? "Hệ số một xe" : "Hệ số một trục"}</th>
            <th className="px-3 py-2 text-right font-medium">Góp vào N_e</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-line last:border-b-0">
              <td className="px-3 py-1.5 text-ink">{r.name}</td>
              <td className="tabular px-3 py-1.5 text-right text-ink">{percent(r.share)}</td>
              <td className="tabular px-3 py-1.5 text-right text-ink">{sig(r.k)}</td>
              <td className="tabular px-3 py-1.5 text-right text-ink">{percent(r.part)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LinkPanel({ ctx, project, segment }: { ctx: AppContext; project: Project; segment: Segment }) {
  const manual = segment.alternatives.filter((a) => !a.trafficLinked);
  return (
    <Panel title="Phương án dùng số liệu này" data-testid="traffic-links">
      {segment.alternatives.length === 0 && <p className="text-dense text-ink-2">Đoạn chưa có phương án. Phương án thêm sau khi có bảng này sẽ tự nối.</p>}
      <ul className="grid gap-1.5 text-dense">
        {segment.alternatives.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-2">
            <a href={formatRoute({ view: "alternative", projectId: project.id, segmentId: segment.id, alternativeId: a.id })} className="text-ink hover:text-primary-text">
              {a.name || "Chưa đặt tên"}
            </a>
            <span className="text-ink-2">{a.trafficLinked ? "Tự lấy từ bảng này" : "Nhập tay riêng"}</span>
          </li>
        ))}
      </ul>
      {manual.length > 0 && (
        <div className="mt-3 grid gap-1">
          <Button
            onClick={() => {
              if (!window.confirm(`Thay N_e, t, η, trục đơn nặng nhất đang nhập tay của ${manual.length} phương án bằng số từ bảng này?`)) return;
              for (const a of manual) ctx.dispatch({ type: "update-alternative", projectId: project.id, segmentId: segment.id, alternative: linkAlternative(a) });
            }}
          >
            Dùng cho cả {manual.length} phương án nhập tay
          </Button>
        </div>
      )}
      <p className="mt-3 text-caption text-ink-2">
        Phương án nối vào bảng nhận N_e, t, η và trục đơn nặng nhất. P_m vẫn nhập riêng ở từng phương án (Điều 8.2.7).
      </p>
    </Panel>
  );
}

/** Ô nhập danh sách tải trục "60 + 90 + 90"; dòng dưới đọc lại số trục đã hiểu để phát hiện gõ nhầm dấu. */
function AxleListField({ name, value, onChange, onError }: { name: string; value: number[]; onChange: (axles: number[]) => void; onError: (message: string) => void }) {
  const id = useId();
  const [text, setText] = useState(() => formatAxleList(value));
  const parsed = parseAxleList(text);
  const level = !parsed.ok || parsed.axles.length === 0 ? "error" : "ok";
  return (
    <div className="grid min-w-0 content-start gap-1" data-level={level}>
      <label htmlFor={id} className="text-dense text-ink-2">
        Tải từng trục
      </label>
      <div className={cn("flex h-row items-center rounded-control border bg-plate px-2.5", level === "error" ? "border-fail" : "border-line-2 focus-within:border-selection-ring")}>
        <input
          id={id}
          name={name}
          autoComplete="off"
          className="tabular min-w-0 flex-1 bg-transparent text-body text-ink outline-none"
          placeholder="60 + 90 + 90"
          value={text}
          aria-invalid={level === "error"}
          aria-describedby={`${id}-msg`}
          onChange={(e) => {
            setText(e.target.value);
            const next = parseAxleList(e.target.value);
            if (next.ok) onChange(next.axles);
            else onError(next.message);
          }}
        />
        <span className="ml-2 shrink-0 text-dense text-ink-2">kN</span>
      </div>
      <p id={`${id}-msg`} aria-live="polite" className={cn("text-caption", level === "error" ? "text-fail" : "text-ink-2")}>
        {!parsed.ok ? parsed.message : parsed.axles.length === 0 ? "Chưa nhập tải trục" : `${parsed.axles.length} trục, nặng nhất ${n(Math.max(...parsed.axles))} kN`}
      </p>
    </div>
  );
}
