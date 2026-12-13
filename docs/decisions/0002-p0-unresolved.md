# Việc tồn sau P0: điểm chưa có căn cứ, sai lệch trong ví dụ, nguồn còn thiếu

Ngày: 10/12/2026. Mỗi mục ghi: hiện trạng, đề xuất, ai quyết. "Nhận định" = engineeringJudgment, lõi phải gắn cờ và hiện cảnh báo.

## A. Nguồn golden còn thiếu hoặc không khớp kế hoạch

| Mã | Vấn đề | Đề xuất |
| --- | --- | --- |
| S-01 | **G4 – đã có nguồn (12/12/2026).** Sheet `Kich Ban Tai Trung Binh` nằm trong bản Claude Sheet "Kiem toan Ao duong cung TCCS39-2022", revision 155 (không có trong hai bản trên Drive). Sheet có 7 phương án TB-1…TB-7 và một dòng liên kết phương án đang nhập ở sheet Kiểm toán, không phải TB-1…TB-8; số "TB-2 ĐK 86,7%" trong kế hoạch là trạng thái cũ (E_0 = 40), revision 155 cho TB-2 ĐK1 84,5%, ĐK2 76,5% (E_0 = 45). | Golden `G4-scenario-medium-load.json` + `g4-cost.test.ts`: tỷ lệ ĐK1, ĐK2 của 8 phương án khớp lõi trong 0,1% (đo được ≤ 1·10⁻¹⁵); chi phí /m² khớp ≤ 1 đ khi tính trên h_tk và thêm ba công tác của sheet (U-15); phương án rẻ nhất TB-4, với giới hạn tỷ lệ ≤ 0,90 là TB-3, ≤ 0,87 là TB-2. Mọi đơn giá trong golden coi là giả định. **13/12/2026 (anh Yan gửi báo giá):** giá BTXM M400–M500 suy từ báo giá bê tông thương phẩm 30/11/2026 (hiệu lực 01/12/2026, gồm VAT và vận chuyển, có giá M150–M300): giá M300 + n cấp × 50.000 đ/m³, ÷ 1,08, × 1,05 hao hụt, + 380.000 đ/m³ nhân công, máy; test khóa phép suy này. Vẫn là giả định vì M400–M500 ngoài dải mác có giá; nhà cung cấp phải xác nhận f_r. |
| S-02 | **G3 không tái lập được số trong kế hoạch.** Kế hoạch ghi ĐK1 96,9%, ĐK2 106,4% (không đạt). Bảng tính hiện hành (cấp III, P_m = 180 kN) cho ĐK1 97,9%, ĐK2 90,7% (đạt). | **Đã chốt 10/12/2026 (anh Yan):** G3 = trạng thái hiện hành; plan.md ghi cả G3d (96,9% / 106,4%, không đạt), thêm khi có file đầu vào cũ, không chặn P1. |
| S-03 | **Hai cách tính N_e lệch 4 lần trên cùng bộ số liệu** (phổ trục Mục II: 25,7·10⁶ → Rất nặng; suy từ thành phần xe: 6,35·10⁶ → Nặng). Phổ trục Mục II là số liệu cũ. | Không phải lỗi công thức; G6 chỉ khóa công thức. Nguyên nhân định lượng: (1) ô D13 n/3000 để giữ chỗ 1,00 trong khi Σq·n của thành phần xe là 2,96; (2) phổ trục Mục II cho Σk·p = 36,9 so với 3,08 suy từ thành phần xe (≈ 12 lần). Ở P2, n/3000 là **đầu vào bắt buộc**, không có mặc định (U-11). Với hồ sơ thật cần số liệu cân xe. |
| S-04 | Bản cũ của bảng tính (Drive, 07/12/2026 10:35) có lỗi ô k_c: `VALUE("1.05")` bị hiểu thành ngày (46143) do định dạng vùng, ĐK1 thành 199.534 MPa. Bản 10:53 đã sửa bằng cột số riêng. | Dùng bản 10:53 (sha256 trong golden). Bài học cho app: không lưu số dạng chuỗi (đã có trong CLAUDE.md). |

