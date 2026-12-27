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
   Riêng chiều dày móng ngoài khoảng sơ bộ: xem "Kỹ sư đã xác nhận". Mục cảnh báo khác (U-07) không loại phương án, số cảnh báo hiện trong bảng.
6. **Thiếu đơn giá thì không xếp hạng**, nêu số phương án bị bỏ ra và công tác thiếu giá; không mượn giá của f_r khác.
7. **Ngưỡng tỷ lệ sử dụng để trống** mặc định (chỉ cần lõi kết luận đạt); nút điền 95%, 90%. Đây là lựa chọn của kỹ sư, không thuộc TCCS.
8. **Bền vững** (10 phương án rẻ nhất): tính lại ĐK1–3 và cấu tạo với N_e bằng cận trên quy mô (Bảng 1) và, riêng biệt, với P_m tăng
   một bậc. Về cường độ, hai tình huống tách rời cho cùng kết luận như gộp, vì N_e chỉ vào ĐK1, ĐK3 còn P_m chỉ vào ĐK2. Cấu tạo giữ quy mô
   theo N_e thiết kế, nên trên thực tế chỉ đổi khi quy mô Nhẹ có P_m vượt 100 kN (f_r,min 4,0 → 4,5 MPa, Điều 8.2.3). Thiếu một tình huống
   thì ghi "Chưa xét đủ".
9. **Độ nhạy**: đổi từng tham số ±biên người dùng nhập. Đổi f_r thì E_c tra lại Bảng 11 (có E_c thí nghiệm thì giữ E_c đó); ra ngoài Bảng 11 thì ghi không tra được.
10. **Kết quả cũ bị đánh dấu** khi khoảng tìm, phương án gốc, giao thông hoặc đơn giá đổi; phải chạy lại mới lưu được phương án.
11. **Biểu đồ SVG viết tay** thay cho Recharts dự kiến ở ADR 0003: gộp hàng nghìn điểm thành vài path, không thêm thư viện.
    `theme.css` ánh xạ thêm bốn màu `--opt-*` đã duyệt trong tokens.

## Kỹ sư đã xác nhận
- **"P_m tăng một bậc"** (25/12/2026, anh Yan): TCCS 39 không định nghĩa bậc. App để trống, gợi ý các trị số điển hình Điều A.5
  (150, 180, 240 kN) lớn hơn P_m.
- **Chiều dày móng ngoài khoảng Điều 5.2.2, 5.2.6** (25/12/2026, anh Yan): bộ tối ưu mặc định loại, kỹ sư bật "Cho phép chiều dày móng ngoài
  khoảng sơ bộ" khi có căn cứ. Lý do: ĐK1–3 hầu như không đổi theo h_b nên bộ tối ưu luôn chọn móng mỏng nhất (G4, nới h_b xuống 0,10 m:
  770.366 đ/m² so với 826.602 đ/m² ở 0,15 m). Lõi và màn phương án vẫn chỉ cảnh báo. Mọi lớp móng dưới,
  kể cả lớp giữ nguyên, phải khai báo vật liệu, trừ khi cho phép ngoài khoảng và không lọc một lớp thi công.
- **h_c mỏng hơn Bảng 2** (25/12/2026, anh Yan): chỉ cảnh báo (HC-TABLE2), không loại, vì Bảng 2 là tham khảo (Điều 5.1.4). Không cộng vào
  `warningCount` để giữ cách đếm của bảng tính.
- **Bền vững xét lại cả cấu tạo** (25/12/2026, anh Yan), giữ nguyên quy mô giao thông.
- **Số lớp thi công** (25/12/2026, anh Yan): hiện khi lớp móng phải chia từ hai lớp, có ô "Chỉ xét móng rải, lu một lớp"; bước h_b gợi ý 1 cm.
  Trị số ở `data/construction-lifts.json` (CPĐD gia cố xi măng 18 cm, TCVN 8858:2023; CPĐD 20 cm, TCVN 8859:2023), ngoài TCCS 39.
  BT nghèo, BTN chưa có căn cứ nên không tính.
- **Soát `construction-lifts.json`** (27/12/2026, anh Yan ghi nhận đã soát): dựa trên báo cáo của agent độc lập đối chiếu với các bản đăng trên mạng,
  trị số khớp, chưa xem trực tiếp bản gốc. Hai tiêu chuẩn ghi mức "thông thường", không cấm vượt.

## Còn chờ
- Chi phí thêm khi phải chia lớp (lu, tưới ẩm, bảo dưỡng) chưa tính: chưa có định mức làm căn cứ.

## Hoãn lại
Lưu khoảng tìm vào file dự án (hiện chỉ giữ khi đang mở màn hình), duyệt loại móng và kích thước tấm, chi phí vòng đời, đề xuất hướng chỉnh
khi phương án không đạt.
