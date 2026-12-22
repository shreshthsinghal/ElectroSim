"""Baseline benchmark on the exact same v2 train/val/test and real dev datasets.

Compares:
  1. Classical Electrochemist Rule-Based Classifier (ΔEp, Nicholson ipa/ipc,
     Ep - Ep/2, catalytic plateau index, 2nd-wave & pre-wave peak detector)
  2. Multinomial Logistic Regression (linear baseline on the 221 features)
  3. Random Forest (300 trees on the 221 features)
  4. HistGradientBoosting (boosted trees on the 221 features)
  5. Single MLP (mean of seeds 0, 1, 2)
  6. ElectroSim v2.0 3-MLP Ensemble (calibrated)

All models are selected/tuned using Xval_v2 only and evaluated once on Xtest_v2
(n = 4,000), ECINN (n = 18), and Sheng et al. (n = 30, dev set).

Outputs:
  - paper/phase1/baselines.json
  - paper/phase1/fig_baselines_comparison.png / .svg
"""
from __future__ import annotations

import json
import pickle
import time
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
from scipy.signal import find_peaks
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from features import RT_F_MV, augment, featurize, pick_cycle, theta_axis
from real_datasets import load_ecinn, load_sheng, wilson_ci
from train_v2 import apply_temperature, eval_real_sets, load_json_ensemble, predict_json_ensemble

ML_DIR = Path(__file__).resolve().parent
ROOT = ML_DIR.parent
OUT_DIR = ROOT / "paper" / "phase1"
OUT_DIR.mkdir(parents=True, exist_ok=True)

BLUE = "#1d4ed8"
ORANGE = "#c2410c"
TEAL = "#0f766e"
GREY = "#6b7280"

plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "font.size": 9.5,
    "svg.fonttype": "none",
})


