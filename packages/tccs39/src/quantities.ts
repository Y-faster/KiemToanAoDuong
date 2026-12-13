import { z } from "zod";
import { CalcError, quantityLineSchema, type QuantityLine } from "@kiemtoan/pave-common";
import { loadTccs39Data, type Tccs39Data } from "./data.js";
import { pavementInputSchema, type PavementInput } from "./input.js";
import { designThickness } from "./joints.js";

/*
 * Khối lượng cho 1 m² mặt đường BTXM theo kết cấu (đầu vào của computeCost trong pave-common và của bảng xuất G8).
 * Chỉ là hình học của kết cấu, không có hệ số hao hụt hay định mức (thuộc dự toán G8).
 * Phạm vi theo quyết định U-15 (anh Yan, 13/12/2026, phương án C – tách theo bản chất): lõi sinh BTXM, ván khuôn,
 * màng / tưới dính bám (móng gia cố xi măng không có lớp BTN cách ly), lớp BTN cách ly, xoa mặt, bảo dưỡng, các lớp móng
 * và cắt khe. Hạng mục nền (lu lèn nền, vải địa kỹ thuật…) do người dùng nhập qua `userLines`.
 * Chưa tính: thép thanh truyền lực, thanh liên kết (cần sơ đồ bố trí khe, Bảng 6), phần mở rộng móng Điều 5.2.8
 * (phụ thuộc bề rộng phần xe chạy) – để P4/P5.
 */

/**
 * Chiều dày BTXM dùng tính khối lượng. Kỹ sư chốt 11/12/2026: mặc định h_c (chiều dày kiểm toán);
 * h_tk = h_c + 6 mm chỉ khi người dùng chọn.
 */
export type SlabQuantityBasis = "design-thickness" | "calc-thickness";

/** Dòng khối lượng người dùng nhập thêm: mã công tác phải bắt đầu bằng "user:" để không trùng dòng của lõi. */
const userLineSchema = quantityLineSchema.extend({ work: z.string().trim().regex(/^user:.+/, 'Mã công tác người dùng nhập phải bắt đầu bằng "user:"') });

export const rigidQuantityOptionsSchema = z.strictObject({
  basis: z.enum(["design-thickness", "calc-thickness"]).optional(),
  /**
   * Chiều dài mép ván khuôn trên 1 m² mặt đường (m/m²). Bỏ trống: suy từ bề rộng phần xe chạy W và chiều rộng tấm B
   * (đổ theo dải rộng B, mỗi khe dọc dựng khuôn một lần: (⌈W/B⌉ + 1)/W; chưa có W thì coi một dải rộng B: 2/B).
   * 0 khi dùng máy rải ván khuôn trượt; 1 tái hiện cách tính của sheet G4 (khối lượng ván khuôn = h).
   */
  formEdgeLengthPerM2: z.number().nonnegative().optional(),
  /** Hạng mục do người dùng nhập (ví dụ lu lèn nền, vải địa kỹ thuật) – lõi không suy được từ kết cấu. */
  userLines: z.array(userLineSchema).optional()
});
export type RigidQuantityOptions = z.infer<typeof rigidQuantityOptionsSchema>;

function formEdgeLength(carriagewayWidth: number | undefined, B: number): { value: number; formula: string } {
  if (carriagewayWidth === undefined) return { value: 2 / B, formula: `chưa có bề rộng phần xe chạy: một dải rộng B, 2/B = 2/${B}` };
  // Trừ 1e-9 để W chia hết cho B (vd 7/3,5) không bị làm tròn lên thêm một dải do sai số dấu phẩy động.
  const strips = Math.ceil(carriagewayWidth / B - 1e-9);
  return { value: (strips + 1) / carriagewayWidth, formula: `(⌈W/B⌉ + 1)/W = (${strips} + 1)/${carriagewayWidth}` };
}

const BASE_NAME: Record<PavementInput["base"]["type"], string> = {
  granular: "Móng trên cấp phối đá dăm",
  "cement-treated": "Móng trên cấp phối đá dăm gia cố xi măng",
  "lean-concrete": "Móng trên bê tông nghèo / BT đầm lăn",
  asphalt: "Móng trên BTN / đá dăm trộn nhựa"
};

