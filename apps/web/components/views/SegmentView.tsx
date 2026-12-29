"use client";

import { Button, Panel, StatusBadge, displayStatus, formatNumber, formatRatio, type CoreVerdict } from "@kiemtoan/ui";
import { Copy, Plus, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { navigate } from "../../lib/browser";
import { evaluateCost, type CostEvaluation } from "../../lib/cost";
import { UNVERIFIED_LABEL } from "../../lib/deflection";
import { UnverifiedNote } from "../UnverifiedNote";
import { overallVerdict, type OverallVerdict } from "../../lib/evaluate";
import { cloneAlternative, newAlternative, type Project, type Segment } from "../../lib/model";
import { TRAFFIC_CLASS_LABEL } from "../../lib/labels";
import { formatRoute } from "../../lib/route";
import { evaluateInSegment, evaluateSources, linkAlternative } from "../../lib/traffic";
import { nextName, type SegmentPatch } from "../../lib/workspace";
import type { AppContext } from "../App";
import { TextField } from "../fields";

const OVERALL_BADGE: Record<OverallVerdict, { status: "pass" | "fail" | "na"; label: string }> = {
  pass: { status: "pass", label: "ĐẠT" },
  fail: { status: "fail", label: "KHÔNG ĐẠT" },
  incomplete: { status: "na", label: "Chưa đủ dữ liệu" },
  error: { status: "fail", label: "Lỗi đầu vào" }
};

function Ratio({ verdict, ratio }: { verdict: CoreVerdict; ratio: number | null }) {
  const status = displayStatus(verdict, ratio);
  if (ratio === null) return <StatusBadge status={status} />;
  return (
    <span className="flex items-center gap-2">
      <span className="tabular text-ink">{formatRatio(ratio)}</span>
      <StatusBadge status={status} />
    </span>
  );
}

function Cost({ cost }: { cost: CostEvaluation }) {
  if (cost.state !== "ok") return <span className="text-ink-2">—</span>;
  if (cost.result === null) {
    return (
      <span className="text-ink-2">
        Có giá {cost.priced}/{cost.needed} công tác
      </span>
    );
  }
  return (
    <span className="whitespace-nowrap text-ink">
      <span className="tabular">{formatNumber(cost.result.total, { maximumFractionDigits: 0 })} đ</span>
      {cost.result.provisional && <span className="text-near"> · sơ bộ</span>}
    </span>
  );
}

export function SegmentView({ ctx, project: p, segment: s }: { ctx: AppContext; project: Project; segment: Segment }) {
  const update = (patch: SegmentPatch) => ctx.dispatch({ type: "update-segment", projectId: p.id, segmentId: s.id, patch });
  const sources = useMemo(() => evaluateSources(s), [s]);
  const { traffic, deflection } = sources;
  const rows = useMemo(
    () =>
      s.alternatives.map((a) => {
        const { resolved, evaluation: ev, trafficAlerts, deflectionAlerts } = evaluateInSegment(a, sources);
        return { a, ev, alerts: [...deflectionAlerts, ...trafficAlerts], cost: evaluateCost(p.pricing, resolved, ev.build) };
      }),
    [s.alternatives, sources, p.pricing]
  );
  const names = s.alternatives.map((x) => x.name);
  const open = (id: string) => navigate({ view: "alternative", projectId: p.id, segmentId: s.id, alternativeId: id });

  return (
    <div className="grid grid-cols-1 gap-4">
      <Panel title="Đoạn tuyến">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField label="Tên đoạn" value={s.name} onChange={(name) => update({ name })} />
          <TextField label="Lý trình" value={s.chainage} placeholder="Km0+000 – Km0+500" onChange={(chainage) => update({ chainage })} />
        </div>
      </Panel>
      <Panel title="Giao thông">
        <div className="flex flex-wrap items-center justify-between gap-3 text-dense" data-testid="segment-traffic">
          <span className="text-ink-2">
            {traffic.outcome?.ok === true ? (
              <>
                N_e = <span className="tabular text-ink">{formatNumber(traffic.outcome.result.values.Ne, { maximumFractionDigits: 0 })}</span> lần/làn · quy mô{" "}
                {TRAFFIC_CLASS_LABEL[traffic.outcome.result.values.trafficClass]} · trục đơn nặng nhất {formatNumber(traffic.outcome.result.values.maxAxleLoad)} kN
              </>
            ) : s.traffic === null ? (
              "Chưa lập bảng quy đổi trục xe. Lập một lần cho cả đoạn, các phương án tự lấy N_e và trục đơn nặng nhất."
            ) : (
              "Bảng quy đổi trục xe chưa đủ số liệu."
            )}
          </span>
          <a href={formatRoute({ view: "traffic", projectId: p.id, segmentId: s.id })} className="text-primary-text underline-offset-4 hover:underline">
            {s.traffic === null ? "Lập bảng quy đổi" : "Mở bảng quy đổi"}
          </a>
        </div>
      </Panel>
      <Panel title="Mặt đường nhựa cũ (chỉ khi cải tạo)">
        <div className="flex flex-wrap items-center justify-between gap-3 text-dense" data-testid="segment-deflection">
          <span className="text-ink-2">
            {deflection.outcome?.ok === true
              ? `E_t từ đo võng: ${deflection.outcome.result.sections.map((x) => `${x.name} ${formatNumber(x.Et, { maximumFractionDigits: 1 })} MPa`).join("; ")}`
              : s.deflection === null
                ? "Chưa có số liệu đo võng. Chỉ cần khi đặt tấm BTXM trên mặt đường nhựa cũ."
                : "Bảng đo võng chưa đủ số liệu hoặc còn lỗi."}
          </span>
          <a href={formatRoute({ view: "deflection", projectId: p.id, segmentId: s.id })} className="text-primary-text underline-offset-4 hover:underline">
            {s.deflection === null ? "Nhập số liệu đo võng" : "Mở bảng đo võng"}
          </a>
        </div>
      </Panel>
      <Panel
        title="Phương án kết cấu"
        actions={
          <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
            {s.alternatives.length > 0 && (
              <a href={formatRoute({ view: "optimize", projectId: p.id, segmentId: s.id })} className="text-dense text-primary-text underline-offset-4 hover:underline">
                Tối ưu
              </a>
            )}
            {s.alternatives.length > 1 && (
              <a href={formatRoute({ view: "compare", projectId: p.id, segmentId: s.id })} className="text-dense text-primary-text underline-offset-4 hover:underline">
                So sánh
              </a>
            )}
            <Button
              variant="primary"
              onClick={() => {
                const blank = newAlternative(nextName("Phương án", names));
                // Đoạn đã lập bảng quy đổi trục xe thì phương án mới lấy số giao thông từ bảng đó.
                const a = s.traffic === null ? blank : linkAlternative(blank);
                ctx.dispatch({ type: "add-alternative", projectId: p.id, segmentId: s.id, alternative: a });
                open(a.id);
              }}
            >
              <Plus aria-hidden size={16} /> Thêm phương án
            </Button>
          </div>
        }
      >
        {rows.length === 0 ? (
          <p className="text-ink-2">Chưa có phương án. Phương án mới để trống mọi ô: app không tự điền hệ số hay giá trị mặc định.</p>
        ) : (
          <>
          {rows.some(({ a }) => a.base.type === "old-asphalt") && <UnverifiedNote />}
          <div className="plate overflow-x-auto rounded-control">
            <table className="w-full text-dense" data-testid="alternative-list">
              <thead className="text-ink-2">
                <tr className="border-b border-line text-left">
                  <th className="px-3 py-2 font-medium">Phương án</th>
                  <th className="px-3 py-2 font-medium">ĐK1</th>
                  <th className="px-3 py-2 font-medium">ĐK2</th>
                  <th className="px-3 py-2 font-medium">ĐK3</th>
                  <th className="px-3 py-2 font-medium">Cấu tạo</th>
                  <th className="px-3 py-2 font-medium">Kết luận</th>
                  <th className="px-3 py-2 text-right font-medium">Chi phí /m²</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {rows.map(({ a, ev, alerts, cost }) => {
                  const v = ev.strength?.ok ? ev.strength.result.values : null;
                  const c = ev.constructive === null ? null : ev.constructive.ok ? ev.constructive.result.values.constructiveOk : "error";
                  const o = OVERALL_BADGE[overallVerdict(ev)];
                  return (
                    <tr key={a.id} className="border-b border-line last:border-b-0" data-alternative={a.name}>
                      <td className="px-3 py-1.5">
                        <a href={`#/p/${encodeURIComponent(p.id)}/s/${encodeURIComponent(s.id)}/a/${encodeURIComponent(a.id)}`} className="font-medium text-ink hover:text-primary-text">
                          {a.name || "Chưa đặt tên"}
                        </a>
                      </td>
                      <td className="px-3 py-1.5">{v === null ? "—" : <Ratio verdict={v.dk1} ratio={v.dk1Ratio} />}</td>
                      <td className="px-3 py-1.5">{v === null ? "—" : <Ratio verdict={v.dk2} ratio={v.dk2Ratio} />}</td>
                      <td className="px-3 py-1.5">{v === null ? "—" : <Ratio verdict={v.dk3} ratio={v.dk3Ratio} />}</td>
                      <td className="px-3 py-1.5">
                        {c === null ? (
                          <StatusBadge status="na" label="Chưa đánh giá" />
                        ) : (
                          <StatusBadge status={c === "pass" ? "pass" : "fail"} label={c === "pass" ? "ĐẠT" : c === "fail" ? "KHÔNG ĐẠT" : "Lỗi"} />
                        )}
                      </td>
                      <td className="px-3 py-1.5">
                        <StatusBadge status={o.status} label={o.label} />
                        {a.base.type === "old-asphalt" && <p className="mt-1 text-caption text-near">{UNVERIFIED_LABEL}</p>}
                        {alerts.length > 0 && <p className="mt-1 text-caption text-near">{alerts.map((w) => w.message).join(" ")}</p>}
                      </td>
                      <td className="px-3 py-1.5 text-right" data-testid="alternative-cost">
                        <Cost cost={cost} />
                      </td>
                      <td className="px-3 py-1.5 whitespace-nowrap">
                        <Button
                          variant="ghost"
                          aria-label={`Nhân bản ${a.name}`}
                          onClick={() => {
                            const copy = cloneAlternative(a, nextName(`${a.name} – bản sao`, names));
                            ctx.dispatch({ type: "add-alternative", projectId: p.id, segmentId: s.id, alternative: copy });
                          }}
                        >
                          <Copy aria-hidden size={16} />
                        </Button>
                        <Button
                          variant="ghost"
                          aria-label={`Xóa ${a.name}`}
                          onClick={() => {
                            if (window.confirm(`Xóa phương án "${a.name}"?`)) ctx.dispatch({ type: "remove-alternative", projectId: p.id, segmentId: s.id, alternativeId: a.id });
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
          </>
        )}
      </Panel>
    </div>
  );
}
