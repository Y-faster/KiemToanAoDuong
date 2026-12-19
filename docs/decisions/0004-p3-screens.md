# ADR 0004 – Màn hình Dự án → Đoạn → Phương án (P3)

Ngày: 19/12/2026 · Trạng thái: đề xuất (chờ anh Yan duyệt qua PR màn hình P3)

## Bối cảnh
Nền giao diện (ADR 0003) đã có `packages/ui` và `apps/web` xuất tĩnh. P3 cần: màn hình Dự án → Đoạn tuyến → Phương án,
form nhập theo `pavementInputSchema`, kết luận ĐK1–3 tức thì, lưu/mở JSON ghi phiên bản lõi và bảng tra,
E2E nhập G3 ra đúng kết quả (docs/plan.md, P3). Không sửa lõi `packages/tccs39`.

## Quyết định
1. **Một trang, điều hướng bằng hash** (`#/p/<dự án>/s/<đoạn>/a/<phương án>`): app xuất tĩnh không cần máy chủ,
   nút Quay lại của trình duyệt vẫn dùng được (`apps/web/lib/route.ts`).
2. **Dữ liệu trên trình duyệt**: danh sách dự án tự lưu vào `localStorage` (`kiemtoan.workspace.v1`). Đọc từng dự án:
   dự án hỏng bị bỏ, dự án đọc được vẫn giữ; khi đọc không trọn vẹn thì sao lưu chuỗi gốc sang khóa `…backup-<thời điểm>`
   trước khi app ghi lại và báo người dùng. Hai thẻ trình duyệt cùng mở thì thẻ ghi sau thắng (chấp nhận ở MVP).
   File JSON là cách chuyển máy, gửi thẩm tra, lưu hồ sơ.
3. **Phương án lưu dạng bản nháp** (`AlternativeDraft`, `apps/web/lib/model.ts`): mọi ô có thể trống khi đang nhập; đơn vị
   lưu là đơn vị của lõi. **Phương án mới để trống mọi ô**: app không tự điền hệ số hay giá trị mặc định (CLAUDE.md).
   Ô tùy chọn để trống thì bỏ khỏi đầu vào, lõi tự xử lý theo tiêu chuẩn (P_s theo Điều 8.2.6, E_c tra Bảng 11,
   vệt rải chưa đánh giá kèm cảnh báo PAVING-WIDTH).
4. **Dựng đầu vào lõi** (`buildInput`): đủ ô bắt buộc thì qua `pavementInputSchema`; schema của lõi là nơi quyết định hợp lệ,
   lỗi hiện theo tên ô. Số liệu cho kiểm tra cấu tạo (t, η, trục đơn nặng nhất của phổ trục) thiếu thì vẫn tính cường độ,
   phần cấu tạo ghi "Chưa đánh giá". P3 nhập N_e trực tiếp; màn hình quy đổi N_e để sau.
5. **Ô gõ sai không vào lõi**: `NumberField.onValueChange(value, state)` với `state.level === "error"` chỉ ghi lỗi,
   không sửa bản nháp; panel kết luận tạm ẩn kết quả và liệt kê ô lỗi, tránh hiển thị kết quả của số cũ như kết quả hiện hành.
   Ô bị xóa trắng (`state.empty`) thì ghi null: bản nháp, file JSON và panel đều báo "còn thiếu", không giữ số cũ.
   Lỗi theo dõi theo đường dẫn ô; xóa lớp móng dưới thì dời số thứ tự, đổi loại móng chỉ bỏ lỗi của ô biến mất; nhóm thu gọn
   vẫn giữ ô trong trang (`keepMounted`). Rời phương án khi còn ô gõ sai thì bản nháp giữ giá trị hợp lệ gần nhất, mở lại thấy đúng giá trị đó.
6. **Kết luận lấy từ lõi**: thẻ ĐK1–3 theo `verdict`, `strengthOk`, `constructiveOk`; kết luận chung "Đạt" khi lõi kết luận đạt
   cả cường độ và cấu tạo. Lõi ném `CalcError` thì hiện mã và thông báo, không làm sập giao diện.
7. **`CheckStatus` của kiểm tra cấu tạo** (`CONSTRUCTIVE_STATUS` trong `packages/ui`): `warning` → vàng, chữ "CẢNH BÁO";
   `not-evaluated` → xám, chữ "Chưa đánh giá"; `not-required` → xám, chữ "Không xét". Màu không đứng một mình.
8. **File dự án JSON** (`format: "kiemtoan-aoduong/project"`, `formatVersion: 1`): ghi `engine.coreVersion`
   (version package `@kiemtoan/tccs39` + 7 ký tự commit lúc build, do `next.config.ts` đưa vào) và `engine.data`
   (mã, `dataVersion`, `reviewedByEngineer` của từng bảng tra). Mở file luôn tính lại bằng lõi và bảng tra hiện hành;
   khác phiên bản hoặc khác trạng thái soát thì báo từng bảng và nhắc soát lại. Trùng mã dự án thì hỏi ghi đè, không thì mở thành bản sao.
   Định dạng chưa phát hành: file thử trước khi lớp móng dưới có `id` (trong PR này) không mở được; từ khi phát hành,
   đổi cấu trúc thì tăng `formatVersion` và chuyển đổi file cũ.
9. **Dự án mẫu** (`lib/sample.ts`) dùng số liệu golden G3 để làm quen; test giữ trùng golden. Đây là ví dụ, không phải mặc định.
10. **Điện thoại**: panel kết luận lên trước form; bảng cuộn ngang trong khung, trang không tràn ngang.
11. **Gợi ý nhập dưới từng ô** (`lib/suggestions.ts`, góp ý của anh Yan 19/12/2026): số liệu tra từ data đã soát
    (Bảng 1, 2, 3, 9, 11, A.2; Điều 5.1.1, 5.2.2, 5.2.5, 5.2.6, 6.1.2, 8.2.3, 8.2.8, 8.3.2, A.5), đổi theo cấp đường và quy mô.
    Nút điền nhanh đi qua cùng đường với gõ tay, không phải mặc định: ô vẫn trống đến khi người dùng bấm. Không có nút điền
    cho số liệu riêng của dự án (P_m, N_e, E_0, E_b). Ô không có bảng tra trong data ghi "ứng dụng chưa có bảng tra".

## Kiểm thử
- Unit (`apps/web/test`, chạy trong `pnpm test:unit`): dựng đầu vào, chạy lõi qua đường giao diện cho G3 (sai số 0,1%),
  lưu/mở file, điều hướng, không gian làm việc, dự án mẫu.
- E2E (`apps/web/e2e/g3.spec.ts`): nhập G3 bằng bàn phím kiểu Việt Nam (T_g theo °C/cm) → ĐK1 97,9% (sát ngưỡng),
  ĐK2 90,7%, đạt cường độ và cấu tạo, tỷ lệ khớp golden trong 0,1%; vệt rải; gõ sai; lưu rồi mở ở trình duyệt mới; dự án mẫu.

## Hoãn lại
- Màn hình quy đổi N_e (phổ trục / thành phần xe), hoàn tác/làm lại, lịch sử phiên bản phương án, ghi đè α_c có nguồn,
  đề xuất hướng chỉnh khi không đạt, sơ đồ kết cấu, tab chi phí: các PR sau của P3–P5.
- "Dùng thử với 1 dự án thật" (tiêu chí P3) do anh Yan làm sau khi PR này merge.
