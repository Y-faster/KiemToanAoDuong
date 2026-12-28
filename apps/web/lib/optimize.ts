import { CalcError, compareClose } from "@kiemtoan/pave-common";
import { gridAxis, gridProduct, search, stressTest, type Assessment, type CandidateStatus, type StressResult, type StressScenario, type VariantCheck } from "@kiemtoan/optimizer";
import { checkConstructive, checkRigidPavement, coefficient, constructionLifts, frMinOf, loadTccs39Data, trafficClassOf, type ConstructiveTraffic, type ConstructiveValues, type PavementInput, type RigidValues, type Tccs39Data } from "@kiemtoan/tccs39";
import { formatNumber } from "@kiemtoan/ui";
import { buildInput } from "./build-input";
import { evaluateCost, type CostRow } from "./cost";
import { evaluateAlternative, overallVerdict } from "./evaluate";
import { TRAFFIC_CLASS_LABEL, fieldLabel } from "./labels";
import type { AlternativeDraft, Pricing, ResolvedAlternative, SubbaseLayerDraft } from "./model";

/*
 * Tối ưu phương án (KB5) cho TCCS 39: duyệt lưới f_r × h_c × h_b × h_sb quanh một phương án gốc, đánh giá từng phương án bằng
 * đúng đường của màn hình phương án (evaluateAlternative, evaluateCost), rồi giao cho @kiemtoan/optimizer lọc và xếp hạng.
 * Hàm thuần, chạy trong Web Worker (optimize.worker.ts). Khoảng duyệt là phạm vi tìm, không phải hệ số tính toán.
 */

type Num = number | null;
export interface RangeDraft {
  from: Num;
  to: Num;
  step: Num;
}
export type SubbaseMaterial = SubbaseLayerDraft["material"];

export interface SearchSpace {
  /** Các mức f_r đang chọn (MPa). */
  fr: number[];
  hc: RangeDraft;
  hb: RangeDraft;
  subbase: {
    /** true: duyệt chiều dày lớp móng dưới thứ nhất; false: giữ như phương án gốc. */
    vary: boolean;
    /** Xét thêm phương án bỏ lớp này. */
    allowNone: boolean;
    range: RangeDraft;
    E: Num;
    material: SubbaseMaterial;
  };
  /** Xét cả chiều dày móng ngoài khoảng sơ bộ Điều 5.2.2, 5.2.6 (kỹ sư chốt 25/12/2026: mặc định loại). */
  allowOutsideRange: boolean;
  /** Chỉ xét phương án mà mỗi lớp móng rải, lu được trong một lớp thi công. */
  singleLiftOnly: boolean;
  /** Ngưỡng tỷ lệ sử dụng tối đa; null = chỉ cần lõi kết luận đạt. */
  maxRatio: Num;
  /** P_m tăng một bậc (kN) dùng kiểm tra bền vững; null = chưa xét. */
  stressPm: Num;
}

/** Một phương án của lưới. hsb = 0: không có lớp móng dưới thứ nhất; hb = 0: tấm đặt trên mặt đường nhựa cũ, không có móng mới. */
export interface Plan {
  fr: number;
  hc: number;
  hb: number;
  hsb: number;
}

/** Số phương án được kiểm tra bền vững và hiện trong bảng. */
export const TOP_N = 10;
/** Chặn lưới quá lớn: khoảng 5 lần lưới đầy đủ của kế hoạch (1.620 phương án). */
export const MAX_PLANS = 10_000;
/** Cận trên h_c của lưới đề xuất trong docs/plan.md (KB5) và bảng quét h_c của bảng tính (m): phạm vi tìm, sửa được. */
const HC_SEARCH_MAX = 0.35;

/**
 * Các mức f_r của Bảng 11 từ f_r,min (Điều 8.2.3) trở lên; chưa đủ số liệu xét f_r,min thì mọi mức.
 * Có E_c thí nghiệm thì chỉ còn f_r của phương án gốc (kể cả không trùng cột Bảng 11): E_c đo được chỉ đúng cho bê tông đó.
 */
