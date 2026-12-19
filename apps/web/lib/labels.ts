import type { CheckStatus, PavementInput, TrafficClass } from "@kiemtoan/tccs39";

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
  E0: "Mô đun đàn hồi nền E_0"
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
  return path;
}
