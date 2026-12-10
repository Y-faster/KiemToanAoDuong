# KiemToanAoDuong

Phần mềm kiểm toán kết cấu áo đường: giai đoạn 1 áo đường cứng BTXM theo TCCS 39:2022/TCĐBVN, giai đoạn 2 áo đường mềm theo TCCS 38:2022/TCĐBVN.

Trạng thái: **P0 – chuẩn bị**. Đã có bảng tra `packages/tccs39/data/*.json`, bộ golden `packages/tccs39/test/golden/*.json`, khung monorepo và CI. Lõi tính chưa cài đặt (P1), nên `pnpm test:golden` đang đỏ có chủ đích.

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
