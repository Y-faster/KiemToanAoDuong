# ADR 0008: Tấm BTXM trên mặt đường nhựa cũ, E_t từ đo võng (P6, KB3)

Ngày: 28/12/2026. Trạng thái: mục 1–10 anh Yan duyệt 28/12/2026; mục 11–17 là cách cài đặt.

## Bối cảnh
TCCS 39:2022 Điều 8.3.4 chỉ cho BT (17)–(19) từ độ võng đại diện đến E_t, không nói cách xử lý số liệu đo. Phần thiếu lấy theo TCVN 8867:2025 (đến 29/12/2026 theo bản 2011).
Không có hồ sơ đo võng thực tế để đối chiếu.

## Quyết định đã duyệt
1. W₀ = W̄ + 1,04·S_w cho mọi cấp đường (BT 19). Từ cấp III trở lên hiện thêm kết quả với hệ số K của TCVN 8867 để tham khảo, không kiểm toán theo.
2. Đoạn đồng nhất: phương pháp cộng dồn (Phụ lục F) chỉ gợi ý; kỹ sư chỉnh, xác nhận. Đoạn kề lệch ≤ 10% (nhựa cấp cao) hoặc ≤ 15% (cấp thấp hơn) thì gợi ý gộp; dưới 500 m hoặc dưới 20 điểm mỗi làn thì cảnh báo.
3. Benkelman, lớp nhựa 5–30 cm: K_t theo toán đồ Hình D.1, D.2 đã số hóa (mục 18), K_m theo Bảng D.2. Lớp nhựa dày hơn hoặc FWD: kỹ sư nhập hệ số kèm nguồn; để trống thì lấy 1,0 và cảnh báo.
4. FWD lực khác 50 kN: quy đổi tuyến tính kèm cảnh báo; bán kính bản ép khác 150 mm: báo lỗi.
5. Sai số thô (Phụ lục E): phần mềm đánh dấu, kỹ sư xác nhận loại; điểm bị loại vẫn hiện trong hồ sơ.
6. Độ lệch chuẩn chia cho n − 1.
7. Cào bóc sau khi đo thì phải đo lại; lớp bù vênh không cộng vào E_t.
8. Móng làm mới giữa mặt đường cũ và tấm: ngoài phạm vi.
9. Bảng 3, Điều 5.2: không kết luận đạt hay không đạt cho mặt đường cũ, ghi "kỹ sư xác nhận". Kiểm tra tấm và khe nối vẫn áp dụng.
10. Không tự đặt ngưỡng hư hỏng, E_t tối thiểu; bắt buộc nhập tình trạng mặt đường và hiện cảnh báo.

## Cách cài đặt
11. Lõi nhận danh sách đoạn (`base.sections`), kiểm toán từng đoạn và trả đoạn có tỷ lệ sử dụng lớn nhất (`governingSection`). Không chọn theo E_t nhỏ nhất vì E_t lớn làm tăng ứng suất nhiệt.
12. Bảng đo võng thuộc về đoạn tuyến. E_t không lưu trong phương án và không nhập tay được, nên sửa số đo là mọi phương án tính lại.
13. Phần mềm đánh dấu tối đa hai điểm nghi sai số thô mỗi đoạn (`outlier.suggestMaxPoints`); kỹ sư quyết định loại hay giữ. Đoạn yếu ngắn bị gộp vẫn nêu riêng thành "đoạn yếu cục bộ".
14. Mỗi bảng chỉ một phương pháp đo. Mô đun E_đh của TCVN 8867 không thay cho E_t.
15. Tối ưu cho phương án cải tạo chỉ đổi f_r, h_c. Độ nhạy đổi E_t thay cho E_0.
16. Chiều sâu cắt khe dọc giả trên mặt đường nhựa cũ lấy 1/3·h (anh Yan chốt 29/12/2026, thay mức 1/4·h chọn 28/12/2026). Hình 6(b) ghi chung (1/3–2/5)·h, không phân theo móng, nên 1/4 nằm ngoài tiêu chuẩn; Điều 6.1.2 chỉ nêu riêng 1/3 (cấp phối đá dăm) và 2/5 (móng gia cố). Việc chọn 1/3 trong khoảng là nhận định của kỹ sư: lõi gắn cờ, cảnh báo OLD-LONG-CUT, hồ sơ ghi căn cứ "Hình 6(b), kỹ sư chọn". Trị số ở `deflection-processing.json`.
17. File dự án phiên bản 4 thêm bảng đo võng; vẫn đọc phiên bản 1–3.
18. K_t theo TCVN 8867:2025 (anh Yan chọn số hóa toán đồ, 29/12/2026): bản 2025 bỏ công thức (D.1) của bản 2011, mọi chiều dày từ 5 cm tra toán đồ, K_t = K(t)/K(30) theo CT (D-2). Vì vậy phải nhập móng trên của mặt đường cũ (`upperBase`). Mỗi đường là hai đoạn thẳng gặp nhau tại (20 °C; 1,0), data lưu K(t) ở hai đầu trục nhiệt độ, trung bình hai lần đọc độc lập. Nhận định gắn cờ: nội suy tuyến tính giữa các đường 5, 10, 20, 30 cm; dưới 20 °C hình không ghi chiều dày từng đường nên hiểu lớp dày hơn thì dốc hơn, kèm cảnh báo KT-COLD. Chiều dày tra Hình D.1 gồm cả lớp xử lý nhựa, Hình D.2 chỉ gồm bê tông nhựa. Ví dụ mục D.2.3 ghi K_t = 0,868, đọc theo đường vẽ ra 0,860 (thấp hơn khoảng 1%); theo đường vẽ. File dự án cũ thiếu móng trên cũ thì màn hình báo thiếu ô, không tự điền.

## Kiểm chứng
- Golden G7: số liệu giả định, agent độc lập tính lại từ tiêu chuẩn, không xem code; lệch ≤ 0,1%.
- Agent độc lập đối chiếu `deflection-processing.json` với bản PDF: 204/204 giá trị khớp. Bảng E.1, n = 19, k = 5 in 0,209, nghi lỗi in của 0,219; giữ như bản in. Anh Yan ghi nhận đã soát 28/12/2026 theo báo cáo này.
- 29/12/2026 so với file Word TCVN 8867:2025: Bảng 1, D.2, E.1, hệ số K, Phụ lục F không đổi (Bảng E.1 vẫn in 0,209), chỉ K_t đổi. Golden G7 trường hợp A tính lại, thêm trường hợp C; agent độc lập đọc toán đồ riêng, không xem data của phần mềm. Data lấy trung bình lần đọc đó với lần đọc khi viết code nên G7 kiểm công thức chặt hơn kiểm số đọc; số đọc được agent thẩm tra thứ hai đọc lại 32 điểm, lệch không quá 0,008. Anh Yan ghi nhận đã soát bảng tra bản 2025 và chấp nhận hai nhận định ở mục 18 (29/12/2026).
- Nhãn "chưa đối chiếu hồ sơ thực tế" hiện trên màn hình và ngoài vùng in của Excel thẩm tra. Thuyết minh nộp không nhắc phần mềm (ADR 0007 mục 11) nên không in nhãn này.

## Còn mở
- Phụ lục H của TCVN 8867:2025 (tính nhiệt độ trong lớp nhựa từ nhiệt kế hồng ngoại) chưa đưa vào.
- Đối chiếu với một hồ sơ đo võng thật khi có.
