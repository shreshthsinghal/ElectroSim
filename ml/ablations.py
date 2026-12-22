"""Controlled augmentation ablation study on simulated and real lab CVs.

Tests how each lab-artifact augmentation contributes to real-data robustness
by training matched 2-seed MLP ensembles from the exact same 24,000 clean
simulations (train_v2.npz) with one artifact family removed at a time, plus
clean-only (no artifacts).

Evaluated on:
  1. Clean simulated test set (test_v2 unaugmented, n = 4,000)
  2. Augmented simulated test set (Xtest_v2, n = 4,000)
  3. ECINN real lab E-family CVs (n = 18)
  4. Sheng et al. real lab EC CVs (n = 30, dev set)

Outputs:
  - paper/phase1/ablations.json
  - paper/phase1/fig_ablations.png / .svg
"""
from __future__ import annotations

from concurrent.futures import ProcessPoolExecutor
import json
import os
import time
from multiprocessing import Pool
from pathlib import Path

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")

import matplotlib.pyplot as plt
import numpy as np
from sklearn.metrics import accuracy_score

from features import RT_F_MV, featurize, theta_axis
from train_v2 import eval_real_sets, train_disjoint_mlp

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


def augment_configurable(theta, cur, rng, cfg: dict):
    E = theta * RT_F_MV + rng.uniform(-600, 600)
    i = cur.astype(float).copy()
    imax = np.abs(i).max()
    half = len(i) // 2

    if cfg.get("ir", True) and rng.random() < 0.6:
        rho = rng.uniform(0, 30)
        E = E + rho * i / imax
    if cfg.get("charging", True) and rng.random() < 0.75:
        c = rng.uniform(0, 0.5) * imax
        i[:half] -= c
        i[half:] += c
    if cfg.get("edge_onset", True) and rng.random() < 0.4:
        e_sw = E[half - 1]
        w = rng.uniform(12, 60)
        a = rng.uniform(0.05, 0.6) * imax
        i -= a * np.exp(np.clip((e_sw - E) / w, -50, 0))
    if cfg.get("slope", True) and rng.random() < 0.5:
        i += rng.uniform(-0.06, 0.06) * imax * (E - E.mean()) / 100.0
    if cfg.get("noise", True):
        sigma = rng.uniform(0, 0.03) if rng.random() < 0.8 else rng.uniform(0.03, 0.06)
        i += rng.normal(0, sigma * imax, size=len(i))
    if cfg.get("decimate", True):
        step = int(rng.integers(1, 4))
        E, i = E[::step], i[::step]
    i *= 10 ** rng.uniform(-3, 2)
    if cfg.get("flips", True):
        if rng.random() < 0.35:
            E, i = -E, -i
        if rng.random() < 0.35:
            i = -i
    return E, i


def _featurize_job(args):
    idx, st, sw, cur, n_aug, seed, cfg = args
    rng = np.random.default_rng(seed * 1_000_003 + idx)
    th = theta_axis(st, sw, len(cur))
    out = []
    for _ in range(n_aug):
        E, i = augment_configurable(th, cur, rng, cfg)
        try:
            out.append(featurize(E, i))
        except Exception:
            pass
    return idx, out


def build_features(raw_npz, n_aug: int, seed: int, cfg: dict):
    labels = raw_npz["labels"]
    starts = raw_npz["starts"]
    switches = raw_npz["switches"]
    curves = raw_npz["curves"]
    jobs = [(k, starts[k], switches[k], curves[k], n_aug, seed, cfg) for k in range(len(curves))]
    X, y = [], []
    n_workers = min(8, os.cpu_count() or 2)
    with Pool(n_workers) as pool:
        for idx, feats in pool.imap_unordered(_featurize_job, jobs, chunksize=64):
            for f in feats:
                X.append(f)
                y.append(int(labels[idx]))
    return np.array(X, dtype=np.float32), np.array(y, dtype=np.int64)


def _train_ablation_worker(args):
    cname, seed, xtr_path, xva_path = args
    tr = np.load(xtr_path)
    va = np.load(xva_path)
    m, info = train_disjoint_mlp(tr["X"], tr["y"], va["X"], va["y"], seed=seed, max_epochs=150, patience=12)
    return cname, seed, m.coefs_, m.intercepts_, info["best_epoch"], info["best_val_acc"]


