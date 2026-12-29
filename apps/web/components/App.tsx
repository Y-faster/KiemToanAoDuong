"use client";

import { loadTccs39Data } from "@kiemtoan/tccs39";
import { Button, FxToggle, Panel } from "@kiemtoan/ui";
import { BookOpen, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useReducer, useState, type ReactNode } from "react";
import { claimTab, isActiveTab, useIsActiveTab } from "../lib/active-tab";
import { navigate, useIsClient, useRoute } from "../lib/browser";
import { coreVersion } from "../lib/project-file";
import { formatRoute, type Route } from "../lib/route";
import { WORKSPACE_STORAGE_KEY, backupKey, readWorkspace, reduce, type Action, type Workspace } from "../lib/workspace";
import { AlternativeView } from "./views/AlternativeView";
import { CompareView } from "./views/CompareView";
import { DeflectionView } from "./views/DeflectionView";
import { NoticeBanner, type Notice } from "./views/NoticeBanner";
import { OptimizeView } from "./views/OptimizeView";
import { PriceBookView } from "./views/PriceBookView";
import { ProjectView } from "./views/ProjectView";
import { ProjectsView } from "./views/ProjectsView";
import { ReportView } from "./views/ReportView";
import { SegmentView } from "./views/SegmentView";
import { TrafficView } from "./views/TrafficView";

/** Phạm vi ảnh hưởng của các bảng tra chỉ dùng cho một phần tính toán. */
const UNREVIEWED_SCOPE: Partial<Record<string, string>> = {
  "construction-lifts": ": chỉ dùng để đếm lớp thi công ở màn Tối ưu, không ảnh hưởng ĐK1–3 và kiểm tra cấu tạo",
  "deflection-processing": ": chỉ dùng cho phương án đặt tấm trên mặt đường nhựa cũ; các phương án khác không bị ảnh hưởng"
};

/** Vỏ ứng dụng: chỉ dựng trên trình duyệt vì dữ liệu nằm trong localStorage và file của người dùng. */
export function App() {
  const isClient = useIsClient();
  if (!isClient) return <p className="p-8 text-ink-2">Đang mở…</p>;
  return <WorkspaceApp />;
}

interface Loaded {
  workspace: Workspace;
  notice: Notice | null;
}

/** Nhận quyền ghi rồi đọc dữ liệu trình duyệt; đọc không trọn vẹn thì sao lưu chuỗi gốc sang khóa riêng trước khi app ghi lại. */
function loadWorkspace(): Loaded {
  claimTab();
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
  } catch {
    return { workspace: readWorkspace(null).workspace, notice: { tone: "near", title: "Trình duyệt chặn lưu dữ liệu", lines: ["Dự án chỉ giữ trong phiên này: lưu file JSON để không mất."] } };
  }
  const r = readWorkspace(raw);
  if (raw === null || (!r.broken && r.dropped === 0)) return { workspace: r.workspace, notice: null };
  const key = backupKey();
  let saved: boolean;
  try {
    window.localStorage.setItem(key, raw);
    saved = true;
  } catch {
    saved = false;
  }
  return {
    workspace: r.workspace,
    notice: {
      tone: "fail",
      title: r.broken ? "Dữ liệu lưu trên trình duyệt bị hỏng, không đọc được" : `${r.dropped} dự án lưu trên trình duyệt không đọc được và đã bị bỏ qua`,
      lines: [saved ? `Bản gốc đã sao lưu ở khóa ${key} của trình duyệt; gửi lại cho người hỗ trợ nếu cần khôi phục.` : "Không sao lưu được bản gốc (trình duyệt hết dung lượng)."]
    }
  };
}

export interface AppContext {
  workspace: Workspace;
  dispatch: (a: Action) => void;
  notify: (n: Notice | null) => void;
}

function WorkspaceApp() {
  const [initial] = useState(loadWorkspace);
  const [workspace, dispatch] = useReducer((ws: Workspace, a: Action) => reduce(ws, a), initial.workspace);
  const [notice, setNotice] = useState<Notice | null>(initial.notice);
  const route = useRoute();
  const active = useIsActiveTab();

  useEffect(() => {
    if (!isActiveTab()) return;
    try {
      window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspace));
    } catch {
      // Trình duyệt chặn lưu (chế độ riêng tư, hết dung lượng): vẫn làm việc được, nhắc lưu file JSON.
    }
  }, [workspace]);

  const unreviewed = useMemo(() => Object.values(loadTccs39Data()).filter((f) => !f.reviewedByEngineer), []);
  const ctx: AppContext = { workspace, dispatch, notify: setNotice };
  const crumbs = breadcrumbs(workspace, route);

  if (!active) return <InactiveTab />;

  return (
    <div className="mx-auto grid max-w-[96rem] grid-cols-1 gap-4 p-4 lg:p-6 print:block print:max-w-none print:p-0">
      <header className="glass-shell rounded-card flex print:hidden flex-wrap items-center justify-between gap-3 px-5 py-3">
        <div className="grid gap-0.5">
          <p className="text-caption font-semibold tracking-wide text-std-rigid">TCCS 39:2022/TCĐBVN · áo đường cứng BTXM</p>
          <nav aria-label="Đường dẫn" className="flex flex-wrap items-center gap-1 text-title font-semibold">
            {crumbs.map((c, i) => (
              <span key={i} className="flex items-center gap-1">
                {i > 0 && <ChevronRight aria-hidden size={16} className="text-ink-2" />}
                {i < crumbs.length - 1 ? (
                  <a href={formatRoute(c.route)} className="text-ink-2 hover:text-ink">
                    {c.label}
                  </a>
                ) : (
                  <span aria-current="page">{c.label}</span>
                )}
              </span>
            ))}
          </nav>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {/* Đường dẫn tương đối để dùng được khi app đặt ở thư mục con; mở thẻ mới để không mất ô đang nhập ở màn Tối ưu. */}
          <a href="huong-dan/" target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 text-dense text-primary-text underline-offset-4 hover:underline">
            <BookOpen aria-hidden size={16} /> Hướng dẫn sử dụng
          </a>
          <FxToggle />
        </div>
      </header>
      {unreviewed.length > 0 && (
        <NoticeBanner
          notice={{
            tone: "fail",
            title: "Bảng tra chưa được kỹ sư soát",
            lines: unreviewed.map((f) => `${f.title} (phiên bản ${f.dataVersion})${UNREVIEWED_SCOPE[f.id] ?? ""}`).concat("Không dùng kết quả liên quan cho hồ sơ phát hành.")
          }}
        />
      )}
      {notice !== null && <NoticeBanner notice={notice} onClose={() => setNotice(null)} />}
      <main className="min-w-0">{view(route, ctx)}</main>
      <footer className="px-1 text-caption text-ink-2 print:hidden" data-testid="app-version">
        Phiên bản {coreVersion()} · Công cụ hỗ trợ tính toán, kỹ sư thiết kế chịu trách nhiệm về hồ sơ.
      </footer>
    </div>
  );
}

