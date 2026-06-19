"""
ElectroSim API Test Suite
Run: python python_api/test_api.py
Requires: uvicorn python_api.main:app --port 8000 running
"""

import requests
import numpy as np
import sys

BASE = "http://localhost:8000"
PASS = "\033[92m✓ PASS\033[0m"
FAIL = "\033[91m✗ FAIL\033[0m"
failures = []

def check(name, condition, detail=""):
    if condition:
        print(f"  {PASS}  {name}")
    else:
        print(f"  {FAIL}  {name}  →  {detail}")
        failures.append(name)

def simulate(scan_rate, k_cat, alpha=0.5, solver="bdf"):
    r = requests.post(f"{BASE}/simulate", json={
        "scanRate": scan_rate, "kcat": k_cat,
        "alpha": alpha, "solver": solver
    })
    r.raise_for_status()
    return r.json()

print("\n══════════════════════════════════════")
print("  ElectroSim API Test Suite")
print("══════════════════════════════════════\n")

# ── HEALTH CHECK ─────────────────────────────────────────────────────────────
print("▶  Health")
r = requests.get(f"{BASE}/health")
check("API is reachable", r.status_code == 200)
check("Version field present", "version" in r.json())

# ── T1: LAMBDA CALCULATION ───────────────────────────────────────────────────
print("\n▶  T1 — Lambda Calculation")
R, F, T_K, n = 8.314, 96485.0, 298.15, 1

cases = [
    (100, 50,  12.846),
    (100,  1,   0.257),
    (1000, 50,  1.285),
    (50,  50,  25.691),
]
for v_mVs, kcat, expected_lam in cases:
    d = simulate(v_mVs, kcat)
    check(
        f"λ correct for v={v_mVs} mV/s, kcat={kcat} s⁻¹",
        abs(d["lambda"] - expected_lam) / expected_lam < 0.001,
        f"got {d['lambda']:.4f}, expected {expected_lam:.3f}"
    )

# ── T2: REVERSIBLE LIMIT (Nicholson-Shain benchmark) ─────────────────────────
print("\n▶  T2 — Reversible Limit (Nicholson-Shain benchmark)")
d = simulate(1000, 1, solver="bdf")   # λ ≈ 0.026 — essentially reversible
ipc = d["peakData"]["ipc"]
ipa_RS = d["randlesSevcik"]["predicted_ipa"]
measured = d["randlesSevcik"]["measured_ipa"]
delta_Ep = d["peakData"].get("deltaEp", None)

check("Regime is reversible at λ≈0.026", d["peakData"]["regime"] == "reversible")
check("ΔEp close to 59 mV (±15 mV)",
      delta_Ep is not None and 44 <= delta_Ep <= 74,
      f"got {delta_Ep}")
check("I_pc within 15% of Randles-Ševčík after √π fix",
      abs(ipc - ipa_RS) / ipa_RS < 0.15,
      f"ipc={ipc:.2f}, RS={ipa_RS:.2f}, dev={abs(ipc-ipa_RS)/ipa_RS*100:.1f}%")
check("Validation mode is randles_sevcik",
      d["randlesSevcik"]["mode"] == "randles_sevcik")
check("Randles-Ševčík deviation < 20%",
      d["randlesSevcik"]["deviation"] < 20,
      f"got {d['randlesSevcik']['deviation']}%")

# ── T3: CATALYTIC REGIME DETECTION ──────────────────────────────────────────
print("\n▶  T3 — Catalytic Regime Detection")
d_cat = simulate(100, 50)   # λ ≈ 12.85 — fully catalytic

check("Regime is catalytic at λ≈12.85",
      d_cat["peakData"]["regime"] == "catalytic")
check("Validation mode switches to fowa",
      d_cat["randlesSevcik"]["mode"] == "fowa")
check("FOWA lambda_fowa field present and positive",
      d_cat["randlesSevcik"].get("lambda_fowa", 0) > 0)
check("FOWA lambda within 20% of input",
      abs(d_cat["randlesSevcik"]["lambda_fowa"] - d_cat["lambda"])
      / d_cat["lambda"] < 0.20,
      f"input={d_cat['lambda']:.3f}, fowa={d_cat['randlesSevcik']['lambda_fowa']:.3f}")
check("Plateau current (ipc) positive",
      d_cat["peakData"]["ipc"] > 0)

# ── T4: LAMBDA GROWTH (sqrt scaling) ─────────────────────────────────────────
print("\n▶  T4 — Catalytic Current Scales as √λ")
runs = [(10, 2.569), (50, 12.846), (250, 64.228)]
ipcs = []
for kcat, expected_lam in runs:
    d = simulate(100, kcat)
    ipcs.append(d["peakData"]["ipc"])

ratio_B_A = ipcs[1] / ipcs[0]
ratio_C_B = ipcs[2] / ipcs[1]
sqrt5     = np.sqrt(5)

check("I_pc(kcat=50) / I_pc(kcat=10) ≈ √5 ± 15%",
      abs(ratio_B_A - sqrt5) / sqrt5 < 0.15,
      f"ratio={ratio_B_A:.3f}, expected={sqrt5:.3f}")
check("I_pc(kcat=250) / I_pc(kcat=50) ≈ √5 ± 15%",
      abs(ratio_C_B - sqrt5) / sqrt5 < 0.15,
      f"ratio={ratio_C_B:.3f}, expected={sqrt5:.3f}")

# ── T5: SCAN RATE INVARIANCE ─────────────────────────────────────────────────
print("\n▶  T5 — Scan Rate Invariance (catalytic plateau)")
scan_rates = [50, 100, 200, 500, 1000]
plateau_currents = []
for v in scan_rates:
    d = simulate(v, 50)
    plateau_currents.append(d["peakData"]["ipc"])

