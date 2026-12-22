"""Build and data-integrity-validate the locked Phase 2B PROSPECTIVE BLIND manifest.

ZERO OVERLAP GUARANTEE:
  Every publication in Phase 2B (4 Nature Communications 2025 papers, CC-BY-4.0)
  has ZERO overlap with Phase 1 (simulations, ECINN, Sheng 2024) AND ZERO overlap
  with Phase 2A (the 15 sources in `blind_manifest.json`).

STRICT BLINDNESS GUARANTEE:
  This script NEVER loads `model-weights-v2.1.json` and NEVER runs ML inference.
  It locks `paper/phase2/phase2b_manifest.json` purely from peer-reviewed paper
  text and geometric integrity checks (span >= 150 mV, finite 269-dim features).
"""
from __future__ import annotations

import hashlib
import json
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

from features import featurize, pick_cycle
from phase2_parsers import parse_entry

ML_DIR = Path(__file__).resolve().parent
ROOT = ML_DIR.parent
P2B_ROOT = ML_DIR / "realdata" / "phase2b_prospective"
OUT_DIR = ROOT / "paper" / "phase2"


def make_entry(
    eid: str, split: str, dataset: str, citation: str, doi: str, potentiostat: str,
    system: str, condition: str, scan_rate_mVs: float | None, file_path_rel: str,
    parse_params: dict, true_mechanism: str, label_source: str, ood_category: str | None = None,
) -> dict:
    return {
        "id": eid, "split": split, "dataset": dataset, "paper_citation": citation,
        "doi": doi, "license": "CC-BY-4.0", "potentiostat": potentiostat,
        "chemical_system": system, "condition": condition, "scan_rate_mVs": scan_rate_mVs,
        "file_path_rel": file_path_rel, "parser": "xlsx_cols", "parse_params": parse_params,
        "true_mechanism": true_mechanism, "ood_category": ood_category, "label_source": label_source,
    }


