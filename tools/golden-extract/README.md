# Trích golden từ bảng tính

Yêu cầu: LibreOffice (có `soffice` và Python UNO, ví dụ gói `libreoffice-calc` + `python3-uno`).

```bash
# 1. Đặt bảng tính vào reference/ (không commit)
python3 tools/golden-extract/extract_tccs39.py "reference/Kiem toan Ao duong cung TCCS39-2022.xlsx" /tmp/golden
# 2. Ghép thành file golden
python3 tools/golden-extract/compose_golden.py /tmp/golden/_spreadsheet_raw.json packages/tccs39/test/golden
# 3. Review diff, chạy pnpm test:unit
```

- `extract_tccs39.py` chỉ ghi vào ô nhập và đọc ô kết quả; không có công thức kỹ thuật nào trong script.
- G3m (ma trận cấu tạo, khe nối): `python3 tools/golden-extract/extract_constructive_matrix.py "reference/<bảng tính>.xlsx" packages/tccs39/test/golden`, case trong `constructive_matrix_cases.json`.
- `spreadsheet_cases.json`: đầu vào của các lần chạy phụ (Ví dụ B.1, B.2 nhập vào bảng tính; biến thể G3b, G3c).
- File golden ghi sha256 của bảng tính dùng để trích.
