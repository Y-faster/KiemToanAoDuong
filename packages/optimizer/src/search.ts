import { CalcError, compareClose } from "@kiemtoan/pave-common";

/*
 * Tìm phương án rẻ nhất trên một danh sách hữu hạn (docs/plan.md, KB5). Không biết gì về tiêu chuẩn: nơi gọi đưa hàm đánh giá
 * trả đạt/không đạt (kết luận của lõi), tỷ lệ sử dụng lớn nhất và chi phí. Dùng lại cho TCCS 38.
 */

export interface Assessment {
  /** Đạt mọi ràng buộc cứng (cường độ và cấu tạo) theo kết luận của lõi tiêu chuẩn. */
  feasible: boolean;
  /** Tỷ lệ sử dụng lớn nhất của các điều kiện giới hạn. */
  ratio: number;
  /** Đạt nhưng người dùng chọn không xét (ngoài khoảng khuyến nghị, khó thi công…): không xếp hạng. */
  excluded?: boolean;
  /** Chi phí trực tiếp /m²; null khi thiếu đơn giá – phương án đó không được xếp hạng. */
  cost: number | null;
}

/**
 * accepted: đạt, trong ngưỡng tỷ lệ, có chi phí · over-limit: đạt nhưng vượt ngưỡng tỷ lệ người dùng đặt ·
 * excluded: đạt nhưng bị loại theo lựa chọn của người dùng · infeasible: không đạt · unpriced: đạt, trong ngưỡng nhưng thiếu đơn giá · error: lõi không tính được.
 */
export type CandidateStatus = "accepted" | "excluded" | "over-limit" | "infeasible" | "unpriced" | "error";

export interface Evaluated<C, A extends Assessment> {
  /** Vị trí trong danh sách đầu vào. */
  index: number;
  candidate: C;
  status: CandidateStatus;
  /** null khi status = "error". */
  assessment: A | null;
  error: string | null;
}

export interface SearchOptions {
  /** Ngưỡng tỷ lệ sử dụng tối đa (biên an toàn người dùng chọn); bỏ trống: chỉ cần lõi kết luận đạt. */
  maxRatio?: number;
}

export interface SearchResult<C, A extends Assessment> {
  /** Theo thứ tự đầu vào. */
  evaluated: Array<Evaluated<C, A>>;
  /** Vị trí các phương án accepted, chi phí tăng dần; bằng chi phí thì tỷ lệ sử dụng nhỏ hơn đứng trước. */
  ranked: number[];
  /** Vị trí các phương án accepted trên đường Pareto (chi phí – tỷ lệ sử dụng), chi phí tăng dần. */
  pareto: number[];
  counts: Record<CandidateStatus, number>;
}

function statusOf(a: Assessment, maxRatio: number | undefined): CandidateStatus {
  if (!a.feasible) return "infeasible";
  if (a.excluded === true) return "excluded";
  if (maxRatio !== undefined && a.ratio > maxRatio && !compareClose(a.ratio, maxRatio, { rel: 1e-9 }).ok) return "over-limit";
  return a.cost === null ? "unpriced" : "accepted";
}

export function search<C, A extends Assessment>(candidates: readonly C[], evaluate: (candidate: C) => A, options: SearchOptions = {}): SearchResult<C, A> {
  const { maxRatio } = options;
  if (maxRatio !== undefined && !(maxRatio > 0)) throw new CalcError("INVALID_INPUT", "Ngưỡng tỷ lệ sử dụng phải > 0", { maxRatio });
  const counts: Record<CandidateStatus, number> = { accepted: 0, excluded: 0, "over-limit": 0, infeasible: 0, unpriced: 0, error: 0 };
  const points: Point[] = [];
  const evaluated = candidates.map((candidate, index): Evaluated<C, A> => {
    let assessment: A;
    try {
      assessment = evaluate(candidate);
    } catch (e) {
      // Chỉ lỗi nghiệp vụ của lõi mới là "không tính được"; lỗi lập trình phải nổi lên.
      if (!(e instanceof CalcError)) throw e;
      counts.error += 1;
      return { index, candidate, status: "error", assessment: null, error: `${e.message} (${e.code})` };
    }
    if (!Number.isFinite(assessment.ratio) || (assessment.cost !== null && !Number.isFinite(assessment.cost))) {
      counts.error += 1;
      return { index, candidate, status: "error", assessment: null, error: "Tỷ lệ sử dụng hoặc chi phí không phải số hữu hạn" };
    }
    const status = statusOf(assessment, maxRatio);
    counts[status] += 1;
    if (status === "accepted" && assessment.cost !== null) points.push({ index, cost: assessment.cost, ratio: assessment.ratio });
    return { index, candidate, status, assessment, error: null };
  });
  return { evaluated, ranked: [...points].sort(byCost).map((p) => p.index), pareto: paretoFront(points), counts };
}

interface Point {
  index: number;
  cost: number;
  ratio: number;
}

/** Khóa so chi phí: bỏ sai số dấu phẩy động để đồng giá thật sự là đồng hạng (compareClose không bắc cầu nên không dùng để sắp xếp). */
const costKey = (p: Point): number => Number(p.cost.toPrecision(12));
const byCost = (a: Point, b: Point): number => costKey(a) - costKey(b) || a.ratio - b.ratio || a.index - b.index;

/** Phương án không bị phương án nào khác vừa rẻ hơn (hoặc bằng) vừa có tỷ lệ sử dụng nhỏ hơn (hoặc bằng) lấn át. */
export function paretoFront(points: readonly Point[]): number[] {
  let best = Number.POSITIVE_INFINITY;
  const out: number[] = [];
  for (const p of [...points].sort(byCost)) {
    if (p.ratio < best) {
      best = p.ratio;
      out.push(p.index);
    }
  }
  return out;
}
