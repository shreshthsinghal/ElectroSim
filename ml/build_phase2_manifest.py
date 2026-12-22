"""Build and data-integrity-validate the locked Phase 2 blind manifest.

STRICT BLINDNESS GUARANTEE:
  This script NEVER loads `model-weights.json` and NEVER runs mechanism
  classification or OOD scoring. It solely constructs `paper/phase2/blind_manifest.json`
  from peer-reviewed literature labels and verifies that every file parses cleanly
  into finite (E_mV, I) arrays with valid geometry for `featurize()`.

Run:
  python ml/build_phase2_manifest.py
"""
from __future__ import annotations

import csv
import glob
import hashlib
import io
import json
import zipfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

from features import featurize, pick_cycle
from phase2_parsers import PHASE2_ROOT, parse_entry

ML_DIR = Path(__file__).resolve().parent
ROOT = ML_DIR.parent
OUT_DIR = ROOT / "paper" / "phase2"
OUT_DIR.mkdir(parents=True, exist_ok=True)

FROZEN_WEIGHTS_PATH = ROOT / "src" / "lib" / "mechanism" / "model-weights.json"
EXPECTED_SHA256 = "A2FEEF1BBD4A016DC78E0AFA304694EB7092700210C73017BF40410C1A160485"


def make_entry(
    eid: str,
    split: str,
    dataset: str,
    citation: str,
    doi: str,
    license_id: str,
    potentiostat: str,
    system: str,
    condition: str,
    scan_rate_mVs: float | None,
    file_path_rel: str,
    parser: str,
    parse_params: dict,
    true_mechanism: str,
    label_source: str,
    series_id: str | None = None,
    ood_category: str | None = None,
    notes: str = "",
) -> dict:
    return {
        "id": eid,
        "split": split,  # "in_domain", "kinetic_transition", or "ood"
        "dataset": dataset,
        "paper_citation": citation,
        "doi": doi,
        "license": license_id,
        "potentiostat": potentiostat,
        "chemical_system": system,
        "condition": condition,
        "scan_rate_mVs": scan_rate_mVs,
        "series_id": series_id,
        "file_path_rel": file_path_rel,
        "parser": parser,
        "parse_params": parse_params,
        "true_mechanism": true_mechanism,
        "ood_category": ood_category,
        "label_source": label_source,
        "notes": notes,
    }


