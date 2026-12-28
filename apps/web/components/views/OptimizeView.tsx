"use client";

import { concreteModulusFromTable, loadTccs39Data, type Tccs39Data } from "@kiemtoan/tccs39";
import { Button, ClauseHint, NumberField, Panel, StatusBadge, displayStatus, formatNumber, formatRatio } from "@kiemtoan/ui";
import { ListPlus, Play, RotateCcw, Save } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { navigate } from "../../lib/browser";
import { createMissingPrices, evaluateCost } from "../../lib/cost";
import { SUBBASE_MATERIAL_LABEL, fieldLabel } from "../../lib/labels";
import { cloneAlternative, localDate, type AlternativeDraft, type Pricing, type Project, type Segment } from "../../lib/model";
import { applyPlan, buildGrid, frLevels, maxRatioOf, multiLift, planName, planNote, pmSteps, subbaseRange, subbaseThicknesses, suggestSpace, type OptimizeOutcome, type OptimizeResult, type RangeDraft, type SearchSpace, type TopPlan } from "../../lib/optimize";
import { startOptimize } from "../../lib/optimize-client";
import { formatRoute } from "../../lib/route";
import type { SuggestionMap } from "../../lib/suggestions";
import { evaluateInSegment, evaluateSources } from "../../lib/traffic";
import { nextName } from "../../lib/workspace";
import type { AppContext } from "../App";
import { CheckboxField, SelectField } from "../fields";
import { useFieldErrors, useNumberBinding, type FieldErrorHandler } from "../number-binding";
import { IssueList } from "../ResultsPanel";
import { UnverifiedNote } from "../UnverifiedNote";
import { ScatterChart } from "../ScatterChart";

const vnd = (x: number): string => formatNumber(x, { maximumFractionDigits: 0 });
const metres = (x: number): string => formatNumber(x, { maximumFractionDigits: 3 });
const liftText = (data: Tccs39Data): string => data.constructionLifts.records.map((r) => `${SUBBASE_MATERIAL_LABEL[r.material].toLowerCase()} ≤ ${formatNumber(r.maxLiftM * 100)} cm${r.usualLiftM === undefined ? "" : `, dày hơn ${formatNumber(r.usualLiftM * 100)} cm cần lu hiện đại`} (${r.source})`).join("; ");
const MATERIALS = (["granular", "cement-treated"] as const).map((value) => ({ value, label: SUBBASE_MATERIAL_LABEL[value] }));

/** Những thứ quyết định kết quả; đổi một trong số này thì kết quả đang hiện là của lần chạy cũ. */
interface RunInputs {
  alternative: AlternativeDraft;
  traffic: Segment["traffic"];
  deflection: Segment["deflection"];
  pricing: Pricing;
  space: SearchSpace;
}
interface Run extends RunInputs {
  outcome: OptimizeOutcome | null;
}

/** Tối ưu quanh một phương án gốc: khoảng tìm, biểu đồ chi phí – tỷ lệ sử dụng, bảng phương án rẻ nhất. */
export function OptimizeView({ ctx, project, segment }: { ctx: AppContext; project: Project; segment: Segment }) {
  const [baseId, setBaseId] = useState<string | null>(segment.alternatives[0]?.id ?? null);
  const alternative = segment.alternatives.find((a) => a.id === baseId);
  return (
    <div className="grid grid-cols-1 gap-4">
      <Panel title="Phương án gốc">
        <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
          <SelectField label="Tối ưu quanh phương án" value={baseId} options={segment.alternatives.map((a) => ({ value: a.id, label: a.name || "Chưa đặt tên" }))} onChange={setBaseId} />
          <p className="text-dense text-ink-2 sm:pt-6">
            Giữ nguyên tải trọng, nền, kích thước tấm, loại móng và mô đun của phương án gốc; chỉ đổi f_r, h_c, h_b và chiều dày lớp móng dưới thứ nhất. Tấm trên mặt đường nhựa cũ chỉ đổi f_r, h_c.
          </p>
        </div>
      </Panel>
      {alternative !== undefined && <Workbench key={alternative.id} ctx={ctx} project={project} segment={segment} alternative={alternative} />}
    </div>
  );
}

