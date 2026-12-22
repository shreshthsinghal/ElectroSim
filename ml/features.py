"""
Preprocessing shared by training (Python) and inference (TypeScript port in
src/lib/mechanism/features.ts). Any change here must be mirrored there.

Input: potential (mV) and current (any unit, any sign convention), one or more
cycles, either scan direction. Output: fixed-length feature vector.

Steps
  1. Split into monotonic sweeps; pick the adjacent pair with the largest
     common span (the main forward + reverse sweep).
  2. Mirror oxidation-first scans (E → -E, i → -i) so the forward sweep runs
     toward negative potential.
  3. Fix the current sign so the forward faradaic response is negative
     (handles IUPAC and US conventions).
  4. Subtract the forward starting current, scale by the forward extreme.
  5. Anchor potential at the forward half-wave point (|i| = ½ max) and
     express it in units of RT/F.
  6. Bin-average both sweeps onto a fixed grid.
"""
from __future__ import annotations

import numpy as np

RT_F_MV = 25.693
GRID = np.linspace(32.0, -34.0, 133)    # RT/F units relative to anchor (0.5 step; +822 to -874 mV)
HALF_BIN = 0.25
N_FEATURES = 2 * len(GRID) + 3


def split_sweeps(E: np.ndarray, min_pts: int = 5):
    """Return list of (start, end) index pairs (end exclusive) of monotonic sweeps."""
    d = np.diff(E)
    sgn = np.sign(d)
    # carry direction through flat steps
    last = 0.0
    for k in range(len(sgn)):
        if sgn[k] == 0:
            sgn[k] = last
        else:
            last = sgn[k]
    if len(sgn) and sgn[0] == 0:
        nz = sgn[sgn != 0]
        sgn[sgn == 0] = nz[0] if len(nz) else 1.0
    segs = []
    s = 0
    for k in range(1, len(sgn)):
        if sgn[k] != sgn[k - 1]:
            segs.append([s, k + 1])
            s = k
    segs.append([s, len(E)])
    # merge tiny segments (noise in the potential readback) into the previous one
    merged = []
    for a, b in segs:
        if merged and (b - a) < min_pts:
            merged[-1][1] = b
        else:
            merged.append([a, b])
    return [(a, b) for a, b in merged]


def pick_cycle(E: np.ndarray):
    segs = split_sweeps(E)
    if len(segs) == 1:
        a, b = segs[0]
        return (a, b), None
    best, best_span = 0, -1.0
    for k in range(len(segs) - 1):
        (a1, b1), (a2, b2) = segs[k], segs[k + 1]
        span = min(abs(E[b1 - 1] - E[a1]), abs(E[b2 - 1] - E[a2]))
        if span > best_span * 1.05:          # prefer the earliest near-tie
            best, best_span = k, span
    return segs[best], segs[best + 1]


def _bin_resample(u: np.ndarray, y: np.ndarray) -> np.ndarray:
    order = np.argsort(u, kind="stable")
    us, ys = u[order], y[order]
    out = np.empty(len(GRID))
    for g, gv in enumerate(GRID):
        lo = np.searchsorted(us, gv - HALF_BIN, side="left")
        hi = np.searchsorted(us, gv + HALF_BIN, side="right")
        if hi > lo:
            out[g] = ys[lo:hi].mean()
        else:
            out[g] = np.interp(gv, us, ys)      # clamps to edge values outside
    return out


def featurize(E_mV, I):
    E = np.asarray(E_mV, dtype=float)
    I = np.asarray(I, dtype=float)
    ok = np.isfinite(E) & np.isfinite(I)
    E, I = E[ok], I[ok]
    if len(E) < 20:
        raise ValueError("need at least 20 data points")

    (fa, fb), rev = pick_cycle(E)
    Ef, If = E[fa:fb].copy(), I[fa:fb].copy()
    if rev is not None:
        Er, Ir = E[rev[0]:rev[1]].copy(), I[rev[0]:rev[1]].copy()
    else:
        Er, Ir = Ef[::-1].copy(), If[::-1].copy()

    # 2. forward sweep must go negative
    if Ef[-1] > Ef[0]:
        Ef, Er, If, Ir = -Ef, -Er, -If, -Ir

    # 3. forward faradaic excursion must be negative
    # Use odd-length initial median (1, 3, or 5 pts) to reject single-point turn-on spikes
    n0 = 1 if len(If) < 120 else (3 if len(If) < 240 else 5)
    y0 = float(np.median(If[:n0]))
    if (If - y0).max() > -(If - y0).min():
        If, Ir = -If, -Ir
        y0 = float(np.median(If[:n0]))

    # 4. baseline + scale
    yf = If - y0
    yr = Ir - y0
    scale = -yf.min()
    if not np.isfinite(scale) or scale <= 0:
        raise ValueError("no faradaic response found")
    yf /= scale
    yr /= scale

    # 5. anchor at forward half-wave
    k = int(np.argmax(yf <= -0.5))
    if k == 0:
        e_anchor = Ef[0]
    else:
        t = (-0.5 - yf[k - 1]) / (yf[k] - yf[k - 1])
        e_anchor = Ef[k - 1] + t * (Ef[k] - Ef[k - 1])
    uf = (Ef - e_anchor) / RT_F_MV
    ur = (Er - e_anchor) / RT_F_MV

    ff = _bin_resample(uf, yf)
    fr = _bin_resample(ur, yr)
    u_start = float(np.clip(uf[0], GRID[-1], GRID[0])) / 10.0
    u_switch = float(np.clip(uf[-1], GRID[-1], GRID[0])) / 10.0
    has_rev = 1.0 if rev is not None else 0.0
    return np.concatenate([ff, fr, [u_start, u_switch, has_rev]]).astype(np.float32)


