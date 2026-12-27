import type { PavementInput } from "@kiemtoan/tccs39";
import { upTo } from "../format.js";
import { BASE_TYPE_LABEL, SUBBASE_MATERIAL_LABEL } from "./labels.js";

/*
 * Mặt cắt kết cấu áo đường, nét đen trắng để in: chiều dày theo tỷ lệ (lớp rất mỏng vẫn đủ cao để đọc chữ).
 * SVG tự chứa, dùng cho bản in trên trình duyệt; DOCX nhúng ảnh PNG do trình duyệt vẽ từ SVG này.
 */

export interface SectionLayer {
  name: string;
  detail: string;
  /** Chiều dày (m); null = lớp không ghi chiều dày trong đầu vào (BTN cách ly) hoặc nền đất. */
  thickness: number | null;
  pattern: "concrete" | "asphalt" | "cement-treated" | "granular" | "soil";
}

export function sectionLayers(input: PavementInput, hDesign: number): SectionLayer[] {
  const { slab, base, subbaseLayers, E0 } = input;
  const layers: SectionLayer[] = [
    { name: "Tầng mặt BTXM", detail: `f_r = ${upTo(slab.fr)} MPa; h_tk = h_c + mài mòn, h_c = ${upTo(slab.hc * 100)} cm`, thickness: hDesign, pattern: "concrete" }
  ];
  if (base.type !== "granular" && base.asphaltInterlayer) layers.push({ name: "Lớp BTN cách ly", detail: "Điều 5.2.4", thickness: null, pattern: "asphalt" });
  layers.push({
    name: `Móng trên: ${BASE_TYPE_LABEL[base.type]}`,
    detail: `E_b = ${upTo(base.Eb)} MPa`,
    thickness: base.hb,
    pattern: base.type === "granular" ? "granular" : base.type === "asphalt" ? "asphalt" : base.type === "lean-concrete" ? "concrete" : "cement-treated"
  });
  subbaseLayers.forEach((l, i) => {
    const material = l.material === undefined ? "" : `: ${SUBBASE_MATERIAL_LABEL[l.material].toLowerCase()}`;
    const name = subbaseLayers.length > 1 ? `Móng dưới lớp ${i + 1}` : "Móng dưới";
    layers.push({ name: `${name}${material}`, detail: `E = ${upTo(l.E)} MPa`, thickness: l.h, pattern: l.material === "cement-treated" ? "cement-treated" : "granular" });
  });
  layers.push({ name: "Nền đất", detail: `E_0 = ${upTo(E0)} MPa`, thickness: null, pattern: "soil" });
  return layers;
}

const WIDTH = 640;
const LEFT = 90;
const BODY = 230;
const TOP = 14;
const MIN_HEIGHT = 40;
const THIN_HEIGHT = 34;
const PX_PER_M = 300;

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** "E_b = …" → tspan chỉ số dưới. dy trả về 0 ở đoạn sau để không lệch dòng. */
function svgText(text: string): string {
  return esc(text).replace(/_([\p{L}\p{Nd}]+)([^_]*)/gu, '<tspan font-size="10" dy="3">$1</tspan><tspan dy="-3">$2</tspan>');
}

/** Một ô ký hiệu vật liệu (rộng × cao, nét vẽ). */
const TILES: Record<SectionLayer["pattern"], { w: number; h: number; body: string }> = {
  concrete: {
    w: 26,
    h: 26,
    body: '<path d="M5 5l5 2l-4 4zM17 15l5 1l-3 4z" fill="none" stroke="#000" stroke-width=".8"/><circle cx="19" cy="6" r=".9"/><circle cx="7" cy="19" r=".9"/><circle cx="13" cy="12" r=".7"/>'
  },
  asphalt: { w: 10, h: 10, body: '<path d="M0 0L10 10M10 0L0 10" stroke="#000" stroke-width=".8"/>' },
  granular: { w: 20, h: 18, body: '<path d="M2 3h7l-3.5 6zM12 11h6l-3 5z" fill="none" stroke="#000" stroke-width=".8"/>' },
  "cement-treated": {
    w: 20,
    h: 18,
    body: '<path d="M2 3h7l-3.5 6zM12 11h6l-3 5z" fill="none" stroke="#000" stroke-width=".8"/><circle cx="15" cy="5" r="1"/><circle cx="5" cy="14" r="1"/>'
  },
  soil: { w: 16, h: 12, body: '<path d="M0 12L6 2M5 12L11 2M10 12L16 2" stroke="#000" stroke-width=".7"/>' }
};

