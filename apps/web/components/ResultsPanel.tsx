"use client";

import type { CalcWarning, TraceEntry } from "@kiemtoan/pave-common";
import type { CheckStatus, ConstructiveValues, JointValues, PavementInput, RigidValues } from "@kiemtoan/tccs39";
import {
  CheckCard,
  CONSTRUCTIVE_STATUS,
  displayStatus,
  formatNumber,
  formatRatio,
  Panel,
  ProvenanceTag,
  StatusBadge,
  Sym,
  TabsList,
  TabsPanel,
  TabsRoot,
  TabsTab
} from "@kiemtoan/ui";
import type { ReactNode } from "react";
import { UnverifiedNote } from "./UnverifiedNote";
import type { Evaluation, OverallVerdict } from "../lib/evaluate";
import { overallVerdict } from "../lib/evaluate";
import { BASE_TYPE_LABEL, fieldLabel, TRAFFIC_CLASS_LABEL } from "../lib/labels";

/*
 * Kết luận của một phương án. Mọi kết luận đạt/không đạt lấy từ verdict của lõi; giao diện chỉ hiển thị
 * (tỷ lệ sử dụng, mức "sát ngưỡng" 95% là quy ước hiển thị của design system).
 */

const n = (x: number, digits = 3) => formatNumber(x, { maximumFractionDigits: digits });
const mpa = (x: number) => `${n(x)} MPa`;

const OVERALL: Record<OverallVerdict, { status: "pass" | "fail" | "na"; label: string; text: string }> = {
  pass: { status: "pass", label: "ĐẠT", text: "Đạt cường độ (ĐK1–3) và đạt yêu cầu cấu tạo" },
  fail: { status: "fail", label: "KHÔNG ĐẠT", text: "Có điều kiện cường độ hoặc yêu cầu cấu tạo không đạt" },
  incomplete: { status: "na", label: "Chưa đủ dữ liệu", text: "Nhập đủ các ô bắt buộc để kiểm toán" },
  error: { status: "fail", label: "Lỗi đầu vào", text: "Sửa các ô có lỗi để kiểm toán" }
};

export interface ResultsPanelProps {
  evaluation: Evaluation;
  /** Ô đang gõ sai (đường dẫn → thông báo): chưa đưa vào lõi, kết quả tạm ẩn. */
  invalid: ReadonlyArray<{ path: string; message: string }>;
  /** Cảnh báo quy đổi N_e của đoạn làm sai lệch kết luận (Σ tỷ lệ khác 100 %…): hiện ngay dưới kết luận. */
  alerts?: readonly CalcWarning[];
}

export function ResultsPanel({ evaluation: ev, invalid, alerts = [] }: ResultsPanelProps) {
  if (invalid.length > 0) {
    return (
      <Panel title="Kết luận" data-testid="results" data-overall="error">
        <Banner verdict="error" />
        <IssueList title="Ô nhập có lỗi (chưa đưa vào tính toán)" items={invalid.map((i) => ({ label: fieldLabel(i.path), message: i.message }))} />
      </Panel>
    );
  }
  const verdict = overallVerdict(ev);
  const b = ev.build;
  return (
    <div className="grid grid-cols-1 gap-4" data-testid="results" data-overall={verdict}>
      <Panel title="Kết luận">
        <Banner verdict={verdict} />
        {b.ok && b.input.base.type === "old-asphalt" && <UnverifiedNote />}
        {alerts.map((w) => (
          <p key={w.code} role="status" className="mb-3 flex flex-wrap items-center gap-2 text-dense text-ink" data-testid="traffic-alert">
            <StatusBadge status="near" label="LƯU Ý" /> {w.message}
          </p>
        ))}
        {!b.ok && b.missing.length > 0 && <IssueList title="Còn thiếu" items={b.missing.map((p) => ({ label: fieldLabel(p) }))} />}
        {!b.ok && b.issues.length > 0 && (
          <IssueList title="Giá trị không hợp lệ theo schema của lõi" items={b.issues.map((i) => ({ label: fieldLabel(i.path), message: i.message }))} />
        )}
        {ev.strength !== null && !ev.strength.ok && <IssueList title={`Lõi báo lỗi (${ev.strength.code})`} items={[{ label: ev.strength.message }]} />}
        {ev.strength?.ok && b.ok && <StrengthSummary v={ev.strength.result.values} input={b.input} />}
      </Panel>

      {ev.strength?.ok && (
        <Panel title="Chi tiết">
          <TabsRoot defaultValue="constructive">
            <TabsList>
              <TabsTab value="constructive">Cấu tạo</TabsTab>
              <TabsTab value="joints">Khe nối</TabsTab>
              <TabsTab value="warnings">Cảnh báo ({ev.warnings.length})</TabsTab>
              <TabsTab value="trace">Truy vết</TabsTab>
            </TabsList>
            <TabsPanel value="constructive">
              {b.ok && b.traffic === null && (
                <IssueList
                  title="Chưa đánh giá cấu tạo: còn thiếu số liệu giao thông"
                  items={[...b.trafficMissing.map((p) => ({ label: fieldLabel(p) })), ...b.trafficIssues.map((i) => ({ label: fieldLabel(i.path), message: i.message }))]}
                />
              )}
              {ev.constructive !== null && !ev.constructive.ok && (
                <IssueList title={`Lõi báo lỗi (${ev.constructive.code})`} items={[{ label: ev.constructive.message }]} />
              )}
              {ev.constructive?.ok && <ConstructiveTable v={ev.constructive.result.values} trace={ev.constructive.result.trace} />}
            </TabsPanel>
            <TabsPanel value="joints">
              {ev.joints !== null && !ev.joints.ok && <IssueList title={`Lõi báo lỗi (${ev.joints.code})`} items={[{ label: ev.joints.message }]} />}
              {ev.joints?.ok && <JointsTable v={ev.joints.result.values} trace={ev.joints.result.trace} />}
            </TabsPanel>
            <TabsPanel value="warnings">
              <WarningList warnings={ev.warnings} />
            </TabsPanel>
            <TabsPanel value="trace">
              <TraceTable
                entries={[...ev.strength.result.trace, ...(ev.constructive?.ok ? ev.constructive.result.trace : []), ...(ev.joints?.ok ? ev.joints.result.trace : [])]}
              />
            </TabsPanel>
          </TabsRoot>
        </Panel>
      )}
    </div>
  );
}

