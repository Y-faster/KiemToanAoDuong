import { z } from "zod";
import { CalcError } from "@kiemtoan/pave-common";
import baseRequirementsJson from "../data/base-requirements.json" with { type: "json" };
import coefficientsJson from "../data/coefficients.json" with { type: "json" };
import concreteModulusJson from "../data/concrete-modulus.json" with { type: "json" };
import constructionLiftsJson from "../data/construction-lifts.json" with { type: "json" };
import deflectionProcessingJson from "../data/deflection-processing.json" with { type: "json" };
import dowelsJson from "../data/dowels.json" with { type: "json" };
import laneDistributionJson from "../data/lane-distribution.json" with { type: "json" };
import lateralDistributionJson from "../data/lateral-distribution.json" with { type: "json" };
import reliabilityJson from "../data/reliability.json" with { type: "json" };
import slabThicknessReferenceJson from "../data/slab-thickness-reference.json" with { type: "json" };
import thermalExpansionJson from "../data/thermal-expansion.json" with { type: "json" };
import tieBarsJson from "../data/tie-bars.json" with { type: "json" };
import trafficClassesJson from "../data/traffic-classes.json" with { type: "json" };

/*
 * Bảng tra TCCS 39:2022 (packages/tccs39/data). Import tĩnh để lõi chạy được cả trong trình duyệt
 * (không đọc file lúc chạy). Mọi schema là strictObject: gõ sai tên trường là lỗi.
 */

const src = z.string().trim().min(1);
const note = z.string().optional();
const range = z.strictObject({ min: z.number(), max: z.number() });
const openRange = z.strictObject({ min: z.number(), max: z.number().nullable() });
const roadClass = z.enum(["expressway", "I", "II", "III", "IV", "V", "VI"]);
const trafficKey = z.enum(["light", "medium", "heavy", "very-heavy", "extreme"]);
const shoulderKey = z.enum(["same-thickness", "thinner", "flexible"]);
const baseType = z.enum(["granular", "cement-treated", "lean-concrete", "asphalt"]);

function dataFile<Id extends string, R extends z.ZodType, X extends z.ZodRawShape>(id: Id, record: R, extra: X) {
  return z.strictObject({
    id: z.literal(id),
    title: src,
    standard: z.literal("TCCS 39:2022/TCĐBVN"),
    dataVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
    source: src,
    extractedAt: z.iso.date(),
    verifiedAgainst: src,
    reviewedByEngineer: z.boolean(),
    /** Ai soát và ngày soát; bắt buộc khi reviewedByEngineer = true. */
    reviewedBy: src.optional(),
    reviewedAt: z.iso.date().optional(),
    note,
    records: z.array(record).min(1),
    ...extra
  });
}

export const trafficClassesSchema = dataFile(
  "traffic-classes",
  z.strictObject({ key: trafficKey, label: src, NeMin: z.number().nullable(), NeMax: z.number().nullable(), source: src }),
  { boundaryRule: z.strictObject({ value: src, engineeringJudgment: z.boolean(), source: src }) }
);

export const slabThicknessReferenceSchema = dataFile(
  "slab-thickness-reference",
  z.strictObject({
    roadClasses: z.array(roadClass).min(1),
    extreme: openRange.nullable(),
    "very-heavy": openRange.nullable(),
    heavy: openRange.nullable(),
    medium: openRange.nullable(),
    light: openRange.nullable(),
    source: src
  }),
  { unit: z.literal("cm") }
);

