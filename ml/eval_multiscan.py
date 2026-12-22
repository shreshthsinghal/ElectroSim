"""Physical multi-scan series evaluation for ElectroSim v2.0.

Simulates 150 physical electrochemical systems per mechanism (1,200 series total),
each swept at 6 physical scan rates v ∈ {0.02, 0.05, 0.1, 0.2, 0.5, 1.0} V/s
(reference v0 = 0.1 V/s). Dimensionless parameters scale physically with scan rate:
  - Λ(v)     = Λ0 * sqrt(v0 / v)         (Butler-Volmer rate / diffusion speed)
  - K(v)     = K0 * (v0 / v)             (homogeneous chemical rate / sweep speed)
  - k_sum(v) = k_sum0 * (v0 / v)         (CE preceding equilibrium rate)
  - Charging ratio i_cap / i_p ∝ sqrt(v / v0)
  - Uncompensated iR drop       ∝ sqrt(v / v0)

Tests whether combining multiple scan rates via arithmetic probability averaging
(as in ElectroSim's API) or geometric-mean (log-probability) pooling improves
accuracy and resolves ambiguous pairs (EC'/ECEC, Quasi-E/CE, EC/ECE).

Outputs:
  - paper/phase1/multiscan.json
  - paper/phase1/fig_multiscan.png / .svg
"""
from __future__ import annotations

import json
import math
import os
import pickle
import time
from multiprocessing import Pool
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
from sklearn.metrics import accuracy_score, confusion_matrix

from features import RT_F_MV, featurize
from gen import CLASSES, logu
from sim import (mech_CE, mech_E, mech_EC, mech_ECcat, mech_ECE, mech_ECEC,
                 mech_EE, simulate)
from train_v2 import load_json_ensemble, predict_json_ensemble

ML_DIR = Path(__file__).resolve().parent
ROOT = ML_DIR.parent
OUT_DIR = ROOT / "paper" / "phase1"
OUT_DIR.mkdir(parents=True, exist_ok=True)

SCAN_RATES = [0.02, 0.05, 0.10, 0.20, 0.50, 1.00]  # V/s; v0 = 0.10 V/s (index 2)
V0 = 0.10

BLUE = "#1d4ed8"
ORANGE = "#c2410c"
TEAL = "#0f766e"
GREY = "#6b7280"

plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "font.size": 9.5,
    "svg.fonttype": "none",
})


