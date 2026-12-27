import { Button, StatusBadge } from "@kiemtoan/ui";
import { X } from "lucide-react";

export interface Notice {
  tone: "pass" | "near" | "fail";
  title: string;
  lines: string[];
}

const LABEL = { pass: "Thông tin", near: "Lưu ý", fail: "Cảnh báo" } as const;

export function NoticeBanner({ notice, onClose }: { notice: Notice; onClose?: () => void }) {
  return (
    <div role="status" className="glass rounded-card flex print:hidden items-start gap-3 p-4 text-dense" data-testid="notice">
      <StatusBadge status={notice.tone} label={LABEL[notice.tone]} />
      <div className="grid flex-1 gap-1">
        <p className="font-semibold text-ink">{notice.title}</p>
        {notice.lines.length > 0 && (
          <ul className="grid list-disc gap-0.5 pl-5 text-ink-2">
            {notice.lines.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        )}
      </div>
      {onClose !== undefined && (
        <Button variant="ghost" aria-label="Đóng thông báo" onClick={onClose}>
          <X aria-hidden size={16} />
        </Button>
      )}
    </div>
  );
}
