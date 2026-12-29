import { CalcError, compareClose, type CalcWarning, type TraceEntry } from "@kiemtoan/pave-common";
import { coefficient, loadTccs39Data, type Tccs39Data } from "./data.js";
import { hasInterlayer, pavementInputSchema, type PavementInput } from "./input.js";
import { trafficClassOf, type TrafficClass } from "./materials.js";
import { Recorder } from "./trace.js";

/*
 * Cấu tạo khe nối đề xuất theo chiều dày thiết kế (Điều 5.1.3, 6.1, 6.2; Bảng 5, 6), bám Mục VIII bảng tính
 * (Kiem Toan Ao Duong Cung D128:D135). Kích thước theo mm, chiều dài theo m. Chuỗi hiển thị do UI dựng.
 */

export interface DowelSpec {
  /** Dòng Bảng 6 đã chọn (mm). */
  tableRowHMm: number;
  diameterMm: { min: number; max: number };
  minLengthMm: number;
  maxSpacingMm: number;
  edgeDistanceMm: { min: number; max: number };
}

export interface TieBarSpec {
  diameterMm: number;
  lengthMm: number;
  spacingMm: number;
  /** Cấp khoảng cách đến khe dọc liền kề không có thanh liên kết đã chọn trong Bảng 5 (m). */
  spacingRowDistanceM: number;
}

/** Khóa trùng `expectedJoints` trong golden. */
export type JointValues = {
  trafficClass: TrafficClass;
  /** h_tk theo mm, làm tròn đến mm để chọn dòng bảng (bảng tính D128). */
  hJointMm: number;
  dowelRequired: "required" | "not-required";
  dowel: DowelSpec;
  tieBar: TieBarSpec;
  /** Khe co giả: chiều sâu cắt min–max (mm), phân số h theo có/không thanh truyền lực – Điều 6.2.4. */
  contractionCutDepth: { minMm: number; maxMm: number; ratio: { min: number; max: number }; withDowel: boolean };
  contractionCutWidthMm: { min: number; max: number };
  /** Khe dọc giả có thanh liên kết – Điều 6.1.2 (xét lớp ngay dưới tấm – U-06, kỹ sư chốt 14/12/2026). */
  longitudinalCutDepth: { depthMm: number; ratio: number };
  /**
   * Khe dọc giả chỉ làm khi chiều rộng vệt rải > ngưỡng (Điều 6.1.2, 4,5 m). not-evaluated khi chưa nhập `pavingWidth`.
   */
  longitudinalFalseJoint: { status: "required" | "not-required" | "not-evaluated"; pavingWidthThresholdM: number };
  /** Khe ngang ngừng thi công tại khe co – Điều 6.2.2, Hình 7: có thanh truyền lực, cắt (1/5–1/4)·h, rộng 3–8 mm. */
  constructionJoint: {
    dowelRequired: "required" | "not-required";
    cutDepth: { minMm: number; maxMm: number; ratio: { min: number; max: number } };
    cutWidthMm: { min: number; max: number };
  };
  /** Tấm làn ngoài khi tiếp giáp lề đất (m) – Điều 5.1.3. */
  outerSlabWidth: number;
  /** Khe dãn – Điều 6.2.5: bề rộng (mm), khoảng cách giữa các khe dãn không nhỏ hơn 12–15 lần L (m), thanh truyền lực di động (Hình 10). */
  expansionJoint: { widthMm: { min: number; max: number }; minSpacingM: { min: number; max: number }; dowelRequired: "required" | "not-required" };
  /** Mở rộng móng trên mỗi bên so với tấm BTXM (m) – Điều 5.2.8. */
  baseWidening: { simple: number; slipForm: number };
};

export interface JointResult {
  values: JointValues;
  trace: TraceEntry[];
  warnings: CalcWarning[];
}

const EDGE = { rel: 1e-9 };

/** Chiều dày thiết kế h_tk = h_c + dự phòng mài mòn (Điều 4.1.2), như `checkRigidPavement`. */
export function designThickness(hc: number, data: Tccs39Data = loadTccs39Data()): number {
  return hc + coefficient(data, "abrasionAllowance").value;
}