def main():
    t0 = time.perf_counter()
    raw_tr = np.load(ML_DIR / "data/train_v2.npz", allow_pickle=True)
    raw_va = np.load(ML_DIR / "data/val_v2.npz", allow_pickle=True)
    raw_te = np.load(ML_DIR / "data/test_v2.npz", allow_pickle=True)
    va = np.load(ML_DIR / "data/Xval_v2.npz")
    te = np.load(ML_DIR / "data/Xtest_v2.npz")
    Xte_aug, yte_aug = te["X"], te["y"]
    classes = [str(c) for c in va["classes"]]

    clean_cfg = {"ir": False, "charging": False, "edge_onset": False, "slope": False,
                 "noise": False, "decimate": False, "flips": False}
    print("Featurizing clean test & validation sets...", flush=True)
    Xte_clean, yte_clean = build_features(raw_te, 1, 309, clean_cfg)
    Xva_clean, yva_clean = build_features(raw_va, 1, 209, clean_cfg)
    abl_dir = ML_DIR / "data" / "abl_cache"
    abl_dir.mkdir(parents=True, exist_ok=True)
    val_clean_path = abl_dir / "val_clean.npz"
    np.savez_compressed(val_clean_path, X=Xva_clean, y=yva_clean)

    conditions = [
        ("Full augmentation", {}),
        ("Clean only (no artifacts)", clean_cfg),
        ("No charging current", {"charging": False}),
        ("No iR drop", {"ir": False}),
        ("No window-edge onset", {"edge_onset": False}),
        ("No sloping background", {"slope": False}),
        ("No random noise", {"noise": False}),
        ("No scan/sign flips", {"flips": False}),
    ]

    # Pre-build cached feature sets for all 8 conditions (~20s total)
    train_jobs = []
    for idx_c, (cname, cfg) in enumerate(conditions):
        if cname == "Full augmentation":
            xtr_path = ML_DIR / "data/Xtrain_v2.npz"
        else:
            xtr_path = abl_dir / f"tr_{idx_c}.npz"
            print(f"Building features for [{cname}]...", flush=True)
            Xtr_c, ytr_c = build_features(raw_tr, 2, 101, cfg)
            np.savez_compressed(xtr_path, X=Xtr_c, y=ytr_c)
        xva_path = val_clean_path if cname == "Clean only (no artifacts)" else (ML_DIR / "data/Xval_v2.npz")
        for s in [0, 1]:
            train_jobs.append((cname, s, str(xtr_path), str(xva_path)))

    # Train all 16 MLPs in parallel (6 workers x single-threaded BLAS)
    print(f"Training {len(train_jobs)} ablation MLPs across 6 workers...", flush=True)
    from train_v2 import NumpyMLP
    trained: dict[str, list] = {cname: [] for cname, _ in conditions}
    with ProcessPoolExecutor(max_workers=6) as ex:
        for cname, seed, coefs, intercepts, bep, vacc in ex.map(_train_ablation_worker, train_jobs):
            trained[cname].append(NumpyMLP(coefs, intercepts))
            print(f"  [{cname}] seed {seed} done (best_ep={bep}, val={vacc*100:.2f}%)", flush=True)

    rows = []
    for cname, _ in conditions:
        ms = trained[cname]
        pred_fn = lambda X, ms=ms: np.mean([m.predict_proba(X) for m in ms], axis=0)

        acc_clean = float(accuracy_score(yte_clean, pred_fn(Xte_clean).argmax(1)))
        acc_aug = float(accuracy_score(yte_aug, pred_fn(Xte_aug).argmax(1)))
        real = eval_real_sets(pred_fn, classes)
        ecinn_acc = real["ecinn"]["acc"]
        sheng_acc = real["sheng_dev"]["per_curve_correct"] / real["sheng_dev"]["per_curve_total"]
        print(f"  {cname:<28}: clean={acc_clean*100:.1f}%  aug={acc_aug*100:.1f}%  "
              f"ECINN={real['ecinn']['correct']}/18 ({ecinn_acc*100:.1f}%)  "
              f"Sheng={real['sheng_dev']['per_curve_correct']}/30 ({sheng_acc*100:.1f}%)  "
              f"clearEC={real['sheng_dev']['clear_ec_nich_le_070']}", flush=True)
        rows.append({
            "condition": cname,
            "clean_test_acc": round(acc_clean, 4),
            "aug_test_acc": round(acc_aug, 4),
            "ecinn_correct": real["ecinn"]["correct"],
            "ecinn_acc": round(ecinn_acc, 4),
            "sheng_correct": real["sheng_dev"]["per_curve_correct"],
            "sheng_acc": round(sheng_acc, 4),
            "sheng_clear_ec": real["sheng_dev"]["clear_ec_nich_le_070"],
            "sheng_per_set": real["sheng_dev"]["per_set_match"],
        })

    # Plot ablation bar chart
    fig, ax = plt.subplots(figsize=(8.8, 4.4))
    y_pos = np.arange(len(rows))
    h = 0.25
    ax.barh(y_pos - h, [r["aug_test_acc"] * 100 for r in rows], h, color=BLUE, label="Augmented sim test (n=4,000)")
    ax.barh(y_pos, [r["ecinn_acc"] * 100 for r in rows], h, color=TEAL, label="ECINN real E-family (n=18)")
    ax.barh(y_pos + h, [r["sheng_acc"] * 100 for r in rows], h, color=ORANGE, label="Sheng real EC dev (n=30)")
    ax.set_yticks(y_pos)
    ax.set_yticklabels([r["condition"] for r in rows], fontsize=8.5)
    ax.invert_yaxis()
    ax.set_xlabel("Accuracy (%)")
    ax.set_xlim(0, 108)
    ax.set_title("Augmentation ablation: impact of laboratory artifacts on simulated and real CVs",
                 fontsize=10, fontweight="bold", pad=24)
    ax.legend(frameon=False, fontsize=8.2, loc="lower center", bbox_to_anchor=(0.5, 1.01), ncol=3)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    fig.tight_layout()
    fig.savefig(OUT_DIR / "fig_ablations.svg", bbox_inches="tight")
    fig.savefig(OUT_DIR / "fig_ablations.png", dpi=300, bbox_inches="tight")
    plt.close(fig)

    out = {"ablations": rows, "elapsed_s": round(time.perf_counter() - t0, 1)}
    (OUT_DIR / "ablations.json").write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"\nSaved {OUT_DIR / 'ablations.json'} in {out['elapsed_s']}s")


if __name__ == "__main__":
    main()
