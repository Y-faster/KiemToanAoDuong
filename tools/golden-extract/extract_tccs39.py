"""Extract golden cases G3, G5, G6 (and spreadsheet cross-checks for G1, G2) from the
TCCS 39:2022 audit spreadsheet by recalculating it in LibreOffice.

Usage:
    python3 tools/golden-extract/extract_tccs39.py <workbook.xlsx> <out_dir> [--revision TEXT]

Nothing here contains engineering logic: every number written to the golden files is read
back from a spreadsheet cell after LibreOffice recalculation. Inputs are written into the
spreadsheet's own input cells.
"""
import argparse
import hashlib
import json
import os
import shutil
import sys
import tempfile
from datetime import date

sys.path.insert(0, os.path.dirname(__file__))
from lo_bridge import LibreOffice  # noqa: E402

KT = "Kiem Toan Ao Duong Cung"
NE = "Quy Doi Truc Xe (Ne)"
TU = "Toi Uu h_c"

ROAD_CLASS = {"Cao tốc": "expressway", "Cấp I": "I", "Cấp II": "II", "Cấp III": "III", "Cấp IV": "IV"}
ROAD_CLASS_INV = {v: k for k, v in ROAD_CLASS.items()}
AGGREGATE = {"Đá granit": "granite", "Đá vôi": "limestone", "Cuội sỏi": "gravel", "Đá silic / Sa thạch": "silica"}
AGGREGATE_INV = {v: k for k, v in AGGREGATE.items()}
BASE = {"Vật liệu hạt (CPĐD)": "granular", "CPĐD gia cố xi măng": "cement-treated",
        "Bê tông nghèo / BT đầm lăn": "lean-concrete", "BTN / đá dăm trộn nhựa": "asphalt",
        "Mặt đường nhựa cũ (đo võng)": "old-asphalt-deflection"}
BASE_INV = {v: k for k, v in BASE.items()}
TRAFFIC = {"Nhẹ": "light", "Trung bình": "medium", "Nặng": "heavy", "Rất nặng": "very-heavy", "Cực nặng": "extreme"}
STATUS = {"ĐẠT (PASS)": "pass", "KHÔNG ĐẠT (FAIL)": "fail", "CẢNH BÁO": "warning", "KHÔNG YÊU CẦU": "not-required",
          "BẮT BUỘC": "required", "KHÔNG BẮT BUỘC": "not-required", "ĐẠT": "pass", "KHÔNG ĐẠT": "fail"}
KR_BY_SHOULDER = {0.87: "same-thickness", 0.92: "thinner", 1.0: "flexible"}

