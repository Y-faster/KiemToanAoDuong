# Truy vết công thức TCCS 39:2022/TCĐBVN

Mỗi dòng: biểu thức trong tiêu chuẩn → module lõi sẽ cài đặt → ô bảng tính tương ứng → khóa trong golden.
Đơn vị nội bộ: m, MPa, kN, °C/m. Ký hiệu khóa golden bám ký hiệu tiêu chuẩn (CLAUDE.md).
Nguồn: bản PDF TCCS 39:2022 (QĐ 2231/QĐ-TCĐBVN), Điều 8 trang 27–37, Phụ lục A trang 39–41. Đọc từ ảnh scan ngày 10/12/2026, **kỹ sư cần soát lại**.

Bảng tính = `Kiem Toan Ao Duong Cung` (KT), `Quy Doi Truc Xe (Ne)` (NE), `Toi Uu h_c` (TU).

## 1. Điều kiện giới hạn (Điều 8.2.2) – module `checks`

| BT | Nội dung | Công thức | Ô bảng tính | Khóa golden |
| --- | --- | --- | --- | --- |
| (6) | ĐK1 mỏi | γ_r·(σ_pr + σ_tr) ≤ f_r | KT D91–D93 | dk1Stress, dk1, dk1Ratio |
| (7) | ĐK2 cực đại | γ_r·(σ_pmax + σ_tmax) ≤ f_r | KT D94–D96 | dk2Stress, dk2, dk2Ratio |
| (8) | ĐK3 mỏi móng (BT nghèo, BTĐL) | γ_r·σ_bpr ≤ f_br | KT D99–D101 | dk3Stress, dk3, dk3Ratio |

Tỷ lệ sử dụng = vế trái / vế phải (bảng tính, không có trong tiêu chuẩn – chỉ để hiển thị).

## 2. Giao thông (Điều 8.2.6, Phụ lục A) – module `traffic`

| BT | Công thức | Ô bảng tính | Khóa golden (G6) |
| --- | --- | --- | --- |
| (9) | N_s = Σ N_i·(P_i/P_s)^16 | – | – |
| (A.1) | k_pi = (P_i/P_s)^16, P_s = 100 kN | NE E19:E26 | axleSpectrum[].kp |
| (A.2) | N_s¹ = ADTT·(n/3000)·Σ(k_pi·p_i) | NE D32 | Ns1 |
| A.2, A.3 | ADTT làn = ADTT 2 chiều × hệ số chiều (0,5–0,6) × f_L (Bảng A.1) | NE D31 | ADTTlane |
| (A.3) | N_e = N_s¹·[(1+g_r)^t − 1]·365/g_r·η | NE D33 | Ne |
| Bảng 1 | Quy mô giao thông theo N_e | KT D32 | trafficClass |

Cách "suy từ thành phần xe" (NE D50, D51) là cách của bảng tính, không có trong tiêu chuẩn: n/3000 = Σ q_j·n_j; Σ(k_pi·p_i) = Σ q_j·K_j / Σ q_j·n_j với K_j = Σ (P/100)^16 của từng trục. Về toán học tương đương (A.2) khi phổ trục được suy từ thành phần xe → ghi `engineeringJudgment` cho giả định tải trục từng loại xe.
Nếu g_r = 0, bảng tính dùng N_s¹·365·t (giới hạn của (A.3)).

