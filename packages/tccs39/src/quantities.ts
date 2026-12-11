import { CalcError, type QuantityLine } from "@kiemtoan/pave-common";
import { loadTccs39Data, type Tccs39Data } from "./data.js";
import { pavementInputSchema, type PavementInput } from "./input.js";
import { designThickness } from "./joints.js";

/*
 * Khối lượng cho 1 m² mặt đường BTXM theo kết cấu (đầu vào của computeCost trong pave-common và của bảng xuất G8).
 * Chỉ là hình học của kết cấu, không có hệ số hao hụt hay định mức (thuộc dự toán G8).
 * Chưa tính: thép thanh truyền lực, thanh liên kết (cần sơ đồ bố trí khe), phần mở rộng móng Điều 5.2.8
 * (phụ thuộc bề rộng phần xe chạy) – để P4/P5.
 */

/**
 * Chiều dày BTXM dùng tính khối lượng. Kỹ sư chốt 11/12/2026: mặc định h_c (chiều dày kiểm toán);
 * h_tk = h_c + 6 mm chỉ khi người dùng chọn.
 */
export type SlabQuantityBasis = "design-thickness" | "calc-thickness";

const BASE_NAME: Record<PavementInput["base"]["type"], string> = {
  granular: "Móng trên cấp phối đá dăm",
  "cement-treated": "Móng trên cấp phối đá dăm gia cố xi măng",
  "lean-concrete": "Móng trên bê tông nghèo / BT đầm lăn",
  asphalt: "Móng trên BTN / đá dăm trộn nhựa"
};

export function rigidQuantities(
  input: PavementInput,
  basis: SlabQuantityBasis = "calc-thickness",
  data: Tccs39Data = loadTccs39Data()
): QuantityLine[] {
  const parsed = pavementInputSchema.safeParse(input);
  if (!parsed.success) throw new CalcError("INVALID_INPUT", "Đầu vào không đúng schema", { issues: parsed.error.issues });
  const { slab, base, subbaseLayers, L, B } = parsed.data;
  const h = basis === "design-thickness" ? designThickness(slab.hc, data) : slab.hc;
  const lines: QuantityLine[] = [
    {
      work: "slab-concrete",
      description: "Bê tông xi măng mặt đường",
      unit: "m3",
      quantity: h,
      formula: basis === "design-thickness" ? `1 m² × h_tk (h_c + 6 mm, Điều 4.1.2) = 1 × ${h}` : `1 m² × h_c = 1 × ${h}`
    }
  ];
  if (base.type !== "granular" && base.asphaltInterlayer) {
    lines.push({ work: "asphalt-interlayer", description: "Lớp BTN cách ly trên móng (Điều 5.2.4, 8.4.5)", unit: "m2", quantity: 1, formula: "1 m²" });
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
  return lines;
}