# --- main audit sheet: (key, cell, unit, reference, kind) -------------------------------
KT_OUT = [
    ("trafficClass", "D32", "-", "Bảng 1", "traffic"),
    ("model", "D50", "-", "Điều 8.2.1", "model"),
    ("alphaC", "D46", "1/°C", "Bảng 10", "num"),
    ("Ec", "D42", "MPa", "Bảng 11 (nội suy tuyến tính – nhận định của bảng tính)", "num"),
    ("hx", "D63", "m", "BT (15)", "num"),
    ("Ex", "D64", "MPa", "BT (13)", "num"),
    ("alpha", "D65", "-", "BT (14)", "num"),
    ("Et", "D66", "MPa", "BT (12)", "num"),
    ("Dc", "D67", "MN.m", "BT (11)", "num"),
    ("Db", "D68", "MN.m", "BT (25)", "num"),
    ("r", "D69", "m", "BT (11) / (25): r hoặc r_g", "num"),
    ("kn", "D70", "MPa/m", "BT (28), Điều 8.4.5", "num"),
    ("rBeta", "D71", "m", "BT (28)", "num"),
    ("zeta", "D72", "-", "BT (28)", "num"),
    ("kr", "D75", "-", "Điều 8.3.1", "num"),
    ("kc", "D76", "-", "Điều 8.3.1", "num"),
    ("kf", "D77", "-", "BT (16)", "num"),
    ("sigmaPs", "D78", "MPa", "BT (11) / (25), P_s = 100 kN", "num"),
    ("sigmaPr", "D79", "MPa", "BT (10)", "num"),
    ("sigmaPm", "D80", "MPa", "BT (11) / (25), P_s = P_m", "num"),
    ("sigmaPmax", "D81", "MPa", "BT (20)", "num"),
    ("CL", "D84", "-", "BT (23) / (28)", "num"),
    ("BL", "D85", "-", "BT (23)", "num"),
    ("sigmaTmax", "D86", "MPa", "BT (22)", "num"),
    ("kt", "D87", "-", "BT (24); chặn k_t ≥ 0 là nhận định của bảng tính", "num"),
    ("sigmaTr", "D88", "MPa", "BT (21)", "num"),
    ("dk1Stress", "D91", "MPa", "BT (6): γ_r(σ_pr + σ_tr)", "num"),
    ("dk1", "D92", "-", "BT (6)", "status"),
    ("dk1Ratio", "D93", "-", "BT (6)", "num"),
    ("dk2Stress", "D94", "MPa", "BT (7): γ_r(σ_pmax + σ_tmax)", "num"),
    ("dk2", "D95", "-", "BT (7)", "status"),
    ("dk2Ratio", "D96", "-", "BT (7)", "num"),
    ("kfBase", "D97", "-", "BT (16), λ = 0,065", "num"),
    ("sigmaBps", "D98", "MPa", "BT (27)", "num"),
    ("dk3Stress", "D99", "MPa", "BT (26), (8)", "num"),
    ("dk3", "D100", "-", "BT (8)", "status"),
    ("dk3Ratio", "D101", "-", "BT (8)", "num"),
    ("strengthOk", "D102", "-", "Mục VI bảng tính: đạt đồng thời ĐK1, ĐK2 (và ĐK3 nếu có)", "strength"),
    ("hDesign", "D103", "m", "Điều 4.1.2: h_c + 6 mm", "num"),
]
KT_CONSTRUCTIVE = [
    ("gammaRRange", "D107", "Bảng 9", "text"),
    ("gammaRCheck", "D108", "Điều 8.2.4, Bảng 9", "status"),
    ("frMin", "D109", "Điều 8.2.3", "num"),
    ("frCheck", "D110", "Điều 8.2.3", "status"),
    ("baseRequired", "D111", "Bảng 3, Điều 5.2.1", "text"),
    ("baseCheck", "D112", "Bảng 3, Điều 5.2.1", "status"),
    ("subbaseCheck", "D113", "Điều 5.2.5", "status"),
    ("shoulderCheck", "D114", "Điều 5.4.1, 8.3.1", "status"),
    ("hcReference", "D115", "Bảng 2", "text"),
    ("designLifeCheck", "D116", "Bảng 9", "status"),
    ("etaCheck", "D117", "Bảng A.2", "status"),
    ("PmCheck", "D118", "Điều 8.2.7, A.5", "status"),
    ("interlayerCheck", "D119", "Điều 5.2.4", "status"),
    ("hbCheck", "D120", "Điều 5.2.2", "status"),
    ("LCheck", "D121", "Điều 5.1.1", "status"),
    ("BCheck", "D122", "Điều 5.1.1", "status"),
    ("LBCheck", "D123", "Điều 5.1.1", "status"),
    ("constructiveConclusion", "D124", "Mục VII bảng tính", "text"),
]
KT_JOINTS = [
    ("hJointMm", "D128", "mm", "h_tk × 1000, làm tròn mm"),
    ("dowelRequired", "D129", "-", "Điều 6.2.3"),
    ("dowel", "D130", "mm", "Bảng 6, Điều 6.2.6"),
    ("tieBar", "D131", "mm", "Bảng 5, Điều 6.1.4"),
    ("contractionCutDepth", "D132", "mm", "Điều 6.2.4"),
    ("longitudinalCutDepth", "D133", "mm", "Điều 6.1.2 (bảng tính xét lớp ngay dưới tấm – nhận định)"),
    ("outerSlabWidth", "D134", "m", "Điều 5.1.3"),
    ("expansionJoint", "D135", "-", "Điều 6.2.5"),
]

