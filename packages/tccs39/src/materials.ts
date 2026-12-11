import { CalcError, compareClose } from "@kiemtoan/pave-common";
import type { Tccs39Data } from "./data.js";
import type { PavementInput } from "./input.js";

export type TrafficClass = Tccs39Data["trafficClasses"]["records"][number]["key"];
type Aggregate = PavementInput["slab"]["aggregate"];

/**
 * E_c theo f_r (Bảng 11, Điều 9.5). f_r trung gian nội suy tuyến tính – nhận định của bảng tính (U-02).
 * Ngoài khoảng của Bảng 11 thì ném OUT_OF_RANGE, không chặn như bảng tính.
 */
export function concreteModulusFromTable(data: Tccs39Data, fr: number): { Ec: number; interpolated: boolean } {
  const rows = [...data.concreteModulus.records].sort((a, b) => a.frMPa - b.frMPa);
  const first = rows[0];
  const last = rows[rows.length - 1];
  if (first === undefined || last === undefined || fr < first.frMPa || fr > last.frMPa) {
    throw new CalcError("OUT_OF_RANGE", "f_r ngoài khoảng Bảng 11, không tra được E_c", {
      fr,
      min: first?.frMPa,
      max: last?.frMPa,
      clause: "Bảng 11"
    });
  }
  const onColumn = rows.find((row) => compareClose(fr, row.frMPa, { rel: 1e-9 }).ok);
  if (onColumn !== undefined) return { Ec: onColumn.EcMPa, interpolated: false };
  const hiIndex = rows.findIndex((row) => row.frMPa > fr);
  const lo = rows[hiIndex - 1];
  const hi = rows[hiIndex];
  if (lo === undefined || hi === undefined) {
    throw new CalcError("MISSING_DATA", "Bảng 11 không có khoảng chứa f_r", { fr, clause: "Bảng 11" });
  }
  const w = (fr - lo.frMPa) / (hi.frMPa - lo.frMPa);
  return { Ec: lo.EcMPa + w * (hi.EcMPa - lo.EcMPa), interpolated: true };
}

/** α_c theo loại cốt liệu (Bảng 10). */
export function thermalExpansion(data: Tccs39Data, aggregate: Aggregate): number {
  const row = data.thermalExpansion.records.find((r) => r.aggregate === aggregate);
  if (row === undefined) {
    throw new CalcError("MISSING_DATA", "Bảng 10 thiếu loại cốt liệu", { aggregate, clause: "Bảng 10" });
  }
  return row.alphaC;
}

/**
 * Quy mô giao thông theo N_e (Bảng 1). Quy ước ranh giới của bảng tính (U-01, nhận định):
 * Nhẹ khi N_e < cận trên của Nhẹ; các cấp trên khép cận trên (N_e = 3·10⁴ là Trung bình, 10⁶ vẫn là Trung bình).
 * Bản ghi xếp tăng dần (data.test kiểm tính liên tục), lấy cấp đầu tiên thỏa cận trên.
 */
export function trafficClassOf(data: Tccs39Data, Ne: number): TrafficClass {
  if (!(Ne > 0)) throw new CalcError("INVALID_INPUT", "N_e phải dương", { Ne });
  for (const row of data.trafficClasses.records) {
    const belowMax = row.NeMax === null || (row.key === "light" ? Ne < row.NeMax : Ne <= row.NeMax);
    if (belowMax) return row.key;
  }
  throw new CalcError("OUT_OF_RANGE", "N_e không thuộc cấp nào của Bảng 1", { Ne, clause: "Bảng 1" });
}