export function frLevels(data: Tccs39Data, d: AlternativeDraft): number[] {
  if (d.slab.EcTest !== null) return d.slab.fr === null ? [] : [d.slab.fr];
  const all = data.concreteModulus.records.map((r) => r.frMPa);
  const axle = Math.max(d.Pm ?? 0, d.maxAxleLoad ?? 0);
  if (d.roadClass === null || d.Ne === null || !(d.Ne > 0) || !(axle > 0)) return all;
  const min = frMinOf(data, d.roadClass, trafficClassOf(data, d.Ne), axle);
  return all.filter((fr) => fr >= min);
}

const EMPTY: RangeDraft = { from: null, to: null, step: null };
/** Bước 1 cm cho khoảng hẹp (≤ 5 cm), 2 cm cho khoảng rộng hơn: giữ lưới cỡ kế hoạch, người dùng sửa được. */
const stepFor = (min: number, max: number): number => (max - min > 0.05 + 1e-9 ? 0.02 : 0.01);
const rangeOf = (r: { min: number; max: number } | undefined): RangeDraft => (r === undefined ? EMPTY : { from: r.min, to: r.max, step: stepFor(r.min, r.max) });

/** Khoảng chiều dày móng dưới theo vật liệu (Điều 5.2.6); chưa khai báo thì gợi ý như vật liệu hạt. */
export const subbaseRange = (data: Tccs39Data, material: SearchSpace["subbase"]["material"]): RangeDraft => rangeOf(data.baseRequirements.subbase.thicknessRangesM.find((r) => r.material === (material ?? "granular")));

/** Khoảng tìm gợi ý từ bảng tra (Bảng 2, Điều 5.2.2, 5.2.6) theo phương án gốc đã điền số giao thông. */
export function suggestSpace(data: Tccs39Data, d: AlternativeDraft): SearchSpace {
  const tc = d.Ne !== null && d.Ne > 0 ? trafficClassOf(data, d.Ne) : null;
  const slabRow = data.slabThicknessReference.records.find((r) => d.roadClass !== null && r.roadClasses.includes(d.roadClass));
  const hcRef = tc === null ? null : (slabRow?.[tc] ?? null);
  const hcFrom = hcRef === null ? d.slab.hc : hcRef.min / 100;
  const layer = d.subbaseLayers[0];
  return {
    fr: frLevels(data, d),
    hc: { from: hcFrom, to: hcFrom === null ? null : Math.max(HC_SEARCH_MAX, hcFrom), step: 0.01 },
    // Bước 1 cm: không bỏ qua chiều dày tận dụng hết một lớp thi công (18 cm với CPĐD gia cố xi măng).
    hb: { ...rangeOf(data.baseRequirements.baseThicknessRangesM.find((r) => r.baseType === d.base.type)), step: 0.01 },
    subbase: {
      vary: layer !== undefined,
      // Điều 5.2.5: quy mô nặng trở lên phải có móng dưới, nên không xét bỏ lớp duy nhất.
      allowNone: tc !== null && !data.baseRequirements.subbase.requiredForTrafficClasses.includes(tc),
      range: layer === undefined ? EMPTY : subbaseRange(data, layer.material),
      E: layer?.E ?? null,
      material: layer?.material ?? null
    },
    allowOutsideRange: false,
    singleLiftOnly: false,
    maxRatio: null,
    stressPm: null
  };
}

export type GridBuild = { ok: true; plans: Plan[] } | { ok: false; problems: string[] };

function axis(name: string, r: RangeDraft, problems: string[]): number[] {
  if (r.from === null || r.to === null || r.step === null) {
    problems.push(`${name}: nhập đủ từ, đến và bước`);
    return [];
  }
  if (!(r.from > 0)) {
    problems.push(`${name}: chiều dày phải > 0`);
    return [];
  }
  try {
    return gridAxis(r.from, r.to, r.step);
  } catch (e) {
    if (!(e instanceof CalcError)) throw e;
    problems.push(`${name}: ${e.message}`);
    return [];
  }
}

