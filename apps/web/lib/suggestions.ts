import { coefficient, concreteModulusFromTable, frMinOf, trafficClassOf, type Tccs39Data, type TrafficClass } from "@kiemtoan/tccs39";
import { formatNumber } from "@kiemtoan/ui";
import { BASE_TYPE_LABEL, ROAD_CLASS_LABEL, TRAFFIC_CLASS_LABEL } from "./labels";
import { newAlternative, type AlternativeDraft } from "./model";

/*
 * Gợi ý nhập hiển thị ngay dưới ô (góp ý của kỹ sư 19/12/2026: không phải mở tiêu chuẩn ra tra).
 * Mọi con số lấy từ bảng tra đã soát (packages/tccs39/data), đổi theo cấp đường, quy mô giao thông đã nhập.
 * Gợi ý không phải giá trị mặc định: ô vẫn trống cho đến khi người dùng gõ hoặc bấm nút điền nhanh.
 */

export interface SuggestionFill {
  /** Chữ trên nút, theo đơn vị hiển thị của ô. */
  label: string;
  /** Giá trị đơn vị nội bộ của lõi. */
  value: number;
}

export interface Suggestion {
  text: string;
  /** Điều khoản / bảng của TCCS 39 làm căn cứ. */
  source: string;
  fills: SuggestionFill[];
}

export type SuggestionMap = Partial<Record<string, Suggestion>>;

const num = (x: number): string => formatNumber(x, { maximumFractionDigits: 3 });
const range = (min: number, max: number | null, unit = ""): string => {
  const u = unit === "" ? "" : ` ${unit}`;
  if (max === null) return `≥ ${num(min)}${u}`;
  return min === max ? `${num(min)}${u}` : `${num(min)} – ${num(max)}${u}`;
};

const SUPERSCRIPT = ["⁰", "¹", "²", "³", "⁴", "⁵", "⁶", "⁷", "⁸", "⁹"];
/** 30000 → "3·10⁴"; 1000000 → "10⁶". Chỉ để hiển thị ranh giới Bảng 1. */
export function sci(x: number): string {
  if (!(x > 0)) return num(x);
  const exp = Math.floor(Math.log10(x) + 1e-12);
  const mantissa = x / 10 ** exp;
  const pow = `10${[...String(exp)].map((ch) => SUPERSCRIPT[Number(ch)] ?? ch).join("")}`;
  return Math.abs(mantissa - 1) < 1e-9 ? pow : `${num(mantissa)}·${pow}`;
}

function trafficClassOrNull(data: Tccs39Data, Ne: number | null): TrafficClass | null {
  if (Ne === null || !(Ne > 0)) return null;
  try {
    return trafficClassOf(data, Ne);
  } catch {
    return null;
  }
}

const NO_TABLE = "Ứng dụng chưa có bảng tra: lấy theo thí nghiệm hoặc hồ sơ khảo sát.";

