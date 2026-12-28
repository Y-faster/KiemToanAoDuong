"use client";

import { buildRigidMemo } from "@kiemtoan/report";
import { Button, Panel, StatusBadge } from "@kiemtoan/ui";
import { FileSpreadsheet, FileText, Printer } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import { downloadBlob, loadBrandFonts, rasterizeSvg, readLogoFile } from "../../lib/browser";
import { LOGO_MAX_CHARS, type AlternativeDraft, type Dossier, type Project, type Segment } from "../../lib/model";
import { buildReport, reportFileName } from "../../lib/report";
import type { ProjectPatch } from "../../lib/workspace";
import type { AppContext } from "../App";
import { CheckboxField, TextField } from "../fields";
import { G8Panel } from "../G8Panel";
import { ReportPage } from "../ReportPage";
import { UnverifiedNote } from "../UnverifiedNote";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
type Format = "docx" | "xlsx";

/** Xuất hồ sơ của một phương án: xem trước A4, tải Word, tải Excel thẩm tra, in hoặc lưu PDF. */
export function ReportView({ ctx, project, segment, alternative }: { ctx: AppContext; project: Project; segment: Segment; alternative: AlternativeDraft }) {
  const report = useMemo(() => buildReport(project, segment, alternative), [project, segment, alternative]);
  const memo = useMemo(() => (report.ok ? buildRigidMemo(report.input) : null), [report]);
  const [busy, setBusy] = useState<Format | null>(null);
  const [error, setError] = useState<string | null>(null);
  const basesId = useId();

  const update = (patch: ProjectPatch) => ctx.dispatch({ type: "update-project", projectId: project.id, patch });
  const { dossier } = project;
  const setDossier = (patch: Partial<Dossier>) => update({ dossier: { ...dossier, ...patch } });

  const download = async (format: Format) => {
    if (!report.ok || memo === null) return;
    setBusy(format);
    setError(null);
    try {
      // Thư viện Word, Excel khá nặng: chỉ nạp khi bấm tải.
      if (format === "docx") {
        const { docxBlob } = await import("@kiemtoan/report/docx");
        downloadBlob(reportFileName(project, alternative, "thuyet-minh", format), await docxBlob(memo, { rasterize: rasterizeSvg, fonts: await loadBrandFonts() }));
      } else {
        const { xlsxBytes } = await import("@kiemtoan/report/xlsx");
        const bytes = await xlsxBytes(report.input);
        downloadBlob(reportFileName(project, alternative, "tham-tra", format), new Blob([new Uint8Array(bytes)], { type: XLSX_MIME }));
      }
    } catch (e) {
      setError(`Không tạo được file ${format === "docx" ? "Word" : "Excel"}: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 print:block">
      <div className="grid gap-4 print:hidden lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
        <Panel title="Thông tin hồ sơ">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <TextField label="Tên dự án" value={project.name} onChange={(name) => update({ name })} />
            <TextField label="Chủ đầu tư" value={project.owner} onChange={(owner) => update({ owner })} />
            <TextField label="Địa điểm" value={project.location} onChange={(location) => update({ location })} />
            <TextField label="Đơn vị lập" value={dossier.company} onChange={(company) => setDossier({ company })} />
            <TextField label="Người lập" value={project.preparedBy} onChange={(preparedBy) => update({ preparedBy })} />
            <TextField label="Người kiểm tra" value={project.checkedBy} onChange={(checkedBy) => update({ checkedBy })} />
            <TextField label="Ngày lập" type="date" value={dossier.documentDate} onChange={(documentDate) => setDossier({ documentDate })} />
            <TextField label="Phiên bản hồ sơ" value={dossier.revision} placeholder="ví dụ 01" onChange={(revision) => setDossier({ revision })} />
          </div>
          <LogoField logo={dossier.logo} onChange={(logo) => setDossier({ logo })} />
          <div className="mt-3 grid gap-1">
            <label htmlFor={basesId} className="text-dense text-ink-2">
              Căn cứ thêm của dự án (mỗi dòng một căn cứ)
            </label>
            <textarea
              id={basesId}
              rows={3}
              className="rounded-control border border-line-2 bg-plate px-2.5 py-2 text-body text-ink outline-none focus:border-selection-ring"
              value={dossier.extraBases}
              onChange={(e) => setDossier({ extraBases: e.target.value })}
            />
          </div>
          <div className="mt-3">
            <CheckboxField label="Kèm phụ lục chi phí /m²" checked={dossier.includeCost} onChange={(includeCost) => setDossier({ includeCost })} description="Hồ sơ gửi thẩm tra kết cấu thường không kèm chi phí." />
          </div>
        </Panel>
        <Panel title="Tải hồ sơ">
          {alternative.base.type === "old-asphalt" && <UnverifiedNote />}
          <div className="mb-3 grid gap-1 text-dense" role="note" data-testid="report-disclaimer">
            <div><StatusBadge status="near" label="Phần mềm chỉ hỗ trợ tính toán" /></div>
            <p>Kỹ sư thiết kế chịu trách nhiệm về số liệu đầu vào, việc áp dụng tiêu chuẩn và kết luận của hồ sơ. Lưu ý này không in vào thuyết minh.</p>
            {report.ok && (
              <details className="text-ink-2">
                <summary className="cursor-pointer">Phiên bản lõi tính {report.input.engine.coreVersion} và bảng tra</summary>
                <p>{report.input.engine.data.map((d) => `${d.id} ${d.dataVersion}`).join("; ")}</p>
              </details>
            )}
          </div>
          {report.ok ? (
            <div className="grid gap-3">
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" disabled={busy !== null} onClick={() => void download("docx")}>
                  <FileText aria-hidden size={16} /> {busy === "docx" ? "Đang tạo…" : "Tải Word"}
                </Button>
                <Button disabled={busy !== null} onClick={() => void download("xlsx")}>
                  <FileSpreadsheet aria-hidden size={16} /> {busy === "xlsx" ? "Đang tạo…" : "Tải Excel thẩm tra"}
                </Button>
                <Button onClick={() => window.print()}>
                  <Printer aria-hidden size={16} /> In / lưu PDF
                </Button>
              </div>
              {error !== null && (
                <p role="alert" className="text-dense text-fail">
                  {error}
                </p>
              )}
              <ul className="grid list-disc gap-1 pl-5 text-dense text-ink-2">
                <li>Word: thuyết minh 8 mục, sửa được. PDF: dùng Chrome hoặc Edge, chọn &quot;Lưu dưới dạng PDF&quot; trong hộp thoại in, bỏ chọn đầu trang và chân trang của trình duyệt.</li>
                <li>Excel: mọi đại lượng tính lại bằng công thức, cột đối chiếu với lõi nằm ngoài trang in. Sửa ô nhập (nền xám nhạt, chữ xanh) thì tự tính lại.</li>
              </ul>
              {report.gaps.length > 0 && (
                <div className="grid gap-1 text-dense" data-testid="report-gaps">
                  <div><StatusBadge status="near" label="Còn thiếu trong hồ sơ" /></div>
                  <ul className="grid list-disc gap-0.5 pl-5 text-ink-2">
                    {report.gaps.map((g) => (
                      <li key={g}>{g}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className="grid gap-2 text-dense" data-testid="report-problems">
              <div><StatusBadge status="na" label="Chưa xuất được" /></div>
              <ul className="grid list-disc gap-0.5 pl-5 text-ink-2">
                {report.problems.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      </div>
      <div className="print:hidden">
        <G8Panel project={project} segment={segment} alternative={alternative} />
      </div>
      {memo !== null && (
        <div className="overflow-x-auto print:overflow-visible">
          <ReportPage document={memo} />
        </div>
      )}
    </div>
  );
}

/** Logo đơn vị lập, in ở đầu mọi trang của thuyết minh và đầu mỗi sheet Excel. */
function LogoField({ logo, onChange }: { logo: string; onChange: (logo: string) => void }) {
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const read = async (file: File) => {
    try {
      const next = await readLogoFile(file);
      if (next.length > LOGO_MAX_CHARS) return setError("Logo quá nặng, chọn file đơn giản hoặc nhỏ hơn.");
      setError(null);
      onChange(next);
    } catch {
      setError("Không đọc được file ảnh này. Dùng PNG, JPG hoặc SVG.");
    }
  };
  return (
    <div className="mt-3 grid gap-1">
      <label htmlFor={id} className="text-dense text-ink-2">
        Logo đầu trang (PNG, JPG, SVG; không bắt buộc)
      </label>
      <div className="flex flex-wrap items-center gap-3 text-dense text-ink-2">
        <Button onClick={() => inputRef.current?.click()}>{logo === "" ? "Chọn file logo" : "Đổi logo"}</Button>
        <input
          ref={inputRef}
          id={id}
          type="file"
          className="hidden"
          accept="image/png,image/jpeg,image/svg+xml"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file !== undefined) void read(file);
          }}
        />
        {logo !== "" && <Button onClick={() => onChange("")}>Bỏ logo</Button>}
      </div>
      {error !== null && (
        <p role="alert" className="text-dense text-fail">
          {error}
        </p>
      )}
    </div>
  );
}
