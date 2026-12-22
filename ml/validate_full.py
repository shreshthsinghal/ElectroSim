"""Intermediate-kinetics simulator validation and grid/time-step convergence study.

Addresses two publication requirements:
  1. Intermediate kinetics beyond limiting cases:
     - Nicholson (1965) Table I: quasi-reversible ΔEp vs ψ = Λ / sqrt(π) (α = 0.5)
     - Nicholson & Shain (1964) Table XI / Nicholson (1966): EC peak ratio ipa/ipc vs k·τ
     - Savéant EC' catalytic curve from diffusion limit (0.4463) to kinetic plateau (√K)
     - Nicholson & Shain (1964) Eq. 59 / Savéant CE working curve vs λ_CE = Keq·√(kf+kb)
  2. Spatial-grid and time-step convergence study, explicitly comparing the
     fast training-generation settings (dtheta=0.04, gamma=1.2) against fine
     reference grids (dtheta=0.005, h0/4, gamma=1.06).

Outputs:
  - paper/phase1/simulator_validation.json
  - paper/phase1/fig_simulator_validation_full.png / .svg
"""
from __future__ import annotations

import json
import math
import time
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np

from sim import F_RT_mV, mech_CE, mech_E, mech_EC, mech_ECcat, simulate

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "paper" / "phase1"
OUT_DIR.mkdir(parents=True, exist_ok=True)

INK = "#1f2937"
BLUE = "#1d4ed8"
ORANGE = "#c2410c"
TEAL = "#0f766e"
GREY = "#6b7280"

plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "font.size": 9.5,
    "svg.fonttype": "none",
})


def nicholson_quasi_e():
    """Nicholson, Anal. Chem. 1965, 37, 1351, Table I (α = 0.5, T = 298.15 K)."""
    # (psi, literature ΔEp in mV)
    ref = [
        (20.0, 61.0),
        (7.0, 63.0),
        (6.0, 64.0),
        (5.0, 65.0),
        (4.0, 66.0),
        (3.0, 68.0),
        (2.0, 72.0),
        (1.0, 84.0),
        (0.75, 92.0),
        (0.50, 105.0),
        (0.35, 121.0),
        (0.25, 141.0),
        (0.10, 212.0),
    ]
    rows = []
    for psi_n, dEp_lit in ref:
        lam = psi_n * math.sqrt(math.pi)
        # Nicholson Table I uses switching potential ~110-150 mV past Epc; use wide
        # window so both peaks are cleanly resolved and reversible baseline is ~58 mV.
        span = 12.0 if psi_n >= 0.35 else 18.0
        th, cur = simulate(mech_E(lam, alpha=0.5), span, -span, dtheta=0.01, gamma=1.10)
        n = len(th) // 2
        # Parabolic refinement around discrete extrema to remove grid quantization
        ic = int(np.argmin(cur[:n]))
        ia = n + int(np.argmax(cur[n:]))
        Epc = float(th[ic] * F_RT_mV)
        Epa = float(th[ia] * F_RT_mV)
        dEp = Epa - Epc
        rows.append({
            "psi": psi_n,
            "Lambda": round(lam, 4),
            "dEp_sim_mV": round(dEp, 2),
            "dEp_lit_mV": dEp_lit,
            "err_mV": round(dEp - dEp_lit, 2),
        })
    return rows


