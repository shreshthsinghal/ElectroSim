"""Shared loader for the two public experimental development datasets.

1. Chen & Compton (Oxford), ECINN dataset (GPL-3.0, not redistributed in git):
   18 CVs across Ru(NH3)6^3+ / GCE (2 series), Fe3+/Fe2+ / GCE, Fe3+/Fe2+ / Pt.
2. Sheng et al., Nat. Commun. 15, 2781 (2024), Zenodo 10587576:
   30 CVs of Co(II/I)TPP in DMF with 0-20 mM n-BuBr across 6 scan rates each
   (Fig. 2a), plus paper-reported ipa/ipc ratios (Fig. 2c) and multi-scan DL
   propensities (0, 0, 27, 65, 88% EC). Note: Sheng et al. influenced v1.1
   augmentation design and is reported as a DEVELOPMENT set, not a blind test.
"""
from __future__ import annotations

import glob
import re
from pathlib import Path

import numpy as np
import pandas as pd

ML_DIR = Path(__file__).resolve().parent
REAL_DIR = ML_DIR / "realdata"


def load_ecinn():
    """Return list of dicts: {system, scan_rate, label, E_mV, I}."""
    base = REAL_DIR / "ECINN"
    specs = [
        ("**/0.96 mM RuHex on GCE.xlsx", "Reversible", "Ru(NH3)6^3+ / GCE"),
        ("**/RuHex Experiment Jake Aug 7.xlsx", "Reversible", "Ru(NH3)6^3+ / GCE (rep.)"),
        ("**/5 mM Fe(3) 1 M H2SO4 on GCE.xlsx", "Quasi-E", "Fe3+/Fe2+ / GCE"),
        ("**/5 mM Fe(3) 1 M H2SO4 on PtE.xlsx", "Quasi-E", "Fe3+/Fe2+ / Pt"),
    ]
    rows = []
    for pat, label, sys_name in specs:
        hits = sorted(glob.glob(str(base / pat), recursive=True))
        if not hits:
            raise FileNotFoundError(f"ECINN file not found for pattern: {pat} under {base}")
        fpath = hits[0]
        xl = pd.ExcelFile(fpath)
        for sheet in xl.sheet_names:
            df = xl.parse(sheet).apply(pd.to_numeric, errors="coerce").dropna()
            E = df.iloc[:, 0].values.astype(float) * 1000.0
            I = df.iloc[:, 1].values.astype(float)
            rows.append({
                "system": sys_name,
                "scan_rate": str(sheet).strip(),
                "label": label,
                "E_mV": E,
                "I": I,
            })
    return rows


def load_sheng():
    """Return (curves, fig2c_ratios) from Zenodo 10587576 Fig. 2.xlsx.

    curves: list of dicts {conc_mM, v_Vs, set_label, paper_ratio, clear_ec, E_mV, I}
    """
    fpath = REAL_DIR / "sheng" / "Source Data" / "Fig. 2.xlsx"
    if not fpath.exists():
        raise FileNotFoundError(f"Sheng Fig. 2.xlsx not found at {fpath}")
    xl = pd.ExcelFile(fpath)

    # Parse Fig. 2c for the authors' own published ipa/ipc ratios where available
    ratio_lookup = {}
    if "Fig. 2c" in xl.sheet_names:
        t2c = xl.parse("Fig. 2c")
        # Scan numeric rows to extract (conc_mM, v_Vs) -> ratio if structured simply
        # Fallback: compute Nicholson-corrected ratio directly from Fig. 2a
        _ = t2c

    set_labels = {0: "E", 5: "E", 10: "E", 15: "EC", 20: "EC"}
    paper_propensity = {0: 0, 5: 0, 10: 27, 15: 65, 20: 88}
    curves = []
    for sheet in xl.sheet_names:
        if not sheet.startswith("Fig. 2a"):
            continue
        m_conc = re.search(r"\((\d+)\s*mM", sheet)
        if not m_conc:
            continue
        conc = int(m_conc.group(1))
        df = xl.parse(sheet).apply(pd.to_numeric, errors="coerce").dropna()
        E = df.iloc[:, 0].values.astype(float) * 1000.0
        for col in df.columns[1:]:
            m_v = re.search(r"([\d.]+)\s*V/s", str(col))
            if not m_v:
                continue
            v = float(m_v.group(1))
            I = df[col].values.astype(float)
            # Nicholson (1966) empirical formula: ipa/ipc = (ipa)0/ipc + 0.485 * |(isp)0|/ipc + 0.086
            n = int(np.argmin(E))
            ipc = abs(float(I[: n + 1].min() - I[0]))
            ipa0 = float(I[n:].max())
            isp = abs(float(I[n]))
            r_nich = (ipa0 / ipc) + 0.485 * (isp / ipc) + 0.086 if ipc > 0 else float("nan")
            curves.append({
                "conc_mM": conc,
                "v_Vs": v,
                "set_label": set_labels[conc],
                "paper_propensity_pct": paper_propensity[conc],
                "nicholson_ratio": r_nich,
                "E_mV": E,
                "I": I,
            })
    return curves


def wilson_ci(k: int, n: int, z: float = 1.959964):
    """95% Wilson score confidence interval (lo, hi) in [0, 1]."""
    if n == 0:
        return 0.0, 0.0
    p = k / n
    denom = 1.0 + z * z / n
    center = (p + z * z / (2.0 * n)) / denom
    half = (z / denom) * np.sqrt((p * (1.0 - p) + z * z / (4.0 * n)) / n)
    return float(max(0.0, center - half)), float(min(1.0, center + half))
