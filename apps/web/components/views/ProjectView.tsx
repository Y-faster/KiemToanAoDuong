"use client";

import { Button, Panel, formatNumber } from "@kiemtoan/ui";
import { Download, Plus, Trash2 } from "lucide-react";
import { downloadText, navigate } from "../../lib/browser";
import { newSegment, type Project } from "../../lib/model";
import { formatRoute } from "../../lib/route";
import { serializeProject, suggestedFileName } from "../../lib/project-file";
import { nextName, type ProjectPatch } from "../../lib/workspace";
import type { AppContext } from "../App";
import { TextField } from "../fields";

export function ProjectView({ ctx, project: p }: { ctx: AppContext; project: Project }) {
  const update = (patch: ProjectPatch) =>
    ctx.dispatch({ type: "update-project", projectId: p.id, patch });

  const addSegment = () => {
    const s = newSegment(nextName("Đoạn", p.segments.map((x) => x.name)));
    ctx.dispatch({ type: "add-segment", projectId: p.id, segment: s });
    navigate({ view: "segment", projectId: p.id, segmentId: s.id });
  };

  return (
    <div className="grid grid-cols-1 gap-4">
      <Panel
        title="Thông tin chung"
        actions={
          <Button variant="primary" onClick={() => downloadText(suggestedFileName(p), serializeProject(p))}>
            <Download aria-hidden size={16} /> Lưu file JSON
          </Button>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <TextField label="Tên dự án" value={p.name} onChange={(name) => update({ name })} />
          <TextField label="Chủ đầu tư" value={p.owner} onChange={(owner) => update({ owner })} />
          <TextField label="Địa điểm" value={p.location} onChange={(location) => update({ location })} />
          <TextField label="Người lập" value={p.preparedBy} onChange={(preparedBy) => update({ preparedBy })} />
          <TextField label="Người kiểm" value={p.checkedBy} onChange={(checkedBy) => update({ checkedBy })} />
        </div>
        <p className="mt-3 text-caption text-ink-2">
          File JSON ghi kèm phiên bản lõi tính và phiên bản từng bảng tra; mở lại sẽ tính lại bằng phiên bản hiện hành và báo nếu khác.
        </p>
      </Panel>
      <Panel title="Sổ đơn giá">
        <div className="flex flex-wrap items-center justify-between gap-3 text-dense">
          <span className="text-ink-2">
            {p.pricing.items.length === 0 ? "Chưa có đơn giá. Nhập đơn giá công tác từ dự toán G8 để tính chi phí /m² của từng phương án." : `${formatNumber(p.pricing.items.length)} đơn giá công tác, dùng chung cho mọi phương án.`}
          </span>
          <a href={formatRoute({ view: "prices", projectId: p.id })} className="text-primary-text underline-offset-4 hover:underline">
            Mở sổ đơn giá
          </a>
        </div>
      </Panel>
      <Panel
        title="Đoạn tuyến"
        actions={
          <Button onClick={addSegment}>
            <Plus aria-hidden size={16} /> Thêm đoạn
          </Button>
        }
      >
        {p.segments.length === 0 ? (
          <p className="text-ink-2">Chưa có đoạn tuyến. Mỗi đoạn có thể có nhiều phương án kết cấu để so sánh.</p>
        ) : (
          <ul className="grid gap-2" data-testid="segment-list">
            {p.segments.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-control border border-line p-3">
                <a href={`#/p/${encodeURIComponent(p.id)}/s/${encodeURIComponent(s.id)}`} className="min-w-0 flex-1">
                  <span className="block font-semibold text-ink hover:text-primary-text">{s.name || "Đoạn chưa đặt tên"}</span>
                  <span className="text-dense text-ink-2">
                    {s.chainage || "Chưa ghi lý trình"} · {formatNumber(s.alternatives.length)} phương án
                  </span>
                </a>
                <Button
                  variant="ghost"
                  aria-label={`Xóa đoạn ${s.name}`}
                  onClick={() => {
                    if (window.confirm(`Xóa đoạn "${s.name}" và mọi phương án của đoạn?`)) ctx.dispatch({ type: "remove-segment", projectId: p.id, segmentId: s.id });
                  }}
                >
                  <Trash2 aria-hidden size={16} />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