export const baseRequirementsSchema = dataFile(
  "base-requirements",
  z.strictObject({
    trafficClasses: z.array(trafficKey).min(1),
    allowedBaseTypes: z.array(baseType).min(1),
    requirements: z.strictObject({
      Rc7MPa: z.number().optional(),
      Rc28MPa: z.number().optional(),
      fbrMinMPa: z.number().optional(),
      cementTreatedRc14MPa: z.number().optional(),
      asphaltMarshallKN: z.number().optional(),
      CBRMinPct: z.number().optional()
    }),
    testStandards: z.array(src),
    source: src
  }),
  {
    baseThicknessRangesM: z.array(z.strictObject({ baseType, min: z.number(), max: z.number(), source: src })),
    baseTypeRank: z.strictObject({
      value: z.strictObject({ granular: z.number(), "cement-treated": z.number(), asphalt: z.number(), "lean-concrete": z.number() }),
      engineeringJudgment: z.literal(true),
      source: src,
      note
    }),
    /** Lớp phủ bắt buộc trên mặt móng trên theo loại móng – Điều 5.2.4. Loại móng không có bản ghi: điều khoản không nêu. */
    baseSurfaceLayers: z
      .array(
        z.strictObject({
          baseType,
          /** Mã công tác khối lượng tương ứng (`rigidQuantities`). */
          work: z.enum(["asphalt-interlayer", "tack-coat", "separation-layer"]),
          /** Các cách làm được phép (chọn một). */
          options: z
            .array(
              z.strictObject({
                /** Tên vật liệu / cách làm (tiếng Việt, theo lời văn điều khoản). */
                material: z.string().trim().min(1),
                minThicknessM: z.number().positive().optional(),
                minRateLPerM2: z.number().positive().optional(),
                applications: z.number().int().positive().optional()
              })
            )
            .min(1),
          source: src
        })
      )
      .refine((rs) => new Set(rs.map((r) => r.baseType)).size === rs.length, "Mỗi loại móng chỉ một bản ghi Điều 5.2.4"),
    subbase: z.strictObject({
      requiredForTrafficClasses: z.array(trafficKey),
      source: src,
      material: z.array(z.strictObject({ trafficClasses: z.array(trafficKey), options: z.array(src), source: src })),
      thicknessRangesM: z.array(
        z.strictObject({ material: z.enum(["granular", "cement-treated"]), min: z.number(), max: z.number(), source: src })
      )
    })
  }
);

/** Chiều dày một lớp thi công của lớp móng: ngoài TCCS 39 (TCVN 8858, TCVN 8859), chỉ để thông tin và lọc theo lựa chọn của kỹ sư. */
export const constructionLiftsSchema = dataFile(
  "construction-lifts",
  z.strictObject({ material: z.enum(["granular", "cement-treated"]), /** Mức thông thường khi nhỏ hơn maxLiftM; dày hơn mức này cần thiết bị lu hiện đại. */ usualLiftM: z.number().positive().optional(), maxLiftM: z.number().positive(), source: src }),
  { outsideStandard: z.literal(true) }
).extend({ standard: z.literal("TCVN 8858:2023; TCVN 8859:2023") });

const chartLines = z.strictObject({ cold: z.array(z.number().positive()), hot: z.array(z.number().positive()), source: src });

/** Xử lý số liệu đo võng trước khi tính E_t (TCVN 8867): ngoài TCCS 39, bổ sung cho Điều 8.3.4. */
export const deflectionProcessingSchema = dataFile(
  "deflection-processing",
  z.strictObject({ n: z.number().int().min(3), /** C ứng với k = 1, 2, … điểm nghi ngờ. */ C: z.array(z.number().positive()).min(1), source: src }),
  {
    outsideStandard: z.literal(true),
    outlier: z.strictObject({ alpha: z.number(), suggestMaxPoints: z.number().int().positive(), engineeringJudgment: z.literal(true), source: src, note }),
    standardAxle: z.strictObject({ loadKN: z.number(), tolerance: z.number(), pressureMPa: z.number(), diameterCm: z.number(), contactDiameterFactor: z.number(), diameterExponent: z.number(), source: src }),
    fwd: z.strictObject({ loadKN: z.number(), plateRadiusM: z.number(), source: src }),
    temperature: z.strictObject({
      referenceC: z.number(),
      /** K(t) đọc từ Hình D.1 (granular), D.2 (cemented): trị ở hai đầu trục nhiệt độ, theo thứ tự thicknessM. */
      chart: z.strictObject({ pivotC: z.number(), coldC: z.number(), hotC: z.number(), thicknessM: z.array(z.number()).min(2), granular: chartLines, cemented: chartLines, engineeringJudgment: z.literal(true), note }),
      minThicknessM: z.number(),
      maxThicknessM: z.number(),
      maxMeasuringC: z.number(),
      source: src,
      note
    }),
    seasonFactors: z.array(
      z.strictObject({
        region: z.enum(["north", "central", "south"]),
        surface: z.enum(["sealed", "cracked"]),
        factors: z.strictObject({ "feb-apr": z.number(), "may-sep": z.number(), "oct-jan": z.number() }),
        source: src
      })
    ),
    seasonNote: src,
    reliabilityK: z.array(z.strictObject({ roadClasses: z.array(roadClass).min(1), K: z.number(), source: src })),
    longitudinalCutDepth: z.strictObject({ ratio: z.number().positive(), ratioText: z.string().min(1), engineeringJudgment: z.literal(true), source: src, note }),
    sections: z.strictObject({
      minLengthM: z.number(),
      minPointsPerLane: z.number().int(),
      mergeTolerance: z.strictObject({ dense: z.number(), other: z.number() }),
      source: src,
      note
    })
  }
).extend({ standard: z.literal("TCVN 8867:2025") });

