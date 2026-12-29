"""Golden G7: tính độc lập (agent thẩm tra viết từ PDF tiêu chuẩn, không xem lõi TypeScript) – tấm BTXM trên mặt đường nhựa cũ,
Điều 8.3.4 TCCS 39:2022, xử lý số liệu đo võng theo TCVN 8867:2025 (28/12/2026; hệ số nhiệt độ K_t theo Hình D.1, D.2 đọc độc lập từ ảnh toán đồ 29/12/2026). Số liệu đo là giả định.

Chạy: python3 -I tools/golden-extract/independent_g7.py          tính lại `independent` của từng case trong G7-deflection.json
      python3 -I tools/golden-extract/independent_g7.py --kiem   tái lập Ví dụ B.1 và ví dụ Phụ lục E, D.2.3 để kiểm chính script này
BT (n) = biểu thức TCCS 39; CT (n) = công thức TCVN 8867:2025. Trang = trang in của TCCS 39."""
import json, sys
from math import sqrt, exp, sin, cos, sinh, cosh, log
from pathlib import Path

GOLDEN = Path(__file__).resolve().parents[2] / "packages/tccs39/test/golden/G7-deflection.json"


def cases():
    return {k: v["input"] for k, v in json.loads(GOLDEN.read_text(encoding="utf8"))["cases"].items()}


# --- He so doc tu tieu chuan ---
PS = 100.0                                    # 8.2.6, tr.29-30 (kN)
LAMBDA_BTXM = 0.057                           # 8.3.3, tr.32
KC = {"expressway": 1.15, "I": 1.10, "II": 1.10, "III": 1.05, "IV": 1.0, "V": 1.0, "VI": 1.0}  # 8.3.1, tr.31
KR = {"same-thickness": 0.87, "thinner": 0.92, "flexible": 1.0}          # 8.3.1, tr.30-31
ALPHA_C = {"silic": 12e-6, "sandstone": 12e-6, "gravel": 11e-6, "granite": 10e-6, "limestone": 7e-6}  # Bang 10, tr.34
EC = {1.0: 10e3, 1.5: 15e3, 2.0: 18e3, 2.5: 21e3, 3.0: 23e3, 3.5: 25e3, 4.0: 27e3, 4.5: 29e3, 5.0: 31e3, 5.5: 33e3}  # Bang 11, tr.38
KT_SETS = [(0.841, 1.323, 0.058), (0.871, 1.287, 0.071)]                 # BT (24), tr.35
P_STD, D_STD = 0.6, 33.0                      # Bang 1 TCVN 8867:2025 (MPa, cm)
T_LO, T_REF, T_HI = (30 - 32) / 1.8, 20.0, (120 - 32) / 1.8   # hai dau toan do 30, 120 do F; diem chung (20 do C; 1,0)
K_LINES = {  # Hinh D.1, D.2 TCVN 8867:2025: chieu day BTN (cm) -> (K tai 30 do F, K tai 120 do F), doc tu anh toan do
    # phia lanh khong ghi nhan chieu day: gan theo thu tu day hon = doc hon
    "granular": {5: (1.177, 0.783), 10: (1.293, 0.644), 20: (1.335, 0.499), 30: (1.369, 0.400)},   # Hinh D.1
    "cemented": {5: (1.102, 0.800), 10: (1.146, 0.647), 20: (1.177, 0.495), 30: (1.240, 0.400)}}   # Hinh D.2
KM = {("south", "cracked", "feb-apr"): 1.47, ("south", "cracked", "may-sep"): 1.00,
      ("south", "cracked", "oct-jan"): 1.24}  # Bang D.2 (phan can dung)
