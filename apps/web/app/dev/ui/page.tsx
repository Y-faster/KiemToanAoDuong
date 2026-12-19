import type { Metadata } from "next";
import { Showcase } from "./Showcase";

export const metadata: Metadata = { title: "Design system · Kiểm toán áo đường" };

export default function DevUiPage() {
  return <Showcase />;
}
