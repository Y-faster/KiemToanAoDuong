import type { CheckStatus, PavementInput, TrafficClass } from "@kiemtoan/tccs39";

/* Nhãn tiếng Việt cho giá trị liệt kê của lõi, dùng chung cho giao diện và hồ sơ xuất ra. */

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
  asphalt: "Bê tông nhựa",
  "old-asphalt": "Mặt đường nhựa cũ"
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

/** Căn cứ xác định E_b theo loại móng trên. */
export const EB_BASIS: Record<PavementInput["base"]["type"], string> = {
  granular: "Điều 9.1; Phụ lục C TCCS 38",
  "cement-treated": "Điều 9.3; thí nghiệm mẫu 90 ngày tuổi",
  "lean-concrete": "Điều 9.5; thí nghiệm hoặc Bảng 11",
  asphalt: "Điều 9.2; ở 10–15 °C, thí nghiệm hoặc Phụ lục C TCCS 38",
  "old-asphalt": "Điều 8.3.4; E_t từ đo võng"
};
export const SUBGRADE_BASIS = "Điều 9.1; Phụ lục B TCCS 38, khảo sát";
export const SUBBASE_MODULUS_BASIS = "Điều 9.1, 9.3; Phụ lục C TCCS 38";
