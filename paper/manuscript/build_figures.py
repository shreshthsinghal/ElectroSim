"""Generate the unified publication figure suite (Figs. 1-6 and Figs. S1-S5)
for the ElectroSim Digital Discovery manuscript directly from frozen JSON results.
Outputs 300-DPI PNG + vector SVG to paper/manuscript/figures/.
"""
from __future__ import annotations

import json
import math
import pathlib
import shutil
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]
P1 = ROOT / "paper" / "phase1"
P2 = ROOT / "paper" / "phase2"
PF = ROOT / "paper" / "figures"
OUT = ROOT / "paper" / "manuscript" / "figures"
OUT.mkdir(parents=True, exist_ok=True)

# Unified RSC Digital Discovery typography & colorblind-safe Okabe-Ito-inspired palette
plt.rcParams.update({
    "font.family": "sans-serif",
    "font.sans-serif": ["DejaVu Sans", "Arial", "Helvetica"],
    "font.size": 9.5,
    "axes.titlesize": 10.5,
    "axes.titleweight": "bold",
    "axes.labelsize": 9.5,
    "xtick.labelsize": 8.5,
    "ytick.labelsize": 8.5,
    "legend.fontsize": 8.3,
    "axes.spines.top": False,
    "axes.spines.right": False,
    "figure.facecolor": "white",
    "axes.facecolor": "white",
    "savefig.facecolor": "white",
    "svg.fonttype": "none",
})

C_BLUE = "#1d4ed8"
C_TEAL = "#0f766e"
C_RUST = "#c2410c"
C_PURPLE = "#6d28d9"
C_SLATE = "#334155"
C_LIGHT = "#f8fafc"
C_BORDER = "#cbd5e1"
C_AMBER = "#b45309"


def save(fig: plt.Figure, stem: str) -> None:
    fig.savefig(OUT / f"{stem}.png", dpi=300, bbox_inches="tight", pad_inches=0.08)
    fig.savefig(OUT / f"{stem}.svg", bbox_inches="tight", pad_inches=0.08)
    plt.close(fig)
    print(f"Saved {stem}.png/.svg")


def wilson_ci(k: int, n: int, z: float = 1.959963984540054) -> tuple[float, float]:
    if n == 0:
        return (0.0, 0.0)
    p = k / n
    denom = 1.0 + z * z / n
    center = (p + z * z / (2 * n)) / denom
    half = z * math.sqrt((p * (1 - p) + z * z / (4 * n)) / n) / denom
    return max(0.0, center - half), min(1.0, center + half)


def roc_curve_points(id_scores: list[float], ood_scores: list[float]) -> tuple[np.ndarray, np.ndarray, float]:
    scores = np.array(id_scores + ood_scores, dtype=float)
    labels = np.array([0] * len(id_scores) + [1] * len(ood_scores), dtype=int)
    order = np.argsort(-scores)
    scores_s = scores[order]
    labels_s = labels[order]
    n_pos = labels_s.sum()
    n_neg = len(labels_s) - n_pos
    tps = np.cumsum(labels_s)
    fps = np.cumsum(1 - labels_s)
    # Keep distinct thresholds
    distinct = np.where(np.diff(scores_s))[0]
    idx = np.r_[distinct, len(scores_s) - 1]
    tpr = np.r_[0.0, tps[idx] / n_pos]
    fpr = np.r_[0.0, fps[idx] / n_neg]
    auroc = float(np.trapezoid(tpr, fpr))
    return fpr, tpr, auroc


# =============================================================================
# FIGURE 1: ElectroSim Architecture & Pre-Registered Sim-to-Real Validation Loop
# =============================================================================
def make_fig1() -> None:
    fig, ax = plt.subplots(figsize=(12.4, 5.5))
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 48)
    ax.axis("off")

    def box(x, y, w, h, title, lines, edge, fill, title_color=None):
        p = FancyBboxPatch(
            (x, y), w, h,
            boxstyle="round,pad=0.35,rounding_size=1.2",
            facecolor=fill, edgecolor=edge, linewidth=1.6
        )
        ax.add_patch(p)
        ax.text(x + w / 2, y + h - 2.1, title, ha="center", va="top",
                fontsize=8.3, fontweight="bold", color=title_color or edge)
        ax.text(x + w / 2, y + h / 2 - 1.5, "\n".join(lines), ha="center", va="center",
                fontsize=7.35, color="#1e293b", linespacing=1.36)

    def arrow(x1, y1, x2, y2, color=C_SLATE, rad=0.0):
        arr = FancyArrowPatch(
            (x1, y1), (x2, y2),
            arrowstyle="-|>,head_length=5.5,head_width=3.3",
            connectionstyle=f"arc3,rad={rad}",
            color=color, linewidth=1.5
        )
        ax.add_patch(arr)

    # Row (a) label
    ax.text(0.8, 46.2, "(a) Pure-simulator training & zero-dependency browser inference architecture",
            fontsize=10.2, fontweight="bold", color="#0f172a")

    y1, h1 = 27.0, 16.6
    box(0.8, y1, 22.0, h1, "1. Dimensionless PDE Solver",
        ["Fick's 2nd law (expanding grid)",
         "Butler–Volmer + 1st-order chem.",
         "8 mechanisms: E, Quasi-E, EC,",
         "CE, ECE, EE, EC', ECEC",
         "24,000 clean CVs (<0.7% err)"],
        C_BLUE, "#eff6ff")

    box(25.6, y1, 22.8, h1, "2. Lab-Artifact Augmentation",
        ["48k train / 3.2k val / 4k test",
         "Strictly disjoint sim seeds",
         "Charging (0–50%), iR (0–30 mV),",
         "noise, edge onset, sign/dir flips",
         "v2.1: baseline pad + Cycle-2 tail"],
        C_TEAL, "#f0fdfa")

    box(51.2, y1, 23.0, h1, "3. Calibrated Ensemble + OOD",
        ["3-MLP ensemble (269→256→128→8)",
         "Post-hoc temperature scaling",
         "PCA(24) + class-conditional",
         "Mahalanobis OOD gate (score > 1)",
         "Close-call warning (p₂ > 10%)"],
        C_PURPLE, "#f5f3ff")

    box(77.0, y1, 22.2, h1, "4. Free Web Platform",
        ["electrosim.vercel.app (MIT)",
         "Exact Python↔TS parity",
         "(max feature diff = 0.00e+0)",
         "Single & multi-scan upload,",
         "classical ΔEp, k₀, D, FOWA"],
        C_SLATE, "#f8fafc")

    arrow(23.1, y1 + h1 / 2, 25.3, y1 + h1 / 2, C_BLUE)
    arrow(48.7, y1 + h1 / 2, 50.9, y1 + h1 / 2, C_TEAL)
    arrow(74.5, y1 + h1 / 2, 76.7, y1 + h1 / 2, C_PURPLE)

    # Row (b) label
    ax.text(0.8, 22.4, "(b) Pre-registered closed-loop sim-to-real validation protocol (408 external CVs, 20 open-access sources)",
            fontsize=10.2, fontweight="bold", color="#0f172a")

    y2, h2 = 2.0, 17.5
    box(0.8, y2, 20.0, h2, "Phase 1: Freeze v2.0",
        ["Sim test: 95.2% (ECE 0.005)",
         "ECINN: 18/18 · Sheng: 25/30",
         "SHA-256 locked weights",
         "Zenodo pre-registration:",
         "10.5281/zenodo.25526099"],
        C_BLUE, "#eff6ff")

    box(23.2, y2, 23.0, h2, "Phase 2A: Blind Stress Test",
        ["355 unseen CVs (16 sources)",
         "129 ID + 6 kin. + 220 real OOD",
         "Real OOD AUROC = 0.913",
         "TEMPO EC crossover ρ = 0.976",
         "ID strict 38.0% / E-fam 46.5%"],
        C_RUST, "#fff7ed")

    box(48.6, y2, 23.6, h2, "Causal Diagnosis → v2.1",
        ["0 real CVs in training!",
         "Found 2 simulator-prior flaws:",
         "• u_start > 14 → 25/25 fake CE",
         "• EE ΔE° ≤ 360 mV → 14/14 FP",
         "2A fix: EE +47 pts, FPs 14→0"],
        C_AMBER, "#fffbeb")

    box(74.6, y2, 24.6, h2, "Phase 2B: Prospective Blind",
        ["53 new 2025 Nat. Commun. CVs",
         "(4 papers, 0% overlap w/ 1 & 2A)",
         "E-fam: 31.6% → 57.9% (+26.3 pts)",
         "Flavins: 4/4 (100% Reversible)",
         "Real OOD AUROC: 0.947 → 0.992"],
        C_TEAL, "#f0fdfa")

    arrow(21.1, y2 + h2 / 2, 22.9, y2 + h2 / 2, C_BLUE)
    arrow(46.5, y2 + h2 / 2, 48.3, y2 + h2 / 2, C_RUST)
    arrow(72.5, y2 + h2 / 2, 74.3, y2 + h2 / 2, C_AMBER)

    ax.plot([0.8, 99.2], [24.6, 24.6], color="#e2e8f0", lw=1.0, ls="--")
    save(fig, "fig1_architecture_workflow")


