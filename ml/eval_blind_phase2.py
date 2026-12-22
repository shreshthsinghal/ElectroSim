"""ONE-SHOT BLIND EVALUATION SCRIPT FOR PHASE 2 EXTERNAL EXPERIMENTAL BENCHMARK.

PRE-REGISTRATION PROTOCOL:
  1. Verifies frozen `src/lib/mechanism/model-weights.json` SHA-256 matches the
     Zenodo v2.0.0 pre-registered release (10.5281/zenodo.25526099):
       A2FEEF1BBD4A016DC78E0AFA304694EB7092700210C73017BF40410C1A160485
  2. Verifies `paper/phase2/blind_manifest.json` exists and logs its SHA-256.
  3. Runs frozen `es-mech-v2.0` ONCE on every curve in `blind_manifest.json`
     without modifying weights, temperature (T = 0.930637), preprocessing, or
     OOD thresholds (score > 1.00).
  4. Reports all pre-registered metrics honestly (strict 8-class accuracy,
     E-family accuracy, per-class recall with 95% Wilson CIs, selective accuracy
     at p2 <= 10%, multi-scan pooling, TEMPO EC kinetic-transition tracking, and
     real experimental OOD AUROC / TPR / FPR).

Outputs:
  - paper/phase2/blind_results.json
  - paper/phase2/fig_phase2_blind_confusion.png / .svg
  - paper/phase2/fig_phase2_real_ood.png / .svg
  - paper/phase2/fig_phase2_kinetic_transition.png / .svg

DO NOT RUN until `paper/phase2/BLIND_PROTOCOL.md` and `blind_manifest.json`
have been reviewed and approved.
"""
from __future__ import annotations

import hashlib
import json
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from scipy.stats import spearmanr
from sklearn.metrics import f1_score, roc_auc_score, roc_curve

from features import featurize
from phase2_parsers import parse_entry
from real_datasets import wilson_ci
from train_v2 import decode_f32, load_json_ensemble, predict_json_ensemble, score_ood

ML_DIR = Path(__file__).resolve().parent
ROOT = ML_DIR.parent
WEIGHTS_PATH = ROOT / "src" / "lib" / "mechanism" / "model-weights.json"
MANIFEST_PATH = ROOT / "paper" / "phase2" / "blind_manifest.json"
OUT_DIR = ROOT / "paper" / "phase2"

EXPECTED_WEIGHTS_SHA256 = "A2FEEF1BBD4A016DC78E0AFA304694EB7092700210C73017BF40410C1A160485"
PRESENT_TRUE_ORDER = ["Reversible", "Quasi-E", "EC", "EE", "ECE", "EC'"]
E_FAMILY = {"Reversible", "Quasi-E"}

BLUE = "#1d4ed8"
ORANGE = "#c2410c"
TEAL = "#0f766e"
PURPLE = "#6d28d9"
GREY = "#6b7280"
INK = "#1f2937"

plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "font.size": 9.5,
    "svg.fonttype": "none",
})


def load_ood_from_json(w: dict) -> dict:
    raw = w["ood"]
    k = int(raw["nComponents"])
    c = int(raw.get("nClasses", len(w["classes"])))
    mean = decode_f32(raw["mean"])
    n_feat = len(mean)
    return {
        "mode": raw["mode"],
        "nComponents": k,
        "nClasses": c,
        "mean": mean,
        "components": decode_f32(raw["components"]).reshape(k, n_feat),
        "classMeans": decode_f32(raw["classMeans"]).reshape(c, k),
        "classPrec": decode_f32(raw["classPrec"]).reshape(c, k, k),
        "thrRecon": float(raw["thrRecon"]),
        "thrMaha": float(raw["thrMaha"]),
    }


