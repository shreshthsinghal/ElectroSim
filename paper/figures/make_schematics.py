"""Hand-coded schematic figures for the ElectroSim paper and report.

These replace three illustrations that were originally generated with an AI
image tool (report Figs 2.1, 2.3 and 6.1). Everything here is drawn from code
with matplotlib, so the figures are reproducible and contain no generated
imagery.

    python paper/figures/make_schematics.py

writes SVG (for the manuscript) and 300-dpi PNG (for the report) next to this
file.
"""
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
from matplotlib.patches import Circle, FancyArrowPatch, FancyBboxPatch, Polygon, Rectangle
from scipy.special import erf

OUT = Path(__file__).resolve().parent
INK = "#1f2937"
BLUE = "#1d4ed8"
ORANGE = "#c2410c"
GREY = "#6b7280"
SOLUTION = "#dbeafe"

plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "font.size": 10,
    "svg.fonttype": "none",  # keep text editable in the SVG
})


def save(fig, name):
    fig.savefig(OUT / f"{name}.svg", bbox_inches="tight")
    fig.savefig(OUT / f"{name}.png", dpi=300, bbox_inches="tight")
    plt.close(fig)
    print("wrote", name)


# ─── Fig 2.1: three-electrode cell and potentiostat ──────────────────────────
def three_electrode_cell():
    fig, ax = plt.subplots(figsize=(7.2, 4.4))
    ax.set_xlim(0, 12)
    ax.set_ylim(0, 7.4)
    ax.set_aspect("equal")
    ax.axis("off")

    # Beaker and solution
    ax.add_patch(Rectangle((0.8, 0.6), 4.6, 3.3, facecolor=SOLUTION, edgecolor="none"))
    ax.plot([0.8, 0.8, 5.4, 5.4], [4.9, 0.6, 0.6, 4.9], color=INK, lw=2)
    ax.plot([0.8, 5.4], [3.9, 3.9], color=BLUE, lw=0.8, alpha=0.6)
    ax.text(3.1, 0.95, "analyte + 0.1 M supporting electrolyte", ha="center", fontsize=7.2, color=GREY)

    # Working electrode: insulating rod with an exposed disc at the tip
    ax.add_patch(Rectangle((1.55, 1.55), 0.45, 4.25, facecolor="#374151", edgecolor=INK))
    ax.add_patch(Rectangle((1.55, 1.42), 0.45, 0.13, facecolor="#111827", edgecolor=INK))
    # Reference electrode: glass tube with a porous frit
    ax.add_patch(FancyBboxPatch((2.85, 1.6), 0.42, 4.2, boxstyle="round,pad=0.02,rounding_size=0.2",
                                facecolor="#f3f4f6", edgecolor=INK))
    ax.add_patch(Rectangle((2.85, 1.6), 0.42, 0.18, facecolor="#9ca3af", edgecolor=INK))
    ax.plot([3.06, 3.06], [2.0, 5.6], color="#9ca3af", lw=1.2)
    # Counter electrode: platinum coil
    yy = np.linspace(1.5, 3.4, 400)
    ax.plot(4.35 + 0.18 * np.sin(yy * 22), yy, color="#6b7280", lw=1.3)
    ax.plot([4.35, 4.35], [3.4, 5.8], color="#6b7280", lw=1.6)

    labels = [(1.78, "WE"), (3.06, "RE"), (4.35, "CE")]
    for x, lab in labels:
        ax.text(x + 0.32, 5.35, lab, ha="left", fontsize=10, fontweight="bold", color=INK)

    # Potentiostat
    ax.add_patch(FancyBboxPatch((7.4, 1.7), 3.6, 2.6, boxstyle="round,pad=0.05,rounding_size=0.15",
                                facecolor="#f9fafb", edgecolor=INK, lw=1.5))
    ax.text(9.2, 3.85, "Potentiostat", ha="center", fontsize=11, fontweight="bold", color=INK)
    ax.text(9.2, 3.42, "sets E (WE vs RE)", ha="center", fontsize=8.5, color=GREY)
    ax.text(9.2, 3.08, "measures i (WE ↔ CE)", ha="center", fontsize=8.5, color=GREY)
    # Nested wiring, so no two leads cross: WE takes the outermost loop and the
    # lowest terminal, CE the innermost loop and the highest terminal.
    for k, (x, lab) in enumerate(labels):
        y_top = 6.9 - 0.3 * k
        x_turn = 7.0 - 0.3 * k
        y_jack = 1.95 + 0.28 * k
        ax.plot([x, x, x_turn, x_turn, 7.4], [5.8, y_top, y_top, y_jack, y_jack], color=INK, lw=1)
        ax.text(7.5, y_jack, lab, va="center", fontsize=7.5, color=GREY)

    # Triangle waveform inset
    ix, iy, w, h = 7.6, 4.85, 3.2, 1.9
    ax.add_patch(Rectangle((ix, iy), w, h, facecolor="white", edgecolor="#d1d5db"))
    t = np.array([0, 0.5, 1.0])
    e = np.array([0.8, 0.15, 0.8])
    ax.plot(ix + 0.25 + t * (w - 0.5), iy + 0.2 + e * (h - 0.55), color=BLUE, lw=1.8)
    ax.text(ix + w / 2, iy + h - 0.3, "E(t): sweep down and back", ha="center", fontsize=8, color=INK)
    ax.text(ix + 0.12, iy + 0.12, "t →", fontsize=7.5, color=GREY)
    save(fig, "fig_three_electrode_cell")