/**
 * Lát ký hiệu vật liệu trong khung lớp bằng nét vẽ thật, không dùng <pattern>: trình duyệt đổi <pattern> thành ảnh mờ khi in PDF.
 */
function hatch(pattern: SectionLayer["pattern"], y: number, h: number, id: string): string {
  const { w, h: th, body } = TILES[pattern];
  const tiles: string[] = [];
  for (let ty = y; ty < y + h; ty += th) for (let x = LEFT; x < LEFT + BODY; x += w) tiles.push(`<g transform="translate(${x} ${ty})">${body}</g>`);
  return `<g clip-path="url(#${id})">${tiles.join("")}</g>`;
}

export interface SectionDrawing {
  svg: string;
  widthPx: number;
  heightPx: number;
}

export function sectionDrawing(input: PavementInput, hDesign: number): SectionDrawing {
  let y = TOP;
  const parts: string[] = [];
  const defs: string[] = [];
  for (const [i, l] of sectionLayers(input, hDesign).entries()) {
    const h = l.thickness === null ? THIN_HEIGHT : Math.max(MIN_HEIGHT, l.thickness * PX_PER_M);
    const mid = y + h / 2;
    const clip = `lop-${i + 1}`;
    defs.push(`<clipPath id="${clip}"><rect x="${LEFT}" y="${y}" width="${BODY}" height="${h}"/></clipPath>`);
    parts.push(hatch(l.pattern, y, h, clip));
    if (l.pattern === "soil") {
      parts.push(`<line x1="${LEFT}" y1="${y}" x2="${LEFT + BODY}" y2="${y}" stroke="#000" stroke-width="1.5"/>`);
    } else {
      parts.push(`<rect x="${LEFT}" y="${y}" width="${BODY}" height="${h}" fill="none" stroke="#000" stroke-width="1.5"/>`);
    }
    if (l.thickness !== null) {
      const x = LEFT - 16;
      parts.push(
        `<path d="M${x} ${y}V${y + h}M${x - 5} ${y}H${LEFT - 4}M${x - 5} ${y + h}H${LEFT - 4}M${x - 4} ${y + 4}L${x + 4} ${y - 4}M${x - 4} ${y + h + 4}L${x + 4} ${y + h - 4}" stroke="#000" fill="none"/>`,
        `<text x="${x - 8}" y="${mid + 5}" text-anchor="end">${upTo(l.thickness * 100, 1)} cm</text>`
      );
    }
    const tx = LEFT + BODY + 26;
    parts.push(
      `<path d="M${LEFT + BODY - 14} ${mid}H${tx - 5}" stroke="#000"/><circle cx="${LEFT + BODY - 14}" cy="${mid}" r="2.5"/>`,
      `<text x="${tx}" y="${mid - 2}" font-weight="bold">${esc(l.name)}</text><text x="${tx}" y="${mid + 14}">${svgText(l.detail)}</text>`
    );
    y += h;
  }
  const height = Math.ceil(y + 10);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" font-family="'Times New Roman','Liberation Serif',serif" font-size="14">` +
    `<defs>${defs.join("")}</defs><rect width="${WIDTH}" height="${height}" fill="#fff"/>${parts.join("")}</svg>`;
  return { svg, widthPx: WIDTH, heightPx: height };
}
