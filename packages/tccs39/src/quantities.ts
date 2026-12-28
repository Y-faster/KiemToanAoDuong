import { z } from "zod";
import { CalcError, quantityLineSchema, type QuantityLine } from "@kiemtoan/pave-common";
import { coefficient, loadTccs39Data, type Tccs39Data } from "./data.js";
import { hasInterlayer, pavementInputSchema, type PavementInput } from "./input.js";
import { designJoints, designThickness } from "./joints.js";

/*
 * Khối lượng cho 1 m² mặt đường BTXM theo kết cấu (đầu vào của computeCost trong pave-common và của bảng xuất G8).
 * Chỉ là hình học của kết cấu, không có hệ số hao hụt hay định mức (thuộc dự toán G8).
 * Phạm vi theo quyết định U-15 (anh Yan, 13/12/2026, phương án C – tách theo bản chất): lõi sinh BTXM, ván khuôn,
 * màng / tưới dính bám (móng gia cố xi măng không có lớp BTN cách ly), lớp BTN cách ly, xoa mặt, bảo dưỡng, các lớp móng
 * và cắt khe. Hạng mục nền (lu lèn nền, vải địa kỹ thuật…) do người dùng nhập qua `userLines`.
 * Bổ sung U-15 (13/12/2026): ván khuôn ngang và thanh truyền lực tại khe ngừng thi công (Điều 6.2.2), thanh truyền lực ở
 * khe co (Điều 6.2.3, Bảng 6), lớp ngăn cách trên móng CPĐD (Điều 5.2.4), khe dọc theo số khe trong phần xe chạy.
 * Chưa tính: thanh liên kết (Bảng 5), thanh truyền lực ở khe dãn và các vị trí đặc biệt của Điều 6.2.3 (trạm thu phí,
 * 3 khe hai bên khe dãn…), khe giữa phần xe chạy và lề gia cố (Điều 6.1.3), phần mở rộng móng Điều 5.2.8 – nhập qua
 * `userLines` hoặc để P4/P5.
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
   * Bỏ trống thì cộng thêm mép ngang ở khe ngừng thi công 1/L_đổ (xem `pourLengthPerDay`); giá trị nhập là tổng, không cộng.
   * 0 khi dùng máy rải ván khuôn trượt; 1 tái hiện cách tính của sheet G4 (khối lượng ván khuôn = h).
   */
  formEdgeLengthPerM2: z.number().nonnegative().optional(),
  /**
   * Chiều dài một dải rải trong một ngày (m), dùng đếm khe ngừng thi công ngang (Điều 6.2.2): 1 khe / dải / ngày.
   * Bỏ trống: lấy `pourLengthPerDay` trong coefficients.json (100 m – giả định U-15, kỹ sư chấp nhận làm mặc định 14/12/2026).
   */
  pourLengthPerDay: z.number().positive().optional(),
  /** Hạng mục do người dùng nhập (ví dụ lu lèn nền, vải địa kỹ thuật) – lõi không suy được từ kết cấu. */
  userLines: z.array(userLineSchema).optional()
});
export type RigidQuantityOptions = z.infer<typeof rigidQuantityOptionsSchema>;

/** Số dải rộng B phủ phần xe chạy W. Trừ 1e-9 để W chia hết cho B (vd 7/3,5) không bị làm tròn lên thêm một dải. */
function stripCount(carriagewayWidth: number, B: number): number {
  return Math.max(1, Math.ceil(carriagewayWidth / B - 1e-9));
}

function formEdgeLength(carriagewayWidth: number | undefined, B: number, pourLength: number, pourName: string): { value: number; formula: string } {
  const transverse = `mép ngang khe ngừng 1/L_đổ, ${pourName}`;
  if (carriagewayWidth === undefined) {
    return { value: 2 / B + 1 / pourLength, formula: `chưa có bề rộng phần xe chạy: một dải rộng B, 2/B = 2/${B}; ${transverse}` };
  }
  const strips = stripCount(carriagewayWidth, B);
  return { value: (strips + 1) / carriagewayWidth + 1 / pourLength, formula: `mép dọc (⌈W/B⌉ + 1)/W = (${strips} + 1)/${carriagewayWidth}; ${transverse}` };
}

/** Khe dọc trong phần xe chạy trên 1 m²: (⌈W/B⌉ − 1)/W; chưa có W thì coi mặt đường rộng vô hạn, 1/B. */
function longitudinalJointLength(carriagewayWidth: number | undefined, B: number): { value: number; formula: string } {
  if (carriagewayWidth === undefined) return { value: 1 / B, formula: `chưa có bề rộng phần xe chạy: 1/B = 1/${B}` };
  const strips = stripCount(carriagewayWidth, B);
  return { value: (strips - 1) / carriagewayWidth, formula: `(⌈W/B⌉ − 1)/W = (${strips} − 1)/${carriagewayWidth}` };
}

