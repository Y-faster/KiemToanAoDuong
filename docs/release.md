# Quy trình phát hành

Cách phát hành: web, đăng nhập bằng email (anh Yan chọn 29/12/2026). Bản đang dùng: 0.9.1+b4311dc, đưa lên 29/12/2026. Anh Yan thử trên web 29/12/2026, đạt: đúng phiên bản, dự án mẫu PA1 ra ĐK1 97,9%, ĐK2 90,7%, email ngoài danh sách không vào được.
- App là trang tĩnh trên Cloudflare Workers, Cloudflare Access đứng trước: chỉ email trong danh sách mở được, nhập mã gửi về hộp thư.
- Access gắn vào cả Worker (loại đích `worker`), che mọi địa chỉ, kể cả `workers.dev` và địa chỉ xem trước.
- Danh sách email chỉ nằm ở Cloudflare, không ghi vào repo.
- Lần đầu cài Access trước, thử email ngoài danh sách không vào được, rồi mới đưa app lên. Access cài xong 29/12/2026 (chỉ mã một lần gửi qua email, phiên 24 giờ).
- Sửa danh sách email: Cloudflare, Zero Trust, Access controls, Policies.

## Đưa bản mới lên
Cloudflare Workers Builds lấy mã từ nhánh main, tự build và đưa lên Worker `kiemtoan` (cấu hình ở `wrangler.jsonc`). Cài ở Worker, mục Settings, Builds:

| Mục | Giá trị |
| --- | --- |
| Production branch | `main`, tắt build cho nhánh khác |
| Build command | `grep -l '"reviewedByEngineer": false' packages/*/data/*.json; [ $? -eq 1 ] && pnpm build:web` |
| Deploy command | `npx wrangler@4.177.0 deploy` |
| Build watch paths (include) | `packages/tccs39/package.json` |

Merge PR có đổi số phiên bản là bản mới lên ngay, không chờ CI của main: PR đó phải xanh đủ bốn check trước khi merge. PR không đổi file trên không kích hoạt build (trừ lần đẩy rất lớn, từ 20 commit hoặc 3000 file). Còn file data chưa soát, hoặc không đọc được data, thì build dừng. Lần đầu, sau khi nối repo, bấm chạy build một lần cho nhánh main. Không đổi `name` trong `wrangler.jsonc`: Access gắn vào Worker đó, Worker tên khác không có lớp đăng nhập.

## Đánh số phiên bản
- Số ở `packages/tccs39/package.json`, hiện ở cuối màn hình, trang Hướng dẫn, màn Xuất hồ sơ và Excel thẩm tra, kèm mã commit (`0.9.0+b65fa11`).
- Số thứ nhất: 0 khi "Tiêu chí nghiệm thu v1" trong `plan.md` chưa đủ, 1 khi đủ.
- Số thứ hai: tăng khi kết quả kiểm toán có thể đổi (công thức, data, cách kết luận) hoặc thêm tính năng. Ghi rõ kết quả nào đổi, vì hồ sơ đã nộp có thể phải đối chiếu lại.
- Số thứ ba: sửa giao diện, câu chữ, lỗi không làm đổi kết quả.

## Trước mỗi lần phát hành
1. Bốn check CI trên main đều xanh.
2. Không còn file data nào `reviewedByEngineer: false`: `grep -l '"reviewedByEngineer": false' packages/*/data/*.json` không ra kết quả.
3. Rà lại bảng hiệu lực bên dưới, ghi ngày rà.
4. Giao diện có đổi: `pnpm build:web && node apps/web/scripts/guide-shots.mjs`, soát lại chữ của trang Hướng dẫn (`apps/web/app/huong-dan/page.tsx`), rồi build lại.
5. Bố cục file G8 có đổi: nhập thử lại vào G8. Mẫu Word, Excel có đổi: mở thử bằng Word, Excel thật.
6. Tăng số phiên bản trong PR, gắn tag `vX.Y.Z` đúng commit phát hành.
7. Sau khi đưa lên: thử lại một email ngoài danh sách không vào được; mở dự án mẫu, PA1 phải ra ĐK1 97,9% và ĐK2 90,7%.

Quay lui: ở Worker, mục Deployments, chọn bản trước rồi Rollback. File dự án do bản mới lưu có thể không mở được ở bản cũ khi phiên bản định dạng file tăng.

## Hiệu lực tài liệu viện dẫn (rà 29/12/2026 trên mạng, chưa xem văn bản gốc)

| Tài liệu | Tình trạng | Việc cần làm |
| --- | --- | --- |
| TCCS 39:2022/TCĐBVN | Không tìm thấy văn bản thay thế; danh mục TCCS trên drvn.gov.vn còn liệt kê (trang ngày 19/9/2024, không ghi tình trạng hiệu lực) | Rà lại trước khi phát hành |
| **TCVN 8867:2011** | **Đã thay bằng TCVN 8867:2025** (Quyết định 563/QĐ-BKHCN, 14/4/2025) | Đối chiếu phần đo võng với bản 2025. Đến khi xong, màn hình cảnh báo chưa dùng cho hồ sơ nộp |
| TCVN 8858:2023 | Còn hiệu lực | – |
| TCVN 8859:2023, TCVN 1651-1:2018 | Chưa tra được | Rà lại |
| Thông tư 12/2025/TT-BXD | Hiệu lực 1/7/2025, sửa đổi bởi Thông tư 19/2026/TT-BXD (hiệu lực 1/7/2026) | – |
| Thông tư 38/2026/TT-BXD, 37/2026/TT-BXD (định mức, ca máy) | Chưa rà | Rà cùng lúc thay đơn giá mẫu |

## Còn mở trước bản 1.0
- Đối chiếu TCVN 8867:2025.
- Thay đồng bộ giá vật tư 2023 trong đơn giá mẫu.
- Mở thử hồ sơ bằng Word và Excel thật.
- Các dòng chưa đánh dấu ở "Tiêu chí nghiệm thu v1" của `plan.md`.
