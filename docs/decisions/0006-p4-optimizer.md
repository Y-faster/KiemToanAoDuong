# ADR 0006 – Bộ tối ưu, màn Tối ưu và So sánh (P4)

Ngày: 25/12/2026 · Trạng thái: đề xuất (chờ anh Yan duyệt qua PR)

## Bối cảnh
docs/plan.md KB5–KB7: duyệt lưới f_r × h_c × h_b × h_sb, lọc theo ĐK1–3 và cấu tạo, xếp theo chi phí trực tiếp /m², kiểm tra
bền vững, so sánh 2–6 phương án, độ nhạy. Tiêu chí: tìm lại phương án rẻ nhất của golden G4, lưới đầy đủ dưới 2 giây.

## Quyết định
1. **`packages/optimizer` không biết tiêu chuẩn**: nhận danh sách phương án và hàm đánh giá (đạt, tỷ lệ lớn nhất, chi phí). Ánh xạ
   TCCS 39 nằm ở `apps/web/lib/optimize.ts`, đi đúng đường của màn phương án (`evaluateAlternative`, `evaluateCost`), nên số ở màn
   Tối ưu trùng số khi mở phương án đã lưu. `tccs39` chỉ là devDependency để chạy golden.
2. **Duyệt toàn bộ lưới**, tối đa 10.000 phương án, trong Web Worker. 1.620 phương án mất khoảng 0,6 s.
3. **Khoảng tìm là phạm vi, không phải hệ số**: điền sẵn từ bảng tra và sửa được. f_r: các cột Bảng 11 từ f_r,min; h_c: trị số nhỏ của
   Bảng 2 đến 0,35 m (kế hoạch KB5); h_b: Điều 5.2.2; móng dưới: Điều 5.2.6. Quy mô nặng trở lên không gợi ý bỏ móng dưới (Điều 5.2.5).
   Tải trọng, nền, kích thước tấm, loại móng, mô đun giữ như phương án gốc. Nhiều lớp móng dưới thì chỉ đổi lớp thứ nhất.
4. **Có E_c thí nghiệm thì khóa f_r**: E_c đo được chỉ đúng cho bê tông đã thí nghiệm.
5. **Bắt buộc đủ số liệu kiểm tra cấu tạo** (t, η, trục đơn nặng nhất): thiếu thì không chạy, không xếp hạng phương án mới đạt một nửa.
   Mục cấu tạo ở mức cảnh báo không loại phương án (U-07), số cảnh báo hiện trong bảng.
6. **Thiếu đơn giá thì không xếp hạng**, nêu số phương án bị bỏ ra và công tác thiếu giá; không mượn giá của f_r khác.
7. **Ngưỡng tỷ lệ sử dụng để trống** mặc định (chỉ cần lõi kết luận đạt); nút điền 95%, 90%. Đây là lựa chọn của kỹ sư, không thuộc TCCS.
8. **Bền vững** (10 phương án rẻ nhất): tính lại ĐK1–3 với N_e bằng cận trên quy mô (Bảng 1) và, riêng biệt, với P_m tăng một bậc.
   Hai tình huống tách rời cho cùng kết luận như gộp, vì N_e chỉ vào ĐK1, ĐK3 còn P_m chỉ vào ĐK2. Thiếu một tình huống thì ghi "Chưa xét đủ".
9. **Độ nhạy**: đổi từng tham số ±biên người dùng nhập. Đổi f_r thì E_c tra lại Bảng 11 (có E_c thí nghiệm thì giữ E_c đó); ra ngoài Bảng 11 thì ghi không tra được.
10. **Kết quả cũ bị đánh dấu** khi khoảng tìm, phương án gốc, giao thông hoặc đơn giá đổi; phải chạy lại mới lưu được phương án.
11. **Biểu đồ SVG viết tay** thay cho Recharts dự kiến ở ADR 0003: gộp hàng nghìn điểm thành vài path, không thêm thư viện.
    `theme.css` ánh xạ thêm bốn màu `--opt-*` đã duyệt trong tokens.

## Kỹ sư đã xác nhận
- **"P_m tăng một bậc"** (25/12/2026, anh Yan): TCCS 39 không định nghĩa bậc. App để trống, gợi ý các trị số điển hình Điều A.5
  (150, 180, 240 kN) lớn hơn P_m.

## Cần kỹ sư xác nhận
- **Bền vững chỉ xét cường độ**, không xét lại cấu tạo (N_e hoặc P_m tăng có thể kéo theo f_r,min hay loại móng khác).
- **Bước chiều dày móng** 1–2 cm là bước tìm kiếm, chưa xét chiều dày tối đa một lượt lu (kế hoạch dẫn TCVN 8858:2023, chưa có trong data).

- **Chiều dày ngoài khoảng sơ bộ chỉ cảnh báo**: kế hoạch KB5 ghi giới hạn cấu tạo là ràng buộc cứng; bộ tối ưu theo đúng mức của lõi
  (Điều 5.2.2, 5.2.6 là khoảng sơ bộ, U-07), nên không loại phương án mà hiện số cảnh báo.

## Hoãn lại
Lưu khoảng tìm vào file dự án (hiện chỉ giữ khi đang mở màn hình), duyệt loại móng và kích thước tấm, chi phí vòng đời, đề xuất hướng chỉnh
khi phương án không đạt.
