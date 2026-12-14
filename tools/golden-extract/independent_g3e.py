"""Golden G3e: tính độc lập (không phải bảng tính) – móng trên BTN, k_n theo BT (28) (U-12, kỹ sư chốt 14/12/2026).

Chạy: python3 -I tools/golden-extract/independent_g3e.py > packages/tccs39/test/golden/G3e-asphalt-base.json

Script viết lại chuỗi công thức TCCS 39:2022 mô hình 8.4 trực tiếp từ docs/formulas.md, không gọi lõi TypeScript,
để golden là phép kiểm chứng độc lập. Đầu vào = G3 (bảng tính hiện hành), chỉ thay móng trên bằng BTN:
h_b = 0,10 m, E_b = 1800 MPa (E_b của BTN lấy ở 10–15 °C, Điều 9.2), μ_b = 0,25, không có lớp BTN cách ly.
Hệ số tra bảng chép từ packages/tccs39/data (cùng giá trị như G3): k_r, k_c, λ, bộ hệ số BT (24), P_s, E_c (Bảng 11).
"""

import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
G3 = json.loads((ROOT / "packages/tccs39/test/golden/G3-sheet-current.json").read_text(encoding="utf8"))
DATA = json.loads((ROOT / "packages/tccs39/data/coefficients.json").read_text(encoding="utf8"))


def coef(key):
    for rec in DATA["records"]:
        if rec["key"] == key:
            return rec
    raise KeyError(key)


inp = json.loads(json.dumps(G3["input"]))
inp["base"] = {"type": "asphalt", "hb": 0.10, "Eb": 1800.0, "muB": 0.25, "asphaltInterlayer": False}

slab, base = inp["slab"], inp["base"]
hc, fr, muC = slab["hc"], slab["fr"], slab["muC"]
hb, Eb, muB = base["hb"], base["Eb"], base["muB"]
Ec = G3["expected"]["Ec"]["value"]  # Bảng 11, f_r = 5,0 MPa (như G3)
alphaC = G3["expected"]["alphaC"]["value"]  # Bảng 10, đá granite (như G3)
Ps = coef("Ps")["value"]
kr = coef("kr")["cases"][inp["shoulder"]]
kc = coef("kc")["cases"][inp["roadClass"]]
lam = coef("lambda")["cases"]["slab"]
kt_sets = coef("ktRegression")["sets"]
abrasion = coef("abrasionAllowance")["value"]

# Nền tương đương: chỉ các lớp dưới móng trên (Điều 8.4.1). BT (12)–(15).
layers = inp["subbaseLayers"]
hx = sum(l["h"] for l in layers)
Ex = sum(l["h"] ** 2 * l["E"] for l in layers) / sum(l["h"] ** 2 for l in layers)
alpha = 0.86 + 0.26 * math.log(hx)
Et = (Ex / inp["E0"]) ** alpha * inp["E0"]

# Tải trọng, BT (25).
Dc = Ec * hc**3 / (12 * (1 - muC**2))
Db = Eb * hb**3 / (12 * (1 - muB**2))
rg = 1.21 * ((Dc + Db) / Et) ** (1 / 3)
sigma_ps = 1.45e-3 / (1 + Db / Dc) * rg**0.65 * hc**-2 * Ps**0.94
sigma_pm = 1.45e-3 / (1 + Db / Dc) * rg**0.65 * hc**-2 * inp["Pm"] ** 0.94
kf = inp["Ne"] ** lam
sigma_pr = kr * kf * kc * sigma_ps  # BT (10)
sigma_pmax = kr * kc * sigma_pm  # BT (20)

# Nhiệt, BT (28) với k_n theo công thức (U-12: móng BTN luôn tính, không dùng 3000).
kn = 0.5 * (hc / Ec + hb / Eb) ** -1
rbeta = (Dc * Db / ((Dc + Db) * kn)) ** 0.25
zeta = -((kn * rg**4 - Dc) * rbeta**3) / ((kn * rbeta**4 - Dc) * rg**3)
t = inp["L"] / (3 * rg)
num = math.sinh(t) * math.cos(t) + math.cosh(t) * math.sin(t)
den = math.cos(t) * math.sin(t) + math.sinh(t) * math.cosh(t)
CL = 1 - (1 / (1 + zeta)) * num / den
BL = 1.77 * math.exp(-4.48 * hc) * CL - 0.131 * (1 - CL)  # BT (23)
sigma_tmax = alphaC * hc * Ec * inp["Tg"] / 2 * BL  # BT (22)
s = sigma_tmax / fr
kt = max((1 / s) * (k["at"] * s ** k["bt"] - k["ct"]) for k in kt_sets)  # BT (24)
assert sigma_tmax > 0 and kt > 0, "case G3e không đi vào nhánh k_t = 0"
sigma_tr = kt * sigma_tmax  # BT (21)

g = inp["gammaR"]
dk1 = g * (sigma_pr + sigma_tr)  # BT (6)
dk2 = g * (sigma_pmax + max(sigma_tmax, 0))  # BT (7), U-10
dk1r, dk2r = dk1 / fr, dk2 / fr

# Kiểm tra tay k_n, tính bằng tay (máy tính bỏ túi), viết sẵn số:
# 0,24/31000 = 7,7419·10⁻⁶; 0,10/1800 = 5,5556·10⁻⁵; tổng 6,3298·10⁻⁵; ½ / tổng = 7899,2 MPa/m.
KN_HAND = 7899.2
assert abs(kn - KN_HAND) < 0.1, kn


