# ADR 0007 – Xuất hồ sơ: thuyết minh, Excel thẩm tra (P5)

Ngày: 27/12/2026 · Trạng thái: đề xuất (chờ anh Yan duyệt qua PR)

## Bối cảnh
docs/plan.md P5: thuyết minh DOCX 8 mục, PDF, XLSX có công thức thật để thẩm tra, file nhập G8. Tiêu chí: đủ 8 mục, XLSX tính lại
trong LibreOffice khớp lõi, file nhập được vào G8 thật.

## Quyết định
1. **Một mô hình tài liệu, hai bản in.** `buildRigidMemo` dựng nội dung một lần (`src/document.ts`: đề mục, bảng, hình, chữ ký);
   `docx.ts` in ra Word, `ReportPage` trong app in ra trang A4. Word và PDF vì vậy không lệch nội dung.
2. **PDF bằng lệnh in của trình duyệt** từ trang A4 xem trước (`@page`, A4 đứng, lề 20/15/20/30 mm, Times New Roman 13, số trang).
   Không thêm thư viện PDF: phải nhúng phông tiếng Việt, tự ngắt trang và dựng lại bảng. Đổi lại, người dùng phải chọn "Lưu dưới dạng PDF".
3. **Hồ sơ không tự tính, không tự kết luận**: số, công thức, điều khoản lấy từ kết quả và truy vết của lõi. Bảng tính gốc ghi lệch
   vài số hiệu biểu thức; hồ sơ theo truy vết của lõi.
4. **Phụ lục A tách riêng mọi nhận định kỹ thuật** (`engineeringJudgment`) và giá trị kỹ sư chọn. `publicWording` bỏ mã việc nội bộ
   (U-xx), ô bảng tính, ngày chốt; bản chất "nhận định kỹ thuật" giữ nguyên. Test quét mọi chuỗi trên 15 trường hợp.
5. **Excel tính lại độc lập bằng công thức**, có tên vùng theo ký hiệu tiêu chuẩn, cột "Lõi tính" và "Sai lệch" (báo KHÁC LÕI khi quá 0,1%).
   Sửa ô nhập, kể cả đổi loại móng 8.3 ↔ 8.4, thì tự tính lại. Chỉ dùng hàm từ Excel 2007 (không LET, TEXT, XLOOKUP).
   Mục cấu tạo không có giới hạn bằng số, chi tiết khe nối và khối lượng ghi theo kết quả của lõi, không phải công thức.
6. **Đối chiếu trong CI**: test `recalc` ghi file không kèm kết quả, LibreOffice tính lại, so với lõi ở mức 1·10⁻⁹ cho 15 trường hợp
   (G1, G2, G2b, G3 hai cách N_e, G3b, G3c, G3e, σ_tmax < 0, không lớp hạt…) và một file bị sửa ô nhập. Máy không có LibreOffice thì bỏ qua;
   CI đặt `REQUIRE_SOFFICE=1` nên thiếu là đỏ.
7. **Vẫn xuất khi không đạt hoặc chưa đủ số liệu cấu tạo**, kết luận ghi rõ KHÔNG ĐẠT / CHƯA KẾT LUẬN. Không xuất khi thiếu đầu vào
   hoặc bảng tra còn `reviewedByEngineer: false`. Thông tin hành chính còn thiếu chỉ nhắc, in "(chưa nhập)".
8. **Chi phí /m² là phụ lục tùy chọn**, mặc định tắt.
9. **File dự án phiên bản 3** thêm thông tin hồ sơ (đơn vị lập, ngày lập, phiên bản, căn cứ thêm); vẫn đọc phiên bản 1, 2.
10. Thư viện `docx`, `exceljs` chỉ nạp khi bấm tải. Hình mặt cắt vẽ SVG bằng nét thật (không `<pattern>`, vì trình duyệt in `<pattern>` thành ảnh mờ),
    nhúng vào Word dưới dạng PNG.

## Còn mở
- **File nhập G8**: chưa làm. Cần đọc trực tiếp sheet "Công trình" của file mẫu; không đoán định dạng (docs/plan.md). Làm ở PR sau.
- Danh mục căn cứ (TCVN 8858, 8859, Thông tư 12/2025 và 19/2026) là danh sách cố định theo loại vật liệu; kiểm tra hiệu lực trước khi phát hành.