K_REF = {"expressway": 2.0, "I": 2.0, "II": 1.64, "III": 1.3, "IV": 1.04, "V": 1.04, "VI": 1.04}  # 6.2.3
C05 = {  # Bang E.1, alpha = 0,05; cot k = 1, 2, ...
    3: [.003], 4: [.051, .001], 5: [.125, .018], 6: [.203, .055, .010], 7: [.273, .106, .032],
    8: [.326, .146, .064, .022], 9: [.372, .194, .099, .045], 10: [.418, .233, .129, .070, .034],
    11: [.454, .270, .162, .098, .054], 12: [.489, .305, .196, .125, .076, .042],
    13: [.517, .337, .224, .150, .098, .060], 14: [.540, .363, .250, .174, .122, .079, .050],
    15: [.556, .387, .276, .197, .140, .097, .066], 16: [.575, .410, .300, .219, .159, .115, .082, .055],
    17: [.594, .427, .322, .240, .181, .136, .100, .072], 18: [.608, .447, .337, .259, .200, .154, .116, .086, .062],
    19: [.624, .462, .354, .277, .209, .168, .130, .099, .074],
    20: [.639, .484, .377, .299, .238, .188, .150, .115, .088, .066],
    25: [.696, .550, .450, .374, .312, .262, .222, .184, .154, .126],
    30: [.730, .599, .506, .434, .376, .327, .283, .245, .212, .183],
    35: [.762, .642, .554, .482, .424, .376, .334, .297, .264, .235],
    40: [.784, .672, .588, .523, .468, .421, .378, .342, .310, .280],
    45: [.802, .696, .618, .556, .502, .456, .417, .382, .350, .320],
    50: [.820, .722, .646, .588, .535, .490, .450, .414, .383, .356]}


def mean(v): return sum(v) / len(v)
def ss(v): m = mean(v); return sum((x - m) ** 2 for x in v)


def outlier(values, k1, k2):
    """CT (E.2)-(E.4): loai k1 tri so lon nhat, k2 tri so nho nhat. Tra (L, C0,05)."""
    s = sorted(values); n = len(s)
    row = max(r for r in C05 if r <= n)       # khong co n: dong n nho hon gan nhat
    return ss(s[k2:n - k1]) / ss(s), C05[row][k1 + k2 - 1]


def chart_k(base, h_cm, T):
    """K(T) tren Hinh D.1/D.2: hai doan thang gap nhau tai (20 do C; 1,0), noi suy tuyen tinh theo chieu day."""
    lines = K_LINES[base]; hs = sorted(lines)
    if not hs[0] - 1e-9 <= h_cm <= hs[-1] + 1e-9: raise ValueError(f"chieu day {h_cm} cm ngoai 5-30 cm")
    if not T_LO <= T <= T_HI: raise ValueError(f"nhiet do {T} do C ngoai toan do")
    def line(h):
        cold, hot = lines[h]
        return 1 + (cold - 1) * (T_REF - T) / (T_REF - T_LO) if T <= T_REF else 1 + (hot - 1) * (T - T_REF) / (T_HI - T_REF)
    a, b = next((a, b) for a, b in zip(hs, hs[1:]) if h_cm <= b + 1e-9)
    return line(a) + (line(b) - line(a)) * (h_cm - a) / (b - a)


def kt_temperature(base, h_cm, T): return chart_k(base, h_cm, T) / chart_k(base, h_cm, 30.0)   # CT (D-2)


def corrections(dv):
    m = dv["measurement"]; pts = dv["points"]
    if m["method"] == "benkelman":
        Q, S = m["axle"]["loadKN"], m["axle"]["contactAreaCm2"]
        Db = 1.13 * sqrt(S)                                      # CT (1), cm
        pb = Q / (2 * S) * 10                                    # CT (2), kN/cm2 -> MPa
        Kq = pb * Db ** 1.5 / (P_STD * D_STD ** 1.5)             # CT (4)
        load = lambda p: 1 / Kq                                  # CT (3)
    else:
        assert m["plateRadius"] == 0.15
        Kq = None
        load = lambda p: 50.0 / p.get("loadKN", m["loadKN"])     # quy uoc: tuyen tinh ve 50 kN
    s = dv["season"]
    Km = s["factor"] if s["mode"] == "manual" else KM[(s["region"], s["surface"], s["months"])]
    t = dv["temperature"]
    out = []
    for p in pts:
        Kt = t["factor"] if t["mode"] == "manual" else \
            kt_temperature(t["upperBase"], t["asphaltThickness"] * 100, p["temperature"])   # CT (D-2), m -> cm
        out.append({"chainage": p["chainage"], "Kt": Kt, "corrected": load(p) * Km * Kt * p["deflection"]})
    return Kq, Km, out


