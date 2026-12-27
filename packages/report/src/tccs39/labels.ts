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
