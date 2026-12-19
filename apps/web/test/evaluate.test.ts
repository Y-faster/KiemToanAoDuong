import { compareClose } from "@kiemtoan/pave-common";
import { describe, expect, it } from "vitest";
import { evaluateAlternative, overallVerdict } from "../lib/evaluate";
import { draftFromInput, newAlternative } from "../lib/model";
import { g3Expected, g3Input, g3Traffic } from "./g3";

const close = (a: number, key: string) => {
  const e = g3Expected(key);
  if (typeof e !== "number") throw new Error(key);
  expect(compareClose(a, e, { rel: 1e-3 }).ok, `${key}: ${a} vs ${e}`).toBe(true);
};

describe("evaluateAlternative: chạy lõi cho một phương án", () => {
  const ev = evaluateAlternative(draftFromInput(g3Input, g3Traffic, "G3"));

  it("G3: ĐK1 97,9%, ĐK2 90,7%, đạt cường độ (sai số 0,1%)", () => {
    if (!ev.strength?.ok) throw new Error("không tính được");
    const v = ev.strength.result.values;
    close(v.dk1Ratio, "dk1Ratio");
    close(v.dk2Ratio, "dk2Ratio");
    close(v.sigmaPr, "sigmaPr");
    close(v.sigmaTr, "sigmaTr");
    expect(v.dk1).toBe("pass");
    expect(v.dk2).toBe("pass");
    expect(v.dk3).toBe("not-required");
    expect(v.strengthOk).toBe("pass");
  });

  it("G3: đạt cấu tạo; kết luận chung đạt", () => {
    expect(ev.constructive?.ok && ev.constructive.result.values.constructiveOk).toBe("pass");
    expect(overallVerdict(ev)).toBe("pass");
  });

  it("chưa nhập chiều rộng vệt rải: khe dọc giả chưa đánh giá kèm cảnh báo PAVING-WIDTH", () => {
    expect(ev.joints?.ok && ev.joints.result.values.longitudinalFalseJoint.status).toBe("not-evaluated");
    expect(ev.warnings.map((w) => w.code)).toContain("PAVING-WIDTH");
    const withPaving = evaluateAlternative({ ...draftFromInput(g3Input, g3Traffic, "G3"), pavingWidth: 3.5 });
    expect(withPaving.warnings.map((w) => w.code)).not.toContain("PAVING-WIDTH");
    expect(withPaving.joints?.ok && withPaving.joints.result.values.longitudinalFalseJoint.status).toBe("not-required");
  });

  it("cảnh báo không lặp khi ba phần của lõi cùng ghi", () => {
    const keys = ev.warnings.map((w) => `${w.code}|${w.message}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("thiếu dữ liệu: không chạy lõi, kết luận chưa đủ dữ liệu", () => {
    const empty = evaluateAlternative(newAlternative("PA"));
    expect(empty.strength).toBeNull();
    expect(overallVerdict(empty)).toBe("incomplete");
  });

  it("lõi ném CalcError: giữ mã lỗi để hiển thị, không làm sập giao diện", () => {
    // f_r ngoài Bảng 11 khi không có E_c thí nghiệm → lõi báo lỗi.
    const d = draftFromInput(g3Input, g3Traffic, "G3");
    const bad = evaluateAlternative({ ...d, slab: { ...d.slab, fr: 50 } });
    expect(bad.strength).toMatchObject({ ok: false, code: "OUT_OF_RANGE" });
    expect(overallVerdict(bad)).toBe("error");
  });

  it("không đạt cường độ: kết luận chung không đạt dù chưa có số liệu cấu tạo", () => {
    const d = draftFromInput(g3Input, { ...g3Traffic }, "G3");
    const weak = evaluateAlternative({ ...d, slab: { ...d.slab, hc: 0.2 }, eta: null });
    expect(weak.strength?.ok && weak.strength.result.values.strengthOk).toBe("fail");
    expect(overallVerdict(weak)).toBe("fail");
  });
});