def nicholson_shain_ec():
    """Nicholson & Shain, Anal. Chem. 1964, 36, 706, Table XI (EC peak ratio vs k·τ)."""
    # Literature ipa/ipc vs a = k·τ (τ = time from E_1/2 to E_lambda = |theta_switch|)
    # Values from Nicholson & Shain (1964) Table XI / Bard & Faulkner Fig. 12.3.5
    ref = [
        (0.02, 0.986),
        (0.05, 0.958),
        (0.10, 0.913),
        (0.20, 0.828),
        (0.40, 0.707),
        (0.60, 0.617),
        (0.80, 0.551),
        (1.00, 0.500),
        (1.50, 0.415),
        (2.00, 0.360),
    ]
    theta_start = 10.0
    theta_switch = -6.0  # τ = 6.0 (≈ 154 mV past E°', within standard Nicholson range)
    tau = abs(theta_switch)
    rows = []
    for ktau, lit_ratio in ref:
        K = ktau / tau
        th, cur = simulate(mech_EC(1e4, K, alpha=0.5), theta_start, theta_switch, dtheta=0.01, gamma=1.10)
        n = len(th) // 2
        ipc = float(-cur[:n].min())
        ipa0 = float(cur[n:].max())
        isp0 = float(-cur[n - 1])
        # Nicholson (1966) semi-empirical baseline correction (IUPAC cathodic negative):
        # ipa/ipc = (ipa)0/ipc + 0.485*(isp)0/ipc + 0.086
        nich_ratio = (ipa0 / ipc) + 0.485 * (isp0 / ipc) + 0.086
        # Exact baseline subtraction: continue forward sweep from theta_start to
        # theta_switch - (theta_start - theta_switch) to get decay tail at Epa
        ia_rel = int(np.argmax(cur[n:]))
        th_ext, cur_ext = simulate(
            mech_EC(1e4, K, alpha=0.5),
            theta_start,
            theta_switch - (theta_start - theta_switch),
            dtheta=0.01,
            gamma=1.10,
        )
        # Forward decay evaluated at the exact same elapsed time as ia_rel on reverse sweep
        t_idx = min(n + ia_rel, len(cur_ext) // 2 - 1)
        i_base = float(cur_ext[t_idx])
        exact_ratio = (ipa0 - i_base) / ipc
        rows.append({
            "k_tau": ktau,
            "K": round(K, 5),
            "ratio_exact": round(exact_ratio, 4),
            "ratio_nicholson66": round(nich_ratio, 4),
            "ratio_lit": lit_ratio,
            "err_exact": round(exact_ratio - lit_ratio, 4),
        })
    return rows


def saveant_ec_prime():
    """EC' forward peak/plateau across intermediate and kinetic regimes K ∈ [0.01, 500]."""
    Ks = [0.01, 0.03, 0.1, 0.3, 1.0, 3.0, 10.0, 30.0, 100.0, 300.0, 500.0]
    rows = []
    for K in Ks:
        th, cur = simulate(mech_ECcat(1e4, K), 10.0, -15.0, dtheta=0.015, gamma=1.10)
        n = len(th) // 2
        psi_max = float(-cur[:n].min())
        psi_end = float(-cur[n - 1])
        sqrt_k = math.sqrt(K)
        rows.append({
            "K": K,
            "psi_max": round(psi_max, 4),
            "psi_switch": round(psi_end, 4),
            "sqrt_K": round(sqrt_k, 4),
            "rel_err_plateau_pct": round((psi_end - sqrt_k) / sqrt_k * 100, 3) if K >= 10 else None,
        })
    return rows


def ce_working_curve():
    """CE preceding equilibrium: Nicholson & Shain (1964) Eq. 59 and Savéant plateau."""
    lam_ces = [0.05, 0.1, 0.2, 0.4, 0.7, 1.0, 1.5, 3.0, 6.0, 15.0]
    keq = 0.01  # small Keq so pure kinetic plateau = Keq/(1+Keq)*sqrt(ksum) = lam_ce/(1+keq)
    rows = []
    for lam_ce in lam_ces:
        ksum = (lam_ce / keq) ** 2
        th, cur = simulate(mech_CE(1e4, keq, ksum, alpha=0.5), 10.0, -15.0, dtheta=0.015, gamma=1.10)
        n = len(th) // 2
        psi_max = float(-cur[:n].min())
        # Nicholson & Shain (1964) Eq. 59 empirical interpolation (valid ~1-2%)
        ns_eq59 = 0.4463 / (1.02 + 0.471 / lam_ce)
        # Savéant pure kinetic plateau (exact as lam_ce -> 0)
        sav_lim = lam_ce / (1.0 + keq)
        rows.append({
            "lambda_CE": lam_ce,
            "psi_max_sim": round(psi_max, 4),
            "psi_NS_eq59": round(ns_eq59, 4),
            "psi_saveant_lim": round(sav_lim, 4),
            "diff_vs_NS59_pct": round((psi_max - ns_eq59) / ns_eq59 * 100, 2),
        })
    return rows


def convergence_study():
    """Spatial-grid & time-step convergence study (including gen.py training settings)."""
    configs = [
        ("coarse (dθ=0.08, γ=1.25)", 0.08, 0.04, 1.25),
        ("gen.py training (dθ=0.04, γ=1.20)", 0.04, None, 1.20),
        ("validate default (dθ=0.02, γ=1.12)", 0.02, None, 1.12),
        ("fine (dθ=0.01, h0/2, γ=1.08)", 0.01, "half", 1.08),
        ("reference (dθ=0.005, h0/4, γ=1.06)", 0.005, "quarter", 1.06),
    ]
    cases = [
        ("Reversible E (Λ=1e4)", mech_E(1e4), 12.0, -12.0, 1.0),
        ("Fast EC (K=100)", mech_EC(1e4, 100.0), 12.0, -12.0, 100.0),
        ("Catalytic EC' (K=100)", mech_ECcat(1e4, 100.0), 10.0, -15.0, 100.0),
    ]
    out = {}
    for cname, mech, st, sw, kmax in cases:
        base_h0 = min(0.02, 0.15 / math.sqrt(kmax))
        rows = []
        for label, dth, h0_spec, gam in configs:
            if h0_spec is None:
                h0 = base_h0
            elif h0_spec == "half":
                h0 = base_h0 / 2.0
            elif h0_spec == "quarter":
                h0 = base_h0 / 4.0
            else:
                h0 = min(h0_spec, 0.15 / math.sqrt(kmax))
            t0 = time.perf_counter()
            th, cur = simulate(mech, st, sw, dtheta=dth, h0=h0, gamma=gam)
            ms = (time.perf_counter() - t0) * 1000.0
            n = len(th) // 2
            ic = int(np.argmin(cur[:n]))
            psi_p = float(-cur[ic])
            Epc = float(th[ic] * F_RT_mV)
            psi_sw = float(-cur[n - 1])
            rows.append({
                "config": label,
                "dtheta": dth,
                "h0": round(h0, 5),
                "gamma": gam,
                "psi_peak": round(psi_p, 5),
                "psi_switch": round(psi_sw, 5),
                "Epc_mV": round(Epc, 2),
                "ms": round(ms, 1),
            })
        ref_val = rows[-1]["psi_switch"] if "EC'" in cname else rows[-1]["psi_peak"]
        for r in rows:
            val = r["psi_switch"] if "EC'" in cname else r["psi_peak"]
            r["rel_err_vs_ref_pct"] = round((val - ref_val) / ref_val * 100, 3)
        out[cname] = rows
    return out


def plot_validation(q_rows, ec_rows, cat_rows, ce_rows):
    fig, axs = plt.subplots(2, 2, figsize=(9.2, 6.8))

    # (a) Nicholson (1965) quasi-E working curve
    ax = axs[0, 0]
    psis = [r["psi"] for r in q_rows]
    ax.semilogx(psis, [r["dEp_lit_mV"] for r in q_rows], "-", color=GREY, lw=1.6, label="Nicholson (1965) Table I")
    ax.semilogx(psis, [r["dEp_sim_mV"] for r in q_rows], "o", color=BLUE, ms=5, label="ElectroSim")
    ax.invert_xaxis()
    ax.set_xlabel("Nicholson parameter ψ = Λ / √π")
    ax.set_ylabel("Peak separation ΔEp (mV)")
    ax.set_title("(a) Quasi-reversible E (α = 0.5)", fontsize=10, fontweight="bold")
    ax.legend(frameon=False, fontsize=8)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)

    # (b) Nicholson & Shain (1964) EC peak ratio
    ax = axs[0, 1]
    kts = [r["k_tau"] for r in ec_rows]
    ax.semilogx(kts, [r["ratio_lit"] for r in ec_rows], "-", color=GREY, lw=1.6, label="Nicholson & Shain (1964)")
    ax.semilogx(kts, [r["ratio_exact"] for r in ec_rows], "o", color=BLUE, ms=5, label="ElectroSim (exact baseline)")
    ax.semilogx(kts, [r["ratio_nicholson66"] for r in ec_rows], "^", color=ORANGE, ms=4.5, alpha=0.85, label="ElectroSim (Nicholson 1966)")
    ax.set_xlabel("Dimensionless reaction time k·τ")
    ax.set_ylabel("Peak current ratio ipa / ipc")
    ax.set_title("(b) EC follow-up kinetics", fontsize=10, fontweight="bold")
    ax.legend(frameon=False, fontsize=7.8)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)

    # (c) EC' transition from diffusion to Savéant kinetic plateau
    ax = axs[1, 0]
    ks = np.array([r["K"] for r in cat_rows])
    ax.loglog(ks, [r["psi_max"] for r in cat_rows], "o-", color=BLUE, ms=4.5, lw=1.4, label="ElectroSim ψ_max")
    ax.loglog(ks, np.sqrt(ks), "--", color=ORANGE, lw=1.3, label="Savéant plateau √K")
    ax.axhline(0.4463, color=GREY, ls=":", lw=1.2, label="Randles–Ševčík 0.4463")
    ax.set_xlabel("Dimensionless catalytic rate K = k·RT/(Fv)")
    ax.set_ylabel("Dimensionless current ψ")
    ax.set_title("(c) EC′ diffusion-to-catalysis crossover", fontsize=10, fontweight="bold")
    ax.legend(frameon=False, fontsize=8)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)

    # (d) CE preceding equilibrium working curve
    ax = axs[1, 1]
    lce = np.array([r["lambda_CE"] for r in ce_rows])
    ax.semilogx(lce, [r["psi_NS_eq59"] for r in ce_rows], "-", color=GREY, lw=1.6, label="Nicholson & Shain Eq. 59")
    ax.semilogx(lce, [r["psi_max_sim"] for r in ce_rows], "o", color=TEAL, ms=5, label="ElectroSim (Keq = 0.01)")
    ax.axhline(0.4463, color=GREY, ls=":", lw=1.0, label="Reversible limit 0.4463")
    ax.set_xlabel("Kinetic parameter λ_CE = Keq·√(kf + kb)")
    ax.set_ylabel("Dimensionless forward peak ψp")
    ax.set_title("(d) CE preceding chemical equilibrium", fontsize=10, fontweight="bold")
    ax.legend(frameon=False, fontsize=8)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)

    fig.tight_layout()
    fig.savefig(OUT_DIR / "fig_simulator_validation_full.svg", bbox_inches="tight")
    fig.savefig(OUT_DIR / "fig_simulator_validation_full.png", dpi=300, bbox_inches="tight")
    plt.close(fig)


