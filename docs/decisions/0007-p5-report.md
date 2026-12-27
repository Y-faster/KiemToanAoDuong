# ADR 0007 – Xuất hồ sơ: thuyết minh, Excel thẩm tra (P5)

Ngày: 27/12/2026 · Trạng thái: đề xuất (chờ anh Yan duyệt qua PR)

## Bối cảnh
docs/plan.md P5: thuyết minh DOCX 8 mục, PDF, XLSX có công thức thật để thẩm tra, file nhập G8. Tiêu chí: đủ 8 mục, XLSX tính lại
trong LibreOffice khớp lõi, file nhập được vào G8 thật.

## Quyết định
1. **Một mô hình tài liệu, hai bản in.** `buildRigidMemo` dựng nội dung một lần (`src/document.ts`: đề mục, bảng, hình, chữ ký);
   `docx.ts` in ra Word, `ReportPage` trong app in ra trang A4. Word và PDF vì vậy không lệch nội dung.
2. **PDF bằng lệnh in của trình duyệt** từ trang A4 xem trước (`@page`, A4 đứng, số trang; định dạng ở mục 13).
   Không thêm thư viện PDF: phải nhúng phông tiếng Việt, tự ngắt trang và dựng lại bảng. Đổi lại, người dùng phải chọn "Lưu dưới dạng PDF".
3. **Hồ sơ không tự tính, không tự kết luận**: số, công thức, điều khoản lấy từ kết quả và truy vết của lõi. Bảng tính gốc ghi lệch
   vài số hiệu biểu thức; hồ sơ theo truy vết của lõi.
4. **Phụ lục A tách riêng mọi nhận định kỹ thuật** (`engineeringJudgment`) và giá trị kỹ sư chọn. `publicWording` bỏ mã việc nội bộ
   (U-xx), ô bảng tính, ngày chốt; bản chất "nhận định kỹ thuật" giữ nguyên. Test quét mọi chuỗi
   của thuyết minh và Excel. Phụ lục A còn liệt kê số kỹ sư chọn trong khoảng (γ_r, η, k_ch, f_L) và số nhập khác điều khoản (μ_b, μ_c khác 0,15).
   Số nhập in đủ chữ số, không làm tròn, để không che giá trị sát ngưỡng. Chữ người dùng nhập in nguyên văn (`verbatim`).
5. **Excel tính lại độc lập bằng công thức**, có tên vùng theo ký hiệu tiêu chuẩn, cột "Lõi tính" và "Sai lệch" (báo KHÁC LÕI khi quá 0,1%).
   Sửa ô nhập, kể cả đổi loại móng 8.3 ↔ 8.4, thì tự tính lại. Chỉ dùng hàm từ Excel 2007 (không LET, TEXT, XLOOKUP).
   Kiểm tra cấu tạo và chiều sâu cắt khe cũng là công thức tra sheet Bảng tra theo cấp đường, quy mô, loại móng đang nhập.
   Ô bắt buộc để trống thì điều kiện giới hạn báo #N/A, không coi là 0. Kích thước thanh truyền lực, thanh liên kết ghi theo lõi, đổi h_c hoặc B
   thì ô báo phải chạy lại phần mềm; khối lượng ghi theo lõi.
6. **Đối chiếu trong CI**: test `recalc` ghi file không kèm kết quả, LibreOffice tính lại, so với lõi ở mức 1·10⁻⁹ cho các trường hợp trong `test/fixtures.ts`
   (G1, G2, G2b, G3 hai cách N_e, G3b, G3c, G3e, σ_tmax < 0, không lớp hạt…) và các file bị sửa ô nhập (cấp đường, quy mô, loại móng, tải trục, T_g, bề rộng…), so với lõi chạy lại trên số liệu mới. Máy không có LibreOffice thì bỏ qua;
   CI đặt `REQUIRE_SOFFICE=1` nên thiếu là đỏ.
7. **Vẫn xuất khi không đạt hoặc chưa đủ số liệu cấu tạo**, kết luận ghi rõ KHÔNG ĐẠT / CHƯA KẾT LUẬN. Không xuất khi thiếu đầu vào
   hoặc bảng tra còn `reviewedByEngineer: false`. Thông tin hành chính còn thiếu chỉ nhắc, in "(chưa nhập)".
8. **Chi phí /m² là phụ lục tùy chọn**, mặc định tắt.
9. **File dự án phiên bản 3** thêm thông tin hồ sơ (đơn vị lập, ngày lập, phiên bản, căn cứ thêm); vẫn đọc phiên bản 1, 2.
10. Thư viện `docx`, `exceljs` chỉ nạp khi bấm tải. Hình mặt cắt vẽ SVG bằng nét thật (không `<pattern>`, vì trình duyệt in `<pattern>` thành ảnh mờ),
    nhúng vào Word dưới dạng PNG.

