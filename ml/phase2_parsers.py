"""Pure data parsers for the Phase 2 blind external experimental CV benchmark.

STRICT BLINDNESS SEPARATION: This module performs ONLY raw file parsing into
(E_mV, I) float64 arrays. It NEVER imports model weights or runs ML inference.

All raw third-party datasets reside under gitignored `ml/realdata/phase2_blind/`
and are referenced via relative paths in `paper/phase2/blind_manifest.json`.
"""
from __future__ import annotations

import csv
import io
import re
import sqlite3
import tempfile
import zipfile
from functools import lru_cache
from pathlib import Path
from typing import Any

import numpy as np
import openpyxl

ML_DIR = Path(__file__).resolve().parent
PHASE2_ROOT = ML_DIR / "realdata" / "phase2_blind"


@lru_cache(maxsize=16)
def _load_xlsx_sheet_rows(xlsx_source: str, zip_member: str | None, sheet_name: str) -> tuple[tuple[Any, ...], ...]:
    """Cache raw Excel sheet rows so multi-curve workbooks parse once."""
    if zip_member:
        with zipfile.ZipFile(xlsx_source) as zf:
            raw = zf.read(zip_member)
        wb = openpyxl.load_workbook(io.BytesIO(raw), data_only=True, read_only=True)
    else:
        wb = openpyxl.load_workbook(xlsx_source, data_only=True, read_only=True)
    try:
        rows = tuple(wb[sheet_name].iter_rows(values_only=True))
    finally:
        wb.close()
    return rows


@lru_cache(maxsize=4)
def _load_duck_db(zip_path: str, db_member: str) -> dict[str, str]:
    """Extract DUCK SQLite cvdata table into memory once."""
    with zipfile.ZipFile(zip_path) as zf:
        raw = zf.read(db_member)
    tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
    tmp.write(raw)
    tmp.close()
    try:
        con = sqlite3.connect(tmp.name)
        rows = con.execute("SELECT cv, csv_content FROM cvdata").fetchall()
        con.close()
    finally:
        Path(tmp.name).unlink(missing_ok=True)
    return {str(k): str(v) for k, v in rows}


def _to_float_pairs(rows, col_e: int, col_i: int, start_row: int = 0) -> tuple[np.ndarray, np.ndarray]:
    xs, ys = [], []
    for r in rows[start_row:]:
        if col_e < len(r) and col_i < len(r):
            try:
                fx, fy = float(r[col_e]), float(r[col_i])
                if np.isfinite(fx) and np.isfinite(fy):
                    xs.append(fx)
                    ys.append(fy)
            except (TypeError, ValueError):
                pass
    return np.asarray(xs, dtype=np.float64), np.asarray(ys, dtype=np.float64)