def make_confusion_figure(id_records: list[dict], classes: list[str], out_base: Path):
    row_labels = [c for c in PRESENT_TRUE_ORDER if any(r["true_mechanism"] == c for r in id_records)]
    cm = np.zeros((len(row_labels), len(classes)), dtype=int)
    for r in id_records:
        ri = row_labels.index(r["true_mechanism"])
        ci = classes.index(r["pred_top1"])
        cm[ri, ci] += 1

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12.2, 4.7), gridspec_kw={"width_ratios": [1.45, 1.0]})

    row_sums = cm.sum(axis=1, keepdims=True)
    cm_pct = np.divide(cm, np.maximum(row_sums, 1)) * 100.0
    im = ax1.imshow(cm_pct, cmap="Blues", vmin=0, vmax=100, aspect="auto")
    ax1.set_xticks(range(len(classes)))
    ax1.set_xticklabels(classes, rotation=30, ha="right", fontsize=8.5)
    ax1.set_yticks(range(len(row_labels)))
    ax1.set_yticklabels([f"{lbl} (n={int(row_sums[i, 0])})" for i, lbl in enumerate(row_labels)], fontsize=8.8)
    ax1.set_xlabel("Predicted mechanism (frozen es-mech-v2.0)")
    ax1.set_ylabel("Literature ground truth")
    ax1.set_title("A. Blind external confusion matrix (row % & counts)")
    for i in range(len(row_labels)):
        for j in range(len(classes)):
            cnt = cm[i, j]
            pct = cm_pct[i, j]
            if cnt > 0:
                color = "white" if pct >= 55 else INK
                ax1.text(j, i, f"{pct:.0f}%\n({cnt})", ha="center", va="center", fontsize=7.6, color=color, fontweight="bold" if classes[j] == row_labels[i] else "normal")
    cbar = fig.colorbar(im, ax=ax1, fraction=0.042, pad=0.03)
    cbar.set_label("Row percentage (%)", fontsize=8.5)

    # Panel B: Per-class recall with 95% Wilson CI (strict + E-family overlay for Rev/Quasi-E)
    y_pos = np.arange(len(row_labels))
    recalls, lo_err, hi_err, ns = [], [], [], []
    for lbl in row_labels:
        sub = [r for r in id_records if r["true_mechanism"] == lbl]
        k = sum(1 for r in sub if r["pred_top1"] == lbl)
        n = len(sub)
        lo, hi = wilson_ci(k, n)
        recalls.append(100.0 * k / n)
        lo_err.append(100.0 * (k / n - lo))
        hi_err.append(100.0 * (hi - k / n))
        ns.append((k, n))

    colors = [BLUE if lbl in E_FAMILY else TEAL for lbl in row_labels]
    ax2.barh(y_pos, recalls, color=colors, alpha=0.88, height=0.58)
    ax2.errorbar(recalls, y_pos, xerr=[lo_err, hi_err], fmt="none", ecolor=INK, elinewidth=1.2, capsize=3.5)
    for i, (rec, (k, n)) in enumerate(zip(recalls, ns)):
        ax2.text(min(rec + hi_err[i] + 2.0, 102.0), i, f"{rec:.1f}% ({k}/{n})", va="center", ha="left", fontsize=8.2)
    ax2.set_yticks(y_pos)
    ax2.set_yticklabels(row_labels, fontsize=8.8)
    ax2.invert_yaxis()
    ax2.set_xlim(0, 124)
    ax2.set_xlabel("Strict top-1 recall (%, 95% Wilson CI)")
    ax2.set_title("B. Per-class blind recall (n = {})".format(len(id_records)))
    ax2.grid(axis="x", alpha=0.3)

    fig.tight_layout()
    fig.savefig(f"{out_base}.png", dpi=300)
    fig.savefig(f"{out_base}.svg")
    plt.close(fig)