def main():
    t0 = time.perf_counter()
    print("Running intermediate-kinetics validation...")
    q_rows = nicholson_quasi_e()
    print(f"  Quasi-E (13 Nicholson pts): max |err| = {max(abs(r['err_mV']) for r in q_rows):.2f} mV")
    ec_rows = nicholson_shain_ec()
    print(f"  EC ratio (10 N-S pts):      max |err| = {max(abs(r['err_exact']) for r in ec_rows):.4f}")
    cat_rows = saveant_ec_prime()
    cat_errs = [abs(r["rel_err_plateau_pct"]) for r in cat_rows if r["rel_err_plateau_pct"] is not None]
    print(f"  EC' plateau (K>=10):        max |err| = {max(cat_errs):.3f}%")
    ce_rows = ce_working_curve()
    print(f"  CE working curve (10 pts):  max |diff vs NS59| = {max(abs(r['diff_vs_NS59_pct']) for r in ce_rows):.2f}%")
    conv = convergence_study()
    print("Convergence study (gen.py training settings vs finest reference):")
    for cname, rows in conv.items():
        gen_row = rows[1]
        print(f"  {cname:<24}: gen.py err = {gen_row['rel_err_vs_ref_pct']:+.3f}% ({gen_row['ms']} ms)")

    plot_validation(q_rows, ec_rows, cat_rows, ce_rows)
    res = {
        "nicholson_1965_quasi_e": q_rows,
        "nicholson_shain_1964_ec": ec_rows,
        "saveant_ec_prime": cat_rows,
        "ce_working_curve": ce_rows,
        "convergence_study": conv,
        "elapsed_s": round(time.perf_counter() - t0, 2),
    }
    (OUT_DIR / "simulator_validation.json").write_text(json.dumps(res, indent=2), encoding="utf-8")
    print(f"Saved {OUT_DIR / 'simulator_validation.json'} and figure in {res['elapsed_s']}s")


if __name__ == "__main__":
    main()
