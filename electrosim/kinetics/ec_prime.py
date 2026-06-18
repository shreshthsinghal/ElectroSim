# electrosim/kinetics/ec_prime.py
# Parameter extraction and FOWA for EC' cyclic voltammograms

import numpy as np
from scipy.optimize import curve_fit


# ── HELPERS ───────────────────────────────────────────────────────────────────

def split_scans(epsilon, psi):
    """Split voltammogram into forward (cathodic) and reverse (anodic) scans."""
    switch = np.argmin(epsilon)
    return (epsilon[:switch+1], psi[:switch+1],
            epsilon[switch:],   psi[switch:])


def find_cathodic_peak(eps_fwd, psi_fwd):
    """Find cathodic peak: max psi and its potential on the forward scan."""
    idx = np.argmax(psi_fwd)
    return float(eps_fwd[idx]), float(psi_fwd[idx])


def find_plateau(eps_fwd, psi_fwd, eps_threshold=-2.5):
    """
    Find catalytic plateau: mean psi at deeply negative potentials.
    Returns None if no clear plateau exists (low lambda).
    """
    mask = eps_fwd < eps_threshold
    if np.sum(mask) < 10:
        return None
    segment  = psi_fwd[mask]
    mean_seg = float(np.mean(segment))
    if mean_seg <= 0:
        return None
    if np.std(segment) / mean_seg < 0.05:
        return mean_seg
    return float(np.max(segment))


def find_half_wave(eps_fwd, psi_fwd, psi_cat):
    """Half-wave potential: epsilon where psi = psi_cat/2 on the rising wave."""
    half = psi_cat / 2.0
    mask = (eps_fwd > -3.5) & (eps_fwd < 1.0)
    eps_r = eps_fwd[mask]
    psi_r = psi_fwd[mask]

    if len(psi_r) < 2:
        return None

    diffs     = psi_r - half
    crossings = np.where(np.diff(np.sign(diffs)))[0]

    if len(crossings) == 0:
        return None

    i = crossings[0]
    if i + 1 >= len(eps_r):
        return None

    x1, y1 = eps_r[i],   psi_r[i]
    x2, y2 = eps_r[i+1], psi_r[i+1]
    if y2 == y1:
        return float(x1)
    return float(x1 + (half - y1) * (x2 - x1) / (y2 - y1))


# ── SIMPLE EXTRACTION ─────────────────────────────────────────────────────────

def extract_all(result, scan_rate=None, n_electrons=1, T=298.15):
    """
    Extract key parameters from a CV simulation result.

    Parameters:
        result      : dict from simulate_* (epsilon, psi, lambda)
        scan_rate   : physical scan rate v in V/s (needed for k_cat)
        n_electrons : number of electrons n (default 1)
        T           : temperature in K       (default 298.15 = 25 C)
    """
    epsilon = result['epsilon']
    psi     = result['psi']
    lam_in  = result.get('lambda', 0.0)

    eps_fwd, psi_fwd, eps_rev, psi_rev = split_scans(epsilon, psi)

    params = {'lambda_input': lam_in}

    # Cathodic peak
    eps_pk, psi_pk = find_cathodic_peak(eps_fwd, psi_fwd)
    params['psi_peak']     = psi_pk
    params['epsilon_peak'] = eps_pk

    # Catalytic plateau
    psi_cat = find_plateau(eps_fwd, psi_fwd)
    params['psi_cat'] = psi_cat

    # Lambda extraction: psi_cat ≈ sqrt(lambda)  →  lambda = psi_cat^2
    if psi_cat is not None:
        params['lambda_extracted'] = psi_cat ** 2
        if lam_in > 0:
            params['lambda_error_pct'] = (
                abs(params['lambda_extracted'] - lam_in) / lam_in * 100
            )

    # Half-wave potential
    if psi_cat is not None:
        params['epsilon_half'] = find_half_wave(eps_fwd, psi_fwd, psi_cat)

    # Anodic peak
    if len(psi_rev) > 0:
        idx_an = int(np.argmin(psi_rev))
        params['psi_anodic']     = float(psi_rev[idx_an])
        params['epsilon_anodic'] = float(eps_rev[idx_an])

    # Peak separation
    if 'epsilon_anodic' in params:
        params['delta_epsilon'] = params['epsilon_anodic'] - eps_pk

    # k_cat in physical units
    R, F = 8.314, 96485.0
    if scan_rate is not None and 'lambda_extracted' in params:
        params['k_cat'] = (
            params['lambda_extracted'] * n_electrons * F * scan_rate / (R * T)
        )

    return params


