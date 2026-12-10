export interface Tolerance {
  /** Sai số tương đối cho phép, ví dụ 0.001 = 0,1%. */
  rel: number;
  /** Sai số tuyệt đối dùng khi giá trị kỳ vọng bằng hoặc gần 0. */
  abs?: number;
}

export interface CloseResult {
  ok: boolean;
  relError: number;
  absError: number;
}

/** So sánh số thực theo sai số tương đối (không dùng ===). */
export function compareClose(actual: number, expected: number, tol: Tolerance): CloseResult {
  const absError = Math.abs(actual - expected);
  const scale = Math.abs(expected);
  const relError = scale === 0 ? (absError === 0 ? 0 : Number.POSITIVE_INFINITY) : absError / scale;
  const absTol = tol.abs ?? 1e-12;
  const ok = Number.isFinite(actual) && (relError <= tol.rel || absError <= absTol);
  return { ok, relError, absError };
}