Cài đặt P2 (11/12/2026): `src/traffic.ts` (`computeNe`). Tính cả hai mục II và IV để đối chiếu, N_s¹ và N_e theo `axleSource`.
- `axle-spectrum`: n/3000 **bắt buộc** (U-11, schema báo lỗi nếu thiếu, không mặc định 1).
- `vehicle-mix`: n/3000 = Σq_j·n_j, Σ(k·p) = Σq_j·K_j/Σq_j·n_j; trace gắn `engineering-judgment`, cảnh báo U-09.
- Σp ≠ 1 hoặc Σq ≠ 1 (|Σ − 1| ≥ 10⁻⁴ như ô G27, G52): cảnh báo SUM-P / SUM-Q, vẫn tính. k_ch ngoài 0,5–0,6: cảnh báo KCH-RANGE.
- Chưa đối chiếu f_L với Bảng A.1 vì đầu vào chưa có loại đường và số làn mỗi chiều (thêm khi làm form nhập P3).
- `maxAxleLoad` = trục đơn nặng nhất của phổ trục đang dùng (KT D118 lấy MAX trên mọi trục đã nhập, kể cả loại xe có q = 0 – giữ như bảng tính).

## 3. Móng – nền tương đương (Điều 8.3.2, 8.3.4, 8.4.1) – module `foundation`

| BT | Công thức | Ô bảng tính | Khóa golden |
| --- | --- | --- | --- |
| (12) | E_t = (E_x/E_0)^α·E_0 | KT D66 | Et |
| (13) | E_x = Σ(h_i²·E_i)/Σh_i² | KT D64 | Ex |
| (14) | α = 0,86 + 0,26·ln h_x | KT D65 | alpha |
| (15) | h_x = Σh_i | KT D63 | hx |
| (17) | E_t = 18621/W_0 (FWD 50 kN, r = 150 mm) | KT D66 | G7 (B): `sections[].Et` |
| (18) | E_t = 13739·W_0^−1,04 (Benkelman, trục 100 kN) | KT D66 | G7 (A): `sections[].Et` |
| (19) | W_0 = W̄ + 1,04·S_w (đơn vị 0,01 mm) | KT D62 | G7: `sections[].W0` |

- Mô hình 8.3: các lớp hạt gồm móng trên hạt + móng dưới. Mô hình 8.4: chỉ các lớp **dưới** móng trên (Điều 8.4.1).
- Độ võng đưa vào BT (19) là độ võng đã xử lý (module `deflection`, trị số ở `data/deflection-processing.json`; TCCS 39 không quy định, anh Yan duyệt 28/12/2026, ADR 0008):
  - Benkelman: W_i = (1/K_q)·K_m·K_t·W_đo. K_q = p·D^1,5/(p_tc·D_tc^1,5) (TCVN 8867:2025 CT (1), (2), (4)); K_t = K(t)/K(30) theo CT (D-2), K(t) là hai đoạn thẳng gặp nhau tại (20 °C; 1,0) đọc từ Hình D.1 (móng trên cũ bằng vật liệu hạt, xử lý nhựa) hoặc D.2 (gia cố xi măng, puzolan), nội suy theo chiều dày nhựa 5–30 cm, dưới 5 cm lấy 1; K_m theo Bảng D.2.
  - FWD: W_i = (50/P)·K_m·K_t·W_đo; K_t, K_m do kỹ sư nhập kèm nguồn; bán kính bản ép khác 150 mm → lỗi.
  - S_w chia cho n − 1 (TCVN 8867 CT (7)); sai số thô: Phụ lục E, chỉ đánh dấu, kỹ sư xác nhận; đoạn đồng nhất: Phụ lục F, chỉ gợi ý.
- Tấm trên mặt đường nhựa cũ (KB3): mô hình 8.3, kiểm toán từng đoạn đồng nhất, lấy đoạn có tỷ lệ sử dụng lớn nhất. E_t nhỏ nhất chưa chắc bất lợi nhất: E_t lớn làm tăng ứng suất nhiệt (golden G7 trường hợp A).
- h_x = 0 → E_t = E_0 (bảng tính; ln 0 không xác định) – nhận định hợp lý, ghi trace.

## 4. Ứng suất do tải trọng – `model83`, `model84`

