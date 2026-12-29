# KiemToanAoDuong — Kiểm toán áo đường (TCCS 39:2022, sau đó TCCS 38:2022)

## Mục tiêu
Web app kiểm toán kết cấu áo đường. Giai đoạn 1: áo đường cứng BTXM theo TCCS 39:2022, kết quả phải trùng bảng tính gốc (sai số 0,1%).
Kế hoạch chi tiết: docs/plan.md (mục "Trạng thái" ở cuối ghi giai đoạn đã xong). Truy vết công thức: docs/formulas.md. Quyết định kỹ thuật: docs/decisions/.
Việc tồn và điểm chưa có căn cứ: docs/decisions/0002-p0-unresolved.md (đọc trước khi bắt đầu mỗi giai đoạn).

## Hiện trạng (P5 xong, P6 đã phát hành nội bộ 0.10.0; cập nhật 29/12/2026; cập nhật khi kết thúc mỗi giai đoạn)
- Đã xong: P0 (khung repo, data, golden), P1 (lõi KB1, KB2), P2 (cấu tạo, khe nối, N_e hai cách, sổ đơn giá, chi phí), P3 (giao diện MVP; anh Yan thử một dự án đã thực hiện, đạt, 24/12/2026), màn quy đổi N_e và chi phí (ADR 0005), P4 (tối ưu, so sánh, độ nhạy; ADR 0006), P5 phần thuyết minh Word/PDF và Excel thẩm tra (ADR 0007), file nhập G8 và bộ đơn giá mẫu (ADR 0007, ADR 0005, phần bổ sung 27/12/2026), kiểm tra f_br tối thiểu theo Bảng 3 (U-16).
- P6 phần cải tạo (KB3, ADR 0008): tấm BTXM trên mặt đường nhựa cũ, E_t từ đo võng. Hướng dẫn sử dụng trong app và quy trình phát hành (`docs/release.md`) xong 29/12/2026; phát hành nội bộ dạng web, đăng nhập bằng email (anh Yan chọn 29/12/2026), bản 0.10.0 đang dùng (29/12/2026). Merge PR đổi `packages/tccs39/package.json` là đưa bản mới lên ngay.
- Đổi tên nút, tên ô trên giao diện thì sửa trang Hướng dẫn (`apps/web/app/huong-dan/page.tsx`, có test đối chiếu) và chụp lại ảnh bằng `apps/web/scripts/guide-shots.mjs`.
- Phần đo võng (KB3) theo TCVN 8867:2025 từ 0.10.0 (29/12/2026): K_t số hóa từ Hình D.1, D.2 (anh Yan chọn; ADR 0008 mục 18), không quay lại công thức A = 0,35/0,3 của bản 2011.
- Đã chốt, làm theo, không tự đổi:
  - KB3 (28/12/2026, anh Yan; ADR 0008): W₀ = W̄ + 1,04·S_w cho mọi cấp đường, hệ số K của TCVN 8867 chỉ hiện tham khảo từ cấp III trở lên; gợi ý chia đoạn, loại điểm đo do kỹ sư xác nhận; móng làm mới giữa mặt đường cũ và tấm ngoài phạm vi; không tự đặt ngưỡng hư hỏng, E_t tối thiểu; khe dọc giả cắt 1/3·h (anh Yan chốt lại 29/12/2026, thay 1/4; trong khoảng (1/3–2/5)·h của Hình 6(b), cảnh báo OLD-LONG-CUT). Giao diện không cho nhập tay E_t.
  - Nhãn "chưa đối chiếu hồ sơ thực tế" của KB3 giữ đến khi có dự án đo võng thật: hiện trên màn hình và ngoài vùng in của Excel, không in trong thuyết minh nộp.
  - `data/deflection-processing.json` `reviewedByEngineer: true` theo bản 2025 (29/12/2026, anh Yan), theo báo cáo đối chiếu của agent độc lập; anh Yan chấp nhận nội suy theo chiều dày và cách hiểu nửa dưới 20 °C (lớp dày hơn thì dốc hơn, cảnh báo KT-COLD). Bảng E.1, n = 19, k = 5 giữ 0,209 như bản in.
  - U-10: ĐK2 dùng max(σ_tmax, 0) (engineeringJudgment, cảnh báo U-10); golden G5 dòng h_c = 0,35 m đã cập nhật kèm lý do trong `engineerDecisions`.
  - U-11: n/3000 là đầu vào bắt buộc khi tính N_e theo phổ trục, không có mặc định.
  - Khối lượng BTXM /m² mặc định theo h_c (chiều dày kiểm toán); h_tk = h_c + 6 mm chỉ khi người dùng chọn.
  - G3 = trạng thái hiện hành của bảng tính (ĐK1 97,9%, ĐK2 90,7%); G3d (96,9% / 106,4%) thêm khi có file đầu vào cũ.
  - G2 giữ α_c = 10·10⁻⁶ như ví dụ B.2 đã tính; G2b tra Bảng 10 (11·10⁻⁶).
  - U-13 (12/12/2026, anh Yan): móng trên xếp hạng cao hơn loại Bảng 3 nêu vẫn đạt (CPĐD 1 < CTB = BTN 2 < BT nghèo 3), gắn cờ, cảnh báo U-13 – như bảng tính D112.
  - L_đổ (14/12/2026, anh Yan): `pourLengthPerDay` = 100 m/dải/ngày là mặc định (giả định U-15, ngoài TCCS), người dùng chỉnh theo năng lực, điều kiện thi công.
  - U-14 (12/12/2026, anh Yan): f_r,min xét trục đơn bằng max(P_m, trục nặng nhất phổ trục) theo Điều 8.2.3 (khác bảng tính D109), cảnh báo U-14 khi khác; golden G3m M01 cập nhật kèm lý do trong `engineerDecisions`.
  - U-12 (14/12/2026, anh Yan): móng trên BTN luôn tính k_n theo BT (28) với E_b nhập (E_b ở 10–15 °C, Điều 9.2), không dùng 3000; móng BTN với `asphaltInterlayer: true` → INVALID_INPUT. ASPHALT-BASE-KN là thông tin. Golden G3e tính độc lập (không phải bảng tính).
  - U-04, U-05, U-06 (14/12/2026, anh Yan): giữ quy tắc của bảng tính (Bảng 6 dòng lớn hơn gần nhất, h < 200 → dòng 200 kèm cảnh báo ngoài bảng; Bảng 5 h ≤ 250 → Ø14, cấp B lớn hơn gần nhất; khe dọc xét móng trên, kể cả khi có lớp BTN cách ly). Cảnh báo ghi "kỹ sư chốt 14/12/2026", vẫn gắn cờ engineeringJudgment.
  - U-16 (27/12/2026, anh Yan): f_br tối thiểu 2,5 MPa của móng BT nghèo, BTĐL khi quy mô rất nặng, cực nặng (Bảng 3) là kiểm tra cấu tạo, thiếu → không đạt (bảng tính không có).
  - f_r,min (14/12/2026, anh Yan): đường cấp III–VI quy mô nhẹ không có trục đơn > 100 kN lấy 4,0 MPa (Điều 8.2.3, "đường khác có quy mô nhẹ" là ngoại lệ của mức 4,5).
  - Data (19/12/2026, anh Yan): 11 file `data/*.json` đã soát với bản PDF, `reviewedByEngineer: true` kèm `reviewedBy`, `reviewedAt` (schema bắt buộc hai trường này khi true). Agent độc lập đối chiếu trước: 275/280 giá trị khớp, 0 sai, 5 giá trị ngoài TCCS đều gắn nhãn. Sửa số trong data/ thì đặt lại `reviewedByEngineer: false` cho file đó đến khi kỹ sư soát lại (19/12/2026: 3 file sửa ở PR 12 đã soát lại, xem dòng dưới).
  - Bộ tối ưu (25/12/2026, anh Yan; ADR 0006): mặc định loại chiều dày móng ngoài khoảng Điều 5.2.2, 5.2.6 (kỹ sư bật cho phép), lõi vẫn chỉ cảnh báo; h_c dưới Bảng 2 chỉ cảnh báo HC-TABLE2; kiểm tra bền vững xét lại cả cấu tạo, giữ quy mô giao thông; bậc tăng P_m để trống, gợi ý Điều A.5.
  - `data/construction-lifts.json` (số lớp thi công, TCVN 8858:2023, TCVN 8859:2023, ngoài TCCS 39) `reviewedByEngineer: true` (27/12/2026, anh Yan) theo báo cáo đối chiếu của agent độc lập với các bản đăng trên mạng; chưa xem trực tiếp bản gốc. Hai trị số là mức "thông thường", không dùng để kết luận đạt/không đạt.
  - Đơn giá mẫu (27/12/2026): `apps/web/data/reference-prices.json` lấy từ dự toán mẫu 1 m² lập bằng G8, tất cả là giả định, chỉ nạp khi người dùng bấm; tạo nhám, bảo dưỡng đã gồm trong AF.38216, không tính riêng (anh Yan, 27/12/2026); M400 cho f_r = 5 MPa là số liệu kinh nghiệm. Mã, đơn vị định mức cho file nhập G8 ở `apps/web/data/g8-norms.json`: chỉ thêm mã đã đối chiếu trong G8. Đổi bố cục `packages/report/src/g8.ts` thì phải nhập thử lại vào G8.
