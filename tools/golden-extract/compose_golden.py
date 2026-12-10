"""Compose packages/tccs39/test/golden/G3*.json, G5, G6 from _spreadsheet_raw.json produced by
extract_tccs39.py, and refresh the spreadsheetCrossCheck block of G1/G2.

Usage: python3 tools/golden-extract/compose_golden.py <raw.json> packages/tccs39/test/golden
"""
import json
import os
import sys

SRC_NOTE = ("Số đọc lại từ ô bảng tính sau khi LibreOffice tính lại toàn bộ; không có số nào do script tự tính. "
            "Dung sai 0,1% theo kế hoạch (mục Bộ golden test).")


def dump(path, obj):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=2)
        f.write("\n")


def main(raw_path, out):
    raw = json.load(open(raw_path, encoding="utf-8"))
    src = raw["source"]
    base_src = {k: src[k] for k in ("type", "revision", "sha256", "engine", "extractedAt")}

    g3 = raw["G3"]
    dump(os.path.join(out, "G3-sheet-current.json"), {
        "id": "G3-sheet-current",
        "group": "G3",
        "title": "Bảng tính hiện hành – đường cấp III, P_m = 180 kN, móng CPĐD gia cố XM (mô hình 8.4)",
        "source": {**base_src, "sheet": "Kiem Toan Ao Duong Cung", "state": "nguyên trạng file, không sửa ô nhập"},
        "model": g3["expected"]["model"]["value"],
        "input": g3["input"],
        "trafficContext": g3["trafficContext"],
        "expected": g3["expected"],
        "expectedConstructive": g3["expectedConstructive"],
        "expectedJoints": g3["expectedJoints"],
        "tolerance": {"rel": 0.001, "reason": SRC_NOTE},
        "notes": [
            "Kế hoạch ghi G3 = 'ĐK1 96,9%; ĐK2 106,4% (không đạt)'. Bảng tính nhận được (bản 07/12/2026) cho ĐK1 97,9%, ĐK2 90,7% (đạt) với cùng cấp III và P_m = 180 kN, nên không tái lập được số trong kế hoạch. Golden này lấy theo trạng thái hiện hành; cần anh xác nhận hoặc cung cấp bộ đầu vào của trạng thái 96,9% / 106,4%.",
            "N_e lấy từ sheet Quy Doi Truc Xe (Ne) theo cách 'Suy từ thành phần xe' (xem G6). Ở P1 dùng N_e làm đầu vào để tách khỏi module traffic.",
            "Đã bỏ thông tin dự án, đơn vị lập, người lập khỏi golden."
        ]
    })
    for case_id, title, note in (
        ("G3b-lean-concrete", "Biến thể hồi quy – móng trên BT nghèo có lớp BTN cách ly (k_n = 3000, có ĐK3)",
         "Biến thể do Claude Code tạo để phủ nhánh ĐK3 và k_n = 3000; E_b = 21000 MPa là giá trị thử (Bảng 11 ứng với f_br = 2,5 MPa), không phải số liệu dự án."),
        ("G3c-granular-two-layers", "Biến thể hồi quy – mô hình 8.3 với 2 lớp hạt, cấu tạo không đạt",
         "Biến thể do Claude Code tạo để phủ E_x nhiều lớp (BT 13) và kiểm tra cấu tạo KHÔNG ĐẠT (móng trên CPĐD ở quy mô Nặng)."),
    ):
        v = raw["variants"][case_id]
        dump(os.path.join(out, f"{case_id}.json"), {
                "id": case_id, "group": "G3", "title": title,
            "source": {**base_src, "sheet": "Kiem Toan Ao Duong Cung", "state": "ô nhập được ghi đè theo tools/golden-extract/spreadsheet_cases.json"},
            "model": v["expected"]["model"]["value"],
            "input": v["input"], "expected": v["expected"],
            "expectedConstructive": v["expectedConstructive"], "expectedJoints": v["expectedJoints"],
            "tolerance": {"rel": 0.001, "reason": SRC_NOTE},
            "notes": [note, "Chỉ kiểm chứng lõi khớp bảng tính, không chứng minh bảng tính đúng tiêu chuẩn ở nhánh này (chưa có ví dụ tiêu chuẩn cho ĐK3)."]
        })

    v = raw["variants"]["G2b-alpha-table"]
    dump(os.path.join(out, "G2b-alpha-table.json"), {
        "id": "G2b-alpha-table", "group": "G2",
        "title": "Biến thể Ví dụ B.2 – α_c tra Bảng 10 cho cuội sỏi (11·10⁻⁶)",
        "source": {**base_src, "sheet": "Kiem Toan Ao Duong Cung", "state": "ô nhập được ghi đè theo tools/golden-extract/spreadsheet_cases.json (G2b-alpha-table)"},
        "model": v["expected"]["model"]["value"],
        "input": v["input"], "expected": v["expected"],
        "expectedConstructive": v["expectedConstructive"], "expectedJoints": v["expectedJoints"],
        "tolerance": {"rel": 0.001, "reason": SRC_NOTE},
        "notes": ["Phủ đường tra Bảng 10 cho cuội sỏi mà G2 (dùng alphaCOverride theo errata E-B2-alphaC, anh Yan chốt 10/12/2026) không kiểm.",
                  "Số lấy từ bảng tính, không phải số in của tiêu chuẩn."]
    })

    g5 = raw["G5"]
    dump(os.path.join(out, "G5-hc-sweep.json"), {
        "id": "G5-hc-sweep", "group": "G5",
        "title": "Quét chiều dày h_c 0,18–0,35 m trên trạng thái G3",
        "source": {**base_src, "sheet": "Toi Uu h_c", "state": "nguyên trạng file"},
        "model": g3["expected"]["model"]["value"],
        "input": g5["input"],
        "columns": g5["columns"],
        "rows": g5["rows"],
        "expected": {"hcMin": {"value": g5["hcMin"], "unit": "m", "cell": "Toi Uu h_c!D6"},
                     "hDesignFromMin": {"value": g5["hDesignFromMin"], "unit": "m", "cell": "Toi Uu h_c!H6"},
                     "kfBase": {"value": g5["kfBase"], "unit": "-", "cell": "Toi Uu h_c!T4"}},
        "tolerance": {"rel": 0.001, "reason": SRC_NOTE},
        "notes": ["Các dòng h_c ≥ 0,29 m có σ_tmax rất nhỏ hoặc âm (h_c = 0,35 m: σ_tmax < 0); bảng tính đặt k_t = 0 khi σ_tmax ≤ 0 và chặn k_t ≥ 0 – đây là nhận định kỹ thuật (engineeringJudgment), tiêu chuẩn không quy định."]
    })

    g6 = raw["G6"]
    dump(os.path.join(out, "G6-ne.json"), {
        "id": "G6-ne", "group": "G6",
        "title": "Quy đổi N_e – theo phổ trục nhập trực tiếp và suy từ thành phần xe",
        "source": {**base_src, "sheet": "Quy Doi Truc Xe (Ne)", "state": "nguyên trạng; đổi ô D15 giữa hai cách tính"},
        "cases": g6,
        "tolerance": {"rel": 0.001, "reason": SRC_NOTE},
        "notes": [
            "Cùng một bộ số liệu đầu vào, hai cách cho N_e khác nhau khoảng 4 lần (phổ trục nhập trực tiếp ≈ 25,7·10^6 → quy mô Rất nặng; suy từ thành phần xe ≈ 6,35·10^6 → Nặng). Phổ trục ở Mục II là số liệu cũ nhập theo loại xe, bảng tính ghi 'cần thay bằng phổ trục cân xe'. Golden chỉ khóa công thức, không xác nhận số liệu giao thông.",
            "Ô n/3000 (D13) đang tạm lấy 1,00 vì chưa có số liệu cân xe."
        ]
    })

    for gid, case_id in (("G1-B1", "B1-sheet"), ("G2-B2", "B2-sheet")):
        path = os.path.join(out, f"{gid}.json")
        g = json.load(open(path, encoding="utf-8"))
        v = raw["variants"][case_id]
        g["spreadsheetCrossCheck"] = {
            "note": "Cùng đầu vào chạy qua bảng tính (độ chính xác đầy đủ). Dùng để thấy phần lệch do ví dụ làm tròn trung gian; không phải tiêu chí đạt của golden.",
            "source": {**base_src, "sheet": "Kiem Toan Ao Duong Cung"},
            "values": {k: e["value"] for k, e in v["expected"].items()},
            "constructiveConclusion": v["expectedConstructive"]["constructiveConclusion"]["value"],
        }
        dump(path, g)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