| BT | Công thức | Điều | Ô bảng tính | Khóa golden |
| --- | --- | --- | --- | --- |
| (10) | σ_pr = k_r·k_f·k_c·σ_ps | 8.3.1 | KT D79 | sigmaPr |
| (11) | σ_ps = 1,47·10⁻³·r^0,70·h_c⁻²·P_s^0,94 | 8.3.2 | KT D78 | sigmaPs |
| (11) | r = 1,21·(D_c/E_t)^(1/3) | 8.3.2 | KT D69 | r |
| (11) | D_c = E_c·h_c³ / [12(1−μ_c²)] | 8.3.2 | KT D67 | Dc |
| (16) | k_f = N_e^λ, λ = 0,057 (tấm), 0,065 (móng BT nghèo/BTĐL) | 8.3.3 | KT D77, D97 | kf, kfBase |
| (20) | σ_pmax = k_r·k_c·σ_pm, σ_pm = σ_ps với P_s = P_m | 8.3.5, 8.4.3 | KT D80, D81 | sigmaPm, sigmaPmax |
| (25) | σ_ps = 1,45·10⁻³/(1 + D_b/D_c)·r_g^0,65·h_c⁻²·P_s^0,94 | 8.4.1 | KT D78 | sigmaPs |
| (25) | D_b = E_b·h_b³ / [12(1−μ_b²)] | 8.4.1 | KT D68 | Db |
| (25) | r_g = 1,21·[(D_c + D_b)/E_t]^(1/3) | 8.4.1 | KT D69 | r |
| (26) | σ_bpr = k_f·k_c·σ_bps (k_f với λ = 0,065) | 8.4.2 | KT D99 (đã nhân γ_r) | dk3Stress |
| (27) | σ_bps = 1,41·10⁻³/(1 + D_c/D_b)·r_g^0,68·h_b⁻²·P_s^0,94 | 8.4.2 | KT D98 | sigmaBps |

Hệ số: k_r (lề cùng dày 0,87 / mỏng hơn 0,92 / lề mềm 1,0), k_c (cao tốc 1,15; cấp I–II 1,10; cấp III 1,05; cấp IV↓ 1,00) – `data/coefficients.json`, Điều 8.3.1.
Bộ hệ số hồi quy có nguồn riêng (a_t/b_t/c_t của k_t, 18621 của E_t, 13739 và −1,04, số mũ 16 của N_e…) cũng ở `data/coefficients.json`; chỉ hằng số trong thân biểu thức như 1,47·10⁻³, 0,70 của BT (11) để trong code.

Hợp đồng đầu vào (P0 vòng 2): `base` là union theo `type` (granular: hb, Eb; cement-treated/asphalt: thêm muB bắt buộc và asphaltInterlayer (asphalt: chỉ `false`, U-12); lean-concrete: thêm fbr); móng dưới là mảng `subbaseLayers: [{h, E}]`; `EcTest` bắt buộc khai báo (null nếu không thí nghiệm).

Cài đặt P1 (10/12/2026): `src/materials.ts`, `foundation.ts`, `model83.ts`, `model84.ts`, `thermal.ts`, `checks.ts` là hàm thuần một công thức; `check.ts` (`checkRigidPavement`) ghép chuỗi và ghi trace; `sweep.ts` (`sweepThickness`) quét h_c cho G5. Chọn mô hình: móng `granular` → 8.3, mọi móng có chất liên kết (`cement-treated`, `asphalt`, `lean-concrete`) → 8.4; ĐK3 chỉ với `lean-concrete`. Kết luận đạt khi tỷ lệ sử dụng ≤ 1 + 1·10⁻⁹ (dung sai số học, tránh kết luận phụ thuộc làm tròn dấu phẩy động khi tỷ lệ sát 1). ĐK2 dùng max(σ_tmax, 0) (U-10, kỹ sư chốt 10/12/2026; khác bảng tính). Móng `asphalt`: k_n luôn theo BT (28) với E_b nhập (U-12, kỹ sư chốt 14/12/2026), `asphaltInterlayer` chỉ nhận `false`; thông tin ASPHALT-BASE-KN nhắc E_b lấy ở 10–15 °C (Điều 9.2). Kiểm chứng bằng golden G3e (tính độc lập). Với 8.3, `Db`, `kn`, `rBeta`, `zeta` trả 0 như bảng tính. Đã bỏ loại móng `old-asphalt-deflection` (KB3 sẽ thêm nhánh riêng ở P6).

