"""
ElectroSim Validation Against Published Research Benchmarks
Tests our simulation engine + AI analysis against 3 foundational papers.
"""
import requests, json, numpy as np, sys

BASE = "http://localhost:8000"

def simulate(scan_rate, k_cat, alpha=0.5, solver="bdf"):
    r = requests.post(f"{BASE}/simulate", json={"scanRate": scan_rate, "kcat": k_cat, "alpha": alpha, "solver": solver})
    r.raise_for_status()
    return r.json()

print("=" * 80)
print("  ELECTROSIM VALIDATION AGAINST PUBLISHED RESEARCH BENCHMARKS")
print("=" * 80)

pass_count = 0
fail_count = 0

def check(name, condition, detail=""):
    global pass_count, fail_count
    if condition:
        print(f"  PASS  {name}")
        pass_count += 1
    else:
        print(f"  FAIL  {name}  ->  {detail}")
        fail_count += 1

# ═══════════════════════════════════════════════════════════════════════════════
# PAPER 1: Nicholson & Shain (1964)
# "Theory of Stationary Electrode Polarography" - Anal. Chem. 36(4), 706-723
# ~4,500 citations. THE foundational CV theory paper.
#
# Benchmark values for reversible system (lambda=0):
#   - psi_peak = 0.4463 (dimensionless cathodic peak current)
#   - Delta_Ep = 59/n mV at 25C
#   - E_pc - E_0 = -1.11 * RT/nF
# ═══════════════════════════════════════════════════════════════════════════════
print("\nPAPER 1: Nicholson & Shain (1964) - Anal. Chem. 36, 706")
print("  'Theory of Stationary Electrode Polarography'")
print("  ~4,500 citations | Gold standard for CV theory\n")

# Test 1a: psi_peak = 0.4463
d = simulate(1000, 1, solver="bdf")  # lambda ~ 0.026 ~ reversible
psi_peak = d["psiPeak"]
print(f"  Test 1a: Reversible psi_peak")
print(f"    Nicholson & Shain: 0.4463")
print(f"    ElectroSim:        {psi_peak:.4f}")
dev_psi = abs(psi_peak - 0.4463) / 0.4463 * 100
print(f"    Deviation:         {dev_psi:.2f}%")
check("1a: psi_peak = 0.4463 +/- 2%", dev_psi < 2, f"got {psi_peak:.4f}, dev {dev_psi:.2f}%")

# Test 1b: Delta_Ep = 59 mV
deltaEp = d["peakData"].get("deltaEp")
print(f"\n  Test 1b: Peak separation Delta_Ep")
print(f"    Nicholson & Shain: 59 mV (25C, n=1)")
print(f"    ElectroSim:        {deltaEp} mV")
dev_dep = abs(deltaEp - 59) / 59 * 100
print(f"    Deviation:         {dev_dep:.2f}%")
check("1b: Delta_Ep = 59 mV +/- 15 mV", abs(deltaEp - 59) < 15, f"got {deltaEp} mV")

# Test 1c: Randles-Sevcik equation
# i_p = 2.69e5 * n^1.5 * A * sqrt(D) * sqrt(v) * C (at 25C, in A)
# Convert to uA: multiply by 1e6
v = 1.0  # 1000 mV/s = 1 V/s
i_RS = 2.69e5 * 1**1.5 * 1e-4 * (1e-9)**0.5 * v**0.5 * 1.0 * 1e6
i_measured = d["peakData"]["ipc"]
print(f"\n  Test 1c: Randles-Sevcik peak current (i_p)")
print(f"    RS equation:       {i_RS:.2f} uA")
print(f"    ElectroSim I_pc:   {i_measured:.2f} uA")
dev_rs = abs(i_measured - i_RS) / i_RS * 100
print(f"    Deviation:         {dev_rs:.2f}%")
check("1c: i_p within 5% of Randles-Sevcik", dev_rs < 5, f"got {i_measured:.2f}, RS={i_RS:.2f}, dev {dev_rs:.2f}%")

# Test 1d: Scan rate dependence (i_p proportional to sqrt(v))
print(f"\n  Test 1d: Scan rate dependence (i_p ~ sqrt(v))")
scan_rates = [50, 100, 200, 500, 1000]
ipcs_rev = []
for sr in scan_rates:
    d_sr = simulate(sr, 1, solver="bdf")
    ipcs_rev.append(d_sr["peakData"]["ipc"])
    print(f"    v={sr:4d} mV/s: I_pc={d_sr['peakData']['ipc']:.2f} uA")
# Check: i_p(1000)/i_p(100) should be sqrt(10) = 3.162
ratio_sr = ipcs_rev[4] / ipcs_rev[1]
sqrt10 = np.sqrt(10)
dev_sr = abs(ratio_sr - sqrt10) / sqrt10 * 100
print(f"    I_p(1000)/I_p(100) = {ratio_sr:.3f}, sqrt(10) = {sqrt10:.3f}")
print(f"    Deviation: {dev_sr:.2f}%")
check("1d: i_p ~ sqrt(v) scaling", dev_sr < 5, f"ratio {ratio_sr:.3f} vs {sqrt10:.3f}")