# ─── Fig 2.3: diffusion layer ─────────────────────────────────────────────────
def diffusion_layer():
    fig, (top, bot) = plt.subplots(2, 1, figsize=(7.2, 4.6), sharex=True,
                                   gridspec_kw={"height_ratios": [1.1, 1]})
    x = np.linspace(0, 1, 400)       # distance from the electrode, arbitrary units
    delta = 0.32                      # characteristic diffusion-layer thickness
    c_o = erf(x / delta)              # oxidised form, depleted at the surface
    c_r = 1 - c_o                     # reduced form formed at the surface (equal D)

    rng = np.random.default_rng(4)
    pts = rng.uniform([0, 0], [1, 1], size=(900, 2))
    kind = []
    for px, _ in pts:
        u = rng.uniform()
        po = erf(px / delta)
        kind.append("O" if u < po * 0.55 else "R" if u < 0.55 * (po + (1 - po) * 0.45) else "")
    kind = np.array(kind)
    for k, col in (("O", BLUE), ("R", ORANGE)):
        sel = kind == k
        top.scatter(pts[sel, 0], pts[sel, 1], s=7, color=col, lw=0)
    top.add_patch(Rectangle((-0.06, 0), 0.06, 1, color="#111827", clip_on=False))
    top.axvspan(0, delta * 1.5, color="#eff6ff", zorder=-1)
    top.set_ylim(0, 1)
    top.set_yticks([])
    top.text(0.24, 1.04, "diffusion layer", ha="center", fontsize=9, color=INK, transform=top.transData)
    top.text(0.75, 1.04, "bulk solution", ha="center", fontsize=9, color=INK)
    top.text(-0.03, 1.04, "electrode", ha="center", fontsize=9, color=INK)
    for yarr in (0.25, 0.55, 0.8):
        top.annotate("", xy=(0.36, yarr), xytext=(0.52, yarr),
                     arrowprops=dict(arrowstyle="->", color=GREY, lw=1))
    for side in ("top", "right", "left"):
        top.spines[side].set_visible(False)

    bot.plot(x, c_o, color=BLUE, lw=2, label="oxidised form O (consumed at the electrode)")
    bot.plot(x, c_r, color=ORANGE, lw=2, label="reduced form R (formed at the electrode)")
    bot.axvline(delta * 1.5, color=GREY, ls="--", lw=0.8)
    bot.set_ylim(0, 1.08)
    bot.set_xlim(-0.06, 1)
    bot.set_ylabel("concentration / C*")
    bot.set_xlabel("distance from the electrode surface →")
    bot.set_xticks([])
    bot.legend(frameon=False, fontsize=8, loc="center right")
    for side in ("top", "right"):
        bot.spines[side].set_visible(False)
    fig.tight_layout()
    save(fig, "fig_diffusion_layer")


