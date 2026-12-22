"""Train, calibrate, and validate pure-simulator remediation es-mech-v2.1.

STRICT ZERO-REAL-DATA TRAINING GUARANTEE:
  No Phase 2 experimental curves touch training, validation, temperature scaling,
  or OOD fitting. es-mech-v2.1 fixes ONLY the pure-simulator / featurizer issues
  diagnosed in Phase 2A:
    1. Widened EE wave separation prior: d2 ∈ [-26.0, -5.84] RT/F (150–668 mV)
    2. Widened feature grid: [+32, -34] RT/F (133 bins, 269 features)
    3. Pre-wave baseline window padding (up to +32 RT/F across all 8 classes)
    4. Prior-cycle (Cycle >= 2) decaying diffusion-tail augmentation
    5. Odd-length median baseline y0 (rejects single-point turn-on spikes)

Reuses the exact cached PDE simulations from train_v2/val_v2/test_v2 for the
7 unchanged classes (seeds 100/200/300) and re-simulates ONLY the EE class
with widened d2, keeping train/val/test strictly disjoint.

Outputs:
  - ml/data/train_v21.npz, val_v21.npz, test_v21.npz
  - ml/data/Xtrain_v21.npz, Xval_v21.npz, Xtest_v21.npz
  - ml/data/model-weights-v2.1.json
  - paper/phase2/v21_training_report.json
"""
from __future__ import annotations

import hashlib
import json
import os
import pickle
import time
from concurrent.futures import ProcessPoolExecutor
from multiprocessing import Pool
from pathlib import Path

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")

import numpy as np
from scipy.optimize import minimize_scalar
from sklearn.metrics import accuracy_score, confusion_matrix, roc_auc_score

from features import GRID, HALF_BIN, N_FEATURES, RT_F_MV, augment, featurize, theta_axis
from gen import CLASSES, work as gen_work
from real_datasets import wilson_ci
from train_v2 import (
    NumpyMLP,
    apply_temperature,
    b64_f32,
    calibration_stats,
    eval_real_sets,
    fit_ood_detector,
    generate_ood_benchmark,
    load_json_ensemble,
    nll_loss,
    predict_json_ensemble,
    score_ood,
    train_disjoint_mlp,
)

ML_DIR = Path(__file__).resolve().parent
ROOT = ML_DIR.parent
DATA_DIR = ML_DIR / "data"
OUT_DIR = ROOT / "paper" / "phase2"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def build_split_with_wide_ee(old_npz: Path, new_npz: Path, per_class: int, base_seed: int):
    if new_npz.exists():
        print(f"Reusing existing {new_npz.name}", flush=True)
        return
    t0 = time.perf_counter()
    old = np.load(old_npz, allow_pickle=True)
    ee_idx = CLASSES.index("EE")
    keep = old["labels"] != ee_idx

    # Re-simulate ONLY EE with widened d2 ∈ [-26.0, -5.84]
    jobs = [(ee_idx, base_seed * 10_000_000 + ee_idx * 1_000_000 + k) for k in range(per_class)]
    ee_labels, ee_starts, ee_switches, ee_curves, ee_params = [], [], [], [], []
    n_workers = min(8, os.cpu_count() or 2)
    with Pool(n_workers) as pool:
        for ci, st, sw, cur, p in pool.imap_unordered(gen_work, jobs, chunksize=8):
            ee_labels.append(ci)
            ee_starts.append(st)
            ee_switches.append(sw)
            ee_curves.append(cur)
            ee_params.append(repr(p))

    labels = np.concatenate([old["labels"][keep], np.array(ee_labels, dtype=np.int64)])
    starts = np.concatenate([old["starts"][keep], np.array(ee_starts, dtype=np.float32)])
    switches = np.concatenate([old["switches"][keep], np.array(ee_switches, dtype=np.float32)])
    params = np.concatenate([old["params"][keep], np.array(ee_params)])
    kept_curves = list(old["curves"][keep])
    all_curves = kept_curves + ee_curves
    obj = np.empty(len(all_curves), dtype=object)
    obj[:] = all_curves

    np.savez_compressed(
        new_npz, labels=labels, starts=starts, switches=switches,
        curves=obj, params=params, classes=np.array(CLASSES),
    )
    print(f"Built {new_npz.name}: {len(labels)} clean curves (replaced {per_class} EE) in {time.perf_counter()-t0:.1f}s", flush=True)


