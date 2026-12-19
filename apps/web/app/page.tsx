import Link from "next/link";
import { Panel } from "@kiemtoan/ui";

export default function Home() {
  return (
    <main className="mx-auto grid max-w-3xl gap-6 p-8">
      <Panel surface="window" className="p-8">
        <p className="text-dense font-semibold tracking-wide text-std-rigid">TCCS 39:2022/TCĐBVN · áo đường cứng</p>
        <h1 className="mt-2 text-display font-semibold">Kiểm toán áo đường</h1>
        <p className="mt-3 text-ink-2">
          Màn hình Dự án → Đoạn tuyến → Phương án đang được xây dựng (giai đoạn P3). Tính toán chạy hoàn toàn trên trình duyệt.
        </p>
        <p className="mt-4">
          <Link className="text-primary-text underline-offset-4 hover:underline" href="/dev/ui/">
            Xem design system (/dev/ui)
          </Link>
        </p>
      </Panel>
    </main>
  );
}
