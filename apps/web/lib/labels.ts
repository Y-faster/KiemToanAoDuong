import type { PriceSource, PriceStatus, PriceUnit } from "@kiemtoan/pave-common";
import type { TrafficInput } from "@kiemtoan/tccs39";
import type { DeflectionDraft } from "./model";

/* Nhãn tiếng Việt cho các giá trị liệt kê của lõi. Chỉ là chữ hiển thị, không mang số liệu tính toán. */

// Nhãn dùng chung với hồ sơ xuất (packages/report), giữ một nguồn để màn hình và thuyết minh gọi cùng một tên.
export {
  AGGREGATE_LABEL,
  BASE_TYPE_LABEL,
  CHECK_STATUS_TEXT,
  ROAD_CLASS_LABEL,
  SHOULDER_LABEL,
  SUBBASE_MATERIAL_LABEL,
  TRAFFIC_CLASS_LABEL
} from "@kiemtoan/report/labels";

/** Đường dẫn ô nhập → nhãn, dùng cho danh sách thiếu dữ liệu và lỗi schema. */
export const FIELD_LABEL: Record<string, string> = {
  roadClass: "Cấp đường",
  gammaR: "Hệ số độ tin cậy γ_r",
  Ne: "Số trục xe tiêu chuẩn tích lũy N_e",
  designLife: "Thời hạn phục vụ t",
  eta: "Hệ số phân bố ngang η",
  maxAxleLoad: "Trục đơn nặng nhất của phổ trục",
  Pm: "Tải trọng trục nặng nhất P_m",
  Ps: "Tải trọng trục tiêu chuẩn P_s",
  Tg: "Gradient nhiệt độ T_g",
  L: "Chiều dài tấm L",
  B: "Chiều rộng tấm B",
  carriagewayWidth: "Bề rộng phần xe chạy",
  pavingWidth: "Chiều rộng vệt rải",
  shoulder: "Loại lề",
  "slab.hc": "Chiều dày tấm h_c",
  "slab.fr": "Cường độ kéo uốn f_r",
  "slab.EcTest": "E_c thí nghiệm",
  "slab.muC": "Hệ số Poisson μ_c",
  "slab.aggregate": "Loại cốt liệu",
  "base.type": "Loại móng trên",
  "base.hb": "Chiều dày móng trên h_b",
  "base.Eb": "Mô đun đàn hồi móng trên E_b",
  "base.muB": "Hệ số Poisson móng trên μ_b",
  "base.fbr": "Cường độ kéo uốn móng BT nghèo f_br",
  "base.asphaltInterlayer": "Lớp BTN cách ly",
  E0: "Mô đun đàn hồi nền E_0",
  joints: "Khai báo thanh liên kết, thanh truyền lực",
  ADTT: "Lưu lượng xe nặng năm đầu ADTT",
  gr: "Suất tăng trưởng g_r",
  kch: "Hệ số phân chiều k_ch",
  fL: "Hệ số phân phối làn f_L",
  nPer3000: "Số trục đơn bình quân một xe nặng n/3000",
  axleSource: "Cách lấy phổ trục",
  axleSpectrum: "Bảng phổ trục (chưa có nhóm trục nào)",
  vehicleMix: "Bảng thành phần xe (chưa có loại xe nào)",
  traffic: "Bảng quy đổi trục xe của đoạn",
  oldAsphaltSections: "E_t từ bảng đo võng của đoạn (chưa có hoặc còn lỗi, xem màn Đo võng)",
  oldAsphaltEt: "Mô đun E_t của mặt đường nhựa cũ",
  deflection: "Bảng đo võng của đoạn",
  method: "Phương pháp đo",
  loadKN: "Lực đo FWD",
  plateRadius: "Bán kính bản ép FWD",
  axleLoadKN: "Tải trọng trục sau xe đo",
  contactAreaCm2: "Diện tích vệt bánh đôi",
  surface: "Loại lớp mặt nhựa cũ",
  asphaltThickness: "Tổng chiều dày lớp nhựa cũ",
  oldUpperBase: "Móng trên của mặt đường cũ",
  Kt: "Hệ số nhiệt độ K_t",
  KtSource: "Nguồn hệ số K_t",
  seasonRegion: "Vùng (hệ số mùa)",
  seasonSurface: "Tình trạng mặt (hệ số mùa)",
  seasonMonths: "Tháng đo (hệ số mùa)",
  Km: "Hệ số mùa K_m",
  KmSource: "Nguồn hệ số K_m",
  surfaceCondition: "Mô tả hư hỏng mặt đường cũ",
  milledAfterMeasurement: "Có cào bóc sau khi đo hay không",
  points: "Số liệu đo (cần ít nhất 2 điểm)",
  boundaries: "Ranh giới đoạn đồng nhất",
  "cost.userLines": "Hạng mục chi phí thêm",
  "cost.formEdgeLengthPerM2": "Chiều dài mép ván khuôn",
  "cost.pourLengthPerDay": "Chiều dài dải đổ một ngày L_đổ"
};