## B. Sai lệch trong ví dụ của tiêu chuẩn (errata, ghi trong golden)

| Mã | Nội dung | Quyết định tạm |
| --- | --- | --- |
| E-B1-kt | B.1 chỉ tính k_t với bộ hệ số thứ nhất (0,357); Điều 8.3.7 bảo lấy max của hai bộ (≈ 0,358). | Làm theo Điều 8.3.7; lệch nằm trong dung sai. |
| E-B2-alphaC | B.2 ghi cuội sỏi α_c = 11·10⁻⁶ nhưng tính σ_tmax bằng 10·10⁻⁶. Dùng 11·10⁻⁶ thì σ_tmax ≈ 1,413 MPa, ĐK1 ≈ 93,5% thay vì 91,4%. | **Đã chốt 10/12/2026 (anh Yan):** G2 giữ `alphaCOverride = 1,0·10⁻⁵` như ví dụ đã tính; G2b tra Bảng 10 (11·10⁻⁶). |
| E-B2-muB | Điều 8.4.1 ghi μ_b = 0,15; B.2 dùng 0,20. | μ_b là đầu vào bắt buộc. |
| E-B2-kr-text | B.2 ghi "k_r = 0,87 (lề đất)" nhưng lề cùng kết cấu; giá trị 0,87 đúng. | Lỗi chữ, không ảnh hưởng. |
| E-412 | Ví dụ B.1, B.2 dẫn "Điều 4.2.2" cho 6 mm dự phòng mài mòn; bản in đánh số mục này là 4.1.2 (dưới tiêu đề 4.2). | Trace ghi "Điều 4.1.2 (đánh số trong bản in; các điều khác dẫn là 4.2.2)". |

## C. Quy tắc bảng tính không có trong tiêu chuẩn (nhận định)