/** Thẻ cũ sau khi app được mở ở thẻ khác: khóa lại, không ghi đè dữ liệu của thẻ mới. */
function InactiveTab() {
  return (
    <div className="mx-auto max-w-[48rem] p-4 lg:p-6" data-testid="inactive-tab">
      <Panel title="Ứng dụng đang mở ở thẻ khác">
        <div className="grid justify-items-start gap-3 text-body text-ink-2">
          <p>Mỗi lúc chỉ dùng được một thẻ, để hai thẻ không ghi đè dữ liệu của nhau. Dự án ở thẻ này đã lưu. Số đang gõ dở mà báo lỗi, khoảng tìm ở màn Tối ưu thì không giữ.</p>
          <Button variant="primary" onClick={() => window.location.reload()}>
            Dùng ở thẻ này
          </Button>
        </div>
      </Panel>
    </div>
  );
}

function view(route: Route, ctx: AppContext): ReactNode {
  const { workspace } = ctx;
  if (route.view === "projects") return <ProjectsView ctx={ctx} />;
  const project = workspace.projects.find((p) => p.id === route.projectId);
  if (project === undefined) return <NotFound what="dự án" />;
  if (route.view === "project") return <ProjectView ctx={ctx} project={project} />;
  if (route.view === "prices") return <PriceBookView key={project.id} ctx={ctx} project={project} />;
  const segment = project.segments.find((s) => s.id === route.segmentId);
  if (segment === undefined) return <NotFound what="đoạn tuyến" />;
  if (route.view === "segment") return <SegmentView ctx={ctx} project={project} segment={segment} />;
  if (route.view === "traffic") return <TrafficView key={segment.id} ctx={ctx} project={project} segment={segment} />;
  if (route.view === "deflection") return <DeflectionView key={segment.id} ctx={ctx} project={project} segment={segment} />;
  if (route.view === "optimize") return <OptimizeView key={segment.id} ctx={ctx} project={project} segment={segment} />;
  if (route.view === "compare") return <CompareView key={segment.id} ctx={ctx} project={project} segment={segment} />;
  const alternative = segment.alternatives.find((a) => a.id === route.alternativeId);
  if (alternative === undefined) return <NotFound what="phương án" />;
  if (route.view === "report") return <ReportView key={alternative.id} ctx={ctx} project={project} segment={segment} alternative={alternative} />;
  return <AlternativeView key={alternative.id} ctx={ctx} project={project} segment={segment} alternative={alternative} />;
}

function NotFound({ what }: { what: string }) {
  return (
    <p className="glass rounded-card p-5 text-ink-2">
      Không tìm thấy {what} (có thể đã bị xóa).{" "}
      <button type="button" className="text-primary-text underline-offset-4 hover:underline" onClick={() => navigate({ view: "projects" })}>
        Về danh sách dự án
      </button>
    </p>
  );
}

function breadcrumbs(ws: Workspace, r: Route): Array<{ label: string; route: Route }> {
  const out: Array<{ label: string; route: Route }> = [{ label: "Dự án", route: { view: "projects" } }];
  if (r.view === "projects") return out;
  const p = ws.projects.find((x) => x.id === r.projectId);
  out.push({ label: p?.name || "Dự án chưa đặt tên", route: { view: "project", projectId: r.projectId } });
  if (r.view === "project") return out;
  if (r.view === "prices") return [...out, { label: "Sổ đơn giá", route: r }];
  const s = p?.segments.find((x) => x.id === r.segmentId);
  out.push({ label: s?.name || "Đoạn chưa đặt tên", route: { view: "segment", projectId: r.projectId, segmentId: r.segmentId } });
  if (r.view === "segment") return out;
  if (r.view === "traffic") return [...out, { label: "Quy đổi trục xe", route: r }];
  if (r.view === "deflection") return [...out, { label: "Đo võng mặt đường cũ", route: r }];
  if (r.view === "optimize") return [...out, { label: "Tối ưu", route: r }];
  if (r.view === "compare") return [...out, { label: "So sánh", route: r }];
  const a = s?.alternatives.find((x) => x.id === r.alternativeId);
  out.push({ label: a?.name || "Phương án chưa đặt tên", route: { view: "alternative", projectId: r.projectId, segmentId: r.segmentId, alternativeId: r.alternativeId } });
  return r.view === "report" ? [...out, { label: "Xuất hồ sơ", route: r }] : out;
}