def build_entries() -> list[dict]:
    entries: list[dict] = []

    # 1. PMC12000593: Pentacyclic flavins (Nat. Commun. 2025)
    c_fl = "Nat. Commun. 16 (2025) — Expanding the chemical space of flavins with pentacyclic architecture"
    d_fl = "10.1038/s41467-025-58957-2"
    f_fl = "nc_58957_flavins.xlsx"
    # Fig. 7a: 5 reductive scans (Reversible, ΔEp ~ 60 mV)
    for col, mol in [(0, "N-Ph"), (2, "N-Ph_OMe"), (4, "C-PF"), (6, "O-PF"), (8, "S-PF")]:
        entries.append(make_entry(
            f"p2b_flavin_red_{mol}", "in_domain", "nc_58957_flavins", c_fl, d_fl,
            "Potentiostat (MeCN/TBAPF6)", f"Pentacyclic flavin {mol}", "Reductive scan (Fig. 7a, 100 mV/s)",
            100.0, f_fl, {"sheet": "Figure 7", "col_e": col, "col_i": col + 1, "start_row": 3},
            "Reversible", "PMC12000593 Fig. 7a: 'Upon reduction, each compound displayed a nearly reversible reduction with ΔEp around 60 mV'",
        ))
    # Fig. 7b: 5 oxidative scans (wide 1.0–1.5 V pre-wave baseline!)
    # N-Ph, N-Ph(OMe), C-PF = irreversible oxidation (EC); O-PF, S-PF = quasi-reversible oxidation (Quasi-E)
    for col, mol, mech, src in [
        (12, "N-Ph", "EC", "PMC12000593 Fig. 7b: 'N-Ph, N-Ph(OMe), and C-PF revealed irreversible oxidation'"),
        (14, "N-Ph_OMe", "EC", "PMC12000593 Fig. 7b: 'N-Ph, N-Ph(OMe), and C-PF revealed irreversible oxidation'"),
        (16, "C-PF", "EC", "PMC12000593 Fig. 7b: 'N-Ph, N-Ph(OMe), and C-PF revealed irreversible oxidation'"),
        (18, "O-PF", "Quasi-E", "PMC12000593 Fig. 7b: 'Remarkably, O-PF and S-PF display unusual quasi-reversible oxidation'"),
        (20, "S-PF", "Quasi-E", "PMC12000593 Fig. 7b: 'Remarkably, O-PF and S-PF display unusual quasi-reversible oxidation'"),
    ]:
        entries.append(make_entry(
            f"p2b_flavin_ox_{mol}", "in_domain", "nc_58957_flavins", c_fl, d_fl,
            "Potentiostat (MeCN/TBAPF6)", f"Pentacyclic flavin {mol}", "Oxidative scan, wide 1.0-1.5 V baseline (Fig. 7b, 100 mV/s)",
            100.0, f_fl, {"sheet": "Figure 7", "col_e": col, "col_i": col + 1, "start_row": 3},
            mech, src,
        ))

    # 2. PMC12749437: Biradical molecular catalysts under Ar (Nat. Commun. 2025, Metrohm Autolab)
    c_bi = "Nat. Commun. 16 (2025) — Biradical-mediated synergistic electrocatalysis using metal-free redox molecular catalysts"
    d_bi = "10.1038/s41467-025-66495-0"
    f_bi = "nc_66495_biradical.xlsx"
    for col, mol in [(5, "C-C2plus"), (7, "O-C2plus"), (9, "S-C2plus")]:
        entries.append(make_entry(
            f"p2b_biradical_Ar_{mol}", "in_domain", "nc_66495_biradical", c_bi, d_bi,
            "Metrohm Autolab", f"Bicarbenium catalyst {mol} (MeCN/TBAPF6, Ar)", "Stepwise 2e- reduction to biradical (Fig. 3b, 50 mV/s)",
            50.0, f_bi, {"sheet": "Fig. 3", "col_e": col, "col_i": col + 1, "start_row": 4},
            "EE", "PMC12749437 Fig. 3b: two sequential reversible 1e- reductions forming radical cation and biradical intermediates under Ar",
        ))

    # 3. PMC12095679: Biomimetic anthraquinone RFB negolyte (Nat. Commun. 2025, CHI760E)
    c_aq = "Nat. Commun. 16 (2025) — An amphoteric and hydrogen-bond-rich artificial alpha-amino acid for aqueous RFBs"
    d_aq = "10.1038/s41467-025-59962-1"
    f_aq = "nc_59962_dhaq.xlsx"
    for col, mol, mech in [(1, "1_5_DHAQ", "Reversible"), (4, "Cys_DHAQ", "Reversible")]:
        entries.append(make_entry(
            f"p2b_dhaq_Fig1c_{mol}", "in_domain", "nc_59962_dhaq", c_aq, d_aq,
            "CHI760E", f"5 mM {mol} in 1.0 M KOH (GCE)", "Fig. 1c (100 mV/s)", 100.0, f_aq,
            {"sheet": "Figure 1c", "col_e": col, "col_i": col + 1, "start_row": 4},
            mech, "PMC12095679 Fig. 1c: rapid reversible aqueous anthraquinone redox couple at pH 14",
        ))
    for idx, ph in enumerate(["14.02", "13.48", "12.98", "12.47", "12.07"]):
        ce = 1 + idx * 2
        entries.append(make_entry(
            f"p2b_dhaq_S22a_pH{ph.replace('.', 'p')}", "in_domain", "nc_59962_dhaq", c_aq, d_aq,
            "CHI760E", f"Anthraquinone in alkaline buffer (pH {ph})", f"SFig. 22a Pourbaix CV series (pH {ph})",
            100.0, f_aq, {"sheet": "SFig. 22a", "col_e": ce, "col_i": ce + 1, "start_row": 2},
            "Reversible", "PMC12095679 SFig. 22a: reversible alkaline anthraquinone redox couple across pH 12.07-14.02",
        ))

    # 4. PMC12381132: Conjugated polyelectrolyte pseudocapacitor OOD (Nat. Commun. 2025)
    c_pc = "Nat. Commun. 16 (2025) — Aqueous asymmetric pseudocapacitor featuring conjugated polyelectrolyte"
    d_pc = "10.1038/s41467-025-63034-9"
    f_pc = "nc_63034_pseudocap_ood.xlsx"
    # Fig. 2a (11 scan rates 5-10000 mV/s, CPE-K drop-cast electrode)
    for idx, sr_lbl in enumerate(["5", "10", "20", "50", "100", "200", "500", "1000", "2000", "5000", "10000"]):
        entries.append(make_entry(
            f"p2b_ood_pseudocap_Fig2a_{sr_lbl}mVs", "ood", "nc_63034_pseudocap", c_pc, d_pc,
            "Potentiostat (3-electrode)", "Drop-cast CPE-K conjugated polymer film (1 M H2SO4)",
            f"Fig. 2a ({sr_lbl} mV/s)", float(sr_lbl), f_pc,
            {"sheet": "Fig. 2a", "col_e": idx * 2, "col_i": idx * 2 + 1, "start_row": 2},
            "OOD", "PMC12381132 Fig. 2a: surface-confined drop-cast polymer pseudocapacitor CV",
            ood_category="Pseudocapacitor / Polymer Film",
        ))
    # Fig. 3a (12 voltage windows 0.6V-1.7V, asymmetric Swagelok device)
    for idx, v_lbl in enumerate(["0.6V", "0.7V", "0.8V", "0.9V", "1.0V", "1.1V", "1.2V", "1.3V", "1.4V", "1.5V", "1.6V", "1.7V"]):
        entries.append(make_entry(
            f"p2b_ood_pseudocap_Fig3a_{v_lbl.replace('.', 'p')}", "ood", "nc_63034_pseudocap", c_pc, d_pc,
            "Potentiostat (2-electrode cell)", "Ti3C2Tx || CPE-K asymmetric supercapacitor",
            f"Fig. 3a window {v_lbl}", None, f_pc,
            {"sheet": "Fig. 3a", "col_e": idx * 2, "col_i": idx * 2 + 1, "start_row": 2},
            "OOD", "PMC12381132 Fig. 3a: two-electrode asymmetric pseudocapacitor box CV",
            ood_category="Pseudocapacitor / Device",
        ))
    # Fig. 3d (11 scan rates 5-10000 mV/s, full asymmetric device)
    for idx, sr_lbl in enumerate(["5", "10", "20", "50", "100", "200", "500", "1000", "2000", "5000", "10000"]):
        entries.append(make_entry(
            f"p2b_ood_pseudocap_Fig3d_{sr_lbl}mVs", "ood", "nc_63034_pseudocap", c_pc, d_pc,
            "Potentiostat (2-electrode cell)", "Ti3C2Tx || CPE-K full device",
            f"Fig. 3d ({sr_lbl} mV/s)", float(sr_lbl), f_pc,
            {"sheet": "Fig. 3d", "col_e": idx * 2, "col_i": idx * 2 + 1, "start_row": 2},
            "OOD", "PMC12381132 Fig. 3d: full solid-state asymmetric pseudocapacitor CV",
            ood_category="Pseudocapacitor / Device",
        ))

    return entries