# =============================================================================
# FIGURE 2: Copy crisp 300-DPI 4-panel simulator validation
# =============================================================================
def make_fig2() -> None:
    shutil.copy2(P1 / "fig_simulator_validation_full.png", OUT / "fig2_simulator_validation.png")
    shutil.copy2(P1 / "fig_simulator_validation_full.svg", OUT / "fig2_simulator_validation.svg")
    print("Copied fig2_simulator_validation.png/.svg")


# =============================================================================
# FIGURE 3: Unified Baselines (a) + Augmentation Ablations (b)
# =============================================================================
def make_fig3() -> None:
    base_data = json.loads((P1 / "baselines.json").read_text(encoding="utf-8"))["results"]
    ab_data = json.loads((P1 / "ablations.json").read_text(encoding="utf-8"))["ablations"]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12.4, 4.7), gridspec_kw={"width_ratios": [1.05, 1.0]})

    # Panel (a): Baselines
    order_b = [
        ("Classical rules", "Classical\nrules"),
        ("Logistic Regression", "Logistic\nReg."),
        ("Random Forest", "Random\nForest"),
        ("HistGradientBoosting", "HistGB"),
        ("Single MLP", "Single\nMLP"),
        ("ElectroSim v2.0", "ElectroSim\nv2.0 (3-MLP)"),
    ]
    def match_row(prefix):
        for r in base_data:
            if r["model"].startswith(prefix):
                return r
        raise KeyError(prefix)

    labels_b = [lbl for _, lbl in order_b]
    sim_acc, ecinn_acc, sheng_acc = [], [], []
    for pref, _ in order_b:
        r = match_row(pref)
        sim_acc.append(r["test_acc"] * 100)
        ecinn_acc.append(r["real_data"]["ecinn"]["acc"] * 100)
        sd = r["real_data"]["sheng_dev"]
        sheng_acc.append(100.0 * sd["per_curve_correct"] / sd["per_curve_total"])

    x = np.arange(len(labels_b))
    w = 0.26
    b1 = ax1.bar(x - w, sim_acc, w, color=C_BLUE, label="Sim test (n = 4,000)")
    b2 = ax1.bar(x, ecinn_acc, w, color=C_TEAL, label="ECINN real E-fam (n = 18)")
    b3 = ax1.bar(x + w, sheng_acc, w, color=C_RUST, label="Sheng real EC dev (n = 30)")
    for bars in (b1, b2, b3):
        for bar in bars:
            h = bar.get_height()
            ax1.text(bar.get_x() + bar.get_width() / 2, h + 1.1, f"{h:.0f}",
                     ha="center", va="bottom", fontsize=7.2, color="#1e293b")
    ax1.set_xticks(x)
    ax1.set_xticklabels(labels_b, fontsize=8.3)
    ax1.set_ylim(0, 114)
    ax1.set_ylabel("Accuracy (%)")
    ax1.set_title("(a) Model baselines vs. ElectroSim v2.0", loc="left", pad=10)
    ax1.grid(axis="y", alpha=0.25)

    # Panel (b): Ablations (horizontal grouped bars)
    ab_names = [r["condition"] for r in ab_data]
    ab_aug = [r["aug_test_acc"] * 100 for r in ab_data]
    ab_ecinn = [r["ecinn_acc"] * 100 for r in ab_data]
    ab_sheng = [r["sheng_acc"] * 100 for r in ab_data]

    y = np.arange(len(ab_names))
    bh = 0.25
    ax2.barh(y - bh, ab_aug, bh, color=C_BLUE)
    ax2.barh(y, ab_ecinn, bh, color=C_TEAL)
    ax2.barh(y + bh, ab_sheng, bh, color=C_RUST)
    for i, v in enumerate(ab_aug):
        ax2.text(v + 1.0, i - bh, f"{v:.1f}%", va="center", fontsize=7.3, color=C_BLUE, fontweight="bold" if i in (0, 1, 2) else "normal")
    ax2.set_yticks(y)
    ax2.set_yticklabels(ab_names, fontsize=8.3)
    ax2.invert_yaxis()
    ax2.set_xlim(0, 114)
    ax2.set_xlabel("Accuracy (%)")
    ax2.set_title("(b) Controlled lab-artifact augmentation ablations", loc="left", pad=10)
    ax2.grid(axis="x", alpha=0.25)

    handles, labels = ax1.get_legend_handles_labels()
    fig.legend(handles, labels, loc="upper center", bbox_to_anchor=(0.52, 1.03),
               ncol=3, frameon=False, fontsize=8.8)
    fig.tight_layout(rect=(0, 0, 1, 0.94), w_pad=2.4)
    save(fig, "fig3_baselines_ablations")