| Mã | Quy tắc | Ô bảng tính | Ghi chú |
| --- | --- | --- | --- |
| U-01 | Ranh giới quy mô: Nhẹ khi N_e < 3·10⁴; các cấp trên khép cận trên (≤ 10⁶ là Trung bình…). Bảng 1 không nói giá trị đúng bằng ranh giới thuộc cấp nào. | D32 | Giữ như bảng tính, gắn cờ. |
| U-02 | E_c nội suy tuyến tính theo f_r giữa các cột Bảng 11; chặn f_r trong [1,0; 5,5]. | D42 | P1: lõi nội suy (gắn cờ, cảnh báo U-02); ngoài [1,0; 5,5] ném OUT_OF_RANGE thay vì chặn. |
| U-03 | k_t = 0 khi σ_tmax ≤ 0, chặn k_t ≥ 0. | D87, TU N | Xảy ra thật khi h_c ≥ 0,29 m (G5). |
| U-04 | Thanh truyền lực: h trung gian lấy dòng Bảng 6 lớn hơn gần nhất; h < 200 mm vẫn lấy dòng 200. | D130 | Đề xuất: h < 200 mm → cảnh báo ngoài bảng. |
| U-05 | Thanh liên kết: h ≤ 250 → Ø14, còn lại Ø16 (Bảng 5 bỏ trống 251–259 mm và < 200 mm); khoảng cách lấy cấp B lớn hơn gần nhất. | D131 | Giữ, gắn cờ. |
| U-06 | Chiều sâu cắt khe dọc giả xét theo **lớp ngay dưới tấm** (móng trên); văn bản Điều 6.1.2 nói "lớp móng dưới". | D133 | Cần kỹ sư chọn cách hiểu. |
| U-07 | Kiểm tra η theo Bảng A.2 và P_m so với phổ trục chỉ ra CẢNH BÁO, không chặn. | D117, D118 | Giữ. |
| U-08 | Chưa kiểm tra chiều dày móng dưới (Điều 5.2.6: CPĐD 180–240 mm, CPĐD gia cố XM 150–200 mm) và vật liệu móng dưới theo quy mô. | – | **P2:** kiểm tra chiều dày khi lớp khai báo `material` (ngoài khoảng → cảnh báo, đếm vào kết luận cấu tạo); chưa kiểm tra vật liệu móng dưới theo quy mô (cần thêm chỉ tiêu CBR vào đầu vào). |
| U-09 | Cách suy phổ trục từ thành phần xe (NE Mục IV) và tải trục giả định từng loại xe. | NE D38:I47 | Phương pháp của bảng tính; tải trục giả định phải ghi nguồn khi dùng cho hồ sơ. |
| U-10 | ĐK2 cộng thẳng σ_tmax kể cả khi âm (σ_pmax + σ_tmax), trong khi k_t đã bị chặn ≥ 0 (U-03). G5 tại h_c = 0,35 m: ĐK2 38,75% thay vì 39,19% nếu chặn σ_tmax ≥ 0, tức lệch về phía không an toàn (nhỏ). | KT D90, TU cột ĐK2 | **Đã chốt 10/12/2026 (anh Yan): chặn σ_tmax ≥ 0 trong ĐK2.** Lõi dùng max(σ_tmax, 0), gắn engineeringJudgment, cảnh báo U-10; golden G5 dòng h_c = 0,35 m sửa dk2Ratio 0,38749 → 0,39195, ghi trong `engineerDecisions` của file. |
| U-12 | Móng trên bằng BTN (`base.type = "asphalt"`, mô hình 8.4): Điều 8.4.5 chỉ cho k_n = 3000 MPa/m khi "có lớp BTN cách ly". Khi chính móng trên là BTN, tấm tiếp xúc trực tiếp với nhựa nên lấy 3000 hay tính theo BT (28) đều có lý. Chưa có case kiểm chứng (bảng tính chưa trích biến thể móng BTN). | – | P1: lõi theo cờ `asphaltInterlayer` và phát cảnh báo ASPHALT-BASE-KN. Cần kỹ sư quyết; thêm golden G3e nếu bảng tính có lựa chọn móng BTN. |
| U-13 | Móng trên loại tốt hơn loại Bảng 3 yêu cầu vẫn đạt (ví dụ BT nghèo cho quy mô Nặng, BTN/CTB cho quy mô Nhẹ). Bảng 3 chỉ liệt kê loại nên dùng, không xếp hạng. | D112 | **Đã chốt 12/12/2026 (anh Yan): giữ như bảng tính.** Điều 5.2.1 chỉ nói "nên lựa chọn" theo Bảng 3 và chỉ cấm móng CPĐD cho quy mô từ trung bình trở lên; thứ hạng `baseRequirements.baseTypeRank` (CPĐD 1 < CTB = BTN 2 < BT nghèo 3) giữ nguyên, lõi vẫn gắn cờ nhận định và cảnh báo U-13. Không đổi golden. |
| U-14 | f_r,min quy mô Nhẹ: bảng tính xét "không có trục đơn > 100 kN" bằng P_m (D109); Điều 8.2.3 nói theo xe nặng có trục đơn > 100 kN, tức có thể phải xét cả phổ trục. Ví dụ G3m M01: P_m = 100 kN, phổ trục có trục 140 kN → bảng tính 4,0 MPa, theo văn bản 4,5 MPa. | D109 | **Đã chốt 12/12/2026 (anh Yan): theo văn bản Điều 8.2.3.** Lõi xét trục đơn bằng max(P_m, trục nặng nhất phổ trục), gắn cờ nhận định và cảnh báo U-14 khi khác bảng tính. Hai cách chỉ khác khi P_m nhập thấp hơn phổ trục, lúc đó CK P_m (Điều 8.2.7, A.5) đã không đạt nên kết luận chung không đổi. Golden G3m M01 sửa frMin 4,0 → 4,5, frCheck đạt → không đạt, kết luận 1 → 2 yêu cầu chưa thỏa, ghi trong `engineerDecisions` của file. |
| U-15 | Phạm vi chi phí /m²: sheet G4 tính ván khuôn (khối lượng = h_tk, 170.000 đ/m²), màng/tưới dính bám (1 m²) và "hạng mục cố định" 90.939 đ/m² (lu nền, vải địa, xoa mặt + khe, thép khe, bảo dưỡng) mà `rigidQuantities` không sinh; ngược lại lõi có cắt khe ngang (1/L), khe dọc (1/B) mà sheet gộp trong hạng mục cố định. Sheet cũng tính BTXM trên h_tk, app mặc định h_c. | KB J8:J12, Y25:Y32 | Golden giữ nguyên cách tính của sheet; test thêm ba dòng của sheet, bỏ hai dòng cắt khe, chạy tùy chọn `design-thickness`. Không đổi lõi. **Anh Yan quyết 13/12/2026: phương án C – tách theo bản chất.** (1) Ván khuôn vào lõi: khối lượng = h_tk × chiều dài mép khuôn trên 1 m², mặc định suy từ bề rộng phần xe chạy và B, người dùng sửa được; 1,0 m/m² tái hiện sheet. (2) Màng / tưới dính bám vào lõi: 1 m²/m² khi móng gia cố xi măng, không có lớp BTN cách ly. (3) Hạng mục cố định tách: xoa mặt, bảo dưỡng vào lõi (1 m²/m²); thanh truyền lực theo L, B, h (Bảng 6) làm ở đợt sau; lu nền K98, vải địa là hạng mục nền do người dùng nhập; phần cắt khe / trám khe trong khoản gộp bỏ vì lõi đã có dòng khe. Số golden G4 không đổi: test đặt chiều dài mép khuôn 1,0 và nhập tay phần còn lại của sheet. Làm ở nhánh riêng sau PR G4. Phân tích: ba khoản ≈ 141.000 đ/m² (~17% chi phí TB-4) nhưng không đổi thứ tự rẻ nhất (TB-4; TB-3 khi ≤ 0,90; TB-2 khi ≤ 0,87) với hệ số mép khuôn 1; 0,369 hay 0. |
| U-11 | Hệ số n/3000 (D13) để mặc định 1,00, là nguyên nhân chính làm hai cách N_e lệch 4 lần (S-03). | NE D13 | **P2 xong:** `trafficInputSchema` bắt buộc n/3000 với cách phổ trục; UI hiển thị Σq·n tham khảo (P3). |

