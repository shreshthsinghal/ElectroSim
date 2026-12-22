"""PROSPECTIVE BLIND EVALUATION — PHASE 2B (53 Brand-New 2025 Nature Communications CVs).

STRICT PROSPECTIVE BLINDNESS:
  Neither `es-mech-v2.0` nor `es-mech-v2.1` has EVER seen any curve or paper in
  `paper/phase2/phase2b_manifest.json` (4 Nature Communications 2025 papers:
  pentacyclic flavins, biradical EE catalysts, Cys-DHAQ anthraquinones, and
  conjugated-polyelectrolyte pseudocapacitors — 0% overlap with Phase 1 or Phase 2A).

Verifies exact SHA-256 of:
  - Frozen es-mech-v2.1 (`ml/data/model-weights-v2.1.json`):
      B71768CF74CFACACE96397AFFBA1BA9508236F6644D4F83AD17002BF4C70A39A
  - Frozen es-mech-v2.0 (`src/lib/mechanism/model-weights.json`):
      A2FEEF1BBD4A016DC78E0AFA304694EB7092700210C73017BF40410C1A160485
  - Locked Phase 2B manifest (`paper/phase2/phase2b_manifest.json`):
      93958AA2CEDFB8AA2F668991AE11E3B2C509EDAC1E4C65AD002341D10A91A625

Outputs:
  - paper/phase2/phase2b_blind_results.json
  - paper/phase2/fig_phase2b_prospective_blind.png / .svg
"""
from __future__ import annotations

import hashlib
import json
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from sklearn.metrics import f1_score, roc_auc_score

from eval_blind_phase2 import E_FAMILY, load_ood_from_json
from features import HALF_BIN, RT_F_MV, featurize, pick_cycle
from phase2_parsers import parse_entry
from real_datasets import wilson_ci
from train_v2 import load_json_ensemble, predict_json_ensemble, score_ood

ML_DIR = Path(__file__).resolve().parent
ROOT = ML_DIR.parent
P2B_ROOT = ML_DIR / "realdata" / "phase2b_prospective"
V20_WEIGHTS = ROOT / "src" / "lib" / "mechanism" / "model-weights.json"
V21_WEIGHTS = ML_DIR / "data" / "model-weights-v2.1.json"
MANIFEST_PATH = ROOT / "paper" / "phase2" / "phase2b_manifest.json"
OUT_DIR = ROOT / "paper" / "phase2"

EXPECTED_V20_SHA = "A2FEEF1BBD4A016DC78E0AFA304694EB7092700210C73017BF40410C1A160485"
EXPECTED_V21_SHA = "B71768CF74CFACACE96397AFFBA1BA9508236F6644D4F83AD17002BF4C70A39A"
EXPECTED_MANIFEST_SHA = "93958AA2CEDFB8AA2F668991AE11E3B2C509EDAC1E4C65AD002341D10A91A625"

BLUE = "#1d4ed8"
TEAL = "#0f766e"
ORANGE = "#c2410c"
GREY = "#94a3b8"
INK = "#1f2937"

plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "font.size": 9.5,
    "svg.fonttype": "none",
})


def featurize_v20_exact(E_mV: np.ndarray, I: np.ndarray) -> np.ndarray:
    """Exact frozen v2.0 221-dim featurizer (GRID [30, -24] x 109, y0 = If[0])."""
    grid20 = np.linspace(30.0, -24.0, 109)
    E = np.asarray(E_mV, dtype=float)
    I = np.asarray(I, dtype=float)
    ok = np.isfinite(E) & np.isfinite(I)
    E, I = E[ok], I[ok]
    (fa, fb), rev = pick_cycle(E)
    Ef, If = E[fa:fb].copy(), I[fa:fb].copy()
    Er, Ir = (E[rev[0]:rev[1]].copy(), I[rev[0]:rev[1]].copy()) if rev is not None else (Ef[::-1].copy(), If[::-1].copy())
    if Ef[-1] > Ef[0]:
        Ef, Er, If, Ir = -Ef, -Er, -If, -Ir
    y0 = If[0]
    if (If - y0).max() > -(If - y0).min():
        If, Ir = -If, -Ir
        y0 = If[0]
    yf, yr = If - y0, Ir - y0
    scale = -yf.min()
    yf /= scale
    yr /= scale
    k = int(np.argmax(yf <= -0.5))
    e_anchor = Ef[0] if k == 0 else Ef[k - 1] + ((-0.5 - yf[k - 1]) / (yf[k] - yf[k - 1])) * (Ef[k] - Ef[k - 1])
    uf = (Ef - e_anchor) / RT_F_MV
    ur = (Er - e_anchor) / RT_F_MV

    def _bin(u, y):
        order = np.argsort(u, kind="stable")
        us, ys = u[order], y[order]
        out = np.empty(len(grid20))
        for g, gv in enumerate(grid20):
            lo = np.searchsorted(us, gv - HALF_BIN, side="left")
            hi = np.searchsorted(us, gv + HALF_BIN, side="right")
            out[g] = ys[lo:hi].mean() if hi > lo else np.interp(gv, us, ys)
        return out

    ff, fr = _bin(uf, yf), _bin(ur, yr)
    u_st = float(np.clip(uf[0], grid20[-1], grid20[0])) / 10.0
    u_sw = float(np.clip(uf[-1], grid20[-1], grid20[0])) / 10.0
    return np.concatenate([ff, fr, [u_st, u_sw, 1.0 if rev is not None else 0.0]]).astype(np.float32)


