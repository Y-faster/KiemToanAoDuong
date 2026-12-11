# KiemToanAoDuong — Kiểm toán áo đường (TCCS 39:2022, sau đó TCCS 38:2022)

## Mục tiêu
Web app kiểm toán kết cấu áo đường. Giai đoạn 1: áo đường cứng BTXM theo TCCS 39:2022, kết quả phải trùng bảng tính gốc (sai số 0,1%).
Kế hoạch chi tiết: docs/plan.md. Truy vết công thức: docs/formulas.md. Quyết định kỹ thuật: docs/decisions/.
Việc tồn và điểm chưa có căn cứ: docs/decisions/0002-p0-unresolved.md (đọc trước khi code P1).

## Quy tắc miền (bắt buộc)
- Không tự đặt hệ số. Mọi giá trị tra bảng hoặc chọn theo điều kiện lấy từ packages/<tiêu chuẩn>/data/*.json, có source.
  Bộ hệ số hồi quy có nguồn riêng (a_t/b_t/c_t, 18621, 13739 và −1,04, 1,04, số mũ 16…) cũng nằm trong data/.
  Chỉ hằng số nằm trong thân một biểu thức (ví dụ 1,47·10⁻³ của BT 11, 0,70, 1,21) để trong code, ghi số hiệu biểu thức ngay cạnh.
- Thiếu căn cứ → dừng và hỏi, không đoán. Không "làm cho test qua" bằng cách sửa golden.
- Golden từ ví dụ tiêu chuẩn (G1, G2) có dung sai 0,5% vì ví dụ làm tròn trung gian; golden từ bảng tính (G3–G6) dung sai 0,1%.
  Mục `errata` trong golden ghi chỗ ví dụ tự mâu thuẫn; làm theo `decision` đã ghi, cần đổi thì hỏi kỹ sư.
- Đơn vị nội bộ: MPa, m, kN, °C/m. Quy đổi đơn vị chỉ ở UI (bảng tính nhập T_g theo °C/cm).
- Phân biệt: theo TCCS / kỹ sư chọn trong khoảng cho phép / engineeringJudgment (ngoài TCCS).
- Ký hiệu biến bám ký hiệu tiêu chuẩn: sigmaPr, sigmaTmax, kt, kf, kr, kc, Et, E0, hc, fr, Ne (khóa trong golden dùng đúng các tên này).
- Không làm tròn trong chuỗi tính. Không viết số dưới dạng chuỗi.
- Đơn giá luôn kèm nguồn, kỳ công bố, ngày hiệu lực; không có thì đánh dấu giả định.
- Toán đồ (TCCS 38) chỉ lấy từ packages/nomograms; mọi thay đổi dữ liệu toán đồ phải chạy lại test đối chiếu Ví dụ D.1, D.2.
- Không commit PDF tiêu chuẩn, bảng tính, hồ sơ dự án, báo giá: để trong reference/ (đã git-ignore). data/ chỉ giữ số hiệu điều khoản và hệ số, không chép nguyên văn tiêu chuẩn.

## Quy ước code
- TypeScript strict, không any, không ép kiểu as trong các package lõi (ESLint chặn). Hàm thuần, không import từ apps/.
- Schema bằng Zod; lỗi nghiệp vụ ném CalcError có mã (packages/pave-common/src/errors.ts).
- So sánh số thực bằng compareClose (pave-common), không dùng ===.
- Test trước, code sau. Mỗi công thức có unit test; mỗi module có golden test.
- Commit nhỏ, mỗi commit một module/tính năng, message tiếng Anh dạng conventional commits.

## Quy trình
- Một đầu việc = một thread = một PR. CI (job verify) xanh trước khi review.
- Review độc lập (đúng tiêu chuẩn, golden, chất lượng code), tối đa 2 vòng sửa; vướng tiêu chuẩn hoặc golden thì hỏi kỹ sư.
- Kỹ sư (anh Yan) duyệt và merge. Không phát hành khi data còn `reviewedByEngineer: false`.

## Lệnh
- pnpm test — toàn bộ test (unit + golden)
- pnpm test:unit — unit, schema data/golden (phải luôn xanh)
- pnpm test:golden — chỉ golden (G1, G2, G2b, G3 + biến thể, G3m, G5, G6 phải xanh; G4 chờ nguồn)
- pnpm test:coverage — toàn bộ test kèm độ phủ tccs39 (ngưỡng 95% dòng lệnh)
- pnpm lint && pnpm typecheck
- pnpm verify — lint + typecheck + unit + golden
- Trích lại golden từ bảng tính: xem tools/golden-extract/README.md (cần LibreOffice)
