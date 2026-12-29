import { deflectionInputSchema, deflectionSections, suggestSections, type DeflectionInput, type DeflectionResult, type SectionSuggestion, type Tccs39Data } from "@kiemtoan/tccs39";
import { parseNumber } from "@kiemtoan/ui";
import { toIssue, type InputIssue } from "./build-input";
import { run, type Outcome } from "./evaluate";
import { newDeflection, newId, type DeflectionDraft, type DeflectionPointDraft } from "./model";

/*
 * Bảng đo võng mặt đường nhựa cũ của một đoạn tuyến (KB3, Điều 8.3.4): bản nháp → đầu vào lõi deflectionSections.
 * Phương án có móng "Mặt đường nhựa cũ" lấy E_t từng đoạn đồng nhất từ đây (resolveAlternative trong lib/traffic.ts).
 */

/** Nhãn bắt buộc hiện trên màn hình đến khi có dự án đo võng thật để đối chiếu (anh Yan (kỹ sư) chốt 27/12/2026). */
export const UNVERIFIED_LABEL = "Chưa đối chiếu hồ sơ thực tế";
/** Rà hiệu lực 29/12/2026: bản 2011 hết hiệu lực. Bỏ câu này khi data và thuyết minh đã theo bản 2025. */
export const SUPERSEDED_NOTE = "Cách xử lý số đo võng đang theo TCVN 8867:2011, tiêu chuẩn này đã được thay bằng TCVN 8867:2025 và phần mềm chưa đối chiếu với bản mới. Chưa dùng kết quả này cho hồ sơ nộp.";
export const UNVERIFIED_NOTE = "Phần cải tạo mặt đường nhựa cũ mới được kiểm chứng bằng số liệu giả định và tính lại độc lập từ tiêu chuẩn. Kỹ sư tự kiểm tra trước khi dùng cho hồ sơ.";

export type DeflectionBuild = { ok: true; input: DeflectionInput } | { ok: false; missing: string[]; issues: InputIssue[] };
type RoadClass = DeflectionInput["roadClass"];

/** Cách hiệu chỉnh đang áp dụng. CT (D.1), Bảng D.2 chỉ cho cần Benkelman; đo FWD thì coi là chưa hiệu chỉnh, lựa chọn cũ vẫn giữ trong bản nháp. */
export function effectiveModes(d: DeflectionDraft): Pick<DeflectionDraft, "temperatureMode" | "seasonMode"> {
  if (d.method !== "fwd") return { temperatureMode: d.temperatureMode, seasonMode: d.seasonMode };
  return { temperatureMode: d.temperatureMode === "formula" ? "none" : d.temperatureMode, seasonMode: d.seasonMode === "table" ? "none" : d.seasonMode };
}

