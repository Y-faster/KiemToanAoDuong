import { describe, expect, it } from "vitest";
import { buildInput } from "../lib/build-input";
import { sampleProject } from "../lib/sample";
import { g3Input, g3Traffic } from "./g3";

describe("dự án mẫu", () => {
  it("số liệu trùng golden G3", () => {
    const alt = sampleProject().segments[0]?.alternatives[0];
    if (alt === undefined) throw new Error("thiếu phương án");
    const r = buildInput(alt);
    if (!r.ok) throw new Error(JSON.stringify(r));
    expect(r.input).toEqual({ ...g3Input, designLife: g3Traffic.designLife });
    expect(r.traffic).toEqual(g3Traffic);
  });
});