# =============================================================================
# FIGURE 4: Phase 2A Frozen v2.0 Blind Test (Confusion + Real OOD ROC + TEMPO EC)
# =============================================================================
def make_fig4() -> None:
    r2a = json.loads((P2 / "blind_results.json").read_text(encoding="utf-8"))
    rows = r2a["per_curve_records"]

    fig = plt.figure(figsize=(14.4, 4.6))
    gs = fig.add_gridspec(1, 3, width_ratios=[1.38, 1.0, 1.05], wspace=0.46)
    axA = fig.add_subplot(gs[0, 0])
    axB = fig.add_subplot(gs[0, 1])
    axC = fig.add_subplot(gs[0, 2])

    # Panel (a): 6x8 Confusion Matrix
    true_cls = ["Reversible", "Quasi-E", "EC", "EE", "ECE", "EC'"]
    pred_cls = ["Reversible", "Quasi-E", "EC", "CE", "ECE", "EE", "EC'", "ECEC"]
    cm = np.zeros((len(true_cls), len(pred_cls)), dtype=int)
    for r in rows:
        if r["split"] == "in_domain":
            i = true_cls.index(r["true_mechanism"])
            j = pred_cls.index(r["pred_top1"])
            cm[i, j] += 1
    row_sums = cm.sum(axis=1, keepdims=True)
    pct = 100.0 * cm / np.maximum(1, row_sums)

    im = axA.imshow(pct, cmap="Blues", vmin=0, vmax=100, aspect="auto")
    for i in range(len(true_cls)):
        for j in range(len(pred_cls)):
            c = cm[i, j]
            if c > 0:
                is_diag = (true_cls[i] == pred_cls[j])
                col = "white" if pct[i, j] >= 55 else "#0f172a"
                axA.text(j, i, f"{pct[i, j]:.0f}%\n({c})", ha="center", va="center",
                         fontsize=7.3, fontweight="bold" if is_diag else "normal", color=col)
    axA.set_xticks(range(len(pred_cls)))
    axA.set_xticklabels(pred_cls, rotation=32, ha="right", fontsize=8.0)
    axA.set_yticks(range(len(true_cls)))
    axA.set_yticklabels([f"{c} (n={int(row_sums[i, 0])})" for i, c in enumerate(true_cls)], fontsize=8.1)
    axA.set_xlabel("Predicted mechanism (frozen es-mech-v2.0)")
    axA.set_ylabel("Literature ground truth")
    axA.set_title("(a) Phase 2A blind confusion (n = 129)", loc="left", pad=8)
    cb = fig.colorbar(im, ax=axA, fraction=0.042, pad=0.025)
    cb.set_label("Row %", fontsize=8.2)
    cb.ax.tick_params(labelsize=7.6)

    # Panel (b): Real-vs-Real OOD ROC Curves
    id_scores = [r["ood_score"] for r in rows if r["split"] == "in_domain"]
    ood_all = [r["ood_score"] for r in rows if r["split"] == "ood"]
    cats = [
        ("All real OOD", ood_all, "#0f172a", 2.2),
        ("Surface-adsorbed (n=17)", [r["ood_score"] for r in rows if r["ood_category"] == "Surface-adsorbed"], C_PURPLE, 1.6),
        ("Electrodeposition (n=130)", [r["ood_score"] for r in rows if r["ood_category"] == "Electrodeposition / Stripping"], C_TEAL, 1.6),
        ("Capacitive / Blank (n=73)", [r["ood_score"] for r in rows if r["ood_category"] == "Capacitive / Blank"], C_RUST, 1.6),
    ]
    for lbl, sc, col, lw in cats:
        fpr, tpr, auc = roc_curve_points(id_scores, sc)
        tpr1 = sum(1 for v in sc if v > 1.0) / len(sc) * 100
        axB.plot(fpr, tpr, color=col, lw=lw, label=f"{lbl}\nAUC={auc:.3f} (TPR@1={tpr1:.0f}%)")
    axB.plot([0, 1], [0, 1], ":", color="#94a3b8", lw=1.0)
    axB.set_xlim(-0.02, 1.02)
    axB.set_ylim(-0.02, 1.03)
    axB.set_xlabel("FPR on real in-domain CVs (n = 129)")
    axB.set_ylabel("TPR on real OOD CVs (n = 220)")
    axB.set_title("(b) Real-vs-real OOD ROC (v2.0)", loc="left", pad=8)
    axB.grid(alpha=0.25)
    axB.legend(loc="lower right", frameon=True, framealpha=0.92, edgecolor="#e2e8f0", fontsize=7.0, labelspacing=0.45)

    # Panel (c): TEMPO EC Kinetic Transition (cleanly redrawn, ZERO legend overlap!)
    kt = r2a["kinetic_transition"]
    scans = kt["scans"]
    vs = [s["scan_rate_mVs"] / 1000.0 for s in scans]
    p_ec = [s["p_EC"] * 100.0 for s in scans]
    p_rev = [s["p_Reversible"] * 100.0 for s in scans]
    p_qe = [s["p_QuasiE"] * 100.0 for s in scans]

    axC.plot(vs, p_ec, "-o", color=C_RUST, lw=2.0, ms=5.5, label="P(EC)")
    axC.plot(vs, p_qe, ":^", color=C_TEAL, lw=1.9, ms=5.5, label="P(Quasi-E)")
    axC.plot(vs, p_rev, "--s", color=C_BLUE, lw=1.6, ms=4.8, label="P(Reversible)")
    axC.axvline(0.221, color="#475569", ls="--", lw=1.3, label="K = 1 (0.22 V/s)")
    axC.set_xscale("log")
    axC.set_xlim(0.035, 22.0)
    axC.set_ylim(-4, 108)
    axC.set_xlabel("Scan rate v (V s$^{-1}$, log scale)")
    axC.set_ylabel("Frozen es-mech-v2.0 probability (%)")
    axC.set_title("(c) TEMPO EC crossover ($\\rho$ = 0.976)", loc="left", pad=22)
    axC.grid(alpha=0.25)
    # Place legend cleanly in upper-center open whitespace (x ~ 0.3..3 V/s, y ~ 55..103%)
    axC.legend(loc="upper center", bbox_to_anchor=(0.45, 0.99), frameon=True, framealpha=0.92,
               edgecolor="#e2e8f0", fontsize=7.4, ncol=1)
    # Top axis showing dimensionless K = k_HAT RT / (Fv)
    axC_top = axC.twiny()
    axC_top.spines["top"].set_visible(True)
    axC_top.spines["right"].set_visible(False)
    axC_top.set_xscale("log")
    axC_top.set_xlim(axC.get_xlim())
    tick_v = [0.05, 0.1, 1.0, 5.0, 15.0]
    tick_k = [f"{8.6 * 0.02569 / v:.2g}" for v in tick_v]
    axC_top.set_xticks(tick_v)
    axC_top.set_xticklabels(tick_k, fontsize=7.6)
    axC_top.set_xlabel(r"$K = k_{\mathrm{HAT}}RT/(Fv)$", fontsize=8.1, labelpad=4)

    save(fig, "fig4_phase2a_blind_and_kinetics")