Lưu ý: bảng tính KT D99 = γ_r·k_f,b·k_c·σ_bps (đã nhân γ_r) nên khóa `dk3Stress` là vế trái của (8), không phải σ_bpr.

## 5. Ứng suất nhiệt – module `thermal`

| BT | Công thức | Điều | Ô bảng tính | Khóa golden |
| --- | --- | --- | --- | --- |
| (21) | σ_tr = k_t·σ_tmax | 8.3.6 | KT D88 | sigmaTr |
| (22) | σ_tmax = α_c·h_c·E_c·T_g/2·B_L (T_g theo °C/m) | 8.3.6 | KT D86 | sigmaTmax |
| (23) | B_L = 1,77·e^(−4,48·h_c)·C_L − 0,131·(1 − C_L) | 8.3.6 | KT D85 | BL |
| (23) | C_L = 1 − (sh t·cos t + ch t·sin t)/(cos t·sin t + sh t·ch t), t = L/(3r) | 8.3.6 | KT D84 | CL, t |
| (24) | k_t = (f_r/σ_tmax)·[a_t·(σ_tmax/f_r)^b_t − c_t]; (0,841; 1,323; 0,058) hoặc (0,871; 1,287; 0,071), lấy lớn hơn | 8.3.7 | KT D87 | kt |
| (28) | C_L = 1 − [1/(1+ζ)]·(…như 23…), t = L/(3r_g) | 8.4.5 | KT D84 | CL |
| (28) | ζ = −[(k_n·r_g⁴ − D_c)·r_β³] / [(k_n·r_β⁴ − D_c)·r_g³] | 8.4.5 | KT D72 | zeta |
| (28) | r_β = [D_c·D_b / ((D_c + D_b)·k_n)]^(1/4) | 8.4.5 | KT D71 | rBeta |
| (28) | k_n = ½·(h_c/E_c + h_b/E_b)⁻¹; có lớp BTN cách ly trên móng gia cố xi măng / BT nghèo: k_n = 3000 MPa/m; móng trên BTN luôn tính theo công thức (U-12) | 8.4.5, 9.2 | KT D70 | kn |

Nhận định của bảng tính (không có trong tiêu chuẩn): k_t = 0 khi σ_tmax ≤ 0 và chặn k_t ≥ 0. Xảy ra thật với h_c lớn (G5: h_c = 0,35 m cho σ_tmax < 0). Phải gắn `engineeringJudgment: true`.

## 6. Vật liệu – module `materials`

| Đại lượng | Căn cứ | Ô bảng tính | Ghi chú |
| --- | --- | --- | --- |
| E_c theo f_r | Bảng 11, Điều 9.5 | KT D42 | Bảng tính nội suy tuyến tính f_r trung gian (nhận định); có thí nghiệm thì dùng E_c thí nghiệm (D43) |
| α_c | Bảng 10 | KT D46 | Cho phép ghi đè có nguồn (errata E-B2-alphaC) |
| μ_c | Điều 8.3.2 "có thể lấy 0,15" | KT D44 | Kỹ sư nhập |
| μ_b | Điều 8.4.1 ghi 0,15; Ví dụ B.2 dùng 0,20 | KT D53 | Bắt buộc nhập |
| E_b CPĐD gia cố XM | Điều 9.3: 1300–1700 MPa (90 ngày) | KT D52 | Không đặt mặc định |
| f_r tối thiểu | Điều 8.2.3 | KT D109 | `coefficients.frMin` |

## 7. Cấu tạo và khe nối – `constructive`, `joints`