/** Đề xuất cấu tạo khe nối cho một phương án. */
export function designJoints(input: PavementInput, data: Tccs39Data = loadTccs39Data()): JointResult {
  const parsed = pavementInputSchema.safeParse(input);
  if (!parsed.success) throw new CalcError("INVALID_INPUT", "Đầu vào không đúng schema", { issues: parsed.error.issues });
  const inp = parsed.data;
  const rec = new Recorder();
  const trafficClass = rec.record("quy mô", trafficClassOf(data, inp.Ne), "-", "theo N_e", "Bảng 1");

  const hDesign = rec.record("h_tk", designThickness(inp.slab.hc, data), "m", "h_c + dự phòng mài mòn", "Điều 4.1.2");
  // Bảng 5, 6 chia theo mm; làm tròn đến mm giống bảng tính D128 (độ chính xác thi công), chỉ để chọn dòng bảng.
  const hJointMm = rec.record("h", Math.round(hDesign * 1000), "mm", "h_tk × 1000, làm tròn mm", "bảng tính D128");

  // Thanh truyền lực – Điều 6.2.3 (bắt buộc), Bảng 6 (kích thước).
  const dw = data.dowels;
  const required = dw.requiredWhen.trafficClasses.includes(trafficClass);
  const dowelRequired = rec.record("dowel khe co", required ? "required" : "not-required", "-", "bắt buộc với quy mô nặng trở lên", dw.requiredWhen.source);
  const dowel = dowelSpec(data, hJointMm, rec);
  rec.record("thanh truyền lực", `Ø${dowel.diameterMm.min}–${dowel.diameterMm.max} × ${dowel.minLengthMm} @ ${dowel.maxSpacingMm}`, "mm", `dòng h = ${dowel.tableRowHMm} mm`, "Bảng 6, Điều 6.2.6", "engineering-judgment");

  // Thanh liên kết – Bảng 5.
  const tieBar = tieBarSpec(data, hJointMm, inp.B, rec);
  rec.record("thanh liên kết", `Ø${tieBar.diameterMm} × ${tieBar.lengthMm} @ ${tieBar.spacingMm}`, "mm", `cấp khoảng cách ${tieBar.spacingRowDistanceM} m theo B`, "Bảng 5, Điều 6.1.4", "engineering-judgment");

  // Khe co giả – Điều 6.2.4. Có thanh truyền lực khi bắt buộc hoặc kỹ sư chọn bố trí.
  const cut = coefficient(data, "contractionCutDepthRatio").cases;
  const withDowel = required || inp.joints?.dowels === true;
  const ratio = withDowel ? cut.withDowel : cut.withoutDowel;
  // Chiều sâu cắt tính từ h_tk chưa làm tròn (làm tròn chỉ để chọn dòng bảng).
  const hMm = hDesign * 1000;
  const contractionCutDepth = { minMm: hMm * ratio.min, maxMm: hMm * ratio.max, ratio: { ...ratio }, withDowel };
  rec.record("cắt khe co", `${contractionCutDepth.minMm}–${contractionCutDepth.maxMm}`, "mm", withDowel ? "(1/4–1/3)·h, có thanh truyền lực" : "(1/5–1/4)·h, không thanh truyền lực", "Điều 6.2.4");
  const cw = coefficient(data, "contractionCutWidthMm");

  // Khe dọc giả – Điều 6.1.2. U-06 (kỹ sư chốt 14/12/2026): xét lớp ngay dưới tấm (móng trên), như bảng tính;
  // có lớp BTN cách ly vẫn xét theo loại móng trên.
  const lr = coefficient(data, "longitudinalCutDepthRatio").cases;
  const old = inp.base.type === "old-asphalt" ? data.deflectionProcessing.longitudinalCutDepth : null;
  const lRatio = old !== null ? old.ratio : inp.base.type === "granular" ? lr.granular : lr.bound;
  const longitudinalCutDepth = { depthMm: hMm * lRatio, ratio: lRatio };
  if (old !== null) {
    // KB3 (kỹ sư chọn 29/12/2026): Hình 6(b) ghi chung (1/3–2/5)·h, Điều 6.1.2 không nêu riêng cho mặt đường nhựa cũ.
    rec.record("cắt khe dọc", longitudinalCutDepth.depthMm, "mm", `${old.ratioText}·h trên mặt đường nhựa cũ, kỹ sư chọn`, "Hình 6(b), kỹ sư chọn", "engineering-judgment");
    rec.warn({ code: "OLD-LONG-CUT", message: `Chiều sâu cắt khe dọc giả ${old.ratioText}·h do kỹ sư chọn trong khoảng (1/3–2/5)·h của Hình 6(b): Điều 6.1.2 không nêu trị số riêng cho mặt đường nhựa cũ.`, clause: "Điều 6.1.2, Hình 6(b)", engineeringJudgment: true });
  } else {
    rec.record("cắt khe dọc", longitudinalCutDepth.depthMm, "mm", `${lRatio}·h theo móng trên ${inp.base.type}${hasInterlayer(inp.base) ? " (có lớp BTN cách ly, vẫn xét móng trên)" : ""}`, "Điều 6.1.2", "engineering-judgment");
    rec.warn({ code: "U-06", message: "Chiều sâu cắt khe dọc xét theo lớp ngay dưới tấm (móng trên); có lớp BTN cách ly vẫn xét theo móng trên. Điều 6.1.2 ghi 'lớp móng dưới' – cách hiểu do kỹ sư chốt 14/12/2026.", clause: "Điều 6.1.2", engineeringJudgment: true });
  }

  // Ngưỡng vệt rải của khe dọc giả – Điều 6.1.2 ("chiều rộng vệt rải > 4,5 m", lớn hơn hẳn: đúng bằng ngưỡng thì không).
  const threshold = coefficient(data, "longitudinalFalseJointPavingWidth").value;
  const paving = inp.pavingWidth;
  const falseStatus: JointValues["longitudinalFalseJoint"]["status"] = paving === undefined ? "not-evaluated" : paving > threshold && !compareClose(paving, threshold, EDGE).ok ? "required" : "not-required";
  rec.record(
    "khe dọc giả",
    falseStatus,
    "-",
    paving === undefined ? `chưa nhập chiều rộng vệt rải; khe dọc giả khi vệt rải > ${threshold} m` : `vệt rải ${paving} m so với ngưỡng > ${threshold} m`,
    "Điều 6.1.2"
  );
  if (paving === undefined) {
    rec.warn({ code: "PAVING-WIDTH", message: `Chưa nhập chiều rộng vệt rải: khe dọc giả (cắt khe, Điều 6.1.2) chỉ làm khi vệt rải > ${threshold} m.`, clause: "Điều 6.1.2" });
  }
  const longitudinalFalseJoint: JointValues["longitudinalFalseJoint"] = { status: falseStatus, pavingWidthThresholdM: threshold };

  // Khe ngang ngừng thi công – Điều 6.2.2, Hình 7: đặt tại khe co thì phải có thanh truyền lực; cắt (1/5–1/4)·h kể cả khi có thanh.
  const dowelJoints = dw.requiredWhen.joints;
  const constructionDowel: JointValues["constructionJoint"]["dowelRequired"] = dowelJoints.some((j) => j.joint === "construction") ? "required" : "not-required";
  const cj = coefficient(data, "constructionJointCutDepthRatio");
  const cjw = coefficient(data, "constructionJointCutWidthMm");
  const constructionJoint: JointValues["constructionJoint"] = {
    dowelRequired: constructionDowel,
    cutDepth: { minMm: hMm * cj.min, maxMm: hMm * cj.max, ratio: { min: cj.min, max: cj.max } },
    cutWidthMm: { min: cjw.min, max: cjw.max }
  };
  rec.record("cắt khe ngừng", `${constructionJoint.cutDepth.minMm}–${constructionJoint.cutDepth.maxMm}`, "mm", `(${cj.min}–${cj.max})·h, khe ngừng thi công tại khe co; thanh truyền lực: ${constructionDowel}`, cj.source);

  const outerSlabWidth = rec.record("B ngoài", inp.B + coefficient(data, "outerLaneExtraWidth").value, "m", "B + 0,6 khi tiếp giáp lề đất", "Điều 5.1.3");

  const ew = coefficient(data, "expansionJointWidthMm");
  const es = coefficient(data, "expansionJointSpacingSlabLengths");
  const expansionDowel: JointValues["expansionJoint"]["dowelRequired"] = dowelJoints.some((j) => j.joint === "expansion") ? "required" : "not-required";
  const expansionJoint: JointValues["expansionJoint"] = { widthMm: { min: ew.min, max: ew.max }, minSpacingM: { min: es.min * inp.L, max: es.max * inp.L }, dowelRequired: expansionDowel };
  rec.record("khe dãn", `${ew.min}–${ew.max} mm; cách nhau ≥ ${es.min}–${es.max}·L`, "-", "rộng; khoảng cách theo chiều dài tấm", "Điều 6.2.5");

  const bw = coefficient(data, "baseWidening").cases;

  return {
    values: {
      trafficClass,
      hJointMm,
      dowelRequired,
      dowel,
      tieBar,
      contractionCutDepth,
      contractionCutWidthMm: { min: cw.min, max: cw.max },
      longitudinalCutDepth,
      longitudinalFalseJoint,
      constructionJoint,
      outerSlabWidth,
      expansionJoint,
      baseWidening: { simple: bw.simple, slipForm: bw.slipForm }
    },
    trace: rec.trace,
    warnings: rec.warnings
  };
}

