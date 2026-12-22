"""Train, calibrate, and validate ElectroSim mechanism engine v2.0 (es-mech-v2.0).

Fixes three Phase-0 audit findings:
  1. Gap-closed training distribution: Reversible Λ ∈ [15, 1e4], Quasi-E Λ ∈ [1e-4, 8.0]
  2. Zero-leakage early stopping on strictly disjoint validation simulations (Xval_v2.npz)
  3. Post-hoc temperature scaling calibration + lightweight PCA-based OOD detector

Also evaluates single-network vs ensemble test accuracy (with 95% Wilson CIs),
reliability diagram / ECE / Brier score, accuracy-vs-coverage curve, OOD AUROC
across 5 out-of-scope curve families, and head-to-head v1.1 vs v2.0 comparison
(including the newly closed 1.5 < Λ < 10 regime and real lab development sets).

Outputs:
  - ml/data/ensemble_v2.pkl
  - ml/data/model-weights-v2.0.json
  - paper/phase1/v2_evaluation.json
  - paper/phase1/fig_calibration_coverage.png / .svg
  - paper/phase1/fig_ood_detection.png / .svg
"""
from __future__ import annotations

from concurrent.futures import ProcessPoolExecutor
import base64
import copy
import hashlib
import json
import math
import os
import pickle
import sys
import time
from pathlib import Path

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")

import matplotlib.pyplot as plt
import numpy as np
from scipy.optimize import minimize_scalar
from sklearn.decomposition import PCA
from sklearn.metrics import accuracy_score, confusion_matrix, roc_auc_score

from features import GRID, HALF_BIN, N_FEATURES, RT_F_MV, featurize
from real_datasets import load_ecinn, load_sheng, wilson_ci

ML_DIR = Path(__file__).resolve().parent
ROOT = ML_DIR.parent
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


def b64_f32(arr: np.ndarray) -> str:
    return base64.b64encode(np.ascontiguousarray(arr, dtype="<f4").tobytes()).decode("ascii")


def decode_f32(s: str) -> np.ndarray:
    return np.frombuffer(base64.b64decode(s), dtype="<f4").copy()


def load_json_ensemble(path: Path):
    """Load an exported model-weights.json and run exact float32-weight inference."""
    w = json.loads(path.read_text(encoding="utf-8"))
    models = []
    for m in w["models"]:
        layers = []
        for l in m["layers"]:
            W = decode_f32(l["W"]).reshape(l["in"], l["out"]).astype(np.float64)
            b = decode_f32(l["b"]).astype(np.float64)
            layers.append((W, b))
        models.append(layers)
    return w, models


def predict_json_ensemble(models, X: np.ndarray, temperature: float = 1.0) -> np.ndarray:
    X64 = np.asarray(X, dtype=np.float64)
    avg = np.zeros((len(X64), models[0][-1][1].shape[0]), dtype=np.float64)
    for layers in models:
        h = X64
        for li, (W, b) in enumerate(layers):
            z = h @ W + b
            if li < len(layers) - 1:
                h = np.maximum(0.0, z)
            else:
                z = z - z.max(axis=1, keepdims=True)
                ez = np.exp(z)
                p = ez / ez.sum(axis=1, keepdims=True)
                avg += p / len(models)
    if abs(temperature - 1.0) > 1e-9:
        logp = np.log(np.clip(avg, 1e-12, 1.0)) / float(temperature)
        logp -= logp.max(axis=1, keepdims=True)
        e = np.exp(logp)
        avg = e / e.sum(axis=1, keepdims=True)
    return avg


def apply_temperature(probs: np.ndarray, T: float) -> np.ndarray:
    logp = np.log(np.clip(probs, 1e-12, 1.0)) / float(T)
    logp -= logp.max(axis=1, keepdims=True)
    e = np.exp(logp)
    return e / e.sum(axis=1, keepdims=True)


def nll_loss(probs: np.ndarray, y: np.ndarray) -> float:
    p_true = np.clip(probs[np.arange(len(y)), y], 1e-12, 1.0)
    return float(-np.mean(np.log(p_true)))


def brier_score(probs: np.ndarray, y: np.ndarray) -> float:
    oh = np.zeros_like(probs)
    oh[np.arange(len(y)), y] = 1.0
    return float(np.mean(np.sum((probs - oh) ** 2, axis=1)))


def calibration_stats(probs: np.ndarray, y: np.ndarray, n_bins: int = 15):
    conf = probs.max(axis=1)
    pred = probs.argmax(axis=1)
    acc = (pred == y).astype(float)
    edges = np.linspace(0.0, 1.0, n_bins + 1)
    bins = []
    ece = 0.0
    mce = 0.0
    n = len(y)
    for lo, hi in zip(edges[:-1], edges[1:]):
        mask = (conf >= lo) & (conf <= hi if hi == 1.0 else conf < hi)
        cnt = int(mask.sum())
        if cnt == 0:
            bins.append({"lo": float(lo), "hi": float(hi), "count": 0, "conf": None, "acc": None})
            continue
        c_mean = float(conf[mask].mean())
        a_mean = float(acc[mask].mean())
        gap = abs(a_mean - c_mean)
        ece += (cnt / n) * gap
        mce = max(mce, gap)
        bins.append({"lo": float(lo), "hi": float(hi), "count": cnt, "conf": round(c_mean, 4), "acc": round(a_mean, 4)})
    return {
        "ece": round(float(ece), 5),
        "mce": round(float(mce), 5),
        "nll": round(nll_loss(probs, y), 5),
        "brier": round(brier_score(probs, y), 5),
        "bins": bins,
    }