# input cells of the main sheet
KT_IN = {"roadClass": "D29", "gammaR": "D30", "Pm": "D33", "TgPerCm": "D34", "L": "D35", "B": "D36",
         "carriagewayWidth": "D37", "hc": "D40", "fr": "D41", "EcTest": "D43", "muC": "D44",
         "aggregate": "D45", "baseType": "D49", "hb": "D51", "Eb": "D52", "muB": "D53", "fbr": "D54",
         "asphaltInterlayer": "D55", "hsb": "D56", "Esb": "D57", "E0": "D58", "kr": "D75"}


def norm(kind, v):
    if v is None or (isinstance(v, str) and v.strip() == ""):
        return None
    if isinstance(v, dict):
        return v
    if kind == "num":
        return float(v)
    if kind == "status":
        return STATUS.get(v.strip(), v)
    if kind == "strength":
        return "pass" if v.startswith("ĐẠT") else "fail"
    if kind == "traffic":
        return TRAFFIC.get(v, v)
    if kind == "model":
        return "8.3" if v.startswith("Điều 8.3") else "8.4"
    return v


def base_input(base_type, g):
    """Chỉ giữ trường mà pavementInputSchema yêu cầu cho từng loại móng."""
    b = {"type": base_type, "hb": g("D51"), "Eb": g("D52")}
    if base_type != "granular":
        b["muB"] = g("D53")
        b["asphaltInterlayer"] = g("D55") == "Có"
        if base_type == "asphalt" and b["asphaltInterlayer"]:
            # U-12 (kỹ sư chốt 14/12/2026): móng BTN không khai báo thêm lớp BTN cách ly; schema lõi từ chối.
            raise ValueError("Móng trên BTN với D55 = 'Có': lõi không nhận (U-12); sửa ô nhập trước khi trích golden")
    if base_type == "lean-concrete":
        b["fbr"] = g("D54")
    return b


def read_inputs(wb):
    g = lambda a: wb.get(KT, a)  # noqa: E731
    base_type = BASE[g("D49")]
    hsb = g("D56") or 0.0
    inp = {
        "roadClass": ROAD_CLASS[g("D29")],
        "gammaR": g("D30"),
        "Pm": g("D33"),
        "Tg": round(g("D34") * 100, 10),
        "L": g("D35"), "B": g("D36"), "carriagewayWidth": g("D37"),
        "slab": {"hc": g("D40"), "fr": g("D41"), "EcTest": g("D43"), "muC": g("D44"),
                 "aggregate": AGGREGATE[g("D45")]},
        "base": base_input(base_type, g),
        "subbaseLayers": ([{"h": hsb, "E": g("D57")}] if hsb > 0 else []),
        "E0": g("D58"),
        "shoulder": KR_BY_SHOULDER.get(g("D75"), f"kr={g('D75')}"),
    }
    return inp


def read_outputs(wb):
    out = {}
    for key, cell, unit, ref, kind in KT_OUT:
        v = norm(kind, wb.get(KT, cell))
        if v is None:
            continue
        out[key] = {"value": v, "unit": unit, "cell": f"{KT}!{cell}", "ref": ref}
        if kind in ("status", "traffic", "model", "text", "strength"):
            out[key]["sheetText"] = wb.get(KT, cell)
    cons = {}
    for key, cell, ref, kind in KT_CONSTRUCTIVE:
        raw = wb.get(KT, cell)
        v = norm(kind, raw)
        if v is None:
            continue
        cons[key] = {"value": v, "cell": f"{KT}!{cell}", "ref": ref}
        if kind != "num":
            cons[key]["sheetText"] = raw
    joints = {}
    for key, cell, unit, ref in KT_JOINTS:
        raw = wb.get(KT, cell)
        v = raw if not isinstance(raw, float) else raw
        if key == "dowelRequired":
            v = STATUS.get(raw, raw)
        joints[key] = {"value": v, "unit": unit, "cell": f"{KT}!{cell}", "ref": ref, "sheetText": raw}
    return out, cons, joints