const ROW_LABEL: Record<string, { row: string; fields: Record<string, string> }> = {
  axleSpectrum: { row: "Nhóm trục", fields: { p: "tỷ lệ p", P: "tải trục P" } },
  vehicleMix: { row: "Loại xe", fields: { name: "tên", q: "tỷ lệ q", axles: "tải từng trục" } },
  points: { row: "Điểm đo", fields: { chainage: "lý trình", deflection: "độ võng", temperature: "nhiệt độ", loadKN: "lực đo" } },
  userLines: { row: "Hạng mục thêm", fields: { quantity: "khối lượng" } },
  items: { row: "Đơn giá", fields: { unitPrice: "đơn giá" } }
};

export function fieldLabel(path: string): string {
  const direct = FIELD_LABEL[path];
  if (direct !== undefined) return direct;
  const m = /^subbaseLayers\.(\d+)\.(h|E|material)$/.exec(path);
  if (m) {
    const n = Number(m[1]) + 1;
    const what = m[2] === "h" ? "chiều dày h" : m[2] === "E" ? "mô đun E" : "vật liệu";
    return `Móng dưới lớp ${n}: ${what}`;
  }
  const row = /^(axleSpectrum|vehicleMix|points|userLines|items)\.(\d+)\.(\w+)$/.exec(path);
  const group = row?.[1] === undefined ? undefined : ROW_LABEL[row[1]];
  if (row !== null && group !== undefined) return `${group.row} ${Number(row[2]) + 1}: ${group.fields[row[3] ?? ""] ?? row[3]}`;
  return path;
}

export const AXLE_SOURCE_LABEL: Record<TrafficInput["axleSource"], string> = {
  "vehicle-mix": "Suy từ thành phần xe (đếm xe theo loại)",
  "axle-spectrum": "Phổ trục cân xe (p, P và n/3000)"
};

export const PRICE_UNIT_LABEL: Record<PriceUnit, string> = { m3: "m³", m2: "m²", m: "m", kg: "kg", t: "tấn", cái: "cái" };

/** Lựa chọn của bảng đo võng (Điều 8.3.4 TCCS 39, TCVN 8867:2025 Phụ lục D). */
export const TEMPERATURE_MODE_LABEL: Record<DeflectionDraft["temperatureMode"], string> = {
  formula: "Theo toán đồ, lớp nhựa cũ dày đến 30 cm",
  manual: "Nhập hệ số K_t",
  none: "Chưa hiệu chỉnh, K_t = 1"
};
export const SEASON_MODE_LABEL: Record<DeflectionDraft["seasonMode"], string> = {
  table: "Tra Bảng D.2",
  manual: "Nhập hệ số K_m (quan trắc địa phương)",
  none: "Chưa hiệu chỉnh, K_m = 1"
};
export const SEASON_REGION_LABEL: Record<NonNullable<DeflectionDraft["seasonRegion"]>, string> = { north: "Miền Bắc", central: "Miền Trung", south: "Miền Nam" };
export const SEASON_SURFACE_LABEL: Record<NonNullable<DeflectionDraft["seasonSurface"]>, string> = { sealed: "Mặt đường kín nước, không nứt", cracked: "Mặt đường nứt, thấm nước" };
export const SEASON_MONTHS_LABEL: Record<NonNullable<DeflectionDraft["seasonMonths"]>, string> = { "feb-apr": "Tháng 2 – 4", "may-sep": "Tháng 5 – 9", "oct-jan": "Tháng 10 – 1" };

/** Loại nguồn cho đơn giá công tác nhập tay; giá công bố của Sở Xây dựng là giá vật liệu nên không có ở đây. */
export const PRICE_SOURCE_LABEL: Record<Exclude<PriceSource["kind"], "department-of-construction">, string> = {
  "estimate-g8": "Dự toán G8",
  supplier: "Báo giá nhà cung cấp",
  other: "Nguồn khác"
};

export const PRICE_STATUS_LABEL: Record<PriceStatus, string> = {
  valid: "Còn hiệu lực",
  assumption: "Giả định",
  expired: "Quá kỳ hiệu lực",
  "not-yet-effective": "Chưa đến ngày hiệu lực"
};