class NumpyMLP:
    """Fast BLAS-backed ReLU MLP with sklearn-compatible coefs_/intercepts_/predict_proba."""

    def __init__(self, coefs: list[np.ndarray], intercepts: list[np.ndarray]):
        self.coefs_ = coefs
        self.intercepts_ = intercepts

    def predict_proba(self, X: np.ndarray) -> np.ndarray:
        h = np.asarray(X, dtype=np.float64)
        for li, (W, b) in enumerate(zip(self.coefs_, self.intercepts_)):
            z = h @ W + b
            if li < len(self.coefs_) - 1:
                h = np.maximum(0.0, z)
            else:
                z -= z.max(axis=1, keepdims=True)
                e = np.exp(z)
                return e / e.sum(axis=1, keepdims=True)
        raise RuntimeError("unreachable")

    def predict(self, X: np.ndarray) -> np.ndarray:
        return self.predict_proba(X).argmax(axis=1)


def train_disjoint_mlp(Xtr, ytr, Xval, yval, seed: int, max_epochs: int = 160, patience: int = 15):
    """Train 221->256->128->8 ReLU MLP with Adam (float64) and disjoint-val early stopping."""
    rng = np.random.default_rng(seed)
    X64 = np.ascontiguousarray(Xtr, dtype=np.float64)
    Xv64 = np.ascontiguousarray(Xval, dtype=np.float64)
    y_arr = np.asarray(ytr, dtype=np.int64)
    yv_arr = np.asarray(yval, dtype=np.int64)
    n_samples, n_in = X64.shape
    n_classes = int(max(y_arr.max(), yv_arr.max())) + 1
    dims = [n_in, 256, 128, n_classes]

    # Glorot uniform init matching sklearn MLPClassifier
    Ws = []
    bs = []
    for i in range(len(dims) - 1):
        bound = math.sqrt(6.0 / (dims[i] + dims[i + 1]))
        Ws.append(rng.uniform(-bound, bound, size=(dims[i], dims[i + 1])))
        bs.append(rng.uniform(-bound, bound, size=(dims[i + 1],)))
    params = Ws + bs
    m_adam = [np.zeros_like(p) for p in params]
    v_adam = [np.zeros_like(p) for p in params]

    lr = 1e-3
    alpha = 1e-4
    b1, b2, eps = 0.9, 0.999, 1e-8
    batch_size = 256
    t_step = 0

    best_loss = float("inf")
    best_acc = 0.0
    best_epoch = 0
    best_weights = None
    no_improve = 0
    history = []

    for ep in range(1, max_epochs + 1):
        perm = rng.permutation(n_samples)
        ep_loss = 0.0
        n_batches = 0
        for s in range(0, n_samples, batch_size):
            idx = perm[s : s + batch_size]
            Xb = X64[idx]
            yb = y_arr[idx]
            B = len(yb)
            invB = 1.0 / B
            l2_scale = alpha * invB  # matches sklearn MLPClassifier L2 scaling

            # Forward
            z1 = Xb @ Ws[0] + bs[0]
            h1 = np.maximum(0.0, z1)
            z2 = h1 @ Ws[1] + bs[1]
            h2 = np.maximum(0.0, z2)
            z3 = h2 @ Ws[2] + bs[2]
            z3s = z3 - z3.max(axis=1, keepdims=True)
            ez = np.exp(z3s)
            p = ez / ez.sum(axis=1, keepdims=True)
            ep_loss += float(-np.mean(np.log(np.clip(p[np.arange(B), yb], 1e-12, 1.0))))
            n_batches += 1

            # Backward
            dz3 = p
            dz3[np.arange(B), yb] -= 1.0
            dz3 *= invB
            gW2_out = h2.T @ dz3 + l2_scale * Ws[2]
            gb2_out = dz3.sum(axis=0)

            dz2 = (dz3 @ Ws[2].T) * (z2 > 0)
            gW1_hid = h1.T @ dz2 + l2_scale * Ws[1]
            gb1_hid = dz2.sum(axis=0)

            dz1 = (dz2 @ Ws[1].T) * (z1 > 0)
            gW0_in = Xb.T @ dz1 + l2_scale * Ws[0]
            gb0_in = dz1.sum(axis=0)

            grads = [gW0_in, gW1_hid, gW2_out, gb0_in, gb1_hid, gb2_out]
            t_step += 1
            lr_t = lr * math.sqrt(1.0 - b2 ** t_step) / (1.0 - b1 ** t_step)
            for k, g in enumerate(grads):
                m_adam[k] *= b1
                m_adam[k] += (1.0 - b1) * g
                v_adam[k] *= b2
                v_adam[k] += (1.0 - b2) * (g * g)
                params[k] -= lr_t * m_adam[k] / (np.sqrt(v_adam[k]) + eps)

        model_now = NumpyMLP(Ws, bs)
        pv = model_now.predict_proba(Xv64)
        vloss = nll_loss(pv, yv_arr)
        vacc = float(accuracy_score(yv_arr, pv.argmax(1)))
        history.append((ep, round(ep_loss / max(n_batches, 1), 5), round(vloss, 5), round(vacc, 5)))
        if ep % 10 == 0 or ep == 1:
            print(f"    [seed {seed}] ep {ep:3d}: tr_loss={ep_loss/max(n_batches,1):.4f} "
                  f"val_loss={vloss:.4f} val_acc={vacc*100:.2f}%", flush=True)
        if vloss < best_loss - 1e-4:
            best_loss = vloss
            best_acc = vacc
            best_epoch = ep
            best_weights = ([w.copy() for w in Ws], [b.copy() for b in bs])
            no_improve = 0
        else:
            no_improve += 1
            if no_improve >= patience:
                break

    return NumpyMLP(best_weights[0], best_weights[1]), {
        "seed": seed, "best_epoch": best_epoch, "best_val_loss": round(best_loss, 5),
        "best_val_acc": round(best_acc, 5), "epochs_run": len(history), "history": history,
    }


