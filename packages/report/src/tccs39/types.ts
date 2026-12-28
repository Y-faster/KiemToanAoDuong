import type { CalcWarning, CostResult, QuantityLine } from "@kiemtoan/pave-common";
import type {
  ConstructiveResult,
  ConstructiveTraffic,
  DeflectionInput,
  DeflectionResult,
  JointResult,
  PavementInput,
  PavementResult,
  SweepResult,
  TrafficInput,
  TrafficResult
} from "@kiemtoan/tccs39";

/** Thông tin hành chính của hồ sơ; chuỗi rỗng = chưa nhập. */
export interface ReportHeader {
  projectName: string;
  owner: string;
  location: string;
  /** Đơn vị lập hồ sơ. */
  company: string;
  /** Logo đơn vị lập: PNG dạng data URL; "" = không có, đầu trang ghi tên đơn vị. */
  logo: string;
  preparedBy: string;
  checkedBy: string;
  segmentName: string;
  chainage: string;
  alternativeName: string;
  /** yyyy-mm-dd. */
  documentDate: string;
  revision: string;
  /** Căn cứ thêm của dự án (hồ sơ khảo sát số…, văn bản chấp thuận…), mỗi dòng một căn cứ. */
  extraBases: readonly string[];
}

/** Số liệu đo võng mặt đường nhựa cũ đã dùng để xác định E_t (KB3). */
export interface DeflectionReport {
  input: DeflectionInput;
  result: DeflectionResult;
  sourceNote: string;
}

/**
 * Dữ liệu của một hồ sơ kiểm toán. Mọi kết quả là đầu ra của lõi; report chỉ trình bày, không tự tính và không tự kết luận.
 */
export interface RigidReportInput {
  header: ReportHeader;
  engine: { coreVersion: string; data: ReadonlyArray<{ id: string; dataVersion: string }> };
  input: PavementInput;
  strength: PavementResult;
  /** null khi chưa đủ số liệu giao thông cho kiểm tra cấu tạo. */
  constructive: ConstructiveResult | null;
  constructiveTraffic: ConstructiveTraffic | null;
  joints: JointResult;
  /** Bảng quy đổi trục xe của đoạn; null khi N_e nhập trực tiếp. */
  traffic: { input: TrafficInput; result: TrafficResult; sourceNote: string } | null;
  /** Bắt buộc khi đặt tấm trên mặt đường nhựa cũ; các trường hợp khác null. */
  deflection: DeflectionReport | null;
  /** Mọi cảnh báo của phương án (đã bỏ trùng). */
  warnings: readonly CalcWarning[];
  /** Cảnh báo làm sai lệch N_e (tổng tỷ lệ khác 100%, P_s không cùng trục quy đổi): in ngay cạnh kết luận. */
  trafficAlerts: readonly CalcWarning[];
  /** Kết luận chung do nơi gọi lấy từ lõi. */
  overall: "pass" | "fail" | "incomplete";
  /** Quét h_c (điều kiện cường độ) để ghi chiều dày nhỏ nhất; null = không ghi. */
  sweep: SweepResult | null;
  /** Khối lượng cho 1 m² (rigidQuantities của lõi). */
  quantities: readonly QuantityLine[];
  /** L_đổ dùng tính khối lượng (m/dải/ngày) và có phải người dùng nhập hay không. */
  pourLength: { value: number; entered: boolean };
  /** Phụ lục chi phí /m²; null = không kèm. */
  cost: { result: CostResult; date: string; region: string } | null;
}
