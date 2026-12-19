import { newId, type Project } from "../../lib/model";
import { parseProjectFile } from "../../lib/project-file";
import type { AppContext } from "../App";
import type { Notice } from "./NoticeBanner";

/**
 * Mở file dự án: kiểm cấu trúc, so phiên bản lõi và bảng tra với bản đang chạy, thêm vào danh sách.
 * Trùng mã với dự án đang có thì hỏi ghi đè; không ghi đè thì mở thành bản sao.
 * Trả về mã dự án đã mở, hoặc null khi lỗi.
 */
export function openProjectText(text: string, ctx: AppContext, confirmOverwrite: (name: string) => boolean): string | null {
  const r = parseProjectFile(text);
  if (!r.ok) {
    ctx.notify({ tone: "fail", title: "Không mở được file dự án", lines: [r.message] });
    return null;
  }
  let project: Project = r.project;
  const existing = ctx.workspace.projects.find((p) => p.id === project.id);
  if (existing !== undefined && !confirmOverwrite(existing.name)) {
    project = { ...project, id: newId(), name: `${project.name} (bản sao)` };
  }
  ctx.dispatch({ type: "add-project", project });
  const lines: string[] = [];
  if (r.coreChanged) lines.push(`File lưu với lõi ${r.savedEngine.coreVersion}; đang tính bằng lõi hiện hành.`);
  const reviewed = (x: boolean | null) => (x === null ? "" : x ? " (đã soát)" : " (chưa soát)");
  for (const d of r.dataChanges) {
    lines.push(`Bảng tra ${d.id}: file ${d.saved ?? "không có"}${reviewed(d.savedReviewed)} → hiện hành ${d.current ?? "không có"}${reviewed(d.currentReviewed)}.`);
  }
  const notice: Notice =
    lines.length === 0
      ? { tone: "pass", title: `Đã mở "${project.name}"`, lines: ["Cùng phiên bản lõi và bảng tra với file."] }
      : { tone: "near", title: `Đã mở "${project.name}": kết quả được tính lại bằng phiên bản hiện hành`, lines: [...lines, "Soát lại kết quả trước khi dùng cho hồ sơ."] };
  ctx.notify(notice);
  return project.id;
}
