# KiemToanAoDuong

Phần mềm kiểm toán kết cấu áo đường: giai đoạn 1 áo đường cứng BTXM theo TCCS 39:2022/TCĐBVN, giai đoạn 2 áo đường mềm theo TCCS 38:2022/TCĐBVN.

Trạng thái: **đã xong P2** (lõi kiểm toán KB1, KB2, cấu tạo, khe nối, N_e, sổ đơn giá và chi phí). Golden G1, G2, G2b, G3 (+ biến thể), G3m, G5, G6 xanh; G4 chưa có nguồn. Tiếp theo: P3 giao diện. Chi tiết ở mục "Trạng thái" của `docs/plan.md`.

| Thư mục | Nội dung |
| --- | --- |
| `packages/pave-common` | CalcError, so sánh số thực, kiểu đơn vị, trace |
| `packages/tccs39` | Lõi TCCS 39:2022: `data/` bảng tra có nguồn, `test/golden/` golden G1–G6, hợp đồng đầu vào Zod |
| `packages/optimizer`, `report`, `cli` | Khung trống cho P4, P5 |
| `tools/golden-extract` | Script trích golden từ bảng tính bằng LibreOffice headless |
| `docs/` | `plan.md` (kế hoạch tổng), `formulas.md` (truy vết công thức), `decisions/` (ADR, việc tồn) |
| `reference/` | Tài liệu gốc để trên máy, không commit |

```bash
corepack enable
pnpm install
pnpm verify
```

Quy tắc làm việc với Claude Code: xem `CLAUDE.md`.