export const tieBarsSchema = dataFile(
  "tie-bars",
  z.strictObject({
    hMinMm: z.number(),
    hMaxMm: z.number().nullable(),
    diameterMm: z.number(),
    lengthMm: z.number(),
    spacing: z.array(z.strictObject({ distanceM: z.number(), spacingMm: z.number() })).min(1),
    source: src
  }),
  {}
);

export const dowelsSchema = dataFile(
  "dowels",
  z.strictObject({
    hMm: z.number(),
    hIsMinimum: z.boolean().optional(),
    diameterMm: range,
    minLengthMm: z.number(),
    maxSpacingMm: z.number(),
    source: src
  }),
  {
    edgeDistanceMm: z.strictObject({ min: z.number(), max: z.number(), source: src }),
    requiredWhen: z.strictObject({
      trafficClasses: z.array(trafficKey),
      locations: z.array(src),
      source: src,
      /** Loại khe ngang luôn có thanh truyền lực, không phụ thuộc quy mô: khe ngừng thi công (6.2.2), khe dãn (6.2.5). */
      joints: z.array(z.strictObject({ joint: z.enum(["construction", "expansion"]), source: src, note }))
    })
  }
);

export const reliabilitySchema = dataFile(
  "reliability",
  z.strictObject({
    roadClasses: z.array(roadClass).min(1),
    safety: src,
    designLifeYears: range,
    reliabilityPct: range,
    gammaR: range,
    source: src
  }),
  {}
);

export const thermalExpansionSchema = dataFile(
  "thermal-expansion",
  z.strictObject({
    aggregate: z.enum(["silica", "sandstone", "gravel", "granite", "limestone"]),
    label: src,
    alphaC: z.number().positive(),
    source: src
  }),
  { unit: z.literal("1/°C") }
);

export const concreteModulusSchema = dataFile(
  "concrete-modulus",
  z.strictObject({ frMPa: z.number(), RcMPa: z.number(), EcMPa: z.number(), source: src }),
  { interpolation: z.strictObject({ method: z.literal("linear"), engineeringJudgment: z.boolean(), source: src }) }
);

export const laneDistributionSchema = dataFile(
  "lane-distribution",
  z.strictObject({
    roadType: z.enum(["expressway", "other"]),
    lanesPerDirection: z.number().int().positive(),
    lanesIsMinimum: z.boolean().optional(),
    fL: range.nullable(),
    source: src
  }),
  { directionFactor: z.strictObject({ min: z.number(), max: z.number(), source: src }) }
);

export const lateralDistributionSchema = dataFile(
  "lateral-distribution",
  z.strictObject({
    roadClasses: z.array(roadClass),
    tollPlaza: z.boolean(),
    carriagewayWidthM: z.strictObject({ gt: z.number().nullable(), lte: z.number().nullable() }).nullable(),
    eta: range,
    source: src
  }),
  {}
);