# ── Out-of-domain (OOD) detector & synthetic OOD benchmark ───────────────────
def fit_ood_detector(Xtr: np.ndarray, ytr: np.ndarray, Xval: np.ndarray,
                     n_components: int = 24, n_classes: int = 8):
    """PCA reconstruction residual + class-conditional Mahalanobis distance in PCA space.

    Thresholds are calibrated strictly on the disjoint validation set Xval at the
    99th percentile (1% nominal in-distribution false-positive rate). All stored
    arrays are quantized to float32 before computing thresholds so Python and
    TypeScript match to machine precision.
    """
    pca = PCA(n_components=n_components, random_state=0).fit(Xtr.astype(np.float64))
    mean = pca.mean_.astype(np.float32)
    comps = pca.components_.astype(np.float32)       # (k, 221)

    Ztr = (Xtr.astype(np.float64) - mean.astype(np.float64)) @ comps.astype(np.float64).T
    cls_means = np.zeros((n_classes, n_components), dtype=np.float32)
    cls_prec = np.zeros((n_classes, n_components, n_components), dtype=np.float32)
    for c in range(n_classes):
        zc = Ztr[ytr == c]
        mu_c = zc.mean(axis=0)
        dz = zc - mu_c
        cov = (dz.T @ dz) / max(len(zc), 1) + 1e-3 * np.eye(n_components)
        cls_means[c] = mu_c.astype(np.float32)
        cls_prec[c] = np.linalg.inv(cov).astype(np.float32)

    def raw_scores(X: np.ndarray):
        xc = X.astype(np.float64) - mean.astype(np.float64)
        V = comps.astype(np.float64)
        proj = xc @ V.T
        recon = proj @ V
        recon_mse = np.mean((xc - recon) ** 2, axis=1)
        cm64 = cls_means.astype(np.float64)
        cp64 = cls_prec.astype(np.float64)
        dists = np.stack(
            [np.sum(((proj - cm64[c]) @ cp64[c]) * (proj - cm64[c]), axis=1) for c in range(n_classes)],
            axis=1,
        )
        maha_min = dists.min(axis=1)
        return recon_mse, maha_min

    r_val, m_val = raw_scores(Xval)
    thr_recon_raw = float(np.quantile(r_val, 0.99))
    thr_maha_raw = float(np.quantile(m_val, 0.99))
    comb_val = np.maximum(r_val / thr_recon_raw, m_val / thr_maha_raw)
    comb_scale = float(np.quantile(comb_val, 0.99))
    return {
        "mode": "pca_class_mahalanobis",
        "nComponents": n_components,
        "nClasses": n_classes,
        "explainedVarianceRatio": round(float(pca.explained_variance_ratio_.sum()), 4),
        "mean": mean,
        "components": comps,
        "classMeans": cls_means,
        "classPrec": cls_prec,
        "thrRecon": thr_recon_raw * comb_scale,
        "thrMaha": thr_maha_raw * comb_scale,
    }


def score_ood(ood: dict, X: np.ndarray):
    xc = X.astype(np.float64) - ood["mean"].astype(np.float64)
    V = ood["components"].astype(np.float64)
    proj = xc @ V.T
    recon = proj @ V
    recon_mse = np.mean((xc - recon) ** 2, axis=1)
    cm64 = ood["classMeans"].astype(np.float64)
    cp64 = ood["classPrec"].astype(np.float64)
    dists = np.stack(
        [np.sum(((proj - cm64[c]) @ cp64[c]) * (proj - cm64[c]), axis=1) for c in range(len(cm64))],
        axis=1,
    )
    maha_min = dists.min(axis=1)
    combined = np.maximum(recon_mse / ood["thrRecon"], maha_min / ood["thrMaha"])
    return combined, recon_mse, maha_min