/** Dựng lưới; lưới rỗng, quá lớn hoặc phương án gốc chưa đủ số liệu thì báo lý do thay vì chạy. */
export function buildGrid(base: ResolvedAlternative, s: SearchSpace): GridBuild {
  const problems: string[] = [];
  const first = s.fr[0];
  if (first === undefined) problems.push("Chọn ít nhất một mức f_r");
  const testedFr = base.slab.EcTest === null ? null : base.slab.fr;
  if (testedFr !== null && s.fr.some((x) => !compareClose(x, testedFr, { rel: 1e-9 }).ok)) {
    problems.push(`Phương án gốc dùng E_c thí nghiệm, chỉ đúng cho f_r = ${formatNumber(testedFr)} MPa: bỏ các mức f_r khác hoặc để trống E_c thí nghiệm`);
  }
  const hc = axis("h_c", s.hc, problems);
  const old = base.base.type === "old-asphalt";
  const hb = old ? [0] : axis("h_b", s.hb, problems);
  // Thiếu vật liệu thì lõi không kiểm tra được chiều dày (Điều 5.2.6) và không đếm được lớp thi công: phương án sẽ lọt bộ lọc.
  const needMaterial = !old && (!s.allowOutsideRange || s.singleLiftOnly);
  if (needMaterial) {
    base.subbaseLayers.forEach((l, i) => {
      if (l.material === null && !(s.subbase.vary && i === 0)) problems.push(`Lớp móng dưới thứ ${i + 1} giữ nguyên nhưng chưa khai báo vật liệu nên không kiểm tra được chiều dày và số lớp thi công: khai báo ở phương án gốc`);
    });
  }
  let hsb: number[];
  if (old) {
    hsb = [0];
  } else if (s.subbase.vary) {
    if (s.subbase.E === null) problems.push("Móng dưới: nhập mô đun E");
    if (s.subbase.material === null && needMaterial) problems.push("Móng dưới: chọn vật liệu để kiểm tra chiều dày và số lớp thi công (khai báo ở phương án gốc thì không phải chọn lại)");
    hsb = [...(s.subbase.allowNone ? [0] : []), ...axis("Móng dưới", s.subbase.range, problems)];
  } else {
    hsb = [base.subbaseLayers[0]?.h ?? 0];
  }
  if (s.stressPm !== null && base.Pm !== null && !(s.stressPm > base.Pm)) problems.push(`P_m kiểm tra bền vững phải lớn hơn P_m của phương án (${formatNumber(base.Pm)} kN)`);
  if (problems.length > 0 || first === undefined) return { ok: false, problems };
  const count = s.fr.length * hc.length * hb.length * hsb.length;
  if (count > MAX_PLANS) return { ok: false, problems: [`Lưới có ${formatNumber(count)} phương án, tối đa ${formatNumber(MAX_PLANS)}: tăng bước hoặc thu hẹp khoảng`] };
  const plans = gridProduct({ fr: s.fr, hc, hb, hsb }, ["fr", "hc", "hb", "hsb"]).map((m): Plan => {
    const at = (k: keyof Plan): number => {
      const v = m.get(k);
      if (v === undefined) throw new Error(`lưới thiếu trục ${k}`);
      return v;
    };
    return { fr: at("fr"), hc: at("hc"), hb: at("hb"), hsb: at("hsb") };
  });
  // Các ô khác của phương án gốc phải đủ: thử dựng đầu vào với một phương án có lớp móng dưới đang duyệt (nếu có).
  const sample = plans.find((p) => p.hsb > 0) ?? plans[0];
  if (sample !== undefined) {
    const b = buildInput(applyPlan(base, s, sample));
    if (!b.ok) return { ok: false, problems: [...b.missing.map((p) => `Phương án gốc còn thiếu: ${fieldLabel(p)}`), ...b.issues.map((i) => `${fieldLabel(i.path)}: ${i.message}`)] };
    const traffic = [...b.trafficMissing.map((p) => `Phương án gốc còn thiếu (kiểm tra cấu tạo): ${fieldLabel(p)}`), ...b.trafficIssues.map((i) => `${fieldLabel(i.path)}: ${i.message}`)];
    if (traffic.length > 0) return { ok: false, problems: traffic };
  }
  return { ok: true, plans };
}