/**
 * Số thanh truyền lực trên một khe ngang dài B: ít thanh nhất thỏa khoảng cách ≤ s_max (Bảng 6) và mép ≤ e_max
 * (Điều 6.2.6): ⌈(B − 2·e_max)/s_max⌉ + 1 (nhận định U-15). B < 2·e_max (không thực tế) vẫn tính 1 thanh.
 */
function dowelsPerJoint(B: number, maxSpacingMm: number, edgeMaxMm: number): { value: number; formula: string } {
  const Bmm = B * 1000;
  const gaps = Math.max(0, Math.ceil((Bmm - 2 * edgeMaxMm) / maxSpacingMm - 1e-9));
  return { value: gaps + 1, formula: `⌈(B − 2·e_max)/s_max⌉ + 1 = ⌈(${Bmm} − 2·${edgeMaxMm})/${maxSpacingMm}⌉ + 1 = ${gaps + 1}` };
}

const BASE_NAME: Record<PavementInput["base"]["type"], string> = {
  granular: "Móng trên cấp phối đá dăm",
  "cement-treated": "Móng trên cấp phối đá dăm gia cố xi măng",
  "lean-concrete": "Móng trên bê tông nghèo / BT đầm lăn",
  asphalt: "Móng trên BTN / đá dăm trộn nhựa",
  "old-asphalt": "Mặt đường nhựa cũ"
};

type SurfaceLayer = Tccs39Data["baseRequirements"]["baseSurfaceLayers"][number];

const vn = (x: number): string => String(x).replace(".", ",");

/** "Láng nhựa ≥ 10 mm / màng chống thấm ≥ 0,20 L/m² (tưới 2 lần) trên móng trên … (Điều 5.2.4)" – dựng từ data. */
function surfaceDescription(layer: SurfaceLayer, baseType: PavementInput["base"]["type"]): string {
  const opts = layer.options.map((o) => {
    const parts = [o.material];
    if (o.minThicknessM !== undefined) parts.push(`≥ ${vn(o.minThicknessM * 1000)} mm`);
    // Lượng tưới ghi 2 chữ số thập phân như Điều 5.2.4 ("0,20 L/m²").
    if (o.minRateLPerM2 !== undefined) parts.push(`≥ ${o.minRateLPerM2.toFixed(2).replace(".", ",")} L/m²`);
    if (o.applications !== undefined) parts.push(`(tưới ${o.applications} lần)`);
    return parts.join(" ");
  });
  const prefix = layer.work === "separation-layer" ? "lớp ngăn cách " : "";
  const text = `${prefix}${opts.join(" / ")} trên ${BASE_NAME[baseType].toLowerCase()} (${layer.source})`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Tham số thứ hai nhận chuỗi `SlabQuantityBasis` (cách gọi cũ) hoặc `RigidQuantityOptions`. Từ U-15 (13/12/2026) lõi sinh
 * thêm `formwork`, `surface-finish`, `curing`, `dowel-bars` (và `tack-coat` trên móng gia cố xi măng không có lớp BTN cách ly,
 * `separation-layer` trên móng CPĐD) với mọi cách gọi: bảng ánh xạ đơn giá của `computeCost` phải có các mã này, nếu không sẽ
 * báo MISSING_DATA. Cảnh báo U-04 của Bảng 6 (chọn dòng thanh truyền lực) xem ở `designJoints`.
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
  const userPour = parsedOptions.data.pourLengthPerDay;
  const pourLength = userPour ?? coefficient(data, "pourLengthPerDay").value;
  const pourName = userPour === undefined ? `L_đổ = ${pourLength} m (giả định U-15, kỹ sư chấp nhận 14/12/2026; chỉnh theo năng lực thi công)` : `L_đổ = ${pourLength} m (người dùng nhập)`;
  const { slab, base, subbaseLayers, L, B, carriagewayWidth } = parsed.data;
  const h = basis === "design-thickness" ? designThickness(slab.hc, data) : slab.hc;
  const hName = basis === "design-thickness" ? "h_tk" : "h_c";
  const edge =
    formEdgeLengthPerM2 === undefined
      ? formEdgeLength(carriagewayWidth, B, pourLength, pourName)
      : { value: formEdgeLengthPerM2, formula: `người dùng nhập ${formEdgeLengthPerM2} m/m²` };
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
  // Lớp phủ mặt móng trên – Điều 5.2.4 (data `baseSurfaceLayers`). Có lớp BTN cách ly thì lớp này thay lớp phủ khác (U-15).
  const surface = data.baseRequirements.baseSurfaceLayers.find((r) => r.baseType === base.type);
  if (hasInterlayer(base)) {
    lines.push({ work: "asphalt-interlayer", description: "Lớp BTN cách ly trên móng (Điều 5.2.4, 8.4.5)", unit: "m2", quantity: 1, formula: "1 m²" });
  } else if (surface !== undefined && surface.work !== "asphalt-interlayer") {
    lines.push({ work: surface.work, description: surfaceDescription(surface, base.type), unit: "m2", quantity: 1, formula: "1 m²" });
  }
  // Mặt đường nhựa cũ giữ nguyên làm nền cho tấm: không có khối lượng móng mới; bù vênh, vá sửa do người dùng nhập thêm.
  if (base.type !== "old-asphalt") lines.push({ work: `base:${base.type}`, description: BASE_NAME[base.type], unit: "m3", quantity: base.hb, formula: `1 m² × h_b = 1 × ${base.hb}` });
  subbaseLayers.forEach((layer, i) => {
    lines.push({
      work: `subbase:${i + 1}`,
      description: `Móng dưới lớp ${i + 1}${layer.material === "cement-treated" ? " (CPĐD gia cố XM)" : layer.material === "granular" ? " (CPĐD)" : ""}`,
      unit: "m3",
      quantity: layer.h,
      formula: `1 m² × h = 1 × ${layer.h}`
    });
  });
  const longitudinal = longitudinalJointLength(carriagewayWidth, B);
  lines.push(
    { work: "transverse-joint-cut", description: "Cắt khe co ngang", unit: "m", quantity: 1 / L, formula: `1/L = 1/${L}` },
    { work: "longitudinal-joint-cut", description: "Cắt khe dọc", unit: "m", quantity: longitudinal.value, formula: longitudinal.formula },
    dowelLine(parsed.data, pourLength, pourName, data)
  );
  const codes = new Set<string>();
  for (const line of userLines) {
    if (codes.has(line.work)) throw new CalcError("INVALID_INPUT", `Trùng mã công tác người dùng nhập ${line.work}`, { work: line.work });
    codes.add(line.work);
  }
  return [...lines, ...userLines];
}

