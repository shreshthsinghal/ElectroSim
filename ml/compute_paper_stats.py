"""Compute formal paired statistical tests (exact McNemar) and 10,000-resample
stratified bootstrap 95% confidence intervals for all AUROCs reported in the
ElectroSim Digital Discovery manuscript.

Outputs:
  paper/manuscript/paper_stats.json
"""
from __future__ import annotations

import json
import pathlib
import platform
import sys
import numpy as np
from scipy.stats import binomtest
from sklearn.metrics import roc_auc_score

ROOT = pathlib.Path(__file__).resolve().parents[1]
P1 = ROOT / "paper" / "phase1"
P2 = ROOT / "paper" / "phase2"
OUT = ROOT / "paper" / "manuscript" / "paper_stats.json"


def exact_mcnemar(a_ok: list[bool], b_ok: list[bool]) -> dict:
    """Exact two-sided McNemar test on paired binary outcomes (a=v2.0, b=v2.1)."""
    assert len(a_ok) == len(b_ok)
    n00 = sum(1 for a, b in zip(a_ok, b_ok) if (not a) and (not b))
    n01 = sum(1 for a, b in zip(a_ok, b_ok) if (not a) and b)       # fixed by v2.1
    n10 = sum(1 for a, b in zip(a_ok, b_ok) if a and (not b))       # broken by v2.1
    n11 = sum(1 for a, b in zip(a_ok, b_ok) if a and b)
    discordant = n01 + n10
    p_val = float(binomtest(min(n01, n10), discordant, 0.5, alternative="two-sided").pvalue) if discordant > 0 else 1.0
    return {
        "n": len(a_ok),
        "v20_count": n11 + n10,
        "v21_count": n11 + n01,
        "both_true": n11,
        "both_false": n00,
        "fixed_by_v21_n01": n01,
        "broken_by_v21_n10": n10,
        "p_value_exact": p_val,
    }


def fast_auroc_vec(s0: np.ndarray, s1: np.ndarray) -> float:
    """Exact Mann-Whitney AUROC via vectorized pairwise comparison (identical to sklearn)."""
    diff = s1[:, None] - s0[None, :]
    return float(np.mean(diff > 0) + 0.5 * np.mean(diff == 0))


def bootstrap_auroc(id_scores: np.ndarray, ood_scores: np.ndarray, n_boot: int = 10000, seed: int = 42) -> dict:
    rng = np.random.default_rng(seed)
    y = np.concatenate([np.zeros(len(id_scores), dtype=int), np.ones(len(ood_scores), dtype=int)])
    obs = float(roc_auc_score(y, np.concatenate([id_scores, ood_scores])))
    assert abs(obs - fast_auroc_vec(id_scores, ood_scores)) < 1e-12
    # Precompute exact pairwise win matrix W[j, i] in {0, 0.5, 1} once!
    # Then each bootstrap resample is just indexing rows/cols -> 10,000 boots in <0.1s!
    W = (ood_scores[:, None] > id_scores[None, :]).astype(np.float32) + 0.5 * (
        ood_scores[:, None] == id_scores[None, :]
    ).astype(np.float32)
    n0, n1 = len(id_scores), len(ood_scores)
    aucs = np.empty(n_boot, dtype=np.float64)
    for k in range(n_boot):
        i0 = rng.integers(0, n0, size=n0)
        i1 = rng.integers(0, n1, size=n1)
        aucs[k] = W[np.ix_(i1, i0)].mean()
    lo, hi = np.percentile(aucs, [2.5, 97.5])
    return {"auroc": round(obs, 4), "ci95": [round(float(lo), 4), round(float(hi), 4)], "n_boot": n_boot}


