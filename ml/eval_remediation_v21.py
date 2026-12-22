"""POST-HOC REMEDIATION VERIFICATION: es-mech-v2.0 (blind) vs es-mech-v2.1 (remediated).

IMPORTANT SCIENTIFIC DISTINCTION:
  - es-mech-v2.0 results on `paper/phase2/blind_manifest.json` (n = 355) are the
    strictly pre-registered BLIND benchmark (`paper/phase2/blind_results.json`).
  - es-mech-v2.1 was trained strictly on synthetic PDE simulations (ZERO real lab
    data) after fixing the two pure-simulator priors diagnosed from Phase 2A
    (wide pre-wave window padding + prior-cycle tail + widened EE d2 ∈ [-26, -5.84]).
  - Evaluating es-mech-v2.1 on Phase 2A's 355-CV set is therefore explicitly labeled
    as POST-HOC REMEDIATION VERIFICATION (NOT blind). True prospective blind
    validation of frozen es-mech-v2.1 is performed separately on Phase 2B.

Outputs:
  - paper/phase2/v21_remediation_results.json
  - paper/phase2/fig_phase2_v20_vs_v21_remediation.png / .svg
"""
from __future__ import annotations

import hashlib
import json
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from scipy.stats import spearmanr
from sklearn.metrics import f1_score, roc_auc_score

from eval_blind_phase2 import E_FAMILY, PRESENT_TRUE_ORDER, load_ood_from_json
from features import featurize
from phase2_parsers import parse_entry
from real_datasets import wilson_ci
from train_v2 import load_json_ensemble, predict_json_ensemble, score_ood

ML_DIR = Path(__file__).resolve().parent
ROOT = ML_DIR.parent
V21_WEIGHTS = ML_DIR / "data" / "model-weights-v2.1.json"
MANIFEST_PATH = ROOT / "paper" / "phase2" / "blind_manifest.json"
V20_RESULTS_PATH = ROOT / "paper" / "phase2" / "blind_results.json"
OUT_DIR = ROOT / "paper" / "phase2"

BLUE = "#1d4ed8"
ORANGE = "#c2410c"
TEAL = "#0f766e"
GREY = "#94a3b8"
INK = "#1f2937"

plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "font.size": 9.5,
    "svg.fonttype": "none",
})


