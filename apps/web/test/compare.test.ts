import { describe, expect, it } from "vitest";
import { compareColumns, delta, sensitivityOf } from "../lib/compare";
import { draftFromInput, newAlternative, newPricing, newSegment, type AlternativeDraft } from "../lib/model";
import { g3Expected, g3Input, g3Traffic } from "./g3";

const a = draftFromInput(g3Input, g3Traffic, "PA1", "a");
const b: AlternativeDraft = { ...a, id: "b", name: "PA2", slab: { ...a.slab, hc: 0.26 } };
const segment = { ...newSegment("Đoạn 1", "s"), alternatives: [a, b, newAlternative("trống", "c")] };
const cols = compareColumns(segment, ["b", "a", "c", "đã xóa"], newPricing("2026-12-24"));

describe("so sánh phương án", () => {
  it("giữ thứ tự chọn, bỏ phương án đã xóa; phương án trống không có số", () => {
    expect(cols.map((c) => c.alternative.id)).toEqual(["b", "a", "c"]);
    expect(cols.map((c) => c.verdict)).toEqual(["pass", "pass", "incomplete"]);
    expect(cols[1]?.maxRatio).toBeCloseTo(Number(g3Expected("dk1Ratio")), 3);
    expect(cols[2]).toMatchObject({ maxRatio: null, total: null });
  });
  it("chênh lệch", () => {
    expect(delta(3, 5)).toBe(-2);
    expect(delta(null, 5)).toBeNull();
  });
});

describe("độ nhạy", () => {
  it("G3 ±10%: tăng N_e, P_m hoặc giảm f_r làm tỷ lệ tăng; kết luận lấy từ lõi", () => {
    const col = cols[1];
    if (col === undefined) throw new Error("thiếu cột");
    const rows = sensitivityOf(col, 0.1);
    expect(rows?.map((r) => r.id)).toEqual(["Ne", "Pm", "E0", "slab.fr"]);
    const ratio = (id: string, side: "low" | "high") => {
      const o = rows?.find((r) => r.id === id)?.[side];
      return o?.state === "ok" ? o.ratio : Number.NaN;
    };
    const now = col.maxRatio ?? Number.NaN;
    expect(ratio("Ne", "high")).toBeGreaterThan(now);
    expect(ratio("Pm", "high")).toBeGreaterThanOrEqual(now);
    expect(ratio("slab.fr", "low")).toBeGreaterThan(1);
    expect(rows?.find((r) => r.id === "slab.fr")?.low).toMatchObject({ state: "ok", pass: false });
  });
  it("f_r vượt Bảng 11: phía đó ghi không tính được, không lấy E_c ngoài bảng", () => {
    const top = compareColumns({ ...segment, alternatives: [{ ...a, slab: { ...a.slab, fr: 5.5 } }] }, ["a"], newPricing(""))[0];
    const row = top === undefined ? undefined : sensitivityOf(top, 0.1)?.find((r) => r.id === "slab.fr");
    expect(row?.high.state).toBe("not-evaluated");
    expect(row?.low.state).toBe("ok");
  });
  it("phương án thiếu số liệu: không có độ nhạy", () => expect(cols[2] === undefined ? 0 : sensitivityOf(cols[2], 0.1)).toBeNull());
});