def _featurize_chunk(args):
    starts, switches, curves, labels, copies, seed = args
    rng = np.random.default_rng(seed)
    X_rows, y_rows = [], []
    for idx in range(len(labels)):
        th = theta_axis(float(starts[idx]), float(switches[idx]), len(curves[idx]))
        cur = curves[idx]
        lbl = int(labels[idx])
        for _ in range(copies):
            for _try in range(4):
                try:
                    E, I = augment(th, cur, rng)
                    x = featurize(E, I)
                    if np.all(np.isfinite(x)):
                        X_rows.append(x)
                        y_rows.append(lbl)
                        break
                except Exception:
                    continue
    return np.asarray(X_rows, dtype=np.float32), np.asarray(y_rows, dtype=np.int64)


def build_feature_matrix(raw_npz: Path, out_npz: Path, copies: int, seed: int):
    if out_npz.exists():
        print(f"Reusing existing {out_npz.name}", flush=True)
        return
    t0 = time.perf_counter()
    raw = np.load(raw_npz, allow_pickle=True)
    n = len(raw["labels"])
    n_workers = min(8, os.cpu_count() or 2)
    bounds = np.linspace(0, n, n_workers + 1, dtype=int)
    jobs = [
        (
            raw["starts"][a:b], raw["switches"][a:b], raw["curves"][a:b],
            raw["labels"][a:b], copies, seed * 100 + k,
        )
        for k, (a, b) in enumerate(zip(bounds[:-1], bounds[1:]))
    ]
    with Pool(n_workers) as pool:
        parts = pool.map(_featurize_chunk, jobs)
    X = np.concatenate([p[0] for p in parts], axis=0)
    y = np.concatenate([p[1] for p in parts], axis=0)
    np.savez_compressed(out_npz, X=X, y=y, classes=raw["classes"])
    print(f"Built {out_npz.name}: X={X.shape} in {time.perf_counter()-t0:.1f}s", flush=True)


def _train_seed_worker(args):
    seed, xtr_path, xva_path, xte_path = args
    tr = np.load(xtr_path)
    va = np.load(xva_path)
    te = np.load(xte_path)
    ts = time.perf_counter()
    m, info = train_disjoint_mlp(tr["X"], tr["y"], va["X"], va["y"], seed=seed)
    pt = m.predict_proba(te["X"])
    tacc = float(accuracy_score(te["y"], pt.argmax(1)))
    lo, hi = wilson_ci(int((pt.argmax(1) == te["y"]).sum()), len(te["y"]))
    info["test_acc"] = round(tacc, 5)
    info["test_wilson_95"] = [round(lo, 4), round(hi, 4)]
    info["train_s"] = round(time.perf_counter() - ts, 1)
    print(f"  [v2.1 seed {seed}] DONE: best_ep={info['best_epoch']} val_acc={info['best_val_acc']*100:.2f}% "
          f"test_acc={tacc*100:.2f}% ({info['train_s']}s)", flush=True)
    return m, info


