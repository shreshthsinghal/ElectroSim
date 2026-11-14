"""
General cyclic-voltammetry simulator for ElectroSim's mechanism engine.

Dimensionless formulation (equal diffusion coefficients, planar electrode,
semi-infinite diffusion, T = 298 K):

    x   in units of sqrt(D RT / F v)
    t   in units of RT / (F v)          (so the potential moves 1 unit / unit time)
    θ = F (E - E°₁) / RT                (25.69 mV per unit)
    ψ = i / (F A C* sqrt(D F v / RT))   (dimensionless current, reduction positive)
    Λ = k° / sqrt(D F v / RT)           (heterogeneous rate)
    K = k RT / (F v)                    (homogeneous first-order rate)

Every mechanism is written as species + one-electron couples (Butler-Volmer)
+ first-order homogeneous reactions, so each implicit time step is a single
banded linear solve. Catalytic steps (EC', ECEC) use pseudo-first-order
substrate kinetics (substrate in excess), which is the standard limit.

Sign convention of the returned current: IUPAC (cathodic = negative).
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np
from scipy.linalg import solve_banded

F_RT_mV = 25.693  # RT/F in mV at 298.15 K


@dataclass
class Couple:
    ox: int            # species index of the oxidised form
    red: int           # species index of the reduced form
    theta0: float      # formal potential (dimensionless, relative to E°₁)
    lam: float         # Λ, dimensionless k°
    alpha: float = 0.5


@dataclass
class Reaction:
    src: int           # species consumed
    dst: int | None    # species produced (None = electro-inactive product, not tracked)
    k: float           # dimensionless first-order rate


@dataclass
class Mechanism:
    n_species: int
    bulk: list[float]
    couples: list[Couple]
    reactions: list[Reaction] = field(default_factory=list)
    diff: list[float] | None = None    # D_s / D_A per species (default all 1)


def _grid(t_total: float, h0: float, gamma: float):
    """Exponentially expanding grid out to 6·sqrt(t_total) + margin."""
    xmax = 6.0 * math.sqrt(t_total) + 5.0
    xs = [0.0]
    h = h0
    while xs[-1] < xmax:
        xs.append(xs[-1] + h)
        h *= gamma
    return np.array(xs)


def simulate(
    mech: Mechanism,
    theta_start: float,
    theta_switch: float,
    dtheta: float = 0.02,
    h0: float | None = None,
    gamma: float = 1.12,
):
    """Run one CV cycle start → switch → start. Returns (theta, current)."""
    S = mech.n_species
    sweep = abs(theta_start - theta_switch)
    t_total = 2.0 * sweep

    # Grid must resolve the thinnest reaction layer (≈ 1/sqrt(K)).
    kmax = max([r.k for r in mech.reactions] + [1.0])
    if h0 is None:
        h0 = min(0.02, 0.15 / math.sqrt(kmax))
    x = _grid(t_total, h0, gamma)
    N = len(x) - 1                       # unknown nodes 0..N-1, node N = bulk
    h = np.diff(x)                       # h[i] = x[i+1] - x[i]

    n_steps = int(round(2 * sweep / dtheta))
    dt = 2 * sweep / n_steps
    thetas = np.concatenate([
        np.linspace(theta_start, theta_switch, n_steps // 2 + 1)[1:],
        np.linspace(theta_switch, theta_start, n_steps - n_steps // 2 + 1)[1:],
    ])

    bulk = np.array(mech.bulk, dtype=float)
    dif = np.ones(S) if mech.diff is None else np.array(mech.diff, dtype=float)
    M = N * S
    idx = lambda i, s: i * S + s          # node-major ordering → bandwidth S

    # ── Base (potential-independent) matrix in dense-banded form ────────────
    l = u = S
    ab = np.zeros((l + u + 1, M))

    def add(r, c, v):
        ab[u + r - c, c] += v

    # Interior nodes 1..N-1
    for i in range(1, N):
        hm, hp = h[i - 1], h[i]
        cm = 2.0 / (hm * (hm + hp))
        cp = 2.0 / (hp * (hm + hp))
        for s in range(S):
            r = idx(i, s)
            add(r, r, 1.0 / dt + dif[s] * (cm + cp))
            add(r, idx(i - 1, s), -dif[s] * cm)
            if i + 1 < N:
                add(r, idx(i + 1, s), -dif[s] * cp)
    # Surface control volume (node 0), width h0/2
    w0 = h[0] / 2.0
    for s in range(S):
        r = idx(0, s)
        add(r, r, w0 / dt + dif[s] / h[0])
        add(r, idx(1, s), -dif[s] / h[0])
    # Homogeneous reactions (first order, implicit)
    for rx in mech.reactions:
        for i in range(N):
            wt = w0 if i == 0 else 1.0
            add(idx(i, rx.src), idx(i, rx.src), wt * rx.k)
            if rx.dst is not None:
                add(idx(i, rx.dst), idx(i, rx.src), -wt * rx.k)

    # Far-field contribution to RHS for node N-1 (bulk Dirichlet)
    hm, hp = h[N - 2], h[N - 1]
    cp_last = 2.0 / (hp * (hm + hp))

    c = np.tile(bulk, N)
    weights = np.full(M, 1.0)
    weights[:S] = w0
    psi = np.empty(n_steps)

    for n, th in enumerate(thetas):
        A = ab.copy()
        # Butler-Volmer flux at the surface for each couple (linear in conc.)
        kf_list = []
        for cp_ in mech.couples:
            xi = th - cp_.theta0
            xi = max(min(xi, 60.0), -60.0)
            kf = cp_.lam * math.exp(-cp_.alpha * xi)
            kb = cp_.lam * math.exp((1.0 - cp_.alpha) * xi)
            kf_list.append((kf, kb))
            o, rd = idx(0, cp_.ox), idx(0, cp_.red)
            # ox: -j = -(kf c_o - kb c_r);  red: +j
            A[u + o - o, o] += kf
            A[u + o - rd, rd] -= kb
            A[u + rd - o, o] -= kf
            A[u + rd - rd, rd] += kb
        rhs = weights * c / dt
        for s in range(S):
            rhs[idx(N - 1, s)] += dif[s] * cp_last * bulk[s]
        c = solve_banded((l, u), A, rhs, overwrite_ab=True, check_finite=False)
        j_total = 0.0
        for cp_, (kf, kb) in zip(mech.couples, kf_list):
            j_total += kf * c[idx(0, cp_.ox)] - kb * c[idx(0, cp_.red)]
        psi[n] = j_total

    # IUPAC: reduction current is negative
    return thetas, -psi


# ── Mechanism builders ───────────────────────────────────────────────────────
# Species 0 is always the starting oxidised form "A" (couple 1 at θ = 0).

def mech_E(lam, alpha=0.5):
    return Mechanism(2, [1, 0], [Couple(0, 1, 0.0, lam, alpha)])


def mech_EC(lam, k, alpha=0.5):
    return Mechanism(2, [1, 0], [Couple(0, 1, 0.0, lam, alpha)], [Reaction(1, None, k)])


def mech_CE(lam, keq, ksum, alpha=0.5):
    """Z ⇌ A (kf, kb; Keq = kf/kb = [A]/[Z]),  A + e ⇌ B.  Species: A=0, B=1, Z=2."""
    kf = ksum * keq / (1 + keq)
    kb = ksum / (1 + keq)
    a0 = keq / (1 + keq)
    z0 = 1 / (1 + keq)
    return Mechanism(
        3, [a0, 0, z0], [Couple(0, 1, 0.0, lam, alpha)],
        [Reaction(2, 0, kf), Reaction(0, 2, kb)],
    )


def mech_EE(lam1, lam2, dtheta2, alpha=0.5):
    """A + e ⇌ B (θ=0),  B + e ⇌ C (θ = dθ2 < 0)."""
    return Mechanism(3, [1, 0, 0], [Couple(0, 1, 0.0, lam1, alpha), Couple(1, 2, dtheta2, lam2, alpha)])


def mech_ECE(lam1, k, lam2, dtheta2, alpha=0.5):
    """A + e ⇌ B,  B → C (k),  C + e ⇌ D (θ = dθ2)."""
    return Mechanism(
        4, [1, 0, 0, 0],
        [Couple(0, 1, 0.0, lam1, alpha), Couple(2, 3, dtheta2, lam2, alpha)],
        [Reaction(1, 2, k)],
    )


def mech_ECcat(lam, kcat, alpha=0.5):
    """EC': A + e ⇌ B,  B + S → A (pseudo-first-order kcat)."""
    return Mechanism(2, [1, 0], [Couple(0, 1, 0.0, lam, alpha)], [Reaction(1, 0, kcat)])


def mech_ECEC(lam1, k1, lam2, dtheta2, k2, alpha=0.5):
    """Two-electron catalytic cycle:
    A + e ⇌ B,  B + S → C (k1),  C + e ⇌ D (θ = dθ2),  D → A + P (k2)."""
    return Mechanism(
        4, [1, 0, 0, 0],
        [Couple(0, 1, 0.0, lam1, alpha), Couple(2, 3, dtheta2, lam2, alpha)],
        [Reaction(1, 2, k1), Reaction(3, 0, k2)],
    )