def main():
    entries = build_entries()
    validated, skipped = [], []
    for e in entries:
        try:
            E_mV, I = parse_entry(e, root=P2B_ROOT)
            if len(E_mV) < 20:
                raise ValueError(f"Too few points: {len(E_mV)}")
            (fa, fb), rev = pick_cycle(E_mV)
            sf = float(abs(E_mV[fb - 1] - E_mV[fa]))
            sr = float(abs(E_mV[rev[1] - 1] - E_mV[rev[0]])) if rev is not None else 0.0
            if rev is None or min(sf, sr) < 150.0:
                raise ValueError(f"Short/incomplete sweep: fwd={sf:.1f}, rev={sr:.1f}")
            x = featurize(E_mV, I)
            if not np.all(np.isfinite(x)):
                raise ValueError("Non-finite features")
            e["integrity"] = {
                "n_points": int(len(E_mV)),
                "e_min_mV": round(float(E_mV.min()), 2),
                "e_max_mV": round(float(E_mV.max()), 2),
                "span_fwd_mV": round(sf, 2),
                "span_rev_mV": round(sr, 2),
                "u_start_RTF": round(float(x[-3] * 10.0), 2),
            }
            validated.append(e)
        except Exception as exc:
            skipped.append((e["id"], str(exc)))

    if skipped:
        print(f"Excluded on integrity ({len(skipped)}):", skipped)
    else:
        print(f"100% ({len(validated)}/{len(entries)}) passed ZERO-INFERENCE parser & geometry audit!")

    manifest = {
        "schema_version": "phase2b-prospective-blind-manifest-v1.0",
        "created_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "zero_overlap_statement": (
            "100% independent of Phase 1 (simulations, ECINN, Sheng 2024) AND Phase 2A "
            "(blind_manifest.json). Locked strictly BEFORE running es-mech-v2.1 on any Phase 2B curve."
        ),
        "summary": {
            "total_entries": len(validated),
            "by_split": dict(Counter(e["split"] for e in validated)),
            "in_domain_by_mechanism": dict(Counter(e["true_mechanism"] for e in validated if e["split"] == "in_domain")),
            "ood_by_category": dict(Counter(e["ood_category"] for e in validated if e["split"] == "ood")),
            "by_dataset": dict(Counter(e["dataset"] for e in validated)),
        },
        "excluded_on_integrity": skipped,
        "entries": validated,
    }
    out_path = OUT_DIR / "phase2b_manifest.json"
    out_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    msha = hashlib.sha256(out_path.read_bytes()).hexdigest().upper()
    print(f"Wrote {out_path} | SHA-256={msha}")
    print(json.dumps(manifest["summary"], indent=2))


if __name__ == "__main__":
    main()
