# ADR 0005 – Màn quy đổi N_e và chi phí /m²

Ngày: 24/12/2026 · Trạng thái: đề xuất (chờ anh Yan duyệt qua PR)

## Bối cảnh
Sau P3, anh Yan chốt (24/12/2026) làm màn quy đổi trục xe và chi phí trước khi vào P4. Lõi đã có `computeNe`,
`rigidQuantities`, sổ đơn giá và `computeCost` từ P2; việc này chỉ thêm giao diện, không sửa `packages/tccs39` và `packages/pave-common`.

## Quyết định
1. **Bảng quy đổi trục xe thuộc đoạn tuyến** (`segment.traffic`, `#/p/…/s/…/ne`): các phương án của một đoạn chịu cùng
   dòng xe. Hai cách như lõi: thành phần xe hoặc phổ trục cân xe (n/3000 bắt buộc, U-11). Mọi ô để trống khi mới tạo.
2. **Phương án nối, không chép số** (`trafficLinked`): N_e, t, η, trục đơn nặng nhất tính lại từ bảng của đoạn mỗi lần
   đánh giá, nên sửa bảng thì mọi phương án nối đổi theo. Phương án mới tự nối khi đoạn đã có bảng; phương án cũ giữ số
   nhập tay đến khi người dùng bấm nối. Bỏ nối thì chép số đang dùng vào ô nhập tay. P_m vẫn nhập riêng (Điều 8.2.7).
3. **Cảnh báo quy đổi đi theo phương án**: U-09 vào danh sách cảnh báo; Σ tỷ lệ khác 100 % (lõi vẫn tính như bảng tính) và
   P_s nhập đè khác trục đã dùng để quy đổi (PS-MISMATCH, cảnh báo của giao diện) hiện ngay cạnh kết luận.
4. **Danh mục xe của bảng tính gốc** (golden G6) có nút lấy nhanh: chỉ tên và tải trục giả định, tỷ lệ để trống, ghi vào ô nguồn.
   Loại xe tỷ lệ 0 % vẫn được lõi tính vào trục đơn nặng nhất: giao diện nhắc xóa dòng, không tự lọc.
5. **Sổ đơn giá thuộc dự án** (`project.pricing`, `#/p/…/gia`): chỉ nhận đơn giá tổng hợp theo công tác, nhập tay
   (dự toán G8, báo giá, nguồn khác). Không giả định thì bắt buộc nguồn, kỳ hoặc ngày lập, ngày hiệu lực (`priceItemSchema`).
   Hiệu lực xét tại "Ngày tính chi phí" ghi trong dự án, không theo ngày mở file.
6. **Khóa gán đơn giá = công tác + đặc trưng vật liệu** (`priceKey`: f_r và cốt liệu; loại móng và E_b, f_br; vật liệu và E móng dưới;
   hạng mục người dùng nhập theo tên và đơn vị).
   Một lần gán dùng cho mọi phương án của dự án; đổi f_r hoặc vật liệu thì phải chọn lại đơn giá, không giữ giá cũ. P4 dùng lại ánh xạ này.
7. **Thiếu một đơn giá thì không có tổng**: chỉ báo đã có giá cho mấy công tác. Có giá giả định, quá kỳ hoặc chưa hiệu lực
   thì tổng ghi "SƠ BỘ" (`provisional` của lõi).
8. **Khối lượng** theo h_c, h_tk chỉ khi người dùng chọn; L_đổ và chiều dài mép ván khuôn để trống thì lõi tự lấy (U-15);
   hạng mục nền do người dùng nhập.
9. **File dự án phiên bản 2**: đọc được phiên bản 1 và dữ liệu cũ trên trình duyệt, mục mới nhận giá trị rỗng.
10. **Ô tiền và lưu lượng đọc nhóm hàng nghìn** (`NumberField thousands`): "170.000" là 170000. Các ô khác giữ quy tắc cũ
    (một dấu là dấu thập phân).

## Kiểm thử
- Unit: G6 cả hai cách (0,1%), G3 qua bảng quy đổi bằng nhập tay, G4 tám phương án lệch ≤ 1 đ, đổi vật liệu mất đơn giá, đọc file phiên bản 1.
- E2E (`apps/web/e2e/traffic-cost.spec.ts`): nhập phổ trục, sửa bảng đổi kết luận phương án, tạo sổ đơn giá ra chi phí, tải lại trang.

## Hoãn lại
Nạp giá công bố Sở Xây dựng, đọc file G8, giá riêng cho từng phương án khi cùng vật liệu, hoàn tác, sơ đồ kết cấu.

## Bổ sung 27/12/2026: bộ đơn giá mẫu
Anh Yan yêu cầu lập dự toán mẫu 1 m² bằng G8 và dùng đơn giá đó trong phần mềm (`apps/web/data/reference-prices.json`).
- Chỉ nạp khi người dùng bấm "Dùng đơn giá mẫu (tạm tính)"; mọi dòng là giả định nên chi phí luôn ghi "SƠ BỘ".
- Lưu thành phần vật liệu, nhân công, máy theo đơn vị định mức, quy đổi về đơn vị khối lượng của lõi khi nạp.
- Chỉ tự gán khi vật liệu đúng với dự toán mẫu (f_r = 5 MPa, móng gia cố xi măng E_b = 1300 MPa, móng dưới CPĐD E = 260 MPa); không xét loại cốt liệu; đơn giá lập cho một chiều dày, dùng chung khi chiều dày đổi; vật liệu khác để trống.
- Giá vật tư là giá 7/2023 dùng đồng bộ để so sánh phương án; đá 1x2 và cát thấp hơn giá 11/2026 khoảng 45% (Thông báo 44729/TB-SXD-KTVLXD của Sở Xây dựng TP.HCM ngày 9/12/2026, xem qua trang tổng hợp, chưa đối chiếu bản gốc).
- Xoa mặt, tạo nhám và bảo dưỡng để 0 đ vì đã gồm trong thành phần công việc của AF.38200 (AF.38216); mã AL.19110 và khoản 5.000 đ/m² ban đầu là tính trùng, anh Yan đồng ý bỏ 27/12/2026. Chỉ tự gán 0 đ khi tấm BTXM dùng AF.38216.
- M400 ứng với f_r = 5 MPa là số liệu kinh nghiệm (Bảng 11, Điều 9.5; anh Yan, 27/12/2026). Bảng 11 ghi R nén 42 MPa cho f_r = 5 MPa, cần thí nghiệm cấp phối chứng minh.
