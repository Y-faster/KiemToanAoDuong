/*
 * Ký hiệu vật liệu đã duyệt (design system 10/12/2026; BTXM và bê tông nghèo theo ảnh mẫu kỹ sư duyệt lại 27/12/2026),
 * tên và mẫu ghi trong packages/ui/src/styles/tokens.css: nét đen trên giấy trắng.
 * Đổi mẫu ở đây phải theo mẫu được kỹ sư duyệt lại, không tự vẽ mẫu mới.
 *
 * Lát bằng nét vẽ thật, không dùng <pattern>: trình duyệt đổi <pattern> thành ảnh mờ khi in PDF.
 */

export type HatchId = "hatch-btn-fine" | "hatch-btn-medium" | "hatch-btxm" | "hatch-lean-concrete" | "hatch-cpdd1" | "hatch-cpdd-cem" | "hatch-cpdd2";

interface Tile {
  w: number;
  h: number;
  /** Góc xoay cả lưới ô (độ). */
  rotate: 0 | 45;
  body: string;
}

const stroke = (d: string, width: number): string => `<path d="${d}" fill="none" stroke="#000" stroke-width="${width}"/>`;
const TRIANGLES = "M1.5 1.5h6l-3 4.6zM8.5 7.5h6l-3 4.6z";
/** Đá hộc: tâm, bán kính, góc xoay của từng viên trong ô 48 × 40. */
const STONES: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [8, 7, 7, 5, -10],
  [23, 6, 6, 5, 30],
  [39, 8, 8, 6, -21],
  [6, 21, 5, 6, -5],
  [18, 20, 7, 6, 11],
  [32, 21, 6, 5, -27],
  [44, 22, 4, 6, -26],
  [10, 34, 7, 5, 22],
  [25, 33, 7, 6, 4],
  [40, 35, 7, 5, -24]
];

/** Nền bê tông: chấm cát và hạt cốt liệu tam giác rải không đều. Ô rộng hơn khung hình nên không thấy lặp; vị trí cố định giữa các lần xuất. */
const CONCRETE_W = 240;
const CONCRETE_H = 120;
function concreteGrain(): string {
  let seed = 39;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const round = (x: number) => Math.round(x * 10) / 10;
  /** Mỗi mắt lưới một điểm, xê dịch ngẫu nhiên trong mắt: rải đều mà không thẳng hàng. */
  const scatter = (step: number, draw: (x: number, y: number) => string): string => {
    let out = "";
    for (let y = 0; y < CONCRETE_H; y += step) for (let x = 0; x < CONCRETE_W; x += step) out += draw(round(x + random() * step), round(y + random() * step));
    return out;
  };
  const dots = scatter(7.5, (x, y) => `M${x} ${y}h.7`);
  const stones = scatter(15, (x, y) => {
    const size = random() < 0.25 ? 4.4 : 2.9;
    const [a, b] = random() < 0.7 ? [`${size} 0`, `${round(-size * 0.3)} ${-size}`] : [`${size} ${round(-size * 0.4)}`, `${round(-size * 0.2)} ${size}`];
    return `M${x} ${y}l${a}l${b}z`;
  });
  return `${stroke(dots, 0.7)}${stroke(stones, 0.6)}`;
}
const CONCRETE: Tile = { w: CONCRETE_W, h: CONCRETE_H, rotate: 0, body: concreteGrain() };

const TILES: Record<HatchId, readonly Tile[]> = {
  "hatch-btn-fine": [{ w: 5, h: 5, rotate: 45, body: stroke("M0 0V5", 0.7) }],
  "hatch-btn-medium": [{ w: 7, h: 7, rotate: 45, body: stroke("M0 0V7M0 0H7", 0.7) }],
  "hatch-btxm": [CONCRETE, { w: 8.5, h: 8.5, rotate: 45, body: stroke("M0 0V8.5", 0.7) }],
  "hatch-lean-concrete": [CONCRETE],
  "hatch-cpdd1": [{ w: 14, h: 12, rotate: 0, body: stroke(TRIANGLES, 0.8) }],
  "hatch-cpdd-cem": [{ w: 14, h: 12, rotate: 0, body: `${stroke(TRIANGLES, 0.8)}<circle cx="11" cy="3" r=".9"/><circle cx="4" cy="9.5" r=".9"/>` }],
  "hatch-cpdd2": [
    {
      w: 48,
      h: 40,
      rotate: 0,
      body: `<g fill="none" stroke="#000" stroke-width=".8">${STONES.map(([cx, cy, rx, ry, a]) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${a} ${cx} ${cy})"/>`).join("")}</g>`
    }
  ]
};

/** Lát ký hiệu kín hình chữ nhật, cắt theo clipPath `clipId` do nơi gọi khai báo. */
export function hatchRect(id: HatchId, x: number, y: number, width: number, height: number, clipId: string): string {
  const layers = TILES[id].map((tile) => tileRect(tile, width, height)).join("");
  return `<g clip-path="url(#${clipId})"><g data-hatch="${id}" transform="translate(${x} ${y})">${layers}</g></g>`;
}

function tileRect({ w, h, rotate, body }: Tile, width: number, height: number): string {
  // Lưới xoay 45°: bốn góc hình chữ nhật nằm trong u ∈ [0, (W + H)/√2], v ∈ [−W/√2, H/√2].
  const [uMax, vMin, vMax] = rotate === 0 ? [width, 0, height] : [(width + height) * Math.SQRT1_2, -width * Math.SQRT1_2, height * Math.SQRT1_2];
  const tiles: string[] = [];
  for (let j = Math.floor(vMin / h); j * h < vMax; j++) {
    for (let i = 0; i * w < uMax; i++) {
      if (rotate === 45) {
        // Bỏ ô nằm hẳn ngoài khung để file không nặng.
        const cx = ((i + 0.5) * w - (j + 0.5) * h) * Math.SQRT1_2;
        const cy = ((i + 0.5) * w + (j + 0.5) * h) * Math.SQRT1_2;
        const r = Math.hypot(w, h);
        if (cx < -r || cx > width + r || cy < -r || cy > height + r) continue;
      }
      tiles.push(`<g transform="translate(${i * w} ${j * h})">${body}</g>`);
    }
  }
  return rotate === 0 ? tiles.join("") : `<g transform="rotate(${rotate})">${tiles.join("")}</g>`;
}
