import { describe, expect, it } from "vitest";
import { evaluateField } from "../src/field-state.js";
import { formatThousandsInput } from "../src/number.js";

describe("evaluateField: trạng thái ô nhập số", () => {
  it("chưa nhập: không lỗi nếu không bắt buộc, lỗi nếu bắt buộc", () => {
    expect(evaluateField("", {})).toEqual({ value: null, level: "ok", empty: true });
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

  it("30,000 (dán từ Excel kiểu Mỹ) cũng được nhắc cách hiểu", () => {
    expect(evaluateField("30,000", {})).toMatchObject({ value: 30, note: "Hiểu là 30 (dấu phẩy là dấu thập phân)" });
  });

  it("thông báo khoảng không phân nhóm hàng nghìn (gõ lại đúng số trong thông báo)", () => {
    expect(evaluateField("1", { range: { min: 30000 } }).message).toBe("Ngoài khoảng cho phép ≥ 30000");
  });

  it("hệ số không phải lũy thừa 10: chia trực tiếp, không sai số do nghịch đảo", () => {
    expect(evaluateField("0,3", { factor: 1 / 3 }).value).toBe(0.3 / (1 / 3));
  });

  it("hệ số không dương: lỗi lập trình", () => {
    expect(() => evaluateField("1", { factor: 0 })).toThrow(RangeError);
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

describe("ô trống", () => {
  it("đánh dấu empty để nơi gọi ghi null (còn thiếu) thay vì giữ số cũ", () => {
    expect(evaluateField("", { required: true })).toEqual({ value: null, level: "error", message: "Chưa nhập giá trị", empty: true });
    expect(evaluateField("  ", {})).toEqual({ value: null, level: "ok", empty: true });
    expect(evaluateField("4a", { required: true }).empty).toBeUndefined();
  });
});

describe("ô đọc nhóm hàng nghìn (đơn giá, lưu lượng xe)", () => {
  const rules = { thousands: true };
  it("170.000 và 170,000 là 170000", () => {
    expect(evaluateField("170.000", rules)).toEqual({ value: 170000, level: "ok" });
    expect(evaluateField("170,000", rules).value).toBe(170000);
    expect(evaluateField("2.285.556", rules).value).toBe(2285556);
  });
  it("số thập phân khác vẫn đọc như thường", () => {
    expect(evaluateField("0,125", rules).value).toBe(0.125);
    expect(evaluateField("12,5", rules).value).toBe(12.5);
    expect(evaluateField("1,2340", rules).value).toBe(1.234);
  });
  it.each([
    [170000, "170.000"],
    [2285556, "2.285.556"],
    [1234.567, "1.234,567"],
    [1.234, "1,2340"],
    [0.125, "0,125"],
    [300, "300"],
    [0, "0"]
  ])("rời ô: %d hiện %s và đọc lại đúng", (value, text) => {
    expect(formatThousandsInput(value)).toBe(text);
    expect(evaluateField(text, rules).value).toBe(value);
  });
});