/** Bản nháp → đầu vào lõi; thiếu ô nào báo ô đó. Ô của lựa chọn không dùng (ví dụ lực FWD khi đo cần) bị bỏ qua. */
export function buildDeflection(d: DeflectionDraft | null, roadClass: RoadClass): DeflectionBuild {
  if (d === null) return { ok: false, missing: ["deflection"], issues: [] };
  const missing: string[] = [];
  const need = <T,>(path: string, v: T | null): T | undefined => {
    if (v !== null && (typeof v !== "string" || v.trim() !== "")) return v;
    missing.push(path);
    return undefined;
  };
  const fwd = d.method === "fwd";
  const { temperatureMode, seasonMode } = effectiveModes(d);
  need("method", d.method);
  const axleGiven = d.axleLoadKN !== null || d.contactAreaCm2 !== null;
  const measurement = fwd
    ? { method: "fwd", loadKN: need("loadKN", d.loadKN), plateRadius: need("plateRadius", d.plateRadius) }
    : { method: "benkelman", ...(axleGiven && d.method !== null ? { axle: { loadKN: need("axleLoadKN", d.axleLoadKN), contactAreaCm2: need("contactAreaCm2", d.contactAreaCm2) } } : {}) };
  const temperature =
    temperatureMode === "formula"
      ? { mode: temperatureMode, asphaltThickness: need("asphaltThickness", d.asphaltThickness) }
      : temperatureMode === "manual"
        ? { mode: temperatureMode, factor: need("Kt", d.Kt), source: need("KtSource", d.KtSource) }
        : { mode: temperatureMode };
  const season =
    seasonMode === "table"
      ? { mode: seasonMode, region: need("seasonRegion", d.seasonRegion), surface: need("seasonSurface", d.seasonSurface), months: need("seasonMonths", d.seasonMonths) }
      : seasonMode === "manual"
        ? { mode: seasonMode, factor: need("Km", d.Km), source: need("KmSource", d.KmSource) }
        : { mode: seasonMode };
  if (d.points.length < 2) missing.push("points");
  const candidate = {
    roadClass,
    measurement,
    surface: need("surface", d.surface),
    temperature,
    season,
    surfaceCondition: need("surfaceCondition", d.surfaceCondition),
    milledAfterMeasurement: need("milledAfterMeasurement", d.milledAfterMeasurement),
    points: d.points.map((p, i) => ({
      chainage: need(`points.${i}.chainage`, p.chainage),
      deflection: need(`points.${i}.deflection`, p.deflection),
      ...(p.temperature === null ? {} : { temperature: p.temperature }),
      ...(fwd && p.loadKN !== null ? { loadKN: p.loadKN } : {}),
      excluded: p.excluded
    })),
    boundaries: d.boundaries
  };
  if (missing.length > 0) return { ok: false, missing, issues: [] };
  const parsed = deflectionInputSchema.safeParse(candidate);
  return parsed.success ? { ok: true, input: parsed.data } : { ok: false, missing: [], issues: parsed.error.issues.map(toIssue) };
}

/** Đầu vào lõi (đã hợp lệ) → bản nháp, dùng khi nạp ví dụ hoặc golden. Ngược với buildDeflection. */
export function draftFromDeflection(i: DeflectionInput, sourceNote: string): DeflectionDraft {
  const { measurement: m, temperature: t, season: s } = i;
  return {
    ...newDeflection(),
    method: m.method,
    ...(m.method === "fwd" ? { loadKN: m.loadKN, plateRadius: m.plateRadius } : { axleLoadKN: m.axle?.loadKN ?? null, contactAreaCm2: m.axle?.contactAreaCm2 ?? null }),
    surface: i.surface,
    temperatureMode: t.mode,
    ...(t.mode === "formula" ? { asphaltThickness: t.asphaltThickness } : t.mode === "manual" ? { Kt: t.factor, KtSource: t.source } : {}),
    seasonMode: s.mode,
    ...(s.mode === "table" ? { seasonRegion: s.region, seasonSurface: s.surface, seasonMonths: s.months } : s.mode === "manual" ? { Km: s.factor, KmSource: s.source } : {}),
    surfaceCondition: i.surfaceCondition,
    milledAfterMeasurement: i.milledAfterMeasurement,
    points: i.points.map((p) => ({ id: newId(), chainage: p.chainage, deflection: p.deflection, temperature: p.temperature ?? null, loadKN: p.loadKN ?? null, excluded: p.excluded })),
    boundaries: [...i.boundaries],
    sourceNote
  };
}

export interface DeflectionEvaluation {
  build: DeflectionBuild;
  outcome: Outcome<DeflectionResult> | null;
}

/** `roadClass` chỉ dùng cho kết quả tham khảo với hệ số K của TCVN 8867, không đổi E_t dùng kiểm toán. */
export function evaluateDeflection(d: DeflectionDraft | null, roadClass: RoadClass, data?: Tccs39Data): DeflectionEvaluation {
  const build = buildDeflection(d, roadClass);
  return { build, outcome: build.ok ? run(() => deflectionSections(build.input, data)) : null };
}

/** Ranh giới đoạn đồng nhất phần mềm gợi ý (Phụ lục F TCVN 8867); kỹ sư bấm nhận hoặc sửa. */
export function suggestBoundaries(build: DeflectionBuild): Outcome<SectionSuggestion> | null {
  return build.ok ? run(() => suggestSections(build.input)) : null;
}

