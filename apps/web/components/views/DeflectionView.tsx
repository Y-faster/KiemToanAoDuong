"use client";

import { loadTccs39Data, type DeflectionResult } from "@kiemtoan/tccs39";
import { DEFLECTION_METHOD_LABEL, OLD_SURFACE_LABEL, OLD_UPPER_BASE_LABEL, chainageText } from "@kiemtoan/report";
import { Button, ClauseHint, NumberField, Panel, StatusBadge, Sym, TabsList, TabsPanel, TabsRoot, TabsTab, cn, formatNumber } from "@kiemtoan/ui";
import { ClipboardPaste, Plus, Trash2 } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { effectiveModes, evaluateDeflection, parseBoundaries, parsePastedPoints, suggestBoundaries, type DeflectionEvaluation } from "../../lib/deflection";
import { SEASON_MODE_LABEL, SEASON_MONTHS_LABEL, SEASON_REGION_LABEL, SEASON_SURFACE_LABEL, TEMPERATURE_MODE_LABEL, fieldLabel } from "../../lib/labels";
import { newDeflection, newId, type DeflectionDraft, type DeflectionPointDraft, type Project, type Segment } from "../../lib/model";
import { formatRoute } from "../../lib/route";
import type { SuggestionMap } from "../../lib/suggestions";
import { segmentRoad } from "../../lib/traffic";
import type { AppContext } from "../App";
import { DeflectionChart } from "../DeflectionChart";
import { SelectField, TextField } from "../fields";
import { useFieldErrors, useNumberBinding, withoutRow } from "../number-binding";
import { IssueList, TraceTable, WarningList } from "../ResultsPanel";
import { UnverifiedNote } from "../UnverifiedNote";

function options<T extends string>(labels: Record<T, string>, keys: readonly T[]): Array<{ value: T; label: string }> {
  return keys.map((value) => ({ value, label: labels[value] }));
}
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const METHODS = options(DEFLECTION_METHOD_LABEL, ["fwd", "benkelman"]);
const SURFACES = options(OLD_SURFACE_LABEL, ["dense", "other"]);
const UPPER_BASES = options({ granular: `${upper(OLD_UPPER_BASE_LABEL.granular)} (Hình D.1)`, cemented: `${upper(OLD_UPPER_BASE_LABEL.cemented)} (Hình D.2)` }, ["granular", "cemented"]);
const REGIONS = options(SEASON_REGION_LABEL, ["north", "central", "south"]);
const SEASON_SURFACES = options(SEASON_SURFACE_LABEL, ["sealed", "cracked"]);
const MONTHS = options(SEASON_MONTHS_LABEL, ["feb-apr", "may-sep", "oct-jan"]);
const YES_NO = [
  { value: "no", label: "Không" },
  { value: "yes", label: "Có (phải đo lại)" }
] as const;
const n = (x: number, digits = 2) => formatNumber(x, { maximumFractionDigits: digits });