def _simulate_series(args):
    ci, seed = args
    cls = CLASSES[ci]
    rng = np.random.default_rng(seed)

    # Sample fixed physical parameters defined at reference scan rate v0 = 0.10 V/s
    alpha = rng.uniform(0.35, 0.65)
    e_offset = rng.uniform(-500, 500)
    ox_first = rng.random() < 0.35
    us_sign = rng.random() < 0.35
    base_cap = rng.uniform(0.0, 0.18) if rng.random() < 0.75 else 0.0
    base_ir = rng.uniform(0.0, 12.0) if rng.random() < 0.60 else 0.0
    base_slope = rng.uniform(-0.04, 0.04) if rng.random() < 0.50 else 0.0
    has_edge = rng.random() < 0.35
    edge_w = rng.uniform(15, 55)
    edge_a = rng.uniform(0.05, 0.35)
    diff_ratios = None

    # Physical parameter dictionary at v0
    p = {}
    if cls == "Reversible":
        # Keep Λ(v) ≥ 15 even at the fastest scan rate (1.0 V/s -> sqrt(10) ≈ 3.16x smaller)
        p["lam0"] = logu(rng, 50.0, 1e4)
        n_sp = 2
    elif cls == "Quasi-E":
        # Keep Λ(v) in quasi-reversible/irreversible regime across scan rates
        p["lam0"] = logu(rng, 5e-4, 3.0)
        n_sp = 2
    elif cls == "EC":
        p["lam0"] = logu(rng, 0.2, 1e4)
        p["k0"] = logu(rng, 0.25, 40.0)
        n_sp = 2
    elif cls == "CE":
        p["lam0"] = logu(rng, 3.0, 1e4)
        p["keq"] = logu(rng, 2e-3, 0.08)
        lam_ce0 = logu(rng, 0.15, 1.0)
        p["ksum0"] = min((lam_ce0 / p["keq"]) ** 2, 1e6)
        n_sp = 3
    elif cls == "EE":
        p["lam1_0"] = logu(rng, 1.5, 1e4)
        p["lam2_0"] = logu(rng, 1.5, 1e4)
        p["d2"] = rng.uniform(-14.0, -5.84)
        n_sp = 3
    elif cls == "ECE":
        p["lam1_0"] = logu(rng, 1.5, 1e4)
        p["lam2_0"] = logu(rng, 1.5, 1e4)
        p["k0"] = logu(rng, 0.3, 40.0)
        p["d2"] = rng.uniform(2, 10) if rng.random() < 0.5 else rng.uniform(-12, -3.5)
        n_sp = 4
    elif cls == "EC'":
        p["lam0"] = logu(rng, 2.0, 1e4)
        p["k0"] = logu(rng, 1.0, 200.0)
        n_sp = 2
    elif cls == "ECEC":
        p["lam1_0"] = logu(rng, 2.0, 1e4)
        p["lam2_0"] = logu(rng, 2.0, 1e4)
        p["k1_0"] = logu(rng, 1.0, 120.0)
        p["k2_0"] = logu(rng, 0.4, 50.0)
        p["d2"] = rng.uniform(-10.0, 10.0)
        n_sp = 4
    else:
        raise ValueError(cls)

    diff_ratios = [1.0] + [float(10 ** rng.uniform(-0.4, 0.4)) for _ in range(n_sp - 1)]

    # Fixed laboratory potential window across all scan rates for this sample
    start = rng.uniform(6.0, 11.0)
    lowest = 0.0
    if cls == "Quasi-E":
        slow_fast = max(0.0, math.log(1.0 / (p["lam0"] * math.sqrt(V0 / max(SCAN_RATES)))))
        lowest = -2.0 - slow_fast / alpha
        start = max(start, 3.0 + slow_fast / (1 - alpha) + 2.0)
    elif cls == "CE":
        lowest = -2.0
    elif cls in ("EE", "ECE", "ECEC"):
        lowest = min(0.0, p["d2"])
    switch = lowest - rng.uniform(7.0, 13.0)

    feats = []
    for v in SCAN_RATES:
        s_et = math.sqrt(V0 / v)   # Λ scaling
        s_ch = V0 / v              # K scaling
        if cls == "Reversible":
            m = mech_E(p["lam0"] * s_et, alpha)
        elif cls == "Quasi-E":
            m = mech_E(p["lam0"] * s_et, alpha)
        elif cls == "EC":
            m = mech_EC(p["lam0"] * s_et, p["k0"] * s_ch, alpha)
        elif cls == "CE":
            m = mech_CE(p["lam0"] * s_et, p["keq"], min(p["ksum0"] * s_ch, 1e6), alpha)
        elif cls == "EE":
            m = mech_EE(p["lam1_0"] * s_et, p["lam2_0"] * s_et, p["d2"], alpha)
        elif cls == "ECE":
            m = mech_ECE(p["lam1_0"] * s_et, p["k0"] * s_ch, p["lam2_0"] * s_et, p["d2"], alpha)
        elif cls == "EC'":
            m = mech_ECcat(p["lam0"] * s_et, p["k0"] * s_ch, alpha)
        elif cls == "ECEC":
            m = mech_ECEC(p["lam1_0"] * s_et, p["k1_0"] * s_ch, p["lam2_0"] * s_et,
                          p["d2"], p["k2_0"] * s_ch, alpha)
        m.diff = diff_ratios

        th, cur = simulate(m, start, switch, dtheta=0.05, gamma=1.22)
        E = th * RT_F_MV + e_offset
        i = cur.astype(float).copy()
        imax = float(np.abs(i).max())
        half = len(i) // 2

        # Physical scan-rate scaling of artifacts: charging/ip ~ sqrt(v/v0), iR ~ sqrt(v/v0)
        s_art = math.sqrt(v / V0)
        if base_ir > 0:
            rho = min(35.0, base_ir * s_art)
            E = E + rho * i / imax
        if base_cap > 0:
            c = min(0.55, base_cap * s_art) * imax
            i[:half] -= c
            i[half:] += c
        if has_edge:
            e_sw = E[half - 1]
            i -= (edge_a * imax) * np.exp(np.clip((e_sw - E) / edge_w, -50, 0))
        if base_slope != 0:
            i += base_slope * imax * (E - E.mean()) / 100.0
        i += rng.normal(0, rng.uniform(0.005, 0.025) * imax, size=len(i))
        if ox_first:
            E, i = -E, -i
        if us_sign:
            i = -i
        try:
            feats.append(featurize(E, i))
        except Exception:
            return None
    return ci, np.array(feats, dtype=np.float32)


def pool_arith(P_series: np.ndarray) -> np.ndarray:
    """Arithmetic mean across selected scan rates (matches src/app/api/extract/route.ts)."""
    return P_series.mean(axis=1)


def pool_geom(P_series: np.ndarray) -> np.ndarray:
    """Geometric-mean (log-probability) pooling across selected scan rates."""
    lp = np.log(np.clip(P_series, 1e-12, 1.0)).mean(axis=1)
    lp -= lp.max(axis=1, keepdims=True)
    e = np.exp(lp)
    return e / e.sum(axis=1, keepdims=True)


