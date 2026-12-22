"""
Generate clean simulated CVs for all 8 mechanism classes.

Parameter ranges are chosen so that each class shows its diagnostic
signature (e.g. EC with a follow-up rate fast enough to dent the return
peak). Lab artifacts (capacitance, noise, iR, units, offsets) are NOT added
here — they are applied at training time so every epoch sees fresh ones.

Usage: python3 gen.py <per_class> <out.npz> [seed]
"""
import os
import sys
import math
import numpy as np
from multiprocessing import Pool

from sim import (simulate, mech_E, mech_EC, mech_CE, mech_EE, mech_ECE,
                 mech_ECcat, mech_ECEC)

CLASSES = ["Reversible", "Quasi-E", "EC", "CE", "ECE", "EE", "EC'", "ECEC"]
DTHETA = 0.04


def logu(rng, a, b):
    return float(math.exp(rng.uniform(math.log(a), math.log(b))))


def sample(cls: str, rng):
    alpha = rng.uniform(0.35, 0.65)
    start = rng.uniform(5, 12)
    lowest = 0.0
    p = {"alpha": alpha}
    if cls == "Reversible":
        # Matsuda-Ayabe reversibility limit: Λ ≥ 15 (ΔEp ≤ 61 mV)
        p["lam"] = logu(rng, 15, 1e4)
        m = mech_E(p["lam"], alpha)
    elif cls == "Quasi-E":
        # Quasi-reversible (ΔEp ≥ ~64 mV) down to fully irreversible electron transfer.
        # Narrow transition band 8 < Λ < 15 (ΔEp ≈ 61-63.5 mV) is physically
        # indistinguishable from reversible on a single CV under typical iR/noise.
        p["lam"] = logu(rng, 1e-4, 8.0)
        m = mech_E(p["lam"], alpha)
        slow = max(0.0, math.log(1.0 / p["lam"]))
        lowest = -2.0 - slow / alpha
        # usually the window shows the (far-shifted) return peak
        if rng.random() < 0.85:
            start = 3.0 + slow / (1 - alpha) + rng.uniform(1, 6)
    elif cls == "EC":
        p["lam"] = logu(rng, 0.05, 1e4)
        p["k"] = logu(rng, 0.08, 100)
        m = mech_EC(p["lam"], p["k"], alpha)
    elif cls == "CE":
        p["lam"] = logu(rng, 1, 1e4)
        p["keq"] = logu(rng, 1e-3, 0.1)
        # λ_CE = Keq·sqrt(kf+kb); above ~1.5 the CE wave is indistinguishable from E
        lam_ce = logu(rng, 0.08, 1.5)
        p["ksum"] = min((lam_ce / p["keq"]) ** 2, 1e6)
        m = mech_CE(p["lam"], p["keq"], p["ksum"], alpha)
        lowest = -2.0
    elif cls == "EE":
        p["lam1"] = logu(rng, 0.5, 1e4)
        p["lam2"] = logu(rng, 0.5, 1e4)
        # EE is only assigned when the two waves are resolved (≥ 150 mV apart);
        # v2.1 widens the upper separation bound from 360 mV (-14 RT/F) to 668 mV
        # (-26 RT/F) so typical organic 2e- redox carriers (viologens, isoindigos,
        # thiadiazoles, ΔE° ≈ 350–600 mV) lie cleanly inside the training prior.
        p["d2"] = rng.uniform(-26.0, -5.84)
        m = mech_EE(p["lam1"], p["lam2"], p["d2"], alpha)
        lowest = p["d2"]
    elif cls == "ECE":
        p["lam1"] = logu(rng, 0.5, 1e4)
        p["lam2"] = logu(rng, 0.5, 1e4)
        p["k"] = logu(rng, 0.1, 100)
        # C easier to reduce (classic 2e "ECE") or harder (separate 2nd wave)
        p["d2"] = rng.uniform(2, 10) if rng.random() < 0.5 else rng.uniform(-12, -3.5)
        m = mech_ECE(p["lam1"], p["k"], p["lam2"], p["d2"], alpha)
        lowest = min(0.0, p["d2"])
    elif cls == "EC'":
        p["lam"] = logu(rng, 0.5, 1e4)
        p["k"] = logu(rng, 0.3, 500)
        m = mech_ECcat(p["lam"], p["k"], alpha)
    elif cls == "ECEC":
        p["lam1"] = logu(rng, 0.5, 1e4)
        p["lam2"] = logu(rng, 0.5, 1e4)
        p["k1"] = logu(rng, 0.3, 300)
        p["k2"] = logu(rng, 0.1, 100)
        p["d2"] = rng.uniform(-10, 10)
        m = mech_ECEC(p["lam1"], p["k1"], p["lam2"], p["d2"], p["k2"], alpha)
        lowest = min(0.0, p["d2"])
    else:
        raise ValueError(cls)
    switch = lowest - rng.uniform(6, 16)
    # Real species rarely diffuse equally fast (e.g. Fe2+/Fe3+ ≈ 2x; sampled 0.3-3x).
    # Starting species keeps D = 1; every other species gets its own ratio.
    m.diff = [1.0] + [float(10 ** rng.uniform(-0.5, 0.5)) for _ in range(m.n_species - 1)]
    p["diff"] = m.diff
    return m, start, switch, p


def work(args):
    ci, seed = args
    rng = np.random.default_rng(seed)
    m, start, switch, p = sample(CLASSES[ci], rng)
    th, cur = simulate(m, start, switch, dtheta=0.04, gamma=1.2)
    return ci, np.float32(start), np.float32(switch), cur.astype(np.float32), p


def main():
    per_class = int(sys.argv[1])
    out = sys.argv[2]
    base_seed = int(sys.argv[3]) if len(sys.argv) > 3 else 0
    only = [CLASSES.index(c) for c in sys.argv[4].split(",")] if len(sys.argv) > 4 else range(len(CLASSES))
    jobs = [(ci, base_seed * 10_000_000 + ci * 1_000_000 + k)
            for k in range(per_class) for ci in only]
    labels, starts, switches, curves, params = [], [], [], [], []
    n_workers = min(8, os.cpu_count() or 2)
    with Pool(n_workers) as pool:
        for n, (ci, st, sw, cur, p) in enumerate(pool.imap_unordered(work, jobs, chunksize=8)):
            labels.append(ci); starts.append(st); switches.append(sw)
            curves.append(cur); params.append(repr(p))
            if n % 1000 == 0:
                print(n, "/", len(jobs), flush=True)
    obj = np.empty(len(curves), dtype=object)
    obj[:] = curves
    np.savez_compressed(out, labels=np.array(labels), starts=np.array(starts),
                        switches=np.array(switches), curves=obj,
                        params=np.array(params), classes=np.array(CLASSES))
    print("saved", out, len(curves))


if __name__ == "__main__":
    main()
