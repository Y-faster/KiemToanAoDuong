import { useId, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "../cn.js";

export type PanelSurface = "glass" | "glass-2" | "shell" | "window" | "plate";

const SURFACE: Record<PanelSurface, string> = {
  glass: "glass rounded-card",
  "glass-2": "glass-2 rounded-card",
  shell: "glass-shell rounded-card",
  window: "glass-window rounded-window",
  plate: "plate rounded-card"
};

export interface PanelProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  /** glass: mặc định cho mọi panel có số (độ đục ≥ .40); plate: nền đặc cho biểu đồ, sơ đồ. */
  surface?: PanelSurface;
  title?: ReactNode;
  actions?: ReactNode;
}

/** Panel kính. Quy tắc: tối đa 2 lớp kính lồng nhau; biểu đồ, sơ đồ đặt trên surface="plate". */
export function Panel({ surface = "glass", title, actions, className, children, ...rest }: PanelProps) {
  const titleId = useId();
  return (
    <section className={cn(SURFACE[surface], "p-5", className)} aria-labelledby={title === undefined ? undefined : titleId} {...rest}>
      {(title !== undefined || actions !== undefined) && (
        <header className="mb-3 flex items-center justify-between gap-3">
          {title !== undefined && (
            <h2 id={titleId} className="text-title font-semibold text-ink">
              {title}
            </h2>
          )}
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}