def make_ood_figure(id_records: list[dict], ood_records: list[dict], out_base: Path):
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.8, 4.5))

    id_scores = np.array([r["ood_score"] for r in id_records], dtype=float)
    cats = ["Capacitive / Blank", "Surface-adsorbed", "Electrodeposition / Stripping"]
    cat_colors = [ORANGE, PURPLE, TEAL]

    # Panel A: Log-scale box + strip plot of OOD scores
    groups = [("In-domain\n(6 mechs)", id_scores, BLUE)]
    for cat, col in zip(cats, cat_colors):
        sc = np.array([r["ood_score"] for r in ood_records if r["ood_category"] == cat], dtype=float)
        if len(sc):
            groups.append((cat.replace(" / ", "\n/ "), sc, col))

    rng = np.random.default_rng(42)
    for i, (lbl, vals, col) in enumerate(groups):
        clip_vals = np.clip(vals, 0.02, 50.0)
        jitter = rng.uniform(-0.16, 0.16, size=len(clip_vals))
        ax1.scatter(np.full_like(clip_vals, i) + jitter, clip_vals, s=16, alpha=0.55, color=col, edgecolors="none")
        med = float(np.median(clip_vals))
        q25, q75 = float(np.percentile(clip_vals, 25)), float(np.percentile(clip_vals, 75))
        ax1.plot([i - 0.24, i + 0.24], [med, med], color=INK, lw=2.2, zorder=5)
        ax1.plot([i, i], [q25, q75], color=INK, lw=1.4, zorder=4)
    ax1.axhline(1.0, color="#b91c1c", ls="--", lw=1.3, label="Frozen threshold (score = 1.00)")
    ax1.set_yscale("log")
    ax1.set_xticks(range(len(groups)))
    ax1.set_xticklabels([f"{g[0]}\n(n={len(g[1])})" for g in groups], fontsize=8.2)
    ax1.set_ylabel("OOD score (log scale; > 1.00 flagged)")
    ax1.set_title("A. Real experimental OOD scores (frozen v2.0)")
    ax1.legend(loc="upper left", fontsize=8.0, frameon=True)
    ax1.grid(axis="y", alpha=0.3)

    # Panel B: ROC curves (overall + per OOD category)
    all_ood_scores = np.array([r["ood_score"] for r in ood_records], dtype=float)
    y_all = np.concatenate([np.zeros(len(id_scores)), np.ones(len(all_ood_scores))])
    s_all = np.concatenate([id_scores, all_ood_scores])
    fpr, tpr, _ = roc_curve(y_all, s_all)
    auc_all = roc_auc_score(y_all, s_all)
    ax2.plot(fpr, tpr, color=INK, lw=2.2, label=f"All real OOD (n={len(all_ood_scores)}, AUROC={auc_all:.3f})")

    for cat, col in zip(cats, cat_colors):
        sc = np.array([r["ood_score"] for r in ood_records if r["ood_category"] == cat], dtype=float)
        if len(sc):
            yc = np.concatenate([np.zeros(len(id_scores)), np.ones(len(sc))])
            sc_cat = np.concatenate([id_scores, sc])
            fc, tc, _ = roc_curve(yc, sc_cat)
            ac = roc_auc_score(yc, sc_cat)
            tpr_at_1 = float(np.mean(sc > 1.0)) * 100.0
            ax2.plot(fc, tc, color=col, lw=1.5, ls="-", label=f"{cat} (AUROC={ac:.3f}, TPR@1={tpr_at_1:.0f}%)")

    ax2.plot([0, 1], [0, 1], color=GREY, ls=":", lw=1.0)
    ax2.set_xlabel("False Positive Rate on real in-domain CVs")
    ax2.set_ylabel("True Positive Rate on real OOD CVs")
    ax2.set_title("B. Real-vs-Real OOD ROC curves")
    ax2.legend(loc="lower right", fontsize=7.6, frameon=True)
    ax2.grid(True, alpha=0.3)

    fig.tight_layout()
    fig.savefig(f"{out_base}.png", dpi=300)
    fig.savefig(f"{out_base}.svg")
    plt.close(fig)