# =============================================================================
# FIGURE 5: 2x2 Pure-Simulator Remediation (Phase 2A) + Prospective Blind (Phase 2B)
# =============================================================================
def make_fig5() -> None:
    r2a = json.loads((P2 / "blind_results.json").read_text(encoding="utf-8"))
    rem = json.loads((P2 / "v21_remediation_results.json").read_text(encoding="utf-8"))
    r2b = json.loads((P2 / "phase2b_blind_results.json").read_text(encoding="utf-8"))

    fig, axes = plt.subplots(2, 2, figsize=(11.8, 7.9))
    axA, axB = axes[0]
    axC, axD = axes[1]

    # Panel (a): Phase 2A per-class recall v2.0 vs v2.1 (post-hoc remediation)
    cls_order = ["Reversible", "Quasi-E", "EC", "EE", "ECE", "EC'"]
    v20_rec = [r2a["per_class"][c]["strict_recall"] * 100 for c in cls_order]
    v21_rec = [rem["per_class"][c]["strict_recall"] * 100 for c in cls_order]
    x = np.arange(len(cls_order))
    w = 0.36
    b1 = axA.bar(x - w / 2, v20_rec, w, color="#94a3b8", edgecolor="#475569", lw=0.8, label="es-mech-v2.0 (blind)")
    b2 = axA.bar(x + w / 2, v21_rec, w, color=C_BLUE, label="es-mech-v2.1 (pure-sim fix)")
    for i, (a, b) in enumerate(zip(v20_rec, v21_rec)):
        diff = b - a
        col = C_TEAL if diff > 5 else (C_RUST if diff < -5 else "#475569")
        if abs(diff) >= 1.0:
            axA.text(i + w / 2, b + 1.8, f"{diff:+.0f}", ha="center", va="bottom",
                     fontsize=7.8, fontweight="bold", color=col)
    axA.set_xticks(x)
    axA.set_xticklabels([f"{c}\n(n={r2a['per_class'][c]['n']})" for c in cls_order], fontsize=8.0)
    axA.set_ylim(0, 102)
    axA.set_ylabel("Strict top-1 recall (%)")
    axA.set_title("(a) Phase 2A post-hoc remediation by class (n = 129)", loc="left", pad=8)
    axA.grid(axis="y", alpha=0.25)
    axA.legend(frameon=False, loc="upper right", fontsize=8.0)

    # Panel (b): Phase 2A headline diagnostics (v2.0 -> v2.1)
    m_labels = ["Macro-F1\n(×100)", "E-family\nacc. (%)", "Top-2\nacc. (%)", "Spurious CE\nrate (%)", "ID OOD\nFPR (%)"]
    v20_m = [
        r2a["in_domain_summary"]["macro_f1_present_classes"] * 100,
        r2a["in_domain_summary"]["e_family_acc"] * 100,
        r2a["in_domain_summary"]["top2_acc"] * 100,
        25 / 129 * 100,
        r2a["in_domain_summary"]["id_ood_fpr"] * 100,
    ]
    v21_m = [
        rem["in_domain_summary"]["macro_f1"] * 100,
        rem["in_domain_summary"]["e_family_acc"] * 100,
        rem["in_domain_summary"]["top2_acc"] * 100,
        rem["in_domain_summary"]["spurious_ce_count"] / 129 * 100,
        rem["in_domain_summary"]["id_ood_fpr"] * 100,
    ]
    xm = np.arange(len(m_labels))
    axB.bar(xm - w / 2, v20_m, w, color="#94a3b8", edgecolor="#475569", lw=0.8, label="v2.0 (blind)")
    axB.bar(xm + w / 2, v21_m, w, color=C_TEAL, label="v2.1 (pure-sim fix)")
    for i, (a, b) in enumerate(zip(v20_m, v21_m)):
        axB.text(i - w / 2, a + 1.2, f"{a:.1f}", ha="center", va="bottom", fontsize=7.4, color="#475569")
        axB.text(i + w / 2, b + 1.2, f"{b:.1f}", ha="center", va="bottom", fontsize=7.5, fontweight="bold", color=C_TEAL)
    axB.axvline(2.5, color="#cbd5e1", ls="--", lw=1.0)
    axB.text(1.0, 79, "Higher is better ↑", ha="center", fontsize=7.9, color="#475569")
    axB.text(3.5, 34, "Lower is better ↓", ha="center", fontsize=7.9, color="#475569")
    axB.set_xticks(xm)
    axB.set_xticklabels(m_labels, fontsize=8.0)
    axB.set_ylim(0, 88)
    axB.set_ylabel("Percentage / Score")
    axB.set_title("(b) Phase 2A remediation diagnostics (0 real training CVs)", loc="left", pad=8)
    axB.grid(axis="y", alpha=0.25)
    axB.legend(frameon=False, loc="upper right", fontsize=8.0)

    # Panel (c): Phase 2B Prospective Blind In-Domain (19 CVs, 3 unseen 2025 Nat. Commun. papers)
    # Extract exact counts from r2b records
    rows20 = r2b["es_mech_v2_0"]["records"]
    rows21 = r2b["es_mech_v2_1"]["records"]

    def count_sub(rows_list, pred_fn, metric_fn):
        sub = [r for r in rows_list if pred_fn(r)]
        ok = sum(1 for r in sub if metric_fn(r))
        return ok, len(sub)

    efam_ok = lambda r: (r["pred_top1"] == r["true_mechanism"]) or (r["true_mechanism"] in ("Reversible", "Quasi-E") and r["pred_top1"] in ("Reversible", "Quasi-E"))
    strict_ok = lambda r: r["pred_top1"] == r["true_mechanism"]

    groups_2b = [
        ("Overall\nE-family\n(n=19)", lambda r: r["split"] == "in_domain", efam_ok),
        ("Flavin red.\nReversible\n(n=4)", lambda r: r["dataset"] == "nc_58957_flavins" and r["true_mechanism"] == "Reversible", strict_ok),
        ("DHAQ wide\nbaseline\n(n=7)", lambda r: r["dataset"] == "nc_59962_dhaq", efam_ok),
        ("Flavin ox.\nwide EC\n(n=3)", lambda r: r["dataset"] == "nc_58957_flavins" and r["true_mechanism"] == "EC", strict_ok),
        ("Biradical\nEE\n(n=3)", lambda r: r["dataset"] == "nc_66495_biradical", strict_ok),
    ]
    g_lbls = [g[0] for g in groups_2b]
    v20_2b, v21_2b, c20_str, c21_str = [], [], [], []
    for _, pf, mf in groups_2b:
        k0, n0 = count_sub(rows20, pf, mf)
        k1, n1 = count_sub(rows21, pf, mf)
        v20_2b.append(100 * k0 / n0)
        v21_2b.append(100 * k1 / n1)
        c20_str.append(f"{k0}/{n0}")
        c21_str.append(f"{k1}/{n1}")

    xg = np.arange(len(g_lbls))
    axC.bar(xg - w / 2, v20_2b, w, color="#94a3b8", edgecolor="#475569", lw=0.8, label="es-mech-v2.0 (blind)")
    axC.bar(xg + w / 2, v21_2b, w, color=C_BLUE, label="es-mech-v2.1 (prospective blind)")
    for i in range(len(g_lbls)):
        axC.text(i - w / 2, v20_2b[i] + 2.0, c20_str[i], ha="center", va="bottom", fontsize=7.6, color="#475569")
        axC.text(i + w / 2, v21_2b[i] + 2.0, c21_str[i], ha="center", va="bottom", fontsize=7.8, fontweight="bold", color=C_BLUE)
    axC.set_xticks(xg)
    axC.set_xticklabels(g_lbls, fontsize=7.9)
    axC.set_ylim(0, 118)
    axC.set_ylabel("Prospective blind accuracy (%)")
    axC.set_title("(c) Phase 2B prospective blind: 2025 Nat. Commun. ID (n = 19)", loc="left", pad=8)
    axC.grid(axis="y", alpha=0.25)
    axC.legend(frameon=False, loc="upper right", fontsize=8.0)

    # Panel (d): Phase 2B Prospective Blind Real OOD ROC (34 pseudocapacitor CVs vs 19 ID)
    id20 = [r["ood_score"] for r in rows20 if r["split"] == "in_domain"]
    ood20 = [r["ood_score"] for r in rows20 if r["split"] == "ood"]
    id21 = [r["ood_score"] for r in rows21 if r["split"] == "in_domain"]
    ood21 = [r["ood_score"] for r in rows21 if r["split"] == "ood"]

    fpr20, tpr20, auc20 = roc_curve_points(id20, ood20)
    fpr21, tpr21, auc21 = roc_curve_points(id21, ood21)
    axD.plot(fpr20, tpr20, "--", color="#64748b", lw=1.9,
             label=f"es-mech-v2.0: AUROC = {auc20:.4f}\nTPR@1 = 23/34 (67.7%), ID FPR = 1/19")
    axD.plot(fpr21, tpr21, "-", color=C_TEAL, lw=2.5,
             label=f"es-mech-v2.1: AUROC = {auc21:.4f}\nTPR@1 = 31/34 (91.2%), ID FPR = 1/19\n(23/23 = 100% asym. devices flagged)")
    axD.plot([0, 1], [0, 1], ":", color="#cbd5e1", lw=1.0)
    axD.scatter([1 / 19], [31 / 34], color=C_RUST, s=55, zorder=5, label="Frozen threshold (score = 1.00)")
    axD.set_xlim(-0.02, 1.02)
    axD.set_ylim(-0.02, 1.03)
    axD.set_xlabel("FPR on Phase 2B real in-domain CVs (n = 19)")
    axD.set_ylabel("TPR on Phase 2B real pseudocapacitor OOD (n = 34)")
    axD.set_title("(d) Phase 2B prospective blind real OOD ROC", loc="left", pad=8)
    axD.grid(alpha=0.25)
    axD.legend(loc="lower right", frameon=True, framealpha=0.94, edgecolor="#e2e8f0", fontsize=7.6)

    fig.tight_layout(h_pad=2.2, w_pad=2.0)
    save(fig, "fig5_pure_sim_remediation_and_phase2b")