# ── Classical electrochemist diagnostic rules ────────────────────────────────
def extract_classical_metrics(E_mV: np.ndarray, I: np.ndarray) -> dict:
    """Measure textbook single-CV diagnostics on the oriented main cycle."""
    E = np.asarray(E_mV, dtype=float)
    I = np.asarray(I, dtype=float)
    ok = np.isfinite(E) & np.isfinite(I)
    E, I = E[ok], I[ok]
    (fa, fb), rev = pick_cycle(E)
    Ef, If = E[fa:fb].copy(), I[fa:fb].copy()
    Er, Ir = (E[rev[0]:rev[1]].copy(), I[rev[0]:rev[1]].copy()) if rev is not None else (Ef[::-1].copy(), If[::-1].copy())

    # Orient identically to features.py: forward sweeps negative, faradaic excursion negative
    if Ef[-1] > Ef[0]:
        Ef, Er, If, Ir = -Ef, -Er, -If, -Ir
    y0 = If[0]
    if (If - y0).max() > -(If - y0).min():
        If, Ir = -If, -Ir
        y0 = If[0]
    yf = If - y0
    yr = Ir - y0
    scale = float(-yf.min())
    if not np.isfinite(scale) or scale <= 0:
        return {"valid": False}
    yf = yf / scale
    yr = yr / scale

    # Light moving-average smoothing (window ~3-5 pts) to stabilize peak finding against lab noise
    kwin = max(3, min(7, len(yf) // 40 * 2 + 1))
    ker = np.ones(kwin) / kwin
    yfs = np.convolve(yf, ker, mode="same")
    yrs = np.convolve(yr, ker, mode="same")

    # Forward cathodic peak (minimum of yfs, since reduction is negative)
    # Exclude extreme 3% at the switching edge (avoids solvent/edge onset masquerading as peak)
    edge_cut = max(2, int(0.95 * len(yfs)))
    ic = int(np.argmin(yfs[:edge_cut]))
    Epc = float(Ef[ic])
    ipc_mag = float(-yfs[ic])

    # Plateau / S-shape index: current near switching potential vs forward peak
    tail_idx = max(ic + 1, int(0.88 * len(yfs)))
    i_tail_mag = float(-np.median(yfs[tail_idx:edge_cut])) if tail_idx < edge_cut else float(-yfs[-1])
    plateau_ratio = i_tail_mag / max(ipc_mag, 1e-6)

    # Reverse sweep: return peak & catalytic hysteresis check
    i_rev_max = float(yrs[max(1, len(yrs) // 25):].max())
    ia = int(np.argmax(yrs[max(1, len(yrs) // 25):])) + max(1, len(yrs) // 25)
    Epa = float(Er[ia])
    isp_mag = float(-yfs[-1])
    # Nicholson (1966) baseline-corrected peak ratio (with baseline already shifted by y0)
    nich_ratio = (i_rev_max / max(ipc_mag, 1e-6)) + 0.485 * (isp_mag / max(ipc_mag, 1e-6)) + 0.086
    dEp = float(Epa - Epc) if i_rev_max > 0.05 else float("nan")

    # Forward wave width |Ep - Ep/2|
    half_lvl = 0.5 * yfs[ic]
    cross = np.where(yfs[:ic + 1] <= half_lvl)[0]
    ep_half = float(Ef[cross[0]]) if len(cross) else Epc
    width_mV = abs(Epc - ep_half)

    # Multi-wave detection on -yfs (positive cathodic peaks)
    # Require >= 80 mV separation and prominence >= 0.07
    dE_step = max(abs(float(Ef[-1] - Ef[0])) / max(len(Ef) - 1, 1), 0.5)
    min_dist = max(3, int(round(75.0 / dE_step)))
    pks_fwd, props_fwd = find_peaks(-yfs[:edge_cut], prominence=0.06, distance=min_dist)
    pks_rev, props_rev = find_peaks(yrs[2:], prominence=0.06, distance=min_dist)

    # Check catalytic pre-wave / shoulder (second feature in derivative on rising catalytic S-wave)
    dy = np.gradient(-yfs[:edge_cut], -Ef[:edge_cut] + 1e-9)
    dy_s = np.convolve(dy, ker, mode="same")
    deriv_pks, _ = find_peaks(dy_s, prominence=0.18 * max(float(dy_s.max()), 1e-6), distance=min_dist)

    # Reverse sweep cathodic current (in EC'/ECEC the reverse sweep stays negative/reductive!)
    rev_neg_frac = float((yrs < -0.15).mean())

    return {
        "valid": True,
        "dEp": dEp,
        "nich_ratio": float(nich_ratio),
        "i_rev_max": i_rev_max,
        "plateau_ratio": float(plateau_ratio),
        "width_mV": float(width_mV),
        "n_fwd_peaks": int(len(pks_fwd)),
        "n_rev_peaks": int(len(pks_rev)),
        "n_deriv_peaks": int(len(deriv_pks)),
        "rev_neg_frac": rev_neg_frac,
    }


def predict_classical_rules(E_mV: np.ndarray, I: np.ndarray, params: dict | None = None) -> str:
    """Transparent textbook diagnostic rules (Bard & Faulkner / Nicholson-Shain / Savéant)."""
    p = params or {
        "cat_plateau": 0.88,
        "cat_rev_max": 0.08,
        "ce_plateau": 0.72,
        "rev_dEp_max": 68.0,
        "ec_ratio_max": 0.80,
    }
    m = extract_classical_metrics(E_mV, I)
    if not m.get("valid"):
        return "Reversible"

    # 1. Catalytic S-shaped plateau (no oxidation return peak, stays reductive)
    if m["plateau_ratio"] >= p["cat_plateau"] and m["i_rev_max"] <= p["cat_rev_max"] and m["rev_neg_frac"] >= 0.30:
        if m["n_fwd_peaks"] >= 2 or m["n_deriv_peaks"] >= 2:
            return "ECEC"
        return "EC'"

    # 2. Two resolved waves on the forward sweep
    if m["n_fwd_peaks"] >= 2:
        if m["n_rev_peaks"] >= 2 or m["nich_ratio"] >= 0.72:
            return "EE"
        return "ECE"

    # 3. Single forward wave: separate CE (flattened plateau-like forward wave WITH return peak),
    #    EC (diminished return peak), Reversible (ΔEp ≈ 58 mV, ratio ≈ 1), Quasi-E (ΔEp > 68 mV)
    if m["plateau_ratio"] >= p["ce_plateau"] and m["i_rev_max"] > p["cat_rev_max"]:
        return "CE"

    if m["nich_ratio"] < p["ec_ratio_max"] or m["i_rev_max"] <= 0.05:
        if m["n_deriv_peaks"] >= 2:
            return "ECE"
        return "EC"

    if np.isfinite(m["dEp"]) and m["dEp"] <= p["rev_dEp_max"] and m["width_mV"] <= 72.0:
        return "Reversible"
    return "Quasi-E"


def reconstruct_augmented_curves(npz_path: Path, build_seed: int, src_indices: np.ndarray):
    """Deterministically reproduce exact (E, I) pairs produced by build.py."""
    raw = np.load(npz_path, allow_pickle=True)
    starts, switches, curves = raw["starts"], raw["switches"], raw["curves"]
    out = []
    for idx in src_indices:
        k = int(idx)
        rng = np.random.default_rng(build_seed * 1_000_003 + k)
        th = theta_axis(starts[k], switches[k], len(curves[k]))
        E, I = augment(th, curves[k], rng)
        out.append((E, I))
    return out


def eval_rules_real(params: dict, classes: list[str]):
    ecinn = load_ecinn()
    ec_ok = sum(predict_classical_rules(r["E_mV"], r["I"], params) == r["label"] for r in ecinn)
    lo, hi = wilson_ci(ec_ok, len(ecinn))
    sheng = load_sheng()
    fam = lambda c: "E" if c in ("Reversible", "Quasi-E") else c
    sh_ok = sum(fam(predict_classical_rules(r["E_mV"], r["I"], params)) == r["set_label"] for r in sheng)
    sub0 = [r for r in sheng if r["conc_mM"] == 0]
    sub0_ok = sum(predict_classical_rules(r["E_mV"], r["I"], params) == "Reversible" for r in sub0)
    clear = [r for r in sheng if r["nicholson_ratio"] <= 0.70]
    clear_ok = sum(predict_classical_rules(r["E_mV"], r["I"], params) == "EC" for r in clear)
    return {
        "ecinn": {"correct": ec_ok, "total": len(ecinn), "acc": round(ec_ok / len(ecinn), 4),
                  "wilson_95": [round(lo, 4), round(hi, 4)]},
        "sheng_dev": {"per_curve_correct": sh_ok, "per_curve_total": len(sheng),
                      "substrate_free": f"{sub0_ok}/{len(sub0)}",
                      "clear_ec_nich_le_070": f"{clear_ok}/{len(clear)}"},
    }


def main():
    t0 = time.perf_counter()
    tr = np.load(ML_DIR / "data/Xtrain_v2.npz")
    va = np.load(ML_DIR / "data/Xval_v2.npz")
    te = np.load(ML_DIR / "data/Xtest_v2.npz")
    Xtr, ytr = tr["X"], tr["y"]
    Xva, yva = va["X"], va["y"]
    Xte, yte = te["X"], te["y"]
    classes = [str(c) for c in tr["classes"]]

    results = []

    # 1. Classical Electrochemist Rule-Based Classifier
    print("Evaluating Baseline 1: Classical Electrochemist Rules...")
    val_curves = reconstruct_augmented_curves(ML_DIR / "data/val_v2.npz", 201, va["src"])
    test_curves = reconstruct_augmented_curves(ML_DIR / "data/test_v2.npz", 301, te["src"])
    # Light grid search of physical thresholds strictly on val_v2
    best_p, best_va = None, -1.0
    for cat_pl in [0.85, 0.90]:
        for ce_pl in [0.68, 0.75]:
            for ec_r in [0.75, 0.82]:
                cand = {"cat_plateau": cat_pl, "cat_rev_max": 0.10, "ce_plateau": ce_pl,
                        "rev_dEp_max": 66.0, "ec_ratio_max": ec_r}
                preds_va = [classes.index(predict_classical_rules(E, I, cand)) for E, I in val_curves]
                acc_va = accuracy_score(yva, preds_va)
                if acc_va > best_va:
                    best_va, best_p = acc_va, cand
    preds_te_rules = np.array([classes.index(predict_classical_rules(E, I, best_p)) for E, I in test_curves])
    acc_rules = float(accuracy_score(yte, preds_te_rules))
    f1_rules = float(f1_score(yte, preds_te_rules, average="macro"))
    lo, hi = wilson_ci(int((preds_te_rules == yte).sum()), len(yte))
    real_rules = eval_rules_real(best_p, classes)
    print(f"  Classical Rules: test={acc_rules*100:.2f}% (F1={f1_rules:.3f}), "
          f"ECINN={real_rules['ecinn']['correct']}/18, Sheng={real_rules['sheng_dev']['per_curve_correct']}/30")
    results.append({
        "model": "Classical rules (ΔEp, ratio, plateau, peaks)",
        "test_acc": round(acc_rules, 4), "test_wilson_95": [round(lo, 4), round(hi, 4)],
        "test_macro_f1": round(f1_rules, 4),
        "val_acc": round(float(best_va), 4),
        "real_data": real_rules,
        "params": best_p,
    })

    # 2. Multinomial Logistic Regression (linear baseline)
    print("Training Baseline 2: Logistic Regression...")
    ts = time.perf_counter()
    lr = make_pipeline(StandardScaler(), LogisticRegression(C=3.0, max_iter=1500, random_state=0))
    lr.fit(Xtr, ytr)
    p_te = lr.predict_proba(Xte)
    acc = float(accuracy_score(yte, p_te.argmax(1)))
    f1 = float(f1_score(yte, p_te.argmax(1), average="macro"))
    lo, hi = wilson_ci(int((p_te.argmax(1) == yte).sum()), len(yte))
    real_lr = eval_real_sets(lr.predict_proba, classes)
    print(f"  Logistic Regression: test={acc*100:.2f}% (F1={f1:.3f}), "
          f"ECINN={real_lr['ecinn']['correct']}/18, Sheng={real_lr['sheng_dev']['per_curve_correct']}/30 ({time.perf_counter()-ts:.1f}s)")
    results.append({
        "model": "Logistic Regression (linear)",
        "test_acc": round(acc, 4), "test_wilson_95": [round(lo, 4), round(hi, 4)],
        "test_macro_f1": round(f1, 4),
        "val_acc": round(float(accuracy_score(yva, lr.predict(Xva))), 4),
        "real_data": real_lr,
    })

    # 3. Random Forest
    print("Training Baseline 3: Random Forest (300 trees)...")
    ts = time.perf_counter()
    rf = RandomForestClassifier(n_estimators=300, max_features="sqrt", n_jobs=-1, random_state=0)
    rf.fit(Xtr, ytr)
    p_te = rf.predict_proba(Xte)
    acc = float(accuracy_score(yte, p_te.argmax(1)))
    f1 = float(f1_score(yte, p_te.argmax(1), average="macro"))
    lo, hi = wilson_ci(int((p_te.argmax(1) == yte).sum()), len(yte))
    real_rf = eval_real_sets(rf.predict_proba, classes)
    print(f"  Random Forest: test={acc*100:.2f}% (F1={f1:.3f}), "
          f"ECINN={real_rf['ecinn']['correct']}/18, Sheng={real_rf['sheng_dev']['per_curve_correct']}/30 ({time.perf_counter()-ts:.1f}s)")
    results.append({
        "model": "Random Forest (300 trees)",
        "test_acc": round(acc, 4), "test_wilson_95": [round(lo, 4), round(hi, 4)],
        "test_macro_f1": round(f1, 4),
        "val_acc": round(float(accuracy_score(yva, rf.predict(Xva))), 4),
        "real_data": real_rf,
    })

    # 4. HistGradientBoosting
    print("Training Baseline 4: HistGradientBoosting...")
    ts = time.perf_counter()
    hgb = HistGradientBoostingClassifier(max_iter=300, learning_rate=0.08, max_leaf_nodes=63,
                                         early_stopping=True, random_state=0)
    hgb.fit(Xtr, ytr)
    p_te = hgb.predict_proba(Xte)
    acc = float(accuracy_score(yte, p_te.argmax(1)))
    f1 = float(f1_score(yte, p_te.argmax(1), average="macro"))
    lo, hi = wilson_ci(int((p_te.argmax(1) == yte).sum()), len(yte))
    real_hgb = eval_real_sets(hgb.predict_proba, classes)
    print(f"  HistGradientBoosting: test={acc*100:.2f}% (F1={f1:.3f}), "
          f"ECINN={real_hgb['ecinn']['correct']}/18, Sheng={real_hgb['sheng_dev']['per_curve_correct']}/30 ({time.perf_counter()-ts:.1f}s)")
    results.append({
        "model": "HistGradientBoosting",
        "test_acc": round(acc, 4), "test_wilson_95": [round(lo, 4), round(hi, 4)],
        "test_macro_f1": round(f1, 4),
        "val_acc": round(float(accuracy_score(yva, hgb.predict(Xva))), 4),
        "real_data": real_hgb,
    })

    # 5 & 6. Single MLP (seed 0) and ElectroSim v2.0 3-MLP Ensemble (loaded from frozen JSON weights)
    w_v2, v2_models = load_json_ensemble(ML_DIR / "data/model-weights-v2.0.json")
    T_opt = float(w_v2.get("temperature", 1.0))

    single_fn = lambda X: predict_json_ensemble([v2_models[0]], X, temperature=1.0)
    p0 = single_fn(Xte)
    acc0 = float(accuracy_score(yte, p0.argmax(1)))
    f10 = float(f1_score(yte, p0.argmax(1), average="macro"))
    lo, hi = wilson_ci(int((p0.argmax(1) == yte).sum()), len(yte))
    real_m0 = eval_real_sets(single_fn, classes)
    results.append({
        "model": "Single MLP (256→128, seed 0)",
        "test_acc": round(acc0, 4), "test_wilson_95": [round(lo, 4), round(hi, 4)],
        "test_macro_f1": round(f10, 4),
        "val_acc": round(float(accuracy_score(yva, single_fn(Xva).argmax(1))), 4),
        "real_data": real_m0,
    })

    ens_fn = lambda X: predict_json_ensemble(v2_models, X, temperature=T_opt)
    pe = ens_fn(Xte)
    acce = float(accuracy_score(yte, pe.argmax(1)))
    f1e = float(f1_score(yte, pe.argmax(1), average="macro"))
    lo, hi = wilson_ci(int((pe.argmax(1) == yte).sum()), len(yte))
    real_ens = eval_real_sets(ens_fn, classes)
    results.append({
        "model": "ElectroSim v2.0 (3-MLP ensemble)",
        "test_acc": round(acce, 4), "test_wilson_95": [round(lo, 4), round(hi, 4)],
        "test_macro_f1": round(f1e, 4),
        "val_acc": round(float(accuracy_score(yva, ens_fn(Xva).argmax(1))), 4),
        "real_data": real_ens,
    })

    # Plot comparison bar chart (Simulated test vs ECINN real vs Sheng dev)
    fig, ax = plt.subplots(figsize=(8.6, 4.3))
    names = [r["model"].replace(" (", "\n(") for r in results]
    x = np.arange(len(results))
    w = 0.26
    sim_acc = [r["test_acc"] * 100 for r in results]
    ecinn_acc = [r["real_data"]["ecinn"]["acc"] * 100 for r in results]
    sheng_acc = [r["real_data"]["sheng_dev"]["per_curve_correct"] / r["real_data"]["sheng_dev"]["per_curve_total"] * 100 for r in results]

    b1 = ax.bar(x - w, sim_acc, w, color=BLUE, label="Simulated test (n = 4,000)")
    b2 = ax.bar(x, ecinn_acc, w, color=TEAL, label="ECINN real E-family (n = 18)")
    b3 = ax.bar(x + w, sheng_acc, w, color=ORANGE, label="Sheng real EC dev (n = 30)")
    for bars in (b1, b2, b3):
        for bar in bars:
            h = bar.get_height()
            ax.text(bar.get_x() + bar.get_width() / 2, h + 1.0, f"{h:.0f}%",
                    ha="center", va="bottom", fontsize=7.2, color="#1f2937")
    ax.set_xticks(x)
    ax.set_xticklabels(names, fontsize=8)
    ax.set_ylabel("Accuracy (%)")
    ax.set_ylim(0, 112)
    ax.set_title("Model baselines vs. ElectroSim v2.0 on simulated and experimental CVs",
                 fontsize=10, fontweight="bold", pad=24)
    ax.legend(frameon=False, fontsize=8.2, loc="lower center", bbox_to_anchor=(0.5, 1.01), ncol=3)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    fig.tight_layout()
    fig.savefig(OUT_DIR / "fig_baselines_comparison.svg", bbox_inches="tight")
    fig.savefig(OUT_DIR / "fig_baselines_comparison.png", dpi=300, bbox_inches="tight")
    plt.close(fig)

    out = {
        "results": results,
        "echemnet_note": (
            "EchemNet (Hoar et al., ACS Electrochem. 2025, 1, 52; github.com/ZeroWeight/redox-detecting) "
            "is licensed CC-BY-NC-ND 4.0, uses a distinct 8-class multi-redox schema "
            "(E, ECa, ECb, ECE, ECP, DISP, SR, T) with Faster R-CNN on 1-6 scan rates, "
            "and does not distribute pretrained checkpoints in its GitHub repository. "
            "Direct evaluation awaits pretrained weights from the authors."
        ),
        "elapsed_s": round(time.perf_counter() - t0, 1),
    }
    (OUT_DIR / "baselines.json").write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"Saved {OUT_DIR / 'baselines.json'} in {out['elapsed_s']}s")


if __name__ == "__main__":
    main()
