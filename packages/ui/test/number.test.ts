import { describe, expect, it } from "vitest";
import { formatInput, formatNumber, parseNumber, scaleBy, unscaleBy } from "../src/number.js";

describe("parseNumber: nhận cả dấu phẩy thập phân kiểu Việt Nam và dấu chấm kiểu quốc tế", () => {
  it.each([
    ["0,25", 0.25],
    ["0.25", 0.25],
    [" 4,5 ", 4.5],
    ["-1,5", -1.5],
    ["\u22121,5", -1.5],
    ["+2", 2],
    ["30000", 30000],
    ["30 000", 30000],
    ["30\u00a0000", 30000],
    ["1 234,5", 1234.5],
    ["1.234,5", 1234.5],
    ["1,234.5", 1234.5],
    ["30.000.000", 30000000],
    ["1e-5", 0.00001],
    ["1,1e-5", 0.000011],
    ["1,1E-5", 0.000011],
    [",5", 0.5],
    ["5,", 5]
  ])("%j → %d", (text, expected) => {
    const r = parseNumber(text);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toBe(expected);
  });

  it("một dấu chấm duy nhất là dấu thập phân (30.000 → 30), không đoán là hàng nghìn", () => {
    const r = parseNumber("30.000");
    expect(r).toEqual({ ok: true, value: 30 });
  });

  it.each(["1 5", "12 34", "1 234 5", ""," ", "abc", "1,2,3", "1..2", "1,2.3,4", "--1", "1e", "0x10", "Infinity", "NaN", "1 2,5 x"])(
    "%j là chuỗi không hợp lệ",
    (text) => {
      const r = parseNumber(text);
      expect(r.ok).toBe(false);
    }
  );

  it("chuỗi rỗng báo lỗi 'empty' để form phân biệt chưa nhập với nhập sai", () => {
    expect(parseNumber("  ")).toEqual({ ok: false, reason: "empty" });
    expect(parseNumber("abc")).toEqual({ ok: false, reason: "invalid" });
  });
});

describe("formatNumber: hiển thị thống nhất kiểu Việt Nam", () => {
  it("dấu phẩy thập phân, dấu chấm hàng nghìn", () => {
    expect(formatNumber(1234.5, { maximumFractionDigits: 2 })).toBe("1.234,5");
    expect(formatNumber(0.25)).toBe("0,25");
  });

  it("không làm thay đổi giá trị gốc: chỉ định dạng chuỗi hiển thị", () => {
    const x = 0.123456789;
    expect(formatNumber(x, { maximumFractionDigits: 3 })).toBe("0,123");
    expect(x).toBe(0.123456789);
  });

  it("dấu trừ dùng ký tự − (U+2212)", () => {
    expect(formatNumber(-1.5)).toBe("\u22121,5");
  });

  it("phần trăm", () => {
    expect(formatNumber(0.979, { style: "percent", maximumFractionDigits: 1 })).toBe("97,9%");
  });

  it("NaN/Infinity hiển thị gạch ngang", () => {
    expect(formatNumber(Number.NaN)).toBe("—");
    expect(formatNumber(Number.POSITIVE_INFINITY)).toBe("—");
  });

  it("formatInput không phân nhóm hàng nghìn, nên parse(formatInput(x)) trả lại đúng x", () => {
    expect(formatInput(30000)).toBe("30000");
    for (const x of [0.25, 1234.5, -0.001, 30000, 4.5, 0.000011, 1 / 3]) {
      const r = parseNumber(formatInput(x));
      expect(r.ok && r.value).toBe(x);
    }
  });

  it("chuỗi hiển thị có phân nhóm (30.000) không dùng làm giá trị ô nhập: đọc lại ra 30", () => {
    expect(formatNumber(30000)).toBe("30.000");
    expect(parseNumber(formatNumber(30000))).toEqual({ ok: true, value: 30 });
  });
});

describe("scaleBy: quy đổi đơn vị không sinh sai số dấu phẩy động", () => {
  it("lũy thừa 10 dịch dấu thập phân", () => {
    expect(0.29 * 100).not.toBe(29);
    expect(scaleBy(0.29, 100)).toBe(29);
    expect(scaleBy(29, 0.01)).toBe(0.29);
    expect(scaleBy(0.000011, 1e6)).toBe(11);
    expect(scaleBy(0, 100)).toBe(0);
    expect(scaleBy(-1.5, 10)).toBe(-15);
  });

  it("unscaleBy là phép ngược", () => {
    expect(unscaleBy(29, 100)).toBe(0.29);
    expect(unscaleBy(0.29, 0.01)).toBe(29);
    expect(unscaleBy(1, 1 / 3)).toBe(1 / (1 / 3));
  });

  it("hệ số khác lũy thừa 10 nhân thường", () => {
    expect(scaleBy(2, 2.5)).toBe(5);
  });
});