def make_kinetic_transition_figure(trans_records: list[dict], out_base: Path):
    recs = sorted(trans_records, key=lambda r: float(r["scan_rate_mVs"]))
    v_Vs = np.array([float(r["scan_rate_mVs"]) / 1000.0 for r in recs])
    # Paper-published k_HAT = 8.6 s-1 -> dimensionless K = k_HAT * RT / (F * v)
    K_dim = 8.6 * 0.025693 / v_Vs
    p_ec = np.array([r["probs"]["EC"] * 100.0 for r in recs])
    p_rev = np.array([r["probs"]["Reversible"] * 100.0 for r in recs])
    p_qe = np.array([r["probs"]["Quasi-E"] * 100.0 for r in recs])

    fig, ax = plt.subplots(figsize=(6.8, 4.2))
    ax.semilogx(v_Vs, p_ec, "o-", color=ORANGE, lw=2.0, ms=6, label="Predicted P(EC)")
    ax.semilogx(v_Vs, p_rev, "s--", color=BLUE, lw=1.8, ms=5.5, label="Predicted P(Reversible)")
    ax.semilogx(v_Vs, p_qe, "^:", color=TEAL, lw=1.5, ms=5, label="Predicted P(Quasi-E)")
    ax.axvline(8.6 * 0.025693, color=GREY, ls="--", lw=1.2, label="K = 1 crossover (v = 0.22 V/s)")
    ax.set_xlabel("Scan rate v (V/s)  [log scale]")
    ax.set_ylabel("Frozen es-mech-v2.0 probability (%)")
    ax.set_ylim(-4, 106)
    ax.set_title("[CpN3H]2+ + 1 mM TEMPO (Nat. Commun. 2026, Fig. S21; k_HAT = 8.6 s⁻¹)")
    ax.grid(True, alpha=0.3)
    ax.legend(loc="center right", fontsize=8.2, frameon=True)

    ax_top = ax.twiny()
    ax_top.set_xscale("log")
    ax_top.set_xlim(ax.get_xlim())
    tick_v = [0.05, 0.1, 1.0, 5.0, 15.0]
    ax_top.set_xticks(tick_v)
    ax_top.set_xticklabels([f"{8.6 * 0.025693 / tv:.2g}" for tv in tick_v], fontsize=8.0)
    ax_top.set_xlabel("Dimensionless kinetic parameter K = k_HAT RT / (Fv)", fontsize=8.5)

    fig.tight_layout()
    fig.savefig(f"{out_base}.png", dpi=300)
    fig.savefig(f"{out_base}.svg")
    plt.close(fig)