/** Gợi ý cho từng ô theo đường dẫn trong bản nháp (cùng khóa với `name` của ô). */
export function fieldSuggestions(data: Tccs39Data, d: AlternativeDraft): SuggestionMap {
  const out: SuggestionMap = {};
  const rc = d.roadClass;
  const rcLabel = rc === null ? null : ROAD_CLASS_LABEL[rc];
  const tc = trafficClassOrNull(data, d.Ne);
  const tcLabel = tc === null ? null : TRAFFIC_CLASS_LABEL[tc];
  const needRoad = "Chọn cấp đường để xem giá trị tra bảng.";

  // Bảng 9: γ_r, thời hạn phục vụ.
  const rel = rc === null ? undefined : data.reliability.records.find((r) => r.roadClasses.includes(rc));
  out.gammaR =
    rel === undefined || rcLabel === null
      ? { text: needRoad, source: "Bảng 9", fills: [] }
      : {
          text: `${rcLabel}: γ_r = ${range(rel.gammaR.min, rel.gammaR.max)}. Kết cấu, vật liệu càng kém đồng nhất thì chọn càng lớn.`,
          source: "Bảng 9, Điều 8.2.4",
          fills: [...new Set([rel.gammaR.min, rel.gammaR.max])].map((v) => ({ label: num(v), value: v }))
        };
  out.designLife =
    rel === undefined || rcLabel === null
      ? { text: needRoad, source: "Bảng 9", fills: [] }
      : {
          text: `${rcLabel}: ${range(rel.designLifeYears.min, rel.designLifeYears.max, "năm")}.`,
          source: "Bảng 9",
          fills: [...new Set([rel.designLifeYears.min, rel.designLifeYears.max])].map((v) => ({ label: `${num(v)} năm`, value: v }))
        };

  // Bảng 1: quy mô giao thông theo N_e.
  const classes = data.trafficClasses.records
    .map((r) => `${TRAFFIC_CLASS_LABEL[r.key]} ${r.NeMin === null ? `< ${sci(r.NeMax ?? 0)}` : r.NeMax === null ? `> ${sci(r.NeMin)}` : `${sci(r.NeMin)} – ${sci(r.NeMax)}`}`)
    .join("; ");
  out.Ne = {
    text: `${tcLabel === null ? "" : `Đang xếp quy mô ${tcLabel}. `}Bảng 1: ${classes}. N_e tính theo Phụ lục A.`,
    source: "Bảng 1, Phụ lục A",
    fills: []
  };

  // Điều A.5, 8.2.6: tải trọng trục.
  const pmTypical = coefficient(data, "PmTypical");
  out.Pm = {
    text: `Trục đơn nặng nhất có thể thông qua; Điều A.5 nêu ${pmTypical.value.map(num).join(", ")} kN, ${pmTypical.note ?? ""}.`,
    source: pmTypical.source,
    // Không có nút điền: P_m là số liệu của dự án (phổ trục), không lấy giá trị điển hình thay.
    fills: []
  };
  const ps = coefficient(data, "Ps");
  out.Ps = { text: `Để trống thì lõi lấy P_s = ${num(ps.value)} kN (${ps.note ?? ""}).`, source: ps.source, fills: [] };

  const frMin = coefficient(data, "frMin");
  const lightCase = frMin.cases.find((c) => "singleAxleMaxKN" in c);
  out.maxAxleLoad = {
    text: `Trục đơn nặng nhất trong phổ trục xe (số liệu đếm xe).${lightCase !== undefined && "singleAxleMaxKN" in lightCase ? ` Đường cấp III–VI quy mô nhẹ: có trục đơn > ${num(lightCase.singleAxleMaxKN)} kN thì f_r,min không lấy ${num(lightCase.value)} MPa.` : ""} Phải ≤ P_m.`,
    source: "Điều 8.2.3, 8.2.7",
    fills: []
  };

  // Bảng A.2: η theo cấp đường, bề rộng phần xe chạy.
  const etaRows = rc === null ? [] : data.lateralDistribution.records.filter((r) => !r.tollPlaza && r.roadClasses.includes(rc));
  const width = d.carriagewayWidth;
  const etaRow = etaRows.find((r) => {
    const w = r.carriagewayWidthM;
    if (w === null) return true;
    if (width === null) return false;
    return (w.gt === null || width > w.gt) && (w.lte === null || width <= w.lte);
  });
  const widthText = (r: (typeof etaRows)[number]): string => {
    const w = r.carriagewayWidthM;
    if (w === null) return "";
    return w.gt !== null ? ` (phần xe chạy > ${num(w.gt)} m)` : w.lte !== null ? ` (phần xe chạy ≤ ${num(w.lte)} m)` : "";
  };
  out.eta =
    rcLabel === null
      ? { text: needRoad, source: "Bảng A.2", fills: [] }
      : etaRow !== undefined
        ? {
            text: `${rcLabel}${widthText(etaRow)}: η = ${range(etaRow.eta.min, etaRow.eta.max)}. Phần xe chạy càng hẹp hoặc lưu lượng càng lớn thì chọn trị số lớn.`,
            source: "Bảng A.2",
            fills: [...new Set([etaRow.eta.min, etaRow.eta.max])].map((v) => ({ label: num(v), value: v }))
          }
        : {
            text: `${rcLabel}: ${etaRows.map((r) => `η = ${range(r.eta.min, r.eta.max)}${widthText(r)}`).join("; ")}. Nhập bề rộng phần xe chạy ở phương án để chọn dòng.`,
            source: "Bảng A.2",
            fills: []
          };
  const widthLimits = [...new Set(etaRows.flatMap((r) => [r.carriagewayWidthM?.gt, r.carriagewayWidthM?.lte]).filter((x): x is number => typeof x === "number"))];
  out.carriagewayWidth = {
    text: widthLimits.length === 0 ? "Dùng để chọn dòng η của Bảng A.2." : `Bảng A.2 chia dòng η ở ${widthLimits.map((x) => `${num(x)} m`).join(", ")}.`,
    source: "Bảng A.2",
    fills: []
  };

  // Bảng 2: h_c tham khảo.
  const slabRow = rc === null ? undefined : data.slabThicknessReference.records.find((r) => r.roadClasses.includes(rc));
  const hcCell = slabRow === undefined || tc === null ? null : slabRow[tc];
  out["slab.hc"] =
    rcLabel === null || tcLabel === null
      ? { text: "Chọn cấp đường và nhập N_e để xem chiều dày tham khảo Bảng 2.", source: "Bảng 2", fills: [] }
      : hcCell === null
        ? { text: `Bảng 2 không quy định cho ${rcLabel}, quy mô ${tcLabel}.`, source: "Bảng 2", fills: [] }
        : {
            text: `${rcLabel}, quy mô ${tcLabel}: tham khảo ${range(hcCell.min / 100, hcCell.max === null ? null : hcCell.max / 100, "m")}. Chiều dày chính thức theo kết quả kiểm toán.`,
            source: "Bảng 2, Điều 5.1.4",
            fills: [{ label: `${num(hcCell.min / 100)} m`, value: hcCell.min / 100 }]
          };

  // Điều 8.2.3: f_r,min.
  const axle = Math.max(d.Pm ?? 0, d.maxAxleLoad ?? 0);
  if (rc !== null && tc !== null && axle > 0) {
    const v = frMinOf(data, rc, tc, axle);
    out["slab.fr"] = {
      text: `${rcLabel ?? ""}, quy mô ${tcLabel ?? ""}: f_r,min = ${num(v)} MPa.${frMin.engineeringJudgment === true ? " Cách xét trục đơn theo kỹ sư chốt (U-14)." : ""}`,
      source: frMin.source,
      fills: [{ label: `${num(v)} MPa`, value: v }]
    };
  } else {
    out["slab.fr"] = {
      text: `f_r,min: ${frMin.cases.map((c) => `${num(c.value)} MPa – ${c.when}`).join("; ")}.`,
      source: frMin.source,
      fills: []
    };
  }

  // Bảng 11: E_c theo f_r.
  let ecText = "Để trống: lõi tra Bảng 11 theo f_r.";
  if (d.slab.fr !== null) {
    try {
      const ec = concreteModulusFromTable(data, d.slab.fr);
      ecText = `Để trống: Bảng 11 với f_r = ${num(d.slab.fr)} MPa cho E_c = ${formatNumber(ec.Ec, { maximumFractionDigits: 0 })} MPa${ec.interpolated ? " (nội suy)" : ""}. Chỉ nhập khi có thí nghiệm.`;
    } catch {
      ecText = "f_r ngoài khoảng Bảng 11.";
    }
  }
  out["slab.EcTest"] = { text: ecText, source: "Bảng 11, Điều 9.5", fills: [] };

  const muC = coefficient(data, "muCDefault");
  out["slab.muC"] = { text: `Điều khoản cho phép lấy ${num(muC.value)}.`, source: muC.source, fills: [{ label: num(muC.value), value: muC.value }] };

  // Điều 8.2.8: T_g (ô nhập °C/cm, nội bộ °C/m).
  const tg = coefficient(data, "Tg");
  const cm = (x: number): string => num(x / 100);
  out.Tg = {
    text: `Không có quan trắc: miền Bắc ${cm(tg.cases.north)}; miền Nam ${cm(tg.cases.south)}; miền Trung ${cm(tg.cases.central.min)} – ${cm(tg.cases.central.max)} °C/cm.`,
    source: tg.source,
    fills: [
      { label: `Bắc ${cm(tg.cases.north)}`, value: tg.cases.north },
      { label: `Nam ${cm(tg.cases.south)}`, value: tg.cases.south }
    ]
  };

  // Điều 5.1.1: kích thước tấm.
  const sl = coefficient(data, "slabLength");
  const sw = coefficient(data, "slabWidth");
  const ratio = coefficient(data, "slabLengthWidthRatioMax");
  out.L = {
    text: `${range(sl.min, sl.max, "m")}; miền Nam ≤ ${num(sl.southMax)} m, nên ${num(sl.southRecommended)} m. L/B ≤ ${num(ratio.value)}.`,
    source: sl.source,
    fills: [{ label: `${num(sl.southRecommended)} m`, value: sl.southRecommended }]
  };
  out.B = { text: `${range(sw.min, sw.max, "m")}. L/B ≤ ${num(ratio.value)}.`, source: sw.source, fills: [] };

  // Bảng 3, Điều 5.2.2: móng trên.
  const allowed = tc === null ? undefined : data.baseRequirements.records.find((r) => r.trafficClasses.includes(tc));
  out["base.type"] =
    allowed === undefined || tcLabel === null
      ? { text: "Nhập N_e để xem loại móng Bảng 3 nêu theo quy mô.", source: "Bảng 3", fills: [] }
      : {
          text: `Quy mô ${tcLabel}: ${allowed.allowedBaseTypes.map((t) => BASE_TYPE_LABEL[t]).join(" hoặc ")}. Móng loại cao hơn vẫn đạt, kèm cảnh báo (U-13, kỹ sư chốt).`,
          source: allowed.source,
          fills: []
        };
  // Tấm trên mặt đường nhựa cũ không có móng mới: Bảng 3 không áp dụng.
  if (d.base.type === "old-asphalt") {
    out["base.type"] = { text: "Tấm đặt trực tiếp trên mặt đường nhựa cũ, E_t từ đo võng. Bảng 3 không nêu loại móng này: kỹ sư xác nhận tình trạng mặt đường cũ.", source: "Điều 8.3.4", fills: [] };
  }
  const hbRange = d.base.type === null ? undefined : data.baseRequirements.baseThicknessRangesM.find((r) => r.baseType === d.base.type);
  out["base.hb"] =
    hbRange === undefined || d.base.type === null
      ? { text: "Chọn loại móng để xem khoảng chiều dày.", source: "Điều 5.2.2", fills: [] }
      : { text: `${BASE_TYPE_LABEL[d.base.type]}: ${range(hbRange.min, hbRange.max, "m")} (sơ bộ).`, source: hbRange.source, fills: [] };
  out["base.Eb"] = {
    text: d.base.type === "asphalt" ? `Móng BTN: E_b ở 10–15 °C (Điều 9.2). ${NO_TABLE}` : NO_TABLE,
    source: "Điều 9.2",
    fills: []
  };
  const fbr = coefficient(data, "fbrMin");
  out["base.fbr"] = { text: `Bảng 3: f_br ≥ ${num(fbr.value)} MPa (${fbr.note ?? ""}).`, source: fbr.source, fills: [] };

  // Điều 5.2.5, 5.2.6: móng dưới.
  const sub = data.baseRequirements.subbase;
  const subRequired = tc !== null && sub.requiredForTrafficClasses.includes(tc);
  const subMaterial = tc === null ? undefined : sub.material.find((m) => m.trafficClasses.includes(tc));
  out.subbase = {
    text: [
      tcLabel === null ? null : subRequired ? `Quy mô ${tcLabel} phải có móng dưới (Điều 5.2.5)` : `Quy mô ${tcLabel}: Điều 5.2.5 không bắt buộc móng dưới`,
      subMaterial === undefined ? null : `vật liệu: ${subMaterial.options.join(" hoặc ")}`,
      `chiều dày: ${sub.thicknessRangesM.map((r) => `${r.material === "granular" ? "vật liệu hạt" : "gia cố xi măng"} ${range(r.min, r.max, "m")}`).join("; ")}`
    ]
      .filter((x): x is string => x !== null)
      .join(", ")
      .concat(`. E: ${NO_TABLE}`),
    source: "Điều 5.2.5, 5.2.6",
    fills: []
  };

  out.E0 = { text: `Theo thí nghiệm nền hoặc TCCS 38 Phụ lục B; chưa có bảng tra trong ứng dụng.`, source: "Phụ lục B TCCS 38", fills: [] };

  const pw = coefficient(data, "longitudinalFalseJointPavingWidth");
  out.pavingWidth = {
    text: `Vệt rải > ${num(pw.value)} m thì phải có khe dọc giả (cắt khe, thanh liên kết); ≤ ${num(pw.value)} m thì không.`,
    source: pw.source,
    fills: []
  };

  return out;
}

