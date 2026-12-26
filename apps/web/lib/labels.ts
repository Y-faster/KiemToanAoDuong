import type { PriceSource, PriceStatus, PriceUnit } from "@kiemtoan/pave-common";
import type { CheckStatus, PavementInput, TrafficClass, TrafficInput } from "@kiemtoan/tccs39";

/* Nhãn tiếng Việt cho các giá trị liệt kê của lõi. Chỉ là chữ hiển thị, không mang số liệu tính toán. */

export const ROAD_CLASS_LABEL: Record<PavementInput["roadClass"], string> = {
  expressway: "Đường cao tốc",
  I: "Cấp I",
  II: "Cấp II",
  III: "Cấp III",
  IV: "Cấp IV",
  V: "Cấp V",
  VI: "Cấp VI"
};

export const SHOULDER_LABEL: Record<PavementInput["shoulder"], string> = {
  "same-thickness": "Lề gia cố cùng chiều dày tấm",
  thinner: "Lề gia cố mỏng hơn tấm",
  flexible: "Lề mềm (BTN hoặc lề đất)"
};

export const AGGREGATE_LABEL: Record<PavementInput["slab"]["aggregate"], string> = {
  silica: "Đá silic",
  sandstone: "Sa thạch",
  gravel: "Cuội sỏi",
  granite: "Granit",
  limestone: "Đá vôi"
};

export const BASE_TYPE_LABEL: Record<PavementInput["base"]["type"], string> = {
  granular: "Cấp phối đá dăm (móng hạt)",
  "cement-treated": "CPĐD gia cố xi măng",
  "lean-concrete": "Bê tông nghèo",
  asphalt: "Bê tông nhựa"
};

export const SUBBASE_MATERIAL_LABEL: Record<NonNullable<PavementInput["subbaseLayers"][number]["material"]>, string> = {
  granular: "Vật liệu hạt",
  "cement-treated": "Gia cố xi măng"
};

export const TRAFFIC_CLASS_LABEL: Record<TrafficClass, string> = {
  light: "Nhẹ",
  medium: "Trung bình",
  heavy: "Nặng",
  "very-heavy": "Rất nặng",
  extreme: "Cực nặng"
};

export const CHECK_STATUS_TEXT: Record<CheckStatus, string> = {
  pass: "Đạt",
  fail: "Không đạt",
  warning: "Cảnh báo",
  "not-required": "Không xét",
  "not-evaluated": "Chưa đánh giá"
};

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
  "cost.userLines": "Hạng mục chi phí thêm",
  "cost.formEdgeLengthPerM2": "Chiều dài mép ván khuôn",
  "cost.pourLengthPerDay": "Chiều dài dải đổ một ngày L_đổ"
};

const ROW_LABEL: Record<string, { row: string; fields: Record<string, string> }> = {
  axleSpectrum: { row: "Nhóm trục", fields: { p: "tỷ lệ p", P: "tải trục P" } },
  vehicleMix: { row: "Loại xe", fields: { name: "tên", q: "tỷ lệ q", axles: "tải từng trục" } },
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
  const row = /^(axleSpectrum|vehicleMix|userLines|items)\.(\d+)\.(\w+)$/.exec(path);
  const group = row?.[1] === undefined ? undefined : ROW_LABEL[row[1]];
  if (row !== null && group !== undefined) return `${group.row} ${Number(row[2]) + 1}: ${group.fields[row[3] ?? ""] ?? row[3]}`;
  return path;
}

export const AXLE_SOURCE_LABEL: Record<TrafficInput["axleSource"], string> = {
  "vehicle-mix": "Suy từ thành phần xe (đếm xe theo loại)",
  "axle-spectrum": "Phổ trục cân xe (p, P và n/3000)"
};

export const PRICE_UNIT_LABEL: Record<PriceUnit, string> = { m3: "m³", m2: "m²", m: "m", kg: "kg", t: "tấn", cái: "cái" };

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
