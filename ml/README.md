# ElectroSim mechanism engine — training pipeline

The live engine (`src/lib/mechanism/`, used by `POST /api/extract`) is an
ensemble of 3 small neural networks trained entirely on simulated cyclic
voltammograms. Everything needed to reproduce it lives here.

| File | Purpose |
|---|---|
| `sim.py` | Implicit finite-difference CV simulator (dimensionless, banded solve per step). Butler–Volmer couples + first-order chemistry; per-species diffusion coefficients. |
| `validate.py` / `validate_full.py` | Checks the simulator against limiting textbook values (`validate.py`) and full intermediate-kinetics curves + spatial/temporal grid convergence (`validate_full.py`). |
| `gen.py` | Samples mechanism parameters (gap-closed `v2.0` kinetic ranges) and simulates clean CVs across 8 workers. |
| `features.py` | Preprocessing shared with `src/lib/mechanism/features.ts`, plus training-time lab-artifact augmentation. |
| `build.py` | Applies fresh artifacts and featurizes in parallel. |
| `train_v2.py` / `train_v21.py` | Trains the `es-mech-v2.0` (`221` features) and pure-simulator remediated `es-mech-v2.1` (`269` features, widened `EE` prior + pre-wave baseline/Cycle-2 tail augmentations) 3-MLP ensembles with disjoint validation early stopping, temperature scaling, and PCA(24) + class-conditional Mahalanobis OOD detector. |
| `baselines.py` / `ablations.py` / `eval_multiscan.py` | Benchmark classical rules, Logistic Regression, Random Forest, HistGradientBoosting vs. `v2.0`; 8-condition lab-artifact ablations; 1,200 physical 6-scan-rate series. |
| `real_datasets.py` / `eval_real.py` / `eval_sheng.py` | Score models on published experimental dev sets (ECINN & Sheng et al.). |
| `phase2_parsers.py` / `build_phase2*_manifest.py` / `eval_blind_phase2*.py` / `eval_remediation_v21.py` | Strictly pre-registered external blind evaluation across 408 experimental CVs (19 peer-reviewed publications): Phase 2A (`355` CVs, frozen `v2.0` blind + `v2.1` post-hoc remediation) and Phase 2B (`53` CVs from four 2025 *Nat. Commun.* papers, prospective blind). |
| `parity_check.ts` / `quiz_check.ts` / `parse_test.ts` | Verify exact Python ↔ TypeScript parity (features, probabilities, OOD score), 24 quiz curves, and CV file parsing. Run with `bun` or `npx tsx`. |

## Classes and simulated parameter ranges (dimensionless)

