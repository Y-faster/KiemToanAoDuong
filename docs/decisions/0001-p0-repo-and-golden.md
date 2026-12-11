# ADR 0001 – Khung repo và cách lấy golden ở P0

Ngày: 10/12/2026 · Trạng thái: đề xuất (chờ anh Yan duyệt qua PR P0)

## Bối cảnh
Kế hoạch (docs/plan.md, P0) yêu cầu monorepo pnpm, CI, CLAUDE.md, golden G1–G6 và bảng tra có nguồn.

## Quyết định
1. **Monorepo pnpm, TypeScript strict, Vitest 5, ESLint 10 (typescript-eslint strict), Zod 4.** Các package `pave-common`, `tccs39`, `optimizer`, `report`, `cli`. Package dùng source TS trực tiếp (`exports` → `src/index.ts`), `tsc -b` chỉ để kiểm kiểu theo project references.
2. **Chưa dựng `apps/web` (Next.js) ở P0.** Giao diện thuộc P3; dựng sớm chỉ thêm phụ thuộc và thời gian CI mà chưa có gì để hiển thị. P3 sẽ thêm `apps/web` vào workspace (đã khai báo `apps/*`).
3. **Golden từ bảng tính lấy bằng LibreOffice headless**, không chép tay: script `tools/golden-extract/` ghi đầu vào vào ô nhập của bảng tính, gọi `calculateAll()`, đọc lại ô kết quả. File golden ghi sha256 của bảng tính và revision. Đã kiểm: LibreOffice tái lập đúng số Google Sheets (ví dụ ĐK1 = 0,97937260 ở cả hai).
4. **Golden từ ví dụ tiêu chuẩn chép tay từ PDF**, dung sai 0,5% vì ví dụ làm tròn trung gian. Unit test `golden-files.test.ts` đối chiếu số in với kết quả bảng tính cùng đầu vào để bắt lỗi chép số; hiện mọi đại lượng lệch < 0,4%.
5. **CI**: job `verify` (lint, typecheck, unit) bắt buộc xanh; job `golden` chạy và báo kết quả nhưng `continue-on-error` cho đến khi P1 xong. Khi G1, G2, G3, G5 xanh thì bỏ `continue-on-error` và bật branch protection cho `main`. (P1, 10/12/2026: đã bỏ `continue-on-error`; branch protection do chủ repo bật.)
6. **Không lưu thông tin dự án trong golden**: bỏ tên dự án, đơn vị lập, người lập. Chỉ giữ số liệu kết cấu cần cho tính toán.

## Hệ quả
- P1 chỉ cần viết lõi cho đến khi `pnpm test:golden` xanh cho G1, G2, G3, G5.
- Muốn cập nhật golden khi bảng tính đổi: chạy lại script, review diff, ghi lý do trong commit.