/** Đo võng mặt đường nhựa cũ của đoạn (Điều 8.3.4): hiệu chỉnh, chia đoạn đồng nhất, E_t cho các phương án cải tạo. */
export function DeflectionView({ ctx, project, segment }: { ctx: AppContext; project: Project; segment: Segment }) {
  const data = useMemo(() => loadTccs39Data().deflectionProcessing, []);
  const d = useMemo(() => segment.deflection ?? newDeflection(), [segment.deflection]);
  const { invalid, onFieldError, onRemapErrors } = useFieldErrors();
  const onChange = (next: DeflectionDraft) => {
    // Điểm đo đầu đổi thì ô ranh giới dựng lại từ số đã lưu, nên bỏ lỗi của chữ đang gõ dở.
    if (next.points[0]?.id !== d.points[0]?.id) onFieldError("boundaries", null);
    ctx.dispatch({ type: "update-segment", projectId: project.id, segmentId: segment.id, patch: { deflection: next } });
  };
  const { roadClass } = segmentRoad(segment);
  const evaluation = useMemo(() => evaluateDeflection(segment.deflection, roadClass), [segment.deflection, roadClass]);
  const suggestions: SuggestionMap = {
    loadKN: { text: `BT (17) lập cho ${n(data.fwd.loadKN)} kN; lực khác thì độ võng quy đổi tuyến tính, kèm cảnh báo.`, source: "Điều 8.3.4", fills: [] },
    plateRadius: { text: `BT (17) chỉ dùng cho bản ép bán kính ${n(data.fwd.plateRadiusM * 1000)} mm.`, source: "Điều 8.3.4", fills: [{ label: `${n(data.fwd.plateRadiusM * 1000)} mm`, value: data.fwd.plateRadiusM }] },
    axleLoadKN: { text: `Xe đo tiêu chuẩn: trục sau ${n(data.standardAxle.loadKN)} kN. Để trống cả hai ô thì coi là xe tiêu chuẩn, K_q = 1.`, source: "TCVN 8867 mục 4.3", fills: [] },
    asphaltThickness: { text: `Móng trên cũ xử lý nhựa thì cộng cả lớp đó; móng gia cố xi măng chỉ tính bê tông nhựa. Toán đồ có đường từ ${n(data.temperature.minThicknessM * 100)} đến ${n(data.temperature.maxThicknessM * 100)} cm; mỏng hơn lấy K_t = 1, dày hơn thì kỹ sư nhập K_t.`, source: "TCVN 8867 mục D.2.3", fills: [] }
  };
  const { bind, field } = useNumberBinding<DeflectionDraft>(suggestions, onChange, onFieldError);
  const fwd = d.method === "fwd";
  const { temperatureMode, seasonMode } = effectiveModes(d);
  const temperatureModes = options(TEMPERATURE_MODE_LABEL, fwd ? ["manual", "none"] : ["formula", "manual", "none"]);
  const seasonModes = options(SEASON_MODE_LABEL, fwd ? ["manual", "none"] : ["table", "manual", "none"]);
  /** Đổi lựa chọn làm một số ô biến mất: bỏ lỗi đang gõ của các ô đó. */
  const hide = (...paths: string[]) => onRemapErrors((p) => (paths.includes(p) ? null : p));

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-start">
      <div className="grid min-w-0 grid-cols-1 gap-4">
        <Panel title="Cách đo">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" data-testid="deflection-form">
            <SelectField
              label="Phương pháp đo"
              value={d.method}
              options={METHODS}
              required
              onChange={(method) => {
                hide("loadKN", "plateRadius", "axleLoadKN", "contactAreaCm2", "asphaltThickness", "oldUpperBase");
                onRemapErrors((p) => (/^points\.\d+\.loadKN$/.test(p) ? null : p));
                onChange({ ...d, method });
              }}
              hint={<ClauseHint clause="Điều 8.3.4">Mỗi bảng một phương pháp, một làn. FWD dùng BT (17), cần Benkelman dùng BT (18).</ClauseHint>}
            />
            <SelectField label="Loại lớp mặt nhựa cũ" value={d.surface} options={SURFACES} required onChange={(surface) => onChange({ ...d, surface })} hint={<ClauseHint clause="TCVN 8867 mục F.2">Quyết định mức gộp hai đoạn kề nhau.</ClauseHint>} />
            {fwd && (
              <>
                <NumberField label="Lực đo" unit="kN" required {...field("loadKN", d.loadKN, (loadKN) => ({ ...d, loadKN }))} />
                <NumberField label="Bán kính bản ép" unit="mm" factor={1000} required {...field("plateRadius", d.plateRadius, (plateRadius) => ({ ...d, plateRadius }))} />
              </>
            )}
            {d.method === "benkelman" && (
              <>
                <NumberField label="Tải trọng trục sau xe đo" unit="kN" {...field("axleLoadKN", d.axleLoadKN, (axleLoadKN) => ({ ...d, axleLoadKN }))} />
                <NumberField label="Diện tích vệt bánh đôi (một bên)" unit="cm²" {...field("contactAreaCm2", d.contactAreaCm2, (contactAreaCm2) => ({ ...d, contactAreaCm2 }))} hint={<ClauseHint clause="TCVN 8867 CT (1), (2), (4)" />} />
              </>
            )}
            <SelectField
              label="Hiệu chỉnh nhiệt độ về 30 °C"
              value={temperatureMode}
              options={temperatureModes}
              onChange={(mode) => {
                hide("asphaltThickness", "oldUpperBase", "Kt");
                onChange({ ...d, temperatureMode: mode ?? "none" });
              }}
              hint={<ClauseHint clause="TCVN 8867 Phụ lục D">{data.temperature.note}</ClauseHint>}
            />
            {temperatureMode === "formula" && (
              <>
                <NumberField label="Tổng chiều dày lớp nhựa cũ" unit="cm" factor={100} required {...field("asphaltThickness", d.asphaltThickness, (asphaltThickness) => ({ ...d, asphaltThickness }))} />
                <SelectField label="Móng trên của mặt đường cũ" value={d.oldUpperBase} options={UPPER_BASES} required onChange={(oldUpperBase) => onChange({ ...d, oldUpperBase })} hint={<ClauseHint clause="TCVN 8867 mục D.2.3">Chọn toán đồ tra hệ số nhiệt độ.</ClauseHint>} />
              </>
            )}
            {temperatureMode === "manual" && (
              <>
                <NumberField label={<>Hệ số nhiệt độ <Sym sub="t">K</Sym></>} required {...bind("Kt", d.Kt, (Kt) => ({ ...d, Kt }))} />
                <TextField label="Nguồn hệ số K_t" value={d.KtSource} onChange={(KtSource) => onChange({ ...d, KtSource })} />
              </>
            )}
            <SelectField
              label="Hiệu chỉnh về mùa bất lợi"
              value={seasonMode}
              options={seasonModes}
              onChange={(mode) => {
                hide("Km");
                onChange({ ...d, seasonMode: mode ?? "none" });
              }}
              hint={<ClauseHint clause="TCVN 8867 Bảng D.2">{data.seasonNote}</ClauseHint>}
            />
            {seasonMode === "table" && (
              <>
                <SelectField label="Vùng" value={d.seasonRegion} options={REGIONS} required onChange={(seasonRegion) => onChange({ ...d, seasonRegion })} />
                <SelectField label="Tình trạng mặt đường khi đo" value={d.seasonSurface} options={SEASON_SURFACES} required onChange={(seasonSurface) => onChange({ ...d, seasonSurface })} />
                <SelectField label="Tháng đo" value={d.seasonMonths} options={MONTHS} required onChange={(seasonMonths) => onChange({ ...d, seasonMonths })} />
              </>
            )}
            {seasonMode === "manual" && (
              <>
                <NumberField label={<>Hệ số mùa <Sym sub="m">K</Sym></>} required {...bind("Km", d.Km, (Km) => ({ ...d, Km }))} />
                <TextField label="Nguồn hệ số K_m" value={d.KmSource} onChange={(KmSource) => onChange({ ...d, KmSource })} />
              </>
            )}
          </div>
        </Panel>
        <Panel title="Mặt đường cũ">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField label="Mô tả hư hỏng (bắt buộc)" value={d.surfaceCondition} placeholder="ví dụ: nứt lưới nhẹ, không lún, không cao su" onChange={(surfaceCondition) => onChange({ ...d, surfaceCondition })} />
            <SelectField
              label="Có cào bóc, sửa chữa sau khi đo?"
              value={d.milledAfterMeasurement === null ? null : d.milledAfterMeasurement ? "yes" : "no"}
              options={YES_NO}
              required
              onChange={(v) => onChange({ ...d, milledAfterMeasurement: v === null ? null : v === "yes" })}
              hint={<ClauseHint clause="Điều 8.3.4">Số đo phải ứng với mặt đường sẽ đặt tấm. Lớp bù vênh không được cộng vào E_t.</ClauseHint>}
            />
            <TextField className="sm:col-span-2" label="Nguồn số liệu (đơn vị đo, ngày đo, làn đo)" value={d.sourceNote} onChange={(sourceNote) => onChange({ ...d, sourceNote })} />
          </div>
        </Panel>
        <PointsPanel
          d={d}
          result={evaluation.outcome?.ok === true ? evaluation.outcome.result : null}
          bind={bind}
          onChange={onChange}
          onRemapErrors={onRemapErrors}
        />
      </div>
      <div className="order-first grid min-w-0 grid-cols-1 gap-4 xl:sticky xl:top-4 xl:order-none">
        <ResultPanel evaluation={evaluation} invalid={invalid} d={d} onChange={onChange} onBoundaryError={(m) => onFieldError("boundaries", m)} />
        <UsedByPanel project={project} segment={segment} />
      </div>
    </div>
  );
}

