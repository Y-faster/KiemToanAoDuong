import { readFileSync } from "node:fs";
import { join } from "node:path";
import { trafficInputSchema, type TrafficInput } from "@kiemtoan/tccs39";
import { z } from "zod";
import { newTraffic, type TrafficDraft } from "../lib/model";

const GOLDEN = join(import.meta.dirname, "..", "..", "..", "packages", "tccs39", "test", "golden");
export const readGolden = (file: string): unknown => JSON.parse(readFileSync(join(GOLDEN, file), "utf8"));

const g6Case = z.looseObject({ input: z.unknown(), expected: z.looseObject({ Ne: z.number() }) });
const g6 = z.looseObject({ cases: z.looseObject({ "vehicle-mix": g6Case, "axle-spectrum": g6Case }) }).parse(readGolden("G6-ne.json"));

export function g6Of(source: TrafficInput["axleSource"]): { input: TrafficInput; Ne: number } {
  const c = g6.cases[source];
  return { input: trafficInputSchema.parse(c.input), Ne: c.expected.Ne };
}

export function trafficDraftOf(i: TrafficInput): TrafficDraft {
  return {
    ...newTraffic(),
    ADTT: i.ADTT,
    designLife: i.designLife,
    gr: i.gr,
    kch: i.kch,
    fL: i.fL,
    nPer3000: i.nPer3000 ?? null,
    eta: i.eta,
    axleSource: i.axleSource,
    axleSpectrum: (i.axleSpectrum ?? []).map((g, k) => ({ id: `g${k}`, ...g })),
    vehicleMix: (i.vehicleMix ?? []).map((v, k) => ({ id: `v${k}`, ...v }))
  };
}
