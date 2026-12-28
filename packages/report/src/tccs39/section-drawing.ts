import { hasInterlayer, type PavementInput } from "@kiemtoan/tccs39";
import { upTo } from "../format.js";
import { hatchRect, type HatchId } from "../hatches.js";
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
  /** Ký hiệu vật liệu đã duyệt; null = nền đất, vẽ nét đất tự nhiên, không tô. */
  hatch: HatchId | null;
}

const BASE_HATCH: Record<PavementInput["base"]["type"], HatchId> = {
  granular: "hatch-cpdd1",
  "cement-treated": "hatch-cpdd-cem",
  "lean-concrete": "hatch-lean-concrete",
  asphalt: "hatch-btn-medium",
  "old-asphalt": "hatch-btn-medium"
};

export function sectionLayers(input: PavementInput, hDesign: number): SectionLayer[] {
  const { slab, base, subbaseLayers, E0 } = input;
  const layers: SectionLayer[] = [
    { name: "Tầng mặt BTXM", detail: `f_r = ${upTo(slab.fr)} MPa; h_tk = h_c + mài mòn, h_c = ${upTo(slab.hc * 100)} cm`, thickness: hDesign, hatch: "hatch-btxm" }
  ];
  if (base.type === "old-asphalt") {
    const Et = base.sections.map((s) => s.Et);
    const [min, max] = [Math.min(...Et), Math.max(...Et)];
    layers.push(
      { name: BASE_TYPE_LABEL[base.type], detail: `E_t = ${upTo(min, 1)}${max > min ? ` – ${upTo(max, 1)}` : ""} MPa, từ đo võng`, thickness: null, hatch: BASE_HATCH[base.type] },
      { name: "Móng và nền hiện hữu", detail: "đã gồm trong E_t", thickness: null, hatch: null }
    );
    return layers;
  }
  if (hasInterlayer(base)) layers.push({ name: "Lớp BTN cách ly", detail: "Điều 5.2.4", thickness: null, hatch: "hatch-btn-fine" });
  layers.push({
    name: `Móng trên: ${BASE_TYPE_LABEL[base.type]}`,
    detail: `E_b = ${upTo(base.Eb)} MPa`,
    thickness: base.hb,
    hatch: BASE_HATCH[base.type]
  });
  subbaseLayers.forEach((l, i) => {
    const material = l.material === undefined ? "" : `: ${SUBBASE_MATERIAL_LABEL[l.material].toLowerCase()}`;
    const name = subbaseLayers.length > 1 ? `Móng dưới lớp ${i + 1}` : "Móng dưới";
    layers.push({ name: `${name}${material}`, detail: `E = ${upTo(l.E)} MPa`, thickness: l.h, hatch: l.material === "cement-treated" ? "hatch-cpdd-cem" : "hatch-cpdd2" });
  });
  layers.push({ name: "Nền đất", detail: E0 === null ? "" : `E_0 = ${upTo(E0)} MPa`, thickness: null, hatch: null });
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

/** Nền đất như mẫu đã duyệt: hai cạnh bên và nét lượn cắt đáy, không tô. */
function soilOutline(y: number, h: number): string {
  const right = LEFT + BODY;
  const bottom = y + h - 8;
  const wave = Array.from({ length: 5 }, () => `q${BODY / 20} -8 ${BODY / 10} 0t${BODY / 10} 0`).join("");
  return `<path data-layer="soil" d="M${LEFT} ${y}V${bottom}${wave}M${right} ${y}V${bottom}" fill="none" stroke="#000" stroke-width="1.2"/>`;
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
    if (l.hatch === null) {
      parts.push(soilOutline(y, h));
    } else {
      const clip = `lop-${i + 1}`;
      defs.push(`<clipPath id="${clip}"><rect x="${LEFT}" y="${y}" width="${BODY}" height="${h}"/></clipPath>`);
      parts.push(hatchRect(l.hatch, LEFT, y, BODY, h, clip), `<rect x="${LEFT}" y="${y}" width="${BODY}" height="${h}" fill="none" stroke="#000" stroke-width="1.5"/>`);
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
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" font-family="Arial,'Liberation Sans',sans-serif" font-size="12.5">` +
    `<defs>${defs.join("")}</defs><rect width="${WIDTH}" height="${height}" fill="#fff"/>${parts.join("")}</svg>`;
  return { svg, widthPx: WIDTH, heightPx: height };
}