/** Bảng 6: dòng có h lớn hơn gần nhất; h < dòng nhỏ nhất lấy dòng nhỏ nhất kèm cảnh báo ngoài bảng (U-04, kỹ sư chốt 14/12/2026). */
function dowelSpec(data: Tccs39Data, hMm: number, rec: Recorder): DowelSpec {
  const rows = [...data.dowels.records].sort((a, b) => a.hMm - b.hMm);
  const first = rows[0];
  const last = rows[rows.length - 1];
  if (first === undefined || last === undefined) throw new CalcError("MISSING_DATA", "Bảng 6 trống");
  const row = rows.find((r) => hMm <= r.hMm) ?? last;
  if (hMm < first.hMm) {
    rec.warn({ code: "U-04-BELOW", message: `h = ${hMm} mm nhỏ hơn dòng nhỏ nhất của Bảng 6 (${first.hMm} mm): ngoài bảng, lấy dòng ${first.hMm} mm (U-04, kỹ sư chốt 14/12/2026).`, clause: "Bảng 6", engineeringJudgment: true });
  }
  rec.warn({ code: "U-04", message: "Thanh truyền lực lấy dòng Bảng 6 có chiều dày lớn hơn gần nhất (Bảng 6 'có thể tham khảo'; quy tắc do kỹ sư chốt 14/12/2026).", clause: "Bảng 6, Điều 6.2.6", engineeringJudgment: true });
  return {
    tableRowHMm: row.hMm,
    diameterMm: { ...row.diameterMm },
    minLengthMm: row.minLengthMm,
    maxSpacingMm: row.maxSpacingMm,
    edgeDistanceMm: { min: data.dowels.edgeDistanceMm.min, max: data.dowels.edgeDistanceMm.max }
  };
}

