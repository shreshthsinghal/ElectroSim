"""Pre-compute textbook CVs for the student Mechanism Quiz.

Every curve is a real simulation from sim.py (no hand-drawn shapes), converted
to the app's display units: E − E°′ in mV, current in µA with reduction
positive (the convention of /api/simulate), for 1 mM, A = 0.0707 cm²,
D = 1e-5 cm²/s at the listed scan rate.
Run:  python ml/quiz_cvs.py  → src/lib/quiz-cvs.json
"""
import json, math, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np
from sim import simulate, mech_E, mech_EC, mech_CE, mech_EE, mech_ECE, mech_ECcat, mech_ECEC, F_RT_mV

F, R, T = 96485.0, 8.314, 298.15
A, C, D = 0.0707, 1e-6, 1e-5

def to_points(theta, psi, v_mVs, n=180):
    v = v_mVs / 1000.0
    scale = F * A * C * math.sqrt(D * F * v / (R * T)) * 1e6  # µA per unit ψ
    idx = np.linspace(0, len(theta) - 1, n).round().astype(int)
    # sim.py returns IUPAC (cathodic negative); the app shows reduction positive.
    return [{"potential": round(float(theta[i] * F_RT_mV), 2), "current": round(float(-psi[i] * scale), 3)} for i in idx]

# (mechanism, label, builder, start θ, switch θ, scan rate mV/s)
CASES = [
    ("E", "reversible", lambda: mech_E(200.0), 8, -8, 100),
    ("E", "reversible, slow scan", lambda: mech_E(500.0), 8, -8, 25),
    ("E", "reversible, fast scan", lambda: mech_E(60.0), 8, -8, 500),
    ("Quasi-E", "k° moderate", lambda: mech_E(0.15), 10, -12, 100),
    ("Quasi-E", "k° slow", lambda: mech_E(0.03), 12, -14, 100),
    ("Quasi-E", "k° borderline", lambda: mech_E(0.4), 9, -11, 100),
    ("EC", "k = 0.5", lambda: mech_EC(200.0, 0.5), 8, -10, 100),
    ("EC", "k = 1", lambda: mech_EC(200.0, 1.0), 8, -10, 100),
    ("EC", "k = 0.25", lambda: mech_EC(200.0, 0.25), 8, -10, 100),
    ("CE", "Keq = 0.01", lambda: mech_CE(200.0, 0.01, (0.4 / 0.01) ** 2), 8, -10, 100),
    ("CE", "Keq = 0.03", lambda: mech_CE(200.0, 0.03, (0.3 / 0.03) ** 2), 8, -10, 100),
    ("CE", "Keq = 0.05", lambda: mech_CE(200.0, 0.05, (0.5 / 0.05) ** 2), 8, -10, 100),
    ("ECE", "second wave at −250 mV", lambda: mech_ECE(200.0, 1.0, 200.0, -250 / F_RT_mV), 8, -20, 100),
    ("ECE", "C easier to reduce", lambda: mech_ECE(200.0, 2.0, 200.0, 6.0), 8, -10, 100),
    ("ECE", "second wave at −200 mV, fast C", lambda: mech_ECE(200.0, 5.0, 200.0, -200 / F_RT_mV), 8, -18, 100),
    ("EC'", "k_cat moderate", lambda: mech_ECcat(200.0, 20.0), 8, -10, 100),
    ("EC'", "k_cat fast", lambda: mech_ECcat(200.0, 100.0), 8, -10, 100),
    ("EC'", "k_cat partial", lambda: mech_ECcat(200.0, 5.0), 8, -10, 100),
    ("EE", "ΔE° = 250 mV", lambda: mech_EE(200.0, 200.0, -250 / F_RT_mV), 8, -20, 100),
    ("EE", "ΔE° = 350 mV", lambda: mech_EE(200.0, 200.0, -350 / F_RT_mV), 8, -24, 100),
    ("EE", "ΔE° = 200 mV, slower 2nd ET", lambda: mech_EE(200.0, 2.0, -200 / F_RT_mV), 8, -20, 100),
    ("ECEC", "two catalytic steps", lambda: mech_ECEC(200.0, 5.0, 200.0, -200 / F_RT_mV, 5.0), 8, -18, 100),
    ("ECEC", "faster first step", lambda: mech_ECEC(200.0, 10.0, 200.0, -250 / F_RT_mV, 3.0), 8, -20, 100),
    ("ECEC", "slow regeneration", lambda: mech_ECEC(200.0, 3.0, 200.0, -150 / F_RT_mV, 1.0), 8, -16, 100),
]

out = []
for mech, label, build, start, switch, v in CASES:
    theta, psi = simulate(build(), start, switch)[:2]
    out.append({"mechanism": mech, "label": label, "scanRate": v, "curve": to_points(np.asarray(theta), np.asarray(psi), v)})
    print(f"{mech:8s} {label:32s} max {max(p['current'] for p in out[-1]['curve']):8.1f} µA  min {min(p['current'] for p in out[-1]['curve']):8.1f} µA")

dst = os.path.join(os.path.dirname(__file__), "..", "src", "lib", "quiz-cvs.json")
with open(dst, "w") as f:
    json.dump(out, f, separators=(",", ":"))
print("wrote", dst, os.path.getsize(dst), "bytes")
