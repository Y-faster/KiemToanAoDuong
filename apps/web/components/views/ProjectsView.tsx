"use client";

import { Button, Panel, formatNumber } from "@kiemtoan/ui";
import { FilePlus2, FolderOpen, Sparkles, Trash2 } from "lucide-react";
import { useRef } from "react";
import { navigate } from "../../lib/browser";
import { newProject } from "../../lib/model";
import { sampleProject } from "../../lib/sample";
import { nextName } from "../../lib/workspace";
import type { AppContext } from "../App";
import { openProjectText } from "./open-file";

export function ProjectsView({ ctx }: { ctx: AppContext }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const { projects } = ctx.workspace;

  const create = () => {
    const p = newProject(nextName("Dự án", projects.map((x) => x.name)));
    ctx.dispatch({ type: "add-project", project: p });
    navigate({ view: "project", projectId: p.id });
  };

  return (
    <Panel
      title="Danh sách dự án"
      actions={
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={create}>
            <FilePlus2 aria-hidden size={16} /> Dự án mới
          </Button>
          <Button onClick={() => fileRef.current?.click()}>
            <FolderOpen aria-hidden size={16} /> Mở file dự án
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              const p = sampleProject();
              ctx.dispatch({ type: "add-project", project: p });
              navigate({ view: "project", projectId: p.id });
            }}
          >
            <Sparkles aria-hidden size={16} /> Mở dự án mẫu
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            data-testid="open-file"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file === undefined) return;
              const id = openProjectText(await file.text(), ctx, (name) => window.confirm(`Dự án "${name}" đã có. Ghi đè bằng nội dung file?`));
              if (id !== null) navigate({ view: "project", projectId: id });
            }}
          />
        </div>
      }
    >
      {projects.length === 0 ? (
        <p className="text-ink-2">
          Chưa có dự án. Tạo dự án mới, mở file dự án (.kcad.json) hoặc mở dự án mẫu để xem cách nhập. Dữ liệu lưu trên trình duyệt này; lưu file JSON để chuyển máy hoặc
          gửi thẩm tra.
        </p>
      ) : (
        <ul className="grid gap-2" data-testid="project-list">
          {projects.map((p) => {
            const alts = p.segments.reduce((s, x) => s + x.alternatives.length, 0);
            return (
              <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-control border border-line p-3">
                <a href={`#/p/${encodeURIComponent(p.id)}`} className="min-w-0 flex-1">
                  <span className="block font-semibold text-ink hover:text-primary-text">{p.name || "Dự án chưa đặt tên"}</span>
                  <span className="text-dense text-ink-2">
                    {[p.owner, p.location].filter((x) => x !== "").join(" · ") || "Chưa nhập thông tin chung"} · {formatNumber(p.segments.length)} đoạn · {formatNumber(alts)} phương án ·
                    sửa {new Date(p.updatedAt).toLocaleString("vi-VN")}
                  </span>
                </a>
                <Button
                  variant="ghost"
                  aria-label={`Xóa dự án ${p.name}`}
                  onClick={() => {
                    if (window.confirm(`Xóa dự án "${p.name}" khỏi trình duyệt này? Nên lưu file JSON trước.`)) ctx.dispatch({ type: "remove-project", projectId: p.id });
                  }}
                >
                  <Trash2 aria-hidden size={16} />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