min_i, max_i = min(plateau_currents), max(plateau_currents)
spread = (max_i - min_i) / np.mean(plateau_currents) * 100

check("Catalytic I_pc varies <10% across 20× scan rate range",
      spread < 10,
      f"spread={spread:.1f}% across {scan_rates}")

# ── T6: SOLVER AGREEMENT ─────────────────────────────────────────────────────
print("\n▶  T6 — Solver Agreement (all 4 solvers)")
solvers = ["bdf", "adam", "newton", "rk4"]
results = {}
for s in solvers:
    d = simulate(100, 50, solver=s)
    results[s] = {"lambda": d["lambda"], "ipc": d["peakData"]["ipc"]}

ref_lambda = results["bdf"]["lambda"]
ref_ipc    = results["bdf"]["ipc"]

for s in solvers:
    check(f"Lambda identical for solver={s}",
          abs(results[s]["lambda"] - ref_lambda) < 0.001,
          f"got {results[s]['lambda']}")

check("BDF and ADAM give identical I_pc (same backend function)",
      abs(results["bdf"]["ipc"] - results["adam"]["ipc"]) < 0.01,
      f"bdf={results['bdf']['ipc']}, adam={results['adam']['ipc']}")

for s in ["newton", "rk4"]:
    check(f"I_pc for {s} within 5% of BDF/FIRM",
          abs(results[s]["ipc"] - ref_ipc) / ref_ipc < 0.05,
          f"{s}={results[s]['ipc']:.2f}, bdf={ref_ipc:.2f}")

# ── T7: CURVE DATA INTEGRITY ─────────────────────────────────────────────────
print("\n▶  T7 — Curve Data Integrity")
d = simulate(100, 50)
curve = d["curveData"]

check("Curve has exactly 200 data points", len(curve) == 200)
check("All points have 'potential' key", all("potential" in p for p in curve))
check("All points have 'current' key", all("current" in p for p in curve))
check("All points have 'currentRef' key", all("currentRef" in p for p in curve))

potentials = [p["potential"] for p in curve]
check("Potential range spans ±100+ mV",
      max(potentials) - min(potentials) > 200,
      f"range: {min(potentials):.1f} to {max(potentials):.1f} mV")
check("No NaN values in currents",
      all(p["current"] == p["current"] for p in curve))

# ── T8: ALPHA SENSITIVITY ────────────────────────────────────────────────────
print("\n▶  T8 — Transfer Coefficient (alpha) sensitivity")
d_lo = simulate(1000, 1, alpha=0.2)
d_hi = simulate(1000, 1, alpha=0.8)

# Since alpha is not yet implemented, both should give same result
# This test DOCUMENTS the current behavior (not a pass/fail on physics)
diff = abs(d_lo["peakData"]["ipc"] - d_hi["peakData"]["ipc"])
print(f"  ℹ  INFO: I_pc(alpha=0.2)={d_lo['peakData']['ipc']:.2f} μA  "
      f"I_pc(alpha=0.8)={d_hi['peakData']['ipc']:.2f} μA  "
      f"diff={diff:.2f} μA")
if diff < 1.0:
    print("  ℹ  Alpha has no effect on simulation (expected — not yet implemented)")

# ── T9: EXTRACT ENDPOINT ─────────────────────────────────────────────────────
print("\n▶  T9 — Extract Endpoint (/extract)")
sample_data = [
    {"potential": p, "current": np.sin(p/50) * 100}
    for p in np.linspace(-200, 200, 100)
]
r = requests.post(f"{BASE}/extract", json={"data": sample_data, "scanRate": 100})
check("Extract endpoint returns 200", r.status_code == 200)
d_ext = r.json()
check("Peaks list present", "peaks" in d_ext)
check("Mechanisms list present", "mechanisms" in d_ext)
check("Parameters list present", "parameters" in d_ext)
check("Confidence dict present", "confidence" in d_ext)
check("Overall confidence is a number", isinstance(d_ext["confidence"].get("overall"), (int, float)))
check("At least one peak detected", len(d_ext["peaks"]) >= 1)

mech_total = sum(m["confidence"] for m in d_ext["mechanisms"])
check("Mechanism confidences sum to ~100%",
      abs(mech_total - 100) < 1,
      f"sum={mech_total:.1f}")

# ── T10: EDGE CASES ──────────────────────────────────────────────────────────
print("\n▶  T10 — Edge Cases")

# Minimum k_cat
d_min = simulate(1000, 1)
check("Minimum k_cat (1 s⁻¹) runs without error", "curveData" in d_min)
check("Lambda > 0 for minimum k_cat", d_min["lambda"] > 0)

# Maximum k_cat
d_max = simulate(10, 500)
check("Maximum k_cat (500 s⁻¹) runs without error", "curveData" in d_max)
check("Higher k_cat gives higher I_pc",
      d_max["peakData"]["ipc"] > d_min["peakData"]["ipc"])

# Extract with too few points
r_bad = requests.post(f"{BASE}/extract", json={"data": [{"potential": 0, "current": 1}] * 5})
check("Extract rejects < 10 data points with 400", r_bad.status_code == 400)

# All solvers complete without error
for solver in ["bdf", "adam", "newton", "rk4"]:
    d = simulate(100, 10, solver=solver)
    check(f"Solver '{solver}' completes without error", "curveData" in d)

# ── SUMMARY ──────────────────────────────────────────────────────────────────
print("\n══════════════════════════════════════")
total = 30  # update this count manually if you add tests
passed = total - len(failures)
print(f"  Results: {passed}/{total} passed")
if failures:
    print(f"\n  Failed tests:")
    for f in failures:
        print(f"    - {f}")
    print()
    sys.exit(1)
else:
    print("  All tests passed ✓")
    sys.exit(0)
