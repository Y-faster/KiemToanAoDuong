import { CalcError } from "@kiemtoan/pave-common";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { gridAxis, gridProduct, search, sensitivity, stressTest, type Assessment } from "../src/index.js";

const a = (cost: number | null, ratio: number, feasible = true): Assessment => ({ cost, ratio, feasible });
const run = (items: Assessment[], maxRatio?: number) => search(items, (x) => x, maxRatio === undefined ? {} : { maxRatio });

describe("lưới phương án", () => {
  it("giá trị thập phân sạch, gồm cận trên", () => {
    expect(gridAxis(0.2, 0.25, 0.01)).toEqual([0.2, 0.21, 0.22, 0.23, 0.24, 0.25]);
    expect(gridAxis(0.18, 0.35, 0.01)).toHaveLength(18);
  });
  it("khoảng không chia hết: không vượt cận trên; một giá trị khi từ = đến", () => {
    expect(gridAxis(0.15, 0.2, 0.02)).toEqual([0.15, 0.17, 0.19]);
    expect(gridAxis(0.15, 0.15, 0.01)).toEqual([0.15]);
  });
  it.each([
    [0.3, 0.2, 0.01],
    [0.2, 0.3, 0],
    [0.2, 0.3, Number.NaN],
    [0.2, 0.3, 1e-6]
  ])("từ chối khoảng %d–%d bước %d", (from, to, step) => expect(() => gridAxis(from, to, step)).toThrow(CalcError));
  it("tích các trục", () => {
    const g = gridProduct({ x: [1, 2], y: [3, 4, 5] }, ["x", "y"]);
    expect(g.map((m) => [m.get("x"), m.get("y")])).toEqual([[1, 3], [1, 4], [1, 5], [2, 3], [2, 4], [2, 5]]);
  });
});

describe("tìm phương án", () => {
  it("xếp theo chi phí, bằng nhau thì tỷ lệ nhỏ hơn trước; phân loại phương án bị loại", () => {
    const r = run([a(300, 0.7), a(200, 0.9), a(200, 0.8), a(100, 1.1, false), a(150, 0.97), a(null, 0.5)], 0.95);
    expect(r.ranked).toEqual([2, 1, 0]);
    expect(r.counts).toEqual({ accepted: 3, excluded: 0, "over-limit": 1, infeasible: 1, unpriced: 1, error: 0 });
    expect(r.pareto).toEqual([2, 0]);
  });
  it("phương án đạt bị người dùng loại: không xếp hạng, không vào Pareto; không đạt vẫn ghi không đạt", () => {
    const r = run([{ ...a(1, 0.5), excluded: true }, { ...a(1, 1.2, false), excluded: true }, a(2, 0.6)]);
    expect(r.evaluated.map((e) => e.status)).toEqual(["excluded", "infeasible", "accepted"]);
    expect([r.ranked, r.pareto]).toEqual([[2], [2]]);
    // Bị loại theo lựa chọn được ghi trước vượt ngưỡng và thiếu giá.
    const both = run([{ ...a(1, 0.95), excluded: true }, { ...a(1, 0.5), cost: null, excluded: true }], 0.9);
    expect(both.evaluated.map((e) => e.status)).toEqual(["excluded", "excluded"]);
  });
  it("đồng giá sai khác ở mức dấu phẩy động vẫn là đồng hạng", () => {
    const r = run([a(0.3, 0.9), a(0.1 + 0.2, 0.7)]);
    expect(r.ranked).toEqual([1, 0]);
    expect(r.pareto).toEqual([1]);
  });
  it("tỷ lệ đúng bằng ngưỡng thì nhận", () => expect(run([a(1, 0.1 + 0.2)], 0.3).counts.accepted).toBe(1));
  it("không đặt ngưỡng: kết luận của lõi quyết định, không so tỷ lệ với 1", () => expect(run([a(1, 1.0000001)]).counts.accepted).toBe(1));
  it("CalcError thành trạng thái error; lỗi khác nổi lên; số không hữu hạn không được xếp hạng", () => {
    const fail = (e: Error) => search([1], (): Assessment => { throw e; });
    expect(fail(new CalcError("OUT_OF_RANGE", "ngoài bảng")).evaluated[0]).toMatchObject({ status: "error", error: "ngoài bảng (OUT_OF_RANGE)" });
    expect(() => fail(new TypeError("lỗi lập trình"))).toThrow(TypeError);
    expect(run([a(1, Number.NaN), a(Number.POSITIVE_INFINITY, 0.5)]).counts.error).toBe(2);
  });
  it("ngưỡng phải dương", () => expect(() => run([], 0)).toThrow(CalcError));

  it("đường Pareto: không phương án nào trên đường bị lấn át, mọi phương án ngoài đường đều bị lấn át", () => {
    const point = fc.record({ cost: fc.integer({ min: 1, max: 20 }), ratio: fc.integer({ min: 1, max: 20 }).map((x) => x / 20) });
    fc.assert(
      fc.property(fc.array(point, { maxLength: 40 }), (ps) => {
        const front = new Set(run(ps.map((p) => a(p.cost, p.ratio))).pareto);
        ps.forEach((p, i) => {
          const strictly = ps.some((q) => q.cost <= p.cost && q.ratio <= p.ratio && (q.cost < p.cost || q.ratio < p.ratio));
          const twin = ps.some((q, j) => j !== i && front.has(j) && q.cost === p.cost && q.ratio === p.ratio);
          expect(front.has(i)).toBe(!strictly && !twin);
        });
      })
    );
  });
});

describe("bền vững và độ nhạy", () => {
  const check = (x: number) => {
    if (x > 100) throw new CalcError("OUT_OF_RANGE", "ngoài bảng");
    return { pass: x <= 10, ratio: x / 10 };
  };
  const plus = (id: string, d: number) => ({ id, apply: (x: number) => ({ ok: true as const, candidate: x + d }) });
  const missing = { id: "P_m", apply: () => ({ ok: false as const, reason: "chưa nhập" }) };
  it("bền vững khi đạt mọi tình huống, nhạy cảm khi có tình huống không đạt, còn lại là chưa xét đủ", () => {
    expect(stressTest(5, [plus("a", 1), plus("b", 2)], check).verdict).toBe("robust");
    expect(stressTest(9, [plus("a", 1), plus("b", 2)], check).verdict).toBe("sensitive");
    expect(stressTest(9, [missing, plus("b", 2)], check).verdict).toBe("sensitive");
    expect(stressTest(5, [missing, plus("b", 2)], check).verdict).toBe("not-evaluated");
    expect(stressTest(5, [plus("a", 200)], check).verdict).toBe("not-evaluated");
    expect(stressTest(5, [], check).verdict).toBe("not-evaluated");
  });
  it("độ nhạy hai phía, phía không tính được có lý do", () => {
    const p = { id: "x", scale: (x: number, f: number) => x * f };
    expect(sensitivity(10, [p], 0.1, check)).toEqual([{ id: "x", low: { state: "ok", pass: true, ratio: 0.9 }, high: { state: "ok", pass: false, ratio: 1.1 } }]);
    expect(sensitivity(95, [p], 0.1, check)[0]?.high).toEqual({ state: "not-evaluated", reason: "ngoài bảng" });
    expect(() => sensitivity(10, [p], 0, check)).toThrow(CalcError);
  });
});