/** Phương án gốc với f_r, h_c, h_b và lớp móng dưới thứ nhất thay theo lưới; mọi ô khác giữ nguyên. */
export function applyPlan(base: ResolvedAlternative, s: Pick<SearchSpace, "subbase">, p: Plan): ResolvedAlternative {
  const slab = { ...base.slab, fr: p.fr, hc: p.hc };
  if (base.base.type === "old-asphalt") return { ...base, slab };
  const [layer, ...rest] = base.subbaseLayers;
  const subbaseLayers = !s.subbase.vary
    ? base.subbaseLayers
    : p.hsb === 0
      ? rest
      : [{ id: layer?.id ?? "L1", h: p.hsb, E: s.subbase.E, material: s.subbase.material }, ...rest];
  return { ...base, slab, base: { ...base.base, hb: p.hb }, subbaseLayers };
}

export interface PlanAssessment extends Assessment {
  dk1Ratio: number;
  dk2Ratio: number;
  dk3Ratio: number | null;
  /** Số kiểm tra cấu tạo ở mức cảnh báo (ngoài khoảng sơ bộ, không chặn). */
  constructiveWarnings: number;
  /** Chiều dày móng trên hoặc móng dưới ngoài khoảng sơ bộ (Điều 5.2.2, 5.2.6). */
  outsideRange: boolean;
  /** h_c mỏng hơn trị số tham khảo Bảng 2. */
  hcBelowReference: boolean;
  /** Số lớp thi công của móng trên và từng lớp móng dưới; null = chưa có căn cứ (vật liệu khác hoặc chưa khai báo). */
  baseLifts: number | null;
  subbaseLifts: Array<number | null>;
  /** Có đơn giá giả định hoặc ngoài hiệu lực. */
  provisional: boolean;
}

export const maxRatioOf = (v: Pick<RigidValues, "dk1Ratio" | "dk2Ratio" | "dk3Ratio">): number => Math.max(v.dk1Ratio, v.dk2Ratio, v.dk3Ratio ?? Number.NEGATIVE_INFINITY);

/** Có lớp móng phải chia từ hai lớp thi công trở lên. */
export const multiLift = (a: Pick<PlanAssessment, "baseLifts" | "subbaseLifts">): boolean => [a.baseLifts, ...a.subbaseLifts].some((n) => n !== null && n > 1);

/** Kết luận cường độ ĐK1–3 của lõi cho một bộ đầu vào đã đổi N_e, P_m, E_0 hoặc f_r. */
export function strengthCheck(input: PavementInput): VariantCheck {
  const v = checkRigidPavement(input).values;
  return { pass: v.strengthOk === "pass", ratio: maxRatioOf(v) };
}

export interface OptimizeRequest {
  /** Phương án gốc đã điền số giao thông của đoạn. */
  base: ResolvedAlternative;
  space: SearchSpace;
  pricing: Pricing;
}
export interface PlanRow {
  plan: Plan;
  status: CandidateStatus;
  assessment: PlanAssessment | null;
}
export interface TopPlan {
  /** Vị trí trong `rows`. */
  index: number;
  stress: StressResult;
}
export interface OptimizeResult {
  rows: PlanRow[];
  top: TopPlan[];
  pareto: number[];
  /** Chiều dày các lớp móng dưới giữ nguyên bên dưới lớp thứ nhất (m). */
  lowerLayers: number[];
  counts: Record<CandidateStatus, number>;
  /** Số phương án đạt bị loại theo lựa chọn, theo lý do (một phương án có thể thuộc cả hai). */
  exclusions: { outsideRange: number; multiLift: number };
  /** f_br tối thiểu (MPa, Bảng 3) khi móng BT nghèo của phương án gốc không đủ: lưới không thay f_br nên mọi phương án đều không đạt. */
  fbrShortOf: number | null;
  /** Công tác chưa có đơn giá dùng được trong các phương án đạt, mỗi khóa đơn giá một dòng. */
  unpriced: CostRow[];
  /** Lý do chung làm chi phí không tính được (thiếu ngày tính, hạng mục thêm chưa đủ). */
  costIssues: string[];
  /** Lỗi của lõi khi đánh giá, bỏ trùng. */
  errors: string[];
}
export type OptimizeOutcome = { ok: true; result: OptimizeResult } | { ok: false; problems: string[] };