def parse_entry(entry: dict[str, Any], root: Path = PHASE2_ROOT) -> tuple[np.ndarray, np.ndarray]:
    """Dispatch a blind_manifest.json entry to its exact file parser.

    Returns
    -------
    E_mV : np.ndarray (float64)
        Potential in millivolts.
    I : np.ndarray (float64)
        Current in original file units (ElectroSim featurize is scale-invariant).
    """
    parser = entry["parser"]
    p = entry["parse_params"]
    rel = entry["file_path_rel"]
    fpath = root / rel

    if parser == "xlsx_cols":
        rows = _load_xlsx_sheet_rows(str(fpath), p.get("zip_member"), p["sheet"])
        E_V, I = _to_float_pairs(rows, int(p["col_e"]), int(p["col_i"]), int(p.get("start_row", 1)))
        if p.get("scan_col") is not None and p.get("scan_value") is not None:
            sc_col = int(p["scan_col"])
            sc_val = int(p["scan_value"])
            xs, ys = [], []
            for r in rows[int(p.get("start_row", 1)):]:
                if max(int(p["col_e"]), int(p["col_i"]), sc_col) < len(r):
                    try:
                        if int(float(r[sc_col])) != sc_val:
                            continue
                        fx, fy = float(r[int(p["col_e"])]), float(r[int(p["col_i"])])
                        if np.isfinite(fx) and np.isfinite(fy):
                            xs.append(fx)
                            ys.append(fy)
                    except (TypeError, ValueError):
                        pass
            E_V, I = np.asarray(xs, dtype=np.float64), np.asarray(ys, dtype=np.float64)
        return E_V * float(p.get("e_scale", 1000.0)), I

    if parser == "zip_autolab_txt":
        with zipfile.ZipFile(fpath) as zf:
            text = zf.read(p["zip_member"]).decode("utf-8", errors="ignore")
        lines = text.splitlines()
        scan_filter = p.get("scan_value")
        xs, ys = [], []
        # Find header line containing Potential
        hdr_idx = 0
        for idx, ln in enumerate(lines[:10]):
            if "Potential" in ln and "Current" in ln:
                hdr_idx = idx
                break
        hdr = [h.strip() for h in lines[hdr_idx].split("\t")]
        col_i = next(i for i, h in enumerate(hdr) if "Current" in h)
        col_e = next(i for i, h in enumerate(hdr) if "Potential" in h)
        col_sc = next((i for i, h in enumerate(hdr) if "Scan" in h), None)
        scans_avail = []
        parsed_rows = []
        for ln in lines[hdr_idx + 1:]:
            parts = ln.strip().split("\t")
            if len(parts) <= max(col_e, col_i):
                continue
            try:
                fe, fi = float(parts[col_e]), float(parts[col_i])
                sc = int(float(parts[col_sc])) if (col_sc is not None and col_sc < len(parts)) else 1
                if np.isfinite(fe) and np.isfinite(fi):
                    parsed_rows.append((fe, fi, sc))
                    scans_avail.append(sc)
            except (TypeError, ValueError):
                pass
        if scan_filter is not None:
            target_sc = int(scan_filter)
        else:
            # Prefer cycle 2 if multiple complete cycles exist (avoids initial rest transient), else max available
            uniq = sorted(set(scans_avail))
            if len(uniq) >= 2:
                # pick the second-to-last or cycle 2 if it has >= 80% of max points
                counts = {s: sum(1 for _, _, sc in parsed_rows if sc == s) for s in uniq}
                max_c = max(counts.values())
                full_scans = [s for s in uniq if counts[s] >= 0.8 * max_c]
                target_sc = full_scans[1] if len(full_scans) >= 2 else full_scans[0]
            else:
                target_sc = uniq[0]
        for fe, fi, sc in parsed_rows:
            if sc == target_sc:
                xs.append(fe)
                ys.append(fi)
        return np.asarray(xs, dtype=np.float64) * 1000.0, np.asarray(ys, dtype=np.float64)

    if parser == "tempo_csv":
        # 100 cycles side-by-side in 3-column groups: E_applied(V), I(A), E_meas(V)
        cyc = int(p.get("cycle", 2))
        col_e = (cyc - 1) * 3
        col_i = col_e + 1
        xs, ys = [], []
        with open(fpath, encoding="utf-8", errors="ignore") as fh:
            for row in csv.reader(fh):
                if len(row) > col_i:
                    try:
                        fe, fi = float(row[col_e]), float(row[col_i])
                        if np.isfinite(fe) and np.isfinite(fi):
                            xs.append(fe)
                            ys.append(fi)
                    except (TypeError, ValueError):
                        pass
        return np.asarray(xs, dtype=np.float64) * 1000.0, np.asarray(ys, dtype=np.float64)

    if parser == "zip_gamry_dta":
        with zipfile.ZipFile(fpath) as zf:
            text = zf.read(p["zip_member"]).decode("utf-8", errors="ignore")
        target_curve = p.get("curve_name", "CURVE2")
        lines = text.splitlines()
        in_curve = False
        xs, ys = [], []
        for ln in lines:
            s = ln.strip()
            if s.startswith("CURVE"):
                if in_curve:
                    break
                if s.split()[0] == target_curve:
                    in_curve = True
                continue
            if in_curve:
                parts = [tok.strip() for tok in ln.split("\t") if tok.strip()]
                if len(parts) >= 4:
                    try:
                        # Gamry CV table (handles both '.' and German ',' decimals): Pt, T, Vf (col 2), Im (col 3)
                        int(parts[0])
                        fe = float(parts[2].replace(",", "."))
                        fi = float(parts[3].replace(",", "."))
                        if np.isfinite(fe) and np.isfinite(fi):
                            xs.append(fe)
                            ys.append(fi)
                    except (TypeError, ValueError):
                        pass
        return np.asarray(xs, dtype=np.float64) * 1000.0, np.asarray(ys, dtype=np.float64)

    if parser == "zip_biologic_mpt":
        with zipfile.ZipFile(fpath) as zf:
            text = zf.read(p["zip_member"]).decode("utf-8", errors="ignore")
        lines = text.splitlines()
        hdr_idx = next(i for i, ln in enumerate(lines) if "Ewe/V" in ln)
        hdr = lines[hdr_idx].split("\t")
        col_e = next(i for i, h in enumerate(hdr) if h.strip() == "Ewe/V")
        col_i = next(i for i, h in enumerate(hdr) if "<I>" in h or h.strip().startswith("I/"))
        col_cyc = next((i for i, h in enumerate(hdr) if "cycle" in h.lower()), None)
        target_cyc = p.get("cycle")
        xs, ys = [], []
        for ln in lines[hdr_idx + 1:]:
            parts = ln.split("\t")
            if len(parts) <= max(col_e, col_i):
                continue
            try:
                if target_cyc is not None and col_cyc is not None:
                    if int(round(float(parts[col_cyc]))) != int(target_cyc):
                        continue
                fe, fi = float(parts[col_e]), float(parts[col_i])
                if np.isfinite(fe) and np.isfinite(fi):
                    xs.append(fe)
                    ys.append(fi)
            except (TypeError, ValueError):
                pass
        return np.asarray(xs, dtype=np.float64) * 1000.0, np.asarray(ys, dtype=np.float64)

    if parser == "zip_ivium_ids":
        with zipfile.ZipFile(fpath) as zf:
            text = zf.read(p["zip_member"]).decode("utf-8", errors="ignore")
        lines = text.splitlines()
        blocks = []
        cur_x, cur_y = [], []
        in_p = False
        for ln in lines:
            s = ln.strip()
            if s == "primary_data":
                if len(cur_x) > 20:
                    blocks.append((np.asarray(cur_x, dtype=np.float64), np.asarray(cur_y, dtype=np.float64)))
                cur_x, cur_y = [], []
                in_p = True
                continue
            if in_p:
                parts = s.split()
                if len(parts) == 3:
                    try:
                        fe, fi = float(parts[0]), float(parts[1])
                        if np.isfinite(fe) and np.isfinite(fi):
                            cur_x.append(fe)
                            cur_y.append(fi)
                    except (TypeError, ValueError):
                        pass
                elif len(cur_x) > 20:
                    blocks.append((np.asarray(cur_x, dtype=np.float64), np.asarray(cur_y, dtype=np.float64)))
                    cur_x, cur_y = [], []
                    in_p = False
        if len(cur_x) > 20:
            blocks.append((np.asarray(cur_x, dtype=np.float64), np.asarray(cur_y, dtype=np.float64)))
        blk_idx = int(p.get("block_idx", -1))
        E_V, I = blocks[blk_idx]
        return E_V * 1000.0, I

    if parser == "chi_txt":
        text = fpath.read_text(encoding="utf-8", errors="ignore")
        lines = text.splitlines()
        in_data = False
        xs, ys = [], []
        for ln in lines:
            if "Potential/V" in ln:
                in_data = True
                continue
            if in_data:
                parts = [tok for tok in re.split(r"[,\t\s]+", ln.strip()) if tok]
                if len(parts) >= 2:
                    try:
                        fe, fi = float(parts[0]), float(parts[1])
                        if np.isfinite(fe) and np.isfinite(fi):
                            xs.append(fe)
                            ys.append(fi)
                    except (TypeError, ValueError):
                        pass
        return np.asarray(xs, dtype=np.float64) * 1000.0, np.asarray(ys, dtype=np.float64)

    if parser == "echemdb_csv":
        text = fpath.read_text(encoding="utf-8-sig", errors="ignore")
        lines = text.splitlines()
        delim = "\t" if "\t" in lines[0] else ","
        col_e = int(p["col_e"])
        col_i = int(p["col_i"])
        start_row = int(p.get("start_row", 1))
        scan_col = p.get("scan_col")
        scan_val = p.get("scan_value")
        xs, ys = [], []
        for ln in lines[start_row:]:
            parts = ln.strip().split(delim)
            if len(parts) <= max(col_e, col_i):
                continue
            try:
                if scan_col is not None and scan_val is not None:
                    if int(float(parts[int(scan_col)])) != int(scan_val):
                        continue
                fe, fi = float(parts[col_e]), float(parts[col_i])
                if np.isfinite(fe) and np.isfinite(fi):
                    xs.append(fe)
                    ys.append(fi)
            except (TypeError, ValueError):
                pass
        return np.asarray(xs, dtype=np.float64) * 1000.0, np.asarray(ys, dtype=np.float64)

    if parser == "zip_supercap_txt":
        with zipfile.ZipFile(fpath) as zf:
            text = zf.read(p["zip_member"]).decode("utf-8", errors="ignore")
        xs, ys = [], []
        for ln in text.splitlines():
            parts = ln.strip().split()
            if len(parts) >= 4:
                try:
                    int(parts[0])
                    fe, fi = float(parts[2]), float(parts[3])
                    if np.isfinite(fe) and np.isfinite(fi):
                        xs.append(fe)
                        ys.append(fi)
                except (TypeError, ValueError):
                    pass
        return np.asarray(xs, dtype=np.float64) * 1000.0, np.asarray(ys, dtype=np.float64)

    if parser == "zip_duck_sqlite":
        db_map = _load_duck_db(str(fpath), p["db_member"])
        content = db_map[p["cv_name"]]
        xs, ys = [], []
        for ln in content.splitlines()[1:]:
            parts = ln.split(",")
            if len(parts) >= 3:
                try:
                    fe, fi = float(parts[1]), float(parts[2])
                    if np.isfinite(fe) and np.isfinite(fi):
                        xs.append(fe)
                        ys.append(fi)
                except (TypeError, ValueError):
                    pass
        return np.asarray(xs, dtype=np.float64) * 1000.0, np.asarray(ys, dtype=np.float64)

    raise ValueError(f"Unknown parser: {parser}")