function Banner({ verdict }: { verdict: OverallVerdict }) {
  const o = OVERALL[verdict];
  return (
    <div className="mb-3 flex flex-wrap items-center gap-3" data-testid="overall">
      <StatusBadge status={o.status} label={o.label} className="text-body" />
      <span className="text-dense text-ink-2">{o.text}</span>
    </div>
  );
}

export function IssueList({ title, items }: { title: string; items: ReadonlyArray<{ label: string; message?: string }> }) {
  return (
    <div className="mt-2 grid gap-1 text-dense" role="status">
      <p className="font-semibold text-ink">{title}</p>
      <ul className="grid list-disc gap-0.5 pl-5 text-ink-2">
        {items.map((i, k) => (
          <li key={k}>
            <span className="text-ink">{i.label}</span>
            {i.message !== undefined && <span>: {i.message}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function StrengthSummary({ v, input }: { v: RigidValues; input: PavementInput }) {
  return (
    <div className="grid grid-cols-1 gap-3">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-dense sm:grid-cols-4" data-testid="key-values">
        <KV k="Mô hình" v={input.base.type === "old-asphalt" ? "Điều 8.3 (E_t đo võng)" : v.model === "8.3" ? "Điều 8.3 (móng hạt)" : "Điều 8.4 (2 lớp)"} />
        <KV k="Quy mô giao thông" v={TRAFFIC_CLASS_LABEL[v.trafficClass]} testId="traffic-class" />
        <KV k={<><Sym sub="t">E</Sym></>} v={mpa(v.Et)} />
        <KV k={<>h<sub>tk</sub> = h<sub>c</sub> + mài mòn</>} v={`${n(v.hDesign)} m`} testId="h-design" />
      </dl>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <CheckCard
          code="ĐK1"
          title="Mỏi: tải trọng + nhiệt"
          verdict={v.dk1}
          ratio={v.dk1Ratio}
          formula={
            <>
              <Sym sub="r">γ</Sym>(<Sym sub="pr">σ</Sym> + <Sym sub="tr">σ</Sym>) = {mpa(v.dk1Stress)} · <Sym sub="r">f</Sym> = {mpa(input.slab.fr)} · BT (6)
            </>
          }
        />
        <CheckCard
          code="ĐK2"
          title="Trục nặng nhất + nhiệt"
          verdict={v.dk2}
          ratio={v.dk2Ratio}
          formula={
            <>
              <Sym sub="r">γ</Sym>(<Sym sub="pmax">σ</Sym> + <Sym sub="tmax">σ</Sym>) = {mpa(v.dk2Stress)} · <Sym sub="r">f</Sym> = {mpa(input.slab.fr)} · BT (7)
            </>
          }
        />
        <CheckCard
          code="ĐK3"
          title="Móng BT nghèo"
          verdict={v.dk3}
          ratio={v.dk3Ratio}
          formula={
            v.dk3Stress === null ? (
              "Chỉ xét khi móng trên là bê tông nghèo (BT 8)"
            ) : (
              <>
                <Sym sub="r">γ</Sym>·<Sym sub="f">k</Sym>·<Sym sub="c">k</Sym>·<Sym sub="bps">σ</Sym> = {mpa(v.dk3Stress)}
                {input.base.type === "lean-concrete" && (
                  <>
                    {" "}· <Sym sub="br">f</Sym> = {mpa(input.base.fbr)}
                  </>
                )}{" "}
                · BT (8)
              </>
            )
          }
        />
      </div>
      {v.sections !== null && <SectionChecks v={v} sections={v.sections} />}
      <p className="text-dense text-ink-2" data-testid="strength-ok">
        Kết luận cường độ của lõi: <strong className="text-ink">{v.strengthOk === "pass" ? "ĐẠT" : "KHÔNG ĐẠT"}</strong>
      </p>
    </div>
  );
}

/** Tấm trên mặt đường nhựa cũ: kiểm toán từng đoạn đồng nhất, kết luận theo đoạn bất lợi nhất (không hẳn là đoạn có E_t nhỏ nhất). */
function SectionChecks({ v, sections }: { v: RigidValues; sections: NonNullable<RigidValues["sections"]> }) {
  return (
    <div className="grid gap-1">
      <p className="text-dense text-ink-2">
        Kiểm toán từng đoạn đo võng; ba thẻ trên là đoạn bất lợi nhất: <strong className="text-ink">{v.governingSection}</strong>
      </p>
      <div className="plate overflow-x-auto rounded-control">
        <table className="w-full text-dense" data-testid="section-checks">
          <thead className="text-ink-2">
            <tr className="border-b border-line text-left">
              <th className="px-3 py-2 font-medium">Đoạn</th>
              <th className="px-3 py-2 text-right font-medium"><Sym sub="t">E</Sym> (MPa)</th>
              <th className="px-3 py-2 font-medium">ĐK1</th>
              <th className="px-3 py-2 font-medium">ĐK2</th>
            </tr>
          </thead>
          <tbody>
            {sections.map((s) => (
              <tr key={s.name} className="border-b border-line last:border-b-0" data-section={s.name} data-governing={s.name === v.governingSection}>
                <td className="px-3 py-1.5 text-ink">{s.name}</td>
                <td className="tabular px-3 py-1.5 text-right text-ink">{n(s.Et, 1)}</td>
                {([[s.dk1, s.dk1Ratio], [s.dk2, s.dk2Ratio]] as const).map(([verdict, ratio], i) => (
                  <td key={i} className="px-3 py-1.5">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="tabular text-ink">{formatRatio(ratio)}</span>
                      <StatusBadge status={displayStatus(verdict, ratio)} />
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function KV({ k, v, testId }: { k: ReactNode; v: ReactNode; testId?: string }) {
  return (
    <div className="grid">
      <dt className="text-caption text-ink-2">{k}</dt>
      <dd className="tabular text-ink" data-testid={testId}>
        {v}
      </dd>
    </div>
  );
}

type StatusKey = { [K in keyof ConstructiveValues]: ConstructiveValues[K] extends CheckStatus ? K : never }[keyof ConstructiveValues];

const CONSTRUCTIVE_ROWS: ReadonlyArray<{ key: StatusKey; symbol: string; label: string }> = [
  { key: "gammaRCheck", symbol: "CK γ_r", label: "Hệ số độ tin cậy γ_r" },
  { key: "designLifeCheck", symbol: "CK t", label: "Thời hạn phục vụ t" },
  { key: "frCheck", symbol: "CK f_r", label: "Cường độ kéo uốn f_r ≥ f_r,min" },
  { key: "baseCheck", symbol: "CK móng trên", label: "Loại móng trên" },
  { key: "fbrCheck", symbol: "CK f_br", label: "Cường độ kéo uốn móng f_br" },
  { key: "subbaseCheck", symbol: "CK móng dưới", label: "Lớp móng dưới" },
  { key: "subbaseThicknessCheck", symbol: "CK h móng dưới", label: "Chiều dày lớp móng dưới" },
  { key: "shoulderCheck", symbol: "CK lề", label: "Kết cấu lề" },
  { key: "etaCheck", symbol: "CK η", label: "Hệ số phân bố ngang η" },
  { key: "PmCheck", symbol: "CK P_m", label: "Tải trọng trục nặng nhất P_m" },
  { key: "interlayerCheck", symbol: "CK BTN cách ly", label: "Lớp BTN cách ly" },
  { key: "hbCheck", symbol: "CK h_b", label: "Chiều dày móng trên h_b" },
  { key: "LCheck", symbol: "CK L", label: "Chiều dài tấm L" },
  { key: "BCheck", symbol: "CK B", label: "Chiều rộng tấm B" },
  { key: "LBCheck", symbol: "CK L/B", label: "Tỷ lệ L/B" }
];

function ConstructiveTable({ v, trace }: { v: ConstructiveValues; trace: readonly TraceEntry[] }) {
  return (
    <div className="grid grid-cols-1 gap-2">
      <div className="flex flex-wrap items-center gap-3" data-testid="constructive-ok">
        <StatusBadge status={v.constructiveOk === "pass" ? "pass" : "fail"} label={v.constructiveOk === "pass" ? "ĐẠT CẤU TẠO" : "KHÔNG ĐẠT CẤU TẠO"} />
        <span className="text-dense text-ink-2">
          {v.failCount} không đạt · {v.warningCount} cảnh báo
        </span>
      </div>
      <div className="plate overflow-x-auto rounded-control">
        <table className="w-full text-dense">
          <thead className="text-ink-2">
            <tr className="border-b border-line text-left">
              <th className="px-3 py-2 font-medium">Kiểm tra</th>
              <th className="px-3 py-2 font-medium">Điều kiện</th>
              <th className="px-3 py-2 font-medium">Căn cứ</th>
              <th className="px-3 py-2 font-medium">Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {CONSTRUCTIVE_ROWS.map((r) => {
              const status = v[r.key];
              const s = CONSTRUCTIVE_STATUS[status];
              const t = trace.find((e) => e.symbol === r.symbol);
              return (
                <tr key={r.key} className="border-b border-line last:border-b-0" data-check={r.key} data-status={status}>
                  <td className="px-3 py-1.5 text-ink">{r.label}</td>
                  <td className="px-3 py-1.5 text-ink-2">{t?.formula ?? ""}</td>
                  <td className="px-3 py-1.5 text-ink-2">{t?.clause ?? ""}</td>
                  <td className="px-3 py-1.5">
                    <StatusBadge status={s.status} label={s.label} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <dl className="grid gap-x-4 gap-y-1 text-dense sm:grid-cols-3">
        <KV k="f_r,min (Điều 8.2.3)" v={mpa(v.frMin)} />
        <KV k="Móng trên theo Bảng 3" v={v.baseRequired.map((t) => BASE_TYPE_LABEL[t]).join("; ") || "—"} />
        <KV
          k="h_c tham khảo (Bảng 2)"
          v={v.hcReference === null ? "Không quy định" : v.hcReference.max === null ? `≥ ${n(v.hcReference.min * 100, 1)} cm` : `${n(v.hcReference.min * 100, 1)} – ${n(v.hcReference.max * 100, 1)} cm`}
        />
      </dl>
    </div>
  );
}

const JOINT_STATUS_TEXT = { required: "Cần bố trí", "not-required": "Không cần", "not-evaluated": "Chưa đánh giá" } as const;

/** Bảng khe nối: căn cứ và nguồn gốc (Theo TCCS / Nhận định kỹ thuật) lấy từ truy vết của lõi theo ký hiệu. */
function JointsTable({ v, trace }: { v: JointValues; trace: readonly TraceEntry[] }) {
  const rows: Array<[string, ReactNode, string]> = [
    ["Chiều dày tính khe h", `${n(v.hJointMm, 0)} mm`, "h"],
    ["Thanh truyền lực khe co", JOINT_STATUS_TEXT[v.dowelRequired], "dowel khe co"],
    [
      "Thanh truyền lực",
      `Ø${n(v.dowel.diameterMm.min, 0)}–${n(v.dowel.diameterMm.max, 0)}, dài ≥ ${n(v.dowel.minLengthMm, 0)} mm, cách ≤ ${n(v.dowel.maxSpacingMm, 0)} mm`,
      "thanh truyền lực"
    ],
    ["Thanh liên kết khe dọc", `Ø${v.tieBar.diameterMm}, dài ${v.tieBar.lengthMm} mm, cách ${v.tieBar.spacingMm} mm`, "thanh liên kết"],
    ["Cắt khe co giả", `${n(v.contractionCutDepth.minMm, 0)} – ${n(v.contractionCutDepth.maxMm, 0)} mm; rộng ${v.contractionCutWidthMm.min}–${v.contractionCutWidthMm.max} mm`, "cắt khe co"],
    ["Cắt khe dọc", `${n(v.longitudinalCutDepth.depthMm, 0)} mm`, "cắt khe dọc"],
    [
      "Khe dọc giả (vệt rải > ngưỡng)",
      `${JOINT_STATUS_TEXT[v.longitudinalFalseJoint.status]} (ngưỡng ${n(v.longitudinalFalseJoint.pavingWidthThresholdM, 2)} m)`,
      "khe dọc giả"
    ],
    [
      "Khe ngừng thi công",
      `${JOINT_STATUS_TEXT[v.constructionJoint.dowelRequired]} thanh truyền lực; cắt ${n(v.constructionJoint.cutDepth.minMm, 0)} – ${n(v.constructionJoint.cutDepth.maxMm, 0)} mm`,
      "cắt khe ngừng"
    ],
    ["Khe dãn", `rộng ${v.expansionJoint.widthMm.min}–${v.expansionJoint.widthMm.max} mm; cách nhau ≥ ${n(v.expansionJoint.minSpacingM.min, 1)}–${n(v.expansionJoint.minSpacingM.max, 1)} m`, "khe dãn"],
    ["Tấm làn ngoài giáp lề đất", `${n(v.outerSlabWidth, 2)} m`, "B ngoài"]
  ];
  return (
    <div className="plate overflow-x-auto rounded-control" data-testid="joints">
      <table className="w-full text-dense">
        <tbody>
          {rows.map(([k, val, symbol]) => {
            const t = trace.find((e) => e.symbol === symbol);
            return (
              <tr key={k} className="border-b border-line last:border-b-0">
                <td className="px-3 py-1.5 text-ink-2">{k}</td>
                <td className="tabular px-3 py-1.5 text-ink">{val}</td>
                <td className="px-3 py-1.5 text-ink-2">{t?.clause ?? ""}</td>
                <td className="px-3 py-1.5">{t !== undefined && <ProvenanceTag kind={t.basis} />}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function WarningList({ warnings }: { warnings: readonly CalcWarning[] }) {
  if (warnings.length === 0) return <p className="text-dense text-ink-2">Không có cảnh báo.</p>;
  return (
    <ul className="grid gap-2" data-testid="warnings">
      {warnings.map((w) => (
        <li key={`${w.code}|${w.message}`} className="grid gap-1 rounded-control border border-line p-3 text-dense" data-code={w.code}>
          <div className="flex flex-wrap items-center gap-2">
            <code className="font-mono text-caption text-ink-2">{w.code}</code>
            {w.clause !== undefined && <span className="text-caption text-info">{w.clause}</span>}
            {w.engineeringJudgment === true && <ProvenanceTag kind="engineering-judgment" />}
          </div>
          <p className="text-ink">{w.message}</p>
        </li>
      ))}
    </ul>
  );
}

function traceValue(e: TraceEntry): string {
  if (typeof e.value === "number") return formatNumber(e.value, { maximumSignificantDigits: 6 });
  if (typeof e.value === "boolean") return e.value ? "có" : "không";
  return e.value;
}

export function TraceTable({ entries }: { entries: readonly TraceEntry[] }) {
  return (
    <div className="plate max-h-[32rem] overflow-auto rounded-control">
      <table className="w-full text-dense" data-testid="trace">
        <thead className="sticky top-0 bg-plate text-ink-2">
          <tr className="border-b border-line text-left">
            <th className="px-3 py-2 font-medium">Ký hiệu</th>
            <th className="px-3 py-2 font-medium">Giá trị</th>
            <th className="px-3 py-2 font-medium">Đơn vị</th>
            <th className="px-3 py-2 font-medium">Công thức</th>
            <th className="px-3 py-2 font-medium">Căn cứ</th>
            <th className="px-3 py-2 font-medium">Nguồn gốc</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((e, i) => (
            <tr key={i} className="border-b border-line last:border-b-0 align-top">
              <td className="px-3 py-1 font-symbol text-ink">{e.symbol}</td>
              <td className="tabular px-3 py-1 text-ink">{traceValue(e)}</td>
              <td className="px-3 py-1 text-ink-2">{e.unit}</td>
              <td className="px-3 py-1 text-ink-2">{e.formula}</td>
              <td className="px-3 py-1 text-ink-2">{e.clause}</td>
              <td className="px-3 py-1">
                <ProvenanceTag kind={e.basis} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