- 19/12/2026: Điều 5.2.4, 6.2.2 (khe ngừng, Hình 7), 6.2.5 (khe dãn), ngưỡng vệt rải 4,5 m (6.1.2) và chiều sâu cắt khe ngừng (1/5–1/4)h đã vào data, lõi đọc từ data. `base-requirements.json`, `coefficients.json`, `dowels.json` anh Yan ký soát lại 19/12/2026 (agent độc lập đối chiếu ảnh trang: 19/20 đạt, 0 sai; bỏ câu viện dẫn Điều 6.1.1 chưa đối chiếu được). UI P3 cần ô nhập chiều rộng vệt rải `pavingWidth` (bỏ trống → cảnh báo PAVING-WIDTH). Kỹ sư chốt 19/12/2026: khe ngừng cắt theo Hình 7 (1/5–1/4)·h dù có thanh truyền lực; `pavingWidth` tùy chọn; chiều sâu cắt khe dọc ngừng thi công (Hình 6(a)) chưa tính.
- U-15 bốn mục còn lại (13/12/2026): `rigidQuantities` sinh thêm `dowel-bars` (kg/m², Bảng 6, Điều 6.2.2, 6.2.3), `separation-layer` (móng CPĐD, Điều 5.2.4), ván khuôn ngang tại khe ngừng (1/L_đổ) và khe dọc (⌈W/B⌉ − 1)/W. L_đổ = 100 m (`pourLengthPerDay`) là mặc định kỹ sư chấp nhận 14/12/2026.
- G4 (sheet Kich Ban Tai Trung Binh, revision 155) đã có golden `G4-scenario-medium-load.json`: chi phí so theo cách tính của bảng tính (h_tk, chiều dài mép khuôn 1 m/m², hạng mục cố định nhập như dòng `user:`, bỏ cắt khe – U-15, phương án C). Tiêu chí P4 "tìm lại phương án rẻ nhất" là TB-4 (TB-3 khi giới hạn tỷ lệ ≤ 0,90, TB-2 khi ≤ 0,87); `packages/optimizer/test/golden/g4-optimizer.test.ts` khóa tiêu chí này (25/12/2026).

