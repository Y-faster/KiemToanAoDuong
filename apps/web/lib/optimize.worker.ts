import { optimize, type OptimizeOutcome, type OptimizeRequest } from "./optimize";

/* Chạy bộ tối ưu ngoài luồng giao diện. Lỗi ngoài dự kiến cũng trả về để màn hình không chờ mãi. */

export type WorkerReply = { ok: true; outcome: OptimizeOutcome } | { ok: false; message: string };

self.onmessage = (e: MessageEvent<OptimizeRequest>) => {
  let reply: WorkerReply;
  try {
    reply = { ok: true, outcome: optimize(e.data) };
  } catch (err) {
    reply = { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
  self.postMessage(reply);
};