11. **Thuyết minh nộp không nhắc phần mềm** (anh Yan, 27/12/2026): bỏ phụ lục phiên bản phần mềm và bảng tra, bỏ phiên bản lõi ở chân trang,
    vì phần mềm chưa được công nhận hợp pháp, chỉ hỗ trợ tính toán. Lưu ý trách nhiệm và phiên bản lõi, bảng tra hiện trên màn "Xuất hồ sơ";
    Excel thẩm tra giữ phiên bản lõi và cột đối chiếu nhưng đặt bên phải vùng in, trang in không nhắc phần mềm (anh Yan, 27/12/2026). Test quét cả hai.
12. **Ký hiệu vật liệu của Hình 1 theo mẫu đã duyệt 10/12/2026** (`src/hatches.ts`, tên như trong tokens.css); BTXM và bê tông nghèo
    theo ảnh mẫu anh Yan duyệt lại 27/12/2026 (cùng nền chấm và cốt liệu, BTXM thêm gạch chéo). BTN cách ly dùng ký hiệu hạt mịn, móng BTN dùng hạt trung vì đầu vào không khai báo cỡ hạt.
13. **Định dạng Word, PDF, Excel theo brand guideline** (anh Yan, 27/12/2026; thay định dạng đen trắng, Times New Roman 13 duyệt 10/12/2026).
    Tiêu đề, đầu bảng, chân trang màu navy; vạch đầu trang đỏ; chữ đỏ chỉ cho KHÔNG ĐẠT; phông Be Vietnam Pro 20/14/10,5/9 pt, căn trái, giãn dòng 1,4.
    Trị số ở `packages/report/src/brand.ts` và token `--print-*`, test giữ hai nơi khớp nhau.
    - Word nhúng phông Be Vietnam Pro (giấy phép OFL, `packages/ui/src/fonts`); chữ Hy Lạp và vài ký hiệu toán phông này không có thì dùng Arial.
    - Excel không nhúng được phông nên dùng Arial (phông thay thế của guideline). Ô nhập nền xám nhạt, chữ xanh vì guideline không có màu vàng.
    - Lề 32/15/22/30 mm: lề trái giữ 30 mm để đóng tập, lề trên và dưới chừa đầu trang có logo, dải chân trang.
    - Logo do người dùng chọn trong màn "Xuất hồ sơ", lưu cùng dự án (PNG thu nhỏ); không có thì đầu trang ghi tên đơn vị lập. Repo không chứa tên, logo đơn vị.

## Còn mở
- **f_br tối thiểu của Bảng 3** (móng BT nghèo, quy mô rất nặng và cực nặng): lõi chưa kiểm tra. Hồ sơ ghi rõ mục này chưa kiểm tra; thêm vào lõi hay không
  chờ kỹ sư quyết (docs/decisions/0002, U-16).
- **File nhập G8**: đã làm ở PR sau, xem phần bổ sung bên dưới.
- Danh mục căn cứ (TCVN 8858, 8859, Thông tư 12/2025 và 19/2026) là danh sách cố định theo loại vật liệu; kiểm tra hiệu lực trước khi phát hành.

## Bổ sung 27/12/2026: file nhập G8
- `packages/report/src/g8.ts` chỉ sinh sheet "Công trình"; hao phí, giá, tổng hợp do G8 tính. Bố cục theo file G8 xuất ra. File thử cùng bố cục, chín dòng công tác, đã nhập được vào G8 Enterprise 2026.
- Mã định mức lấy từ sổ đơn giá do kỹ sư gán. Đơn vị định mức lấy từ `apps/web/data/g8-norms.json` (mã đã đối chiếu trong G8, định mức 38/2026/TT-BXD); mã chưa có trong bảng ghi dòng tạm tính "TT" và báo, không đoán.
- Khối lượng tính theo diện tích nhập (mặc định 1.000 m²) vì G8 làm tròn 4 số lẻ.
- G8 không đọc mã vữa từ file: màn hình nhắc chuyển đổi vữa sau khi nhập.
- Đã nhập file do phần mềm sinh (1.000 m², 10 công tác) vào G8 với bộ định mức 38/2026: đủ mã, đơn vị, khối lượng, diễn giải; dòng "TT" cũng nhập được. Sau đó bỏ hai công tác tạo nhám, bảo dưỡng vì AF.38216 đã gồm (ADR 0005): file mẫu còn 8 công tác.
- G8 nhận nhầm phông Calibri thành TCVN3 nên file dùng Times New Roman. Đã nhập lại bản cuối (8 công tác, 27/12/2026): G8 tự nhận UNICODE, đủ 8/8 mã, đơn vị, khối lượng, diễn giải, không cảnh báo.