def eval_model(name: str, weights_path: Path, entries: list[dict], raw_curves: list[tuple[np.ndarray, np.ndarray]], feat_fn):
    w_json, models = load_json_ensemble(weights_path)
    classes = list(w_json["classes"])
    T = float(w_json.get("temperature", 1.0))
    ood_m = load_ood_from_json(w_json)
    X = np.asarray([feat_fn(E, I) for E, I in raw_curves], dtype=np.float32)
    P = predict_json_ensemble(models, X, temperature=T)
    ood_sc, _, _ = score_ood(ood_m, X)

    recs = []
    for i, e in enumerate(entries):
        order = np.argsort(-P[i])
        t1, t2 = int(order[0]), int(order[1])
        recs.append({
            "id": e["id"], "split": e["split"], "dataset": e["dataset"],
            "true_mechanism": e["true_mechanism"], "ood_category": e["ood_category"],
            "u_start_RTF": e["integrity"]["u_start_RTF"],
            "pred_top1": classes[t1], "p_top1": round(float(P[i, t1]), 4),
            "pred_top2": classes[t2], "p_top2": round(float(P[i, t2]), 4),
            "ood_score": round(float(ood_sc[i]), 4), "ood_flagged": bool(ood_sc[i] > 1.0),
        })

    id_r = [r for r in recs if r["split"] == "in_domain"]
    ood_r = [r for r in recs if r["split"] == "ood"]
    n_id = len(id_r)
    ks = sum(1 for r in id_r if r["pred_top1"] == r["true_mechanism"])
    ke = sum(1 for r in id_r if r["pred_top1"] == r["true_mechanism"] or (r["true_mechanism"] in E_FAMILY and r["pred_top1"] in E_FAMILY))
    k_fp = sum(1 for r in id_r if r["ood_flagged"])
    k_ce = sum(1 for r in id_r if r["pred_top1"] == "CE")

    lbls = ["Reversible", "Quasi-E", "EC", "EE"]
    mf1 = float(f1_score([r["true_mechanism"] for r in id_r], [r["pred_top1"] for r in id_r], labels=lbls, average="macro", zero_division=0))
    per_cls = {}
    for l in lbls:
        sub = [r for r in id_r if r["true_mechanism"] == l]
        c_s = sum(1 for r in sub if r["pred_top1"] == l)
        c_e = sum(1 for r in sub if r["pred_top1"] == l or (l in E_FAMILY and r["pred_top1"] in E_FAMILY))
        per_cls[l] = {
            "n": len(sub), "strict": c_s, "efam": c_e,
            "preds": dict(Counter(r["pred_top1"] for r in sub)),
        }

    id_sc = np.array([r["ood_score"] for r in id_r])
    oo_sc = np.array([r["ood_score"] for r in ood_r])
    auc = float(roc_auc_score(np.concatenate([np.zeros(len(id_sc)), np.ones(len(oo_sc))]),
                              np.concatenate([id_sc, oo_sc])))
    tp = int(np.sum(oo_sc > 1.0))
    lo_s, hi_s = wilson_ci(ks, n_id)
    lo_e, hi_e = wilson_ci(ke, n_id)
    lo_tp, hi_tp = wilson_ci(tp, len(ood_r))

    return {
        "model": name,
        "in_domain": {
            "n": n_id, "strict_correct": ks, "strict_acc": round(ks / n_id, 4),
            "strict_wilson_95": [round(lo_s, 4), round(hi_s, 4)],
            "efam_correct": ke, "efam_acc": round(ke / n_id, 4),
            "efam_wilson_95": [round(lo_e, 4), round(hi_e, 4)],
            "macro_f1": round(mf1, 4), "spurious_ce": k_ce,
            "id_ood_fp": k_fp, "id_ood_fpr": round(k_fp / n_id, 4),
            "per_class": per_cls,
        },
        "real_ood": {
            "n_ood": len(ood_r), "auroc": round(auc, 4),
            "tp_at_1": tp, "tpr_at_1": round(tp / len(ood_r), 4),
            "tpr_wilson_95": [round(lo_tp, 4), round(hi_tp, 4)],
            "id_median": round(float(np.median(id_sc)), 3),
            "ood_median": round(float(np.median(oo_sc)), 3),
            "raw_unguarded_preds": dict(Counter(r["pred_top1"] for r in ood_r)),
        },
        "records": recs,
    }