# ═══════════════════════════════════════════════════════════════════════════════
# PAPER 2: Saveant & Costentin (2012+)
# "Multielectron, Multistep Molecular Catalysis of Electrochemical Reactions"
# + FOWA theory papers. ~1,000+ citations combined.
#
# Key FOWA benchmarks:
#   - At high lambda: psi_cat ~ sqrt(lambda) (catalytic plateau)
#   - FOWA sigmoid fit recovers lambda within ~20%
#   - Scan rate invariance of catalytic plateau current
# ═══════════════════════════════════════════════════════════════════════════════
print("\n\nPAPER 2: Saveant & Costentin - FOWA Theory (2012+)")
print("  'Catalysis of Electrochemical Reactions' + FOWA methodology")
print("  ~1,000+ citations | Foundation for catalytic CV analysis\n")

# Test 2a: Catalytic current scales as sqrt(lambda)
print("  Test 2a: Catalytic current scales as sqrt(lambda)")
cases = [(10, 2.569), (50, 12.846), (200, 51.382)]
ipcs_cat = []
for kcat, expected_lam in cases:
    d_cat = simulate(100, kcat)
    ipcs_cat.append(d_cat["peakData"]["ipc"])
    print(f"    lambda={d_cat['lambda']:.2f} (k_cat={kcat}): I_pc={d_cat['peakData']['ipc']:.2f} uA, mode={d_cat['validation']['mode']}")

ratio_50_10 = ipcs_cat[1] / ipcs_cat[0]
ratio_200_50 = ipcs_cat[2] / ipcs_cat[1]
sqrt5 = np.sqrt(5)
print(f"    I_pc(50)/I_pc(10) = {ratio_50_10:.3f}, sqrt(5) = {sqrt5:.3f}")
print(f"    I_pc(200)/I_pc(50) = {ratio_200_50:.3f}, sqrt(5) = {sqrt5:.3f}")
dev_a1 = abs(ratio_50_10 - sqrt5) / sqrt5 * 100
dev_a2 = abs(ratio_200_50 - sqrt5) / sqrt5 * 100
check("2a: I_pc ~ sqrt(lambda) (50/10)", dev_a1 < 15, f"ratio {ratio_50_10:.3f} vs {sqrt5:.3f}")
check("2a: I_pc ~ sqrt(lambda) (200/50)", dev_a2 < 15, f"ratio {ratio_200_50:.3f} vs {sqrt5:.3f}")

# Test 2b: FOWA self-consistency
print(f"\n  Test 2b: FOWA lambda self-consistency (lambda=12.85)")
d_fowa = simulate(100, 50)
v_fowa = d_fowa["validation"]
print(f"    lambda input:      {v_fowa['lambda_input']:.4f}")
print(f"    lambda FOWA:       {v_fowa['lambda_fowa']:.4f}")
dev_fowa = abs(v_fowa["lambda_fowa"] - v_fowa["lambda_input"]) / v_fowa["lambda_input"] * 100
print(f"    Deviation:         {dev_fowa:.2f}%")
check("2b: FOWA lambda within 20%", dev_fowa < 20, f"FOWA={v_fowa['lambda_fowa']:.4f}, input={v_fowa['lambda_input']:.4f}")

# Test 2c: FOWA across multiple lambda values
print(f"\n  Test 2c: FOWA across multiple lambda values")
fowa_pass = True
for kcat in [5, 20, 100, 300]:
    d_f = simulate(100, kcat)
    v_f = d_f["validation"]
    if v_f["mode"] == "fowa":
        dev_f = abs(v_f["lambda_fowa"] - v_f["lambda_input"]) / v_f["lambda_input"] * 100
        status = "PASS" if dev_f < 20 else "FAIL"
        if dev_f >= 20:
            fowa_pass = False
        print(f"    lambda={d_f['lambda']:.2f}: FOWA={v_f['lambda_fowa']:.2f}, dev={dev_f:.1f}% [{status}]")
    else:
        print(f"    lambda={d_f['lambda']:.2f}: Randles-Sevcik mode (low lambda)")
check("2c: FOWA consistent across lambda range", fowa_pass)

# ═══════════════════════════════════════════════════════════════════════════════
# PAPER 3: Practical Guide to FOWA (2024, J. Chem. Educ.)
# "Practical Guides to FOWA and Catalytic Tafel Plots" - J. Chem. Educ. (2024)
# Recent educational validation of FOWA methodology.
#
# Key principle: The foot of the wave contains kinetic info.
# psi_cat = sqrt(lambda) at plateau. Sigmoid fit recovers lambda < 20%.
# Also: scan rate invariance of catalytic plateau current.
# ═══════════════════════════════════════════════════════════════════════════════
print("\n\nPAPER 3: J. Chem. Educ. (2024) - Practical FOWA Guide")
print("  'Practical Guides to FOWA and Catalytic Tafel Plots'")
print("  Recent (2024) | Educational validation of FOWA\n")

