import type { OptimizeOutcome, OptimizeRequest } from "./optimize";
import type { WorkerReply } from "./optimize.worker";

/** Chạy một lần tối ưu trong Web Worker riêng; `cancel` dừng ngay (rời màn hình, chạy lại). */
export function startOptimize(request: OptimizeRequest, onDone: (outcome: OptimizeOutcome) => void): { cancel: () => void } {
  let worker: Worker;
  try {
    worker = new Worker(new URL("./optimize.worker.ts", import.meta.url));
  } catch (e) {
    // Trình duyệt chặn Worker thì lỗi ném ngay: báo ra màn hình thay vì kẹt ở "Đang tính…".
    onDone({ ok: false, problems: [`Không chạy được bộ tối ưu: ${e instanceof Error ? e.message : "trình duyệt không mở được Web Worker"}`] });
    return { cancel: () => undefined };
  }
  const finish = (outcome: OptimizeOutcome) => {
    worker.terminate();
    onDone(outcome);
  };
  worker.onmessage = (e: MessageEvent<WorkerReply>) => finish(e.data.ok ? e.data.outcome : { ok: false, problems: [`Lỗi khi tối ưu: ${e.data.message}`] });
  worker.onerror = (e) => finish({ ok: false, problems: [`Không chạy được bộ tối ưu: ${e.message || "trình duyệt không mở được Web Worker"}`] });
  worker.postMessage(request);
  return { cancel: () => worker.terminate() };
}
