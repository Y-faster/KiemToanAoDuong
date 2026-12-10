/**
 * Kiểu số gắn nhãn đơn vị dùng ở biên API của lõi. Đơn vị nội bộ: MPa, m, kN, °C/m.
 * Quy đổi đơn vị nhập (cm, kG/cm², °C/cm) chỉ làm ở UI.
 */
declare const unit: unique symbol;
export type Quantity<U extends string> = number & { readonly [unit]: U };

export type Mpa = Quantity<"MPa">;
export type Meter = Quantity<"m">;
export type Kn = Quantity<"kN">;
export type DegPerMeter = Quantity<"°C/m">;