def build_entries() -> list[dict]:
    entries: list[dict] = []

    # ── 1. nc_79096: CpN3 molecular ORR electrocatalyst (Nat. Commun. 2026) ──
    c_79096 = "Nat. Commun. (2026) — Rapid and selective metal-free O2 reduction to H2O2 using a molecular CpN3 electrocatalyst"
    d_79096 = "10.1038/s41467-026-79096-2"
    f_79096 = "natcomm/nc_79096_CpN3_ORR_ECp_3.zip"
    zm_79096 = "electrochemistry Data/CV/2026-09-17 ORR CV Raw data.xlsx"

    # 1a. Reversible 1e- under N2: Figure S4 7-scan series (excluding zero-padded 0.7 & 0.8 V/s cols 6, 8)
    s4_scans = [
        (0, 100.0), (2, 200.0), (4, 300.0), (10, 500.0),
        (12, 1000.0), (14, 2000.0), (16, 5000.0),
    ]
    for col, sr in s4_scans:
        entries.append(make_entry(
            f"nc79096_CpN3_N2_{int(sr)}mVs", "in_domain", "nc_79096", c_79096, d_79096, "CC-BY-4.0",
            "Gamry", "[CpN3H]2+ (1.0 mM, MeCN)", "N2 atmosphere (Fig. S4)", sr, f_79096,
            "xlsx_cols", {"zip_member": zm_79096, "sheet": "Figure S4", "col_e": col, "col_i": col + 1, "start_row": 2},
            "Reversible", "PMC13785637 Fig. 2A & Fig. S4: reversible 1e- redox couple under N2 (E1/2 = -0.72 V vs Fc+/0)",
            series_id="nc79096_CpN3_N2_multiscan",
        ))
    entries.append(make_entry(
        "nc79096_CpN3_N2_0p2mM", "in_domain", "nc_79096", c_79096, d_79096, "CC-BY-4.0",
        "Gamry", "[CpN3H]2+ (0.2 mM, MeCN)", "N2 atmosphere (Fig. S5 ref)", 100.0, f_79096,
        "xlsx_cols", {"zip_member": zm_79096, "sheet": "Fig 1A and Fig S5 CVs", "col_e": 10, "col_i": 11, "start_row": 2},
        "Reversible", "PMC13785637 Fig. S5: 0.2 mM [CpN3H]2+ reversible 1e- reference wave under N2",
    ))
    entries.append(make_entry(
        "nc79096_CpN3_N2_0p5mM", "in_domain", "nc_79096", c_79096, d_79096, "CC-BY-4.0",
        "Gamry", "[CpN3H]2+ (0.5 mM, MeCN)", "N2 atmosphere (Fig. S20A ref)", 100.0, f_79096,
        "xlsx_cols", {"zip_member": zm_79096, "sheet": "Figure S20", "col_e": 0, "col_i": 1, "start_row": 2},
        "Reversible", "PMC13785637 Fig. S20A: reversible 1e- [CpN3H]2+ wave under N2 prior to TEMPO addition",
    ))

    # 1b. EC: stoichiometric chemical HAT follow-up (TEMPO under N2; air/O2 without strong acid)
    entries.append(make_entry(
        "nc79096_CpN3_TEMPO10mM_EC", "in_domain", "nc_79096", c_79096, d_79096, "CC-BY-4.0",
        "Gamry", "[CpN3H]2+ (0.5 mM) + 10 mM TEMPO", "N2 atmosphere (Fig. S20A, HAT EC)", 100.0, f_79096,
        "xlsx_cols", {"zip_member": zm_79096, "sheet": "Figure S20", "col_e": 2, "col_i": 3, "start_row": 2},
        "EC", "PMC13785637 Fig. S20A & S21: 'indicative of an EC mechanism, where a reversible redox event is followed by an irreversible chemical step' (HAT to TEMPO)",
    ))
    for col, sr, k_dim in [(12, 50.0, 4.4), (14, 100.0, 2.2)]:
        entries.append(make_entry(
            f"nc79096_CpN3_TEMPO1mM_{int(sr)}mVs_EC", "in_domain", "nc_79096", c_79096, d_79096, "CC-BY-4.0",
            "Gamry", "[CpN3H]2+ (1 mM) + 1 mM TEMPO", f"N2 atmosphere (Fig. S21, K={k_dim:.1f})", sr, f_79096,
            "xlsx_cols", {"zip_member": zm_79096, "sheet": "Figure S21", "col_e": col, "col_i": col + 1, "start_row": 2},
            "EC", "PMC13785637 Fig. S21B: Savéant -30 mV/decade Epc shift proves EC mechanism (k_HAT = 8.6 s-1; slow-scan K >= 2.2)",
            series_id="nc79096_CpN3_TEMPO_EC_transition",
        ))
    # Remaining fast-scan Figure S21 points (1-15 V/s, K = 0.22 down to 0.015) tracked separately in kinetic_transition
    for col, sr, k_dim in [(0, 1000.0, 0.22), (2, 2000.0, 0.11), (4, 5000.0, 0.044), (6, 6000.0, 0.037), (8, 10000.0, 0.022), (10, 15000.0, 0.015)]:
        entries.append(make_entry(
            f"nc79096_CpN3_TEMPO1mM_{int(sr)}mVs_trans", "kinetic_transition", "nc_79096", c_79096, d_79096, "CC-BY-4.0",
            "Gamry", "[CpN3H]2+ (1 mM) + 1 mM TEMPO", f"N2 fast-scan kinetic transition (Fig. S21, K={k_dim:.3f})", sr, f_79096,
            "xlsx_cols", {"zip_member": zm_79096, "sheet": "Figure S21", "col_e": col, "col_i": col + 1, "start_row": 2},
            "EC", "PMC13785637 Fig. S21: fast scan rates outrun k_HAT = 8.6 s-1 (K <= 0.22 -> single CV transitions toward E)",
            series_id="nc79096_CpN3_TEMPO_EC_transition",
        ))
    entries.append(make_entry(
        "nc79096_CpN3_air_noAcid_EC", "in_domain", "nc_79096", c_79096, d_79096, "CC-BY-4.0",
        "Gamry", "[CpN3H]2+ (0.2 mM, MeCN)", "Air-saturated, no acid (Fig. S5)", 100.0, f_79096,
        "xlsx_cols", {"zip_member": zm_79096, "sheet": "Fig 1A and Fig S5 CVs", "col_e": 12, "col_i": 13, "start_row": 2},
        "EC", "PMC13785637 Fig. S5: 'CVs of [CpN3H]2+ under N2 become irreversible when saturated with air' (stoichiometric HAT to O2 without acid)",
    ))
    entries.append(make_entry(
        "nc79096_CpN3_O2_TEA_EC", "in_domain", "nc_79096", c_79096, d_79096, "CC-BY-4.0",
        "Gamry", "[CpN3H]2+ (0.2 mM) + 20 mM Et3NH+", "O2 atmosphere, weak acid non-catalytic (Fig. S5)", 100.0, f_79096,
        "xlsx_cols", {"zip_member": zm_79096, "sheet": "Fig 1A and Fig S5 CVs", "col_e": 14, "col_i": 15, "start_row": 2},
        "EC", "PMC13785637 Fig. S5: irreversible reduction with 'negligible current enhancement with Et3NH+ (pKa 18.82)' (non-catalytic stoichiometric reaction)",
    ))

    # 1c. EC': molecular electrocatalytic ORR (O2 + strong acid [p-BrC6H4NH3][BF4])
    for col, tag, cond in [
        (2, "Fig2A_air_100mMacid", "1 mM cat + 100 mM acid, 1 atm air (Fig. 2A)"),
        (4, "Fig2A_O2_100mMacid", "1 mM cat + 100 mM acid, 1 atm O2 (Fig. 2A)"),
    ]:
        entries.append(make_entry(
            f"nc79096_CpN3_ORR_{tag}", "in_domain", "nc_79096", c_79096, d_79096, "CC-BY-4.0",
            "Gamry", "[CpN3H]2+ + [p-BrC6H4NH3][BF4] + O2", cond, 100.0, f_79096,
            "xlsx_cols", {"zip_member": zm_79096, "sheet": "Fig 1A and Fig S5 CVs", "col_e": col, "col_i": col + 1, "start_row": 2},
            "EC'", "PMC13785637 Fig. 2A & 2D: 'FOWA model applied is derived for an EC' catalytic mechanism' (zone K electrocatalytic ORR)",
        ))
    # Fig 2C acid concentration series (excluding corrupted col 6 = 1.6 mM acid with E up to +8.55 V)
    fig2c_cols = [
        (0, "0.2mM"), (2, "0.4mM"), (4, "0.8mM"), (8, "2.4mM"), (10, "3.9mM"), (12, "5.7mM"),
        (14, "7.4mM"), (16, "9.4mM"), (18, "11.3mM"), (20, "13.4mM"), (22, "16.2mM"),
    ]
    for col, acid_lbl in fig2c_cols:
        entries.append(make_entry(
            f"nc79096_CpN3_ORR_Fig2C_{acid_lbl}", "in_domain", "nc_79096", c_79096, d_79096, "CC-BY-4.0",
            "Gamry", "[CpN3H]2+ (0.2 mM) + O2 + acid", f"Fig. 2C acid titration: {acid_lbl} acid", 100.0, f_79096,
            "xlsx_cols", {"zip_member": zm_79096, "sheet": "Acid conc Variation- I Fig 2C", "col_e": col, "col_i": col + 1, "start_row": 2},
            "EC'", "PMC13785637 Fig. 2C-D: FOWA EC' catalytic ORR acid concentration variation (zone K)",
        ))
    # Fig S13 O2 concentration series
    for col, o2_lbl in [(0, "1.24mM"), (2, "2.4mM"), (4, "4.2mM"), (6, "6.3mM")]:
        entries.append(make_entry(
            f"nc79096_CpN3_ORR_FigS13_{o2_lbl}O2", "in_domain", "nc_79096", c_79096, d_79096, "CC-BY-4.0",
            "Gamry", "[CpN3H]2+ (0.2 mM) + 20 mM acid + O2", f"Fig. S13 O2 titration: {o2_lbl} O2", 100.0, f_79096,
            "xlsx_cols", {"zip_member": zm_79096, "sheet": " O2 conc Variation - I FigS13", "col_e": col, "col_i": col + 1, "start_row": 2},
            "EC'", "PMC13785637 Fig. S13: FOWA EC' catalytic ORR O2 concentration variation (zone K)",
        ))
    # Fig S15 catalytic multi-scan series (0.1 to 20 V/s)
    for col, sr in [(0, 100.0), (2, 300.0), (4, 500.0), (6, 1000.0), (8, 2000.0), (10, 5000.0), (12, 10000.0), (14, 20000.0)]:
        entries.append(make_entry(
            f"nc79096_CpN3_ORR_FigS15_{int(sr)}mVs", "in_domain", "nc_79096", c_79096, d_79096, "CC-BY-4.0",
            "Gamry", "[CpN3H]2+ (0.2 mM) + 20 mM acid + O2", f"Fig. S15 catalytic scan-rate series ({sr:g} mV/s)", sr, f_79096,
            "xlsx_cols", {"zip_member": zm_79096, "sheet": "Figure S15", "col_e": col, "col_i": col + 1, "start_row": 1},
            "EC'", "PMC13785637 Fig. S15: electrocatalytic ORR scan-rate variation (EC' FOWA system)",
            series_id="nc79096_CpN3_ORR_multiscan",
        ))
    # Fig S20B catalytic controls
    for col, tag in [(7, "FigS20B_catO2"), (9, "FigS20B_catO2_TEMPO4mM")]:
        entries.append(make_entry(
            f"nc79096_CpN3_ORR_{tag}", "in_domain", "nc_79096", c_79096, d_79096, "CC-BY-4.0",
            "Gamry", "[CpN3H]2+ (0.2 mM) + 20 mM acid + O2", f"{tag}", 100.0, f_79096,
            "xlsx_cols", {"zip_member": zm_79096, "sheet": "Figure S20", "col_e": col, "col_i": col + 1, "start_row": 2},
            "EC'", "PMC13785637 Fig. S20B-C: electrocatalytic ORR under O2 + 20 mM acid (EC')",
        ))
    # 1d. OOD blank GC under N2 (Fig S7 col 0)
    entries.append(make_entry(
        "nc79096_OOD_blankGC_N2", "ood", "nc_79096", c_79096, d_79096, "CC-BY-4.0",
        "Gamry", "Blank glassy carbon in MeCN electrolyte", "N2 atmosphere, no redox analyte (Fig. S7)", 100.0, f_79096,
        "xlsx_cols", {"zip_member": zm_79096, "sheet": "Figure S7", "col_e": 0, "col_i": 1, "start_row": 2},
        "OOD", "PMC13785637 Fig. S7: blank electrolyte control (sk-383-blank-N2-0.1Vs.DTA)",
        ood_category="Capacitive / Blank",
    ))

    # ── 2. nc_45410: Isoindigos EMCC (Nat. Commun. 2024) ─────────────────────
    c_45410 = "Nat. Commun. 15 (2024) — Redox-tunable isoindigos for electrochemically mediated carbon capture"
    d_45410 = "10.1038/s41467-024-45410-z"
    f_45410 = "natcomm/nc_45410_isoindigo_EE_ECE.zip"
    zm_45410 = "Source data/Source data for main figures.xlsx"

    iso_specs = [
        ("Fig. 2c", 0, "IId", "N2", "EE"),
        ("Fig. 2c", 2, "IId", "CO2", "ECE"),
        ("Fig. 4a", 0, "55DMIId", "N2", "EE"),
        ("Fig. 4a", 2, "55DMIId", "CO2", "ECE"),
        ("Fig. 4a", 4, "5BIId", "N2", "EE"),
        ("Fig. 4a", 6, "5BIId", "CO2", "ECE"),
        ("Fig. 4a", 8, "66DBIId", "N2", "EE"),
        ("Fig. 4a", 10, "66DBIId", "CO2", "ECE"),
        ("Fig. 4a", 12, "6MCIId", "N2", "EE"),
        ("Fig. 4a", 14, "6MCIId", "CO2", "ECE"),
        ("Fig. 4a", 16, "55DBIId", "N2", "EE"),
        ("Fig. 4a", 18, "55DBIId", "CO2", "ECE"),
        ("Fig. 4a", 20, "NNDPr66DBIId", "N2", "EE"),
        ("Fig. 4a", 22, "NNDPr66DBIId", "CO2", "ECE"),
    ]
    for sh, col, mol, gas, mech in iso_specs:
        src_txt = (
            "PMC10853560 Fig. 2c & 4a: 'all isoindigos tested display redox couples typical to stepwise two-electron transfer' under N2 (EE)"
            if mech == "EE" else
            "PMC10853560 Fig. 2c & 4a: CO2 binding to IId•- merges stepwise 2e- waves into one ~2x peak via ECE carbon-capture pathway"
        )
        entries.append(make_entry(
            f"nc45410_{mol}_{gas}", "in_domain", "nc_45410", c_45410, d_45410, "CC-BY-4.0",
            "BioLogic VSP", f"{mol} (2.5 mM in DMF/TBAPF6)", f"{gas} atmosphere ({sh})", 50.0, f_45410,
            "xlsx_cols", {"zip_member": zm_45410, "sheet": sh, "col_e": col, "col_i": col + 1, "start_row": 3},
            mech, src_txt,
        ))

    # ── 3. nc_70444: Thiadiazole BPT EMCC (Nat. Commun. 2026) ────────────────
    c_70444 = "Nat. Commun. (2026) — High-efficiency electrochemical air capture enabled by thiadiazole redox carrier"
    d_70444 = "10.1038/s41467-026-70444-w"
    f_70444 = "natcomm/nc_70444_thiadiazole_EE_ECE.xlsx"

    s31_srs = [10, 25, 50, 75, 100, 150, 200, 250, 300]
    for idx, sr in enumerate(s31_srs):
        col_n2 = idx * 2
        entries.append(make_entry(
            f"nc70444_BPT_N2_{sr}mVs", "in_domain", "nc_70444", c_70444, d_70444, "CC-BY-4.0",
            "CHI660E", "BPT (5 mM in DMSO/TBAPF6)", f"N2 atmosphere, Fc-free window (Fig. S31/S28a)", float(sr), f_70444,
            "xlsx_cols", {"sheet": "Fig. S31", "col_e": col_n2, "col_i": col_n2 + 1, "start_row": 4},
            "EE", "PMC13096194 Fig. 1a & Fig. S31: 'Under N2, BPT displays two distinct reduction peaks... reflecting a reversible, stepwise two-electron transfer'",
            series_id="nc70444_BPT_N2_EE_multiscan",
        ))
        col_co2 = 20 + idx * 2
        entries.append(make_entry(
            f"nc70444_BPT_CO2_{sr}mVs", "in_domain", "nc_70444", c_70444, d_70444, "CC-BY-4.0",
            "CHI660E", "BPT (5 mM in DMSO/TBAPF6)", f"Pure CO2 atmosphere, Fc-free window (Fig. S31/S28b = Fig. 2a)", float(sr), f_70444,
            "xlsx_cols", {"sheet": "Fig. S31", "col_e": col_co2, "col_i": col_co2 + 1, "start_row": 4},
            "ECE", "PMC13096194 Fig. 2a & Fig. S31: 'The complexation of BPT with CO2 proceeds via an ECE mechanism... consistent with a typical ECE mechanism (Fig. S31)'",
            series_id="nc70444_BPT_CO2_ECE_multiscan",
        ))
    for col, pct in [(0, "3pct"), (2, "7pct"), (4, "15pct"), (6, "30pct"), (8, "50pct"), (10, "70pct"), (12, "100pct")]:
        entries.append(make_entry(
            f"nc70444_BPT_Fig2d_{pct}CO2", "in_domain", "nc_70444", c_70444, d_70444, "CC-BY-4.0",
            "CHI660E", "BPT (5 mM in DMSO/TBAPF6)", f"Fig. 2d CO2 concentration series: {pct.replace('pct', '%')} CO2 (Fc-free)", 50.0, f_70444,
            "xlsx_cols", {"sheet": "Fig. 2d_x0009_", "col_e": col, "col_i": col + 1, "start_row": 3},
            "ECE", "PMC13096194 Fig. 2d & 5d: BPT merged 2e- wave at >= 3% CO2 proceeding via ECE mechanism",
        ))

    # ── 4. nc_43530: Crown-hydroxylamines ErCi (Nat. Commun. 2023) ───────────
    c_43530 = "Nat. Commun. 14 (2023) — Crown-hydroxylamines are pH-dependent chelating N,O-ligands"
    d_43530 = "10.1038/s41467-023-43530-6"
    f_43530 = "natcomm/nc_43530_hydroxylamine_EC.xlsx"
    entries.append(make_entry(
        "nc43530_cyclamOH4_ox_EC", "in_domain", "nc_43530", c_43530, d_43530, "CC-BY-4.0",
        "Metrohm Autolab", "cyclam(OH)4 in DMSO/TBAPF6 (Pt disk)", "Anodic oxidation (Fig. 8b)", 100.0, f_43530,
        "xlsx_cols", {"sheet": "Fig8b", "col_e": 10, "col_i": 11, "start_row": 1, "scan_col": 4, "scan_value": 1},
        "EC", "PMC10667252 Fig. 8b: 'strong anodic oxidation wave at Eox = 0.98 V... irreversible regardless of the scan rate indicating the ErCi process'",
    ))

    # ── 5. nc_70815: FcMeOH + GDH enzymatic EC' & blanks (Nat. Commun. 2026) ─
    c_70815 = "Nat. Commun. (2026) — Electrochemical tyrosine-click bioconjugation enables multiplexed cytokine sensing"
    d_70815 = "10.1038/s41467-026-70815-3"
    f_70815 = "natcomm/nc_70815_Fc_GDH_ECp.xlsx"
    entries.append(make_entry(
        "nc70815_FcMeOH_noGlc_Rev", "in_domain", "nc_70815", c_70815, d_70815, "CC-BY-4.0",
        "CHI660E", "0.2 mM Ferrocenemethanol (pH 7.8 PB)", "GDH-GCETAD without D-glucose (Fig. 2b)", 100.0, f_70815,
        "xlsx_cols", {"sheet": "Figure 2b", "col_e": 0, "col_i": 2, "start_row": 3},
        "Reversible", "PMC13168333 Fig. 2b: reversible Fc/Fc+ mediator wave in absence of glucose substrate",
    ))
    entries.append(make_entry(
        "nc70815_FcMeOH_GDH_4mMGlc_ECp", "in_domain", "nc_70815", c_70815, d_70815, "CC-BY-4.0",
        "CHI660E", "0.2 mM Ferrocenemethanol + GDH + 4 mM D-glucose", "Enzymatic catalysis on GDH-GCETAD (Fig. 2b)", 100.0, f_70815,
        "xlsx_cols", {"sheet": "Figure 2b", "col_e": 0, "col_i": 1, "start_row": 3},
        "EC'", "PMC13168333 Fig. 2b: 'marked increase in anodic current upon D-glucose addition, confirming catalytic activity' (enzymatic mediated EC')",
    ))
    entries.append(make_entry(
        "nc70815_FeCN6_bareGCE_QuasiE", "in_domain", "nc_70815", c_70815, d_70815, "CC-BY-4.0",
        "CHI660E", "5 mM [Fe(CN)6]3-/4- in 0.1 M KCl / Tris", "Bare GCE probe (Fig. S8b)", 100.0, f_70815,
        "xlsx_cols", {"sheet": "Figure S8b", "col_e": 0, "col_i": 1, "start_row": 3},
        "Quasi-E", "PMC13168333 Fig. S8b: standard [Fe(CN)6]3-/4- inner-sphere quasi-reversible probe on bare GCE",
    ))
    entries.append(make_entry(
        "nc70815_OOD_bareGCE_blank_S8a", "ood", "nc_70815", c_70815, d_70815, "CC-BY-4.0",
        "CHI660E", "Bare GCE in blank buffer", "No redox analyte (Fig. S8a)", 100.0, f_70815,
        "xlsx_cols", {"sheet": "Figure S8a", "col_e": 0, "col_i": 1, "start_row": 3},
        "OOD", "PMC13168333 Fig. S8a: bare GCE capacitive background in buffer",
        ood_category="Capacitive / Blank",
    ))
    entries.append(make_entry(
        "nc70815_OOD_PBS_control_3b", "ood", "nc_70815", c_70815, d_70815, "CC-BY-4.0",
        "CHI660E", "Blank control electrode in 0.1 M PBS", "Control without catalytic product (Fig. 3b)", 100.0, f_70815,
        "xlsx_cols", {"sheet": "Figure 3b", "col_e": 0, "col_i": 3, "start_row": 3},
        "OOD", "PMC13168333 Fig. 3b: blank PBS control capacitive trace",
        ood_category="Capacitive / Blank",
    ))

    # ── 6. aryl_viologens_17671488 (ACS Appl. Energy Mater. 2025) ────────────
    c_1767 = "ACS Appl. Energy Mater. (2025) — Aryl Viologens: Unprecedented Stability of Viologen-Derivatives"
    d_1767 = "10.1021/acsaem.5c02255 (Zenodo 10.5281/zenodo.17671488)"
    f_1767 = "aryl_viologens_17671488/Raw_Data_Set.zip"

    for eid, member, sys_n, mech, sr, sid, lsrc in [
        ("av1767_SPr2V_50mVs", "Raw_Data_Set/Main text/Figure_4(B)/(SPr)2V_50_mV_s.txt", "(SPr)2V in 1 M KCl", "Reversible", 50.0, None, "PMC12661920 Fig. 4B: reversible 1e- sulfopropyl viologen"),
        ("av1767_AV3c_50mVs", "Raw_Data_Set/Supporting Information/Figure_S1/AV-3c.txt", "Aryl viologen AV-3c (pH 14)", "Reversible", 50.0, None, "PMC12661920 Fig. S1: 'good reversible behavior in cyclic voltammetry'"),
        ("av1767_AV3d_50mVs", "Raw_Data_Set/Supporting Information/Figure_S1/AV-3d.txt", "Aryl viologen AV-3d (pH 14)", "Reversible", 50.0, None, "PMC12661920 Fig. S1: 'good reversible behavior in cyclic voltammetry'"),
        ("av1767_AV3e_50mVs", "Raw_Data_Set/Supporting Information/Figure_S1/AV-3e.txt", "Aryl viologen AV-3e (pH 14)", "Reversible", 50.0, None, "PMC12661920 Fig. S1: 'good reversible behavior in cyclic voltammetry'"),
        ("av1767_AV3f_50mVs", "Raw_Data_Set/Supporting Information/Figure_S1/AV-3f.txt", "Aryl viologen AV-3f / B-2,5-DHPV (pH 14)", "Reversible", 50.0, None, "PMC12661920 Fig. S1: 'good reversible behavior in cyclic voltammetry'"),
        ("av1767_K4FeCN6_KClKOH", "Raw_Data_Set/Main text/Figure_4(A)/K4Fe(CN)6_KCl_KOH_50_mV_s.txt", "K4Fe(CN)6 in 1 M KCl + 0.8 M KOH", "Quasi-E", 50.0, None, "PMC12661920 Fig. 4A: textbook inner-sphere quasi-reversible ferrocyanide on GC"),
        ("av1767_K4FeCN6_KCl", "Raw_Data_Set/Main text/Figure_4(B)/K4Fe(CN)6_KCl_50_mV_s.txt", "K4Fe(CN)6 in 1 M KCl", "Quasi-E", 50.0, None, "PMC12661920 Fig. 4B: textbook inner-sphere quasi-reversible ferrocyanide on GC"),
        ("av1767_B25DHPV_2e_EE", "Raw_Data_Set/Supporting Information/Figure_S2/B-2,5-DHPV_(AV-3f).txt", "B-2,5-DHPV (AV-3f) 2e- full window", "EE", 50.0, None, "PMC12661920 Fig. S2: two stepwise 1e- reductions (V2+/V•+ and V•+/V0) of aryl viologen"),
    ]:
        entries.append(make_entry(
            eid, "in_domain", "aryl_viologens_17671488", c_1767, d_1767, "CC-BY-4.0",
            "Metrohm Autolab", sys_n, f"{sr:g} mV/s", sr, f_1767,
            "zip_autolab_txt", {"zip_member": member}, mech, lsrc, series_id=sid,
        ))
    # B-2,5-DHPV 1e- 5-scan series (Figure S5: ΔEp = 110-150 mV -> Quasi-E)
    for sr in [10, 25, 50, 75, 100]:
        entries.append(make_entry(
            f"av1767_B25DHPV_1e_{sr}mVs", "in_domain", "aryl_viologens_17671488", c_1767, d_1767, "CC-BY-4.0",
            "Metrohm Autolab", "B-2,5-DHPV (AV-3f) 1e- couple", f"Fig. S5 scan-rate series ({sr} mV/s)", float(sr), f_1767,
            "zip_autolab_txt", {"zip_member": f"Raw_Data_Set/Supporting Information/Figure_S5/B-2,5-DHPV_{sr}_mV_s.txt"},
            "Quasi-E", "PMC12661920 Fig. S5: 1e- B-2,5-DHPV scan-rate series (ΔEp ~ 110-150 mV across 10-100 mV/s, quasi-reversible)",
            series_id="av1767_B25DHPV_1e_multiscan",
        ))

    # ── 7. tempo_22938928 (Finding the Right TEMPO, Zenodo 22938928) ─────────
    entries.append(make_entry(
        "tempo22938928_MC_TEMPO_50mVs", "in_domain", "tempo_22938928",
        "Zenodo 22938928 — Finding the Right TEMPO: Virtual Screening & Experimental Validation for ARFBs",
        "10.5281/zenodo.22938928", "CC-BY-4.0", "Potentiostat (CSV)", "MC-TEMPO aqueous catholyte",
        "Cycle 2 (50 mV/s)", 50.0, "tempo_22938928/MC-TEMPO_CV.csv",
        "tempo_csv", {"cycle": 2}, "Reversible",
        "Zenodo 22938928 README: reversible 1e- nitroxide/oxoammonium TEMPO catholyte couple (ΔEp ~ 65 mV)",
    ))

    # ── 8. cu_fc_11230180 (ChemRxiv 2023 / Stanek et al., Zenodo 11230180) ───
    entries.append(make_entry(
        "cufc11230180_CuTMGqu_alone", "in_domain", "cu_fc_11230180",
        "Zenodo 11230180 / ChemRxiv 10.26434/chemrxiv-2023-95s19 — [Cu(TMGqu)2]PF6 CV",
        "10.5281/zenodo.11230180", "CC-BY-4.0", "Gamry", "[Cu(TMGqu)2]PF6 (1 mM, MeCN/N2)",
        "100 mV/s, CURVE2 (no Fc)", 100.0,
        "cu_fc_11230180/CV_without_Fc+_Fc_Reference-_DHM-12-CV-1mM-N2_100mVps-No6.zip",
        "zip_gamry_dta", {"zip_member": "DHM-12-CV-1mM-N2_100mVps-No6.DTA", "curve_name": "CURVE2"},
        "Reversible", "Zenodo 11230180: reversible/fast quasi-reversible 1e- Cu(II/I) couple (ΔEp ~ 82 mV)",
    ))

    # ── 9. ni_cyclam_16752252 (Dalton Trans. 2026) ───────────────────────────
    c_1675 = "Dalton Trans. (2026) — Homogeneous redox catalysed reduction of CO2 by nickel cyclam and Cr PDTA"
    d_1675 = "10.1039/d5dt02738a (Zenodo 10.5281/zenodo.16752252)"
    entries.append(make_entry(
        "ni1675_CrPDTA_N2_QuasiE", "in_domain", "ni_cyclam_16752252", c_1675, d_1675, "CC-BY-4.0",
        "BioLogic", "10 mM Cr(PDTA) in 1 M KHCO3 (GCE)", "N2 saturated, cycle 2 (Fig. 1)", 100.0,
        "ni_cyclam_16752252/Figures.zip", "zip_biologic_mpt",
        {"zip_member": "Figures/Figures/Figure 1/19 CV 10 mM Cr PDTA 1 M KHCO3 N2 saturated 0 to -1.7 V 100 mVs-1_C02.mpt", "cycle": 2},
        "Quasi-E", "PMC13112525 Fig. 1: 'poor reversibility of the Cr PDTA voltammetry on glassy carbon' (ΔEp ~ 280 mV)",
    ))
    for eid, zfile, zm, cond in [
        ("ni1675_NiCyclam_KPF6_SI_N2", "ni_cyclam_16752252/Supplementary information data.zip", "Supplementary information data/Ni Cyclam KPF6 CO2R/N2 smaller window 0_1 M KPF6.ids", "Ni(II/III) in 0.1 M KPF6, N2 (SI)"),
        ("ni1675_NiCyclam_KPF6_SI_CO2", "ni_cyclam_16752252/Supplementary information data.zip", "Supplementary information data/Ni Cyclam KPF6 CO2R/CO2 smaller window 0_1 M KPF6.ids", "Ni(II/III) in 0.1 M KPF6, CO2 (SI)"),
        ("ni1675_NiCyclam_Fig4_KPF6_N2", "ni_cyclam_16752252/Figures.zip", "Figures/Figures/Figure 4/Ni Cycalm 2-3 couple/Other salts/1 mM Ni Cyclam 0_1 M KPF6 N2.ids", "Ni(II/III) in 0.1 M KPF6, N2 (Fig. 4)"),
        ("ni1675_NiCyclam_Fig4_KPF6_CO2", "ni_cyclam_16752252/Figures.zip", "Figures/Figures/Figure 4/Ni Cycalm 2-3 couple/Other salts/1 mM Ni Cyclam 0_1 M KPF6 CO2.ids", "Ni(II/III) in 0.1 M KPF6, CO2 (Fig. 4)"),
        ("ni1675_NiCyclam_Fig4_KCl_N2", "ni_cyclam_16752252/Figures.zip", "Figures/Figures/Figure 4/Ni Cycalm 2-3 couple/Other salts/1 mM Ni Cyclam 1 M KCl N2.ids", "Ni(II/III) in 1 M KCl, N2 (Fig. 4)"),
        ("ni1675_NiCyclam_Fig4_KCl_CO2", "ni_cyclam_16752252/Figures.zip", "Figures/Figures/Figure 4/Ni Cycalm 2-3 couple/Other salts/1 mM Ni Cyclam 1 M KCl CO2.ids", "Ni(II/III) in 1 M KCl, CO2 (Fig. 4)"),
    ]:
        entries.append(make_entry(
            eid, "in_domain", "ni_cyclam_16752252", c_1675, d_1675, "CC-BY-4.0",
            "Ivium", "1 mM Ni(cyclam)Cl2 (GCE)", cond, 100.0, zfile,
            "zip_ivium_ids", {"zip_member": zm, "block_idx": -1},
            "Reversible", "PMC13112525 Fig. 4: reversible 1e- Ni(III)/Ni(II) couple of Ni(cyclam)",
        ))

    # ── 10. diaza_rfb_4670042 (Molecules 2021, MIT License, CHI760E) ─────────
    c_4670 = "Molecules 26, 2227 (2021) — Electrochemical Characterization of Aromatic Molecules with 1,4-Diaza Groups"
    d_4670 = "10.3390/molecules26082227 (Zenodo 10.5281/zenodo.4670042)"
    # 7 pyrazine derivatives (Figure 4, 250 mV/s; Pz included once)
    for mol, rel in [
        ("Pz", "diaza_rfb_4670042_gh/Carboxyl_pyrazines/1CV_Pz_scan_rate_RE2_004.txt"),
        ("CPz", "diaza_rfb_4670042_gh/Carboxyl_pyrazines/2CV_CPz_scan_rates_RE2_005.txt"),
        ("BCPz", "diaza_rfb_4670042_gh/Carboxyl_pyrazines/CV_BCPz_scan_rates_RE2_005.txt"),
        ("TCPz", "diaza_rfb_4670042_gh/Carboxyl_pyrazines/CV_TCPz_scan_rates_RE3_005.txt"),
        ("MPz", "diaza_rfb_4670042_gh/Methyl_pyrazines/CV2_MPz_scan_rates_RE2_005.txt"),
        ("DMPz", "diaza_rfb_4670042_gh/Methyl_pyrazines/CV3_DMPz_scan_rate_RE2_005.txt"),
        ("TMPz", "diaza_rfb_4670042_gh/Methyl_pyrazines/CV4_TMPz_scan_rates_RE2_005.txt"),
    ]:
        entries.append(make_entry(
            f"diaza4670_{mol}_250mVs", "in_domain", "diaza_rfb_4670042", c_4670, d_4670, "MIT",
            "CHI760E", f"5 mM {mol} in 0.1 M KOH / 0.9 M KCl (GCE)", "Fig. 4 substituent series (250 mV/s)", 250.0,
            rel, "chi_txt", {}, "Quasi-E",
            "PMC8069459 Fig. 4: 'reversibility of the redox couple was reduced with increasing substituents... slow electrochemical kinetics' (Quasi-E)",
        ))
    # 3 quinoxaline multi-scan series (6-CQUI, 2-MQUI, 5-MQUI; deduplicating 5-MQUI _002/_003 both at 50 mV/s)
    qui_series = [
        ("6-CQUI", "CV_6-CQUI_scan_rates_RE3", [(1, 10.0), (2, 25.0), (3, 50.0), (4, 100.0), (5, 250.0), (6, 500.0)]),
        ("2-MQUI", "CV_2-MQUI_scan_rates_RE3", [(1, 10.0), (2, 25.0), (3, 50.0), (4, 100.0), (5, 250.0), (6, 500.0)]),
        ("5-MQUI", "CV_5-MQUI_scan_rates_RE3", [(1, 10.0), (3, 50.0), (4, 100.0), (5, 250.0), (6, 500.0)]),
    ]
    for mol, prefix, scans in qui_series:
        for idx, sr in scans:
            rel = f"diaza_rfb_4670042_gh/Quinoxaline_derivatives/{mol}/{prefix}_{idx:03d}.txt"
            entries.append(make_entry(
                f"diaza4670_{mol}_{int(sr)}mVs", "in_domain", "diaza_rfb_4670042", c_4670, d_4670, "MIT",
                "CHI760E", f"5 mM {mol} in 0.1 M KOH / 0.9 M KCl (GCE)", f"Fig. 5 quinoxaline scan-rate series ({sr:g} mV/s)", sr,
                rel, "chi_txt", {}, "Quasi-E",
                "PMC8069459 Fig. 5: quasi-reversible alkaline quinoxaline redox couple (ΔEp ~ 120-350 mV across 10-500 mV/s)",
                series_id=f"diaza4670_{mol}_multiscan",
            ))

    # ── 11. OOD: echemdb single-crystal surface adsorption (17 CSVs, 4 papers)
    echemdb_meta = {
        "engstfeld_2018_polycrystalline_17743": (
            "Engstfeld et al., Chem. Eur. J. 24, 17743 (2018) via echemdb",
            "10.1002/chem.201803418", "Cu(100) / polycrystalline Cu surface adsorption",
            {"col_e": 0, "col_i": 1, "start_row": 2},
        ),
        "hermann_2021_effect_138279": (
            "Hermann et al., Electrochim. Acta 385, 138279 (2021) via echemdb",
            "10.1016/j.electacta.2021.138279", "Au(111) single-crystal surface adsorption",
            {"col_e": 1, "col_i": 2, "start_row": 1, "scan_col": 3, "scan_value": 1},
        ),
        "schonig_2023_entropic_5948": (
            "Schönig & Schuster, PCCP 25, 5948 (2023) via echemdb",
            "10.1039/D2CP04680F", "Au(111) single-crystal anion adsorption",
            {"col_e": 1, "col_i": 2, "start_row": 1},
        ),
        "strmcnik_2010_enhanced_880": (
            "Strmcnik et al., Nature Chem. 2, 880 (2010) via echemdb",
            "10.1038/nchem.771", "Pt(111) single-crystal H_UPD / OH_ad butterfly",
            {"col_e": 0, "col_i": 1, "start_row": 1},
        ),
    }
    for folder, (cit, doi, sys_n, pparams) in echemdb_meta.items():
        for csvp in sorted(glob.glob(str(PHASE2_ROOT / "echemdb_ood" / folder / "*.csv"))):
            stem = Path(csvp).stem
            rel = f"echemdb_ood/{folder}/{Path(csvp).name}"
            entries.append(make_entry(
                f"ood_echemdb_{stem}", "ood", f"echemdb_{folder.split('_')[0]}", cit, doi, "CC-BY-4.0",
                "Author-supplied (echemdb)", sys_n, stem, None, rel,
                "echemdb_csv", dict(pparams), "OOD",
                f"{cit}: surface-confined single-crystal adsorption CV (out of ElectroSim soluble planar-diffusion scope)",
                ood_category="Surface-adsorbed",
            ))

    # ── 12. OOD: Supercapacitor capacitive CVs (Zenodo 22106814, 70 files) ───
    c_2210 = "Zenodo 22106814 (2026) — Charge-storage evolution of TiO2 ALD-coated AC flexible supercapacitors"
    d_2210 = "10.5281/zenodo.22106814"
    f_2210 = "supercap_ood_22106814/CV.zip"
    with zipfile.ZipFile(PHASE2_ROOT / f_2210) as zf:
        sc_members = sorted([n for n in zf.namelist() if n.endswith(".txt")])
    for idx, zm in enumerate(sc_members):
        safe_id = f"ood_supercap_{idx+1:02d}"
        entries.append(make_entry(
            safe_id, "ood", "supercap_ood_22106814", c_2210, d_2210, "CC-BY-4.0",
            "Zahner/Maccor", "TiO2-coated / bare activated carbon supercapacitor", zm, None, f_2210,
            "zip_supercap_txt", {"zip_member": zm}, "OOD",
            "Zenodo 22106814: porous-carbon double-layer capacitive supercapacitor CV (out of ElectroSim soluble diffusion scope)",
            ood_category="Capacitive / Blank",
        ))

    # ── 13. OOD: DUCK electrodeposition / stripping CVs (Digital Discovery 2026)
    c_1801 = "Digital Discovery (2026) — Database Utility for Cyclovoltammetry Knowledge (DUCK) TL dataset"
    d_1801 = "10.1039/d6dd00019c (Zenodo 10.5281/zenodo.18015308)"
    f_1801 = "duck_18015308/duck_dataset.zip"
    with zipfile.ZipFile(PHASE2_ROOT / f_1801) as zf:
        meta_rows = list(csv.DictReader(io.StringIO(zf.read("TL/tl_metadata.csv").decode("utf-8", errors="ignore"))))
    for row in sorted(meta_rows, key=lambda r: r["name"]):
        cv_name = row["name"].strip()
        elec = row.get("electrolytes", "").strip()
        sr_raw = row.get("scan_rate", "").strip()
        sr_val = None
        if "mV/s" in sr_raw:
            try:
                sr_val = float(sr_raw.replace("mV/s", "").strip())
            except ValueError:
                pass
        entries.append(make_entry(
            f"ood_duck_{cv_name}", "ood", "duck_18015308", c_1801, d_1801, "CC-BY-4.0",
            "Autolab/BioLogic (DUCK TL)", f"Electrodeposition ({elec})", f"{row.get('WE','')} | {sr_raw}", sr_val,
            f_1801, "zip_duck_sqlite", {"db_member": "TL/tl_voltammetries.db", "cv_name": cv_name}, "OOD",
            f"Digital Discovery 2026 (Zenodo 18015308): solid-phase metal-chalcogenide electrodeposition/stripping or electropolymerization ({elec})",
            ood_category="Electrodeposition / Stripping",
        ))

    return entries


