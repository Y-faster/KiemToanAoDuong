"use client";

import { Button, Panel, StatusBadge, displayStatus, formatRatio, type CoreVerdict } from "@kiemtoan/ui";
import { Copy, Plus, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { navigate } from "../../lib/browser";
import { evaluateAlternative, overallVerdict, type OverallVerdict } from "../../lib/evaluate";
import { cloneAlternative, newAlternative, type Project, type Segment } from "../../lib/model";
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

export function SegmentView({ ctx, project: p, segment: s }: { ctx: AppContext; project: Project; segment: Segment }) {
  const update = (patch: SegmentPatch) => ctx.dispatch({ type: "update-segment", projectId: p.id, segmentId: s.id, patch });
  const rows = useMemo(() => s.alternatives.map((a) => ({ a, ev: evaluateAlternative(a) })), [s.alternatives]);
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
      <Panel
        title="Phương án kết cấu"
        actions={
          <Button
            variant="primary"
            onClick={() => {
              const a = newAlternative(nextName("Phương án", names));
              ctx.dispatch({ type: "add-alternative", projectId: p.id, segmentId: s.id, alternative: a });
              open(a.id);
            }}
          >
            <Plus aria-hidden size={16} /> Thêm phương án
          </Button>
        }
      >
        {rows.length === 0 ? (
          <p className="text-ink-2">Chưa có phương án. Phương án mới để trống mọi ô: app không tự điền hệ số hay giá trị mặc định.</p>
        ) : (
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
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {rows.map(({ a, ev }) => {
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
        )}
      </Panel>
    </div>
  );
}
