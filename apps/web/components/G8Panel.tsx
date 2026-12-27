"use client";

import { Button, NumberField, Panel, StatusBadge } from "@kiemtoan/ui";
import { FileSpreadsheet } from "lucide-react";
import { useMemo, useState } from "react";
import { downloadBlob } from "../lib/browser";
import { evaluateCost } from "../lib/cost";
import { G8_NORMS, buildG8, g8FileName } from "../lib/g8";
import type { AlternativeDraft, Project, Segment } from "../lib/model";
import { evaluateInSegment, evaluateTraffic } from "../lib/traffic";
import { IssueList } from "./ResultsPanel";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
/** G8 làm tròn khối lượng 4 số lẻ: tính cho 1 m² thì ván khuôn, thép lệch tới vài phần trăm. */
const DEFAULT_AREA = 1000;

/** Tải khối lượng của phương án thành file Excel nhập vào G8. */
export function G8Panel({ project, segment, alternative }: { project: Project; segment: Segment; alternative: AlternativeDraft }) {
  const [area, setArea] = useState<number | null>(DEFAULT_AREA);
  const [areaError, setAreaError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const costing = useMemo(() => {
    const { resolved, evaluation } = evaluateInSegment(alternative, evaluateTraffic(segment.traffic));
    return evaluateCost(project.pricing, resolved, evaluation.build);
  }, [project.pricing, segment.traffic, alternative]);
  // Hạng mục thêm nhập dở không có trong khối lượng: chặn tải để file không thiếu dòng mà người dùng không biết.
  const incomplete = useMemo(() => (costing.state === "ok" ? costing.issues.filter((i) => i.startsWith("Hạng mục thêm")) : []), [costing]);
  const g8 = useMemo(
    () => (costing.state === "ok" && incomplete.length === 0 && area !== null && area > 0 && !areaError ? buildG8(project, segment, alternative, costing.rows, project.pricing, area) : null),
    [costing, incomplete, area, areaError, project, segment, alternative]
  );
  const download = async () => {
    if (g8 === null) return;
    setError(null);
    try {
      const { g8Bytes } = await import("@kiemtoan/report/g8");
      downloadBlob(g8FileName(project, alternative), new Blob([new Uint8Array(await g8Bytes(g8.sheet))], { type: XLSX_MIME }));
    } catch (e) {
      setError(`Không tạo được file: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  return (
    <Panel title="File nhập G8" data-testid="g8-panel">
      {costing.state !== "ok" ? (
        <p className="text-dense text-ink-2">Nhập đủ số liệu của phương án để có khối lượng.</p>
      ) : (
        <div className="grid gap-3 text-dense">
          <div className="flex flex-wrap items-end gap-3">
            <NumberField
              label="Diện tích mặt đường"
              unit="m²"
              required
              thousands
              range={{ min: 1 }}
              value={area}
              onValueChange={(value, state) => {
                setArea(value);
                setAreaError(state.level === "error");
              }}
            />
            <Button disabled={g8 === null} onClick={() => void download()}>
              <FileSpreadsheet aria-hidden size={16} /> Tải file nhập G8
            </Button>
          </div>
          {error !== null && (
            <p role="alert" className="text-fail">
              {error}
            </p>
          )}
          {incomplete.length > 0 && <IssueList title="Chưa tải được" items={incomplete.map((label) => ({ label }))} />}
          {g8 !== null && g8.notes.length > 0 && (
            <div className="grid gap-1" data-testid="g8-notes">
              <div>
                <StatusBadge status="near" label="Cần xử lý trong G8" />
              </div>
              <ul className="grid list-disc gap-0.5 pl-5 text-ink-2">
                {g8.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          )}
          <ol className="grid list-decimal gap-0.5 pl-5 text-ink-2">
            <li>Tạo công trình mới, đổi bộ định mức sang {G8_NORMS.normDocument}.</li>
            <li>Vào File &gt; Lấy công trình từ Excel, chọn file, chọn kiểu &quot;Dự toán G8 - phiên bản 2020, từ 09/11/2024. Unicode&quot;.</li>
            <li>Kiểm tra sheet &quot;Công trình&quot;, dòng công tác đầu là 6, phông UNICODE, tích &quot;Có lấy diễn giải KL&quot; rồi bấm Chấp nhận.</li>
            <li>Áp giá vật tư, nhân công, máy trong G8: file chỉ mang đơn giá của dòng tạm tính.</li>
          </ol>
          <p className="text-ink-2">Mã định mức lấy từ sổ đơn giá. G8 làm tròn khối lượng 4 số lẻ nên không nhập diện tích quá nhỏ.</p>
        </div>
      )}
    </Panel>
  );
}