def cumulative(pts):
    """CT (F.1), Bang F.1: dien tich hinh thang giua hai diem lien tiep."""
    A = [0.0]
    for a, b in zip(pts, pts[1:]):
        A.append(A[-1] + (b["chainage"] - a["chainage"]) * (a["corrected"] + b["corrected"]) / 2)
    x0 = pts[0]["chainage"]; phi = A[-1] / (pts[-1]["chainage"] - x0)
    return [{"chainage": p["chainage"], "Z": a - phi * (p["chainage"] - x0)} for p, a in zip(pts, A)]


def et_from(method, W0):
    return 18621 / W0 if method == "fwd" else 13739 * W0 ** -1.04       # BT (17), (18), tr.33


def slab_check(t, Et):
    s = t["slab"]; hc, fr = s["hc"], s["fr"]
    Ec = s["EcTest"] if s["EcTest"] is not None else EC[fr]
    ac = ALPHA_C[s["aggregate"]]
    Dc = Ec * hc ** 3 / (12 * (1 - s["muC"] ** 2))                      # BT (11)
    r = 1.21 * (Dc / Et) ** (1 / 3)                                      # BT (11)
    sig = lambda P: 1.47e-3 * r ** 0.70 * hc ** -2 * P ** 0.94           # BT (11)
    kf, kr, kc = t["Ne"] ** LAMBDA_BTXM, KR[t["shoulder"]], KC[t["roadClass"]]  # BT (16)
    sPs, sPm = sig(PS), sig(t["Pm"])
    sPr, sPmax = kr * kf * kc * sPs, kr * kc * sPm                       # BT (10), (20)
    x = t["L"] / (3 * r)                                                 # BT (23)
    CL = 1 - (sinh(x) * cos(x) + cosh(x) * sin(x)) / (cos(x) * sin(x) + sinh(x) * cosh(x))
    BL = 1.77 * exp(-4.48 * hc) * CL - 0.131 * (1 - CL)
    sT = ac * hc * Ec * t["Tg"] / 2 * BL                                 # BT (22)
    kt = max(0.0, max(fr / sT * (a * (sT / fr) ** b - c) for a, b, c in KT_SETS)) if sT > 0 else 0.0  # BT (24)
    sTr = kt * sT                                                        # BT (21)
    s1 = t["gammaR"] * (sPr + sTr)                                       # BT (6)
    s2 = t["gammaR"] * (sPmax + max(sT, 0.0))                            # BT (7)
    return {"Dc": Dc, "r": r, "kf": kf, "kr": kr, "kc": kc, "sigmaPs": sPs, "sigmaPr": sPr, "sigmaPm": sPm,
            "sigmaPmax": sPmax, "t": x, "CL": CL, "BL": BL, "sigmaTmax": sT, "kt": kt, "sigmaTr": sTr,
            "dk1Stress": s1, "dk1Ratio": s1 / fr, "dk2Stress": s2, "dk2Ratio": s2 / fr,
            "dk1": "pass" if s1 <= fr else "fail", "dk2": "pass" if s2 <= fr else "fail", "Ec": Ec, "alphaC": ac}


def solve(case):
    dv, t = case["doVong"], case["tam"]; method = dv["measurement"]["method"]
    Kq, Km, pts = corrections(dv)
    exc = [p["excluded"] for p in dv["points"]]
    Zx = cumulative([p for p, e in zip(pts, exc) if not e])
    edges = [pts[0]["chainage"], *dv["boundaries"], pts[-1]["chainage"]]
    secs = []
    for i, (a, b) in enumerate(zip(edges, edges[1:])):
        last = i == len(edges) - 2                                       # doan cuoi gom ca diem cuoi tuyen
        inside = [(p["corrected"], e) for p, e in zip(pts, exc) if a <= p["chainage"] and (p["chainage"] < b or last)]
        allv = [v for v, _ in inside]; used = [v for v, e in inside if not e]; out = [v for v, e in inside if e]
        W, S = mean(used), sqrt(ss(used) / (len(used) - 1))
        W0 = W + 1.04 * S                                                # BT (19)
        Et = et_from(method, W0)
        K = K_REF[dv["roadClass"]]; rW0 = W + K * S                      # CT (5) TCVN 8867:2025
        L = C = None
        if out:
            k1 = sum(v > W for v in out); k2 = len(out) - k1
            srt = sorted(allv)
            assert sorted(out) == srt[:k2] + srt[len(srt) - k1:]         # diem loai phai la cuc tri
            L, C = outlier(allv, k1, k2)
        secs.append({"from": a, "to": b, "n": len(allv), "nUsed": len(used), "mean": W, "std": S, "W0": W0, "Et": Et,
                     "refK": K, "refW0": rW0, "refEt": et_from(method, rW0), "outlierL": L, "outlierC": C,
                     **slab_check(t, Et)})
    gov = max(range(len(secs)), key=lambda i: max(secs[i]["dk1Ratio"], secs[i]["dk2Ratio"]))
    return {"Kq": Kq, "Km": Km, "points": pts, "Zx": Zx, "sections": secs, "governing": gov}