| Kiểm tra | Căn cứ | Ô bảng tính | Khóa golden (expectedConstructive / expectedJoints) |
| --- | --- | --- | --- |
| γ_r trong khoảng | Bảng 9 | KT D107–D108 | gammaRRange, gammaRCheck |
| f_r ≥ f_r,min | Điều 8.2.3 | KT D109–D110 | frMin, frCheck |
| Loại móng trên | Bảng 3, Điều 5.2.1 | KT D111–D112 | baseRequired, baseCheck |
| f_br ≥ f_br,min (móng BT nghèo, BTĐL; quy mô rất nặng, cực nặng) | Bảng 3, Điều 8.2.3 | không có (U-16) | fbrMin, fbrCheck |
| Có móng dưới khi quy mô nặng trở lên | Điều 5.2.5 | KT D113 | subbaseCheck |
| Lề cùng kết cấu (k_r = 0,87) | Điều 5.4.1, 8.3.1 | KT D114 | shoulderCheck |
| h_c tham khảo | Bảng 2 | KT D115 | hcReference |
| Thời hạn phục vụ | Bảng 9 | KT D116 | designLifeCheck |
| η trong khoảng | Bảng A.2 | KT D117 | etaCheck |
| P_m ≥ trục nặng nhất của phổ | Điều 8.2.7, A.5 | KT D118 | PmCheck |
| Lớp BTN cách ly ≥ 30 mm trên móng BT nghèo | Điều 5.2.4 | KT D119 | interlayerCheck (loại móng phải có lớp này đọc từ `baseRequirements.baseSurfaceLayers`) |
| h_b trong khoảng sơ bộ | Điều 5.2.2 | KT D120 | hbCheck |
| L, B, L/B | Điều 5.1.1 | KT D121–D123 | LCheck, BCheck, LBCheck |
| h_tk = h_c + 6 mm | Điều 4.1.2 (đánh số trong bản in; các điều khác dẫn là 4.2.2) | KT D103 | hDesign |
| Thanh truyền lực bắt buộc | Điều 6.2.3 | KT D129 | dowelRequired |
| Kích thước thanh truyền lực | Bảng 6, Điều 6.2.6 | KT D130 | dowel |
| Thanh liên kết | Bảng 5, Điều 6.1.4 | KT D131 | tieBar |
| Chiều sâu cắt khe co | Điều 6.2.4 | KT D132 | contractionCutDepth |
| Chiều sâu cắt khe dọc | Điều 6.1.2, Hình 6(b) | KT D133 | longitudinalCutDepth: 1/3·h móng hạt, 2/5·h móng gia cố (`coefficients.longitudinalCutDepthRatio`); mặt đường nhựa cũ 1/3·h, kỹ sư chọn (`deflection-processing.longitudinalCutDepth`, ADR 0008 mục 16; bảng tính không có) |
| Khe dọc giả khi vệt rải > 4,5 m | Điều 6.1.2 | – (bảng tính không có) | longitudinalFalseJoint: `required` / `not-required` theo đầu vào `pavingWidth`; bỏ trống → `not-evaluated`, cảnh báo PAVING-WIDTH. Ngưỡng: `coefficients.longitudinalFalseJointPavingWidth` |
| Khe ngang ngừng thi công | Điều 6.2.2, Hình 7 | – (bảng tính không có) | constructionJoint: thanh truyền lực theo `dowels.requiredWhen.joints`; cắt (1/5–1/4)·h_tk, rộng 3–8 mm (`constructionJointCutDepthRatio`, `constructionJointCutWidthMm`) dù có thanh – khác khe co giả có thanh (1/4–1/3)·h của Điều 6.2.4 |
| Tấm làn ngoài +0,6 m | Điều 5.1.3 | KT D134 | outerSlabWidth |
| Khe dãn | Điều 6.2.5, Hình 10 | KT D135 | expansionJoint (thêm `dowelRequired`: thanh truyền lực di động, theo `dowels.requiredWhen.joints`) |

