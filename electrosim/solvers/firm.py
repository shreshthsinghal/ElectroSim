# electrosim/solvers/firm.py
# FIRM - CN on sinh-stretched non-uniform grid
# Fine resolution near electrode, coarse far away
# Publication novelty: N=50 matches EFD/CN at N=200

import numpy as np
from scipy.linalg import solve_banded

def simulate_firm(lambda_val=0.0, N_chi=50, D_M=1.0, gamma=4.0):
    """
    FIRM Algorithm on sinh non-uniform grid.

    Parameters:
        lambda_val : catalytic rate parameter
        N_chi      : grid points (50 is enough - vs 200 for EFD/CN)
        D_M        : stability parameter
        gamma      : grid stretching factor (larger = finer near electrode)
    """

    # ── 1. SINH GRID ────────────────────────────────────────────────────────
    chi_max = 6.0
    idx  = np.arange(N_chi, dtype=float)
    chi  = chi_max * np.sinh(gamma * idx / (N_chi - 1)) / np.sinh(gamma)

    # Grid spacings
    h   = np.diff(chi)              # h[i] = chi[i+1] - chi[i]
    h_L = h[:-1]                    # left spacing at each interior point
    h_R = h[1:]                     # right spacing at each interior point

    # ── 2. NON-UNIFORM SECOND DERIVATIVE COEFFICIENTS ───────────────────────
    a =  2.0 / (h_L * (h_L + h_R))   # coefficient of C[i-1]
    b = -2.0 / (h_L * h_R)            # coefficient of C[i]
    c =  2.0 / (h_R * (h_L + h_R))   # coefficient of C[i+1]

    # ── 3. TIME STEP (based on finest spacing near electrode) ────────────────
    delta_tau = D_M * h[0] ** 2

    # ── 4. INITIALIZE ────────────────────────────────────────────────────────
    C_O = np.ones(N_chi)
    C_R = np.zeros(N_chi)

    # ── 5. BUILD TRIDIAGONAL MATRIX (once - reused every step) ──────────────
    dt2   = delta_tau / 2.0
    N_int = N_chi - 2

    lower = -dt2 * a          # sub-diagonal
    main  = 1.0 - dt2 * b     # main diagonal
    upper = -dt2 * c          # super-diagonal

    ab = np.zeros((3, N_int))
    ab[0, 1:]  = upper[:-1]   # upper diagonal
    ab[1, :]   = main          # main diagonal
    ab[2, :-1] = lower[1:]    # lower diagonal

    # ── 6. STORAGE ───────────────────────────────────────────────────────────
    epsilon_list = []
    psi_list     = []

    # ── 7. CORE STEP ─────────────────────────────────────────────────────────
    def firm_step(eps):
        nonlocal C_O, C_R

        exp_e    = np.exp(-eps)
        C_O_surf = 1.0 / (1.0 + exp_e)
        C_R_surf = exp_e  / (1.0 + exp_e)

        cat = lambda_val * delta_tau * C_R[1:-1]

        # RHS for C_O
        rhs_O      = C_O[1:-1] + dt2*(a*C_O[:-2] + b*C_O[1:-1] + c*C_O[2:]) + cat
        rhs_O[0]  += dt2 * a[0]   * C_O_surf   # electrode BC
        rhs_O[-1] += dt2 * c[-1]  * 1.0         # bulk BC

        # RHS for C_R
        rhs_R      = C_R[1:-1] + dt2*(a*C_R[:-2] + b*C_R[1:-1] + c*C_R[2:]) - cat
        rhs_R[0]  += dt2 * a[0]   * C_R_surf
        rhs_R[-1] += dt2 * c[-1]  * 0.0

        # Solve tridiagonal systems
        C_O_int = solve_banded((1, 1), ab, rhs_O)
        C_R_int = solve_banded((1, 1), ab, rhs_R)

        # Assemble
        C_O_new        = np.empty(N_chi)
        C_O_new[0]     = C_O_surf
        C_O_new[1:-1]  = C_O_int
        C_O_new[-1]    = 1.0

        C_R_new        = np.empty(N_chi)
        C_R_new[0]     = C_R_surf
        C_R_new[1:-1]  = C_R_int
        C_R_new[-1]    = 0.0

        C_O, C_R = C_O_new, C_R_new

        # Current using actual first spacing
        psi = (C_O[1] - C_O[0]) / h[0]
        return psi

    # ── 8. SWEEPS ────────────────────────────────────────────────────────────
    epsilon = 5.0
    while epsilon > -5.0:
        epsilon -= delta_tau
        psi = firm_step(epsilon)
        epsilon_list.append(epsilon)
        psi_list.append(psi)

    while epsilon < 5.0:
        epsilon += delta_tau
        psi = firm_step(epsilon)
        epsilon_list.append(epsilon)
        psi_list.append(psi)

    return {
        'epsilon' : np.array(epsilon_list),
        'psi'     : np.array(psi_list),
        'lambda'  : lambda_val,
        'D_M'     : D_M,
        'N_chi'   : N_chi,
        'gamma'   : gamma,
        'chi'     : chi,
        'h_min'   : h[0],
    }