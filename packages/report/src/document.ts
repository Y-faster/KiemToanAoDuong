/*
 * Mô hình tài liệu trung tính: nội dung thuyết minh dựng một lần, in ra DOCX (docx.ts) và trang A4 trên trình duyệt (PDF).
 * Không phụ thuộc tiêu chuẩn, dùng lại cho TCCS 38.
 *
 * Chuỗi văn bản dùng quy ước ký hiệu của lõi: "σ_pr" (chỉ số dưới), "N_e^0,057" (số mũ); parseInline tách thành đoạn chữ.
 */

export interface InlineRun {
  text: string;
  pos: "normal" | "sub" | "sup";
}

export type Tone = "normal" | "strong" | "pass" | "fail";
export interface Cell {
  text: string;
  tone?: Tone;
  align?: "left" | "center" | "right";
}

export interface TableBlock {
  kind: "table";
  head: readonly string[];
  /** Tỷ lệ bề rộng cột, cộng lại 100. */
  widths: readonly number[];
  rows: ReadonlyArray<ReadonlyArray<string | Cell>>;
}

export type Block =
  | { kind: "heading"; level: 1 | 2; text: string; pageBreakBefore?: boolean }
  | { kind: "paragraph"; text: string; tone?: Tone }
  | { kind: "bullets"; items: readonly string[] }
  | TableBlock
  | { kind: "figure"; svg: string; widthPx: number; heightPx: number; caption: string; alt: string }
  | { kind: "signatures"; columns: ReadonlyArray<{ role: string; name: string }> };

export interface ReportDocument {
  title: string;
  subtitle: string;
  /** Khối thông tin đầu thuyết minh (dự án, hạng mục, ngày lập…). */
  meta: ReadonlyArray<readonly [label: string, value: string]>;
  blocks: readonly Block[];
  /** Dòng chân trang (phiên bản lõi, tiêu chuẩn). */
  footer: string;
}

// Chỉ số dưới: chữ, số; cho phép ", " không có khoảng trắng như f_r,min, k_f,b.
// Chỉ nhận chữ số thường (Nd): "h_c³" thì ³ vẫn là số mũ.
const SUB = /_([\p{L}\p{Nd}]+(?:,\p{Ll}+)?)/u;
// Số mũ: trong ngoặc hoặc một số / một ký hiệu.
const SUP = /\^(\([^()]*\)|[−-]?[\p{N}]+(?:[.,]\p{N}+)?|\p{L})/u;
const TOKEN = new RegExp(`${SUB.source}|${SUP.source}`, "gu");

export function parseInline(text: string): InlineRun[] {
  const out: InlineRun[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), pos: "normal" });
    const [whole, sub, sup] = m;
    // Trong số mũ không lồng thêm chỉ số dưới: bỏ dấu gạch dưới (4,48h_c → 4,48hc).
    if (sub !== undefined) out.push({ text: sub, pos: "sub" });
    else if (sup !== undefined) out.push({ text: sup.replace(/_/g, ""), pos: "sup" });
    last = m.index + whole.length;
  }
  if (last < text.length) out.push({ text: text.slice(last), pos: "normal" });
  return out;
}