def main():
    # 1. Cryptographic pre-registration verification
    actual_w_sha = hashlib.sha256(WEIGHTS_PATH.read_bytes()).hexdigest().upper()
    if actual_w_sha != EXPECTED_WEIGHTS_SHA256:
        print(f"ABORT: Frozen weights SHA-256 mismatch!\n  Expected: {EXPECTED_WEIGHTS_SHA256}\n  Actual:   {actual_w_sha}")
        sys.exit(1)

    manifest_bytes = MANIFEST_PATH.read_bytes()
    manifest_sha = hashlib.sha256(manifest_bytes).hexdigest().upper()
    manifest = json.loads(manifest_bytes.decode("utf-8"))
    entries = manifest["entries"]

    print(f"=== PHASE 2 ONE-SHOT BLIND EVALUATION ===")
    print(f"Frozen weights SHA-256:  {actual_w_sha} [VERIFIED]")
    print(f"Locked manifest SHA-256: {manifest_sha}")
    print(f"Total entries to score:  {len(entries)}")

    # 2. Load frozen es-mech-v2.0 ensemble + temperature + OOD detector
    w_json, models = load_json_ensemble(WEIGHTS_PATH)
    classes = list(w_json["classes"])
    temperature = float(w_json.get("temperature", 1.0))
    ood_model = load_ood_from_json(w_json)
    print(f"Loaded {w_json['version']} | T={temperature:.6f} | OOD={ood_model['mode']} (k={ood_model['nComponents']})")

    # 3. Featurize & score every entry ONCE
    records = []
    feats_list = []
    for e in entries:
        E_mV, I = parse_entry(e)
        x = featurize(E_mV, I)
        feats_list.append(x)
    X_all = np.asarray(feats_list, dtype=np.float32)

    probs_all = predict_json_ensemble(models, X_all, temperature=temperature)
    ood_comb, ood_recon, ood_maha = score_ood(ood_model, X_all)

    for idx, e in enumerate(entries):
        p = probs_all[idx]
        order = np.argsort(-p)
        top1_i, top2_i = int(order[0]), int(order[1])
        p1, p2 = float(p[top1_i]), float(p[top2_i])
        rec = {
            "id": e["id"],
            "split": e["split"],
            "dataset": e["dataset"],
            "potentiostat": e["potentiostat"],
            "chemical_system": e["chemical_system"],
            "condition": e["condition"],
            "scan_rate_mVs": e["scan_rate_mVs"],
            "series_id": e["series_id"],
            "true_mechanism": e["true_mechanism"],
            "ood_category": e["ood_category"],
            "pred_top1": classes[top1_i],
            "p_top1": round(p1, 6),
            "pred_top2": classes[top2_i],
            "p_top2": round(p2, 6),
            "is_close_call": bool(p2 > 0.10),
            "ood_score": round(float(ood_comb[idx]), 5),
            "ood_recon": round(float(ood_recon[idx]), 6),
            "ood_maha": round(float(ood_maha[idx]), 4),
            "ood_flagged": bool(ood_comb[idx] > 1.0),
            "probs": {classes[j]: round(float(p[j]), 6) for j in range(len(classes))},
        }
        records.append(rec)

    # 4. Aggregate pre-registered metrics
    id_recs = [r for r in records if r["split"] == "in_domain"]
    ood_recs = [r for r in records if r["split"] == "ood"]
    trans_recs = [r for r in records if r["series_id"] == "nc79096_CpN3_TEMPO_EC_transition"]

    # 4a. In-domain overall & E-family accuracy
    n_id = len(id_recs)
    k_strict = sum(1 for r in id_recs if r["pred_top1"] == r["true_mechanism"])
    k_efam = sum(
        1 for r in id_recs
        if (r["pred_top1"] == r["true_mechanism"])
        or (r["true_mechanism"] in E_FAMILY and r["pred_top1"] in E_FAMILY)
    )
    k_top2 = sum(1 for r in id_recs if r["true_mechanism"] in (r["pred_top1"], r["pred_top2"]))
    k_id_ood_fp = sum(1 for r in id_recs if r["ood_flagged"])

    y_true_id = [r["true_mechanism"] for r in id_recs]
    y_pred_id = [r["pred_top1"] for r in id_recs]
    present_lbls = [c for c in PRESENT_TRUE_ORDER if c in set(y_true_id)]
    macro_f1 = float(f1_score(y_true_id, y_pred_id, labels=present_lbls, average="macro", zero_division=0))

    # Selective classification (p2 <= 0.10)
    unflagged = [r for r in id_recs if not r["is_close_call"]]
    flagged = [r for r in id_recs if r["is_close_call"]]
    k_unfl_strict = sum(1 for r in unflagged if r["pred_top1"] == r["true_mechanism"])
    k_unfl_efam = sum(
        1 for r in unflagged
        if (r["pred_top1"] == r["true_mechanism"])
        or (r["true_mechanism"] in E_FAMILY and r["pred_top1"] in E_FAMILY)
    )
    k_fl_strict = sum(1 for r in flagged if r["pred_top1"] == r["true_mechanism"])

    # Per-class metrics
    per_class = {}
    for lbl in present_lbls:
        sub = [r for r in id_recs if r["true_mechanism"] == lbl]
        ks = sum(1 for r in sub if r["pred_top1"] == lbl)
        ke = sum(1 for r in sub if (r["pred_top1"] == lbl) or (lbl in E_FAMILY and r["pred_top1"] in E_FAMILY))
        ko = sum(1 for r in sub if r["ood_flagged"])
        lo, hi = wilson_ci(ks, len(sub))
        per_class[lbl] = {
            "n": len(sub),
            "strict_correct": ks,
            "strict_recall": round(ks / len(sub), 4),
            "wilson_95": [round(lo, 4), round(hi, 4)],
            "efam_correct": ke,
            "efam_recall": round(ke / len(sub), 4),
            "ood_flagged": ko,
            "pred_distribution": dict(Counter(r["pred_top1"] for r in sub)),
        }

    # Per-dataset & per-potentiostat breakdown (in-domain)
    per_dataset = {}
    for ds in sorted(set(r["dataset"] for r in id_recs)):
        sub = [r for r in id_recs if r["dataset"] == ds]
        ks = sum(1 for r in sub if r["pred_top1"] == r["true_mechanism"])
        ke = sum(1 for r in sub if (r["pred_top1"] == r["true_mechanism"]) or (r["true_mechanism"] in E_FAMILY and r["pred_top1"] in E_FAMILY))
        per_dataset[ds] = {
            "n": len(sub),
            "strict_correct": ks,
            "strict_acc": round(ks / len(sub), 4),
            "efam_correct": ke,
            "efam_acc": round(ke / len(sub), 4),
            "ood_flagged": sum(1 for r in sub if r["ood_flagged"]),
        }

    per_potentiostat = {}
    for pot in sorted(set(r["potentiostat"] for r in id_recs)):
        sub = [r for r in id_recs if r["potentiostat"] == pot]
        ks = sum(1 for r in sub if r["pred_top1"] == r["true_mechanism"])
        ke = sum(1 for r in sub if (r["pred_top1"] == r["true_mechanism"]) or (r["true_mechanism"] in E_FAMILY and r["pred_top1"] in E_FAMILY))
        per_potentiostat[pot] = {
            "n": len(sub),
            "strict_correct": ks,
            "strict_acc": round(ks / len(sub), 4),
            "efam_correct": ke,
            "efam_acc": round(ke / len(sub), 4),
        }

    # 4b. Multi-scan series pooling (in-domain series only)
    series_map = defaultdict(list)
    for r in id_recs:
        if r["series_id"] and r["series_id"] != "nc79096_CpN3_TEMPO_EC_transition":
            series_map[r["series_id"]].append(r)
    multiscan_results = {}
    for sid, s_recs in sorted(series_map.items()):
        true_lbl = s_recs[0]["true_mechanism"]
        P = np.array([[r["probs"][c] for c in classes] for r in s_recs], dtype=np.float64)
        p_arith = P.mean(axis=0)
        log_g = np.mean(np.log(np.clip(P, 1e-12, 1.0)), axis=0)
        log_g -= log_g.max()
        p_geom = np.exp(log_g)
        p_geom /= p_geom.sum()
        a_top = classes[int(np.argmax(p_arith))]
        g_top = classes[int(np.argmax(p_geom))]
        single_k = sum(1 for r in s_recs if r["pred_top1"] == true_lbl)
        multiscan_results[sid] = {
            "n_scans": len(s_recs),
            "true_mechanism": true_lbl,
            "single_scan_strict_correct": single_k,
            "arith_pred": a_top,
            "arith_prob": round(float(p_arith.max()), 4),
            "arith_correct": bool(a_top == true_lbl),
            "geom_pred": g_top,
            "geom_prob": round(float(p_geom.max()), 4),
            "geom_correct": bool(g_top == true_lbl),
        }

    # 4c. Kinetic transition tracking (Figure S21 TEMPO EC)
    trans_sorted = sorted(trans_recs, key=lambda r: float(r["scan_rate_mVs"]))
    v_arr = np.array([float(r["scan_rate_mVs"]) / 1000.0 for r in trans_sorted])
    k_arr = 8.6 * 0.025693 / v_arr
    pec_arr = np.array([r["probs"]["EC"] for r in trans_sorted])
    rho_ec, pval_ec = spearmanr(k_arr, pec_arr)
    kinetic_transition = {
        "system": "[CpN3H]2+ (1 mM) + 1 mM TEMPO under N2 (Nat. Commun. 2026, Fig. S21, k_HAT = 8.6 s-1)",
        "spearman_rho_K_vs_PEC": round(float(rho_ec), 4),
        "spearman_p_value": round(float(pval_ec), 6),
        "scans": [
            {
                "id": r["id"],
                "scan_rate_mVs": r["scan_rate_mVs"],
                "K_dimensionless": round(8.6 * 0.025693 / (float(r["scan_rate_mVs"]) / 1000.0), 4),
                "pred_top1": r["pred_top1"],
                "p_EC": r["probs"]["EC"],
                "p_Reversible": r["probs"]["Reversible"],
                "p_QuasiE": r["probs"]["Quasi-E"],
                "ood_score": r["ood_score"],
            }
            for r in trans_sorted
        ],
    }

    # 4d. Real Experimental OOD evaluation
    id_scores = np.array([r["ood_score"] for r in id_recs], dtype=float)
    ood_scores = np.array([r["ood_score"] for r in ood_recs], dtype=float)
    y_bin = np.concatenate([np.zeros(len(id_scores)), np.ones(len(ood_scores))])
    s_bin = np.concatenate([id_scores, ood_scores])
    overall_ood_auroc = float(roc_auc_score(y_bin, s_bin))
    k_ood_tp = int(np.sum(ood_scores > 1.0))

    ood_by_cat = {}
    for cat in sorted(set(r["ood_category"] for r in ood_recs)):
        sub = [r for r in ood_recs if r["ood_category"] == cat]
        sc = np.array([r["ood_score"] for r in sub], dtype=float)
        yc = np.concatenate([np.zeros(len(id_scores)), np.ones(len(sc))])
        sb = np.concatenate([id_scores, sc])
        tp = int(np.sum(sc > 1.0))
        lo, hi = wilson_ci(tp, len(sub))
        ood_by_cat[cat] = {
            "n": len(sub),
            "auroc_vs_real_id": round(float(roc_auc_score(yc, sb)), 4),
            "tpr_at_1": round(tp / len(sub), 4),
            "tp_count": tp,
            "tpr_wilson_95": [round(lo, 4), round(hi, 4)],
            "median_score": round(float(np.median(sc)), 3),
            "iqr_score": [round(float(np.percentile(sc, 25)), 3), round(float(np.percentile(sc, 75)), 3)],
            "raw_unguarded_preds": dict(Counter(r["pred_top1"] for r in sub)),
        }

    # 5. Save results JSON & publication figures
    lo_s, hi_s = wilson_ci(k_strict, n_id)
    lo_e, hi_e = wilson_ci(k_efam, n_id)
    lo_t2, hi_t2 = wilson_ci(k_top2, n_id)
    lo_fp, hi_fp = wilson_ci(k_id_ood_fp, n_id)
    lo_tp, hi_tp = wilson_ci(k_ood_tp, len(ood_recs))

    out_payload = {
        "evaluated_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "frozen_model_version": w_json["version"],
        "frozen_weights_sha256": actual_w_sha,
        "locked_manifest_sha256": manifest_sha,
        "temperature": temperature,
        "in_domain_summary": {
            "n": n_id,
            "strict_8class_correct": k_strict,
            "strict_8class_acc": round(k_strict / n_id, 4),
            "strict_8class_wilson_95": [round(lo_s, 4), round(hi_s, 4)],
            "e_family_correct": k_efam,
            "e_family_acc": round(k_efam / n_id, 4),
            "e_family_wilson_95": [round(lo_e, 4), round(hi_e, 4)],
            "top2_correct": k_top2,
            "top2_acc": round(k_top2 / n_id, 4),
            "top2_wilson_95": [round(lo_t2, 4), round(hi_t2, 4)],
            "macro_f1_present_classes": round(macro_f1, 4),
            "id_ood_false_positives": k_id_ood_fp,
            "id_ood_fpr": round(k_id_ood_fp / n_id, 4),
            "id_ood_fpr_wilson_95": [round(lo_fp, 4), round(hi_fp, 4)],
            "selective_p2_le_0p10": {
                "unflagged_n": len(unflagged),
                "coverage": round(len(unflagged) / n_id, 4),
                "unflagged_strict_acc": round(k_unfl_strict / max(len(unflagged), 1), 4),
                "unflagged_efam_acc": round(k_unfl_efam / max(len(unflagged), 1), 4),
                "flagged_n": len(flagged),
                "flagged_strict_acc": round(k_fl_strict / max(len(flagged), 1), 4),
            },
        },
        "per_class": per_class,
        "per_dataset": per_dataset,
        "per_potentiostat": per_potentiostat,
        "multiscan_series": multiscan_results,
        "kinetic_transition": kinetic_transition,
        "real_ood_summary": {
            "n_real_id": n_id,
            "n_real_ood": len(ood_recs),
            "overall_auroc": round(overall_ood_auroc, 4),
            "overall_tpr_at_1": round(k_ood_tp / len(ood_recs), 4),
            "overall_tp_count": k_ood_tp,
            "overall_tpr_wilson_95": [round(lo_tp, 4), round(hi_tp, 4)],
            "id_median_score": round(float(np.median(id_scores)), 3),
            "id_p95_score": round(float(np.percentile(id_scores, 95)), 3),
            "by_category": ood_by_cat,
        },
        "per_curve_records": records,
    }

    res_path = OUT_DIR / "blind_results.json"
    res_path.write_text(json.dumps(out_payload, indent=2, ensure_ascii=False), encoding="utf-8")

    make_confusion_figure(id_recs, classes, OUT_DIR / "fig_phase2_blind_confusion")
    make_ood_figure(id_recs, ood_recs, OUT_DIR / "fig_phase2_real_ood")
    make_kinetic_transition_figure(trans_recs, OUT_DIR / "fig_phase2_kinetic_transition")

    # 6. Print concise console report
    print("\n================ PHASE 2 BLIND RESULTS SUMMARY ================")
    print(f"In-domain strict 8-class: {k_strict}/{n_id} ({100*k_strict/n_id:.2f}%, 95% CI {100*lo_s:.1f}-{100*hi_s:.1f}%)")
    print(f"In-domain E-family:       {k_efam}/{n_id} ({100*k_efam/n_id:.2f}%, 95% CI {100*lo_e:.1f}-{100*hi_e:.1f}%)")
    print(f"In-domain Top-2:          {k_top2}/{n_id} ({100*k_top2/n_id:.2f}%) | Macro-F1: {macro_f1:.3f}")
    print(f"Selective (p2 <= 10%):    cov={100*len(unflagged)/n_id:.1f}% ({len(unflagged)}/{n_id}), strict={100*k_unfl_strict/max(len(unflagged),1):.1f}%, E-fam={100*k_unfl_efam/max(len(unflagged),1):.1f}%")
    print(f"In-domain OOD FPR (>1.0): {k_id_ood_fp}/{n_id} ({100*k_id_ood_fp/n_id:.2f}%)")
    print("\nPer-class recall:")
    for lbl, st in per_class.items():
        print(f"  {lbl:11s}: {st['strict_correct']:2d}/{st['n']:2d} ({100*st['strict_recall']:5.1f}%) | E-fam={100*st['efam_recall']:5.1f}% | OOD_FP={st['ood_flagged']} | preds={st['pred_distribution']}")
    print("\nMulti-scan series (8 in-domain series):")
    for sid, ms in multiscan_results.items():
        print(f"  {sid:32s} true={ms['true_mechanism']:10s} single={ms['single_scan_strict_correct']}/{ms['n_scans']} arith={ms['arith_pred']}({100*ms['arith_prob']:.0f}%) geom={ms['geom_pred']}({100*ms['geom_prob']:.0f}%)")
    print(f"\nTEMPO EC kinetic transition (Fig. S21): Spearman rho(K, P(EC)) = {rho_ec:.3f} (p={pval_ec:.4g})")
    print(f"\nReal Experimental OOD (n={len(ood_recs)} vs {n_id} real ID): overall AUROC = {overall_ood_auroc:.4f}, TPR@1.0 = {k_ood_tp}/{len(ood_recs)} ({100*k_ood_tp/len(ood_recs):.1f}%)")
    for cat, st in ood_by_cat.items():
        print(f"  {cat:30s}: AUROC={st['auroc_vs_real_id']:.4f} | TPR@1={st['tp_count']}/{st['n']} ({100*st['tpr_at_1']:.1f}%) | med={st['median_score']:.2f}")
    print(f"\nSaved {res_path} and 3 figures in {OUT_DIR}")


if __name__ == "__main__":
    main()
