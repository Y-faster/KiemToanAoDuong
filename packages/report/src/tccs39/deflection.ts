import { compareClose } from "@kiemtoan/pave-common";
import type { DeflectionInput, OldUpperBase } from "@kiemtoan/tccs39";
import { verbatim, type Block, type Cell } from "../document.js";
import { entered, fixed, num, ratioText, upTo } from "../format.js";
import type { DeflectionReport, RigidReportInput } from "./types.js";

/* Phần E_t từ đo võng của thuyết minh (KB3, Điều 8.3.4): cách đo, độ võng đại diện từng đoạn, bảng số liệu đo đầy đủ. */

export const DEFLECTION_METHOD_LABEL: Record<DeflectionInput["measurement"]["method"], string> = {
  fwd: "Thiết bị FWD",
  benkelman: "Cần Benkelman"
};
export const OLD_SURFACE_LABEL: Record<DeflectionInput["surface"], string> = {
  dense: "BTN chặt có bột đá",
  other: "BTN không bột đá, thấm nhập nhựa hoặc loại thấp hơn"
};

export const OLD_UPPER_BASE_LABEL: Record<OldUpperBase, string> = {
  granular: "vật liệu hạt hoặc xử lý nhựa",
  cemented: "gia cố xi măng hoặc puzolan"
};

const center = (text: string, tone: Cell["tone"] = "normal"): Cell => ({ text, align: "center", tone });

/** Lý trình theo mét: 1512,5 → "Km1+512,5". */
export function chainageText(metres: number): string {
  const sign = metres < 0 ? "−" : "";
  // Làm tròn trước khi tách km để 999,996 m không thành "Km0+1.000".
  const abs = Math.round(Math.abs(metres) * 100) / 100;
  const km = Math.floor(abs / 1000);
  const rest = abs - km * 1000;
  return `${sign}Km${km}+${num(rest, { minimumIntegerDigits: 3, maximumFractionDigits: 2 })}`;
}

/** FWD có điểm đo ở lực khác lực chung của bảng. */
function hasPointLoads({ measurement: m, points }: DeflectionReport["input"]): boolean {
  return m.method === "fwd" && points.some((p) => p.loadKN !== undefined && !compareClose(p.loadKN, m.loadKN, { rel: 1e-9 }).ok);
}

export function correctionText({ input: d, result }: DeflectionReport): { load: string; temperature: string; season: string } {
  const first = result.points[0];
  const m = d.measurement;
  const load =
    m.method === "fwd"
      ? `Quy tuyến tính về 50 kN; lực đo ${hasPointLoads(d) ? "từng điểm xem phụ lục số liệu đo" : `${entered(m.loadKN)} kN`}, bản ép bán kính ${entered(m.plateRadius * 1000)} mm`
      : m.axle === undefined
        ? "K_q = 1 (coi là xe đo tiêu chuẩn)"
        : `1/K_q = ${fixed(first?.loadFactor ?? 1, 4)}; trục ${entered(m.axle.loadKN)} kN, vệt bánh đôi ${entered(m.axle.contactAreaCm2)} cm²`;
  const t = d.temperature;
  const temperature =
    t.mode === "formula" && result.warnings.some((w) => w.code === "KT-THIN")
      ? `K_t = 1; lớp nhựa cũ dày ${entered(t.asphaltThickness * 100)} cm, TCVN 8867:2025 mục 5.2.2 không yêu cầu đo nhiệt độ`
      : t.mode === "formula"
      ? `K_t = K(t)/K(30) theo nhiệt độ từng điểm, tra ${t.upperBase === "granular" ? "Hình D.1" : "Hình D.2"} TCVN 8867:2025; lớp nhựa cũ dày ${entered(t.asphaltThickness * 100)} cm, móng trên cũ: ${OLD_UPPER_BASE_LABEL[t.upperBase]}`
      : t.mode === "manual"
        ? `K_t = ${entered(t.factor)}; ${verbatim(t.source)}`
        : "K_t = 1 (chưa hiệu chỉnh)";
  const s = d.season;
  const season = s.mode === "none" ? "K_m = 1 (chưa hiệu chỉnh)" : s.mode === "manual" ? `K_m = ${entered(s.factor)}; ${verbatim(s.source)}` : `K_m = ${entered(first?.Km ?? 1)}`;
  return { load, temperature, season };
}