# ── FOWA (Foot of the Wave Analysis) ─────────────────────────────────────────

def _sigmoid(epsilon, psi_cat, epsilon_half):
    """Catalytic wave sigmoid model: psi = psi_cat / (1 + exp(e - e_half))"""
    return psi_cat / (1.0 + np.exp(epsilon - epsilon_half))


def fowa(result, scan_rate=None, n_electrons=1, T=298.15,
         eps_low=-4.0, eps_high=1.5,
         psi_frac_min=0.02, psi_frac_max=0.92):
    """
    Foot of the Wave Analysis (FOWA).

    Fits the sigmoid model to the rising portion of the catalytic forward scan.
    More accurate than the simple plateau method, especially at moderate lambda.

    Parameters:
        result       : dict from simulate_*
        scan_rate    : scan rate in V/s (for k_cat)
        n_electrons  : number of electrons
        T            : temperature in K
        eps_low      : lower bound of fitting region
        eps_high     : upper bound of fitting region
        psi_frac_min : exclude points below this fraction of psi_max
        psi_frac_max : exclude points above this fraction of psi_max

    Returns dict with psi_cat, epsilon_half, lambda_fowa, k_cat, etc.
    Returns None if the fit fails.
    """
    epsilon = result['epsilon']
    psi     = result['psi']
    lam_in  = result.get('lambda', 0.0)

    switch_idx = np.argmin(epsilon)
    eps_fwd    = epsilon[:switch_idx+1]
    psi_fwd    = psi[:switch_idx+1]

    psi_max = float(np.max(psi_fwd))
    if psi_max <= 0:
        return None

    # Select fitting region
    mask = (
        (eps_fwd >= eps_low) &
        (eps_fwd <= eps_high) &
        (psi_fwd > psi_frac_min * psi_max) &
        (psi_fwd < psi_frac_max * psi_max)
    )

    eps_fit = eps_fwd[mask]
    psi_fit = psi_fwd[mask]

    if len(eps_fit) < 10:
        return None

    # Initial guess for curve_fit
    half_idx   = int(np.argmin(np.abs(psi_fwd - psi_max / 2.0)))
    eps_half_0 = float(eps_fwd[half_idx])
    p0         = [psi_max, eps_half_0]

    try:
        popt, pcov = curve_fit(
            _sigmoid, eps_fit, psi_fit,
            p0=p0,
            bounds=([0.0, -5.0], [psi_max * 2.0, 5.0]),
            maxfev=10000
        )
    except (RuntimeError, ValueError):
        return None

    psi_cat_fit, eps_half_fit = popt
    perr = np.sqrt(np.diag(pcov))

    R, F = 8.314, 96485.0

    out = {
        'psi_cat'      : float(psi_cat_fit),
        'epsilon_half' : float(eps_half_fit),
        'psi_cat_err'  : float(perr[0]),
        'eps_half_err' : float(perr[1]),
        'lambda_fowa'  : float(psi_cat_fit ** 2),
        'lambda_input' : lam_in,
        'eps_fwd'      : eps_fwd,
        'psi_fwd'      : psi_fwd,
        'psi_fitted'   : _sigmoid(eps_fwd, psi_cat_fit, eps_half_fit),
    }

    if lam_in > 0:
        out['lambda_error_pct'] = abs(out['lambda_fowa'] - lam_in) / lam_in * 100

    if scan_rate is not None:
        out['k_cat'] = out['lambda_fowa'] * n_electrons * F * scan_rate / (R * T)

    return out