# ── Lab-artifact augmentation (training only) ────────────────────────────────
def augment(theta, cur, rng):
    """Turn a clean dimensionless CV into a realistic 'measured' file.

    v2.1 pure-simulator remediation additions (zero real lab data):
      - Wide pre-wave baseline padding (all 8 classes equally, up to +32 RT/F)
        eliminates the v2.0 `u_start` window-margin shortcut.
      - Prior-cycle decaying reverse-sweep diffusion tail (Cycle >= 2 realism)
        prevents multi-cycle starting tails from mimicking CE pre-waves.
      - Span-normalized sloping background so wide windows stay physically scaled.
    """
    th = np.asarray(theta, dtype=float)
    i = np.asarray(cur, dtype=float).copy()
    imax = float(np.abs(i).max())
    half = len(i) // 2

    # Pre-wave baseline window extension (exact Nernst zero-faradaic region, all classes equally)
    if rng.random() < 0.70:
        pad_th = rng.uniform(2.0, 32.0)
        dth = abs(float(th[1] - th[0])) if len(th) > 1 else 0.04
        n_pad = max(4, int(round(pad_th / max(dth, 0.02))))
        th_new_start = float(th[0]) + pad_th
        th_pre = np.linspace(th_new_start, float(th[0]), n_pad + 1)[:-1]
        i_pre = np.zeros(n_pad, dtype=float)
        # Reverse sweep returns to th_new_start with smooth Cottrell-like decay from i[-1]
        th_post = np.linspace(float(th[-1]), th_new_start, n_pad + 1)[1:]
        s_rel = np.linspace(0.0, pad_th, n_pad)
        i_post = float(i[-1]) / np.sqrt(1.0 + s_rel / 1.5)
        th = np.concatenate([th_pre, th, th_post])
        i = np.concatenate([i_pre, i, i_post])
        half = half + n_pad

    E = th * RT_F_MV + rng.uniform(-600, 600)

    # Prior-cycle (Cycle >= 2) decaying positive diffusion tail at start of forward sweep
    if rng.random() < 0.55:
        a_tail = rng.uniform(0.03, 0.45) * imax
        w_tail = rng.uniform(25.0, 220.0)
        e_start = float(E[0])
        i[:half] += a_tail * np.exp(-np.maximum(0.0, e_start - E[:half]) / w_tail)
        # Match end-of-reverse-sweep continuity toward the same residual tail
        e_end = float(E[-1])
        i[half:] += a_tail * np.exp(-np.maximum(0.0, e_end - E[half:]) / w_tail)

    if rng.random() < 0.6:                                  # uncompensated iR
        rho = rng.uniform(0, 30)
        E = E + rho * i / imax
    if rng.random() < 0.75:                                 # double-layer charging
        c = rng.uniform(0, 0.5) * imax
        i[:half] -= c
        i[half:] += c
    if rng.random() < 0.4:                                  # onset of another process
        # (solvent/electrolyte or a second, unrelated reduction) at the
        # negative edge of the window: an exponential rise toward the switch.
        e_sw = E[half - 1]
        w = rng.uniform(12, 60)
        a = rng.uniform(0.05, 0.6) * imax
        i -= a * np.exp(np.clip((e_sw - E) / w, -50, 0))
    if rng.random() < 0.5:                                  # sloping background (span-normalized)
        span_half = max(abs(float(E[half - 1] - E[0])) / 2.0, 250.0)
        i += rng.uniform(-0.18, 0.18) * imax * (E - E.mean()) / span_half
    sigma = rng.uniform(0, 0.03) if rng.random() < 0.8 else rng.uniform(0.03, 0.06)
    i += rng.normal(0, sigma * imax, size=len(i))           # noise

    step = int(rng.integers(1, 4))                          # sampling density
    E, i = E[::step], i[::step]
    i *= 10 ** rng.uniform(-3, 2)                           # arbitrary units

    if rng.random() < 0.35:                                 # oxidation-first file
        E, i = -E, -i
    if rng.random() < 0.35:                                 # US sign convention
        i = -i
    return E, i


def theta_axis(start, switch, n):
    """Reconstruct the potential axis used by gen.py / sim.simulate."""
    n_steps = n
    sweep = abs(start - switch)
    a = np.linspace(start, switch, n_steps // 2 + 1)[1:]
    b = np.linspace(switch, start, n_steps - n_steps // 2 + 1)[1:]
    return np.concatenate([a, b])
