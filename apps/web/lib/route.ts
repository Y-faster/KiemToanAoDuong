/*
 * Điều hướng bằng hash (#/p/<dự án>/s/<đoạn>/a/<phương án>): app xuất tĩnh một trang, không cần máy chủ,
 * vẫn dùng được nút Quay lại của trình duyệt và mở thẳng một phương án.
 */

export type Route =
  | { view: "projects" }
  | { view: "project"; projectId: string }
  | { view: "segment"; projectId: string; segmentId: string }
  | { view: "alternative"; projectId: string; segmentId: string; alternativeId: string };

const SEG = "([^/]+)";

export function parseRoute(hash: string): Route {
  const h = hash.replace(/^#/, "");
  let m = new RegExp(`^/p/${SEG}/s/${SEG}/a/${SEG}/?$`).exec(h);
  if (m?.[1] && m[2] && m[3]) return { view: "alternative", projectId: dec(m[1]), segmentId: dec(m[2]), alternativeId: dec(m[3]) };
  m = new RegExp(`^/p/${SEG}/s/${SEG}/?$`).exec(h);
  if (m?.[1] && m[2]) return { view: "segment", projectId: dec(m[1]), segmentId: dec(m[2]) };
  m = new RegExp(`^/p/${SEG}/?$`).exec(h);
  if (m?.[1]) return { view: "project", projectId: dec(m[1]) };
  return { view: "projects" };
}

export function formatRoute(r: Route): string {
  switch (r.view) {
    case "projects":
      return "#/";
    case "project":
      return `#/p/${enc(r.projectId)}`;
    case "segment":
      return `#/p/${enc(r.projectId)}/s/${enc(r.segmentId)}`;
    case "alternative":
      return `#/p/${enc(r.projectId)}/s/${enc(r.segmentId)}/a/${enc(r.alternativeId)}`;
  }
}

function dec(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

const enc = encodeURIComponent;