/** Bảng độ võng đại diện và E_t từng đoạn đồng nhất (mục 3). */
export function sectionModulusBlocks(d: DeflectionReport): Block[] {
  const { sections, points } = d.result;
  const removed = points.filter((p) => p.excluded).length;
  const c = correctionText(d);
  const blocks: Block[] = [
    { kind: "heading", level: 2, text: "Mô đun E_t từ đo võng mặt đường nhựa cũ" },
    {
      kind: "bullets",
      items: [
        `Thiết bị đo: ${DEFLECTION_METHOD_LABEL[d.input.measurement.method]}. Lớp mặt cũ: ${OLD_SURFACE_LABEL[d.input.surface]}.`,
        `Tải trọng đo: ${c.load}.`,
        `Hiệu chỉnh nhiệt độ về 30 °C: ${c.temperature}.`,
        `Hiệu chỉnh về mùa bất lợi: ${c.season}.`,
        `Tình trạng mặt đường cũ: ${verbatim(d.input.surfaceCondition)}.`,
        `Số điểm đo: ${points.length}${removed === 0 ? "" : `, trong đó loại ${removed} điểm (sai số thô), xem phụ lục số liệu đo`}.`
      ]
    },
    {
      kind: "table",
      head: ["Đoạn", "Từ – đến", "Số điểm dùng / đo", "W̄ (0,01 mm)", "S_w (0,01 mm)", "W_0 (0,01 mm)", "E_t (MPa)"],
      widths: [12, 26, 14, 12, 12, 12, 12],
      rows: sections.map((s) => [
        s.name,
        center(`${chainageText(s.from)} – ${chainageText(s.to)}`),
        center(`${s.nUsed} / ${s.n}`),
        center(fixed(s.mean, 2)),
        center(fixed(s.std, 2)),
        center(fixed(s.W0, 2)),
        center(fixed(s.Et, 1), "strong")
      ])
    },
    { kind: "paragraph", text: `W_0 = W̄ + 1,04·S_w theo BT (19); E_t theo ${d.input.measurement.method === "fwd" ? "BT (17)" : "BT (18)"}. Mọi lớp cũ và nền đất đã nằm trong E_t nên không khai báo riêng.` },
    { kind: "paragraph", text: `Nguồn số liệu đo: ${d.sourceNote.trim() === "" ? "chưa ghi nguồn, cần bổ sung trước khi phát hành" : verbatim(d.sourceNote.trim())}.`, tone: d.sourceNote.trim() === "" ? "strong" : "normal" }
  ];
  if (sections.some((s) => s.reference !== null)) {
    blocks.push({
      kind: "bullets",
      items: sections.flatMap((s) => (s.reference === null ? [] : [`Tham khảo, ${s.name}: hệ số độ tin cậy K = ${entered(s.reference.K)} của TCVN 8867:2025 cho W_0 = ${fixed(s.reference.W0, 2)}, E_t = ${fixed(s.reference.Et, 1)} MPa; không dùng để kiểm toán.`]))
    });
  }
  return blocks;
}