# =============================================================================
# FIGURE 6: Live Web Platform Showcase (Simulation Studio + Mechanism Analysis v2.1)
# =============================================================================
def make_fig6() -> None:
    sim_img_path = PF / "fig_9_1_simulation_studio.png"
    live_v21_src = pathlib.Path(
        r"C:\Users\shreshth singhal\.gemini\antigravity\brain\3c03b581-a51f-4d5d-8c34-90dc3c9e008a"
        r"\browser_evidence\91dfef34-d3db-4cff-913c-907702dd489d\final_step_14.png"
    )
    live_v21_repo = PF / "fig_live_v21_mechanism_analysis.png"
    if live_v21_src.exists():
        shutil.copy2(live_v21_src, live_v21_repo)

    im1 = Image.open(sim_img_path)
    im2 = Image.open(live_v21_repo)

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12.2, 4.3), gridspec_kw={"width_ratios": [1.0, 1.08]})
    for ax, im, title in [
        (ax1, im1, "(a) Interactive Simulation Studio (browser PDE solver)"),
        (ax2, im2, "(b) Live Mechanism Analysis (es-mech-v2.1 at electrosim.vercel.app)"),
    ]:
        ax.imshow(im)
        ax.set_xticks([])
        ax.set_yticks([])
        for sp in ax.spines.values():
            sp.set_visible(True)
            sp.set_edgecolor("#cbd5e1")
            sp.set_linewidth(1.0)
        ax.set_title(title, loc="left", pad=7, fontsize=9.8)

    fig.tight_layout(w_pad=1.4)
    save(fig, "fig6_web_platform")


