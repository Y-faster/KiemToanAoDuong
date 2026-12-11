import type { ConstructiveValues, JointValues } from "../../src/index.js";

/*
 * Dựng lại chuỗi hiển thị của bảng tính (Mục VII, VIII) từ kết quả có cấu trúc của lõi, chỉ để đối chiếu golden.
 * Lõi không trả chuỗi số (CLAUDE.md); chuỗi hiển thị thuộc UI.
 */

const BASE_LABEL = {
  "lean-concrete": "Bê tông nghèo / BT đầm lăn",
  "cement-treated": "CPĐD gia cố XM",
  asphalt: "BTN / đá dăm trộn nhựa",
  granular: "CPĐD"
} as const;

const cm = (m: number): number => Math.round(m * 100);
const dia = (d: { min: number; max: number }): string => (d.min === d.max ? `Ø${d.min}` : `Ø${d.min}–${d.max}`);

export function constructiveText(v: ConstructiveValues): Record<string, string | number> {
  const ref = v.hcReference;
  const baseList = v.baseRequired.map((b) => BASE_LABEL[b]);
  return {
    gammaRRange: `${v.gammaRRange.min.toFixed(2)} - ${v.gammaRRange.max.toFixed(2)}`,
    frMin: v.frMin,
    baseRequired: v.baseRequired.length === 1 && v.baseRequired[0] === "granular" ? "CPĐD hoặc loại tốt hơn" : baseList.join(" hoặc "),
    hcReference: ref === null ? "Không quy định" : ref.max === null ? `≥ ${cm(ref.min)} cm` : `${cm(ref.min)} – ${cm(ref.max)} cm`,
    constructiveConclusion:
      (v.failCount === 0 ? "ĐẠT CÁC YÊU CẦU CẤU TẠO" : `KHÔNG ĐẠT - ${v.failCount} YÊU CẦU CẤU TẠO CHƯA THỎA`) +
      (v.warningCount > 0 ? ` (${v.warningCount} CẢNH BÁO)` : "")
  };
}

export function jointsText(v: JointValues): Record<string, string | number> {
  const c = v.contractionCutDepth;
  const l = v.longitudinalCutDepth;
  return {
    hJointMm: v.hJointMm,
    dowelRequired: v.dowelRequired,
    dowel: `${dia(v.dowel.diameterMm)} × ${v.dowel.minLengthMm} @ ${v.dowel.maxSpacingMm}`,
    tieBar: `Ø${v.tieBar.diameterMm} × ${v.tieBar.lengthMm} @ ${v.tieBar.spacingMm}`,
    contractionCutDepth: `${Math.round(c.minMm)} – ${Math.round(c.maxMm)} ${c.withDowel ? "(1/4–1/3 h)" : "(1/5–1/4 h)"}`,
    longitudinalCutDepth: `${Math.round(l.depthMm)} ${l.ratio < 0.35 ? "(1/3 h)" : "(2/5 h)"}`,
    outerSlabWidth: v.outerSlabWidth,
    expansionJoint: `Rộng ${v.expansionJoint.widthMm.min}–${v.expansionJoint.widthMm.max} mm; cách nhau ≥ ${v.expansionJoint.minSpacingM.min.toFixed(0)} m`
  };
}