/** Kết quả ĐK1, ĐK2 trên từng đoạn (mục 5); mục 4 trình bày chi tiết cho đoạn bất lợi nhất. */
export function sectionCheckBlocks({ values: v }: RigidReportInput["strength"]): Block[] {
  if (v.sections === null) return [];
  return [
    { kind: "heading", level: 2, text: "Kết quả trên từng đoạn" },
    {
      kind: "table",
      head: ["Đoạn", "E_t (MPa)", "σ_pr + σ_tr (MPa)", "Tỷ lệ ĐK1", "σ_pmax (MPa)", "σ_tmax (MPa)", "Tỷ lệ ĐK2", "Kết quả"],
      widths: [14, 11, 13, 11, 13, 13, 11, 14],
      rows: v.sections.map((s) => [
        { text: s.name, tone: s.name === v.governingSection ? "strong" : "normal" },
        center(fixed(s.Et, 1)),
        center(fixed(s.sigmaPr + s.sigmaTr, 3)),
        center(ratioText(s.dk1Ratio)),
        center(fixed(s.sigmaPmax, 3)),
        center(fixed(s.sigmaTmax, 3)),
        center(ratioText(s.dk2Ratio)),
        center(s.strengthOk === "pass" ? "ĐẠT" : "KHÔNG ĐẠT", s.strengthOk)
      ])
    },
    { kind: "paragraph", text: `Đoạn bất lợi nhất: ${v.governingSection ?? ""}. E_t lớn làm giảm ứng suất tải trọng nhưng tăng ứng suất nhiệt, nên đoạn bất lợi nhất chọn theo tỷ lệ sử dụng, không theo E_t nhỏ nhất.` }
  ];
}

/** Toàn bộ điểm đo, kể cả điểm đã loại (phụ lục). */
export function pointsTable({ input, result }: DeflectionReport): Block[] {
  const withTemperature = input.points.some((p) => p.temperature !== undefined);
  const withLoad = hasPointLoads(input);
  const load = new Map(input.points.map((p) => [p.chainage, p.loadKN ?? (input.measurement.method === "fwd" ? input.measurement.loadKN : undefined)]));
  const temperature = new Map(input.points.map((p) => [p.chainage, p.temperature]));
  const outliers = result.sections.flatMap((s) => {
    const o = s.outlier;
    if (o === null) return [];
    const test = o.L === null || o.C === null ? "không phải các giá trị cực trị hoặc ngoài Bảng E.1" : `L_k = ${fixed(o.L, 3)}, C = ${fixed(o.C, 3)} (α = 0,05)`;
    return [`${s.name}: loại ${o.k1 + o.k2} điểm; ${test}; ${o.verdict === "justified" ? "đủ căn cứ loại" : "chưa đủ căn cứ loại"} theo Phụ lục E TCVN 8867:2025.`];
  });
  return [
    { kind: "paragraph", text: "Độ võng tính bằng 0,01 mm. Độ võng tính toán = hệ số tải × K_m × K_t × độ võng đo." },
    ...(outliers.length === 0 ? [] : [{ kind: "bullets" as const, items: outliers }]),
    {
      kind: "table",
      head: ["Lý trình", "Độ võng đo", ...(withTemperature ? ["Nhiệt độ (°C)"] : []), ...(withLoad ? ["Lực đo (kN)"] : []), "Hệ số tải", "K_t", "K_m", "Độ võng tính toán", "Đoạn"],
      widths: withTemperature ? (withLoad ? [17, 11, 11, 10, 10, 10, 9, 12, 10] : [18, 12, 12, 11, 11, 11, 13, 12]) : withLoad ? [18, 12, 12, 11, 11, 11, 13, 12] : [21, 14, 13, 13, 12, 15, 12],
      rows: result.points.map((p) => {
        const T = temperature.get(p.chainage);
        const P = load.get(p.chainage);
        return [
          chainageText(p.chainage),
          center(entered(p.measured)),
          ...(withTemperature ? [center(T === undefined ? "–" : entered(T))] : []),
          ...(withLoad ? [center(P === undefined ? "–" : entered(P))] : []),
          center(fixed(p.loadFactor, 4)),
          center(fixed(p.Kt, 4)),
          center(upTo(p.Km, 4)),
          center(fixed(p.corrected, 2)),
          p.excluded ? center("Đã loại", "strong") : center(String(p.section + 1))
        ];
      })
    }
  ];
}
