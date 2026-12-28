/*
 * Điều hướng bằng hash (#/p/<dự án>/s/<đoạn>/a/<phương án>, …/ho-so xuất hồ sơ của phương án, …/ne quy đổi trục xe, …/do-vong đo võng mặt đường cũ, …/toi-uu, …/so-sanh, …/gia sổ đơn giá): app xuất tĩnh một trang, không cần máy chủ,
 * vẫn dùng được nút Quay lại của trình duyệt và mở thẳng một phương án.
 */

export type Route =
  | { view: "projects" }
  | { view: "project"; projectId: string }
  | { view: "prices"; projectId: string }
  | { view: "segment"; projectId: string; segmentId: string }
  | { view: "traffic"; projectId: string; segmentId: string }
  | { view: "deflection"; projectId: string; segmentId: string }
  | { view: "optimize"; projectId: string; segmentId: string }
  | { view: "compare"; projectId: string; segmentId: string }
  | { view: "alternative"; projectId: string; segmentId: string; alternativeId: string }
  | { view: "report"; projectId: string; segmentId: string; alternativeId: string };

const SEG = "([^/]+)";

export function parseRoute(hash: string): Route {
  const h = hash.replace(/^#/, "");
  let m = new RegExp(`^/p/${SEG}/s/${SEG}/a/${SEG}/ho-so/?$`).exec(h);
  if (m?.[1] && m[2] && m[3]) return { view: "report", projectId: dec(m[1]), segmentId: dec(m[2]), alternativeId: dec(m[3]) };
  m = new RegExp(`^/p/${SEG}/s/${SEG}/a/${SEG}/?$`).exec(h);
  if (m?.[1] && m[2] && m[3]) return { view: "alternative", projectId: dec(m[1]), segmentId: dec(m[2]), alternativeId: dec(m[3]) };
  m = new RegExp(`^/p/${SEG}/s/${SEG}/ne/?$`).exec(h);
  if (m?.[1] && m[2]) return { view: "traffic", projectId: dec(m[1]), segmentId: dec(m[2]) };
  m = new RegExp(`^/p/${SEG}/s/${SEG}/do-vong/?$`).exec(h);
  if (m?.[1] && m[2]) return { view: "deflection", projectId: dec(m[1]), segmentId: dec(m[2]) };
  m = new RegExp(`^/p/${SEG}/s/${SEG}/toi-uu/?$`).exec(h);
  if (m?.[1] && m[2]) return { view: "optimize", projectId: dec(m[1]), segmentId: dec(m[2]) };
  m = new RegExp(`^/p/${SEG}/s/${SEG}/so-sanh/?$`).exec(h);
  if (m?.[1] && m[2]) return { view: "compare", projectId: dec(m[1]), segmentId: dec(m[2]) };
  m = new RegExp(`^/p/${SEG}/gia/?$`).exec(h);
  if (m?.[1]) return { view: "prices", projectId: dec(m[1]) };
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
    case "prices":
      return `#/p/${enc(r.projectId)}/gia`;
    case "traffic":
      return `#/p/${enc(r.projectId)}/s/${enc(r.segmentId)}/ne`;
    case "deflection":
      return `#/p/${enc(r.projectId)}/s/${enc(r.segmentId)}/do-vong`;
    case "optimize":
      return `#/p/${enc(r.projectId)}/s/${enc(r.segmentId)}/toi-uu`;
    case "compare":
      return `#/p/${enc(r.projectId)}/s/${enc(r.segmentId)}/so-sanh`;
    case "segment":
      return `#/p/${enc(r.projectId)}/s/${enc(r.segmentId)}`;
    case "alternative":
      return `#/p/${enc(r.projectId)}/s/${enc(r.segmentId)}/a/${enc(r.alternativeId)}`;
    case "report":
      return `#/p/${enc(r.projectId)}/s/${enc(r.segmentId)}/a/${enc(r.alternativeId)}/ho-so`;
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