function Workbench({ ctx, project, segment, alternative }: { ctx: AppContext; project: Project; segment: Segment; alternative: AlternativeDraft }) {
  const data = useMemo(() => loadTccs39Data(), []);
  const sources = useMemo(() => evaluateSources(segment), [segment]);
  const { resolved, evaluation, trafficAlerts, deflectionAlerts } = useMemo(() => evaluateInSegment(alternative, sources), [alternative, sources]);
  const [space, setSpace] = useState<SearchSpace>(() => suggestSpace(data, resolved));
  /** Tăng khi lấy lại khoảng gợi ý: dựng lại form để bỏ chữ gõ sai còn trong ô. */
  const [seed, setSeed] = useState(0);
  const { invalid, onFieldError, onRemapErrors } = useFieldErrors();
  const [run, setRun] = useState<Run | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [saved, setSaved] = useState<Partial<Record<number, string>>>({});
  const job = useRef<{ cancel: () => void } | null>(null);
  useEffect(() => () => job.current?.cancel(), []);

  const grid = useMemo(() => buildGrid(resolved, space), [resolved, space]);
  const errors = Object.entries(invalid);
  const running = run !== null && run.outcome === null;
  const stale =
    run !== null && (run.alternative !== alternative || run.traffic !== segment.traffic || run.deflection !== segment.deflection || run.pricing !== project.pricing || run.space !== space || errors.length > 0);

  const start = () => {
    job.current?.cancel();
    const inputs: RunInputs = { alternative, traffic: segment.traffic, deflection: segment.deflection, pricing: project.pricing, space };
    setRun({ ...inputs, outcome: null });
    setPicked(null);
    setSaved({});
    job.current = startOptimize({ base: resolved, space, pricing: project.pricing }, (outcome) => {
      setRun({ ...inputs, outcome });
      if (outcome.ok) setPicked(outcome.result.top[0]?.index ?? null);
    });
  };

  const save = (index: number) => {
    const row = run?.outcome?.ok === true ? run.outcome.result.rows[index] : undefined;
    if (run?.outcome?.ok !== true || row === undefined) return;
    // Dựng từ bản nháp chưa điền số giao thông: phương án nối vẫn nối với bảng quy đổi của đoạn.
    const name = nextName(planName(row.plan, run.outcome.result.lowerLayers), segment.alternatives.map((a) => a.name));
    const alt = { ...cloneAlternative(applyPlan(alternative, run.space, row.plan), name), note: planNote(alternative.name, localDate()) };
    ctx.dispatch({ type: "add-alternative", projectId: project.id, segmentId: segment.id, alternative: alt });
    setSaved((s) => ({ ...s, [index]: alt.id }));
  };

  const baseCost = useMemo(() => evaluateCost(project.pricing, resolved, evaluation.build), [project.pricing, resolved, evaluation.build]);
  const baseStrength = evaluation.strength?.ok === true ? evaluation.strength.result.values : null;
  const baseTotal = baseCost.state === "ok" ? (baseCost.result?.total ?? null) : null;

  return (
    <>
      <Panel
        title="Khoảng tìm"
        data-testid="search-space"
        actions={
          <Button
            variant="ghost"
            onClick={() => {
              setSpace(suggestSpace(data, resolved));
              onRemapErrors(() => null);
              setSeed((x) => x + 1);
            }}
          >
            <RotateCcw aria-hidden size={16} /> Lấy lại khoảng gợi ý
          </Button>
        }
      >
        <SpaceForm key={seed} space={space} base={resolved} onChange={setSpace} onFieldError={onFieldError} onRemapErrors={onRemapErrors} />
        <div className="mt-4 grid gap-3 border-t border-line pt-4">
          {errors.length > 0 ? (
            <IssueList title="Sửa ô nhập có lỗi" items={errors.map(([p, message]) => ({ label: SPACE_LABEL[p] ?? fieldLabel(p), message }))} />
          ) : (
            !grid.ok && <IssueList title="Chưa chạy được" items={grid.problems.map((label) => ({ label }))} />
          )}
          {resolved.base.type === "old-asphalt" && <UnverifiedNote />}
          {deflectionAlerts.length > 0 && <IssueList title="Cảnh báo của số liệu đo võng" items={deflectionAlerts.map((w) => ({ label: w.message }))} />}
          {trafficAlerts.length > 0 && <IssueList title="Cảnh báo của bảng quy đổi trục xe" items={trafficAlerts.map((w) => ({ label: w.message }))} />}
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" disabled={!grid.ok || errors.length > 0 || running} onClick={start}>
              <Play aria-hidden size={16} /> {running ? "Đang tính…" : "Chạy tối ưu"}
            </Button>
            {grid.ok && errors.length === 0 && (
              <span className="text-dense text-ink-2" data-testid="grid-size">
                Lưới {formatNumber(grid.plans.length)} phương án.
              </span>
            )}
          </div>
        </div>
      </Panel>
      {run !== null && run.outcome !== null && !run.outcome.ok && (
        <Panel title="Kết quả">
          <IssueList title="Không chạy được bộ tối ưu" items={run.outcome.problems.map((label) => ({ label }))} />
        </Panel>
      )}
      {run?.outcome?.ok === true && (
        <Results
          result={run.outcome.result}
          space={run.space}
          stale={stale}
          picked={picked}
          saved={saved}
          segmentRoute={(id) => formatRoute({ view: "alternative", projectId: project.id, segmentId: segment.id, alternativeId: id })}
          base={{ name: alternative.name, ratio: baseStrength === null ? null : maxRatioOf(baseStrength), total: baseTotal }}
          onPick={setPicked}
          onSave={save}
          onCreatePrices={(rows) => {
            ctx.dispatch({ type: "update-project", projectId: project.id, patch: { pricing: createMissingPrices(project.pricing, rows) } });
            navigate({ view: "prices", projectId: project.id });
          }}
          pricesHref={formatRoute({ view: "prices", projectId: project.id })}
        />
      )}
    </>
  );
}