def diffusion_layer_wide():
    """Wide single-row variant (particle strip + concentration profile) for slide 6."""
    fig, (left, right) = plt.subplots(1, 2, figsize=(7.6, 2.25),
                                      gridspec_kw={"width_ratios": [1.25, 1]})
    x = np.linspace(0, 1, 400)
    delta = 0.32
    c_o = erf(x / delta)
    c_r = 1 - c_o

    rng = np.random.default_rng(4)
    pts = rng.uniform([0, 0], [1, 1], size=(650, 2))
    kind = []
    for px, _ in pts:
        u = rng.uniform()
        po = erf(px / delta)
        kind.append("O" if u < po * 0.55 else "R" if u < 0.55 * (po + (1 - po) * 0.45) else "")
    kind = np.array(kind)
    for k, col in (("O", BLUE), ("R", ORANGE)):
        sel = kind == k
        left.scatter(pts[sel, 0], pts[sel, 1], s=7, color=col, lw=0)
    left.add_patch(Rectangle((-0.07, 0), 0.07, 1, color="#111827", clip_on=False))
    left.axvspan(0, delta * 1.5, color="#eff6ff", zorder=-1)
    left.set_xlim(-0.07, 1)
    left.set_ylim(0, 1)
    left.set_yticks([])
    left.set_xticks([])
    left.text(0.24, 1.05, "diffusion layer", ha="center", fontsize=8.5, color=INK)
    left.text(0.75, 1.05, "bulk solution", ha="center", fontsize=8.5, color=INK)
    left.text(-0.035, 1.05, "WE", ha="center", fontsize=8.5, fontweight="bold", color=INK)
    for yarr in (0.25, 0.52, 0.78):
        left.annotate("", xy=(0.35, yarr), xytext=(0.53, yarr),
                      arrowprops=dict(arrowstyle="->", color=GREY, lw=1))
    for side in ("top", "right", "left"):
        left.spines[side].set_visible(False)

    right.plot(x, c_o, color=BLUE, lw=1.8, label="O (oxidised)")
    right.plot(x, c_r, color=ORANGE, lw=1.8, label="R (reduced)")
    right.axvline(delta * 1.5, color=GREY, ls="--", lw=0.8)
    right.set_ylim(0, 1.08)
    right.set_xlim(0, 1)
    right.set_ylabel("C / C*", fontsize=8.5)
    right.set_xlabel("distance from electrode →", fontsize=8.5)
    right.set_xticks([])
    right.tick_params(axis="y", labelsize=8)
    right.legend(frameon=False, fontsize=7.8, loc="center right")
    for side in ("top", "right"):
        right.spines[side].set_visible(False)
    fig.tight_layout(w_pad=1.6)
    save(fig, "fig_diffusion_layer_wide")


# ─── Fig 6.1: training-data pipeline ──────────────────────────────────────────
def _mini_cv(ax, x0, y0, w, h, noisy=False, seed=0):
    th = np.linspace(-1, 1, 200)
    fwd = np.exp(-((th - 0.05) / 0.22) ** 2) + 0.35 / (1 + np.exp(-(th - 0.05) / 0.08)) * (th > 0.05)
    rev = -np.exp(-((th + 0.05) / 0.22) ** 2) + 0.35 / (1 + np.exp(-(th - 0.05) / 0.08)) * (th > 0.05)
    xs = np.r_[th, th[::-1]]
    ys = np.r_[fwd, rev[::-1]]
    if noisy:
        r = np.random.default_rng(seed)
        ys = ys + 0.25 * xs + 0.06 * r.standard_normal(ys.size)
    ys = (ys - ys.min()) / (ys.max() - ys.min())
    ax.plot(x0 + (xs + 1) / 2 * w, y0 + ys * h, color=ORANGE if noisy else BLUE, lw=0.8)