// coefficients.json: mỗi `key` một dạng, tách bằng discriminated union.
const scalar = <K extends string>(key: K) =>
  z.strictObject({
    key: z.literal(key),
    value: z.number(),
    unit: src,
    source: src,
    /** Giá trị không lấy từ TCCS 39: giả định (người dùng ghi đè được) hoặc nguồn tiêu chuẩn khác. */
    assumption: z.boolean().optional(),
    outsideStandard: z.boolean().optional(),
    note
  });
const bounds = <K extends string>(key: K, unit: boolean) =>
  z.strictObject({
    key: z.literal(key),
    min: z.number(),
    max: z.number(),
    ...(unit ? { unit: src } : {}),
    source: src,
    note
  });

export const coefficientSchema = z.discriminatedUnion("key", [
  scalar("Ps"),
  scalar("axleEquivalenceExponent"),
  z.strictObject({ key: z.literal("PmTypical"), value: z.array(z.number()).min(1), unit: src, source: src, note }),
  z.strictObject({
    key: z.literal("kr"),
    cases: z.strictObject({ "same-thickness": z.number(), thinner: z.number(), flexible: z.number() }),
    unit: src,
    source: src,
    note
  }),
  z.strictObject({ key: z.literal("kc"), cases: z.record(roadClass, z.number()), unit: src, source: src, note }),
  z.strictObject({
    key: z.literal("lambda"),
    cases: z.strictObject({ slab: z.number(), "lean-concrete-base": z.number() }),
    unit: src,
    source: src,
    note
  }),
  z.strictObject({
    key: z.literal("ktRegression"),
    sets: z.array(z.strictObject({ at: z.number(), bt: z.number(), ct: z.number() })).length(2),
    rule: z.literal("max"),
    source: src,
    note
  }),
  scalar("muCDefault"),
  scalar("muBClause"),
  scalar("knWithAsphaltInterlayer"),
  z.strictObject({
    key: z.literal("frMin"),
    cases: z
      .array(
        z.union([
          z.strictObject({ value: z.number(), when: src, roadClasses: z.array(roadClass), trafficClasses: z.array(trafficKey) }),
          z.strictObject({ value: z.number(), when: src, trafficClasses: z.array(trafficKey).min(1), singleAxleMaxKN: z.number() }),
          z.strictObject({ value: z.number(), when: src, otherwise: z.literal(true) })
        ])
      )
      .min(1),
    unit: src,
    source: src,
    /** Quy tắc xét trục đơn (U-14) là nhận định của kỹ sư. */
    engineeringJudgment: z.boolean(),
    note
  }),
  scalar("fbrMin"),
  z.strictObject({
    key: z.literal("Tg"),
    cases: z.strictObject({ north: z.number(), south: z.number(), central: range }),
    unit: src,
    source: src,
    note
  }),
  scalar("abrasionAllowance"),
  z.strictObject({
    key: z.literal("baseWidening"),
    cases: z.strictObject({ simple: z.number(), slipForm: z.number() }),
    unit: src,
    source: src,
    note
  }),
  bounds("slabWidth", true),
  z.strictObject({
    key: z.literal("slabLength"),
    min: z.number(),
    max: z.number(),
    southMax: z.number(),
    southRecommended: z.number(),
    unit: src,
    source: src,
    note
  }),
  scalar("slabLengthWidthRatioMax"),
  scalar("outerLaneExtraWidth"),
  z.strictObject({
    key: z.literal("shoulderSameStructure"),
    roadClasses: z.array(roadClass),
    trafficClasses: z.array(trafficKey),
    requiredKr: shoulderKey,
    source: src,
    note
  }),
  z.strictObject({
    key: z.literal("longitudinalCutDepthRatio"),
    cases: z.strictObject({ granular: z.number(), bound: z.number() }),
    unit: src,
    source: src,
    note
  }),
  z.strictObject({
    key: z.literal("contractionCutDepthRatio"),
    cases: z.strictObject({ withDowel: range, withoutDowel: range }),
    unit: src,
    source: src,
    note
  }),
  bounds("contractionCutWidthMm", false),
  bounds("constructionJointCutDepthRatio", true),
  bounds("constructionJointCutWidthMm", false),
  scalar("longitudinalFalseJointPavingWidth"),
  bounds("expansionJointWidthMm", false),
  bounds("expansionJointSpacingSlabLengths", false),
  scalar("steelDensity"),
  scalar("pourLengthPerDay"),
  z.strictObject({ key: z.literal("deflectionFWD"), value: z.strictObject({ numerator: z.number() }), source: src, note }),
  z.strictObject({
    key: z.literal("deflectionBenkelman"),
    value: z.strictObject({ coefficient: z.number(), exponent: z.number() }),
    source: src,
    note
  }),
  z.strictObject({
    key: z.literal("deflectionCharacteristic"),
    value: z.strictObject({ stdMultiplier: z.number() }),
    source: src,
    note
  })
]);
export type Coefficient = z.infer<typeof coefficientSchema>;

