import { CalcError, type CalcWarning } from "@kiemtoan/pave-common";
import {
  checkConstructive,
  checkRigidPavement,
  designJoints,
  type ConstructiveResult,
  type JointResult,
  type PavementResult,
  type Tccs39Data
} from "@kiemtoan/tccs39";
import { buildInput, type BuildResult } from "./build-input";
import type { ResolvedAlternative } from "./model";

/*
 * Chạy lõi cho một phương án: cường độ (ĐK1–3), cấu tạo, khe nối. Kết luận đạt/không đạt lấy nguyên từ lõi;
 * giao diện không tự so tỷ lệ (CLAUDE.md, mục Giao diện).
 */

export type Outcome<T> = { ok: true; result: T } | { ok: false; code: string; message: string };

export interface Evaluation {
  build: BuildResult;
  strength: Outcome<PavementResult> | null;
  /** null khi chưa đủ số liệu giao thông cho kiểm tra cấu tạo. */
  constructive: Outcome<ConstructiveResult> | null;
  joints: Outcome<JointResult> | null;
  /** Cảnh báo của cả ba phần, bỏ trùng theo mã + nội dung, giữ thứ tự xuất hiện. */
  warnings: CalcWarning[];
}

export function run<T>(f: () => T): Outcome<T> {
  try {
    return { ok: true, result: f() };
  } catch (e) {
    if (e instanceof CalcError) return { ok: false, code: e.code, message: e.message };
    return { ok: false, code: "UNEXPECTED", message: e instanceof Error ? e.message : String(e) };
  }
}

/** `upstream`: cảnh báo của phần tính trước đó (quy đổi N_e, đo võng của đoạn), đứng đầu danh sách cảnh báo. */
export function evaluateAlternative(draft: ResolvedAlternative, data?: Tccs39Data, upstream: readonly CalcWarning[] = []): Evaluation {
  const build = buildInput(draft);
  if (!build.ok) return { build, strength: null, constructive: null, joints: null, warnings: [] };
  const strength = run(() => checkRigidPavement(build.input, data));
  const traffic = build.traffic;
  const constructive = traffic === null ? null : run(() => checkConstructive(build.input, traffic, data));
  const joints = run(() => designJoints(build.input, data));

  const seen = new Set<string>();
  const warnings: CalcWarning[] = [];
  const sources = [strength, constructive, joints].map((o) => (o !== null && o.ok ? o.result.warnings : []));
  for (const list of [upstream, ...sources]) {
    for (const w of list) {
      const key = `${w.code}\u0000${w.message}`;
      if (seen.has(key)) continue;
      seen.add(key);
      warnings.push(w);
    }
  }
  return { build, strength, constructive, joints, warnings };
}

export type OverallVerdict = "pass" | "fail" | "incomplete" | "error";

/**
 * Kết luận chung của phương án: đạt khi lõi kết luận đạt cường độ và đạt cấu tạo.
 * "incomplete" khi chưa đủ dữ liệu cho một trong hai phần.
 */
export function overallVerdict(ev: Evaluation): OverallVerdict {
  if (!ev.build.ok) return ev.build.issues.length > 0 ? "error" : "incomplete";
  if (ev.strength === null || !ev.strength.ok) return "error";
  if (ev.constructive !== null && !ev.constructive.ok) return "error";
  if (ev.strength.result.values.strengthOk === "fail") return "fail";
  if (ev.constructive === null) return "incomplete";
  return ev.constructive.result.values.constructiveOk === "pass" ? "pass" : "fail";
}