# =============================================================================
# SUPPORTING INFORMATION FIGURES (S1 - S5)
# =============================================================================
def make_si_figures() -> None:
    for src, dst in [
        (P1 / "fig_calibration_coverage", "figS1_calibration_coverage"),
        (P1 / "fig_ood_detection", "figS2_synthetic_ood"),
        (P1 / "fig_multiscan", "figS3_multiscan_simulation"),
        (P2 / "fig_phase2_real_ood", "figS4_phase2a_real_ood_scores"),
    ]:
        shutil.copy2(f"{src}.png", OUT / f"{dst}.png")
        shutil.copy2(f"{src}.svg", OUT / f"{dst}.svg")
        print(f"Copied {dst}.png/.svg")

    # Figure S5: u_start Window-Bounds Shortcut Stratification (v2.0 vs v2.1)
    r2a = json.loads((P2 / "blind_results.json").read_text(encoding="utf-8"))["per_curve_records"]
    rem = json.loads((P2 / "v21_remediation_results.json").read_text(encoding="utf-8"))["per_curve_records"]
    import sys
    sys.path.insert(0, str(ROOT / "ml"))
    import phase2_parsers as pp
    import features as ft
    manifest = json.loads((P2 / "blind_manifest.json").read_text(encoding="utf-8"))["entries"]
    u_map = {}
    for e in manifest:
        if e["split"] != "in_domain":
            continue
        E_mV, I = pp.parse_entry(e)
        # Exact v2.0 u_start (single-point y0 = If[0], half-wave anchor, clipped at 30)
        E = np.asarray(E_mV, dtype=float)
        I_arr = np.asarray(I, dtype=float)
        ok = np.isfinite(E) & np.isfinite(I_arr)
        E, I_arr = E[ok], I_arr[ok]
        (fa, fb), rev = ft.pick_cycle(E)
        Ef, If = E[fa:fb].copy(), I_arr[fa:fb].copy()
        if Ef[-1] > Ef[0]:
            Ef, If = -Ef, -If
        y0 = float(If[0])
        if (If - y0).max() > -(If - y0).min():
            If = -If
            y0 = float(If[0])
        yf = (If - y0)
        yf = yf / (-yf.min())
        k = int(np.argmax(yf <= -0.5))
        if k == 0:
            e_anchor = Ef[0]
        else:
            t = (-0.5 - yf[k - 1]) / (yf[k] - yf[k - 1])
            e_anchor = Ef[k - 1] + t * (Ef[k] - Ef[k - 1])
        u_start_raw = float((Ef[0] - e_anchor) / ft.RT_F_MV)
        u_map[e["id"]] = u_start_raw

    id20 = [r for r in r2a if r["split"] == "in_domain"]
    id21 = [r for r in rem if r["split"] == "in_domain"]
    m21 = {r["id"]: r for r in id21}

    bins = [(0, 14, "Inside v2.0 prior\n(u_start ≤ 14 RT/F)"),
            (14, 24, "Moderate baseline\n(14–24 RT/F)"),
            (24, 999, "Wide baseline\n(> 24 RT/F)")]
    lbls, ce20, ce21, ns = [], [], [], []
    for lo, hi, lbl in bins:
        sub = [r for r in id20 if lo < u_map.get(r["id"], 0.0) <= hi or (lo == 0 and u_map.get(r["id"], 0.0) <= hi)]
        n = len(sub)
        k20 = sum(1 for r in sub if r["pred_top1"] == "CE")
        k21 = sum(1 for r in sub if m21[r["id"]]["pred_top1"] == "CE")
        lbls.append(f"{lbl}\n(n = {n})")
        ce20.append(100.0 * k20 / max(1, n))
        ce21.append(100.0 * k21 / max(1, n))
        ns.append((k20, k21, n))

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.2, 4.2), gridspec_kw={"width_ratios": [1.05, 1.0]})

    # Panel (a): Spurious CE rate by u_start bin
    xb = np.arange(len(lbls))
    w = 0.35
    ax1.bar(xb - w / 2, ce20, w, color=C_RUST, label="es-mech-v2.0 (blind)")
    ax1.bar(xb + w / 2, ce21, w, color=C_TEAL, label="es-mech-v2.1 (padded prior)")
    for i, (k0, k1, n) in enumerate(ns):
        ax1.text(i - w / 2, ce20[i] + 1.5, f"{k0}/{n}\n({ce20[i]:.0f}%)", ha="center", va="bottom",
                 fontsize=7.8, fontweight="bold", color=C_RUST)
        ax1.text(i + w / 2, ce21[i] + 1.5, f"{k1}/{n}\n({ce21[i]:.0f}%)", ha="center", va="bottom",
                 fontsize=7.8, fontweight="bold", color=C_TEAL)
    ax1.set_xticks(xb)
    ax1.set_xticklabels(lbls, fontsize=8.2)
    ax1.set_ylim(0, max(ce20 + [40]) * 1.28)
    ax1.set_ylabel("Spurious CE prediction rate (%)")
    ax1.set_title("(a) Spurious CE rate stratified by pre-wave margin", loc="left", pad=8)
    ax1.grid(axis="y", alpha=0.25)
    ax1.legend(frameon=False, loc="upper left", fontsize=8.2)

    # Panel (b): Distribution of u_start for spurious CE vs non-CE under v2.0
    u_ce = [u_map[r["id"]] for r in id20 if r["pred_top1"] == "CE"]
    u_ok = [u_map[r["id"]] for r in id20 if r["pred_top1"] != "CE"]
    bins_h = np.arange(0.0, 58.0, 2.0)
    ax2.hist(u_ok, bins=bins_h, alpha=0.65, color=C_BLUE, edgecolor="white", label=f"Non-CE calls (n = {len(u_ok)})")
    ax2.hist(u_ce, bins=bins_h, alpha=0.82, color=C_RUST, edgecolor="white", label=f"Spurious CE calls (n = {len(u_ce)})")
    ax2.axvline(14.0, color="#0f172a", ls="--", lw=1.6, label="v2.0 7-class prior ceiling (≈14 RT/F)")
    ax2.set_xlabel("Pre-wave potential margin $u_{\\mathrm{start}}$ ($RT/F$ units; 1 $RT/F$ = 25.7 mV)")
    ax2.set_ylabel("Number of blind Phase 2A CVs")
    ax2.set_title("(b) Pre-wave margin shift driving 25/25 fake CE calls", loc="left", pad=8)
    ax2.grid(axis="y", alpha=0.25)
    ax2.legend(frameon=False, loc="upper right", fontsize=8.0)

    fig.tight_layout(w_pad=2.0)
    save(fig, "figS5_u_start_stratification")


