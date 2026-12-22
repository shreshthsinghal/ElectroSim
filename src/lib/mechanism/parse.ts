/**
 * Tolerant parser for CV exports (.csv / .txt / .dat) from common
 * potentiostats: CH Instruments, BioLogic EC-Lab, PalmSens, Gamry, Metrohm.
 *
 * - finds the potential and current columns from the header when present
 *   (skips time / cycle columns), otherwise uses the first two columns
 * - converts potential to mV and current to µA from header units, or by
 *   magnitude when there is no header (|E| ≤ 5 → volts, |I| < 0.01 → amps)
 * - accepts comma, semicolon, tab or space separators and decimal commas
 */

export interface ParsedCv {
  rows: { potential: number; current: number }[];
  notes: string[];
}

const NUM = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;

function splitLine(line: string): string[] {
  const t = line.trim();
  if (t.includes("\t")) return t.split(/\t+/).map((s) => s.trim().replace(",", "."));
  if (t.includes(";")) return t.split(/;+/).map((s) => s.trim().replace(",", "."));
  if (t.includes(",")) return t.split(/\s*,\s*/).map((s) => s.trim());
  return t.split(/\s+/);
}

function isNumeric(tok: string): boolean {
  return NUM.test(tok);
}

function potentialScale(header: string | undefined, values: number[]): { k: number; unit: string } {
  const h = (header ?? "").toLowerCase();
  if (/\bmv\b|\(mv\)|\/mv|\[mv\]/.test(h)) return { k: 1, unit: "mV" };
  if (/\bv\b|\(v\)|\/v|\[v\]|volt/.test(h)) return { k: 1000, unit: "V" };
  const maxAbs = values.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return maxAbs <= 5 ? { k: 1000, unit: "V (assumed)" } : { k: 1, unit: "mV (assumed)" };
}

function currentScale(header: string | undefined, values: number[]): { k: number; unit: string } {
  const h = (header ?? "").toLowerCase();
  if (/(µ|u|μ)a\b/.test(h)) return { k: 1, unit: "µA" };
  if (/\bna\b|\(na\)|\/na/.test(h)) return { k: 1e-3, unit: "nA" };
  if (/\bma\b|\(ma\)|\/ma/.test(h)) return { k: 1e3, unit: "mA" };
  if (/\ba\b|\(a\)|\/a\b|\[a\]|amp/.test(h)) return { k: 1e6, unit: "A" };
  const maxAbs = values.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return maxAbs < 1e-2 ? { k: 1e6, unit: "A (assumed)" } : { k: 1, unit: "µA (assumed)" };
}

const POT_RE = /(^|[^a-z])(e|ewe|we|potential|voltage|e\s*\/|e\s*\()|^v$|^v\s*[\/(\[]|potential|ewe/i;
const CUR_RE = /current|<i>|^i\s*[\/(\[]|^i$|^i\b|amp/i;
const TIME_RE = /time|^t\s*[\/(\[]|^t$|^s$|cycle|scan|index|point/i;

export function parseCvText(text: string): ParsedCv {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const notes: string[] = [];
  let header: string[] | undefined;
  const table: number[][] = [];
  for (const line of lines) {
    const toks = splitLine(line);
    const nums = toks.filter(isNumeric).length;
    if (nums >= 2 && nums === toks.length) {
      table.push(toks.map(Number));
    } else if (table.length === 0 && toks.length >= 2) {
      header = toks; // keep the last text line before the data starts
    }
  }
  if (table.length < 10) throw new Error("We couldn't find potential and current columns in this file.");

  const width = Math.min(...table.map((r) => r.length));
  let pCol = 0;
  let iCol = 1;
  if (header && header.length >= width) {
    const p = header.findIndex((h) => POT_RE.test(h) && !TIME_RE.test(h) && !CUR_RE.test(h));
    const c = header.findIndex((h) => CUR_RE.test(h));
    if (p >= 0 && c >= 0 && p < width && c < width) {
      pCol = p;
      iCol = c;
    }
  } else if (width >= 3) {
    // No header: a strictly increasing first column is time - skip it.
    const first = table.map((r) => r[0]);
    const increasing = first.every((v, k) => k === 0 || v > first[k - 1]);
    if (increasing) {
      pCol = 1;
      iCol = 2;
      notes.push("First column looks like time; using columns 2 and 3.");
    }
  }

  const E = table.map((r) => r[pCol]);
  const I = table.map((r) => r[iCol]);
  const ps = potentialScale(header?.[pCol], E);
  const cs = currentScale(header?.[iCol], I);
  notes.push(`Potential read as ${ps.unit}, current as ${cs.unit}.`);
  return {
    rows: E.map((e, k) => ({ potential: e * ps.k, current: I[k] * cs.k })),
    notes,
  };
}