def paired_bootstrap_auroc_diff(
    id_a: np.ndarray, ood_a: np.ndarray, id_b: np.ndarray, ood_b: np.ndarray, n_boot: int = 10000, seed: int = 42
) -> dict:
    rng = np.random.default_rng(seed)
    n0, n1 = len(id_a), len(ood_a)
    Wa = (ood_a[:, None] > id_a[None, :]).astype(np.float32) + 0.5 * (ood_a[:, None] == id_a[None, :]).astype(np.float32)
    Wb = (ood_b[:, None] > id_b[None, :]).astype(np.float32) + 0.5 * (ood_b[:, None] == id_b[None, :]).astype(np.float32)
    obs_a, obs_b = float(Wa.mean()), float(Wb.mean())
    obs_diff = obs_b - obs_a
    Wdiff = Wb - Wa
    diffs = np.empty(n_boot, dtype=np.float64)
    for k in range(n_boot):
        i0 = rng.integers(0, n0, size=n0)
        i1 = rng.integers(0, n1, size=n1)
        diffs[k] = Wdiff[np.ix_(i1, i0)].mean()
    lo, hi = np.percentile(diffs, [2.5, 97.5])
    p_two = float(2.0 * min(np.mean(diffs <= 0.0), np.mean(diffs >= 0.0)))
    p_two = min(1.0, max(p_two, 1.0 / n_boot))
    return {
        "auroc_v20": round(obs_a, 4),
        "auroc_v21": round(obs_b, 4),
        "delta": round(obs_diff, 4),
        "delta_ci95": [round(float(lo), 4), round(float(hi), 4)],
        "p_value_paired_boot": p_two,
    }