def pipeline():
    fig, ax = plt.subplots(figsize=(7.6, 2.9))
    ax.set_xlim(0, 16)
    ax.set_ylim(0, 6)
    ax.axis("off")
    boxes = [
        (0.2, "Physics", "Fick's 2nd law\nButler–Volmer\n1st-order chemistry"),
        (4.2, "Simulate", "24,000 clean CVs\n8 mechanisms × 3,000"),
        (8.2, "Roughen", "2 copies each → 48,000\ncharging, iR, noise,\nbackground, scan direction"),
        (12.2, "Train", "3 neural networks\n221 → 256 → 128 → 8\n3,200 unseen test CVs"),
    ]
    for k, (x, title, body) in enumerate(boxes):
        ax.add_patch(FancyBboxPatch((x, 0.4), 3.5, 5.0, boxstyle="round,pad=0.05,rounding_size=0.2",
                                    facecolor="#f9fafb", edgecolor="#d1d5db"))
        ax.text(x + 1.75, 4.95, title, ha="center", fontsize=10, fontweight="bold", color=INK)
        ax.text(x + 1.75, 1.05, body, ha="center", va="bottom", fontsize=7.0, color=GREY, linespacing=1.3)
        if k < 3:
            ax.add_patch(FancyArrowPatch((x + 3.58, 2.9), (x + 3.98, 2.9), arrowstyle="-|>",
                                         mutation_scale=12, color=INK))
    # icons
    ax.text(1.95, 3.35, r"$\partial C/\partial t = D\,\partial^2 C/\partial x^2$", ha="center", fontsize=9.5,
            color=INK)
    for i in range(2):
        for j in range(3):
            _mini_cv(ax, 4.55 + j * 0.95, 2.95 + i * 0.85, 0.8, 0.65)
            _mini_cv(ax, 8.55 + j * 0.95, 2.95 + i * 0.85, 0.8, 0.65, noisy=True, seed=3 * i + j)
    layers = [5, 4, 3, 2]
    xs = np.linspace(12.75, 15.15, len(layers))
    coords = []
    for xl, n in zip(xs, layers):
        ys = np.linspace(4.35 - 0.0, 2.75, n) if n > 1 else [3.55]
        coords.append([(xl, y) for y in ys])
    for a, b in zip(coords[:-1], coords[1:]):
        for p in a:
            for q in b:
                ax.plot([p[0], q[0]], [p[1], q[1]], color="#cbd5e1", lw=0.5, zorder=1)
    for li, layer in enumerate(coords):
        for p in layer:
            ax.add_patch(Circle(p, 0.11, color=ORANGE if li == len(coords) - 1 else BLUE, zorder=2))
    save(fig, "fig_training_pipeline")


def pipeline_strip():
    """Icon-only horizontal strip matching slide 11's 4 caption columns."""
    fig, ax = plt.subplots(figsize=(9.6, 2.2))
    ax.set_xlim(0, 16)
    ax.set_ylim(0, 3.6)
    ax.axis("off")
    xs_box = [0.2, 4.2, 8.2, 12.2]
    for k, x in enumerate(xs_box):
        ax.add_patch(FancyBboxPatch((x, 0.25), 3.35, 3.1, boxstyle="round,pad=0.04,rounding_size=0.18",
                                    facecolor="#fffdf8", edgecolor="#d1d5db", lw=1.1))
        if k < 3:
            ax.add_patch(FancyArrowPatch((x + 3.45, 1.8), (x + 3.92, 1.8), arrowstyle="-|>",
                                         mutation_scale=13, color=INK, lw=1.2))
    # 1. Equations
    eqs = [r"$\partial C/\partial t = D\,\partial^2 C/\partial x^2 + R$",
           r"$k_f = k^\circ e^{-\alpha f(E - E^{\circ\prime})}$",
           r"$\Lambda,\; K,\; \alpha,\; D_R/D_O$"]
    for y, eq in zip([2.55, 1.75, 0.95], eqs):
        ax.text(1.88, y, eq, ha="center", va="center", fontsize=8.8, color=INK)
    # 2. Clean CVs & 3. Roughened CVs
    for i in range(2):
        for j in range(3):
            _mini_cv(ax, 4.45 + j * 0.98, 0.65 + i * 1.25, 0.85, 0.95)
            _mini_cv(ax, 8.45 + j * 0.98, 0.65 + i * 1.25, 0.85, 0.95, noisy=True, seed=3 * i + j)
    # 4. Neural network
    layers = [5, 4, 3, 3]
    xs = np.linspace(12.7, 15.05, len(layers))
    coords = []
    for xl, n in zip(xs, layers):
        ys = np.linspace(2.95, 0.65, n)
        coords.append([(xl, y) for y in ys])
    for a, b in zip(coords[:-1], coords[1:]):
        for p in a:
            for q in b:
                ax.plot([p[0], q[0]], [p[1], q[1]], color="#cbd5e1", lw=0.6, zorder=1)
    for li, layer in enumerate(coords):
        for p in layer:
            ax.add_patch(Circle(p, 0.13, color=ORANGE if li == len(coords) - 1 else BLUE, zorder=2))
    save(fig, "fig_training_pipeline_strip")


if __name__ == "__main__":
    three_electrode_cell()
    diffusion_layer()
    diffusion_layer_wide()
    pipeline()
    pipeline_strip()