def make_figure(r20: dict, r21: dict, out_base: Path):
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.8, 4.4))

    metrics = ["Strict 8-cls\n(n=19)", "E-family\n(n=19)", "EC wide-win\n(n=3)", "EE stepwise\n(n=3)", "Real OOD\nAUROC (n=34)"]
    v20 = [
        r20["in_domain"]["strict_acc"] * 100.0,
        r20["in_domain"]["efam_acc"] * 100.0,
        r20["in_domain"]["per_class"]["EC"]["strict"] / 3.0 * 100.0,
        r20["in_domain"]["per_class"]["EE"]["strict"] / 3.0 * 100.0,
        r20["real_ood"]["auroc"] * 100.0,
    ]
    v21 = [
        r21["in_domain"]["strict_acc"] * 100.0,
        r21["in_domain"]["efam_acc"] * 100.0,
        r21["in_domain"]["per_class"]["EC"]["strict"] / 3.0 * 100.0,
        r21["in_domain"]["per_class"]["EE"]["strict"] / 3.0 * 100.0,
        r21["real_ood"]["auroc"] * 100.0,
    ]
    x = np.arange(len(metrics))
    w = 0.36
    ax1.bar(x - w / 2, v20, width=w, color=GREY, label="es-mech-v2.0 (blind)")
    ax1.bar(x + w / 2, v21, width=w, color=BLUE, label="es-mech-v2.1 (prospective blind)")
    for i in range(len(metrics)):
        ax1.text(x[i] - w / 2, v20[i] + 1.8, f"{v20[i]:.0f}%", ha="center", va="bottom", fontsize=7.6, color="#475569")
        ax1.text(x[i] + w / 2, v21[i] + 1.8, f"{v21[i]:.0f}%", ha="center", va="bottom", fontsize=7.6, color=BLUE, fontweight="bold")
    ax1.set_xticks(x)
    ax1.set_xticklabels(metrics, fontsize=8.3)
    ax1.set_ylim(0, 115)
    ax1.set_ylabel("Accuracy / AUROC (%)")
    ax1.set_title("A. Prospective Blind Phase 2B (4 Nat. Commun. 2025 papers)")
    ax1.legend(loc="lower right", fontsize=8.0, frameon=True)
    ax1.grid(axis="y", alpha=0.3)

    # Panel B: OOD score separation for v2.1 on Phase 2B
    id_sc = np.array([r["ood_score"] for r in r21["records"] if r["split"] == "in_domain"])
    pc_film = np.array([r["ood_score"] for r in r21["records"] if r["ood_category"] == "Pseudocapacitor / Polymer Film"])
    pc_dev = np.array([r["ood_score"] for r in r21["records"] if r["ood_category"] == "Pseudocapacitor / Device"])
    rng = np.random.default_rng(7)
    for i, (lbl, vals, col) in enumerate([
        ("In-domain\n(n=19)", id_sc, BLUE),
        ("Polymer Film\nOOD (n=11)", pc_film, ORANGE),
        ("Asym. Device\nOOD (n=23)", pc_dev, TEAL),
    ]):
        j = rng.uniform(-0.15, 0.15, len(vals))
        ax2.scatter(np.full_like(vals, i) + j, np.clip(vals, 0.05, 30.0), s=24, alpha=0.72, color=col, edgecolors="none")
        med = float(np.median(vals))
        ax2.plot([i - 0.22, i + 0.22], [med, med], color=INK, lw=2.2)
    ax2.axhline(1.0, color="#b91c1c", ls="--", lw=1.3, label="Frozen threshold (1.00)")
    ax2.set_yscale("log")
    ax2.set_xticks([0, 1, 2])
    ax2.set_xticklabels(["In-domain\n(n=19)", "Polymer Film\nOOD (n=11)", "Asym. Device\nOOD (n=23)"], fontsize=8.5)
    ax2.set_ylabel("es-mech-v2.1 OOD score (log scale)")
    ax2.set_title(f"B. Phase 2B Real OOD (AUROC = {r21['real_ood']['auroc']:.3f}, ID FPR = {r21['in_domain']['id_ood_fp']}/19)")
    ax2.legend(loc="upper left", fontsize=8.0, frameon=True)
    ax2.grid(axis="y", alpha=0.3)

    fig.tight_layout()
    fig.savefig(f"{out_base}.png", dpi=300)
    fig.savefig(f"{out_base}.svg")
    plt.close(fig)