export const coefficientsSchema = dataFile("coefficients", coefficientSchema, {}).refine(
  (f) => new Set(f.records.map((r) => r.key)).size === coefficientSchema.options.length,
  { message: "coefficients.json phải có đúng một bản ghi cho mỗi key" }
);

export const tccs39DataSchema = z.strictObject({
  baseRequirements: baseRequirementsSchema,
  coefficients: coefficientsSchema,
  concreteModulus: concreteModulusSchema,
  constructionLifts: constructionLiftsSchema,
  deflectionProcessing: deflectionProcessingSchema,
  dowels: dowelsSchema,
  laneDistribution: laneDistributionSchema,
  lateralDistribution: lateralDistributionSchema,
  reliability: reliabilitySchema,
  slabThicknessReference: slabThicknessReferenceSchema,
  thermalExpansion: thermalExpansionSchema,
  tieBars: tieBarsSchema,
  trafficClasses: trafficClassesSchema
}).superRefine((all, ctx) => {
  for (const [name, file] of Object.entries(all)) {
    if (file.reviewedByEngineer && (file.reviewedBy === undefined || file.reviewedAt === undefined)) {
      ctx.addIssue({ code: "custom", path: [name], message: "reviewedByEngineer = true phải kèm reviewedBy và reviewedAt" });
    }
  }
});
export type Tccs39Data = z.infer<typeof tccs39DataSchema>;

/** Toàn bộ JSON thô, để test schema. */
export const rawTccs39Data: Readonly<Record<keyof Tccs39Data, unknown>> = {
  baseRequirements: baseRequirementsJson,
  coefficients: coefficientsJson,
  concreteModulus: concreteModulusJson,
  constructionLifts: constructionLiftsJson,
  deflectionProcessing: deflectionProcessingJson,
  dowels: dowelsJson,
  laneDistribution: laneDistributionJson,
  lateralDistribution: lateralDistributionJson,
  reliability: reliabilityJson,
  slabThicknessReference: slabThicknessReferenceJson,
  thermalExpansion: thermalExpansionJson,
  tieBars: tieBarsJson,
  trafficClasses: trafficClassesJson
};

/** Kiểm tra schema toàn bộ bảng tra. Ném CalcError(DATA_SCHEMA) nếu sai. */
export function parseTccs39Data(raw: unknown): Tccs39Data {
  const parsed = tccs39DataSchema.safeParse(raw);
  if (!parsed.success) {
    throw new CalcError("DATA_SCHEMA", "Bảng tra TCCS 39 sai schema", { issues: parsed.error.issues });
  }
  return parsed.data;
}

let cache: Tccs39Data | undefined;
/** Bảng tra đã kiểm schema (kiểm một lần, dùng lại). */
export function loadTccs39Data(): Tccs39Data {
  cache ??= parseTccs39Data(rawTccs39Data);
  return cache;
}

/** Tra một hệ số theo key, kiểu được thu hẹp theo key. */
export function coefficient<K extends Coefficient["key"]>(data: Tccs39Data, key: K): Extract<Coefficient, { key: K }> {
  for (const r of data.coefficients.records) {
    if (isKey(r, key)) return r;
  }
  throw new CalcError("MISSING_DATA", `coefficients.json thiếu key ${key}`, { key });
}

function isKey<K extends Coefficient["key"]>(r: Coefficient, key: K): r is Extract<Coefficient, { key: K }> {
  return r.key === key;
}
