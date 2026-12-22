# electrosim/solvers/efd.py
# Explicit Finite Difference (EFD) Solver
# lambda = 0  →  Week 1 (reversible, no catalysis)
# lambda > 0  →  Week 2 (EC' catalytic)

import numpy as np

def simulate_efd(lambda_val=0.0, N_chi=200, D_M=0.45):
    """
    Simulate cyclic voltammetry using the EFD method.

    Parameters:
        lambda_val : dimensionless kinetic parameter (0 = reversible)
        N_chi      : number of spatial grid points
        D_M        : stability parameter - must stay <= 0.5
    """

    # ── 1. GRID SETUP ──────────────────────────────────────────────────────
    chi_max   = 6.0                   # how far into solution we simulate
    delta_chi = chi_max / N_chi       # spacing between grid points
    delta_tau = D_M * delta_chi ** 2  # time step size

    # ── 2. POTENTIAL SWEEP RANGE ────────────────────────────────────────────
    epsilon_start  =  5.0   # start here (no reduction happening)
    epsilon_switch = -5.0   # sweep to here (full reduction)

    # ── 3. INITIALIZE CONCENTRATIONS ────────────────────────────────────────
    C_O = np.ones(N_chi)    # all oxidized species at the start
    C_R = np.zeros(N_chi)   # no reduced species at the start

    # ── 4. STORAGE ──────────────────────────────────────────────────────────
    epsilon_list = []
    psi_list     = []

    # ── 5. FORWARD SWEEP ────────────────────────────────────────────────────
    epsilon = epsilon_start

    while epsilon > epsilon_switch:

        # Nernst equation - sets surface concentrations
        exp_term = np.exp(-epsilon)
        C_O_surf = 1.0 / (1.0 + exp_term)
        C_R_surf = exp_term / (1.0 + exp_term)

        # Current from surface concentration gradient
        psi = (C_O[1] - C_O_surf) / delta_chi
        epsilon_list.append(epsilon)
        psi_list.append(psi)

        # Update interior grid points
        C_O_new = C_O.copy()
        C_R_new = C_R.copy()

        for i in range(1, N_chi - 1):
            diff_O    = D_M * (C_O[i+1] - 2*C_O[i] + C_O[i-1])
            diff_R    = D_M * (C_R[i+1] - 2*C_R[i] + C_R[i-1])
            cat_term  = lambda_val * delta_tau * C_R[i]  # zero when lambda=0

            C_O_new[i] = C_O[i] + diff_O + cat_term
            C_R_new[i] = C_R[i] + diff_R - cat_term

        # Boundary conditions
        C_O_new[0]  = C_O_surf  # electrode surface (Nernst)
        C_R_new[0]  = C_R_surf
        C_O_new[-1] = 1.0       # bulk - always unchanged
        C_R_new[-1] = 0.0

        C_O      = C_O_new
        C_R      = C_R_new
        epsilon -= delta_tau    # move potential forward

    # ── 6. REVERSE SWEEP ────────────────────────────────────────────────────
    while epsilon < epsilon_start:

        exp_term = np.exp(-epsilon)
        C_O_surf = 1.0 / (1.0 + exp_term)
        C_R_surf = exp_term / (1.0 + exp_term)

        psi = (C_O[1] - C_O_surf) / delta_chi
        epsilon_list.append(epsilon)
        psi_list.append(psi)

        C_O_new = C_O.copy()
        C_R_new = C_R.copy()

        for i in range(1, N_chi - 1):
            diff_O   = D_M * (C_O[i+1] - 2*C_O[i] + C_O[i-1])
            diff_R   = D_M * (C_R[i+1] - 2*C_R[i] + C_R[i-1])
            cat_term = lambda_val * delta_tau * C_R[i]

            C_O_new[i] = C_O[i] + diff_O + cat_term
            C_R_new[i] = C_R[i] + diff_R - cat_term

        C_O_new[0]  = C_O_surf
        C_R_new[0]  = C_R_surf
        C_O_new[-1] = 1.0
        C_R_new[-1] = 0.0

        C_O      = C_O_new
        C_R      = C_R_new
        epsilon += delta_tau    # move potential backward

    # ── 7. RETURN RESULTS ───────────────────────────────────────────────────
    return {
        'epsilon' : np.array(epsilon_list),
        'psi'     : np.array(psi_list),
        'lambda'  : lambda_val,
        'D_M'     : D_M,
        'N_chi'   : N_chi,
    }