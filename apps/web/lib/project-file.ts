import { loadTccs39Data, type Tccs39Data } from "@kiemtoan/tccs39";
import { z } from "zod";
import { projectSchema, type Project } from "./model";

/*
 * File dự án JSON (docs/plan.md: "lưu/mở dự án dạng JSON có ghi phiên bản lõi và bảng tra").
 * Mở file luôn tính lại bằng lõi và bảng tra hiện hành; khác phiên bản thì báo để kỹ sư soát lại kết quả.
 */

export const PROJECT_FILE_FORMAT = "kiemtoan-aoduong/project";
/**
 * 2 (24/12/2026): thêm bảng quy đổi trục xe của đoạn, sổ đơn giá và tùy chọn chi phí. File phiên bản 1 vẫn mở được:
 * các mục mới nhận giá trị rỗng (default trong lib/model.ts), số liệu cũ giữ nguyên.
 * 3 (27/12/2026): thêm thông tin hồ sơ xuất (đơn vị lập, ngày lập, phiên bản, căn cứ thêm). File phiên bản 1, 2 vẫn mở được.
 * 4 (28/12/2026): thêm bảng đo võng mặt đường nhựa cũ của đoạn. File phiên bản 1–3 vẫn mở được.
 */
export const PROJECT_FILE_VERSION = 4;
const READABLE_VERSIONS: readonly number[] = [1, 2, 3, PROJECT_FILE_VERSION];

const dataEntrySchema = z.strictObject({
  id: z.string(),
  dataVersion: z.string(),
  reviewedByEngineer: z.boolean()
});

export const engineInfoSchema = z.strictObject({
  standard: z.string(),
  core: z.string(),
  /** Phiên bản package lõi kèm mã commit khi build (ví dụ "0.0.0+b70e8ff"); "dev" khi chạy ngoài bản build. */
  coreVersion: z.string(),
  data: z.array(dataEntrySchema)
});

export const projectFileSchema = z.strictObject({
  format: z.literal(PROJECT_FILE_FORMAT),
  formatVersion: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(PROJECT_FILE_VERSION)]),
  savedAt: z.string(),
  engine: engineInfoSchema,
  project: projectSchema
});

export type EngineInfo = z.infer<typeof engineInfoSchema>;
export type ProjectFile = z.infer<typeof projectFileSchema>;

/** Phiên bản lõi do next.config.ts đưa vào lúc build. */
export function coreVersion(): string {
  return process.env.NEXT_PUBLIC_CORE_VERSION ?? "dev";
}

export function currentEngine(data: Tccs39Data = loadTccs39Data(), version: string = coreVersion()): EngineInfo {
  return {
    standard: "TCCS 39:2022/TCĐBVN",
    core: "@kiemtoan/tccs39",
    coreVersion: version,
    data: Object.values(data)
      .map((f) => ({ id: f.id, dataVersion: f.dataVersion, reviewedByEngineer: f.reviewedByEngineer }))
      .sort((a, b) => a.id.localeCompare(b.id))
  };
}

export function toProjectFile(project: Project, engine: EngineInfo = currentEngine(), now: Date = new Date()): ProjectFile {
  return { format: PROJECT_FILE_FORMAT, formatVersion: PROJECT_FILE_VERSION, savedAt: now.toISOString(), engine, project };
}

export function serializeProject(project: Project, engine?: EngineInfo, now?: Date): string {
  return `${JSON.stringify(toProjectFile(project, engine, now), null, 2)}\n`;
}

/** Chữ → tên file: bỏ dấu, ký tự đặc biệt. */
export function fileSlug(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}

/** Tên file dự án gợi ý, đuôi .kcad.json. */
export function suggestedFileName(project: Project): string {
  const slug = fileSlug(project.name);
  return `${slug === "" ? "du-an" : slug}.kcad.json`;
}

export interface VersionDiff {
  id: string;
  saved: string | null;
  current: string | null;
  /** Trạng thái kỹ sư soát lúc lưu / hiện hành (null = không có bảng). */
  savedReviewed: boolean | null;
  currentReviewed: boolean | null;
}

export type OpenResult =
  | { ok: true; project: Project; savedEngine: EngineInfo; coreChanged: boolean; dataChanges: VersionDiff[] }
  | { ok: false; message: string };

export function parseProjectFile(text: string, engine: EngineInfo = currentEngine()): OpenResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, message: "File không phải JSON hợp lệ." };
  }
  const head = z.looseObject({ format: z.string(), formatVersion: z.number() }).safeParse(json);
  if (!head.success || head.data.format !== PROJECT_FILE_FORMAT) {
    return { ok: false, message: "File không phải file dự án của app kiểm toán áo đường." };
  }
  if (!READABLE_VERSIONS.includes(head.data.formatVersion)) {
    return { ok: false, message: `File dự án phiên bản định dạng ${head.data.formatVersion}, app này đọc phiên bản ${READABLE_VERSIONS.join(", ")}.` };
  }
  const parsed = projectFileSchema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const where = first === undefined ? "" : ` (${first.path.join(".")}: ${first.message})`;
    return { ok: false, message: `File dự án sai cấu trúc${where}.` };
  }
  const saved = parsed.data.engine;
  const ids = new Set([...saved.data.map((d) => d.id), ...engine.data.map((d) => d.id)]);
  const dataChanges: VersionDiff[] = [];
  for (const id of [...ids].sort()) {
    const sd = saved.data.find((d) => d.id === id);
    const cd = engine.data.find((d) => d.id === id);
    const s = sd?.dataVersion ?? null;
    const c = cd?.dataVersion ?? null;
    const sr = sd?.reviewedByEngineer ?? null;
    const cr = cd?.reviewedByEngineer ?? null;
    if (s !== c || sr !== cr) dataChanges.push({ id, saved: s, current: c, savedReviewed: sr, currentReviewed: cr });
  }
  return { ok: true, project: parsed.data.project, savedEngine: saved, coreChanged: saved.coreVersion !== engine.coreVersion, dataChanges };
}