def main():
    s20 = hashlib.sha256(V20_WEIGHTS.read_bytes()).hexdigest().upper()
    s21 = hashlib.sha256(V21_WEIGHTS.read_bytes()).hexdigest().upper()
    sm = hashlib.sha256(MANIFEST_PATH.read_bytes()).hexdigest().upper()
    assert s20 == EXPECTED_V20_SHA, f"v2.0 SHA mismatch: {s20}"
    assert s21 == EXPECTED_V21_SHA, f"v2.1 SHA mismatch: {s21}"
    assert sm == EXPECTED_MANIFEST_SHA, f"Phase 2B manifest SHA mismatch: {sm}"
    print(f"Verified SHA-256s:\n  v2.0: {s20}\n  v2.1: {s21}\n  P2B:  {sm}")

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    entries = manifest["entries"]
    raw_curves = [parse_entry(e, root=P2B_ROOT) for e in entries]

    r20 = eval_model("es-mech-v2.0", V20_WEIGHTS, entries, raw_curves, featurize_v20_exact)
    r21 = eval_model("es-mech-v2.1", V21_WEIGHTS, entries, raw_curves, featurize)

    payload = {
        "evaluated_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "manifest_sha256": sm,
        "v20_sha256": s20,
        "v21_sha256": s21,
        "es_mech_v2_0": r20,
        "es_mech_v2_1": r21,
    }
    (OUT_DIR / "phase2b_blind_results.json").write_text(json.dumps(payload, indent=2), encoding="utf-8")
    make_figure(r20, r21, OUT_DIR / "fig_phase2b_prospective_blind")

    print("\n================ PHASE 2B PROSPECTIVE BLIND RESULTS (n=19 ID, n=34 OOD) ================")
    for r in (r20, r21):
        id_s, oo = r["in_domain"], r["real_ood"]
        print(f"\n--- {r['model']} ---")
        print(f"  Strict 8-class: {id_s['strict_correct']}/{id_s['n']} ({100*id_s['strict_acc']:.1f}%, CI {100*id_s['strict_wilson_95'][0]:.1f}-{100*id_s['strict_wilson_95'][1]:.1f}%) | Macro-F1={id_s['macro_f1']:.3f}")
        print(f"  E-family acc:   {id_s['efam_correct']}/{id_s['n']} ({100*id_s['efam_acc']:.1f}%, CI {100*id_s['efam_wilson_95'][0]:.1f}-{100*id_s['efam_wilson_95'][1]:.1f}%) | Spurious CE={id_s['spurious_ce']}")
        print(f"  ID OOD FPR:     {id_s['id_ood_fp']}/{id_s['n']} ({100*id_s['id_ood_fpr']:.1f}%)")
        print(f"  Real OOD:       AUROC={oo['auroc']:.4f} | TPR@1={oo['tp_at_1']}/{oo['n_ood']} ({100*oo['tpr_at_1']:.1f}%) | ID_med={oo['id_median']:.2f} vs OOD_med={oo['ood_median']:.2f}")
        print("  Per-class:", id_s["per_class"])
    print("\n=== PER-CURVE PROSPECTIVE BLIND COMPARISON (IN-DOMAIN, n=19) ===")
    for a, b in zip(r20["records"], r21["records"]):
        if a["split"] == "in_domain":
            print(f"  {a['id']:28s} true={a['true_mechanism']:10s} (u_st={a['u_start_RTF']:4.1f}) | v2.0={a['pred_top1']:10s}({100*a['p_top1']:4.0f}%,ood={a['ood_score']:.2f}) -> v2.1={b['pred_top1']:10s}({100*b['p_top1']:4.0f}%,ood={b['ood_score']:.2f})")


if __name__ == "__main__":
    main()
