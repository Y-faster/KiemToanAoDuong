import { loadTccs39Data } from "@kiemtoan/tccs39";
import { describe, expect, it } from "vitest";
import { draftFromInput, newProject, newSegment } from "../lib/model";
import { currentEngine, parseProjectFile, serializeProject, suggestedFileName } from "../lib/project-file";
import { g3Input, g3Traffic } from "./g3";

function sample() {
  const p = newProject("Dự án mẫu – đường KCN", new Date("2026-12-19T00:00:00Z"), "p1");
  const s = { ...newSegment("Đoạn 1", "s1"), alternatives: [draftFromInput(g3Input, g3Traffic, "PA G3", "a1")] };
  return { ...p, segments: [s] };
}

describe("file dự án JSON", () => {
  const engine = currentEngine(loadTccs39Data(), "0.0.0+test");

  it("ghi phiên bản lõi và phiên bản từng bảng tra", () => {
    const json = JSON.parse(serializeProject(sample(), engine, new Date("2026-12-19T01:00:00Z")));
    expect(json.format).toBe("kiemtoan-aoduong/project");
    expect(json.engine.coreVersion).toBe("0.0.0+test");
    expect(json.engine.standard).toBe("TCCS 39:2022/TCĐBVN");
    expect(json.engine.data).toHaveLength(Object.keys(loadTccs39Data()).length);
    for (const d of json.engine.data) expect(d.dataVersion).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("lưu rồi mở: ra đúng dự án, không báo khác phiên bản", () => {
    const text = serializeProject(sample(), engine);
    const r = parseProjectFile(text, engine);
    if (!r.ok) throw new Error(r.message);
    expect(r.project).toEqual(sample());
    expect(r.coreChanged).toBe(false);
    expect(r.dataChanges).toEqual([]);
  });

  it("mở file lưu với bảng tra khác phiên bản: báo từng bảng", () => {
    const json = JSON.parse(serializeProject(sample(), engine));
    json.engine.data[0].dataVersion = "0.0.1";
    json.engine.coreVersion = "cũ";
    const r = parseProjectFile(JSON.stringify(json), engine);
    if (!r.ok) throw new Error(r.message);
    expect(r.coreChanged).toBe(true);
    expect(r.dataChanges).toEqual([
      { id: json.engine.data[0].id, saved: "0.0.1", current: engine.data[0]?.dataVersion, savedReviewed: true, currentReviewed: true }
    ]);
  });

  it("file lưu khi bảng tra chưa được soát: báo dù cùng phiên bản", () => {
    const json = JSON.parse(serializeProject(sample(), engine));
    json.engine.data[1].reviewedByEngineer = false;
    const r = parseProjectFile(JSON.stringify(json), engine);
    if (!r.ok) throw new Error(r.message);
    expect(r.dataChanges).toMatchObject([{ id: json.engine.data[1].id, savedReviewed: false, currentReviewed: true }]);
  });

  it("từ chối file không phải dự án, sai định dạng hoặc sai cấu trúc", () => {
    expect(parseProjectFile("{", engine).ok).toBe(false);
    expect(parseProjectFile(JSON.stringify({ a: 1 }), engine).ok).toBe(false);
    const json = JSON.parse(serializeProject(sample(), engine));
    expect(parseProjectFile(JSON.stringify({ ...json, formatVersion: 99 }), engine)).toMatchObject({ ok: false, message: expect.stringContaining("99") });
    json.project.segments[0].alternatives[0].slab.hc = "0,24";
    expect(parseProjectFile(JSON.stringify(json), engine)).toMatchObject({ ok: false, message: expect.stringContaining("slab.hc") });
  });

  it("tên file gợi ý không dấu", () => {
    expect(suggestedFileName(sample())).toBe("du-an-mau-duong-kcn.kcad.json");
    expect(suggestedFileName({ ...sample(), name: "  " })).toBe("du-an.kcad.json");
  });
});