def selftest():
    Et = (300 / 40) ** (0.86 + 0.26 * log(0.2)) * 40                     # BT (12)-(15), Vi du B.1
    t = {"slab": {"hc": .23, "fr": 4.5, "EcTest": None, "muC": .15, "aggregate": "granite"}, "Ne": 2.8e4, "Pm": 150,
         "Tg": 86, "L": 4.5, "shoulder": "flexible", "roadClass": "IV", "gammaR": 1.04}
    c = slab_check(t, Et); c["Et"] = Et
    exp_ = dict(Et=97.46, Dc=30.1, r=.818, sigmaPs=1.831, sigmaPm=2.681, sigmaPr=3.282, sigmaPmax=2.681, t=1.833, CL=.758,
                BL=.447, sigmaTmax=1.282, kt=.357, sigmaTr=.458, dk1Stress=3.889, dk2Stress=4.121)
    for k, v in exp_.items(): print(f"B.1 {k:10s} tieu chuan {v:<7} script {c[k]:.4f}  lech {100*(c[k]/v-1):+.2f}%")
    for s in KT_SETS: x = c["sigmaTmax"] / 4.5; print("B.1 kt bo", s, (s[0] * x ** s[1] - s[2]) / x)
    e = [.28, .38, .58, .65, .73, .79, .80, .94, .95, 1.05, 1.15, 1.23, 1.28, 1.29, 1.52, 1.57, 1.59, 1.63, 2.31, 2.63]
    print("Phu luc E: k1=2", outlier(e, 2, 0), "(0,435; 0,484)  k1=k2=2", outlier(e, 2, 2), "(0,274; 0,299)")
    a, b = chart_k("granular", 10, 40), chart_k("granular", 10, 30)     # vi du D.2.3: BTN 10 cm, mong da dam, 40 -> 30 do C
    for k, v, c in (("K(40)", .77, a), ("K(30)", .887, b), ("K_t", .868, a / b)):
        print(f"D.2.3 {k:6s} tieu chuan {v:<6} script {c:.4f}  lech {100*(c/v-1):+.2f}%")
    # Sang loc them cho bai toan (khong dua vao ket qua): nghi ngo cuc tri con lai
    for name, case in cases().items():
        dv = case["doVong"]; r = solve(case)
        ok = [p["corrected"] for p in r["points"]]; ch = [p["chainage"] for p in r["points"]]; ex = [p["excluded"] for p in dv["points"]]
        for s in r["sections"]:
            v = [w for w, x, e in zip(ok, ch, ex) if s["from"] <= x and (x < s["to"] or s["to"] == ch[-1]) and not e]
            for k1, k2 in [(1, 0), (0, 1), (2, 0), (0, 2), (3, 0), (1, 1)]:
                L, C = outlier(v, k1, k2)
                if L < C: print("con nghi ngo", name, s["from"], (k1, k2), L, C)
        z = sorted(r["Zx"], key=lambda q: q["Z"]); print(name, "Zmin", z[:2], "Zmax", z[-2:])


if __name__ == "__main__":
    if "--kiem" in sys.argv: selftest()
    else:
        doc = json.loads(GOLDEN.read_text(encoding="utf8"))
        for case in doc["cases"].values():
            case["independent"] = solve(case["input"])
        GOLDEN.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