interface PointsPanelProps {
  d: DeflectionDraft;
  result: DeflectionResult | null;
  bind: ReturnType<typeof useNumberBinding<DeflectionDraft>>["bind"];
  onChange: (d: DeflectionDraft) => void;
  onRemapErrors: ReturnType<typeof useFieldErrors>["onRemapErrors"];
}

function PointsPanel({ d, result, bind, onChange, onRemapErrors }: PointsPanelProps) {
  const fwd = d.method === "fwd";
  const byChainage = useMemo(() => new Map(result?.points.map((p) => [p.chainage, p])), [result]);
  const setPoint = (i: number, patch: Partial<DeflectionPointDraft>): DeflectionDraft => ({ ...d, points: d.points.map((p, k) => (k === i ? { ...p, ...patch } : p)) });
  const head = ["Lý trình (m)", "Độ võng (0,01 mm)", "Nhiệt độ (°C)", ...(fwd ? ["Lực (kN)"] : []), "Tính toán", "Loại", ""];
  return (
    <Panel title={`Số liệu đo (${d.points.length} điểm)`} data-testid="deflection-points">
      <PasteBox
        d={d}
        onPaste={(points) => {
          onRemapErrors((p) => (p.startsWith("points.") || p === "boundaries" ? null : p));
          // Ranh giới cũ thuộc bộ số liệu cũ: xóa để kỹ sư xác nhận lại trên bộ mới.
          onChange({ ...d, points, boundaries: [] });
        }}
      />
      {d.points.length > 0 && (
        <div className="plate relative mt-3 max-h-[36rem] overflow-auto rounded-control">
          <table className="w-full text-dense">
            <thead className="sticky top-0 z-10 bg-plate text-ink-2">
              <tr className="border-b border-line text-left">
                {head.map((t, i) => (
                  <th key={i} className="px-2 py-2 font-medium">
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.points.map((p, i) => {
                const c = p.chainage === null ? undefined : byChainage.get(p.chainage);
                const cell = (key: "chainage" | "deflection" | "temperature" | "loadKN", label: string, required: boolean) => (
                  <td className="px-2 py-1 align-top">
                    <NumberField className="min-w-20" label={<span className="sr-only">{`Điểm đo ${i + 1}: ${label}`}</span>} required={required} {...bind(`points.${i}.${key}`, p[key], (v) => setPoint(i, { [key]: v }))} />
                  </td>
                );
                return (
                  <tr key={p.id} className="border-b border-line last:border-b-0" data-point={i} data-suspect={c?.suspect === true}>
                    {cell("chainage", "lý trình (m)", true)}
                    {cell("deflection", "độ võng (0,01 mm)", true)}
                    {cell("temperature", "nhiệt độ (°C)", false)}
                    {fwd && cell("loadKN", "lực đo (kN), để trống thì lấy lực chung", false)}
                    <td className="px-2 py-1">
                      <span className={cn("tabular", p.excluded ? "text-ink-2 line-through" : "text-ink")}>{c === undefined ? "—" : n(c.corrected)}</span>
                      {c?.suspect === true && <span className="block text-caption whitespace-nowrap text-near">Nên xem lại</span>}
                    </td>
                    <td className="px-2 py-1">
                      <input type="checkbox" className="size-4 accent-primary" aria-label={`Loại điểm đo ${i + 1} khỏi tính toán`} checked={p.excluded} onChange={(e) => onChange(setPoint(i, { excluded: e.target.checked }))} />
                    </td>
                    <td className="py-1">
                      <Button
                        variant="ghost"
                        aria-label={`Xóa điểm đo ${i + 1}`}
                        onClick={() => {
                          onRemapErrors(withoutRow("points", i));
                          onChange({ ...d, points: d.points.filter((_, k) => k !== i) });
                        }}
                      >
                        <Trash2 aria-hidden size={16} />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-3">
        <Button onClick={() => onChange({ ...d, points: [...d.points, { id: newId(), chainage: null, deflection: null, temperature: null, loadKN: null, excluded: false }] })}>
          <Plus aria-hidden size={16} /> Thêm điểm đo
        </Button>
      </div>
      <p className="mt-3 text-caption text-ink-2">
        Đánh dấu “Loại” khi kỹ sư xác nhận là sai số đo; điểm bị loại vẫn hiện trong hồ sơ. Điểm võng lớn có thể là chỗ mặt đường yếu thật: khi đó giữ lại hoặc xử lý riêng.
      </p>
    </Panel>
  );
}

function PasteBox({ d, onPaste }: { d: DeflectionDraft; onPaste: (points: DeflectionPointDraft[]) => void }) {
  const id = useId();
  const [text, setText] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const apply = () => {
    const r = parsePastedPoints(text, d.method);
    if (!r.ok) {
      setProblems(r.problems);
      return;
    }
    if (d.points.length > 0 && !window.confirm(`Thay ${d.points.length} điểm đang có bằng ${r.points.length} điểm vừa dán? Ranh giới đoạn sẽ phải xác nhận lại.`)) return;
    setProblems([]);
    setText("");
    onPaste(r.points);
  };
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-dense text-ink-2">
        Dán từ Excel, cột lần lượt: lý trình, độ võng (0,01 mm), nhiệt độ (°C){d.method === "fwd" ? ", lực đo (kN)" : ""}
      </label>
      <textarea
        id={id}
        rows={3}
        className="tabular rounded-control border border-line-2 bg-plate px-2.5 py-2 text-body text-ink outline-none focus:border-selection-ring"
        placeholder={"Km0+050\t32\t27,0\nKm0+100\t35\t27,1"}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setProblems([]);
        }}
      />
      <div>
        <Button disabled={text.trim() === "" || d.method === null} onClick={apply}>
          <ClipboardPaste aria-hidden size={16} /> Nhận số liệu
        </Button>
        {d.method === null && text.trim() !== "" && <span className="ml-3 text-dense text-near">Chọn phương pháp đo trước.</span>}
      </div>
      {problems.length > 0 && <IssueList title="Chưa nhận bảng này" items={[...problems.slice(0, 8), ...(problems.length > 8 ? [`và ${problems.length - 8} lỗi khác`] : [])].map((label) => ({ label }))} />}
    </div>
  );
}

function ResultPanel({ evaluation: ev, invalid, d, onChange, onBoundaryError }: { evaluation: DeflectionEvaluation; invalid: Record<string, string>; d: DeflectionDraft; onChange: (d: DeflectionDraft) => void; onBoundaryError: (message: string | null) => void }) {
  // Ô ranh giới tự báo lỗi tại chỗ và phải còn hiện để sửa.
  const errors = Object.entries(invalid).filter(([p]) => p !== "boundaries");
  const boundaryError = invalid["boundaries"] !== undefined;
  const failed = ev.outcome !== null && !ev.outcome.ok ? ev.outcome : null;
  const state = errors.length > 0 || boundaryError || failed !== null ? "error" : ev.outcome === null ? "incomplete" : "ok";
  return (
    <Panel title="Mô đun E_t từ đo võng" data-testid="deflection-results" data-state={state}>
      <UnverifiedNote />
      {errors.length > 0 && <IssueList title="Ô nhập có lỗi (chưa đưa vào tính toán)" items={errors.map(([p, message]) => ({ label: fieldLabel(p), message }))} />}
      {errors.length === 0 && !ev.build.ok && (
        <>
          {ev.build.missing.includes("deflection") ? <p className="text-dense text-ink-2">Nhập cách đo và số liệu đo để tính E_t.</p> : ev.build.missing.length > 0 && <Missing paths={ev.build.missing} />}
          {ev.build.issues.length > 0 && <IssueList title="Giá trị không hợp lệ" items={ev.build.issues.map((i) => ({ label: fieldLabel(i.path), message: i.message }))} />}
        </>
      )}
      {errors.length === 0 && failed !== null && <IssueList title={`Lõi báo lỗi (${failed.code})`} items={[{ label: failed.message }]} />}
      {errors.length === 0 && ev.build.ok && <Boundaries evaluation={ev} d={d} onChange={onChange} onError={onBoundaryError} />}
      {state === "ok" && ev.outcome?.ok === true && <Sections result={ev.outcome.result} />}
    </Panel>
  );
}

/** Bảng đo dài thiếu nhiều ô thì chỉ nêu vài ô đầu. */
function Missing({ paths }: { paths: readonly string[] }) {
  const shown = paths.slice(0, 10).map((p) => ({ label: fieldLabel(p) }));
  return <IssueList title="Còn thiếu" items={paths.length > 10 ? [...shown, { label: `và ${paths.length - 10} ô khác` }] : shown} />;
}

function Boundaries({ evaluation: ev, d, onChange, onError }: { evaluation: DeflectionEvaluation; d: DeflectionDraft; onChange: (d: DeflectionDraft) => void; onError: (message: string | null) => void }) {
  const suggestion = useMemo(() => suggestBoundaries(ev.build), [ev.build]);
  const s = suggestion?.ok === true ? suggestion.result : null;
  const same = s !== null && JSON.stringify(s.boundaries) === JSON.stringify(d.boundaries);
  const [seed, setSeed] = useState(0);
  return (
    <div className="mb-3 grid gap-2" data-testid="boundaries">
      <BoundaryField key={`${seed}|${d.points[0]?.id ?? ""}`} value={d.boundaries} onChange={(boundaries) => onChange({ ...d, boundaries })} onError={onError} />
      {s !== null && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-dense text-ink-2" data-testid="boundary-suggestion">
          <span>
            <span className="text-info">Gợi ý (TCVN 8867 Phụ lục F):</span>{" "}
            {s.boundaries.length === 0 ? "cả tuyến là một đoạn đồng nhất" : `chia ${s.boundaries.length + 1} đoạn tại ${s.boundaries.map(chainageText).join("; ")}`}
            {same ? " (đang dùng)." : "."}
          </span>
          {!same && (
            <Button
              onClick={() => {
                onError(null);
                setSeed((x) => x + 1);
                onChange({ ...d, boundaries: s.boundaries });
              }}
            >
              Dùng ranh giới gợi ý
            </Button>
          )}
        </div>
      )}
      {s !== null && s.weakSpots.length > 0 && (
        <p className="text-dense text-near" data-testid="weak-spots">
          Đoạn yếu ngắn đã gộp vào đoạn kề, xem xét tách riêng hoặc xử lý cục bộ: {s.weakSpots.map((w) => `${chainageText(w.from)} – ${chainageText(w.to)} (W₀ = ${n(w.W0, 1)})`).join("; ")}.
        </p>
      )}
    </div>
  );
}

function BoundaryField({ value, onChange, onError }: { value: readonly number[]; onChange: (b: number[]) => void; onError: (message: string | null) => void }) {
  const id = useId();
  const [text, setText] = useState(() => value.map(chainageText).join("; "));
  const parsed = parseBoundaries(text);
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-dense text-ink-2">
        Ranh giới đoạn đồng nhất (kỹ sư xác nhận; để trống: cả tuyến là một đoạn)
      </label>
      <input
        id={id}
        name="boundaries"
        autoComplete="off"
        className={cn("tabular h-row rounded-control border bg-plate px-2.5 text-body text-ink outline-none", parsed.ok ? "border-line-2 focus:border-selection-ring" : "border-fail")}
        placeholder="Km0+825; Km1+725"
        value={text}
        aria-invalid={!parsed.ok}
        aria-describedby={`${id}-msg`}
        onChange={(e) => {
          setText(e.target.value);
          const next = parseBoundaries(e.target.value);
          onError(next.ok ? null : next.message);
          if (next.ok) onChange(next.boundaries);
        }}
      />
      <p id={`${id}-msg`} aria-live="polite" className="text-caption text-fail empty:hidden">
        {parsed.ok ? "" : parsed.message}
      </p>
    </div>
  );
}

function Sections({ result }: { result: DeflectionResult }) {
  const reference = result.sections.some((s) => s.reference !== null);
  return (
    <div className="grid gap-3">
      <div className="plate overflow-x-auto rounded-control">
        <table className="w-full text-dense" data-testid="deflection-sections">
          <thead className="text-ink-2">
            <tr className="border-b border-line text-left">
              <th className="px-3 py-2 font-medium">Đoạn</th>
              <th className="px-3 py-2 text-right font-medium">Điểm dùng / đo</th>
              <th className="px-3 py-2 text-right font-medium">W̄</th>
              <th className="px-3 py-2 text-right font-medium"><Sym sub="w">S</Sym></th>
              <th className="px-3 py-2 text-right font-medium"><Sym sub="0">W</Sym></th>
              <th className="px-3 py-2 text-right font-medium"><Sym sub="t">E</Sym> (MPa)</th>
              {reference && <th className="px-3 py-2 text-right font-medium">Tham khảo TCVN 8867</th>}
            </tr>
          </thead>
          <tbody>
            {result.sections.map((s) => (
              <tr key={s.name} className="border-b border-line align-top last:border-b-0" data-section={s.name}>
                <td className="px-3 py-1.5 text-ink">
                  {s.name}
                  <span className="block text-caption whitespace-nowrap text-ink-2">{chainageText(s.from)} – {chainageText(s.to)}</span>
                </td>
                <td className="tabular px-3 py-1.5 text-right text-ink">{s.nUsed} / {s.n}</td>
                <td className="tabular px-3 py-1.5 text-right text-ink">{n(s.mean)}</td>
                <td className="tabular px-3 py-1.5 text-right text-ink">{n(s.std)}</td>
                <td className="tabular px-3 py-1.5 text-right text-ink">{n(s.W0)}</td>
                <td className="tabular px-3 py-1.5 text-right font-semibold text-ink" data-value={s.Et}>{n(s.Et, 1)}</td>
                {reference && <td className="tabular px-3 py-1.5 text-right text-ink-2">{s.reference === null ? "—" : `K = ${n(s.reference.K)}: ${n(s.reference.Et, 1)} MPa`}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-caption text-ink-2">Độ võng theo 0,01 mm. Kiểm toán dùng W₀ = W̄ + 1,04·S_w (BT 19 TCCS 39) cho mọi cấp đường{reference ? "; cột tham khảo dùng hệ số K theo cấp đường của TCVN 8867, không đưa vào kiểm toán" : ""}.</p>
      <DeflectionChart result={result} />
      <TabsRoot defaultValue="warnings">
        <TabsList>
          <TabsTab value="warnings">Cảnh báo ({result.warnings.length})</TabsTab>
          <TabsTab value="trace">Truy vết</TabsTab>
        </TabsList>
        <TabsPanel value="warnings">
          <WarningList warnings={result.warnings} />
        </TabsPanel>
        <TabsPanel value="trace">
          <TraceTable entries={result.trace} />
        </TabsPanel>
      </TabsRoot>
    </div>
  );
}

function UsedByPanel({ project, segment }: { project: Project; segment: Segment }) {
  const used = segment.alternatives.filter((a) => a.base.type === "old-asphalt");
  return (
    <Panel title="Phương án dùng số liệu này" data-testid="deflection-links">
      {used.length === 0 ? (
        <p className="text-dense text-ink-2">Chưa có. Ở phương án, chọn loại móng trên “Mặt đường nhựa cũ”: E_t tự lấy từ bảng này.</p>
      ) : (
        <ul className="grid gap-1.5 text-dense">
          {used.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-2">
              <a href={formatRoute({ view: "alternative", projectId: project.id, segmentId: segment.id, alternativeId: a.id })} className="text-ink hover:text-primary-text">
                {a.name || "Chưa đặt tên"}
              </a>
              <StatusBadge status="na" label="Mọi đoạn đều được kiểm toán" />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