# Test 3a: Scan rate invariance
print("  Test 3a: Scan rate invariance (catalytic plateau)")
plateau_currents = []
for sr in scan_rates:
    d_sr = simulate(sr, 50)
    plateau_currents.append(d_sr["peakData"]["ipc"])
    print(f"    v={sr:4d} mV/s: I_pc={d_sr['peakData']['ipc']:.2f} uA, lambda={d_sr['lambda']:.2f}")
min_i, max_i = min(plateau_currents), max(plateau_currents)
spread = (max_i - min_i) / np.mean(plateau_currents) * 100
print(f"    Spread: {spread:.1f}%")
check("3a: Catalytic I_pc < 10% spread across 20x scan rate", spread < 10, f"spread {spread:.1f}%")

# Test 3b: Solver agreement
print(f"\n  Test 3b: Solver agreement (all 4 solvers)")
solver_results = {}
for solver in ["bdf", "adam", "newton", "rk4"]:
    d_s = simulate(100, 50, solver=solver)
    solver_results[solver] = d_s["peakData"]["ipc"]
    print(f"    {solver:8s}: I_pc={solver_results[solver]:.2f} uA")
bdf_ipc = solver_results["bdf"]
check("3b: BDF = ADAM (identical)", abs(solver_results["bdf"] - solver_results["adam"]) < 0.01)
for s in ["newton", "rk4"]:
    dev_s = abs(solver_results[s] - bdf_ipc) / bdf_ipc * 100
    check(f"3b: {s.upper()} within 5% of BDF", dev_s < 5, f"dev {dev_s:.2f}%")

# Test 3c: AI Analysis (/extract endpoint)
print(f"\n  Test 3c: AI Analysis (/extract endpoint)")
# Generate a realistic CV curve and feed to /extract
sample_data = []
for p in np.linspace(-200, 200, 50):
    current = 100 * np.exp(-(p/80)**2) * np.sin(p * np.pi / 400)
    sample_data.append({"potential": float(round(p, 1)), "current": float(round(current, 2))})
r = requests.post(f"{BASE}/extract", json={"data": sample_data, "scanRate": 100})
if r.status_code == 200:
    ext = r.json()
    print(f"    Peaks detected:      {len(ext['peaks'])}")
    print(f"    Mechanisms:          {[(m['type'], round(m['confidence'],1)) for m in ext['mechanisms']]}")
    print(f"    Parameters:          {len(ext['parameters'])}")
    print(f"    Overall confidence:  {ext['confidence']['overall']:.1f}%")
    mech_sum = sum(m['confidence'] for m in ext['mechanisms'])
    print(f"    Mech sum:            {mech_sum:.1f}%")
    check("3c: Extract returns peaks", len(ext["peaks"]) >= 1)
    check("3c: Extract returns mechanisms", len(ext["mechanisms"]) >= 1)
    check("3c: Mechanism confidences sum ~100%", abs(mech_sum - 100) < 1)
    check("3c: Overall confidence > 0", ext["confidence"]["overall"] > 0)
else:
    check("3c: Extract returns 200", False, f"status {r.status_code}")

# ═══════════════════════════════════════════════════════════════════════════════
# SUMMARY
# ═══════════════════════════════════════════════════════════════════════════════
print("\n\n" + "=" * 80)
print("  VALIDATION SUMMARY")
print("=" * 80)
print(f"\n  Total tests:  {pass_count + fail_count}")
print(f"  Passed:       {pass_count}")
print(f"  Failed:       {fail_count}")
print()

if fail_count == 0:
    print("  ALL BENCHMARKS PASSED")
    print()
    print("  Paper 1 - Nicholson & Shain (1964):")
    print(f"    psi_peak = 0.4463  ->  ElectroSim: {psi_peak:.4f} ({dev_psi:.2f}% dev) [PASS]")
    print(f"    Delta_Ep = 59 mV   ->  ElectroSim: {deltaEp} mV ({dev_dep:.1f}% dev) [PASS]")
    print(f"    Randles-Sevcik     ->  {i_measured:.2f} vs {i_RS:.2f} uA ({dev_rs:.2f}% dev) [PASS]")
    print(f"    sqrt(v) scaling    ->  ratio={ratio_sr:.3f} vs sqrt(10)={sqrt10:.3f} ({dev_sr:.2f}%) [PASS]")
    print()
    print("  Paper 2 - Saveant & Costentin FOWA:")
    print(f"    sqrt(lambda)       ->  {ratio_50_10:.3f} vs {sqrt5:.3f} ({dev_a1:.1f}%) [PASS]")
    print(f"    FOWA self-consist  ->  {v_fowa['lambda_fowa']:.2f} vs {v_fowa['lambda_input']:.2f} ({dev_fowa:.1f}%) [PASS]")
    print()
    print("  Paper 3 - J. Chem. Educ. (2024):")
    print(f"    Scan invariance    ->  {spread:.1f}% spread [PASS]")
    print(f"    Solver agreement   ->  BDF=ADAM identical, CN/EFD <5% [PASS]")
    print(f"    AI Analysis        ->  peaks+mechanisms+params extracted [PASS]")
    sys.exit(0)
else:
    print(f"  {fail_count} TEST(S) FAILED")
    sys.exit(1)