## Quy tắc miền (bắt buộc)
- Không tự đặt hệ số. Mọi giá trị tra bảng hoặc chọn theo điều kiện lấy từ packages/<tiêu chuẩn>/data/*.json, có source.
  Bộ hệ số hồi quy có nguồn riêng (a_t/b_t/c_t, 18621, 13739 và −1,04, 1,04, số mũ 16…) cũng nằm trong data/.
  Chỉ hằng số nằm trong thân một biểu thức (ví dụ 1,47·10⁻³ của BT 11, 0,70, 1,21) để trong code, ghi số hiệu biểu thức ngay cạnh.
- Thiếu căn cứ → dừng và hỏi, không đoán. Không "làm cho test qua" bằng cách sửa golden.
- Golden từ ví dụ tiêu chuẩn (G1, G2) có dung sai 0,5% vì ví dụ làm tròn trung gian; golden từ bảng tính (G2b, G3 và biến thể, G3m, G4, G5, G6) dung sai 0,1%; G7 (đo võng giả định, tính độc lập) 0,1%.
  Mục `errata` trong golden ghi chỗ ví dụ tự mâu thuẫn; làm theo `decision` đã ghi, cần đổi thì hỏi kỹ sư.
- Đơn vị nội bộ: MPa, m, kN, °C/m. Quy đổi đơn vị chỉ ở UI (bảng tính nhập T_g theo °C/cm).
- Phân biệt: theo TCCS / kỹ sư chọn trong khoảng cho phép / engineeringJudgment (ngoài TCCS).
- Ký hiệu biến bám ký hiệu tiêu chuẩn: sigmaPr, sigmaTmax, kt, kf, kr, kc, Et, E0, hc, fr, Ne (khóa trong golden dùng đúng các tên này).
- Không làm tròn trong chuỗi tính. Không viết số dưới dạng chuỗi.
- Đơn giá luôn kèm nguồn, kỳ công bố, ngày hiệu lực; không có thì đánh dấu giả định.
- Giao diện: màu, phông, bề mặt chỉ lấy từ packages/ui (tokens.css đã duyệt); không viết mã màu trong apps/web (ESLint chặn). Kết luận đạt/không đạt lấy từ verdict của lõi, UI không tự so tỷ lệ. Xem docs/decisions/0003-p3-ui-foundation.md.
- `packages/optimizer` không phụ thuộc tiêu chuẩn (không import tccs39 trong src/): dùng lại cho TCCS 38. Đạt/không đạt lấy từ hàm đánh giá của nơi gọi; thiếu đơn giá thì không xếp hạng, không coi là 0 đ.
- `packages/report` chỉ trình bày kết quả của lõi, không tự tính hay tự kết luận; hồ sơ không được lộ mã việc nội bộ (U-xx), ô bảng tính, ngày chốt (test quét). Thuyết minh nộp không nhắc phần mềm, phiên bản lõi hay bảng tra; lưu ý đó chỉ hiện trên màn hình; Excel thẩm tra để phiên bản và cột đối chiếu ngoài vùng in (anh Yan, 27/12/2026). Màu, phông, cỡ chữ của Word, Excel lấy từ `src/brand.ts` (brand guideline, anh Yan, 27/12/2026; ADR 0007 mục 13), trùng token `--print-*`; logo, tên đơn vị là dữ liệu người dùng nhập, không đưa vào repo. Ký hiệu vật liệu lấy từ `src/hatches.ts` theo mẫu đã duyệt, không tự vẽ mẫu mới. Đổi công thức lõi thì sửa cả công thức Excel (`src/tccs39/workbook.ts`) đến khi `pnpm test:recalc` xanh.
- Toán đồ (TCCS 38) chỉ lấy từ packages/nomograms; mọi thay đổi dữ liệu toán đồ phải chạy lại test đối chiếu Ví dụ D.1, D.2.

## Bảo mật và bản quyền (repo sẽ chuyển public)
- Không commit PDF tiêu chuẩn, bảng tính, hồ sơ dự án, báo giá: để trong reference/ (đã git-ignore). data/ chỉ giữ số hiệu điều khoản và hệ số, không chép nguyên văn tiêu chuẩn.
- Không ghi tên dự án, chủ đầu tư, đơn vị tư vấn, địa danh của công trình cụ thể, người lập/kiểm hồ sơ dự án hay số hợp đồng thật vào bất kỳ file nào trong repo (code, data, golden, docs, test, message commit, tiêu đề và nội dung PR). Dùng tên trung tính: "dự án mẫu", "đường KCN mẫu", "CĐT".
- Được ghi: cơ quan ban hành tiêu chuẩn, định mức, giá công bố và địa bàn áp dụng giá (ví dụ Sở Xây dựng TP.HCM, TT-BXD); kỹ sư duyệt, maintainer của repo (ví dụ "anh Yan (kỹ sư)" trong `decidedBy`).
- Golden chỉ giữ số liệu đầu vào và kết quả cần cho tính toán; nguồn bảng tính ghi bằng tên tài liệu chung, revision và sha256, không ghi đường dẫn máy cá nhân hay link Drive.
- Không commit khóa, token; không ghi email cá nhân hay email khách hàng trong nội dung file (email noreply trong metadata commit thì được).

## Quy ước code
- TypeScript strict, không any, không ép kiểu as trong các package lõi (ESLint chặn). Hàm thuần, không import từ apps/.
- Schema bằng Zod; lỗi nghiệp vụ ném CalcError có mã (packages/pave-common/src/errors.ts).
- So sánh số thực bằng compareClose (pave-common), không dùng ===.
- Test trước, code sau. Mỗi công thức có unit test; mỗi module có golden test.
- Commit nhỏ, mỗi commit một module/tính năng, message tiếng Anh dạng conventional commits.

## Quy trình
- Một đầu việc = một thread = một nhánh = một PR. Tối đa 2–3 luồng song song, không hai luồng cùng sửa một module lõi.
- CI có bốn check, cả bốn phải xanh trước khi review: "XLSX tính lại (LibreOffice)", "Web (build, E2E)" và hai check bắt buộc của ruleset: "Lint, typecheck, unit" (job id `verify`: lint, typecheck, unit, rồi độ phủ tccs39 ≥ 95% chạy toàn bộ test nên golden đỏ cũng làm check này đỏ) và "Golden (G1–G6)". Trên GitHub không có check nào tên "verify"; `pnpm verify` là lệnh chạy cục bộ.
- Review độc lập (agent khác, không phải agent viết code): đúng tiêu chuẩn, golden, chất lượng code. Tối đa 2 vòng sửa; vướng tiêu chuẩn hoặc golden thì hỏi kỹ sư, không tự quyết.
- Kết thúc giai đoạn: cập nhật mục "Trạng thái" của docs/plan.md, docs/decisions/0002 và mục "Hiện trạng" ở trên (mục nào đã chốt ghi ngày và người chốt).
- Kỹ sư (anh Yan) duyệt và merge bằng squash. Khi báo sẵn sàng merge, soạn sẵn:
  - Tiêu đề squash: `Px: <tóm tắt tiếng Việt> (#n)` cho việc của một giai đoạn (ví dụ `P2: Cấu tạo, khe nối, N_e, sổ đơn giá và chi phí (#3)`); việc ngoài giai đoạn dùng tiền tố conventional, ví dụ `docs: … (#n)`.
  - Nội dung squash: các gạch đầu dòng việc đã làm, golden đạt, quyết định của kỹ sư, việc còn mở.
- Không phát hành khi data còn `reviewedByEngineer: false`.

## Lệnh
- pnpm test — toàn bộ test (unit + golden)
- pnpm test:unit — unit, schema data/golden (phải luôn xanh)
- pnpm test:golden — chỉ golden (G1, G2, G2b, G3 + biến thể, G3m, G4, G5, G6, G7 phải xanh)
- pnpm test:recalc — Excel thẩm tra tính lại bằng LibreOffice, so với lõi (bỏ qua khi máy không có soffice; job CI "XLSX tính lại (LibreOffice)")
- pnpm test:coverage — toàn bộ test kèm độ phủ tccs39 (ngưỡng 95% dòng lệnh)
- pnpm lint && pnpm typecheck
- pnpm verify — lint + typecheck + unit + golden (chạy cục bộ trước khi đẩy)
- pnpm dev — chạy web (apps/web, Next.js qua webpack); trang design system ở /dev/ui
- pnpm build:web && pnpm test:e2e — build xuất tĩnh rồi chạy Playwright (job CI "Web (build, E2E)")
- Trích lại golden từ bảng tính: xem tools/golden-extract/README.md (cần LibreOffice)
