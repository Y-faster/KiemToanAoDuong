import { constructiveTrafficSchema, pavementInputSchema, type ConstructiveTraffic, type PavementInput } from "@kiemtoan/tccs39";
import type { ResolvedAlternative } from "./model";

/*
 * Bản nháp phương án → đầu vào của lõi. Hàm thuần: không đặt giá trị mặc định cho ô bắt buộc,
 * ô tùy chọn để trống thì bỏ khỏi đầu vào (lõi tự xử lý theo tiêu chuẩn, ví dụ P_s theo Điều 8.2.6).
 * Đầu vào cuối cùng luôn qua pavementInputSchema, nên schema của lõi là nơi quyết định hợp lệ.
 */

export interface InputIssue {
  /** Đường dẫn ô nhập, ví dụ "slab.hc", "subbaseLayers.0.E". */
  path: string;
  message: string;
}

export type BuildResult =
  | {
      ok: true;
      input: PavementInput;
      /** Số liệu cho kiểm tra cấu tạo; null khi thiếu t, η hoặc trục nặng nhất. */
      traffic: ConstructiveTraffic | null;
      trafficMissing: string[];
      trafficIssues: InputIssue[];
    }
  | { ok: false; missing: string[]; issues: InputIssue[] };

type Num = number | null;

type ZodIssue = { path: PropertyKey[]; message: string; code?: string; minimum?: unknown; maximum?: unknown; inclusive?: boolean };

/** Thông báo tiếng Việt cho lỗi khoảng giá trị; các lỗi khác giữ thông báo của schema lõi. */
export function toIssue(i: ZodIssue): InputIssue {
  const path = i.path.map(String).join(".");
  const fmt = (x: unknown) => String(x).replace(".", ",");
  if (i.code === "too_small" && (typeof i.minimum === "number" || typeof i.minimum === "bigint")) {
    return { path, message: i.inclusive ? `phải ≥ ${fmt(i.minimum)}` : `phải > ${fmt(i.minimum)}` };
  }
  if (i.code === "too_big" && (typeof i.maximum === "number" || typeof i.maximum === "bigint")) {
    return { path, message: i.inclusive ? `phải ≤ ${fmt(i.maximum)}` : `phải < ${fmt(i.maximum)}` };
  }
  return { path, message: i.message };
}

export function buildInput(d: ResolvedAlternative): BuildResult {
  const missing: string[] = [];
  const need = (path: string, v: Num): number => {
    if (v === null) {
      missing.push(path);
      return Number.NaN;
    }
    return v;
  };

  if (d.roadClass === null) missing.push("roadClass");
  if (d.shoulder === null) missing.push("shoulder");
  if (d.slab.aggregate === null) missing.push("slab.aggregate");
  if (d.base.type === null) missing.push("base.type");

  const top = {
    gammaR: need("gammaR", d.gammaR),
    Ne: need("Ne", d.Ne),
    Pm: need("Pm", d.Pm),
    Tg: need("Tg", d.Tg),
    L: need("L", d.L),
    B: need("B", d.B)
  };
  const slab = {
    hc: need("slab.hc", d.slab.hc),
    fr: need("slab.fr", d.slab.fr),
    EcTest: d.slab.EcTest,
    muC: need("slab.muC", d.slab.muC)
  };
  // Tấm trên mặt đường nhựa cũ (Điều 8.3.4): không có móng mới, móng dưới hay E_0; thay bằng E_t từng đoạn đo võng.
  const old = d.base.type === "old-asphalt";
  const sections = d.oldAsphaltSections ?? [];
  if (old && sections.length === 0) missing.push("oldAsphaltSections");
  const hb = old ? Number.NaN : need("base.hb", d.base.hb);
  const Eb = old ? Number.NaN : need("base.Eb", d.base.Eb);
  const bound = d.base.type !== null && !old && d.base.type !== "granular";
  const muB = bound ? need("base.muB", d.base.muB) : Number.NaN;
  const fbr = d.base.type === "lean-concrete" ? need("base.fbr", d.base.fbr) : Number.NaN;
  const subbaseLayers = (old ? [] : d.subbaseLayers).map((l, i) => ({
    h: need(`subbaseLayers.${i}.h`, l.h),
    E: need(`subbaseLayers.${i}.E`, l.E),
    ...(l.material === null ? {} : { material: l.material })
  }));
  const E0 = old ? null : need("E0", d.E0);

  if (missing.length > 0 || d.roadClass === null || d.shoulder === null || d.slab.aggregate === null || d.base.type === null) {
    return { ok: false, missing, issues: [] };
  }

  let base: PavementInput["base"];
  switch (d.base.type) {
    case "granular":
      base = { type: "granular", hb, Eb };
      break;
    case "cement-treated":
      base = { type: "cement-treated", hb, Eb, muB, asphaltInterlayer: d.base.asphaltInterlayer };
      break;
    case "asphalt":
      // Móng trên BTN không có lớp BTN cách ly riêng (U-12): schema của lõi chỉ nhận false.
      base = { type: "asphalt", hb, Eb, muB, asphaltInterlayer: false };
      break;
    case "lean-concrete":
      base = { type: "lean-concrete", hb, Eb, muB, fbr, asphaltInterlayer: d.base.asphaltInterlayer };
      break;
    case "old-asphalt":
      base = { type: "old-asphalt", sections };
      break;
  }

  const candidate = {
    roadClass: d.roadClass,
    ...top,
    ...(d.designLife === null ? {} : { designLife: d.designLife }),
    ...(d.Ps === null ? {} : { Ps: d.Ps }),
    ...(d.carriagewayWidth === null ? {} : { carriagewayWidth: d.carriagewayWidth }),
    ...(d.pavingWidth === null ? {} : { pavingWidth: d.pavingWidth }),
    shoulder: d.shoulder,
    slab: { ...slab, aggregate: d.slab.aggregate },
    base,
    subbaseLayers,
    E0,
    ...(d.joints === null ? {} : { joints: { tieBars: d.joints.tieBars, dowels: d.joints.dowels } })
  };

  const parsed = pavementInputSchema.safeParse(candidate);
  if (!parsed.success) {
    return { ok: false, missing: [], issues: parsed.error.issues.map(toIssue) };
  }

  const trafficMissing = (["designLife", "eta", "maxAxleLoad"] as const).filter((k) => d[k] === null);
  let traffic: ConstructiveTraffic | null = null;
  let trafficIssues: InputIssue[] = [];
  if (trafficMissing.length === 0) {
    const t = constructiveTrafficSchema.safeParse({ designLife: d.designLife, eta: d.eta, maxAxleLoad: d.maxAxleLoad });
    if (t.success) traffic = t.data;
    else trafficIssues = t.error.issues.map(toIssue);
  }
  return { ok: true, input: parsed.data, traffic, trafficMissing: [...trafficMissing], trafficIssues };
}