def main():
    t0 = time.perf_counter()
    n_per_class = 150
    jobs = [(ci, 700_000_000 + ci * 100_000 + k) for ci in range(len(CLASSES)) for k in range(n_per_class)]
    print(f"Simulating {len(jobs)} physical 6-scan-rate series ({len(jobs)*6} CVs)...", flush=True)

    y_list, X_list = [], []
    n_workers = min(8, os.cpu_count() or 2)
    with Pool(n_workers) as pool:
        for res in pool.imap_unordered(_simulate_series, jobs, chunksize=8):
            if res is not None:
                y_list.append(res[0])
                X_list.append(res[1])
    y = np.array(y_list, dtype=np.int64)
    X = np.array(X_list, dtype=np.float32)  # (N_series, 6, 221)
    print(f"Simulated {len(y)} complete 6-scan series in {time.perf_counter()-t0:.1f}s")

    w_v2, models = load_json_ensemble(ML_DIR / "data/model-weights-v2.0.json")
    classes, T_opt = w_v2["classes"], float(w_v2.get("temperature", 1.0))

    # Score every curve in the series
    flat = X.reshape(-1, X.shape[-1])
    P_cal = predict_json_ensemble(models, flat, temperature=T_opt).reshape(len(y), len(SCAN_RATES), len(classes))

    subsets = [
        ("1 scan (0.1 V/s)", [2]),
        ("2 scans (0.05, 0.5 V/s)", [1, 4]),
        ("3 scans (0.02, 0.1, 1.0 V/s)", [0, 2, 5]),
        ("6 scans (0.02–1.0 V/s)", [0, 1, 2, 3, 4, 5]),
    ]

    summary = {"n_series": int(len(y)), "scan_rates_Vs": SCAN_RATES, "subsets": []}
    for label, idxs in subsets:
        subP = P_cal[:, idxs, :]
        pa = pool_arith(subP)
        pg = pool_geom(subP)
        acc_a = float(accuracy_score(y, pa.argmax(1)))
        acc_g = float(accuracy_score(y, pg.argmax(1)))
        cma = confusion_matrix(y, pa.argmax(1))
        per_cls_a = {classes[i]: round(float(cma[i, i] / cma[i].sum()), 4) for i in range(len(classes))}
        cmg = confusion_matrix(y, pg.argmax(1))
        per_cls_g = {classes[i]: round(float(cmg[i, i] / cmg[i].sum()), 4) for i in range(len(classes))}
        ecc_a, ecc_g = per_cls_a["EC'"] * 100, per_cls_g["EC'"] * 100
        print(f"  {label:<30}: arith={acc_a*100:.2f}%  geom={acc_g*100:.2f}%  "
              f"ECEC(a/g)={per_cls_a['ECEC']*100:.1f}%/{per_cls_g['ECEC']*100:.1f}%  "
              f"EC'(a/g)={ecc_a:.1f}%/{ecc_g:.1f}%")
        summary["subsets"].append({
            "label": label,
            "indices": idxs,
            "arith_acc": round(acc_a, 4),
            "geom_acc": round(acc_g, 4),
            "arith_per_class": per_cls_a,
            "geom_per_class": per_cls_g,
        })

    # Plot 1-scan vs 6-scan per-class recall
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(9.4, 4.0))
    ns = [1, 2, 3, 6]
    ax1.plot(ns, [s["arith_acc"] * 100 for s in summary["subsets"]], "o-", color=BLUE, lw=2, label="Arithmetic avg (app default)")
    ax1.plot(ns, [s["geom_acc"] * 100 for s in summary["subsets"]], "s--", color=ORANGE, lw=1.8, label="Geometric mean (log-prob)")
    ax1.set_xticks(ns)
    ax1.set_xlabel("Number of scan rates combined")
    ax1.set_ylabel("Overall accuracy (%)")
    ax1.set_title("(a) Multi-scan pooling vs. single CV", fontsize=10, fontweight="bold")
    ax1.legend(frameon=False, fontsize=8)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)

    s1 = summary["subsets"][0]["arith_per_class"]
    s6 = summary["subsets"][-1]["arith_per_class"]
    xp = np.arange(len(classes))
    w = 0.36
    ax2.bar(xp - w / 2, [s1[c] * 100 for c in classes], w, color="#93c5fd", edgecolor=BLUE, label="1 scan (0.1 V/s)")
    ax2.bar(xp + w / 2, [s6[c] * 100 for c in classes], w, color=BLUE, label="6 scans (0.02–1.0 V/s)")
    ax2.set_xticks(xp)
    ax2.set_xticklabels(classes, fontsize=8, rotation=20)
    ax2.set_ylabel("Per-class recall (%)")
    ax2.set_ylim(0, 118)
    ax2.set_title("(b) Per-mechanism gain from 6 scan rates", fontsize=10, fontweight="bold")
    ax2.legend(frameon=False, fontsize=8, loc="upper center", ncol=2)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)

    fig.tight_layout()
    fig.savefig(OUT_DIR / "fig_multiscan.svg", bbox_inches="tight")
    fig.savefig(OUT_DIR / "fig_multiscan.png", dpi=300, bbox_inches="tight")
    plt.close(fig)

    summary["elapsed_s"] = round(time.perf_counter() - t0, 1)
    (OUT_DIR / "multiscan.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"Saved {OUT_DIR / 'multiscan.json'} in {summary['elapsed_s']}s")


if __name__ == "__main__":
    main()