def write_inputs(wb, case):
    m = case
    s = lambda a, v: wb.set(KT, a, v)  # noqa: E731
    s("D29", ROAD_CLASS_INV[m["roadClass"]]); s("D30", m["gammaR"]); s("D33", m["Pm"])
    s("D34", m["Tg"] / 100); s("D35", m["L"]); s("D36", m["B"]); s("D37", m["carriagewayWidth"])
    sl = m["slab"]
    s("D40", sl["hc"]); s("D41", sl["fr"]); s("D43", sl.get("EcTest")); s("D44", sl["muC"])
    s("D45", AGGREGATE_INV[sl["aggregate"]])
    b = m["base"]
    s("D49", BASE_INV[b["type"]]); s("D51", b["hb"]); s("D52", b["Eb"]); s("D53", b.get("muB", 0.2))
    s("D54", b.get("fbr", 2.5)); s("D55", "Có" if b.get("asphaltInterlayer") else "Không")
    sb = m.get("subbase")
    s("D56", sb["hsb"] if sb else 0); s("D57", sb["Esb"] if sb else 0)
    if "alphaCOverride" in sl:
        raise ValueError("bảng tính không có ô ghi đè α_c")
    s("D58", m["E0"]); s("D75", m["kr"])
    if "Ne" in m:
        s("D31", m["Ne"])


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        h.update(f.read())
    return h.hexdigest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("workbook")
    ap.add_argument("out_dir")
    ap.add_argument("--revision", default="Kiem toan Ao duong cung TCCS39-2022 (Google Sheets, sửa 07/12/2026), D12 = v3.0")
    args = ap.parse_args()
    os.makedirs(args.out_dir, exist_ok=True)
    src = {"type": "spreadsheet", "file": os.path.basename(args.workbook), "revision": args.revision,
           "sha256": sha256(args.workbook), "engine": "LibreOffice headless calculateAll()",
           "extractedAt": date.today().isoformat()}
    tmp = tempfile.mkdtemp()
    work = os.path.join(tmp, "wb.xlsx")
    lo = LibreOffice()
    results = {}
    try:
        # ---------- G3: current state of the spreadsheet (as delivered) ----------
        shutil.copy(args.workbook, work)
        wb = lo.open(work); wb.recalc()
        inp = read_inputs(wb)
        inp["Ne"] = wb.get(KT, "D31")
        out, cons, joints = read_outputs(wb)
        # Ne traffic inputs (needed by designLifeCheck / etaCheck / PmCheck)
        traffic_ctx = {"designLife": wb.get(NE, "D9"), "eta": wb.get(NE, "D14"),
                       "axleSource": wb.get(NE, "D15")}
        results["G3"] = {"input": inp, "trafficContext": traffic_ctx, "expected": out,
                         "expectedConstructive": cons, "expectedJoints": joints}
        # ---------- G5: thickness sweep on current state ----------
        cols = [("hc", "A", "m"), ("Dc", "B", "MN.m"), ("r", "C", "m"), ("kn", "D", "MPa/m"), ("rBeta", "E", "m"),
                ("zeta", "F", "-"), ("sigmaPs", "G", "MPa"), ("sigmaPr", "H", "MPa"), ("sigmaPm", "I", "MPa"),
                ("sigmaPmax", "J", "MPa"), ("CL", "K", "-"), ("BL", "L", "-"), ("sigmaTmax", "M", "MPa"),
                ("kt", "N", "-"), ("sigmaTr", "O", "MPa"), ("dk1Ratio", "P", "-"), ("dk2Ratio", "Q", "-"),
                ("dk3Ratio", "R", "-"), ("maxRatio", "S", "-"), ("result", "T", "-")]
        rows = []
        for r in range(9, 27):
            row = {}
            for key, col, _unit in cols:
                v = wb.get(TU, f"{col}{r}")
                if key == "result":
                    v = STATUS.get(v, v)
                if v is not None:
                    row[key] = v
            row["row"] = r
            rows.append(row)
        results["G5"] = {"input": inp, "columns": {k: u for k, _c, u in cols}, "rows": rows,
                         "hcMin": wb.get(TU, "D6"), "hDesignFromMin": wb.get(TU, "H6"),
                         "kfBase": wb.get(TU, "T4")}
        # ---------- G6: Ne both methods ----------
        g6 = {}
        for method, label in (("vehicle-mix", "Suy từ thành phần xe"), ("axle-spectrum", "Nhập trực tiếp (cân xe)")):
            wb.set(NE, "D15", label); wb.recalc()
            spectrum = []
            for r in range(19, 27):
                p, P = wb.get(NE, f"C{r}"), wb.get(NE, f"D{r}")
                if p is None and P is None:
                    continue
                spectrum.append({"p": p, "P": P, "kp": wb.get(NE, f"E{r}"), "kpTimesP": wb.get(NE, f"F{r}"),
                                 "row": r})
            vehicles = []
            for r in range(38, 48):
                q = wb.get(NE, f"C{r}")
                axles = [wb.get(NE, f"{c}{r}") for c in "DEFGHI"]
                axles = [a for a in axles if a is not None]
                if q is None and not axles:
                    continue
                vehicles.append({"name": wb.get(NE, f"B{r}"), "q": q or 0.0, "axles": axles,
                                 "nAxles": wb.get(NE, f"J{r}"), "K": wb.get(NE, f"K{r}"),
                                 "contribution": wb.get(NE, f"L{r}"), "row": r})
            g6[method] = {
                "input": {"ADTT": wb.get(NE, "D8"), "designLife": wb.get(NE, "D9"), "gr": wb.get(NE, "D10"),
                          "kch": wb.get(NE, "D11"), "fL": wb.get(NE, "D12"), "nPer3000": wb.get(NE, "D13"),
                          "eta": wb.get(NE, "D14"), "axleSource": method,
                          "axleSpectrum": [{"p": s["p"], "P": s["P"]} for s in spectrum],
                          "vehicleMix": [{"name": v["name"], "q": v["q"], "axles": v["axles"]} for v in vehicles]},
                "expected": {
                    "axleSpectrum": spectrum, "sumP": wb.get(NE, "C27"), "sumKpP": wb.get(NE, "F27"),
                    "vehicleMix": vehicles, "sumQ": wb.get(NE, "C48"), "meanAxlesPerVehicle": wb.get(NE, "D50"),
                    "meanKPerAxle": wb.get(NE, "D51"), "sumQK": wb.get(NE, "K48"),
                    "ADTTlane": wb.get(NE, "D31"), "Ns1": wb.get(NE, "D32"), "Ne": wb.get(NE, "D33"),
                    "trafficClass": TRAFFIC[wb.get(KT, "D32")]}}
        results["G6"] = g6
        wb.close()

        # ---------- spreadsheet runs for B.1, B.2 and G3 variants ----------
        variants = json.load(open(os.path.join(os.path.dirname(__file__), "spreadsheet_cases.json"), encoding="utf-8"))
        results["variants"] = {}
        for case_id, case in variants.items():
            shutil.copy(args.workbook, work)
            wb = lo.open(work)
            write_inputs(wb, case)
            if "designLife" in case:
                wb.set(NE, "D9", case["designLife"])
            wb.recalc()
            inp = read_inputs(wb)
            inp["Ne"] = wb.get(KT, "D31")
            out, cons, joints = read_outputs(wb)
            results["variants"][case_id] = {"input": inp, "expected": out, "expectedConstructive": cons,
                                            "expectedJoints": joints}
            wb.close()
    finally:
        lo.close()
        shutil.rmtree(tmp, ignore_errors=True)
    with open(os.path.join(args.out_dir, "_spreadsheet_raw.json"), "w", encoding="utf-8") as f:
        json.dump({"source": src, **results}, f, ensure_ascii=False, indent=2)
    print("written", os.path.join(args.out_dir, "_spreadsheet_raw.json"))


if __name__ == "__main__":
    main()