def generate_ood_benchmark(n_per_cat: int = 200, seed: int = 900):
    """Generate 5 deliberately out-of-scope CV families (never seen during training)."""
    rng = np.random.default_rng(seed)
    out = {}

    # 1. Blank electrolyte / pure capacitive box wave + noise
    feats = []
    for _ in range(n_per_cat):
        E_fwd = np.linspace(300, -300, 250)
        E_rev = np.linspace(-300, 300, 250)
        E = np.concatenate([E_fwd, E_rev])
        tau = rng.uniform(5, 40)
        c0 = rng.uniform(1.0, 20.0)
        I_fwd = -c0 * (1.0 - np.exp(-np.arange(250) / tau))
        I_rev = +c0 * (1.0 - np.exp(-np.arange(250) / tau))
        I = np.concatenate([I_fwd, I_rev]) + rng.normal(0, rng.uniform(0.02, 0.15) * c0, len(E))
        I += rng.uniform(-0.15, 0.15) * c0 * (E / 300.0)
        try:
            feats.append(featurize(E, I))
        except Exception:
            pass
    out["Blank / capacitive only"] = np.array(feats)

    # 2. Surface-adsorbed Laviron waves (sharp symmetric sech^2 peaks, ΔEp ≈ 0, no tail)
    feats = []
    for _ in range(n_per_cat):
        E_fwd = np.linspace(300, -300, 300)
        E_rev = np.linspace(-300, 300, 300)
        E = np.concatenate([E_fwd, E_rev])
        e0 = rng.uniform(-80, 80)
        fwhm_scale = rng.uniform(0.7, 1.3) * 25.693  # Laviron FWHM ≈ 90.6 mV -> sech^2(u/2)
        d_sep = rng.uniform(0, 15)  # near-zero peak separation
        I_fwd = -1.0 / np.cosh((E_fwd - (e0 - d_sep / 2)) / (2 * fwhm_scale)) ** 2
        I_rev = +1.0 / np.cosh((E_rev - (e0 + d_sep / 2)) / (2 * fwhm_scale)) ** 2
        I = np.concatenate([I_fwd, I_rev]) + rng.normal(0, rng.uniform(0.005, 0.03), len(E))
        feats.append(featurize(E, I))
    out["Surface-adsorbed (Laviron)"] = np.array(feats)

    # 3. Three unrelated redox events in one CV window (multi-event out-of-scope)
    feats = []
    from sim import Couple, Mechanism, simulate
    for _ in range(n_per_cat):
        d2 = rng.uniform(-10, -6)
        d3 = d2 - rng.uniform(6, 10)
        mech = Mechanism(
            6, [1.0, 0.0, 1.0, 0.0, 1.0, 0.0],
            [Couple(0, 1, 0.0, 1e3), Couple(2, 3, d2, 1e3), Couple(4, 5, d3, 1e3)],
        )
        th, cur = simulate(mech, 8.0, d3 - 8.0, dtheta=0.06, gamma=1.25)
        E = th * RT_F_MV + rng.uniform(-200, 200)
        I = cur + rng.normal(0, 0.015 * np.abs(cur).max(), len(cur))
        feats.append(featurize(E, I))
    out["Multi-event (3 redox couples)"] = np.array(feats)

    # 4. Pure electronic / random-walk noise (no electrochemical signal)
    feats = []
    for _ in range(n_per_cat):
        E = np.concatenate([np.linspace(400, -400, 250), np.linspace(-400, 400, 250)])
        I = rng.normal(0, 1.0, len(E)) + 0.3 * np.cumsum(rng.normal(0, 0.1, len(E)))
        try:
            feats.append(featurize(E, I))
        except Exception:
            pass
    out["Pure noise / drift"] = np.array(feats)

    # 5. Clipped / overloaded potentiostat trace
    feats = []
    from sim import mech_E
    for _ in range(n_per_cat):
        th, cur = simulate(mech_E(1e3), 10.0, -10.0, dtheta=0.05, gamma=1.2)
        E = th * RT_F_MV
        clip_lvl = rng.uniform(0.25, 0.55) * np.abs(cur).max()
        I = np.clip(cur, -clip_lvl, clip_lvl) + rng.normal(0, 0.01 * clip_lvl, len(cur))
        feats.append(featurize(E, I))
    out["Clipped / saturated trace"] = np.array(feats)

    return out