/** Gợi ý cho màn quy đổi trục xe: t, η dùng chung với phương án; k_ch, f_L, P_i, n/3000 tra từ Phụ lục A. */
export function trafficSuggestions(data: Tccs39Data, road: Pick<AlternativeDraft, "roadClass" | "carriagewayWidth">): SuggestionMap {
  const shared = fieldSuggestions(data, { ...newAlternative("", "suggest"), ...road });
  const dir = data.laneDistribution.directionFactor;
  const lanes = (type: "expressway" | "other"): string =>
    data.laneDistribution.records
      .filter((r) => r.roadType === type)
      .map((r) => `${"lanesIsMinimum" in r && r.lanesIsMinimum === true ? "≥ " : ""}${r.lanesPerDirection} làn: ${r.fL === null ? "không quy định" : range(r.fL.min, r.fL.max)}`)
      .join("; ");
  const expressway = `Đường cao tốc – ${lanes("expressway")}.`;
  const other = `Đường khác – ${lanes("other")}; nhiều phương tiện không phải ô tô thì lấy trị số nhỏ.`;
  // Chưa biết cấp đường: hiện cả hai loại, vì f_L của cao tốc lớn hơn (lấy nhầm dòng làm N_e nhỏ đi).
  const fL = road.roadClass === null ? `${expressway} ${other}` : road.roadClass === "expressway" ? expressway : other;
  const out: SuggestionMap = {
    kch: {
      text: `${range(dir.min, dir.max)}; giá trị khác chỉ dùng khi có số liệu riêng của tuyến.`,
      source: dir.source,
      fills: [dir.min, dir.max].map((v) => ({ label: num(v), value: v }))
    },
    fL: {
      text: `Theo số làn một chiều. ${fL}`,
      source: "Bảng A.1",
      fills: []
    },
    nPer3000: { text: "Lấy từ số liệu cân xe của tuyến; không có giá trị mặc định (U-11).", source: "BT (A.2)", fills: [] }
  };
  // Màn này không có ô cấp đường: cấp đường lấy từ các phương án của đoạn.
  for (const key of ["designLife", "eta"] as const) {
    const g = shared[key];
    if (g === undefined) continue;
    out[key] = road.roadClass === null ? { ...g, text: "Chọn cùng một cấp đường ở các phương án của đoạn để xem giá trị tra bảng." } : g;
  }
  return out;
}
