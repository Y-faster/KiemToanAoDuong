import { z } from "zod";
import { cloneAlternative, newAlternative, newProject, newSegment, projectSchema, type AlternativeDraft, type Project, type Segment } from "./model";

/*
 * Không gian làm việc trên trình duyệt: danh sách dự án, tự lưu vào localStorage.
 * Các hàm cập nhật là hàm thuần (trả bản mới, không sửa bản cũ) để dùng với useReducer và dễ test.
 */

export const WORKSPACE_STORAGE_KEY = "kiemtoan.workspace.v1";

export const workspaceSchema = z.strictObject({ projects: z.array(projectSchema) });
export type Workspace = z.infer<typeof workspaceSchema>;

export const emptyWorkspace: Workspace = { projects: [] };

export type ProjectPatch = Partial<Pick<Project, "name" | "owner" | "location" | "preparedBy" | "checkedBy" | "pricing" | "dossier">>;
export type SegmentPatch = Partial<Pick<Segment, "name" | "chainage" | "traffic" | "deflection">>;

export type Action =
  | { type: "replace"; workspace: Workspace }
  | { type: "add-project"; project: Project }
  | { type: "update-project"; projectId: string; patch: ProjectPatch }
  | { type: "remove-project"; projectId: string }
  | { type: "add-segment"; projectId: string; segment: Segment }
  | { type: "update-segment"; projectId: string; segmentId: string; patch: SegmentPatch }
  | { type: "remove-segment"; projectId: string; segmentId: string }
  | { type: "add-alternative"; projectId: string; segmentId: string; alternative: AlternativeDraft }
  | { type: "update-alternative"; projectId: string; segmentId: string; alternative: AlternativeDraft }
  | { type: "remove-alternative"; projectId: string; segmentId: string; alternativeId: string };

function touch(p: Project, now: Date): Project {
  return { ...p, updatedAt: now.toISOString() };
}

function mapProject(ws: Workspace, id: string, now: Date, f: (p: Project) => Project): Workspace {
  return { projects: ws.projects.map((p) => (p.id === id ? touch(f(p), now) : p)) };
}

function mapSegment(p: Project, id: string, f: (s: Segment) => Segment): Project {
  return { ...p, segments: p.segments.map((s) => (s.id === id ? f(s) : s)) };
}

export function reduce(ws: Workspace, a: Action, now: Date = new Date()): Workspace {
  switch (a.type) {
    case "replace":
      return a.workspace;
    case "add-project":
      return { projects: [...ws.projects.filter((p) => p.id !== a.project.id), a.project] };
    case "update-project":
      return mapProject(ws, a.projectId, now, (p) => ({ ...p, ...a.patch }));
    case "remove-project":
      return { projects: ws.projects.filter((p) => p.id !== a.projectId) };
    case "add-segment":
      return mapProject(ws, a.projectId, now, (p) => ({ ...p, segments: [...p.segments, a.segment] }));
    case "update-segment":
      return mapProject(ws, a.projectId, now, (p) => mapSegment(p, a.segmentId, (s) => ({ ...s, ...a.patch })));
    case "remove-segment":
      return mapProject(ws, a.projectId, now, (p) => ({ ...p, segments: p.segments.filter((s) => s.id !== a.segmentId) }));
    case "add-alternative":
      return mapProject(ws, a.projectId, now, (p) => mapSegment(p, a.segmentId, (s) => ({ ...s, alternatives: [...s.alternatives, a.alternative] })));
    case "update-alternative":
      return mapProject(ws, a.projectId, now, (p) =>
        mapSegment(p, a.segmentId, (s) => ({ ...s, alternatives: s.alternatives.map((x) => (x.id === a.alternative.id ? a.alternative : x)) }))
      );
    case "remove-alternative":
      return mapProject(ws, a.projectId, now, (p) =>
        mapSegment(p, a.segmentId, (s) => ({ ...s, alternatives: s.alternatives.filter((x) => x.id !== a.alternativeId) }))
      );
  }
}

export interface WorkspaceRead {
  workspace: Workspace;
  /** Số dự án đọc không được (bị bỏ); khi > 0 hoặc broken, nơi gọi phải sao lưu chuỗi gốc trước khi ghi đè. */
  dropped: number;
  /** Chuỗi lưu không phải JSON hoặc sai cấu trúc tổng thể. */
  broken: boolean;
}

/**
 * Đọc không gian làm việc đã lưu, từng dự án một: dự án hỏng bị bỏ, dự án đọc được vẫn giữ.
 * Không ném lỗi khi mở app; báo số dự án bị bỏ để nơi gọi sao lưu và thông báo.
 */
export function readWorkspace(text: string | null): WorkspaceRead {
  if (text === null) return { workspace: emptyWorkspace, dropped: 0, broken: false };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { workspace: emptyWorkspace, dropped: 0, broken: true };
  }
  const shell = z.looseObject({ projects: z.array(z.unknown()) }).safeParse(json);
  if (!shell.success) return { workspace: emptyWorkspace, dropped: 0, broken: true };
  const projects: Project[] = [];
  let dropped = 0;
  for (const p of shell.data.projects) {
    const r = projectSchema.safeParse(p);
    if (r.success) projects.push(r.data);
    else dropped++;
  }
  return { workspace: { projects }, dropped, broken: false };
}

/** Khóa sao lưu chuỗi gốc khi đọc không trọn vẹn, để không mất dữ liệu khi app ghi lại. */
export function backupKey(now: Date = new Date()): string {
  return `${WORKSPACE_STORAGE_KEY}.backup-${now.toISOString()}`;
}

/** Tên kế tiếp chưa dùng: "Phương án 1", "Phương án 2"… */
export function nextName(prefix: string, existing: readonly string[]): string {
  let n = existing.length + 1;
  while (existing.includes(`${prefix} ${n}`)) n++;
  return `${prefix} ${n}`;
}

export { cloneAlternative, newAlternative, newProject, newSegment };