def eval_real_sets(predict_fn, classes, ood=None):
    """Evaluate a predictor on ECINN (18 CVs) and Sheng et al. (30 CVs, dev set)."""
    ecinn = load_ecinn()
    X_ec = np.array([featurize(r["E_mV"], r["I"]) for r in ecinn])
    P_ec = predict_fn(X_ec)
    ood_ec = score_ood(ood, X_ec)[0] if ood is not None else np.zeros(len(ecinn))
    ec_ok = 0
    by_sys = {}
    ec_rows = []
    for i, r in enumerate(ecinn):
        k = int(P_ec[i].argmax())
        pred = classes[k]
        ok = pred == r["label"]
        ec_ok += int(ok)
        by_sys.setdefault(r["system"], [0, 0])
        by_sys[r["system"]][0] += int(ok)
        by_sys[r["system"]][1] += 1
        ec_rows.append({
            "system": r["system"], "scan_rate": r["scan_rate"], "true": r["label"],
            "pred": pred, "prob": round(float(P_ec[i, k]), 4), "ok": ok,
            "ood_score": round(float(ood_ec[i]), 3),
        })
    ci_lo, ci_hi = wilson_ci(ec_ok, len(ecinn))

    sheng = load_sheng()
    X_sh = np.array([featurize(r["E_mV"], r["I"]) for r in sheng])
    P_sh = predict_fn(X_sh)
    ood_sh = score_ood(ood, X_sh)[0] if ood is not None else np.zeros(len(sheng))
    fam = lambda c: "E" if c in ("Reversible", "Quasi-E") else c
    sh_ok = 0
    sub0_ok, sub0_n = 0, 0
    clear_ec_ok, clear_ec_n = 0, 0
    by_conc = {}
    for i, r in enumerate(sheng):
        k = int(P_sh[i].argmax())
        pred = classes[k]
        ok = fam(pred) == r["set_label"]
        sh_ok += int(ok)
        if r["conc_mM"] == 0:
            sub0_n += 1
            sub0_ok += int(pred == "Reversible")
        if r["nicholson_ratio"] <= 0.70:
            clear_ec_n += 1
            clear_ec_ok += int(pred == "EC")
        by_conc.setdefault(r["conc_mM"], []).append(P_sh[i])

    ec_idx = classes.index("EC")
    rev_idx = classes.index("Reversible")
    qe_idx = classes.index("Quasi-E")
    set_ok = 0
    trend = {}
    set_labels = {0: "E", 5: "E", 10: "E", 15: "EC", 20: "EC"}
    for conc in sorted(by_conc):
        P_avg = np.mean(by_conc[conc], axis=0)
        e_prob = float(P_avg[rev_idx] + P_avg[qe_idx])
        ec_prob = float(P_avg[ec_idx])
        top = "E" if e_prob >= float(P_avg.max()) else classes[int(P_avg.argmax())]
        set_ok += int(top == set_labels[conc])
        trend[str(conc)] = {"ec_prob_pct": round(ec_prob * 100, 1), "e_prob_pct": round(e_prob * 100, 1), "pred": top}

    return {
        "ecinn": {
            "correct": ec_ok, "total": len(ecinn),
            "acc": round(ec_ok / len(ecinn), 4),
            "wilson_95": [round(ci_lo, 4), round(ci_hi, 4)],
            "by_system": {k: f"{v[0]}/{v[1]}" for k, v in by_sys.items()},
            "ood_flagged_gt1": int((ood_ec > 1.0).sum()),
            "max_ood_score": round(float(ood_ec.max()), 3),
            "rows": ec_rows,
        },
        "sheng_dev": {
            "per_curve_correct": sh_ok, "per_curve_total": len(sheng),
            "substrate_free": f"{sub0_ok}/{sub0_n}",
            "clear_ec_nich_le_070": f"{clear_ec_ok}/{clear_ec_n}",
            "per_set_match": f"{set_ok}/5",
            "ec_prob_trend": trend,
            "ood_flagged_gt1": int((ood_sh > 1.0).sum()),
            "max_ood_score": round(float(ood_sh.max()), 3),
        },
    }


def plot_calibration_and_coverage(cal_raw, cal_scaled, P_cal, yt, T_opt):
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(9.2, 4.0))

    # (a) Reliability diagram before & after temperature scaling
    ax1.plot([0, 1], [0, 1], "--", color=GREY, lw=1.2, label="Perfect calibration")
    for cal, col, lbl, mkr in [
        (cal_raw, ORANGE, f"Uncalibrated (ECE = {cal_raw['ece']:.4f})", "s--"),
        (cal_scaled, BLUE, f"Temp-scaled T={T_opt:.2f} (ECE = {cal_scaled['ece']:.4f})", "o-"),
    ]:
        xs = [b["conf"] for b in cal["bins"] if b["count"] >= 5]
        ys = [b["acc"] for b in cal["bins"] if b["count"] >= 5]
        ax1.plot(xs, ys, mkr, color=col, ms=4.5, lw=1.5, label=lbl)
    ax1.set_xlabel("Predicted probability (top class)")
    ax1.set_ylabel("Empirical accuracy")
    ax1.set_title("(a) Reliability diagram (held-out test set)", fontsize=10, fontweight="bold")
    ax1.set_xlim(0.25, 1.02)
    ax1.set_ylim(0.25, 1.02)
    ax1.legend(frameon=False, fontsize=8, loc="lower right")
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)

    # (b) Accuracy vs coverage across confidence / close-call thresholds
    conf = P_cal.max(axis=1)
    sorted_p = np.sort(P_cal, axis=1)
    runner_up = sorted_p[:, -2]
    correct = (P_cal.argmax(axis=1) == yt)

    # Sweep top-1 confidence threshold
    taus = np.linspace(0.40, 0.99, 60)
    covs, accs = [], []
    for tau in taus:
        m = conf >= tau
        if m.sum() >= 20:
            covs.append(float(m.mean()) * 100.0)
            accs.append(float(correct[m].mean()) * 100.0)
    ax2.plot(covs, accs, "-", color=BLUE, lw=2.0, label="Threshold on top-1 probability")

    # Mark operational close-call rule (runner-up ≤ 10%)
    op_mask = runner_up <= 0.10
    op_cov = float(op_mask.mean()) * 100.0
    op_acc = float(correct[op_mask].mean()) * 100.0
    ax2.scatter([op_cov], [op_acc], color=ORANGE, s=55, zorder=5,
                label=f"Close-call rule (p₂ ≤ 10%): {op_acc:.1f}% @ {op_cov:.1f}% cov.")
    ax2.set_xlabel("Coverage (% of test CVs accepted without close-call flag)")
    ax2.set_ylabel("Accuracy on accepted CVs (%)")
    ax2.set_title("(b) Accuracy vs. coverage (selective classification)", fontsize=10, fontweight="bold")
    ax2.legend(frameon=False, fontsize=8, loc="lower left")
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)

    fig.tight_layout()
    fig.savefig(OUT_DIR / "fig_calibration_coverage.svg", bbox_inches="tight")
    fig.savefig(OUT_DIR / "fig_calibration_coverage.png", dpi=300, bbox_inches="tight")
    plt.close(fig)
    return {"op_rule_p2_le_010_coverage": round(op_cov / 100.0, 4),
            "op_rule_p2_le_010_accuracy": round(op_acc / 100.0, 4),
            "flagged_accuracy": round(float(correct[~op_mask].mean()), 4) if (~op_mask).sum() > 0 else None}


