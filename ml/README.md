# ElectroSim mechanism engine — training pipeline

The live engine (`src/lib/mechanism/`, used by `POST /api/extract`) is an
ensemble of 3 small neural networks trained entirely on simulated cyclic
voltammograms. Everything needed to reproduce it lives here.

| File | Purpose |
|---|---|
| `sim.py` | Implicit finite-difference CV simulator (dimensionless, banded solve per step). Butler–Volmer couples + first-order chemistry; per-species diffusion coefficients. |
| `validate.py` | Checks the simulator against textbook results. |
| `gen.py` | Samples mechanism parameters and simulates clean CVs. `python3 gen.py 500 data/train_1.npz 1` (≈90 s per 4,000 curves on 2 cores). |
| `features.py` | Preprocessing shared with `src/lib/mechanism/features.ts`, plus training-time lab-artifact augmentation. |
| `build.py` | Applies fresh artifacts and featurizes. |
| `train_final.py` | Trains the 3-network ensemble and writes `src/lib/mechanism/model-weights.json`. |
| `eval_real.py` | Scores the model on published experimental CVs. |
| `parity_check.ts` / `route_test.ts` / `parse_test.ts` | Check the TypeScript engine against Python, the API route end-to-end, and the file parser. Run with `npx tsx`. |

## Classes and simulated parameter ranges (dimensionless)

| Class | Mechanism | Key ranges |
|---|---|---|
| Reversible | A + e ⇌ B | Λ 10–10⁴ |
| Quasi-E | A + e ⇌ B (slow ET, down to irreversible) | Λ 10⁻⁴–1.5 |
| EC | + B → C | K 0.08–100 |
| CE | Z ⇌ A, then A + e ⇌ B | K_eq 10⁻³–0.1, λ_CE = K_eq√(k_f+k_b) 0.08–1.5 |
| EE | A + e ⇌ B, B + e ⇌ C | E₂ − E₁ = −90 to −360 mV |
| ECE | + B → C, C + e ⇌ D | E₂ − E₁ = +50–260 mV or −90 to −310 mV |
| EC′ | B + S → A (pseudo-first-order) | K 0.3–500 |
| ECEC | B → C, C + e ⇌ D, D → A | K₁ 0.3–300, K₂ 0.1–100 |

All classes: α 0.35–0.65, diffusion-coefficient ratios 0.3–3×, random windows.
Augmentation: charging current (0–25 % of peak), sloping background, noise
(0–6 %), uncompensated iR (0–30 mV at peak), sampling density, arbitrary
units/offsets, oxidation-first scans, US/IUPAC sign conventions.

## Simulator validation (`validate.py`)

| Check | Simulated | Theory |
|---|---|---|
| Reversible peak current ψ_p | 0.4467 | 0.4463 |
| Reversible ΔE_p | 58.1 mV | 57–58 mV |
| Irreversible ψ_p (α = 0.5) | 0.3507 | 0.3506 |
| EC′ plateau, K = 100 | 10.05 | √K = 10.00 |
| EC (fast, K = 100) E_p shift | 39.1 mV | 39.1 mV |
| EE peaks (E₂ − E₁ = −206 mV) | −29, −231 mV | −28, −234 mV |
| E½ shift, D_B/D_A = 0.5 | −9.2 mV | −8.9 mV |

## Accuracy

**Held-out simulated test set** (3,200 curves, unseen seeds, with artifacts): **96.3 %**.
Main confusion: EC′ ↔ ECEC (both catalytic plateaus; a single CV rarely
separates them). Every other class is ≥ 97 %.

**Published experimental CVs** (Chen & Compton, `nmerovingian/ECINN`, GPL-3.0):

| System | Expected | Correct |
|---|---|---|
| Ru(NH₃)₆³⁺ / glassy carbon, 25–200 mV/s (2 series) | Reversible | 8 / 8 |
| Fe³⁺/Fe²⁺ / glassy carbon, 1 M H₂SO₄, 10–200 mV/s | Quasi-E (ΔEp 466–710 mV) | 5 / 5 |
| Fe³⁺/Fe²⁺ / Pt, 1 M H₂SO₄, 10–200 mV/s | Quasi-E (ΔEp 78–115 mV) | 2 / 5 (rest → CE, flagged as a close call) |
| **Total** | | **15 / 18** |

Known limits: one CV at one scan rate cannot always separate quasi-reversible
E from CE, or EC′ from ECEC; the API says so when the top two are close.
Real test data currently covers only the E family.