def main():
    # 1. Verify frozen weights SHA-256 without loading weights
    sha = hashlib.sha256(FROZEN_WEIGHTS_PATH.read_bytes()).hexdigest().upper()
    assert sha == EXPECTED_SHA256, f"Frozen weights SHA-256 mismatch: {sha} != {EXPECTED_SHA256}"
    print(f"Verified frozen es-mech-v2.0 SHA-256: {sha}")

    entries = build_entries()
    print(f"Constructed {len(entries)} candidate manifest entries. Running ZERO-INFERENCE parser & geometry audit...")

    validated = []
    skipped = []
    for e in entries:
        try:
            E_mV, I = parse_entry(e)
            if len(E_mV) < 20:
                raise ValueError(f"Too few points: {len(E_mV)}")
            (fa, fb), rev = pick_cycle(E_mV)
            span_fwd = float(abs(E_mV[fb - 1] - E_mV[fa]))
            span_rev = float(abs(E_mV[rev[1] - 1] - E_mV[rev[0]])) if rev is not None else 0.0
            if rev is None or min(span_fwd, span_rev) < 150.0:
                raise ValueError(
                    f"Incomplete/fragmented sweep (span_fwd={span_fwd:.1f} mV, span_rev={span_rev:.1f} mV < 150 mV)"
                )
            feats = featurize(E_mV, I)
            if feats.shape != (221,) or not np.all(np.isfinite(feats)):
                raise ValueError(f"Invalid feature vector: shape={feats.shape}")
            e["integrity"] = {
                "n_points": int(len(E_mV)),
                "e_min_mV": round(float(E_mV.min()), 2),
                "e_max_mV": round(float(E_mV.max()), 2),
                "span_fwd_mV": round(span_fwd, 2),
                "span_rev_mV": round(span_rev, 2),
                "has_reverse": bool(rev is not None),
            }
            validated.append(e)
        except Exception as exc:
            skipped.append((e["id"], str(exc)))

    if skipped:
        print(f"WARNING: {len(skipped)} entries failed parser/geometry validation and were excluded BEFORE inference:")
        for sid, reason in skipped[:20]:
            print(f"  - {sid}: {reason}")
    else:
        print("100% of manifest entries passed ZERO-INFERENCE parser & geometry validation!")

    # Check ID uniqueness
    ids = [e["id"] for e in validated]
    assert len(ids) == len(set(ids)), "Duplicate manifest IDs detected!"

    manifest = {
        "schema_version": "phase2-blind-manifest-v1.0",
        "created_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "frozen_model": {
            "version": "es-mech-v2.0",
            "zenodo_doi": "10.5281/zenodo.25526099",
            "weights_path": "src/lib/mechanism/model-weights.json",
            "weights_sha256": sha,
        },
        "blindness_statement": (
            "All ground-truth labels and inclusion/exclusion decisions in this manifest were locked "
            "strictly from peer-reviewed literature text and raw-data integrity checks BEFORE running "
            "es-mech-v2.0 inference on any Phase 2 curve."
        ),
        "summary": {
            "total_entries": len(validated),
            "by_split": dict(Counter(e["split"] for e in validated)),
            "in_domain_by_mechanism": dict(Counter(e["true_mechanism"] for e in validated if e["split"] == "in_domain")),
            "ood_by_category": dict(Counter(e["ood_category"] for e in validated if e["split"] == "ood")),
            "by_dataset": dict(Counter(e["dataset"] for e in validated)),
            "by_potentiostat": dict(Counter(e["potentiostat"] for e in validated)),
            "multiscan_series": dict(Counter(e["series_id"] for e in validated if e["series_id"])),
        },
        "excluded_on_integrity": skipped,
        "entries": validated,
    }

    out_path = OUT_DIR / "blind_manifest.json"
    raw_json = json.dumps(manifest, indent=2, ensure_ascii=False)
    out_path.write_text(raw_json, encoding="utf-8")
    manifest_sha = hashlib.sha256(out_path.read_bytes()).hexdigest().upper()
    print(f"\nWrote locked manifest: {out_path}")
    print(f"Locked blind_manifest.json SHA-256: {manifest_sha}")
    print("\n=== LOCKED MANIFEST SUMMARY ===")
    print(json.dumps(manifest["summary"], indent=2))


if __name__ == "__main__":
    main()