def plot_ood(id_scores, ood_cat_scores):
    fig, ax = plt.subplots(figsize=(8.8, 4.0))
    short_map = {
        "Blank / capacitive only": "Blank /\ncapacitive",
        "Surface-adsorbed (Laviron)": "Surface-adsorbed\n(Laviron)",
        "Multi-event (3 redox couples)": "Multi-event\n(3 couples)",
        "Pure noise / drift": "Pure noise /\ndrift",
        "Clipped / saturated trace": "Clipped /\nsaturated",
    }
    labels = ["In-dist test\n(8 mechs)"] + [short_map.get(k, k) for k in ood_cat_scores.keys()]
    data = [np.log10(np.clip(id_scores, 1e-3, 1e4))] + [
        np.log10(np.clip(v, 1e-3, 1e4)) for v in ood_cat_scores.values()
    ]
    bp = ax.boxplot(data, tick_labels=labels, patch_artist=True, showfliers=False)
    for i, patch in enumerate(bp["boxes"]):
        patch.set_facecolor("#dbeafe" if i == 0 else "#ffedd5")
        patch.set_edgecolor(BLUE if i == 0 else ORANGE)
    ax.axhline(0.0, color=INK, ls="--", lw=1.2, label="OOD threshold (score = 1.0, 99th pct on val)")
    ax.set_ylabel("log10(OOD score)")
    ax.set_title("Out-of-domain detector separation (PCA residual + class-conditional Mahalanobis)",
                 fontsize=10, fontweight="bold")
    ax.tick_params(axis="x", labelsize=8.5)
    ax.legend(frameon=False, fontsize=8, loc="upper left")
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    fig.tight_layout()
    fig.savefig(OUT_DIR / "fig_ood_detection.svg", bbox_inches="tight")
    fig.savefig(OUT_DIR / "fig_ood_detection.png", dpi=300, bbox_inches="tight")
    plt.close(fig)


def _train_seed_worker(args):
    seed, xtr_path, xva_path, xte_path = args
    tr = np.load(xtr_path); va = np.load(xva_path); te = np.load(xte_path)
    ts = time.perf_counter()
    m, info = train_disjoint_mlp(tr["X"], tr["y"], va["X"], va["y"], seed=seed)
    pt = m.predict_proba(te["X"])
    tacc = float(accuracy_score(te["y"], pt.argmax(1)))
    lo, hi = wilson_ci(int((pt.argmax(1) == te["y"]).sum()), len(te["y"]))
    info["test_acc"] = round(tacc, 5)
    info["test_wilson_95"] = [round(lo, 4), round(hi, 4)]
    info["train_s"] = round(time.perf_counter() - ts, 1)
    print(f"  seed {seed} DONE: best_ep={info['best_epoch']} val_acc={info['best_val_acc']*100:.2f}% "
          f"test_acc={tacc*100:.2f}% ({info['train_s']}s)", flush=True)
    return m, info