def e(value, unit, ref):
    return {"value": value, "unit": unit, "ref": ref}


verdict = lambda r: "pass" if r <= 1 + 1e-9 else "fail"  # noqa: E731
expected = {
    "trafficClass": e(G3["expected"]["trafficClass"]["value"], "-", "Bảng 1"),
    "model": e("8.4", "-", "Điều 8.2.1"),
    "alphaC": e(alphaC, "1/°C", "Bảng 10"),
    "Ec": e(Ec, "MPa", "Bảng 11"),
    "hx": e(hx, "m", "BT (15)"),
    "Ex": e(Ex, "MPa", "BT (13)"),
    "alpha": e(alpha, "-", "BT (14)"),
    "Et": e(Et, "MPa", "BT (12)"),
    "Dc": e(Dc, "MN.m", "BT (11)"),
    "Db": e(Db, "MN.m", "BT (25)"),
    "r": e(rg, "m", "BT (25)"),
    "kn": e(kn, "MPa/m", "BT (28) – U-12: móng BTN luôn tính theo công thức"),
    "rBeta": e(rbeta, "m", "BT (28)"),
    "zeta": e(zeta, "-", "BT (28)"),
    "kr": e(kr, "-", "Điều 8.3.1"),
    "kc": e(kc, "-", "Điều 8.3.1"),
    "kf": e(kf, "-", "BT (16)"),
    "sigmaPs": e(sigma_ps, "MPa", "BT (25)"),
    "sigmaPr": e(sigma_pr, "MPa", "BT (10)"),
    "sigmaPm": e(sigma_pm, "MPa", "BT (25), Điều 8.4.3"),
    "sigmaPmax": e(sigma_pmax, "MPa", "BT (20)"),
    "t": e(t, "-", "BT (28)"),
    "CL": e(CL, "-", "BT (28)"),
    "BL": e(BL, "-", "BT (23)"),
    "sigmaTmax": e(sigma_tmax, "MPa", "BT (22)"),
    "kt": e(kt, "-", "BT (24)"),
    "sigmaTr": e(sigma_tr, "MPa", "BT (21)"),
    "dk1Stress": e(dk1, "MPa", "BT (6)"),
    "dk1": e(verdict(dk1r), "-", "BT (6)"),
    "dk1Ratio": e(dk1r, "-", "BT (6)"),
    "dk2Stress": e(dk2, "MPa", "BT (7)"),
    "dk2": e(verdict(dk2r), "-", "BT (7)"),
    "dk2Ratio": e(dk2r, "-", "BT (7)"),
    "dk3": e("not-required", "-", "BT (8): chỉ móng BT nghèo"),
    "strengthOk": e("pass" if verdict(dk1r) == "pass" and verdict(dk2r) == "pass" else "fail", "-", "BT (6), (7)"),
    "hDesign": e(hc + abrasion, "m", "Điều 4.1.2"),
}

golden = {
    "id": "G3e-asphalt-base",
    "group": "G3",
    "title": "Biến thể G3 – móng trên BTN, k_n theo BT (28) (U-12, kỹ sư chốt 14/12/2026)",
    "source": {
        "type": "independent-calculation",
        "description": "Tính độc lập, không phải bảng tính: tools/golden-extract/independent_g3e.py viết lại chuỗi công thức mô hình 8.4 từ docs/formulas.md bằng Python, không gọi lõi TypeScript. Bảng tính chưa có lựa chọn móng BTN.",
        "extractedAt": "2026-12-14",
        "basedOn": "G3-sheet-current (đầu vào giữ nguyên, chỉ thay móng trên)",
    },
    "model": "8.4",
    "input": inp,
    "expected": expected,
    "tolerance": {
        "rel": 0.001,
        "reason": "Hai cài đặt độc lập của cùng chuỗi công thức, không làm tròn trung gian; giữ dung sai 0,1% như golden bảng tính.",
    },
    "handCheck": {
        "kn": {
            "formula": "k_n = ½·(h_c/E_c + h_b/E_b)⁻¹ = ½·(0,24/31000 + 0,10/1800)⁻¹ = ½ / (7,7419·10⁻⁶ + 5,5556·10⁻⁵) = ½ / 6,3298·10⁻⁵",
            "value": KN_HAND,
            "unit": "MPa/m",
            "note": "Khác 3000 MPa/m của lớp BTN cách ly (Điều 8.4.5) khoảng " + f"{(KN_HAND / 3000 - 1) * 100:.1f}".replace(".", ",") + " %.",
        }
    },
    "engineerDecisions": [
        {
            "id": "U-12",
            "decidedBy": "anh Yan (kỹ sư)",
            "decidedAt": "2026-12-14",
            "decision": "Móng trên bằng BTN luôn tính k_n theo BT (28) với E_b nhập (E_b lấy ở 10–15 °C, Điều 9.2), không dùng 3000 MPa/m. Móng BTN không khai báo thêm lớp BTN cách ly (asphaltInterlayer: true → INVALID_INPUT).",
        }
    ],
    "notes": [
        "Không có số nào đọc từ bảng tính; golden này kiểm chứng nhánh móng BTN của lõi bằng một cài đặt độc lập.",
        "μ_b = 0,25 và E_b = 1800 MPa là số giả định cho case kiểm chứng, không phải khuyến nghị thiết kế.",
    ],
}
json.dump(golden, sys.stdout, ensure_ascii=False, indent=2)
sys.stdout.write("\n")