/**
 * Thanh truyền lực trên 1 m² (kg). Khe co có thanh (bắt buộc Điều 6.2.3 hoặc kỹ sư chọn `joints.dowels`): mỗi tấm B × L một khe.
 * Khe co không có thanh: chỉ khe ngừng thi công, đặt tại khe co và phải có thanh (Điều 6.2.2), 1 khe / dải rộng B / ngày.
 * Kích thước theo dòng Bảng 6 của `designJoints` (theo h_tk): đường kính cận dưới, chiều dài tối thiểu (nhận định U-15).
 */
function dowelLine(input: PavementInput, pourLength: number, pourName: string, data: Tccs39Data): QuantityLine {
  const { values } = designJoints(input, data);
  const { dowel, contractionCutDepth } = values;
  const { B, L } = input;
  const perJoint = dowelsPerJoint(B, dowel.maxSpacingMm, dowel.edgeDistanceMm.max);
  const d = dowel.diameterMm.min / 1000;
  const length = dowel.minLengthMm / 1000;
  const rho = coefficient(data, "steelDensity").value;
  const barMass = (Math.PI / 4) * d * d * length * rho;
  // Khe ngừng thi công có thanh truyền lực khi data ghi bắt buộc (Điều 6.2.2, Hình 7).
  const atConstruction = values.constructionJoint.dowelRequired === "required";
  if (!contractionCutDepth.withDowel && !atConstruction) {
    return { work: "dowel-bars", description: "Thép thanh truyền lực", unit: "kg", quantity: 0, formula: "khe co không có thanh, khe ngừng thi công không bắt buộc thanh" };
  }
  const spacing = contractionCutDepth.withDowel ? L : pourLength;
  const where = contractionCutDepth.withDowel
    ? `khe co có thanh truyền lực, 1 khe / tấm: n/(B·L) = n/(${B}·${L})`
    : `chỉ khe ngừng thi công (Điều 6.2.2), 1 khe / dải / ngày: n/(B·L_đổ) = n/(${B}·${pourLength}), ${pourName}`;
  return {
    work: "dowel-bars",
    description: `Thép thanh truyền lực Ø${dowel.diameterMm.min}, dài ${dowel.minLengthMm} mm (Bảng 6, dòng h = ${dowel.tableRowHMm} mm)`,
    unit: "kg",
    quantity: (perJoint.value * barMass) / (B * spacing),
    formula: `n = ${perJoint.formula}; m_thanh = π·d²/4·ℓ·ρ = π·${d}²/4·${length}·${rho}; ${where}`
  };
}
