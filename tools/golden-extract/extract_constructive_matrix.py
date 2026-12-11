"""Extract golden G3m (constructive and joint checks over a matrix of cases) from the TCCS 39:2022
audit spreadsheet by recalculating it in LibreOffice.

Usage:
    python3 tools/golden-extract/extract_constructive_matrix.py <workbook.xlsx> packages/tccs39/test/golden

Cases: constructive_matrix_cases.json (same input shape as spreadsheet_cases.json, plus optional
"ne": {cell: value} written into sheet "Quy Doi Truc Xe (Ne)" before recalculation).
No engineering logic here: every expected value is read back from a spreadsheet cell. The only derived
number is maxAxleLoad = MAX of the cells the spreadsheet itself uses in D118 (NE!D38:I47).
"""
import argparse
import json
import os
import shutil
import sys
import tempfile
from datetime import date

sys.path.insert(0, os.path.dirname(__file__))
from extract_tccs39 import KT, NE, read_inputs, read_outputs, sha256, write_inputs  # noqa: E402
from lo_bridge import LibreOffice  # noqa: E402

SRC_NOTE = ("Số đọc lại từ ô bảng tính sau khi LibreOffice tính lại toàn bộ; không có số nào do script tự tính. "
            "Dung sai 0,1% theo kế hoạch (mục Bộ golden test).")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("workbook")
    ap.add_argument("out_dir")
    ap.add_argument("--revision", default="Kiem toan Ao duong cung TCCS39-2022 (Google Sheets, sửa 07/12/2026), D12 = v3.0")
    args = ap.parse_args()
    cases = json.load(open(os.path.join(os.path.dirname(__file__), "constructive_matrix_cases.json"), encoding="utf-8"))
    tmp = tempfile.mkdtemp()
    work = os.path.join(tmp, "wb.xlsx")
    lo = LibreOffice()
    out = {}
    try:
        for case_id, case in cases.items():
            shutil.copy(args.workbook, work)
            wb = lo.open(work)
            write_inputs(wb, case)
            if "designLife" in case:
                wb.set(NE, "D9", case["designLife"])
            for cell, value in case.get("ne", {}).items():
                wb.set(NE, cell, value)
            wb.recalc()
            inp = read_inputs(wb)
            inp["Ne"] = wb.get(KT, "D31")
            _strength, cons, joints = read_outputs(wb)
            axles = [wb.get(NE, f"{c}{r}") for r in range(38, 48) for c in "DEFGHI"]
            ctx = {"designLife": wb.get(NE, "D9"), "eta": wb.get(NE, "D14"),
                   "maxAxleLoad": max(a for a in axles if isinstance(a, float)),
                   "axleSource": wb.get(NE, "D15")}
            out[case_id] = {"note": case["note"], "input": inp, "trafficContext": ctx,
                            "expectedConstructive": cons, "expectedJoints": joints}
            wb.close()
    finally:
        lo.close()
        shutil.rmtree(tmp, ignore_errors=True)
    golden = {
        "id": "G3m-constructive-matrix",
        "group": "G3",
        "title": "Ma trận kiểm tra cấu tạo và khe nối (Mục VII, VIII bảng tính) – phủ các nhánh quy mô, loại móng, kích thước tấm",
        "source": {"type": "spreadsheet", "revision": args.revision, "sha256": sha256(args.workbook),
                   "engine": "LibreOffice headless calculateAll()", "extractedAt": date.today().isoformat(),
                   "sheet": KT, "state": "ô nhập được ghi đè theo tools/golden-extract/constructive_matrix_cases.json"},
        "cases": out,
        "tolerance": {"rel": 0.001, "reason": SRC_NOTE},
        "notes": [
            "Biến thể do Claude Code tạo để phủ nhánh của kiểm tra cấu tạo và khe nối; số liệu thử, không phải số liệu dự án.",
            "Chỉ kiểm chứng lõi khớp bảng tính, không chứng minh bảng tính đúng tiêu chuẩn. Các quy tắc nhận định ghi ở docs/decisions/0002 (U-04, U-05, U-06, U-13).",
            "N_e ghi đè ô D31 của sheet kiểm toán; sheet Quy Doi Truc Xe (Ne) chỉ đổi ô ghi trong 'ne' của từng case.",
            "sha256 khác các golden trích ở P0 vì mỗi lần xuất xlsx từ Google Sheets đóng gói khác; bảng tính nguồn không sửa từ 07/12/2026 10:53 (modifiedTime trên Drive)."
        ]
    }
    path = os.path.join(args.out_dir, "G3m-constructive-matrix.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(golden, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print("written", path)


if __name__ == "__main__":
    main()
