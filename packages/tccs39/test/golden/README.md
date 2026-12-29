# Golden test TCCS 39:2022

| File | Nhóm | Nguồn | Dung sai | Giai đoạn phải xanh |
| --- | --- | --- | --- | --- |
| `G1-B1.json` | G1 | Ví dụ B.1 (mô hình 8.3) | 0,5% | P1 |
| `G2-B2.json` | G2 | Ví dụ B.2 (mô hình 8.4) | 0,5% | P1 |
| `G2b-alpha-table.json` | G2 | Ví dụ B.2, α_c tra Bảng 10 (11·10⁻⁶) chạy qua bảng tính | 0,1% | P1 |
| `G3-sheet-current.json` | G3 | Bảng tính, nguyên trạng | 0,1% | P1 (kết quả cường độ), P2 (cấu tạo, khe nối) |
| `G3b-lean-concrete.json` | G3 | Bảng tính, biến thể BT nghèo + BTN cách ly (ĐK3) | 0,1% | P1 |
| `G3c-granular-two-layers.json` | G3 | Bảng tính, biến thể 8.3 hai lớp hạt | 0,1% | P1 |
| `G3m-constructive-matrix.json` | G3 | Bảng tính, 8 case phủ nhánh cấu tạo và khe nối (Mục VII, VIII) – `tools/golden-extract/extract_constructive_matrix.py` | 0,1% | P2 |
| `G3e-asphalt-base.json` | G3 | Tính độc lập (không phải bảng tính): đầu vào G3, móng trên BTN h_b = 0,10 m, E_b = 1800 MPa, μ_b = 0,25; k_n theo BT (28) (U-12) – `tools/golden-extract/independent_g3e.py` | 0,1% | U-12 (14/12/2026) |
| `G5-hc-sweep.json` | G5 | Sheet Toi Uu h_c, 18 dòng | 0,1% | P1 |
| `G6-ne.json` | G6 | Sheet Quy Doi Truc Xe (Ne), hai cách | 0,1% | P2 (`sweep-ne.test.ts`) |
| – | G3d | Trạng thái cũ ĐK1 96,9%, ĐK2 106,4% | – | Chờ file đầu vào (0002, S-02) |
| `G4-scenario-medium-load.json` | G4 | Sheet Kich Ban Tai Trung Binh (Claude Sheet, revision 155), 8 phương án, đơn giá trong sheet | 0,1%; chi phí ≤ 1 đ | P2 (`g4-cost.test.ts`); P4 dùng `expected` (phương án rẻ nhất) |
| `G7-deflection.json` | G7 | Số liệu đo võng **giả định**, tính độc lập từ TCCS 39 và TCVN 8867:2025 (không xem code, K_t từ lần đọc toán đồ riêng): A cần Benkelman 3 đoạn, B FWD 2 đoạn, C cần Benkelman, móng trên cũ gia cố xi măng, nhựa 15 cm, đo 14–36 °C – `tools/golden-extract/independent_g7.py` | 0,1% | P6 |

Quy tắc:
- Không sửa số trong golden để test qua. Bảng tính đổi → chạy lại `tools/golden-extract`, review diff, ghi lý do.
- `errata` ghi chỗ ví dụ tiêu chuẩn tự mâu thuẫn và quyết định tạm.
- G1, G2 có `spreadsheetCrossCheck` (cùng đầu vào chạy qua bảng tính) chỉ để đối chiếu; `golden-files.test.ts` kiểm số in khớp bảng tính trong dung sai.
- Khóa của `expected` bám ký hiệu tiêu chuẩn và là hợp đồng với `PavementResult.values` của lõi.
- `expectedConstructive` / `expectedJoints` giữ chuỗi hiển thị của bảng tính; lõi trả giá trị có cấu trúc, `test/helpers/sheet-text.ts` dựng lại chuỗi để so. Số liệu giao thông cho kiểm tra cấu tạo (t, η, trục nặng nhất) của G2b, G3, G3b, G3c lấy từ case vehicle-mix của G6 (cùng trạng thái sheet Ne); G3m ghi riêng `trafficContext` từng case.
