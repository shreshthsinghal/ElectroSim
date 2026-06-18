# electrosim/solvers/cn.py
# Crank-Nicolson Implicit Solver
# Second-order accurate in time, unconditionally stable

import numpy as np
from scipy.linalg import solve_banded

def simulate_cn(lambda_val=0.0, N_chi=200, D_M=0.45):
    """
    Simulate CV using the Crank-Nicolson implicit method.

    Parameters:
        lambda_val : catalytic rate parameter (0 = reversible)
        N_chi      : number of spatial grid points
        D_M        : stability parameter (any value works for CN)
    """

    # ── 1. GRID SETUP ───────────────────────────────────────────────────────
    chi_max   = 6.0
    delta_chi = chi_max / N_chi
    delta_tau = D_M * delta_chi ** 2

    # ── 2. SWEEP RANGE ──────────────────────────────────────────────────────
    epsilon_start  =  5.0
    epsilon_switch = -5.0

    # ── 3. INITIALIZE ───────────────────────────────────────────────────────
    C_O = np.ones(N_chi)
    C_R = np.zeros(N_chi)

    # ── 4. BUILD TRIDIAGONAL MATRIX (built once, reused every step) ─────────
    alpha = D_M / 2.0
    N_int = N_chi - 2

    # scipy solve_banded format: ab[0]=upper, ab[1]=main, ab[2]=lower
    ab        = np.zeros((3, N_int))
    ab[0, 1:] = -alpha          # upper diagonal
    ab[1, :]  = 1.0 + D_M      # main diagonal
    ab[2,:-1] = -alpha          # lower diagonal

    # ── 5. STORAGE ──────────────────────────────────────────────────────────
    epsilon_list = []
    psi_list     = []

    # ── 6. ONE CN STEP ──────────────────────────────────────────────────────
    def cn_step(eps):
        nonlocal C_O, C_R

        # Nernst BC
        exp_e    = np.exp(-eps)
        C_O_surf = 1.0 / (1.0 + exp_e)
        C_R_surf = exp_e  / (1.0 + exp_e)

        # Catalytic term (explicit)
        cat = lambda_val * delta_tau * C_R[1:-1]

        # ── RHS for C_O ─────────────────────────────────────────────────────
        rhs_O        = alpha*C_O[:-2] + (1.0-D_M)*C_O[1:-1] + alpha*C_O[2:] + cat
        rhs_O[0]    += alpha * C_O_surf   # electrode BC
        rhs_O[-1]   += alpha * 1.0        # bulk BC

        # ── RHS for C_R ─────────────────────────────────────────────────────
        rhs_R        = alpha*C_R[:-2] + (1.0-D_M)*C_R[1:-1] + alpha*C_R[2:] - cat
        rhs_R[0]    += alpha * C_R_surf
        rhs_R[-1]   += alpha * 0.0

        # ── SOLVE BOTH TRIDIAGONAL SYSTEMS ──────────────────────────────────
        C_O_int = solve_banded((1, 1), ab, rhs_O)
        C_R_int = solve_banded((1, 1), ab, rhs_R)

        # ── ASSEMBLE FULL ARRAYS ─────────────────────────────────────────────
        C_O_new        = np.empty(N_chi)
        C_O_new[0]     = C_O_surf
        C_O_new[1:-1]  = C_O_int
        C_O_new[-1]    = 1.0

        C_R_new        = np.empty(N_chi)
        C_R_new[0]     = C_R_surf
        C_R_new[1:-1]  = C_R_int
        C_R_new[-1]    = 0.0

        C_O = C_O_new
        C_R = C_R_new

        return (C_O[1] - C_O[0]) / delta_chi

    # ── 7. FORWARD SWEEP ────────────────────────────────────────────────────
    epsilon = epsilon_start
    while epsilon > epsilon_switch:
        epsilon -= delta_tau
        psi = cn_step(epsilon)
        epsilon_list.append(epsilon)
        psi_list.append(psi)

    # ── 8. REVERSE SWEEP ────────────────────────────────────────────────────
    while epsilon < epsilon_start:
        epsilon += delta_tau
        psi = cn_step(epsilon)
        epsilon_list.append(epsilon)
        psi_list.append(psi)

    return {
        'epsilon' : np.array(epsilon_list),
        'psi'     : np.array(psi_list),
        'lambda'  : lambda_val,
        'D_M'     : D_M,
        'N_chi'   : N_chi,
    }