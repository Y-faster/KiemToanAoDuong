# KiemToanAoDuong

Phần mềm kiểm toán kết cấu áo đường: giai đoạn 1 áo đường cứng BTXM theo TCCS 39:2022/TCĐBVN, giai đoạn 2 áo đường mềm theo TCCS 38:2022/TCĐBVN.

Trạng thái: **đã xong P0–P5** (lõi kiểm toán, giao diện web, tối ưu, xuất thuyết minh Word/PDF, Excel thẩm tra và file nhập G8) và phần cải tạo của P6 (tấm BTXM trên mặt đường nhựa cũ, chưa đối chiếu hồ sơ thực tế). Golden G1, G2, G2b, G3 (+ biến thể), G3m, G4, G5, G6, G7 xanh. Hướng dẫn sử dụng nằm trong app (`/huong-dan/`); quy trình phát hành ở `docs/release.md`; chưa phát hành. Chi tiết ở mục "Trạng thái" của `docs/plan.md`.

| Thư mục | Nội dung |
| --- | --- |
| `packages/pave-common` | CalcError, so sánh số thực, kiểu đơn vị, trace |
| `packages/tccs39` | Lõi TCCS 39:2022: `data/` bảng tra có nguồn, `test/golden/` golden G1–G7, hợp đồng đầu vào Zod |
| `packages/optimizer` | Duyệt lưới, xếp hạng, độ nhạy (không phụ thuộc tiêu chuẩn) |
| `packages/report` | Thuyết minh 8 mục (Word, trang A4), Excel thẩm tra có công thức |
| `packages/cli` | Khung trống |
| `tools/golden-extract` | Script trích golden từ bảng tính bằng LibreOffice headless |
| `docs/` | `plan.md` (kế hoạch tổng), `formulas.md` (truy vết công thức), `decisions/` (ADR, việc tồn) |
| `reference/` | Tài liệu gốc để trên máy, không commit |

```bash
corepack enable
pnpm install
pnpm verify
```

Quy tắc làm việc với Claude Code: xem `CLAUDE.md`.
