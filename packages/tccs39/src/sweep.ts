import { CalcError } from "@kiemtoan/pave-common";
import { checkRigidPavement, type Dk3Verdict } from "./check.js";
import type { Verdict } from "./checks.js";
import { coefficient, loadTccs39Data, type Tccs39Data } from "./data.js";
import type { PavementInput } from "./input.js";
import { fatigueFactor } from "./model83.js";

/** Một dòng quét h_c, khóa như cột của golden G5 (sheet Toi Uu h_c). */
export type SweepRow = {
  hc: number;
  Dc: number;
  r: number;
  kn: number;
  rBeta: number;
  zeta: number;
  sigmaPs: number;
  sigmaPr: number;
  sigmaPm: number;
  sigmaPmax: number;
  CL: number;
  BL: number;
  sigmaTmax: number;
  kt: number;
  sigmaTr: number;
  dk1Ratio: number;
  dk2Ratio: number;
  dk3Ratio: number | null;
  dk3: Dk3Verdict;
  /** max(ĐK1, ĐK2, ĐK3 nếu có). */
  maxRatio: number;
  result: Verdict;
};

export interface SweepResult {
  rows: SweepRow[];
  /** h_c nhỏ nhất trong lưới mà mọi h_c lớn hơn hoặc bằng nó đều đạt; null nếu không có. */
  hcMin: number | null;
  /** h_tk = h_c,min + dự phòng mài mòn (Điều 4.1.2); null nếu không có h_c,min. */
  hDesignFromMin: number | null;
  /** k_f của móng với λ = 0,065 (BT 16), hiển thị như sheet Toi Uu h_c. */
  kfBase: number;
}

/**
 * Quét h_c trên cùng bộ đầu vào (sheet Toi Uu h_c, golden G5). Mỗi dòng là một lần checkRigidPavement đầy đủ.
 */
export function sweepThickness(
  input: PavementInput,
  hcValues: readonly number[],
  data: Tccs39Data = loadTccs39Data()
): SweepResult {
  if (hcValues.length === 0) throw new CalcError("INVALID_INPUT", "Danh sách h_c rỗng");
  const sorted = [...hcValues].sort((a, b) => a - b);
  const rows = sorted.map((hc): SweepRow => {
    const v = checkRigidPavement({ ...input, slab: { ...input.slab, hc } }, data).values;
    const maxRatio = Math.max(v.dk1Ratio, v.dk2Ratio, v.dk3Ratio ?? Number.NEGATIVE_INFINITY);
    return {
      hc,
      Dc: v.Dc,
      r: v.r,
      kn: v.kn,
      rBeta: v.rBeta,
      zeta: v.zeta,
      sigmaPs: v.sigmaPs,
      sigmaPr: v.sigmaPr,
      sigmaPm: v.sigmaPm,
      sigmaPmax: v.sigmaPmax,
      CL: v.CL,
      BL: v.BL,
      sigmaTmax: v.sigmaTmax,
      kt: v.kt,
      sigmaTr: v.sigmaTr,
      dk1Ratio: v.dk1Ratio,
      dk2Ratio: v.dk2Ratio,
      dk3Ratio: v.dk3Ratio,
      dk3: v.dk3,
      maxRatio,
      result: v.strengthOk
    };
  });
  let hcMin: number | null = null;
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    if (row === undefined || row.result !== "pass") break;
    hcMin = row.hc;
  }
  const hDesignFromMin = hcMin === null ? null : hcMin + coefficient(data, "abrasionAllowance").value;
  const kfBase = fatigueFactor(input.Ne, coefficient(data, "lambda").cases["lean-concrete-base"]);
  return { rows, hcMin, hDesignFromMin, kfBase };
}