Cài đặt P2 (11/12/2026): `src/constructive.ts` (`checkConstructive`), `src/joints.ts` (`designJoints`). Lõi trả giá trị có cấu trúc (khoảng, danh sách loại móng, Ø/L/@ dạng số, trạng thái `pass | fail | warning | not-required | not-evaluated`); chuỗi hiển thị như bảng tính dựng ở UI (test dựng lại trong `test/helpers/sheet-text.ts` để so golden).

| Quy tắc | Căn cứ | Ghi chú cài đặt |
| --- | --- | --- |
| f_r,min | Điều 8.2.3 | Điều kiện trong `coefficients.frMin.cases` (có cấu trúc), xét theo thứ tự như D109; trường hợp "nhẹ không có trục đơn > 100 kN" xét max(P_m, trục nặng nhất phổ trục) ≤ 100 (U-14, kỹ sư chốt 12/12/2026; bảng tính chỉ xét P_m), cảnh báo U-14 khi hai cách khác nhau |
| Loại móng trên | Bảng 3 | Móng loại tốt hơn yêu cầu vẫn đạt theo `baseRequirements.baseTypeRank` (nhận định, U-13, kỹ sư chốt 12/12/2026 giữ như bảng tính) |
| Lề | Điều 5.4.1 | `coefficients.shoulderSameStructure` (đã đối chiếu PDF trang 13) |
| η | Bảng A.2 | Không xét đường trạm thu phí; thiếu bề rộng phần xe chạy với cấp III↓ → `not-evaluated` |
| L tối đa | Điều 5.1.1 | T_g ≥ T_g miền Nam (92 °C/m) thì L ≤ 4,8 m – nhận định cách nhận biết miền Nam qua T_g như D121 |
| Chiều dày móng dưới | Điều 5.2.6 | **Mới, ngoài bảng tính** (U-08): chỉ xét lớp có khai báo `material`; ngoài khoảng → cảnh báo |
| Thanh truyền lực | Bảng 6 | Dòng h lớn hơn gần nhất; h < 200 mm → dòng 200, cảnh báo ngoài bảng U-04-BELOW (U-04, kỹ sư chốt 14/12/2026) |
| Thanh liên kết | Bảng 5 | h ≤ 250 mm → Ø14, còn lại Ø16; cấp B lớn hơn gần nhất (U-05, kỹ sư chốt 14/12/2026); h trong khe trống của bảng → U-05-GAP; B > 4,5 m → U-05-WIDTH |
| Cắt khe co | Điều 6.2.4 | Có thanh truyền lực khi bắt buộc **hoặc** `joints.dowels = true` (bảng tính chỉ xét bắt buộc; khác nhau chỉ khi kỹ sư tự bố trí ở quy mô dưới Nặng) |
| Cắt khe dọc | Điều 6.1.2 | Theo lớp ngay dưới tấm (móng trên), có lớp BTN cách ly vẫn xét móng trên (U-06, kỹ sư chốt 14/12/2026) |
| Mở rộng móng trên | Điều 5.2.8 | `coefficients.baseWidening` (300/650 mm mỗi bên), trả kèm kết quả khe nối |

h dùng chọn dòng Bảng 5, 6 là h_tk làm tròn đến mm (D128) – bước chọn dòng bảng, không phải làm tròn trong chuỗi tính.

## 8. Khối lượng và chi phí – `quantities` (tccs39), `price-book`, `cost` (pave-common)