/** "Km1+250", "1+250,5" hoặc "1250" (m) → mét. "1.250" bị từ chối vì có thể là 1,25 m hoặc 1250 m. */
export function parseChainage(text: string): number | null {
  const t = text.trim().replace(/^km\s*/i, "");
  const km = /^(\d+)\s*\+\s*(\d{1,3}(?:[.,]\d+)?)$/.exec(t);
  if (km !== null) return Number(km[1]) * 1000 + Number((km[2] ?? "").replace(",", "."));
  if (/^\d{1,3}[.,]\d{3}$/.test(t) || /^km/i.test(text.trim())) return null;
  const n = parseNumber(t);
  return n.ok ? n.value : null;
}

export type PasteResult = { ok: true; points: DeflectionPointDraft[] } | { ok: false; problems: string[] };

const PASTE_COLUMNS = ["lý trình", "độ võng", "nhiệt độ", "lực đo"] as const;

/**
 * Bảng dán từ Excel: lý trình, độ võng (0,01 mm), nhiệt độ (°C), lực đo (kN, chỉ FWD); hai cột sau có thể bỏ. Một ô sai thì
 * không nhận cả bảng, vì thiếu một điểm đo làm đổi độ võng đại diện mà không ai thấy.
 */
export function parsePastedPoints(text: string, method: DeflectionDraft["method"]): PasteResult {
  const rows = text
    .split(/\r?\n/)
    .map((line, i) => ({ row: i + 1, cells: line.split(line.includes("\t") ? "\t" : /;| {2,}/).map((c) => c.trim()) }))
    .filter((r) => r.cells.some((c) => c !== ""));
  // Tiêu đề là dòng không có ô nào đọc được thành số và ô đầu không bắt đầu như một lý trình ("50m", "0*"); dòng khác mà sai thì báo lỗi, không bỏ qua.
  const first = rows.findIndex((r) => /^(km\s*)?\d/i.test(r.cells[0] ?? "") || r.cells.some((c) => parseChainage(c) !== null || parseNumber(c).ok));
  const problems: string[] = [];
  if (first < 0) return { ok: false, problems: ["Không thấy dòng số liệu nào. Cột đầu tiên là lý trình, cột sau là độ võng."] };
  const points = rows.slice(first).map(({ row, cells }): DeflectionPointDraft => {
    const columns = method === "fwd" ? 4 : 3;
    if (cells.slice(columns).some((c) => c !== "")) problems.push(`Dòng ${row}: thừa cột${method === "fwd" ? "" : " (cột lực đo chỉ dùng khi đo FWD)"}`);
    const read = (k: number): number | null => {
      const cell = cells[k] ?? "";
      if (cell === "" && k >= 2) return null;
      const n = k === 0 ? parseChainage(cell) : parseNumber(cell);
      const value = n === null ? null : typeof n === "number" ? n : n.ok ? n.value : null;
      if (value === null) problems.push(`Dòng ${row}: ${PASTE_COLUMNS[k] ?? ""} ${cell === "" ? "để trống" : `“${cell}” không đọc được`}${k === 0 && cell !== "" ? " (ghi 1250 hoặc Km1+250)" : ""}`);
      return value;
    };
    return { id: newId(), chainage: read(0), deflection: read(1), temperature: read(2), loadKN: method === "fwd" ? read(3) : null, excluded: false };
  });
  return problems.length > 0 ? { ok: false, problems } : { ok: true, points };
}

/** "825; 1725" hoặc "Km0+825; Km1+725" → ranh giới đoạn (m), xếp tăng dần. */
export function parseBoundaries(text: string): { ok: true; boundaries: number[] } | { ok: false; message: string } {
  const out: number[] = [];
  for (const raw of text.split(";")) {
    if (raw.trim() === "") continue;
    const m = parseChainage(raw);
    if (m === null) return { ok: false, message: `“${raw.trim()}” không đọc được: ghi 825 hoặc Km0+825, ngăn cách bằng dấu ;` };
    out.push(m);
  }
  return { ok: true, boundaries: [...new Set(out)].sort((a, b) => a - b) };
}
