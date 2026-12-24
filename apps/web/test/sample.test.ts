import { describe, expect, it } from "vitest";
import { buildInput } from "../lib/build-input";
import { SAMPLE_VEHICLES, sampleProject, sampleTraffic } from "../lib/sample";
import { buildTraffic, evaluateTraffic, resolveAlternative } from "../lib/traffic";
import { g3Input, g3Traffic } from "./g3";
import { g6Of } from "./golden";

describe("dự án mẫu", () => {
  it("số liệu trùng golden G3", () => {
    const segment = sampleProject().segments[0];
    const alt = segment?.alternatives[0];
    if (segment === undefined || alt === undefined) throw new Error("thiếu phương án");
    expect(alt.trafficLinked).toBe(true);
    const r = buildInput(resolveAlternative(alt, evaluateTraffic(segment.traffic)));
    if (!r.ok) throw new Error(JSON.stringify(r));
    expect(r.input).toEqual({ ...g3Input, designLife: g3Traffic.designLife });
    expect(r.traffic).toEqual(g3Traffic);
  });

  it("bảng quy đổi trục xe trùng golden G6 (thành phần xe)", () => {
    const golden = g6Of("vehicle-mix").input;
    expect(SAMPLE_VEHICLES).toEqual(golden.vehicleMix);
    const b = buildTraffic(sampleTraffic());
    if (!b.ok) throw new Error(JSON.stringify(b));
    // Cách thành phần xe không dùng n/3000 và phổ trục nhập tay của bảng tính.
    expect({ ...golden, ...b.input }).toEqual(golden);
    expect(b.input.nPer3000).toBeUndefined();
  });
});