def make_comparison_figure(v20: dict, v21: dict, out_base: Path):
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12.2, 4.6), gridspec_kw={"width_ratios": [1.3, 1.0]})

    # Panel A: Per-class recall v2.0 (blind) vs v2.1 (post-hoc simulator remediation)
    labels = ["Reversible\n(E-fam)", "Quasi-E\n(strict)", "EC\n(strict)", "EE\n(strict)", "ECE\n(rev-C)", "EC'\n({EC',ECEC})"]
    v20_vals = [
        v20["per_class"]["Reversible"]["efam_recall"] * 100.0,
        v20["per_class"]["Quasi-E"]["strict_recall"] * 100.0,
        v20["per_class"]["EC"]["strict_recall"] * 100.0,
        v20["per_class"]["EE"]["strict_recall"] * 100.0,
        v20["per_class"]["ECE"]["strict_recall"] * 100.0,
        (v20["per_class"]["EC'"]["pred_distribution"].get("EC'", 0) + v20["per_class"]["EC'"]["pred_distribution"].get("ECEC", 0)) / v20["per_class"]["EC'"]["n"] * 100.0,
    ]
    v21_vals = [
        v21["per_class"]["Reversible"]["efam_recall"] * 100.0,
        v21["per_class"]["Quasi-E"]["strict_recall"] * 100.0,
        v21["per_class"]["EC"]["strict_recall"] * 100.0,
        v21["per_class"]["EE"]["strict_recall"] * 100.0,
        v21["per_class"]["ECE"]["strict_recall"] * 100.0,
        (v21["per_class"]["EC'"]["pred_distribution"].get("EC'", 0) + v21["per_class"]["EC'"]["pred_distribution"].get("ECEC", 0)) / v21["per_class"]["EC'"]["n"] * 100.0,
    ]
    x = np.arange(len(labels))
    w = 0.36
    ax1.bar(x - w / 2, v20_vals, width=w, color=GREY, label="v2.0 (frozen blind)")
    ax1.bar(x + w / 2, v21_vals, width=w, color=BLUE, label="v2.1 (pure-simulator remediation)")
    for i in range(len(labels)):
        ax1.text(x[i] - w / 2, v20_vals[i] + 1.8, f"{v20_vals[i]:.0f}%", ha="center", va="bottom", fontsize=7.6, color="#475569")
        ax1.text(x[i] + w / 2, v21_vals[i] + 1.8, f"{v21_vals[i]:.0f}%", ha="center", va="bottom", fontsize=7.6, color=BLUE, fontweight="bold")
    ax1.set_xticks(x)
    ax1.set_xticklabels(labels, fontsize=8.3)
    ax1.set_ylim(0, 114)
    ax1.set_ylabel("Recall on Phase 2A external CVs (%)")
    ax1.set_title("A. Before vs. after pure-simulator prior fix (n = 129)")
    ax1.legend(loc="upper right", fontsize=8.0, frameon=True)
    ax1.grid(axis="y", alpha=0.3)

    # Panel B: Headline summary metrics (strict, E-family, spurious CE rate, ID OOD FPR, real OOD AUROC)
    m_lbls = ["Strict 8-cls\nacc", "E-family\nacc", "Spurious CE\nerrors", "In-domain\nOOD FPR", "Real OOD\nAUROC"]
    v20_sp_ce = sum(1 for r in v20["per_curve_records"] if r["split"] == "in_domain" and r["pred_top1"] == "CE") / 129.0 * 100.0
    v21_sp_ce = sum(1 for r in v21["per_curve_records"] if r["split"] == "in_domain" and r["pred_top1"] == "CE") / 129.0 * 100.0
    m20 = [
        v20["in_domain_summary"]["strict_8class_acc"] * 100.0,
        v20["in_domain_summary"]["e_family_acc"] * 100.0,
        v20_sp_ce,
        v20["in_domain_summary"]["id_ood_fpr"] * 100.0,
        v20["real_ood_summary"]["overall_auroc"] * 100.0,
    ]
    m21 = [
        v21["in_domain_summary"]["strict_8class_acc"] * 100.0,
        v21["in_domain_summary"]["e_family_acc"] * 100.0,
        v21_sp_ce,
        v21["in_domain_summary"]["id_ood_fpr"] * 100.0,
        v21["real_ood_summary"]["overall_auroc"] * 100.0,
    ]
    xm = np.arange(len(m_lbls))
    ax2.bar(xm - w / 2, m20, width=w, color=GREY, label="v2.0")
    ax2.bar(xm + w / 2, m21, width=w, color=TEAL, label="v2.1")
    for i in range(len(m_lbls)):
        ax2.text(xm[i] - w / 2, m20[i] + 1.8, f"{m20[i]:.1f}", ha="center", va="bottom", fontsize=7.4, color="#475569")
        ax2.text(xm[i] + w / 2, m21[i] + 1.8, f"{m21[i]:.1f}", ha="center", va="bottom", fontsize=7.4, color=TEAL, fontweight="bold")
    ax2.set_xticks(xm)
    ax2.set_xticklabels(m_lbls, fontsize=8.0)
    ax2.set_ylim(0, 114)
    ax2.set_ylabel("Percentage / AUROC × 100")
    ax2.set_title("B. Headline shift (zero real training data)")
    ax2.legend(loc="upper center", fontsize=8.0, frameon=True)
    ax2.grid(axis="y", alpha=0.3)

    fig.tight_layout()
    fig.savefig(f"{out_base}.png", dpi=300)
    fig.savefig(f"{out_base}.svg")
    plt.close(fig)