def main():
    t0 = time.perf_counter()
    tr = np.load(ML_DIR / "data/Xtrain_v2.npz")
    va = np.load(ML_DIR / "data/Xval_v2.npz")
    te = np.load(ML_DIR / "data/Xtest_v2.npz")
    Xtr, ytr = tr["X"], tr["y"]
    Xva, yva = va["X"], va["y"]
    Xte, yte = te["X"], te["y"]
    classes = [str(c) for c in tr["classes"]]
    print(f"Loaded v2 data: train={Xtr.shape}, val={Xva.shape}, test={Xte.shape}", flush=True)

    # 1. Train 3-MLP ensemble in parallel across 3 cores with strictly disjoint validation
    #    (or reload already-trained weights when invoked with --refit-ood).
    refit_ood = "--refit-ood" in sys.argv
    w_path = ML_DIR / "data/model-weights-v2.0.json"
    if refit_ood and w_path.exists():
        print("Reloading trained v2.0 ensemble weights (--refit-ood)...", flush=True)
        _, json_models = load_json_ensemble(w_path)
        models = [NumpyMLP([W for W, _ in layers], [b for _, b in layers]) for layers in json_models]
        prev_rep = json.loads((OUT_DIR / "v2_evaluation.json").read_text(encoding="utf-8"))
        seed_reports = prev_rep["single_models"]
    else:
        jobs = [(s, str(ML_DIR / "data/Xtrain_v2.npz"), str(ML_DIR / "data/Xval_v2.npz"),
                 str(ML_DIR / "data/Xtest_v2.npz")) for s in [0, 1, 2]]
        with ProcessPoolExecutor(max_workers=3) as ex:
            results = list(ex.map(_train_seed_worker, jobs))
        models = [r[0] for r in results]
        seed_reports = [r[1] for r in results]

    # 2. Temperature scaling on disjoint Xval_v2
    P_val_raw = np.mean([m.predict_proba(Xva) for m in models], axis=0)
    res_opt = minimize_scalar(lambda T: nll_loss(apply_temperature(P_val_raw, T), yva),
                              bounds=(0.2, 5.0), method="bounded")
    T_opt = float(res_opt.x)
    print(f"Optimal temperature on val: T = {T_opt:.4f} "
          f"(val NLL {nll_loss(P_val_raw, yva):.4f} -> {res_opt.fun:.4f})")

    # Evaluate raw & calibrated on held-out test set
    P_te_raw = np.mean([m.predict_proba(Xte) for m in models], axis=0)
    P_te_cal = apply_temperature(P_te_raw, T_opt)
    pred_te = P_te_cal.argmax(1)
    ens_acc = float(accuracy_score(yte, pred_te))
    lo, hi = wilson_ci(int((pred_te == yte).sum()), len(yte))
    cm = confusion_matrix(yte, pred_te)
    per_class = {classes[i]: round(float(cm[i, i] / cm[i].sum()), 4) for i in range(len(classes))}
    print(f"Ensemble v2.0 test acc: {ens_acc*100:.2f}% (95% CI {lo*100:.2f}-{hi*100:.2f}%)")
    print("Per-class recall:", per_class)

    cal_raw = calibration_stats(P_te_raw, yte)
    cal_cal = calibration_stats(P_te_cal, yte)
    print(f"Calibration on test: ECE {cal_raw['ece']:.4f} -> {cal_cal['ece']:.4f}, "
          f"NLL {cal_raw['nll']:.4f} -> {cal_cal['nll']:.4f}, Brier {cal_raw['brier']:.4f} -> {cal_cal['brier']:.4f}")
    cov_stats = plot_calibration_and_coverage(cal_raw, cal_cal, P_te_cal, yte, T_opt)

    # 3. Fit and benchmark OOD detector
    ood = fit_ood_detector(Xtr, ytr, Xva, n_components=24, n_classes=len(classes))
    id_scores, _, _ = score_ood(ood, Xte)
    id_fpr = float((id_scores > 1.0).mean())
    print(f"OOD detector (PCA k=24, var={ood['explainedVarianceRatio']*100:.1f}%): "
          f"ID test FPR@thr=1.0 is {id_fpr*100:.2f}%")

    ood_bench = generate_ood_benchmark(n_per_cat=200, seed=900)
    ood_metrics = {}
    ood_cat_scores = {}
    all_ood_scores = []
    for cname, Xo in ood_bench.items():
        sc, _, _ = score_ood(ood, Xo)
        ood_cat_scores[cname] = sc
        all_ood_scores.append(sc)
        y_bin = np.concatenate([np.zeros(len(id_scores)), np.ones(len(sc))])
        s_bin = np.concatenate([id_scores, sc])
        auroc = float(roc_auc_score(y_bin, s_bin))
        tpr_at_thr = float((sc > 1.0).mean())
        ood_metrics[cname] = {"n": int(len(sc)), "auroc": round(auroc, 4), "tpr_at_thr1": round(tpr_at_thr, 4)}
        print(f"  OOD [{cname:<28}]: AUROC={auroc:.4f}, TPR@thr1={tpr_at_thr*100:.1f}%")
    all_ood = np.concatenate(all_ood_scores)
    overall_auroc = float(roc_auc_score(
        np.concatenate([np.zeros(len(id_scores)), np.ones(len(all_ood))]),
        np.concatenate([id_scores, all_ood]),
    ))
    plot_ood(id_scores, ood_cat_scores)

    # 4. Evaluate v2.0 AND previous v1.1 on real lab sets AND specifically on the closed 1.5<Λ<10 gap
    v2_pred_fn = lambda X: apply_temperature(np.mean([m.predict_proba(X) for m in models], axis=0), T_opt)
    real_v2 = eval_real_sets(v2_pred_fn, classes, ood=ood)
    print("v2.0 Real data (ECINN):", real_v2["ecinn"]["correct"], "/", real_v2["ecinn"]["total"],
          real_v2["ecinn"]["by_system"], f"(OOD flagged: {real_v2['ecinn']['ood_flagged_gt1']})")
    print("v2.0 Real data (Sheng dev):", real_v2["sheng_dev"]["per_set_match"],
          "clear EC:", real_v2["sheng_dev"]["clear_ec_nich_le_070"],
          "sub-free:", real_v2["sheng_dev"]["substrate_free"],
          f"(OOD flagged: {real_v2['sheng_dev']['ood_flagged_gt1']})")

    # Compare with v1.1 (loaded directly from current src/lib/mechanism/model-weights.json if still v1.1)
    v1_path = ROOT / "src" / "lib" / "mechanism" / "model-weights.json"
    v1_comp = None
    if v1_path.exists():
        w1, m1 = load_json_ensemble(v1_path)
        if w1.get("version") == "es-mech-v1.1":
            p1_te = predict_json_ensemble(m1, Xte)
            v1_acc_te = float(accuracy_score(yte, p1_te.argmax(1)))
            # Specifically inspect Quasi-E test curves that fall in the newly closed 1.5 < Λ <= 8.0 gap
            raw_te = np.load(ML_DIR / "data/test_v2.npz", allow_pickle=True)
            gap_idx = []
            for idx_row, src_i in enumerate(te["src"]):
                if yte[idx_row] == classes.index("Quasi-E"):
                    pdict = eval(str(raw_te["params"][int(src_i)]))
                    if 1.5 < pdict["lam"] <= 8.0:
                        gap_idx.append(idx_row)
            gap_idx = np.array(gap_idx)
            v1_gap = float(accuracy_score(yte[gap_idx], p1_te[gap_idx].argmax(1))) if len(gap_idx) else None
            v2_gap = float(accuracy_score(yte[gap_idx], P_te_cal[gap_idx].argmax(1))) if len(gap_idx) else None
            real_v1 = eval_real_sets(lambda X: predict_json_ensemble(m1, X), classes)
            v1_comp = {
                "v1_test_v2_acc": round(v1_acc_te, 4),
                "v2_test_v2_acc": round(ens_acc, 4),
                "gap_1p5_to_8_n": int(len(gap_idx)),
                "v1_gap_acc": round(v1_gap, 4) if v1_gap is not None else None,
                "v2_gap_acc": round(v2_gap, 4) if v2_gap is not None else None,
                "v1_real_ecinn": real_v1["ecinn"]["by_system"],
                "v1_real_ecinn_total": f"{real_v1['ecinn']['correct']}/{real_v1['ecinn']['total']}",
                "v1_real_sheng": real_v1["sheng_dev"],
            }
            print(f"v1.1 vs v2.0 on gap 1.5<Λ<=8 (n={len(gap_idx)}): "
                  f"v1.1={v1_gap*100:.1f}% -> v2.0={v2_gap*100:.1f}%")

    # 5. Export es-mech-v2.0 weights JSON + pickle
    pickle.dump({"models": models, "classes": classes, "temperature": T_opt, "ood": ood},
                open(ML_DIR / "data/ensemble_v2.pkl", "wb"))

    out_weights = {
        "version": "es-mech-v2.0",
        "classes": classes,
        "grid": {"start": float(GRID[0]), "end": float(GRID[-1]), "n": len(GRID), "halfBin": HALF_BIN},
        "rtfMv": RT_F_MV,
        "nFeatures": N_FEATURES,
        "temperature": round(T_opt, 6),
        "ood": {
            "mode": ood["mode"],
            "nComponents": ood["nComponents"],
            "nClasses": ood["nClasses"],
            "explainedVarianceRatio": ood["explainedVarianceRatio"],
            "thrRecon": ood["thrRecon"],
            "thrMaha": ood["thrMaha"],
            "mean": b64_f32(ood["mean"]),
            "components": b64_f32(ood["components"]),
            "classMeans": b64_f32(ood["classMeans"]),
            "classPrec": b64_f32(ood["classPrec"]),
        },
        "models": [
            {"layers": [{"in": int(W.shape[0]), "out": int(W.shape[1]), "W": b64_f32(W), "b": b64_f32(b)}
                        for W, b in zip(m.coefs_, m.intercepts_)]}
            for m in models
        ],
        "syntheticTest": {
            "accuracy": float(ens_acc),
            "n": int(len(yte)),
            "confusion": cm.tolist(),
        },
    }
    w_path = ML_DIR / "data/model-weights-v2.0.json"
    w_text = json.dumps(out_weights)
    w_path.write_text(w_text, encoding="utf-8")
    sha256 = hashlib.sha256(w_text.encode("utf-8")).hexdigest().upper()
    print(f"Exported {w_path} ({len(w_text)/1e6:.2f} MB), SHA-256={sha256}")

    # Verify float32 round-trip fidelity
    _, m_rt = load_json_ensemble(w_path)
    p_rt = predict_json_ensemble(m_rt, Xte, temperature=T_opt)
    max_rt_diff = float(np.max(np.abs(p_rt - P_te_cal)))
    print(f"Float32 JSON round-trip max prob diff: {max_rt_diff:.2e}")

    report = {
        "version": "es-mech-v2.0",
        "weights_sha256": sha256,
        "weights_size_mb": round(len(w_text) / 1e6, 3),
        "float32_roundtrip_max_diff": max_rt_diff,
        "dataset_sizes": {"train": int(len(Xtr)), "val_disjoint": int(len(Xva)), "test_disjoint": int(len(Xte))},
        "single_models": [{k: v for k, v in r.items() if k != "history"} for r in seed_reports],
        "ensemble_test": {
            "accuracy": round(ens_acc, 5),
            "wilson_95": [round(lo, 4), round(hi, 4)],
            "per_class_recall": per_class,
            "confusion": cm.tolist(),
        },
        "calibration": {
            "temperature": round(T_opt, 6),
            "test_raw": cal_raw,
            "test_calibrated": cal_cal,
            "selective_classification": cov_stats,
        },
        "ood_detection": {
            "n_components": ood["nComponents"],
            "explained_variance_ratio": ood["explainedVarianceRatio"],
            "id_test_fpr_at_thr1": round(id_fpr, 4),
            "overall_auroc": round(overall_auroc, 4),
            "by_category": ood_metrics,
        },
        "real_data_v2": real_v2,
        "v1_vs_v2_comparison": v1_comp,
        "elapsed_s": round(time.perf_counter() - t0, 1),
    }
    (OUT_DIR / "v2_evaluation.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Saved {OUT_DIR / 'v2_evaluation.json'} in {report['elapsed_s']}s")


if __name__ == "__main__":
    main()
