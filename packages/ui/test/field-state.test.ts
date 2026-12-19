import { describe, expect, it } from "vitest";
import { evaluateField } from "../src/field-state.js";

describe("evaluateField: trạng thái ô nhập số", () => {
  it("chưa nhập: không lỗi nếu không bắt buộc, lỗi nếu bắt buộc", () => {
    expect(evaluateField("", {})).toEqual({ value: null, level: "ok" });
    expect(evaluateField("", { required: true })).toMatchObject({ value: null, level: "error", message: "Chưa nhập giá trị" });
  });

  it("gõ sai: lỗi, không có giá trị", () => {
    expect(evaluateField("1,2,3", {})).toMatchObject({ value: null, level: "error", message: "Không đọc được số" });
  });

  it("ngoài khoảng tiêu chuẩn: lỗi nhưng vẫn giữ giá trị để hiển thị", () => {
    const r = evaluateField("0,15", { range: { min: 0.18, max: 0.35 } });
    expect(r.value).toBe(0.15);
    expect(r.level).toBe("error");
    expect(r.message).toContain("0,18");
  });

  it("ngoài khoảng khuyến nghị: cảnh báo vàng", () => {
    const r = evaluateField("0,36", { range: { min: 0.1, max: 1 }, advisory: { max: 0.35 } });
    expect(r.level).toBe("warn");
    expect(r.value).toBe(0.36);
  });

  it("biên khoảng tính là trong khoảng", () => {
    expect(evaluateField("0,18", { range: { min: 0.18, max: 0.35 } }).level).toBe("ok");
    expect(evaluateField("0,35", { range: { min: 0.18, max: 0.35 } }).level).toBe("ok");
  });

  it("một dấu chấm và đúng 3 chữ số sau: nhắc cách hiểu (30.000 → 30)", () => {
    const r = evaluateField("30.000", {});
    expect(r.value).toBe(30);
    expect(r.level).toBe("ok");
    expect(r.note).toBe("Hiểu là 30 (dấu chấm là dấu thập phân)");
  });

  it("hệ số hiển thị: ô nhập theo °C/cm, giá trị nội bộ °C/m", () => {
    expect(evaluateField("0,86", { factor: 0.01 }).value).toBe(86);
    expect(evaluateField("0,29", { factor: 0.01 }).value).toBe(29);
  });

  it("khoảng so trên giá trị nội bộ (sau quy đổi)", () => {
    const r = evaluateField("0,86", { factor: 0.01, range: { min: 90 } });
    expect(r.level).toBe("error");
    expect(r.message).toContain("0,9");
  });
});