/** Phương án khi kiểm tra bền vững: đầu vào lõi, số liệu giao thông cho cấu tạo và N_e dùng xếp quy mô. */
export interface StressCase {
  input: PavementInput;
  traffic: ConstructiveTraffic;
  /**
   * Quy mô giao thông giữ theo N_e thiết kế: tình huống N_e chỉ đi đến cận trên của chính quy mô đó. Trị số 3·10⁴ được quy ước
   * thuộc quy mô Trung bình (U-01), nếu xếp lại quy mô thì móng CPĐD của đường quy mô Nhẹ sẽ không đạt chỉ vì quy ước này.
   */
  classNe: number;
}

/** Kết luận cường độ và cấu tạo của lõi cho một tình huống bất lợi (kỹ sư chốt 25/12/2026: xét lại cả cấu tạo). */
export function stressCheck(c: StressCase): VariantCheck {
  const strength = strengthCheck(c.input);
  const v = checkConstructive({ ...c.input, Ne: c.classNe }, c.traffic).values;
  if (v.constructiveOk === "pass") return strength;
  return { ...strength, pass: false, reason: constructiveReason(v) };
}

const constructiveReason = (v: ConstructiveValues): string => (v.frCheck === "fail" ? `cấu tạo: f_r nhỏ hơn f_r,min ${formatNumber(v.frMin)} MPa` : "cấu tạo");

export function stressScenarios(data: Tccs39Data, stressPm: Num): Array<StressScenario<StressCase>> {
  return [
    {
      id: "Ne",
      apply: (c) => {
        const key = trafficClassOf(data, c.classNe);
        const NeMax = data.trafficClasses.records.find((r) => r.key === key)?.NeMax ?? null;
        if (NeMax === null) return { ok: false, reason: `Bảng 1 không có cận trên cho quy mô ${TRAFFIC_CLASS_LABEL[key]}` };
        return { ok: true, candidate: { ...c, input: { ...c.input, Ne: NeMax } } };
      }
    },
    { id: "Pm", apply: (c) => (stressPm === null ? { ok: false, reason: "Chưa nhập P_m tăng một bậc" } : { ok: true, candidate: { ...c, input: { ...c.input, Pm: stressPm } } }) }
  ];
}