## D. Còn phải làm
- Kỹ sư soát `packages/tccs39/data/*.json` với bản tiêu chuẩn (đặt `reviewedByEngineer: true` sau khi soát).
- Kiểm tra hiệu lực hiện hành của TCCS 39:2022 và cơ quan kế thừa của Tổng cục Đường bộ VN trước khi phát hành.
- KB3 (đo võng) chưa có case kiểm chứng – không đổi so với kế hoạch.
- Bổ sung data (chưa có trong `data/`): Bảng 4; khoảng E vật liệu móng theo Điều 9.3–9.4; Điều 5.1.5; yêu cầu IRI và H_tb của Điều 4.1.2. Điều 5.2.8 đã thêm ở P2 (`coefficients.baseWidening`).
- P2 thêm vào `data/` (dataVersion 0.2.0, `reviewedByEngineer: false`): điều kiện có cấu trúc của `frMin`, `shoulderSameStructure` (Điều 5.4.1), `baseWidening` (Điều 5.2.8), `baseTypeRank` (nhận định U-13). Đã đối chiếu Điều 5.2.2–5.2.8, 5.4.1 với PDF trang 12–13.
- Khối lượng BTXM /m²: **đã chốt 11/12/2026 (anh Yan)** mặc định theo h_c (chiều dày kiểm toán); h_tk = h_c + 6 mm chỉ khi người dùng chọn (`quantities.ts`, docs/formulas.md).
- Ví dụ B.2: đã chốt 10/12/2026 giữ `alphaCOverride = 1e-5` cho G2 (theo số ví dụ đã tính) và thêm G2b tra Bảng 10 (E-B2-alphaC).