| Class | Mechanism | Key ranges |
|---|---|---|
| Reversible | A + e ⇌ B | Λ 15–10⁴ (Matsuda–Ayabe criterion; `v1.1` used 10–10⁴) |
| Quasi-E | A + e ⇌ B (slow ET, down to irreversible) | Λ 10⁻⁴–8.0 (closes `v1.1`'s 1.5–10 gap) |
| EC | + B → C | K 0.08–100 |
| CE | Z ⇌ A, then A + e ⇌ B | K_eq 10⁻³–0.1, λ_CE = K_eq√(k_f+k_b) 0.08–1.5 |
| EE | A + e ⇌ B, B + e ⇌ C | E₂ − E₁ = −150 to −668 mV (`v2.1`; `v2.0` used −150 to −360 mV) |
| ECE | + B → C, C + e ⇌ D | E₂ − E₁ = +50–260 mV or −90 to −310 mV |
| EC′ | B + S → A (pseudo-first-order) | K 0.3–500 |
| ECEC | B → C, C + e ⇌ D, D → A | K₁ 0.3–300, K₂ 0.1–100 |

All classes: α 0.35–0.65, diffusion-coefficient ratios 0.3–3×, random windows.
Augmentation (`v2.1`): pre-wave flat-baseline padding (`+2` to `+32 RT/F`, all classes equally), Cycle-≥-2 decaying positive diffusion tail (`3–45%` of peak), charging current (0–50 % of peak), onset of another process at the negative window edge, span-normalized sloping background, noise (0–6 %), uncompensated iR (0–30 mV at peak), sampling density, arbitrary units/offsets, oxidation-first scans, US/IUPAC sign conventions.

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

## Accuracy (`es-mech-v2.0`, see `paper/phase1/PHASE1_SUMMARY.md` for full tables & figures)

- **Strictly disjoint simulated test set** (`4,000` curves, unseen simulation seeds, with lab artifacts): **95.20%** (95% CI `94.49–95.82%`, macro-F1 `0.952`; single networks `94.48–95.18%`; beats classical rules `41.1%`, Logistic Regression `87.5%`, Random Forest `90.7%`, and HistGradientBoosting `92.1%`). Main confusion remains catalytic plateau ambiguity `EC′ ↔ ECEC`.
- **Calibration & selective classification:** Temperature scaling ($T = 0.931$) reduces test ECE from `0.0085` → `0.0054`; unflagged predictions ($p_2 \le 10\%$) achieve **99.23% accuracy at 81.27% coverage**.
- **Out-of-domain (OOD) detection:** PCA ($k = 24$) reconstruction residual + class-conditional Mahalanobis distance achieves **AUROC `0.983`** across 5 out-of-scope curve families (`1.20%` ID test FPR, **`0/48` false flags** on ECINN + Sheng lab CVs).

### Real data 1 — E family (Chen & Compton, `nmerovingian/ECINN`, GPL-3.0)

| System | Expected | `v1.1` | `v2.0` |
|---|---|---:|---:|
| Ru(NH₃)₆³⁺ / glassy carbon, 25–200 mV/s (2 series) | Reversible | 8 / 8 | **8 / 8** |
| Fe³⁺/Fe²⁺ / glassy carbon, 1 M H₂SO₄, 10–200 mV/s | Quasi-E (ΔEp 466–710 mV) | 5 / 5 | **5 / 5** |
| Fe³⁺/Fe²⁺ / Pt, 1 M H₂SO₄, 10–200 mV/s | Quasi-E (ΔEp 78–115 mV) | 2 / 5 | **5 / 5** |
| **Total** | | 15 / 18 | **18 / 18** (95% CI 82.4–100.0%, `0/18` OOD) |

### Real data 2 — EC development set (Sheng et al., *Nat. Commun.* 15, 2781 (2024), Zenodo 10587576)

Co(II/I)TPP in DMF with 0–20 mM n-BuBr, 6 scan rates per concentration (30 CVs). Reported as a **development set** (influenced `v1.1` augmentation design; never claimed as a blind test).

| Group | `v2.0` result |
|---|---|
| Per-curve accuracy vs. concentration-set labels | **25 / 30** (83.3%, 95% CI 66.4–92.7%, up from `22/30` on `v1.1`) |
| Per-set (6 scan rates averaged) | **4 / 5** (monotonic EC prob: `0.0 / 0.6 / 79.2 / 97.3 / 100.0%`; miss is borderline 10 mM) |
| No substrate (`0 mM`, pure E) | **6 / 6** Reversible |
| Clear EC (Nicholson $i_{pa}/i_{pc} \le 0.70$) | **10 / 10** EC |
| Out-of-domain false positives | **0 / 30** (max score `0.228`) |

Known limits: one CV at one scan rate cannot always separate quasi-reversible
E from CE, weak EC from ECE, reversible-C $E_r C_r E_r$ square schemes from
normalized Quasi-E, or substrate-depleted zone-K EC′ from ECEC; the API warns
when the top two are close or when a curve is out of domain. See
`paper/phase2/PHASE2_SUMMARY.md` for full blind external validation across
`408` experimental CVs from `19` open-access publications (`es-mech-v2.0`
frozen blind Phase 2A + `es-mech-v2.1` pure-simulator remediation & prospective
blind Phase 2B).
