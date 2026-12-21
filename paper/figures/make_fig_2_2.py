"""Generate a fine-resolution reversible one-electron CV (report Fig 2.2).

Uses ElectroSim's research simulator (ml/sim.py) with fine potential spacing
(dtheta = 0.01, ~0.26 mV per step) so the displayed peak separation matches the
theoretical value (58.1 mV, Epc ≈ -29 mV, Epa ≈ +29 mV) rather than being
broadened by coarse display sampling.

    python paper/figures/make_fig_2_2.py
"""
import math
import sys
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "ml"))

from sim import Couple, F_RT_mV, Mechanism, simulate  # noqa: E402

INK = "#1f2937"
BLUE = "#1d4ed8"
ORANGE = "#c2410c"
GREY = "#6b7280"

plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "font.size": 10,
    "svg.fonttype": "none",
})


def main():
    # Parameters matching report Fig 2.2 & deck slide 4:
    # 1 mM, D = 1e-5 cm^2/s, A = 0.0707 cm^2, v = 100 mV/s, T = 298.15 K
    c_mol_cm3 = 1e-6
    D = 1e-5
    A = 0.0707
    v = 0.100
    F = 96485.33212
    RT_F = F_RT_mV * 1e-3  # V
    i_scale_uA = F * A * c_mol_cm3 * math.sqrt(D * v / RT_F) * 1e6

    theta_span = 205.0 / F_RT_mV
    mech = Mechanism(n_species=2, bulk=[1.0, 0.0], couples=[Couple(0, 1, 0.0, lam=1e4)])
    theta, psi_iupac = simulate(mech, theta_span, -theta_span, dtheta=0.01)

    E_mV = theta * F_RT_mV
    # Reduction current plotted upwards (matching the website and report Fig 2.2)
    i_uA = -psi_iupac * i_scale_uA
    mid = len(E_mV) // 2

    idx_pc = int(np.argmax(i_uA[:mid]))
    idx_pa = mid + int(np.argmin(i_uA[mid:]))
    Epc, ipc = E_mV[idx_pc], i_uA[idx_pc]
    Epa, ipa = E_mV[idx_pa], i_uA[idx_pa]
    dEp = abs(Epa - Epc)

    fig, ax = plt.subplots(figsize=(6.8, 4.2))
    ax.axhline(0, color="#d1d5db", lw=0.8, zorder=0)
    ax.plot(E_mV, i_uA, color=BLUE, lw=2.0, zorder=2)
    ax.scatter([Epc, Epa], [ipc, ipa], color=ORANGE, s=28, zorder=4)

    # ΔEp bracket above the reduction peak
    y_br = ipc + 3.2
    ax.annotate("", xy=(Epc, y_br), xytext=(Epa, y_br),
                arrowprops=dict(arrowstyle="<->", color=INK, lw=1.0))
    ax.plot([Epc, Epc], [ipc + 0.5, y_br + 0.4], color="#9ca3af", ls=":", lw=0.8)
    ax.plot([Epa, Epa], [ipa + 0.5, y_br + 0.4], color="#9ca3af", ls=":", lw=0.8)
    ax.text((Epc + Epa) / 2, y_br + 0.9, f"ΔEp = {dEp:.1f} mV",
            ha="center", va="bottom", fontsize=9.5, color=INK)

    ax.annotate("forward sweep starts here", xy=(E_mV[0], i_uA[0] + 0.3), xytext=(135, 9.5),
                arrowprops=dict(arrowstyle="->", color=GREY, lw=0.9),
                fontsize=8.5, color=GREY, ha="center")
    ax.annotate(f"Reduction (cathodic) peak\nEpc = {Epc:.1f} mV, ipc = {ipc:.1f} µA",
                xy=(Epc, ipc), xytext=(-135, ipc + 0.5),
                arrowprops=dict(arrowstyle="->", color=ORANGE, lw=1.0),
                fontsize=8.5, color=ORANGE, ha="center")
    ax.annotate(f"Oxidation (anodic) peak\nEpa = +{Epa:.1f} mV, ipa",
                xy=(Epa, ipa), xytext=(-95, ipa - 0.5),
                arrowprops=dict(arrowstyle="->", color=ORANGE, lw=1.0),
                fontsize=8.5, color=ORANGE, ha="center")

    ax.set_xlim(220, -220)  # potential decreases to the right
    ax.set_ylim(-16, ipc + 6.5)
    ax.set_xlabel("Potential, E − E°′ (mV)", color=INK)
    ax.set_ylabel("Current (µA), reduction positive", color=INK)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    fig.tight_layout()
    fig.savefig(OUT / "fig_2_2_reversible_cv.svg", bbox_inches="tight")
    fig.savefig(OUT / "fig_2_2_reversible_cv.png", dpi=300, bbox_inches="tight")
    plt.close(fig)
    print(f"wrote fig_2_2_reversible_cv: Epc={Epc:.2f} mV, Epa={Epa:.2f} mV, dEp={dEp:.2f} mV, ipc={ipc:.2f} uA")


if __name__ == "__main__":
    main()