/**
 * Tham số thứ hai nhận chuỗi `SlabQuantityBasis` (cách gọi cũ) hoặc `RigidQuantityOptions`. Từ U-15 (13/12/2026) lõi sinh
 * thêm `formwork`, `surface-finish`, `curing` (và `tack-coat` trên móng gia cố xi măng không có lớp BTN cách ly) với mọi cách
 * gọi: bảng ánh xạ đơn giá của `computeCost` phải có các mã này, nếu không sẽ báo MISSING_DATA.
 */
export function rigidQuantities(
  input: PavementInput,
  options: SlabQuantityBasis | RigidQuantityOptions = {},
  data: Tccs39Data = loadTccs39Data()
): QuantityLine[] {
  const parsed = pavementInputSchema.safeParse(input);
  if (!parsed.success) throw new CalcError("INVALID_INPUT", "Đầu vào không đúng schema", { issues: parsed.error.issues });
  const parsedOptions = rigidQuantityOptionsSchema.safeParse(typeof options === "string" ? { basis: options } : options);
  if (!parsedOptions.success) throw new CalcError("INVALID_INPUT", "Tùy chọn khối lượng không đúng schema", { issues: parsedOptions.error.issues });
  const { basis = "calc-thickness", formEdgeLengthPerM2, userLines = [] } = parsedOptions.data;
  const { slab, base, subbaseLayers, L, B, carriagewayWidth } = parsed.data;
  const h = basis === "design-thickness" ? designThickness(slab.hc, data) : slab.hc;
  const hName = basis === "design-thickness" ? "h_tk" : "h_c";
  const edge =
    formEdgeLengthPerM2 === undefined ? formEdgeLength(carriagewayWidth, B) : { value: formEdgeLengthPerM2, formula: `người dùng nhập ${formEdgeLengthPerM2} m/m²` };
  const lines: QuantityLine[] = [
    {
      work: "slab-concrete",
      description: "Bê tông xi măng mặt đường",
      unit: "m3",
      quantity: h,
      formula: basis === "design-thickness" ? `1 m² × h_tk (h_c + 6 mm, Điều 4.1.2) = 1 × ${h}` : `1 m² × h_c = 1 × ${h}`
    },
    {
      work: "formwork",
      description: "Ván khuôn mặt đường",
      unit: "m2",
      quantity: h * edge.value,
      formula: `${hName} × chiều dài mép khuôn = ${h} × ${edge.value} (${edge.formula})`
    },
    { work: "surface-finish", description: "Xoa mặt, tạo nhám mặt đường BTXM", unit: "m2", quantity: 1, formula: "1 m²" },
    { work: "curing", description: "Bảo dưỡng BTXM mặt đường", unit: "m2", quantity: 1, formula: "1 m²" }
  ];
  if (base.type !== "granular" && base.asphaltInterlayer) {
    lines.push({ work: "asphalt-interlayer", description: "Lớp BTN cách ly trên móng (Điều 5.2.4, 8.4.5)", unit: "m2", quantity: 1, formula: "1 m²" });
  } else if (base.type === "cement-treated") {
    lines.push({ work: "tack-coat", description: "Màng / tưới dính bám trên móng gia cố xi măng", unit: "m2", quantity: 1, formula: "1 m²" });
  }
  lines.push({ work: `base:${base.type}`, description: BASE_NAME[base.type], unit: "m3", quantity: base.hb, formula: `1 m² × h_b = 1 × ${base.hb}` });
  subbaseLayers.forEach((layer, i) => {
    lines.push({
      work: `subbase:${i + 1}`,
      description: `Móng dưới lớp ${i + 1}${layer.material === "cement-treated" ? " (CPĐD gia cố XM)" : layer.material === "granular" ? " (CPĐD)" : ""}`,
      unit: "m3",
      quantity: layer.h,
      formula: `1 m² × h = 1 × ${layer.h}`
    });
  });
  lines.push(
    { work: "transverse-joint-cut", description: "Cắt khe co ngang", unit: "m", quantity: 1 / L, formula: `1/L = 1/${L}` },
    { work: "longitudinal-joint-cut", description: "Cắt khe dọc", unit: "m", quantity: 1 / B, formula: `1/B = 1/${B}` }
  );
  const codes = new Set<string>();
  for (const line of userLines) {
    if (codes.has(line.work)) throw new CalcError("INVALID_INPUT", `Trùng mã công tác người dùng nhập ${line.work}`, { work: line.work });
    codes.add(line.work);
  }
  return [...lines, ...userLines];
}