def make_figS6_real_cv_gallery() -> None:
    """6-panel gallery of real external experimental CVs (Phase 2A & 2B)
    illustrating kinetic tracking, v2.0->v2.1 pure-simulator remediation,
    real OOD rejection, and fundamental single-CV physics boundaries."""
    import sys
    sys.path.insert(0, str(ROOT / "ml"))
    import phase2_parsers as pp

    m2a = {e["id"]: e for e in json.loads((P2 / "blind_manifest.json").read_text(encoding="utf-8"))["entries"]}
    m2b = {e["id"]: e for e in json.loads((P2 / "phase2b_manifest.json").read_text(encoding="utf-8"))["entries"]}
    p2b_root = ROOT / "ml" / "realdata" / "phase2b_prospective"

    def load_norm(eid: str, is_2b: bool = False):
        e = m2b[eid] if is_2b else m2a[eid]
        E_mV, I = pp.parse_entry(e, root=p2b_root) if is_2b else pp.parse_entry(e)
        E_V = np.asarray(E_mV, dtype=float) / 1000.0
        I_arr = np.asarray(I, dtype=float)
        ok = np.isfinite(E_V) & np.isfinite(I_arr)
        E_V, I_arr = E_V[ok], I_arr[ok]
        I_n = I_arr / max(1e-12, np.max(np.abs(I_arr)))
        return E_V, I_n

    fig, axes = plt.subplots(2, 3, figsize=(13.0, 6.8))
    axA, axB, axC = axes[0]
    axD, axE, axF = axes[1]

    def badge(ax, lines, loc="lower left", edge="#cbd5e1", bg="#f8fafc"):
        x, ha = (0.04, "left") if "left" in loc else (0.96, "right")
        y, va = (0.05, "bottom") if "lower" in loc else (0.95, "top")
        ax.text(
            x, y, "\n".join(lines), transform=ax.transAxes, ha=ha, va=va,
            fontsize=7.3, color="#0f172a", linespacing=1.35,
            bbox=dict(boxstyle="round,pad=0.35", facecolor=bg, edgecolor=edge, alpha=0.94, lw=1.0)
        )

    # (a) TEMPO EC kinetic crossover: 50 mV/s vs 15 V/s
    e1, i1 = load_norm("nc79096_CpN3_TEMPO1mM_50mVs_EC")
    e2, i2 = load_norm("nc79096_CpN3_TEMPO1mM_15000mVs_trans")
    axA.plot(e1, i1, color=C_RUST, lw=1.8, label="50 mV/s (K=4.4): EC 94%")
    axA.plot(e2, i2, color=C_BLUE, lw=1.6, ls="--", label="15 V/s (K=0.015): Quasi-E 93%")
    axA.set_title("(a) Kinetic crossover: [CpN₃H]²⁺ + TEMPO", loc="left", fontsize=9.2)
    axA.set_xlabel("Potential E (V)")
    axA.set_ylabel("Normalized current (i / |i_max|)")
    axA.grid(alpha=0.25)
    axA.legend(loc="upper left", frameon=True, framealpha=0.92, edgecolor="#e2e8f0", fontsize=7.2)

    # (b) BPT N2 wide-DeltaE0 EE remediation (nc_70444)
    e, i = load_norm("nc70444_BPT_N2_100mVs")
    axB.axvspan(-1.48, -0.50, color="#fef3c7", alpha=0.55, zorder=0)
    axB.plot(e, i, color=C_BLUE, lw=1.8, zorder=2)
    axB.text(-0.99, 0.56, "Wide flat baseline\n(u_start = 30 RT/F)", ha="center", va="center",
             fontsize=7.0, style="italic", color="#92400e")
    axB.set_title("(b) Phase 2A rescue: BPT under N₂ (EE)", loc="left", fontsize=9.2)
    axB.set_xlabel("Potential E (V)")
    axB.grid(alpha=0.25)
    badge(axB, ["CHI660E · ΔE° ≈ 510 mV", "v2.0: CE 62% (OOD 1.11 FP)", "v2.1: EE 91% (OOD 0.74)"],
          loc="lower right", edge=C_TEAL, bg="#f0fdfa")

    # (c) Phase 2B Prospective Blind Flavin C-PF (nc_58957)
    e, i = load_norm("p2b_flavin_red_C-PF", is_2b=True)
    axC.plot(e, i, color=C_TEAL, lw=1.8)
    axC.set_title("(c) Phase 2B blind: Flavin C-PF (Rev.)", loc="left", fontsize=9.2)
    axC.set_xlabel("Potential E (V)")
    axC.grid(alpha=0.25)
    badge(axC, ["2025 Nat. Commun. (unseen)", "v2.0: EC 84% (OOD 0.29)", "v2.1: Reversible 100% (0.18)"],
          loc="upper left", edge=C_TEAL, bg="#f0fdfa")

    # (d) Phase 2B Prospective Blind Wide-Baseline DHAQ (nc_59962)
    e, i = load_norm("p2b_dhaq_Fig1c_1_5_DHAQ", is_2b=True)
    axD.axvspan(-1.195, -0.83, color="#fef3c7", alpha=0.55, zorder=0)
    axD.plot(e, i, color=C_BLUE, lw=1.8, zorder=2)
    axD.text(-1.01, 0.55, "Pre-wave baseline\n(u_start = 18.5 RT/F)", ha="center", va="center",
             fontsize=7.0, style="italic", color="#92400e")
    axD.set_title("(d) Phase 2B blind: 1,5-DHAQ (wide base)", loc="left", fontsize=9.2)
    axD.set_xlabel("Potential E (V)")
    axD.set_ylabel("Normalized current (i / |i_max|)")
    axD.grid(alpha=0.25)
    badge(axD, ["CHI760E · 2025 Nat. Commun.", "v2.0: Spurious CE 49%", "v2.1: Quasi-E 91% (E-fam)"],
          loc="lower right", edge=C_TEAL, bg="#f0fdfa")

    # (e) Real Single-Crystal OOD Rejection (echemdb Pt(111))
    e, i = load_norm("ood_echemdb_strmcnik_2010_enhanced_880_f1tl_black")
    axE.plot(e, i, color=C_PURPLE, lw=1.8)
    axE.set_title("(e) Real OOD rejected: Pt(111) crystal", loc="left", fontsize=9.2)
    axE.set_xlabel("Potential E (V)")
    axE.grid(alpha=0.25)
    badge(axE, ["echemdb (Strmcnik 2010)", "Raw v2.1 MLP: ECEC 100%", "OOD gate: s_OOD = 9.59 > 1.0"],
          loc="upper right", edge=C_PURPLE, bg="#f5f3ff")

    # (f) Fundamental Physics Boundary: BPT CO2 reversible-C ECE (nc_70444)
    e, i = load_norm("nc70444_BPT_CO2_100mVs")
    axF.plot(e, i, color=C_RUST, lw=1.8)
    axF.set_title("(f) Physics limit: BPT under CO₂ (rev-C ECE)", loc="left", fontsize=9.2)
    axF.set_xlabel("Potential E (V)")
    axF.grid(alpha=0.25)
    badge(axF, ["ErCrEr square scheme (ipa/ipc ≈ 0.89)", "v2.0: CE 100% (u_start bug)", "v2.1: Quasi-E 85% (merged 2e⁻)"],
          loc="lower right", edge=C_RUST, bg="#fff7ed")

    fig.tight_layout(h_pad=1.8, w_pad=1.5)
    save(fig, "figS6_real_cv_gallery")