export function optimize({ base, space, pricing }: OptimizeRequest): OptimizeOutcome {
  const grid = buildGrid(base, space);
  if (!grid.ok) return grid;
  const data = loadTccs39Data();
  const unpriced = new Map<string, CostRow>();
  const costIssues = new Set<string>();
  const exclusions = { outsideRange: 0, multiLift: 0 };
  let fbrShortOf: number | null = null;

  const found = search(
    grid.plans,
    (plan): PlanAssessment => {
      const draft = applyPlan(base, space, plan);
      const ev = evaluateAlternative(draft);
      const { strength, constructive } = ev;
      if (strength === null || constructive === null) throw new CalcError("INVALID_INPUT", "Phương án chưa đủ số liệu", { plan });
      if (!strength.ok) throw new CalcError("INVALID_INPUT", strength.message, { code: strength.code });
      if (!constructive.ok) throw new CalcError("INVALID_INPUT", constructive.message, { code: constructive.code });
      const v = strength.result.values;
      const feasible = overallVerdict(ev) === "pass";
      const k = constructive.result.values;
      if (k.fbrCheck === "fail") fbrShortOf = k.fbrMin;
      const outsideRange = k.hbCheck === "warning" || k.subbaseThicknessCheck === "warning";
      const lifts = {
        baseLifts: draft.base.type === null || draft.base.type === "old-asphalt" || draft.base.hb === null ? null : constructionLifts(draft.base.type, draft.base.hb, data),
        subbaseLifts: draft.subbaseLayers.map((l) => (l.material === null || l.h === null ? null : constructionLifts(l.material, l.h, data)))
      };
      const dropRange = outsideRange && !space.allowOutsideRange;
      const dropLift = space.singleLiftOnly && multiLift(lifts);
      if (feasible && dropRange) exclusions.outsideRange += 1;
      if (feasible && dropLift) exclusions.multiLift += 1;
      const excluded = dropRange || dropLift;
      const wanted = feasible && !excluded;
      const cost = evaluateCost(pricing, draft, ev.build);
      if (wanted && cost.state === "ok" && cost.result === null) {
        cost.issues.forEach((i) => costIssues.add(i));
        for (const r of cost.rows) if (r.line.quantity > 0 && r.cost === null && r.problem !== null) unpriced.set(r.key.key, r);
      }
      if (wanted && cost.state === "error") costIssues.add(cost.message);
      const total = cost.state === "ok" ? cost.result : null;
      return {
        feasible,
        excluded,
        ratio: maxRatioOf(v),
        cost: total?.total ?? null,
        dk1Ratio: v.dk1Ratio,
        dk2Ratio: v.dk2Ratio,
        dk3Ratio: v.dk3Ratio,
        constructiveWarnings: k.warningCount,
        outsideRange,
        hcBelowReference: k.hcReferenceCheck === "warning",
        ...lifts,
        provisional: total?.provisional ?? false
      };
    },
    space.maxRatio === null ? {} : { maxRatio: space.maxRatio }
  );

  const scenarios = stressScenarios(data, space.stressPm);
  const top = found.ranked.slice(0, TOP_N).flatMap((index): TopPlan[] => {
    const plan = grid.plans[index];
    const build = plan === undefined ? null : buildInput(applyPlan(base, space, plan));
    if (build?.ok !== true || build.traffic === null) return [];
    const candidate: StressCase = { input: build.input, traffic: build.traffic, classNe: build.input.Ne };
    return [{ index, stress: stressTest(candidate, scenarios, stressCheck) }];
  });
  return {
    ok: true,
    result: {
      rows: found.evaluated.map(({ candidate, status, assessment }) => ({ plan: candidate, status, assessment })),
      top,
      pareto: found.pareto,
      lowerLayers: base.subbaseLayers.slice(1).flatMap((l) => (l.h === null ? [] : [l.h])),
      counts: found.counts,
      exclusions,
      fbrShortOf,
      unpriced: [...unpriced.values()],
      costIssues: [...costIssues],
      errors: [...new Set(found.evaluated.flatMap((e) => (e.error === null ? [] : [e.error])))]
    }
  };
}

const cm = (m: number): string => formatNumber(m * 100, { maximumFractionDigits: 1 });
/** Chiều dày mọi lớp móng dưới của một phương án: lớp đang duyệt (nếu có) rồi các lớp giữ nguyên. */
export const subbaseThicknesses = (p: Plan, lowerLayers: readonly number[]): number[] => [...(p.hsb === 0 ? [] : [p.hsb]), ...lowerLayers];

/** "f_r 5 · 22/15/18 cm": f_r (MPa) và chiều dày tấm / móng trên / các lớp móng dưới. */
export function planName(p: Plan, lowerLayers: readonly number[]): string {
  return `f_r ${formatNumber(p.fr)} · ${[p.hc, ...(p.hb === 0 ? [] : [p.hb]), ...subbaseThicknesses(p, lowerLayers)].map(cm).join("/")} cm`;
}

/** Ghi chú nguồn của phương án lưu từ kết quả tối ưu. */
export function planNote(baseName: string, date: string): string {
  return `Chọn từ màn Tối ưu ngày ${date}, phương án gốc "${baseName}".`;
}

/** P_m điển hình (Điều A.5) lớn hơn P_m đang dùng, để gợi ý bậc tăng – kỹ sư quyết định. */
export function pmSteps(data: Tccs39Data, Pm: Num): number[] {
  return Pm === null ? [] : coefficient(data, "PmTypical").value.filter((x) => x > Pm);
}