const SPACE_LABEL: Record<string, string> = {
  "hc.from": "h_c từ",
  "hc.to": "h_c đến",
  "hc.step": "Bước h_c",
  "hb.from": "h_b từ",
  "hb.to": "h_b đến",
  "hb.step": "Bước h_b",
  "hsb.from": "Móng dưới từ",
  "hsb.to": "Móng dưới đến",
  "hsb.step": "Bước móng dưới",
  "hsb.E": "Mô đun E móng dưới",
  maxRatio: "Tỷ lệ sử dụng tối đa",
  stressPm: "P_m tăng một bậc"
};

interface SpaceFormProps {
  space: SearchSpace;
  base: AlternativeDraft;
  onChange: (s: SearchSpace) => void;
  onFieldError: FieldErrorHandler;
  onRemapErrors: ReturnType<typeof useFieldErrors>["onRemapErrors"];
}

function SpaceForm({ space, base, onChange, onFieldError, onRemapErrors }: SpaceFormProps) {
  const data = useMemo(() => loadTccs39Data(), []);
  const levels = useMemo(() => [...new Set([...frLevels(data, base), ...space.fr])].sort((a, b) => a - b), [data, base, space.fr]);
  const suggestions: SuggestionMap = {
    maxRatio: { text: "Để trống: chỉ cần đạt (≤ 100%). Đặt thấp hơn để giữ dự phòng.", source: "kỹ sư chọn", fills: [0.95, 0.9].map((value) => ({ label: formatRatio(value), value })) },
    stressPm: {
      text: "Trục nặng hơn P_m một bậc, chỉ dùng kiểm tra bền vững, không dùng để thiết kế.",
      source: "trị số điển hình Điều A.5",
      fills: pmSteps(data, base.Pm).map((value) => ({ label: `${formatNumber(value)} kN`, value }))
    }
  };
  const { bind, field } = useNumberBinding<SearchSpace>(suggestions, onChange, onFieldError);
  const sub = space.subbase;
  const old = base.base.type === "old-asphalt";
  const onVary = (vary: boolean) => {
    // Các ô của lớp này ẩn hoặc dựng lại: bỏ lỗi gõ dở của chúng, nếu không nút chạy bị khóa bởi ô không còn thấy.
    onRemapErrors((path) => (path.startsWith("hsb.") ? null : path));
    onChange({ ...space, subbase: { ...sub, vary } });
  };
  const onMaterial = (material: typeof sub.material) => {
    // Khoảng Điều 5.2.6 khác nhau theo vật liệu: giữ khoảng cũ thì bỏ sót chiều dày hợp lệ của vật liệu mới.
    onRemapErrors((path) => (path.startsWith("hsb.") && path !== "hsb.E" ? null : path));
    onChange({ ...space, subbase: { ...sub, material, range: subbaseRange(data, material) } });
  };
  const range = (id: "hc" | "hb" | "hsb", title: string, clause: string, note: string, value: RangeDraft, set: (r: RangeDraft) => SearchSpace) => (
    <fieldset key={id === "hsb" ? `hsb-${sub.material ?? ""}` : id} className="grid min-w-0 content-start gap-2">
      <legend className="mb-1 flex items-center gap-1.5 text-body font-semibold text-ink">
        {title} <ClauseHint clause={clause}>{note}</ClauseHint>
      </legend>
      <div className="grid grid-cols-3 gap-2">
        {(["from", "to", "step"] as const).map((k) => (
          <NumberField key={k} label={{ from: "Từ", to: "Đến", step: "Bước" }[k]} unit="m" required {...bind(`${id}.${k}`, value[k], (v) => set({ ...value, [k]: v }))} />
        ))}
      </div>
    </fieldset>
  );
  return (
    <div className="grid grid-cols-1 gap-5">
      <fieldset>
        <legend className="mb-1 flex items-center gap-1.5 text-body font-semibold text-ink">
          Cường độ kéo uốn f_r (MPa) <ClauseHint clause="Bảng 11, Điều 8.2.3">Các cột của Bảng 11 từ f_r,min trở lên theo cấp đường, quy mô và trục nặng nhất.</ClauseHint>
        </legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {levels.map((fr) => (
            <CheckboxField
              key={fr}
              label={`${formatNumber(fr)} (E_c ${base.slab.EcTest === null ? vnd(concreteModulusFromTable(data, fr).Ec) : `thí nghiệm ${vnd(base.slab.EcTest)}`})`}
              checked={space.fr.includes(fr)}
              onChange={(on) => onChange({ ...space, fr: on ? [...space.fr, fr].sort((a, b) => a - b) : space.fr.filter((x) => x !== fr) })}
            />
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {range("hc", "Chiều dày tấm h_c", "Bảng 2, Điều 5.1.4", "Gợi ý từ trị số nhỏ của Bảng 2 đến 0,35 m. Bảng 2 chỉ để tham khảo; h_c chính thức theo kiểm toán.", space.hc, (hc) => ({ ...space, hc }))}
        {!old && range("hb", "Chiều dày móng trên h_b", "Điều 5.2.2", "Khoảng sơ bộ theo loại móng của phương án gốc. Ngoài khoảng thì bộ tối ưu loại, trừ khi bật cho phép.", space.hb, (hb) => ({ ...space, hb }))}
        {!old && <div className="grid content-start gap-3">
          <CheckboxField label="Duyệt chiều dày móng dưới" checked={sub.vary} onChange={onVary} description={base.subbaseLayers.length > 1 ? "Chỉ đổi lớp thứ nhất; các lớp dưới giữ nguyên." : undefined} />
          {sub.vary && (
            <>
              {range("hsb", "Chiều dày móng dưới", "Điều 5.2.6", "Khoảng theo vật liệu: CPĐD hoặc CPĐD gia cố xi măng.", sub.range, (r) => ({ ...space, subbase: { ...sub, range: r } }))}
              <div className="grid grid-cols-2 gap-2">
                <NumberField label="Mô đun E" unit="MPa" required {...bind("hsb.E", sub.E, (E) => ({ ...space, subbase: { ...sub, E } }))} />
                <SelectField label="Vật liệu" value={sub.material} options={MATERIALS} placeholder="Chưa khai báo" onChange={onMaterial} />
              </div>
              <CheckboxField label="Xét cả phương án bỏ lớp này" checked={sub.allowNone} onChange={(allowNone) => onChange({ ...space, subbase: { ...sub, allowNone } })} />
            </>
          )}
        </div>}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <NumberField label="Tỷ lệ sử dụng tối đa cho phép" unit="%" factor={100} range={{ min: 0.01, max: 1 }} {...field("maxRatio", space.maxRatio, (maxRatio) => ({ ...space, maxRatio }))} />
        {!old && <CheckboxField label="Cho phép chiều dày móng ngoài khoảng sơ bộ" checked={space.allowOutsideRange} onChange={(allowOutsideRange) => onChange({ ...space, allowOutsideRange })} description="Mặc định loại phương án ngoài khoảng Điều 5.2.2, 5.2.6. Chỉ bật khi có căn cứ riêng." />}
        {!old && <CheckboxField label="Chỉ xét móng rải, lu một lớp" checked={space.singleLiftOnly} onChange={(singleLiftOnly) => onChange({ ...space, singleLiftOnly })} description={`Mỗi lớp thi công thông thường: ${liftText(data)}. BT nghèo, BTN chưa có căn cứ nên không lọc.`} />}
        <NumberField label="P_m tăng một bậc (kiểm tra bền vững)" unit="kN" {...field("stressPm", space.stressPm, (stressPm) => ({ ...space, stressPm }))} />
      </div>
    </div>
  );
}

interface ResultsProps {
  result: OptimizeResult;
  space: SearchSpace;
  stale: boolean;
  picked: number | null;
  saved: Partial<Record<number, string>>;
  segmentRoute: (alternativeId: string) => string;
  base: { name: string; ratio: number | null; total: number | null };
  onPick: (index: number) => void;
  onSave: (index: number) => void;
  onCreatePrices: (rows: OptimizeResult["unpriced"]) => void;
  pricesHref: string;
}

function Results({ result, space, stale, picked, saved, segmentRoute, base, onPick, onSave, onCreatePrices, pricesHref }: ResultsProps) {
  const { counts, rows, top, lowerLayers } = result;
  const provisional = rows.some((r) => r.status === "accepted" && r.assessment?.provisional === true);
  const pickedRow = picked === null ? undefined : rows[picked];
  const cheapest = rows[top[0]?.index ?? -1]?.assessment?.cost ?? null;
  const saveButton = (index: number) => {
    const id = saved[index];
    return id === undefined ? (
      <Button variant="ghost" disabled={stale} onClick={() => onSave(index)}>
        <Save aria-hidden size={16} /> Lưu thành phương án
      </Button>
    ) : (
      <a href={segmentRoute(id)} className="px-4 text-dense text-primary-text underline-offset-4 hover:underline">
        Đã lưu, mở phương án
      </a>
    );
  };
  const why = [
    result.exclusions.outsideRange > 0 ? `${formatNumber(result.exclusions.outsideRange)} có chiều dày móng ngoài khoảng` : null,
    result.exclusions.multiLift > 0 ? `${formatNumber(result.exclusions.multiLift)} phải chia lớp thi công` : null
  ]
    .filter((x) => x !== null)
    .join("; ");
  const excluded = [
    counts.excluded > 0 ? `${formatNumber(counts.excluded)} đạt nhưng bị loại theo lựa chọn (${why})` : null,
    counts["over-limit"] > 0 ? `${formatNumber(counts["over-limit"])} đạt nhưng vượt ngưỡng tỷ lệ` : null,
    `${formatNumber(counts.infeasible)} không đạt`,
    counts.error > 0 ? `${formatNumber(counts.error)} không tính được` : null
  ].filter((x) => x !== null);

  return (
    <Panel title="Kết quả tối ưu" data-testid="optimize-results" data-stale={stale}>
      <div className="grid grid-cols-1 gap-4">
        {stale && (
          <p className="text-dense text-near" role="status">
            Khoảng tìm, phương án gốc hoặc đơn giá đã đổi sau lần chạy này. Chạy lại trước khi lưu phương án.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-dense text-ink-2">
          <span data-testid="optimize-counts">
            <span className="tabular font-semibold text-ink">{formatNumber(counts.accepted)}</span> / {formatNumber(rows.length)} phương án đạt và có chi phí; {excluded.join(", ")}.
          </span>
          {provisional && <StatusBadge status="near" label="SƠ BỘ" />}
          {provisional && <span>Có đơn giá giả định hoặc ngoài hiệu lực: thứ hạng có thể đổi khi có giá chính thức.</span>}
        </div>
        {counts.unpriced > 0 && (
          <div className="grid gap-2 rounded-control border border-near p-3" data-testid="unpriced">
            <p className="flex flex-wrap items-center gap-2 text-dense text-ink">
              <StatusBadge status="near" label="THIẾU ĐƠN GIÁ" /> {formatNumber(counts.unpriced)} phương án đạt chưa được xếp hạng, nên phương án rẻ nhất dưới đây có thể chưa phải rẻ nhất.
            </p>
            {result.costIssues.length > 0 && <IssueList title="Còn thiếu" items={result.costIssues.map((label) => ({ label }))} />}
            {result.unpriced.length > 0 && (
              <IssueList title="Công tác chưa có đơn giá dùng được" items={result.unpriced.map((r) => ({ label: r.key.detail === "" ? r.line.description : `${r.key.priceName ?? r.line.description} (${r.key.detail})`, ...(r.problem === null ? {} : { message: r.problem }) }))} />
            )}
            <div className="flex flex-wrap items-center gap-3">
              {result.unpriced.some((r) => r.priceId === null) && (
                <Button onClick={() => onCreatePrices(result.unpriced)}>
                  <ListPlus aria-hidden size={16} /> Tạo đơn giá cho công tác chưa gán
                </Button>
              )}
              <a href={pricesHref} className="text-dense text-primary-text underline-offset-4 hover:underline">
                Mở sổ đơn giá
              </a>
            </div>
          </div>
        )}
        {result.errors.length > 0 && <IssueList title="Phương án không tính được" items={result.errors.map((label) => ({ label }))} />}
        {top.length === 0 ? (
          <p className="text-ink-2">{result.fbrShortOf !== null ? `Không có phương án nào đạt vì f_br của móng bê tông nghèo nhỏ hơn ${formatNumber(result.fbrShortOf)} MPa (Bảng 3). Tăng f_br ở phương án gốc; đổi h_c, f_r không khắc phục được.` : counts.unpriced > 0 ? "Nhập đơn giá để xếp hạng." : counts.excluded > 0 ? "Các phương án đạt đều bị loại theo lựa chọn. Xem lại khoảng chiều dày móng, hai ô chọn, ngưỡng tỷ lệ ở Khoảng tìm và chiều dày các lớp giữ nguyên ở phương án gốc." : "Không có phương án nào đạt trong khoảng tìm. Tăng h_c, f_r hoặc nới ngưỡng tỷ lệ."}</p>
        ) : (
          <>
            <div className="plate rounded-control p-4">
              <ScatterChart rows={rows} lowerLayers={lowerLayers} pareto={result.pareto} maxRatio={space.maxRatio} picked={picked} onPick={onPick} />
            </div>
            {pickedRow?.assessment != null && picked !== null && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-control border border-line-2 p-3 text-dense" data-testid="picked-plan">
                <span className="text-body font-semibold text-ink">{planName(pickedRow.plan, lowerLayers)}</span>
                <span className="tabular text-ink">{pickedRow.assessment.cost === null ? "—" : `${vnd(pickedRow.assessment.cost)} đ/m²`}</span>
                <span className="text-ink-2">
                  ĐK1 {formatRatio(pickedRow.assessment.dk1Ratio)} · ĐK2 {formatRatio(pickedRow.assessment.dk2Ratio)}
                  {pickedRow.assessment.dk3Ratio !== null && ` · ĐK3 ${formatRatio(pickedRow.assessment.dk3Ratio)}`}
                </span>
                {pickedRow.assessment.outsideRange && <span className="text-near">Chiều dày móng ngoài khoảng Điều 5.2.2, 5.2.6</span>}
                {multiLift(pickedRow.assessment) && <span className="text-near">Phải chia lớp thi công</span>}
                <Versus cost={pickedRow.assessment.cost} base={base} />
                {pickedRow.status === "infeasible" ? <StatusBadge status="fail" /> : saveButton(picked)}
              </div>
            )}
            <TopTable rows={rows} lowerLayers={lowerLayers} top={top} cheapest={cheapest} picked={picked} onPick={onPick} saveButton={saveButton} />
            <p className="text-caption text-ink-2">
              Bền vững: tính lại ĐK1–3 với N_e bằng cận trên quy mô giao thông (Bảng 1) và với P_m tăng một bậc, xét lại cả cấu tạo, giữ nguyên quy mô giao thông. Số lớp thi công chỉ để tham khảo, tùy thiết bị lu; đơn giá theo m³ chưa gồm chi phí thêm khi phải chia lớp.
            </p>
          </>
        )}
      </div>
    </Panel>
  );
}

function Versus({ cost, base }: { cost: number | null; base: ResultsProps["base"] }) {
  if (cost === null || base.total === null) return null;
  const d = cost - base.total;
  if (Math.abs(d) < 0.5) return <span className="text-ink-2">bằng chi phí phương án gốc</span>;
  return (
    <span className="text-ink-2" data-testid="versus-base">
      {d < 0 ? "▼ rẻ hơn" : "▲ đắt hơn"} phương án gốc {vnd(Math.abs(d))} đ/m² ({formatNumber(Math.abs(d) / base.total, { style: "percent", maximumFractionDigits: 1 })})
    </span>
  );
}

/** Chỉ nhắc khi có lớp móng phải chia từ hai lớp thi công trở lên; "?" là lớp chưa có căn cứ. */
function Lifts({ lifts }: { lifts: ReadonlyArray<number | null> }) {
  return !lifts.some((n) => n !== null && n > 1) ? null : <span className="block text-caption whitespace-nowrap text-near">{lifts.map((n) => n ?? "?").join(" + ")} lớp thi công</span>;
}

function StressCell({ stress }: { stress: TopPlan["stress"] }) {
  const badge = { robust: ["pass", "Bền vững"], sensitive: ["near", "Nhạy cảm"], "not-evaluated": ["na", "Chưa xét đủ"] } as const;
  const [status, label] = badge[stress.verdict];
  return (
    <div className="grid gap-0.5">
      <StatusBadge status={status} label={label} className="justify-self-start" />
      {stress.outcomes.map(({ id, outcome }) => (
        <span key={id} className="text-caption whitespace-nowrap text-ink-2">
          {id === "Ne" ? "N_e cận trên" : "P_m tăng"}: {outcome.state === "ok" ? `${formatRatio(outcome.ratio)}${outcome.pass ? "" : `, không đạt${outcome.reason === undefined ? "" : ` ${outcome.reason}`}`}` : outcome.reason}
        </span>
      ))}
    </div>
  );
}

function TopTable({ rows, lowerLayers, top, cheapest, picked, onPick, saveButton }: { rows: OptimizeResult["rows"]; lowerLayers: readonly number[]; top: readonly TopPlan[]; cheapest: number | null; picked: number | null; onPick: (i: number) => void; saveButton: (i: number) => ReactNode }) {
  return (
    <div className="plate overflow-x-auto rounded-control">
      <table className="w-full text-dense" data-testid="top-plans">
        <caption className="px-3 pt-2 text-left text-ink-2">{top.length} phương án rẻ nhất</caption>
        <thead className="text-ink-2">
          <tr className="border-b border-line text-left whitespace-nowrap">
            {["", "f_r (MPa)", "h_c (m)", "h_b (m)", "Móng dưới (m)", "Tỷ lệ lớn nhất", "Chi phí (đ/m²)", "So rẻ nhất", "Bền vững", ""].map((t, i) => (
              <th key={i} className={`px-3 py-2 font-medium ${(i > 0 && i < 5) || i === 6 || i === 7 ? "text-right" : ""}`}>
                {t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {top.map(({ index, stress }, i) => {
            const row = rows[index];
            const a = row?.assessment;
            if (row === undefined || a == null || a.cost === null) return null;
            return (
              <tr key={index} className={`border-b border-line align-top last:border-b-0 ${picked === index ? "bg-selection" : ""}`} data-plan={planName(row.plan, lowerLayers)}>
                <td className="px-3 py-2">
                  <button type="button" className="tabular rounded-pill border border-line-2 px-2 text-ink hover:border-selection-ring" aria-pressed={picked === index} aria-label={`Chọn phương án hạng ${i + 1}: ${planName(row.plan, lowerLayers)}`} onClick={() => onPick(index)}>
                    {i + 1}
                  </button>
                </td>
                <td className="tabular px-3 py-2 text-right text-ink">{formatNumber(row.plan.fr)}</td>
                <td className="tabular px-3 py-2 text-right text-ink">
                  {metres(row.plan.hc)}
                  {a.hcBelowReference && <span className="block text-caption text-near">dưới Bảng 2</span>}
                </td>
                <td className="tabular px-3 py-2 text-right text-ink">
                  {row.plan.hb === 0 ? "—" : metres(row.plan.hb)}
                  <Lifts lifts={[a.baseLifts]} />
                </td>
                <td className="tabular px-3 py-2 text-right text-ink">{subbaseThicknesses(row.plan, lowerLayers).map(metres).join(" + ") || "không"}
                  <Lifts lifts={a.subbaseLifts} />
                </td>
                <td className="px-3 py-2">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="tabular text-ink">{formatRatio(a.ratio)}</span>
                    <StatusBadge status={displayStatus("pass", a.ratio)} />
                  </span>
                  {a.constructiveWarnings > 0 && <span className="text-caption text-near">{a.constructiveWarnings} cảnh báo cấu tạo</span>}
                </td>
                <td className="tabular px-3 py-2 text-right font-semibold text-ink">{vnd(a.cost)}</td>
                <td className="tabular px-3 py-2 text-right whitespace-nowrap text-ink-2">{cheapest === null || i === 0 ? "—" : `+${vnd(a.cost - cheapest)}`}</td>
                <td className="px-3 py-2">
                  <StressCell stress={stress} />
                </td>
                <td className="px-3 py-1.5 whitespace-nowrap">{saveButton(index)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
