"use client";

import { Button, Panel, StatusBadge } from "@kiemtoan/ui";
import { FileText } from "lucide-react";
import { useCallback, useMemo } from "react";
import type { AlternativeDraft, CostOptionsDraft, Pricing, Project, Segment } from "../../lib/model";
import { formatRoute } from "../../lib/route";
import { evaluateInSegment, evaluateSources, linkAlternative, linkedValues, unlinkAlternative, type TrafficEvaluation } from "../../lib/traffic";
import type { AppContext } from "../App";
import { AlternativeForm } from "../AlternativeForm";
import { CostPanel } from "../CostPanel";
import { TextField } from "../fields";
import { useFieldErrors } from "../number-binding";
import { ResultsPanel } from "../ResultsPanel";

/** Màn hình làm việc chính của một phương án: trái nhập liệu, phải kết luận cập nhật tức thì, dưới là chi phí /m². */
export function AlternativeView({ ctx, project, segment, alternative }: { ctx: AppContext; project: Project; segment: Segment; alternative: AlternativeDraft }) {
  const { invalid, onFieldError, onRemapErrors } = useFieldErrors();
  const onChange = useCallback(
    (next: AlternativeDraft) => ctx.dispatch({ type: "update-alternative", projectId: project.id, segmentId: segment.id, alternative: next }),
    [ctx, project.id, segment.id]
  );

  const sources = useMemo(() => evaluateSources(segment), [segment]);
  const { traffic } = sources;
  const { resolved, evaluation, trafficAlerts, deflectionAlerts } = useMemo(() => evaluateInSegment(alternative, sources), [alternative, sources]);
  const invalidList = useMemo(() => Object.entries(invalid).map(([path, message]) => ({ path, message })), [invalid]);

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
        <Panel title="Nhập liệu">
          <div className="mb-3 grid gap-3 sm:grid-cols-2">
            <TextField label="Tên phương án" value={alternative.name} onChange={(name) => onChange({ ...alternative, name })} />
            <TextField label="Ghi chú" value={alternative.note} onChange={(note) => onChange({ ...alternative, note })} />
          </div>
          <AlternativeForm
            draft={alternative}
            resolved={resolved}
            trafficLink={
              <TrafficLink
                href={formatRoute({ view: "traffic", projectId: project.id, segmentId: segment.id })}
                alternative={alternative}
                traffic={traffic}
                onLink={() => {
                  // Bốn ô nhập tay biến mất: bỏ lỗi đang gõ của chúng.
                  onRemapErrors((p) => (p in linkedValues(traffic) ? null : p));
                  onChange(linkAlternative(alternative));
                }}
                onUnlink={() => {
                // Nhập tay thì cảnh báo của bảng quy đổi không còn đi theo phương án: phải cho người dùng biết trước.
                const alerts = trafficAlerts.map((w) => w.message).join("\n");
                if (alerts !== "" && !window.confirm(`N_e đang có cảnh báo:\n${alerts}\nChuyển sang nhập tay sẽ giữ N_e này và không còn hiện cảnh báo. Vẫn chuyển?`)) return;
                onChange(unlinkAlternative(alternative, traffic));
              }}
              />
            }
            deflectionHref={formatRoute({ view: "deflection", projectId: project.id, segmentId: segment.id })}
            onChange={onChange}
            onFieldError={onFieldError}
            onRemapErrors={onRemapErrors}
          />
        </Panel>
        <div className="order-first min-w-0 lg:sticky lg:top-4 lg:order-none">
          <div className="mb-3 flex justify-end">
            <a
              href={formatRoute({ view: "report", projectId: project.id, segmentId: segment.id, alternativeId: alternative.id })}
              className="glass-2 inline-flex h-row items-center gap-2 rounded-control px-4 font-medium text-ink hover:text-primary-text"
            >
              <FileText aria-hidden size={16} /> Xuất hồ sơ
            </a>
          </div>
          <ResultsPanel evaluation={evaluation} invalid={invalidList} alerts={[...deflectionAlerts, ...trafficAlerts]} />
        </div>
      </div>
      <CostPanel
        projectId={project.id}
        pricing={project.pricing}
        resolved={resolved}
        build={evaluation.build}
        hidden={invalidList.length > 0}
        onPricingChange={(pricing: Pricing) => ctx.dispatch({ type: "update-project", projectId: project.id, patch: { pricing } })}
        onCostChange={(cost: CostOptionsDraft) => onChange({ ...alternative, cost })}
      />
    </div>
  );
}

function TrafficLink({ href, alternative: a, traffic, onLink, onUnlink }: { href: string; alternative: AlternativeDraft; traffic: TrafficEvaluation; onLink: () => void; onUnlink: () => void }) {
  const ready = traffic.outcome?.ok === true;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-control border border-line p-3 text-dense" data-testid="traffic-link" data-linked={a.trafficLinked}>
      <span className="min-w-0 flex-1 text-ink-2">
        {a.trafficLinked
          ? ready
            ? "N_e, t, η và trục đơn nặng nhất đang lấy từ bảng quy đổi trục xe của đoạn."
            : "Phương án nối với bảng quy đổi trục xe của đoạn, nhưng bảng chưa đủ số liệu."
          : ready
            ? "Đoạn đã có bảng quy đổi trục xe. Phương án này đang dùng số nhập tay."
            : "Có thể lập bảng quy đổi trục xe của đoạn để tự điền N_e, t, η và trục đơn nặng nhất."}
      </span>
      {a.trafficLinked && !ready && <StatusBadge status="na" label="Chưa đủ" />}
      <a href={href} className="text-primary-text underline-offset-4 hover:underline">
        {ready || a.trafficLinked ? "Mở bảng quy đổi" : "Lập bảng quy đổi"}
      </a>
      {a.trafficLinked ? (
        <Button variant="ghost" onClick={onUnlink}>
          Chuyển sang nhập tay
        </Button>
      ) : (
        ready && <Button onClick={onLink}>Lấy từ bảng quy đổi</Button>
      )}
    </div>
  );
}