def main():
    t0 = time.perf_counter()
    print(f"=== BUILDING & TRAINING es-mech-v2.1 (N_FEATURES={N_FEATURES}, GRID=[{GRID[0]}, {GRID[-1]}] x {len(GRID)}) ===", flush=True)

    # 1. Clean PDE splits (reusing 7 unchanged classes + widened EE)
    build_split_with_wide_ee(DATA_DIR / "train_v2.npz", DATA_DIR / "train_v21.npz", 3000, 100)
    build_split_with_wide_ee(DATA_DIR / "val_v2.npz", DATA_DIR / "val_v21.npz", 400, 200)
    build_split_with_wide_ee(DATA_DIR / "test_v2.npz", DATA_DIR / "test_v21.npz", 500, 300)

    # 2. Augmented feature matrices (disjoint RNG seeds 101 / 201 / 301)
    build_feature_matrix(DATA_DIR / "train_v21.npz", DATA_DIR / "Xtrain_v21.npz", copies=2, seed=101)
    build_feature_matrix(DATA_DIR / "val_v21.npz", DATA_DIR / "Xval_v21.npz", copies=1, seed=201)
    build_feature_matrix(DATA_DIR / "test_v21.npz", DATA_DIR / "Xtest_v21.npz", copies=1, seed=301)

    tr = np.load(DATA_DIR / "Xtrain_v21.npz")
    va = np.load(DATA_DIR / "Xval_v21.npz")
    te = np.load(DATA_DIR / "Xtest_v21.npz")
    Xtr, ytr = tr["X"], tr["y"]
    Xva, yva = va["X"], va["y"]
    Xte, yte = te["X"], te["y"]
    classes = [str(c) for c in tr["classes"]]
    print(f"Loaded v2.1 features: train={Xtr.shape}, val={Xva.shape}, test={Xte.shape}", flush=True)

    # 3. Train 3-MLP ensemble in parallel
    jobs = [
        (s, str(DATA_DIR / "Xtrain_v21.npz"), str(DATA_DIR / "Xval_v21.npz"), str(DATA_DIR / "Xtest_v21.npz"))
        for s in [0, 1, 2]
    ]
    with ProcessPoolExecutor(max_workers=3) as ex:
        results = list(ex.map(_train_seed_worker, jobs))
    models = [r[0] for r in results]
    seed_reports = [r[1] for r in results]

    # 4. Temperature scaling on disjoint Xval_v21
    P_val_raw = np.mean([m.predict_proba(Xva) for m in models], axis=0)
    res_opt = minimize_scalar(lambda T: nll_loss(apply_temperature(P_val_raw, T), yva),
                              bounds=(0.2, 5.0), method="bounded")
    T_opt = float(res_opt.x)
    print(f"Optimal temperature on val: T = {T_opt:.6f} (val NLL {nll_loss(P_val_raw, yva):.4f} -> {res_opt.fun:.4f})", flush=True)

    P_te_raw = np.mean([m.predict_proba(Xte) for m in models], axis=0)
    P_te_cal = apply_temperature(P_te_raw, T_opt)
    pred_te = P_te_cal.argmax(1)
    ens_acc = float(accuracy_score(yte, pred_te))
    lo, hi = wilson_ci(int((pred_te == yte).sum()), len(yte))
    cm = confusion_matrix(yte, pred_te)
    per_class = {classes[i]: round(float(cm[i, i] / cm[i].sum()), 4) for i in range(len(classes))}
    cal_raw = calibration_stats(P_te_raw, yte)
    cal_cal = calibration_stats(P_te_cal, yte)
    print(f"Ensemble v2.1 test acc: {ens_acc*100:.2f}% (95% CI {lo*100:.2f}-{hi*100:.2f}%)", flush=True)
    print("Per-class recall:", per_class, flush=True)
    print(f"Calibration: ECE {cal_raw['ece']:.4f} -> {cal_cal['ece']:.4f}, NLL {cal_raw['nll']:.4f} -> {cal_cal['nll']:.4f}", flush=True)

    # 5. Fit & benchmark OOD detector (PCA-24 + class-conditional Mahalanobis)
    ood = fit_ood_detector(Xtr, ytr, Xva, n_components=24, n_classes=len(classes))
    id_scores, _, _ = score_ood(ood, Xte)
    id_fpr = float((id_scores > 1.0).mean())
    print(f"OOD detector (k=24, var={ood['explainedVarianceRatio']*100:.1f}%): ID test FPR@1.0 = {id_fpr*100:.2f}%", flush=True)

    ood_bench = generate_ood_benchmark(n_per_cat=200, seed=900)
    ood_metrics = {}
    all_ood_scores = []
    for cname, Xo in ood_bench.items():
        sc, _, _ = score_ood(ood, Xo)
        all_ood_scores.append(sc)
        auroc = float(roc_auc_score(np.concatenate([np.zeros(len(id_scores)), np.ones(len(sc))]),
                                    np.concatenate([id_scores, sc])))
        tpr = float((sc > 1.0).mean())
        ood_metrics[cname] = {"n": int(len(sc)), "auroc": round(auroc, 4), "tpr_at_thr1": round(tpr, 4)}
        print(f"  Synth OOD [{cname:<28}]: AUROC={auroc:.4f}, TPR@1={tpr*100:.1f}%", flush=True)
    all_ood = np.concatenate(all_ood_scores)
    overall_synth_auroc = float(roc_auc_score(
        np.concatenate([np.zeros(len(id_scores)), np.ones(len(all_ood))]),
        np.concatenate([id_scores, all_ood]),
    ))
    print(f"  Synth OOD OVERALL AUROC = {overall_synth_auroc:.4f}", flush=True)

    # 6. Check Phase 1 public dev sets (ECINN + Sheng dev)
    v21_pred_fn = lambda X: apply_temperature(np.mean([m.predict_proba(X) for m in models], axis=0), T_opt)
    real_dev = eval_real_sets(v21_pred_fn, classes, ood=ood)
    print("v2.1 ECINN:", real_dev["ecinn"]["correct"], "/", real_dev["ecinn"]["total"],
          real_dev["ecinn"]["by_system"], f"(OOD FP: {real_dev['ecinn']['ood_flagged_gt1']})", flush=True)
    print("v2.1 Sheng dev:", real_dev["sheng_dev"]["per_set_match"],
          "clear EC:", real_dev["sheng_dev"]["clear_ec_nich_le_070"],
          "sub-free:", real_dev["sheng_dev"]["substrate_free"],
          f"(OOD FP: {real_dev['sheng_dev']['ood_flagged_gt1']})", flush=True)

    # 7. Export model-weights-v2.1.json
    pickle.dump({"models": models, "classes": classes, "temperature": T_opt, "ood": ood},
                open(DATA_DIR / "ensemble_v21.pkl", "wb"))

    out_weights = {
        "version": "es-mech-v2.1",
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
    w_path = DATA_DIR / "model-weights-v2.1.json"
    w_text = json.dumps(out_weights)
    w_path.write_text(w_text, encoding="utf-8")
    sha256 = hashlib.sha256(w_text.encode("utf-8")).hexdigest().upper()

    # Roundtrip check
    _, m_rt = load_json_ensemble(w_path)
    p_rt = predict_json_ensemble(m_rt, Xte, temperature=T_opt)
    max_rt_diff = float(np.max(np.abs(p_rt - P_te_cal)))
    print(f"Exported {w_path} ({len(w_text)/1e6:.2f} MB), SHA-256={sha256}, roundtrip_diff={max_rt_diff:.2e}", flush=True)

    report = {
        "version": "es-mech-v2.1",
        "weights_sha256": sha256,
        "weights_size_mb": round(len(w_text) / 1e6, 3),
        "n_features": N_FEATURES,
        "grid": {"start": float(GRID[0]), "end": float(GRID[-1]), "n": len(GRID), "halfBin": HALF_BIN},
        "float32_roundtrip_max_diff": max_rt_diff,
        "dataset_sizes": {"train": int(len(Xtr)), "val_disjoint": int(len(Xva)), "test_disjoint": int(len(Xte))},
        "single_models": [{k: v for k, v in r.items() if k != "history"} for r in seed_reports],
        "ensemble_test": {
            "accuracy": round(ens_acc, 5),
            "wilson_95": [round(lo, 4), round(hi, 4)],
            "per_class_recall": per_class,
            "confusion": cm.tolist(),
        },
        "calibration": {"temperature": round(T_opt, 6), "test_raw": cal_raw, "test_calibrated": cal_cal},
        "ood_detection": {
            "n_components": ood["nComponents"],
            "explained_variance_ratio": ood["explainedVarianceRatio"],
            "id_test_fpr_at_thr1": round(id_fpr, 4),
            "overall_synth_auroc": round(overall_synth_auroc, 4),
            "by_category": ood_metrics,
        },
        "real_dev_sets": real_dev,
        "elapsed_s": round(time.perf_counter() - t0, 1),
    }
    (OUT_DIR / "v21_training_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"DONE in {report['elapsed_s']}s -> paper/phase2/v21_training_report.json", flush=True)


if __name__ == "__main__":
    main()
