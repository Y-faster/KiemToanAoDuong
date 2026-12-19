# ADR 0003 – Nền giao diện P3 (packages/ui, apps/web)

Ngày: 19/12/2026 · Trạng thái: đề xuất (chờ anh Yan duyệt qua PR nền giao diện P3)

## Bối cảnh
Design system đã duyệt 10/12/2026: kính mờ toàn bộ, nền than chì, nhấn cam, Plus Jakarta Sans, JetBrains Mono,
trạng thái xanh/vàng/đỏ luôn kèm chữ và biểu tượng, nhãn nguồn gốc số liệu, công tắc "Giảm hiệu ứng".
Kế hoạch (docs/plan.md, Kiến trúc) chốt Next.js + React, Tailwind + shadcn/ui; tính toán chạy trên trình duyệt,
lưu dự án bằng file JSON. P3 không sửa lõi `packages/tccs39`.

## Quyết định
1. **`packages/ui` là nơi duy nhất giữ design system.** `src/styles/tokens.css` là bản trong repo của tokens đã duyệt;
   `theme.css` ánh xạ sang Tailwind v4 và xóa bảng màu mặc định (`--color-*: initial`), nên lớp màu chỉ dùng được
   màu của design system. Lớp tiện ích `glass`, `glass-2`, `glass-shell`, `glass-window`, `plate`.
2. **Cấm mã màu trực tiếp** trong `apps/web` và `packages/ui`: ESLint (`no-restricted-syntax`) chặn `#rrggbb`, `rgb()`,
   `hsl()`, `oklch()` trong chuỗi TS/TSX; test `no-color-literals` chặn trong CSS của `apps/web`.
3. **Component viết tay theo kiểu shadcn/ui trên Base UI** (`@base-ui/react` 1.10): Tabs, Collapsible, Switch, Popover.
   Không dùng CLI shadcn (cần registry mạng, sinh mã khó soát); cùng nền tảng nên có thể chuyển sang sau.
   Chú thích điều khoản dùng Popover mở khi rê chuột (Tooltip không dùng được trên cảm ứng và trình đọc màn hình).
4. **Next.js 16, xuất tĩnh (`output: "export"`)**, không cần máy chủ. Lõi viết import kiểu NodeNext (`./check.js` → `check.ts`);
   Turbopack (mặc định của Next 16) chưa ánh xạ được `.js` → `.ts` nên `dev`/`build` chạy webpack (`--webpack`)
   với `experimental.extensionAlias`. Đổi lõi sang import không đuôi thì sửa nhiều file lõi, không làm ở P3.
5. **Phông tự chứa** qua `@fontsource` (có bộ ký tự tiếng Việt), không gọi Google Fonts: chạy offline, không lộ truy cập.
   Ký hiệu Hy Lạp qua component `Sym` dùng phông serif vì Plus Jakarta Sans không có chữ Hy Lạp.
6. **Nhập số kiểu Việt Nam** (`parseNumber`): nhận `0,25` và `0.25`; có cả hai dấu thì dấu sau cùng là dấu thập phân;
   một dấu chấm hoặc một dấu phẩy duy nhất luôn là dấu thập phân (`30.000` → 30, ô nhập ghi "Hiểu là 30") thay vì đoán
   là hàng nghìn. Ô nhập không bao giờ hiển thị phân nhóm hàng nghìn (`formatInput`), nên sửa lại giá trị cũ không bị
   đọc sai. Quy đổi đơn vị chỉ ở UI (`factor`, ví dụ T_g nhập °C/cm, lõi nhận °C/m) và dịch dấu thập phân khi hệ số là
   lũy thừa 10 để không sinh sai số dấu phẩy động (0,29 → 29, không phải 28,999999999999996).
   `NumberField.onValueChange(value, state)`: khi `state.level === "error"` nơi gọi không đưa giá trị vào lõi.
   Khoảng trắng bên trong chỉ được là phân nhóm hàng nghìn (`30 000`); `1 5` là lỗi.
7. **Trạng thái lấy từ verdict của lõi**: UI không tự so tỷ lệ với 1. Vàng "sát ngưỡng" khi đạt và tỷ lệ ≥ 95%;
   95% là quy ước hiển thị của design system, không phải hệ số TCCS.
8. **Nhãn nguồn gốc**: bốn nhãn đã duyệt (Theo TCCS, Nhận định kỹ thuật, Giả định, Khác ví dụ) cộng **"Kỹ sư chọn"**
   cho `ValueBasis = "engineer-choice"` của lõi (CLAUDE.md phân biệt theo TCCS / kỹ sư chọn trong khoảng cho phép /
   ngoài TCCS). Nhãn thứ năm anh Yan (kỹ sư) đồng ý 19/12/2026.
9. **Kiểm thử**: unit (Vitest) cho hàm thuần của `packages/ui`; Playwright chạy trên bản xuất tĩnh (`/dev/ui` ở PR này,
   E2E nhập G3 ở PR màn hình phương án). CI thêm job "Web (build, E2E)", chưa đưa vào ruleset của `main`.

10. **"Giảm hiệu ứng"** áp bằng script nhỏ trong `<head>` (`FX_INIT_SCRIPT`) trước khi vẽ, cho mọi trang;
    công tắc chỉ ghi lựa chọn. Khi hệ điều hành yêu cầu giảm trong suốt thì tắt cả `backdrop-filter`.
    Hiệu năng: anh Yan thử bản xuất tĩnh `/dev/ui` trên máy cá nhân 19/12/2026, cuộn và gõ không giật, nên giữ kính mờ
    làm mặc định; "Giảm hiệu ứng" vẫn là lựa chọn của người dùng.

## Hoãn lại (làm khi dùng đến)
- ~~Trạng thái kiểm tra cấu tạo của lõi (`CheckStatus`: `warning`, `not-evaluated`) chưa có ánh xạ hiển thị~~: đã làm ở PR màn hình phương án (`CONSTRUCTIVE_STATUS`, ADR 0004).
- React Hook Form + Zod resolver, TanStack Table, KaTeX, Recharts: thêm ở PR màn hình tương ứng.
- Mẫu gạch SVG cho sơ đồ kết cấu (tokens đã có mô tả): PR sơ đồ kết cấu.

## Hệ quả
- Mọi màn hình P3 dùng `@kiemtoan/ui`; muốn thêm màu thì sửa `tokens.css` + `theme.css` trong PR riêng.
- Lệnh mới: `pnpm dev`, `pnpm build:web`, `pnpm test:e2e`; `pnpm typecheck` kiểm cả `apps/web`.