def main() -> None:
    r2a = json.loads((P2 / "blind_results.json").read_text(encoding="utf-8"))
    rem = json.loads((P2 / "v21_remediation_results.json").read_text(encoding="utf-8"))
    r2b = json.loads((P2 / "phase2b_blind_results.json").read_text(encoding="utf-8"))

    # Align Phase 2A records by ID
    rec20 = {r["id"]: r for r in r2a["per_curve_records"]}
    rec21 = {r["id"]: r for r in rem["per_curve_records"]}
    id_keys_2a = [r["id"] for r in r2a["per_curve_records"] if r["split"] == "in_domain"]
    ood_keys_2a = [r["id"] for r in r2a["per_curve_records"] if r["split"] == "ood"]

    efam = lambda r: (r["pred_top1"] == r["true_mechanism"]) or (
        r["true_mechanism"] in ("Reversible", "Quasi-E") and r["pred_top1"] in ("Reversible", "Quasi-E")
    )
    strict = lambda r: r["pred_top1"] == r["true_mechanism"]

    stats_2a = {
        "mcnemar_strict_all": exact_mcnemar([strict(rec20[k]) for k in id_keys_2a], [strict(rec21[k]) for k in id_keys_2a]),
        "mcnemar_efam_all": exact_mcnemar([efam(rec20[k]) for k in id_keys_2a], [efam(rec21[k]) for k in id_keys_2a]),
        "mcnemar_spurious_ce": exact_mcnemar(
            [rec20[k]["pred_top1"] == "CE" for k in id_keys_2a],
            [rec21[k]["pred_top1"] == "CE" for k in id_keys_2a],
        ),
        "mcnemar_id_ood_fp": exact_mcnemar(
            [bool(rec20[k]["ood_flagged"]) for k in id_keys_2a],
            [bool(rec21[k]["ood_flagged"]) for k in id_keys_2a],
        ),
        "mcnemar_ee_recall": exact_mcnemar(
            [strict(rec20[k]) for k in id_keys_2a if rec20[k]["true_mechanism"] == "EE"],
            [strict(rec21[k]) for k in id_keys_2a if rec20[k]["true_mechanism"] == "EE"],
        ),
        "mcnemar_ece_recall": exact_mcnemar(
            [strict(rec20[k]) for k in id_keys_2a if rec20[k]["true_mechanism"] == "ECE"],
            [strict(rec21[k]) for k in id_keys_2a if rec20[k]["true_mechanism"] == "ECE"],
        ),
        "mcnemar_quasie_recall": exact_mcnemar(
            [strict(rec20[k]) for k in id_keys_2a if rec20[k]["true_mechanism"] == "Quasi-E"],
            [strict(rec21[k]) for k in id_keys_2a if rec20[k]["true_mechanism"] == "Quasi-E"],
        ),
        "mcnemar_top2_all": exact_mcnemar(
            [rec20[k]["true_mechanism"] in (rec20[k]["pred_top1"], rec20[k]["pred_top2"]) for k in id_keys_2a],
            [rec21[k]["true_mechanism"] in (rec21[k]["pred_top1"], rec21[k]["pred_top2"]) for k in id_keys_2a],
        ),
    }

    # Phase 2A AUROC bootstrap CIs
    id_s20 = np.array([rec20[k]["ood_score"] for k in id_keys_2a])
    ood_s20 = np.array([rec20[k]["ood_score"] for k in ood_keys_2a])
    id_s21 = np.array([rec21[k]["ood_score"] for k in id_keys_2a])
    ood_s21 = np.array([rec21[k]["ood_score"] for k in ood_keys_2a])

    auroc_2a = {
        "v20_all_ood": bootstrap_auroc(id_s20, ood_s20),
        "v21_all_ood": bootstrap_auroc(id_s21, ood_s21),
        "paired_diff_all_ood": paired_bootstrap_auroc_diff(id_s20, ood_s20, id_s21, ood_s21),
    }
    for cat in ["Capacitive / Blank", "Surface-adsorbed", "Electrodeposition / Stripping"]:
        c_keys = [k for k in ood_keys_2a if rec20[k]["ood_category"] == cat]
        s20_c = np.array([rec20[k]["ood_score"] for k in c_keys])
        s21_c = np.array([rec21[k]["ood_score"] for k in c_keys])
        auroc_2a[f"v20_{cat}"] = bootstrap_auroc(id_s20, s20_c)
        auroc_2a[f"v21_{cat}"] = bootstrap_auroc(id_s21, s21_c)

    # Phase 2B paired stats & bootstrap AUROC CIs
    b20 = {r["id"]: r for r in r2b["es_mech_v2_0"]["records"]}
    b21 = {r["id"]: r for r in r2b["es_mech_v2_1"]["records"]}
    id_keys_2b = [r["id"] for r in r2b["es_mech_v2_0"]["records"] if r["split"] == "in_domain"]
    ood_keys_2b = [r["id"] for r in r2b["es_mech_v2_0"]["records"] if r["split"] == "ood"]

    stats_2b = {
        "mcnemar_efam": exact_mcnemar([efam(b20[k]) for k in id_keys_2b], [efam(b21[k]) for k in id_keys_2b]),
        "mcnemar_strict": exact_mcnemar([strict(b20[k]) for k in id_keys_2b], [strict(b21[k]) for k in id_keys_2b]),
        "mcnemar_dhaq_efam": exact_mcnemar(
            [efam(b20[k]) for k in id_keys_2b if b20[k]["dataset"] == "nc_59962_dhaq"],
            [efam(b21[k]) for k in id_keys_2b if b20[k]["dataset"] == "nc_59962_dhaq"],
        ),
        "mcnemar_ood_tpr": exact_mcnemar(
            [bool(b20[k]["ood_flagged"]) for k in ood_keys_2b],
            [bool(b21[k]["ood_flagged"]) for k in ood_keys_2b],
        ),
    }
    b_id20 = np.array([b20[k]["ood_score"] for k in id_keys_2b])
    b_ood20 = np.array([b20[k]["ood_score"] for k in ood_keys_2b])
    b_id21 = np.array([b21[k]["ood_score"] for k in id_keys_2b])
    b_ood21 = np.array([b21[k]["ood_score"] for k in ood_keys_2b])
    auroc_2b = {
        "v20_all_ood": bootstrap_auroc(b_id20, b_ood20),
        "v21_all_ood": bootstrap_auroc(b_id21, b_ood21),
        "paired_diff": paired_bootstrap_auroc_diff(b_id20, b_ood20, b_id21, b_ood21),
    }

    # Capture exact Python environment versions for Table S6 & ml/requirements.txt
    import scipy, sklearn, matplotlib, openpyxl, PIL
    env = {
        "python": sys.version.split()[0],
        "os": f"{platform.system()} {platform.release()}",
        "cpu": platform.processor() or platform.machine(),
        "packages": {
            "numpy": np.__version__,
            "scipy": scipy.__version__,
            "scikit-learn": sklearn.__version__,
            "matplotlib": matplotlib.__version__,
            "openpyxl": openpyxl.__version__,
            "pillow": PIL.__version__,
        },
    }

    out = {
        "phase2a_mcnemar": stats_2a,
        "phase2a_auroc_bootstrap": auroc_2a,
        "phase2b_mcnemar": stats_2b,
        "phase2b_auroc_bootstrap": auroc_2b,
        "environment": env,
    }
    OUT.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