def make_toc_graphic() -> None:
    """RSC Digital Discovery Table-of-Contents (TOC) Graphical Abstract.
    Exact physical size: 8.0 cm x 4.0 cm at 600 DPI (1890 x 945 px) LZW TIFF + PNG.
    """
    w_in, h_in = 8.0 / 2.54, 4.0 / 2.54
    fig = plt.figure(figsize=(w_in, h_in), dpi=600, facecolor="white")
    ax = fig.add_axes([0.0, 0.0, 1.0, 1.0])
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 50)
    ax.axis("off")

    # Subtle outer frame
    ax.add_patch(FancyBboxPatch(
        (0.9, 0.9), 98.2, 48.2, boxstyle="round,pad=0.2,rounding_size=1.8",
        facecolor="#ffffff", edgecolor="#cbd5e1", linewidth=0.75
    ))

    # Top title banner (fits comfortably inside 98 units!)
    ax.text(50, 46.1, "ElectroSim: Calibrated Pure-Simulator ML & OOD Detection for Cyclic Voltammetry",
            ha="center", va="center", fontsize=4.65, fontweight="bold", color="#0f172a")

    # Left card: Pure PDE Simulations + authentic CV duck & catalytic sigmoid
    ax.add_patch(FancyBboxPatch(
        (2.4, 3.6), 27.6, 39.2, boxstyle="round,pad=0.2,rounding_size=1.6",
        facecolor="#eff6ff", edgecolor=C_BLUE, linewidth=0.85
    ))
    ax.text(16.2, 40.5, "Pure PDE Sims", ha="center", va="top", fontsize=5.1, fontweight="bold", color=C_BLUE)
    ax.text(16.2, 35.4, "8 mechanisms · 0 real CVs", ha="center", va="top", fontsize=3.85, color="#334155")

    # Authentic stylized IUPAC CV duck + EC' catalytic sigmoid inside mini axes box
    ax.add_patch(mpatches.Rectangle((4.8, 13.8), 22.8, 18.2, facecolor="white", edgecolor="#bfdbfe", lw=0.55))
    t = np.linspace(0, 1, 160)
    x_cv = 5.8 + 20.8 * t
    # Forward anodic duck wave (baseline -> peak -> diffusional tail)
    y_an = 22.0 + 7.2 * np.exp(-((t - 0.56) / 0.11) ** 2) + 2.2 / (1 + np.exp(-(t - 0.56) / 0.06))
    # Reverse cathodic wave (diffusional tail -> cathodic peak -> return)
    y_ca = 22.0 - 6.6 * np.exp(-((t - 0.44) / 0.11) ** 2) + 2.2 / (1 + np.exp(-(t - 0.62) / 0.10)) - 1.2 * (1 - t)
    # Catalytic EC' sigmoid
    y_cat = 20.8 + 8.6 / (1 + np.exp(-(t - 0.54) / 0.075))
    ax.plot(x_cv, y_cat, color=C_TEAL, lw=0.85, ls="--", alpha=0.9)
    ax.plot(x_cv, y_an, color=C_BLUE, lw=1.15)
    ax.plot(x_cv, y_ca, color=C_BLUE, lw=1.15)
    ax.text(16.2, 5.4, "Lab-artifact priors\n(charging, iR, baselines)",
            ha="center", va="bottom", fontsize=3.75, color="#1e293b", linespacing=1.25)

    # Center top card: Calibrated 3-MLP
    ax.add_patch(FancyBboxPatch(
        (34.4, 24.4), 27.8, 18.4, boxstyle="round,pad=0.2,rounding_size=1.6",
        facecolor="#f5f3ff", edgecolor=C_PURPLE, linewidth=0.85
    ))
    ax.text(48.3, 40.5, "Calibrated 3-MLP", ha="center", va="top", fontsize=4.95, fontweight="bold", color=C_PURPLE)
    ax.text(48.3, 34.4, "94.5% sim acc · ECE 0.007\n1.2 ms browser inference\nMIT open web platform",
            ha="center", va="top", fontsize=3.75, color="#1e293b", linespacing=1.35)

    # Center bottom card: PCA-Mahalanobis OOD Gate
    ax.add_patch(FancyBboxPatch(
        (34.4, 3.6), 27.8, 18.4, boxstyle="round,pad=0.2,rounding_size=1.6",
        facecolor="#fffbeb", edgecolor=C_AMBER, linewidth=0.85
    ))
    ax.text(48.3, 19.7, "PCA-Mahalanobis OOD", ha="center", va="top", fontsize=4.55, fontweight="bold", color=C_AMBER)
    ax.text(48.3, 13.8, "Unsupervised guard gate\nRejects blanks, crystals,\nstripping & devices",
            ha="center", va="top", fontsize=3.75, color="#1e293b", linespacing=1.32)

    # Right card: 408 Blind Lab CVs + real-vs-real ROC
    ax.add_patch(FancyBboxPatch(
        (66.6, 3.6), 31.0, 39.2, boxstyle="round,pad=0.2,rounding_size=1.6",
        facecolor="#f0fdfa", edgecolor=C_TEAL, linewidth=0.85
    ))
    ax.text(82.1, 40.5, "408 Blind Lab CVs", ha="center", va="top", fontsize=5.1, fontweight="bold", color=C_TEAL)
    ax.text(82.1, 35.4, "20 open sources · 6+ brands", ha="center", va="top", fontsize=3.8, color="#334155")

    # Mini ROC inset box inside right card
    rx0, ry0, rw, rh = 70.6, 14.0, 23.0, 18.0
    ax.add_patch(mpatches.Rectangle((rx0, ry0), rw, rh, facecolor="white", edgecolor="#94a3b8", lw=0.55))
    ax.plot([rx0, rx0 + rw], [ry0, ry0 + rh], ":", color="#cbd5e1", lw=0.65)
    fpr_s = np.array([0.0, 0.0, 0.052, 0.052, 0.158, 1.0])
    tpr_s = np.array([0.0, 0.853, 0.912, 0.971, 1.0, 1.0])
    ax.plot(rx0 + fpr_s * rw, ry0 + tpr_s * rh, color=C_TEAL, lw=1.45)
    ax.fill_between(rx0 + fpr_s * rw, ry0, ry0 + tpr_s * rh, color="#99f6e4", alpha=0.35)
    ax.text(rx0 + rw * 0.56, ry0 + rh * 0.36, "OOD AUROC\n0.992", ha="center", va="center",
            fontsize=4.5, fontweight="bold", color=C_TEAL, linespacing=1.2)
    ax.text(rx0 + rw / 2, ry0 - 1.5, "FPR", ha="center", va="top", fontsize=3.2, color="#64748b")
    ax.text(rx0 - 1.2, ry0 + rh / 2, "TPR", ha="right", va="center", fontsize=3.2, color="#64748b", rotation=90)
    ax.text(82.1, 5.2, "Pure-sim fix: EE +47% (p=0.008)\nProspective E-fam +26% · ρ=0.98",
            ha="center", va="bottom", fontsize=3.55, fontweight="bold", color="#0f172a", linespacing=1.28)

    # Crisp connecting arrows
    for (x1, y1, x2, y2, col) in [
        (30.3, 32.0, 34.1, 33.6, C_BLUE),
        (30.3, 14.4, 34.1, 12.8, C_BLUE),
        (62.5, 33.6, 66.3, 32.0, C_PURPLE),
        (62.5, 12.8, 66.3, 14.4, C_AMBER),
    ]:
        ax.add_patch(FancyArrowPatch(
            (x1, y1), (x2, y2),
            arrowstyle="-|>,head_length=2.8,head_width=1.8",
            color=col, linewidth=0.95
        ))

    png_path = OUT / "toc_graphic.png"
    tif_path = OUT / "toc_graphic.tif"
    svg_path = OUT / "toc_graphic.svg"
    fig.savefig(png_path, dpi=600)
    fig.savefig(svg_path)
    plt.close(fig)
    im = Image.open(png_path).convert("RGB")
    im.save(tif_path, format="TIFF", compression="tiff_lzw", dpi=(600, 600))
    print(f"Saved toc_graphic.png/.tif/.svg ({im.size[0]}x{im.size[1]} px @ 600 DPI)")


if __name__ == "__main__":
    make_fig1()
    make_fig2()
    make_fig3()
    make_fig4()
    make_fig5()
    make_fig6()
    make_si_figures()
    make_figS6_real_cv_gallery()
    make_toc_graphic()
    print("ALL 13 PUBLICATION FIGURES + TOC GRAPHIC GENERATED SUCCESSFULLY.")