| Công tác (`work`) | Khối lượng /1 m² | Ghi chú |
| --- | --- | --- |
| `slab-concrete` | h_c (mặc định, anh Yan chốt 11/12/2026); tùy chọn h_tk = h_c + 6 mm | m³ |
| `formwork` | h × chiều dài mép khuôn (m/m²); mặc định (⌈W/B⌉ + 1)/W + 1/L_đổ, thiếu W thì 2/B + 1/L_đổ; người dùng nhập `formEdgeLengthPerM2` là tổng (0: ván khuôn trượt, 1: như sheet G4) | m²; nhận định kỹ thuật – đổ theo dải rộng B, mỗi mép dọc dựng khuôn một lần, mép ngang tại khe ngừng thi công 1 khe / dải / ngày (Điều 6.2.2). L_đổ: tùy chọn `pourLengthPerDay`, mặc định 100 m (giả định U-15, chờ kỹ sư chốt) |
| `surface-finish` | 1 | m², xoa mặt, tạo nhám |
| `curing` | 1 | m², bảo dưỡng |
| `asphalt-interlayer` | 1 | m², khi có lớp BTN cách ly (bắt buộc trên móng BT nghèo / BT đầm lăn – Điều 5.2.4, kiểm ở `checkConstructive`) |
| `tack-coat` | 1 | m², láng nhựa ≥ 10 mm hoặc màng chống thấm ≥ 0,20 L/m² (tưới 2 lần) khi móng gia cố xi măng không có lớp BTN cách ly (Điều 5.2.4, U-15). Điều kiện và mô tả đọc từ `baseRequirements.baseSurfaceLayers` |
| `separation-layer` | 1 | m², giấy dầu / vải địa kỹ thuật trên móng CPĐD (Điều 5.2.4, `baseSurfaceLayers`). Móng BTN: Điều 5.2.4 không nêu, không có bản ghi, không sinh dòng |
| `base:<loại>` | h_b | m³ |
| `subbase:<i>` | h_i | m³ |
| `transverse-joint-cut` | 1/L | m |
| `longitudinal-joint-cut` | (⌈W/B⌉ − 1)/W; W ≤ B: 0; thiếu W: 1/B | m; chỉ khe trong phần xe chạy, chưa tính khe giữa phần xe chạy và lề gia cố (Điều 6.1.3). Tính mọi khe dọc như nhau, chưa phân biệt khe dọc giả (vệt rải > 4,5 m, Điều 6.1.2) với khe dọc ngừng thi công – việc còn mở |
| `dowel-bars` | n · m_thanh / (B · L) khi khe co có thanh truyền lực (bắt buộc Điều 6.2.3 hoặc chọn `joints.dowels`); ngược lại n · m_thanh / (B · L_đổ) – chỉ khe ngừng thi công (Điều 6.2.2, bắt buộc theo `dowels.requiredWhen.joints`; data bỏ trường hợp này thì 0) | kg; n = ⌈(B − 2·e_max)/s_max⌉ + 1 (s_max Bảng 6, e_max 250 mm Điều 6.2.6); m_thanh = π·d²/4·ℓ·ρ, d cận dưới và ℓ tối thiểu của dòng Bảng 6 theo h_tk, ρ = 7850 kg/m³ (TCVN 1651-1:2018). Nhận định U-15; chưa tính khe dãn và các vị trí đặc biệt của Điều 6.2.3 |
| `user:<mã>` | người dùng nhập (`userLines`) | hạng mục nền như lu lèn nền, vải địa kỹ thuật; nối sau dòng của lõi |

Chuỗi `formula` của khối lượng ghi số thô (để truy vết); định dạng số khi in thuộc UI/tầng xuất. Phạm vi theo quyết định U-15 (anh Yan 13/12/2026, phương án C). Chưa tính: thanh liên kết (Bảng 5), thanh truyền lực ở khe dãn và vị trí đặc biệt, khe với lề gia cố, phần mở rộng móng (P4/P5) – nhập qua `userLines`. Chi phí = Σ khối lượng × đơn giá tổng hợp theo công tác (`computeCost`); chỉ nhận `priceType = composite-work`; đơn giá giả định, quá kỳ hoặc chưa hiệu lực → cảnh báo và cờ `provisional`. Sổ đơn giá: mỗi dòng có nguồn (mặc định Sở Xây dựng TP.HCM), kỳ, ngày hiệu lực, mã hiệu định mức; không nguồn thì bắt buộc `assumption: true`.