def main():
    w_sha = hashlib.sha256(V21_WEIGHTS.read_bytes()).hexdigest().upper()
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    v20_res = json.loads(V20_RESULTS_PATH.read_text(encoding="utf-8"))
    entries = manifest["entries"]

    w_json, models = load_json_ensemble(V21_WEIGHTS)
    classes = list(w_json["classes"])
    T = float(w_json.get("temperature", 1.0))
    ood_model = load_ood_from_json(w_json)
    print(f"=== POST-HOC REMEDIATION CHECK: es-mech-v2.1 (SHA={w_sha[:12]}..., T={T:.5f}) ===")

    X_all = np.asarray([featurize(*parse_entry(e)) for e in entries], dtype=np.float32)
    probs_all = predict_json_ensemble(models, X_all, temperature=T)
    ood_comb, ood_recon, ood_maha = score_ood(ood_model, X_all)

    records = []
    for idx, e in enumerate(entries):
        p = probs_all[idx]
        order = np.argsort(-p)
        t1, t2 = int(order[0]), int(order[1])
        records.append({
            "id": e["id"], "split": e["split"], "dataset": e["dataset"], "potentiostat": e["potentiostat"],
            "scan_rate_mVs": e["scan_rate_mVs"], "series_id": e["series_id"],
            "true_mechanism": e["true_mechanism"], "ood_category": e["ood_category"],
            "pred_top1": classes[t1], "p_top1": round(float(p[t1]), 6),
            "pred_top2": classes[t2], "p_top2": round(float(p[t2]), 6),
            "is_close_call": bool(p[t2] > 0.10),
            "ood_score": round(float(ood_comb[idx]), 5),
            "ood_flagged": bool(ood_comb[idx] > 1.0),
            "probs": {classes[j]: round(float(p[j]), 6) for j in range(len(classes))},
        })

    id_recs = [r for r in records if r["split"] == "in_domain"]
    ood_recs = [r for r in records if r["split"] == "ood"]
    trans_recs = [r for r in records if r["series_id"] == "nc79096_CpN3_TEMPO_EC_transition"]

    n_id = len(id_recs)
    k_s = sum(1 for r in id_recs if r["pred_top1"] == r["true_mechanism"])
    k_e = sum(1 for r in id_recs if r["pred_top1"] == r["true_mechanism"] or (r["true_mechanism"] in E_FAMILY and r["pred_top1"] in E_FAMILY))
    k_t2 = sum(1 for r in id_recs if r["true_mechanism"] in (r["pred_top1"], r["pred_top2"]))
    k_fp = sum(1 for r in id_recs if r["ood_flagged"])
    k_sp_ce = sum(1 for r in id_recs if r["pred_top1"] == "CE")

    y_true = [r["true_mechanism"] for r in id_recs]
    y_pred = [r["pred_top1"] for r in id_recs]
    present = [c for c in PRESENT_TRUE_ORDER if c in set(y_true)]
    mf1 = float(f1_score(y_true, y_pred, labels=present, average="macro", zero_division=0))

    per_class = {}
    for lbl in present:
        sub = [r for r in id_recs if r["true_mechanism"] == lbl]
        ks = sum(1 for r in sub if r["pred_top1"] == lbl)
        ke = sum(1 for r in sub if r["pred_top1"] == lbl or (lbl in E_FAMILY and r["pred_top1"] in E_FAMILY))
        ko = sum(1 for r in sub if r["ood_flagged"])
        lo, hi = wilson_ci(ks, len(sub))
        per_class[lbl] = {
            "n": len(sub), "strict_correct": ks, "strict_recall": round(ks / len(sub), 4),
            "wilson_95": [round(lo, 4), round(hi, 4)], "efam_correct": ke,
            "efam_recall": round(ke / len(sub), 4), "ood_flagged": ko,
            "pred_distribution": dict(Counter(r["pred_top1"] for r in sub)),
        }

    # Multi-scan
    smap = defaultdict(list)
    for r in id_recs:
        if r["series_id"] and r["series_id"] != "nc79096_CpN3_TEMPO_EC_transition":
            smap[r["series_id"]].append(r)
    multiscan = {}
    for sid, sr in sorted(smap.items()):
        tl = sr[0]["true_mechanism"]
        P = np.array([[r["probs"][c] for c in classes] for r in sr], dtype=np.float64)
        pa = P.mean(axis=0)
        lg = np.mean(np.log(np.clip(P, 1e-12, 1.0)), axis=0)
        lg -= lg.max(); pg = np.exp(lg); pg /= pg.sum()
        multiscan[sid] = {
            "n_scans": len(sr), "true_mechanism": tl,
            "single_strict": sum(1 for r in sr if r["pred_top1"] == tl),
            "arith_pred": classes[int(np.argmax(pa))], "arith_prob": round(float(pa.max()), 4),
            "geom_pred": classes[int(np.argmax(pg))], "geom_prob": round(float(pg.max()), 4),
        }

    # Kinetic transition
    ts = sorted(trans_recs, key=lambda r: float(r["scan_rate_mVs"]))
    k_arr = 8.6 * 0.025693 / np.array([float(r["scan_rate_mVs"]) / 1000.0 for r in ts])
    pec_arr = np.array([r["probs"]["EC"] for r in ts])
    rho_ec, pval_ec = spearmanr(k_arr, pec_arr)

    # Real OOD
    id_sc = np.array([r["ood_score"] for r in id_recs])
    ood_sc = np.array([r["ood_score"] for r in ood_recs])
    auc_all = float(roc_auc_score(np.concatenate([np.zeros(len(id_sc)), np.ones(len(ood_sc))]),
                                  np.concatenate([id_sc, ood_sc])))
    tp_all = int(np.sum(ood_sc > 1.0))
    ood_by_cat = {}
    for cat in sorted(set(r["ood_category"] for r in ood_recs)):
        sub = [r for r in ood_recs if r["ood_category"] == cat]
        sc = np.array([r["ood_score"] for r in sub])
        ac = float(roc_auc_score(np.concatenate([np.zeros(len(id_sc)), np.ones(len(sc))]),
                                 np.concatenate([id_sc, sc])))
        tp = int(np.sum(sc > 1.0))
        ood_by_cat[cat] = {"n": len(sub), "auroc": round(ac, 4), "tp": tp, "tpr": round(tp / len(sub), 4), "med": round(float(np.median(sc)), 3)}

    lo_s, hi_s = wilson_ci(k_s, n_id)
    lo_e, hi_e = wilson_ci(k_e, n_id)
    v21_out = {
        "note": "POST-HOC REMEDIATION VERIFICATION on Phase 2A 355-CV benchmark (NOT blind; v2.1 trained strictly on synthetic simulations)",
        "evaluated_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "model_version": "es-mech-v2.1",
        "weights_sha256": w_sha,
        "in_domain_summary": {
            "n": n_id, "strict_8class_correct": k_s, "strict_8class_acc": round(k_s / n_id, 4),
            "strict_8class_wilson_95": [round(lo_s, 4), round(hi_s, 4)],
            "e_family_correct": k_e, "e_family_acc": round(k_e / n_id, 4),
            "e_family_wilson_95": [round(lo_e, 4), round(hi_e, 4)],
            "top2_correct": k_t2, "top2_acc": round(k_t2 / n_id, 4),
            "macro_f1": round(mf1, 4), "spurious_ce_count": k_sp_ce,
            "id_ood_false_positives": k_fp, "id_ood_fpr": round(k_fp / n_id, 4),
        },
        "per_class": per_class,
        "multiscan_series": multiscan,
        "kinetic_transition_spearman_rho": round(float(rho_ec), 4),
        "kinetic_transition_p_value": round(float(pval_ec), 6),
        "real_ood_summary": {
            "overall_auroc": round(auc_all, 4), "tp": tp_all, "n": len(ood_recs),
            "tpr_at_1": round(tp_all / len(ood_recs), 4),
            "id_median": round(float(np.median(id_sc)), 3), "by_category": ood_by_cat,
        },
        "per_curve_records": records,
    }
    (OUT_DIR / "v21_remediation_results.json").write_text(json.dumps(v21_out, indent=2), encoding="utf-8")
    make_comparison_figure(v20_res, v21_out, OUT_DIR / "fig_phase2_v20_vs_v21_remediation")

    print(f"\n=== v2.0 (BLIND) -> v2.1 (REMEDIATED) ON PHASE 2A (n=129 ID, n=220 OOD) ===")
    print(f"Strict 8-class: {v20_res['in_domain_summary']['strict_8class_correct']}/129 ({100*v20_res['in_domain_summary']['strict_8class_acc']:.1f}%) -> {k_s}/129 ({100*k_s/n_id:.1f}%)")
    print(f"E-family acc:   {v20_res['in_domain_summary']['e_family_correct']}/129 ({100*v20_res['in_domain_summary']['e_family_acc']:.1f}%) -> {k_e}/129 ({100*k_e/n_id:.1f}%)")
    print(f"Macro-F1:       {v20_res['in_domain_summary']['macro_f1_present_classes']:.3f} -> {mf1:.3f}")
    print(f"Spurious CE:    25/129 -> {k_sp_ce}/129")
    print(f"ID OOD FPR:     {v20_res['in_domain_summary']['id_ood_false_positives']}/129 -> {k_fp}/129")
    print(f"Real OOD AUROC: {v20_res['real_ood_summary']['overall_auroc']:.4f} -> {auc_all:.4f} (TPR@1={tp_all}/{len(ood_recs)} = {100*tp_all/len(ood_recs):.1f}%)")
    print(f"TEMPO EC rho:   {v20_res['kinetic_transition']['spearman_rho_K_vs_PEC']:.3f} -> {rho_ec:.3f} (p={pval_ec:.4g})")
    print("\nPer-class v2.1:")
    for lbl, st in per_class.items():
        v0 = v20_res["per_class"][lbl]
        print(f"  {lbl:11s}: {v0['strict_correct']:2d}->{st['strict_correct']:2d}/{st['n']:2d} ({100*st['strict_recall']:5.1f}%) | E-fam={100*st['efam_recall']:5.1f}% | OOD_FP={v0['ood_flagged']}->{st['ood_flagged']} | preds={st['pred_distribution']}")
    print("\nMulti-scan v2.1:")
    for sid, ms in multiscan.items():
        print(f"  {sid:32s} true={ms['true_mechanism']:10s} single={ms['single_strict']}/{ms['n_scans']} arith={ms['arith_pred']}({100*ms['arith_prob']:.0f}%) geom={ms['geom_pred']}({100*ms['geom_prob']:.0f}%)")


if __name__ == "__main__":
    main()
