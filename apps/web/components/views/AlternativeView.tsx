"use client";

import { Panel } from "@kiemtoan/ui";
import { useCallback, useMemo, useState } from "react";
import { evaluateAlternative } from "../../lib/evaluate";
import type { AlternativeDraft, Project, Segment } from "../../lib/model";
import type { AppContext } from "../App";
import { AlternativeForm } from "../AlternativeForm";
import { TextField } from "../fields";
import { ResultsPanel } from "../ResultsPanel";

/** Màn hình làm việc chính của một phương án: trái nhập liệu, phải kết luận cập nhật tức thì. */
export function AlternativeView({ ctx, project, segment, alternative }: { ctx: AppContext; project: Project; segment: Segment; alternative: AlternativeDraft }) {
  const [invalid, setInvalid] = useState<Record<string, string>>({});
  const onChange = useCallback(
    (next: AlternativeDraft) => ctx.dispatch({ type: "update-alternative", projectId: project.id, segmentId: segment.id, alternative: next }),
    [ctx, project.id, segment.id]
  );
  const onFieldError = useCallback((path: string, message: string | null) => {
    setInvalid((cur) => {
      if (message === null) {
        if (!(path in cur)) return cur;
        return Object.fromEntries(Object.entries(cur).filter(([k]) => k !== path));
      }
      return cur[path] === message ? cur : { ...cur, [path]: message };
    });
  }, []);
  const onRemapErrors = useCallback((map: (path: string) => string | null) => {
    setInvalid((cur) => {
      const next: Record<string, string> = {};
      for (const [k, msg] of Object.entries(cur)) {
        const to = map(k);
        if (to !== null) next[to] = msg;
      }
      return next;
    });
  }, []);

  const evaluation = useMemo(() => evaluateAlternative(alternative), [alternative]);
  const invalidList = useMemo(() => Object.entries(invalid).map(([path, message]) => ({ path, message })), [invalid]);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
      <Panel title="Nhập liệu">
        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <TextField label="Tên phương án" value={alternative.name} onChange={(name) => onChange({ ...alternative, name })} />
          <TextField label="Ghi chú" value={alternative.note} onChange={(note) => onChange({ ...alternative, note })} />
        </div>
        <AlternativeForm draft={alternative} onChange={onChange} onFieldError={onFieldError} onRemapErrors={onRemapErrors} />
      </Panel>
      <div className="order-first min-w-0 lg:sticky lg:top-4 lg:order-none">
        <ResultsPanel evaluation={evaluation} invalid={invalidList} />
      </div>
    </div>
  );
}