/**
 * Bảng 5: h ≤ cận trên của dòng Ø14 → Ø14, còn lại Ø16 (Bảng 5 bỏ trống 251–259 mm và < 200 mm – U-05, kỹ sư chốt 14/12/2026);
 * khoảng cách lấy cấp có khoảng cách đến khe dọc ≥ B gần nhất; B lớn hơn cấp lớn nhất lấy cấp lớn nhất kèm cảnh báo.
 */
function tieBarSpec(data: Tccs39Data, hMm: number, B: number, rec: Recorder): TieBarSpec {
  const rows = [...data.tieBars.records].sort((a, b) => a.hMinMm - b.hMinMm);
  const row = rows.find((r) => r.hMaxMm !== null && hMm <= r.hMaxMm) ?? rows[rows.length - 1];
  if (row === undefined) throw new CalcError("MISSING_DATA", "Bảng 5 trống");
  const steps = [...row.spacing].sort((a, b) => a.distanceM - b.distanceM);
  const lastStep = steps[steps.length - 1];
  if (lastStep === undefined) throw new CalcError("MISSING_DATA", "Bảng 5 thiếu khoảng cách");
  const step = steps.find((s) => B <= s.distanceM) ?? lastStep;
  const inGap = hMm < row.hMinMm || (row.hMaxMm !== null && hMm > row.hMaxMm);
  if (inGap) {
    rec.warn({ code: "U-05-GAP", message: `h = ${hMm} mm không thuộc dòng nào của Bảng 5; lấy Ø${row.diameterMm} (h ≤ 250 mm → Ø14; U-05, kỹ sư chốt 14/12/2026).`, clause: "Bảng 5", engineeringJudgment: true });
  }
  if (B > lastStep.distanceM) {
    rec.warn({ code: "U-05-WIDTH", message: `B = ${B} m lớn hơn cấp lớn nhất của Bảng 5 (${lastStep.distanceM} m); lấy khoảng cách của cấp lớn nhất.`, clause: "Bảng 5", engineeringJudgment: true });
  }
  rec.warn({ code: "U-05", message: "Thanh liên kết: đường kính theo h (≤ 250 mm → Ø14), khoảng cách lấy cấp B lớn hơn gần nhất (quy tắc do kỹ sư chốt 14/12/2026).", clause: "Bảng 5, Điều 6.1.4", engineeringJudgment: true });
  return { diameterMm: row.diameterMm, lengthMm: row.lengthMm, spacingMm: step.spacingMm, spacingRowDistanceM: step.distanceM };
}
