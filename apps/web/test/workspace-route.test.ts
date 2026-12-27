import { describe, expect, it } from "vitest";
import { newAlternative, newProject, newSegment } from "../lib/model";
import { formatRoute, parseRoute, type Route } from "../lib/route";
import { emptyWorkspace, nextName, readWorkspace, reduce } from "../lib/workspace";

describe("điều hướng bằng hash", () => {
  const routes: Route[] = [
    { view: "projects" },
    { view: "project", projectId: "p 1" },
    { view: "prices", projectId: "p/1" },
    { view: "segment", projectId: "p", segmentId: "s/1" },
    { view: "traffic", projectId: "p", segmentId: "s/1" },
    { view: "optimize", projectId: "p", segmentId: "s" },
    { view: "compare", projectId: "p", segmentId: "s" },
    { view: "alternative", projectId: "p", segmentId: "s", alternativeId: "a" }
  ];
  it.each(routes)("ghi rồi đọc lại: %o", (r) => expect(parseRoute(formatRoute(r))).toEqual(r));
  it("hash lạ → danh sách dự án", () => expect(parseRoute("#/xyz")).toEqual({ view: "projects" }));
});

describe("không gian làm việc", () => {
  const t = new Date("2026-12-19T02:00:00Z");
  it("thêm dự án → đoạn → phương án, sửa, xóa", () => {
    let ws = reduce(emptyWorkspace, { type: "add-project", project: newProject("DA", t, "p") }, t);
    ws = reduce(ws, { type: "add-segment", projectId: "p", segment: newSegment("Đoạn 1", "s") }, t);
    ws = reduce(ws, { type: "add-alternative", projectId: "p", segmentId: "s", alternative: newAlternative("PA 1", "a") }, t);
    ws = reduce(ws, { type: "update-alternative", projectId: "p", segmentId: "s", alternative: { ...newAlternative("PA 1", "a"), E0: 40 } }, t);
    expect(ws.projects[0]?.segments[0]?.alternatives[0]?.E0).toBe(40);
    ws = reduce(ws, { type: "update-segment", projectId: "p", segmentId: "s", patch: { chainage: "Km0+000 – Km0+500" } }, t);
    expect(ws.projects[0]?.segments[0]?.chainage).toBe("Km0+000 – Km0+500");
    ws = reduce(ws, { type: "remove-alternative", projectId: "p", segmentId: "s", alternativeId: "a" }, t);
    expect(ws.projects[0]?.segments[0]?.alternatives).toEqual([]);
    ws = reduce(ws, { type: "remove-segment", projectId: "p", segmentId: "s" }, t);
    ws = reduce(ws, { type: "remove-project", projectId: "p" }, t);
    expect(ws).toEqual(emptyWorkspace);
  });
  it("dữ liệu lưu hỏng không làm sập app; dự án đọc được vẫn giữ", () => {
    expect(readWorkspace("{bad")).toEqual({ workspace: emptyWorkspace, dropped: 0, broken: true });
    expect(readWorkspace(null)).toEqual({ workspace: emptyWorkspace, dropped: 0, broken: false });
    const good = newProject("DA", t, "p");
    expect(readWorkspace(JSON.stringify({ projects: [{}, good] }))).toEqual({ workspace: { projects: [good] }, dropped: 1, broken: false });
  });
  it("tên kế tiếp không trùng", () => expect(nextName("Phương án", ["Phương án 2"])).toBe("Phương án 3"));
});
