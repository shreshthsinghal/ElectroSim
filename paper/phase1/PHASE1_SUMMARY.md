# ElectroSim: Phase 1 Computational Evidence & Pre-Registration Freeze Manifest

**Model version:** `es-mech-v2.0`  
**Release / Zenodo DOI:** `v2.0.0` · [10.5281/zenodo.25526099](https://doi.org/10.5281/zenodo.25526099) (commit `8641897`; prior `v1.0.0`: `10.5281/zenodo.25504215`)  
**Frozen weights file:** `src/lib/mechanism/model-weights.json` (1.51 MB)  
**Frozen weights SHA-256:** `A2FEEF1BBD4A016DC78E0AFA304694EB7092700210C73017BF40410C1A160485`  
**Python ↔ TypeScript parity:** `23/23` cases (`maxFeatureDiff = 0.00e+0`, `maxProbDiff = 4.44e-16`, `maxOodDiff = 1.78e-15`, `23/23` top-class & OOD flag agreement)  
**Pre-registration date:** 2026-12-22  

> [!IMPORTANT]
> **Pre-registration freeze for Phase 2 blind lab validation:** Before running any new experimental CVs in Phase 2, `es-mech-v2.0` (`SHA-256: A2FEEF1BBD4A016DC78E0AFA304694EB7092700210C73017BF40410C1A160485`) is frozen. Neither model weights, temperature ($T = 0.930637$), nor OOD thresholds (`score > 1.00`) may be modified after Phase 2 experimental curves are collected. All real-data results reported below (ECINN and Sheng et al.) are **development/public-benchmark results**, not blind tests.

---

## 1. Simulator Intermediate-Kinetics Validation & Grid Convergence (`C1`, `C2`)

Script: `ml/validate_full.py` · Data: `paper/phase1/simulator_validation.json` · Figure: `paper/phase1/fig_simulator_validation_full.png` / `.svg`

| Benchmark | Regime & points | Agreement vs. literature / analytical reference |
|---|---|---|
| Nicholson (1965) Quasi-E | 13 points, $\psi \in [0.1, 20]$ ($\Lambda \in [0.177, 35.45]$) | Max $|\Delta E_p|$ diff `4.59 mV` at $\psi = 0.1$; `-1.5` to `-2.1 mV` offset for $\psi \ge 0.75$ caused by our wider `-308 mV` switching window vs. Nicholson's `-110 mV` |
| Nicholson & Shain (1964) EC | 10 points, $k\tau \in [0.02, 2.0]$ | Max $|i_{pa}/i_{pc}|$ diff `0.0118` (exact baseline) across full transition (`0.986` → `0.360`) |
| Savéant EC′ transition & plateau | 11 points, $K \in [0.01, 500]$ | Pure kinetic plateau ($K \ge 10$): max relative error vs. $\sqrt{K}$ is **`0.483%`** (`10.048` vs. `10.000` at $K = 100$) |
| CE working curve | 10 points, $\lambda_{\text{CE}} \in [0.05, 15]$ | Max diff vs. Nicholson–Shain Eq. 59 empirical fit is **`2.78%`** (exact PDE solution converges smoothly between kinetic and diffusion limits) |

### Mesh & step-size convergence (`ml/sim.py`)

Relative peak/plateau current error vs. finest reference mesh (`dθ = 0.005, h0/4, γ = 1.06`):

| Configuration | Reversible E ($\Lambda = 10^4$) | Fast EC ($K = 100$) | Catalytic EC′ ($K = 100$) | Runtime / CV |
|---|---:|---:|---:|---:|
| Coarse (`dθ = 0.08, γ = 1.25`) | `+0.327%` | `-0.020%` | `+0.846%` | ~50–86 ms |
| **`gen.py` training (`dθ = 0.04, γ = 1.20`)** | **`+0.202%`** | **`+0.048%`** | **`+0.690%`** | **~121–127 ms** |
| Validate default (`dθ = 0.02, γ = 1.12`) | `+0.067%` | `+0.004%` | `+0.468%` | ~163–359 ms |
| Fine (`dθ = 0.01, h0/2, γ = 1.08`) | `+0.018%` | `-0.002%` | `+0.107%` | ~486–603 ms |
| Reference (`dθ = 0.005, h0/4, γ = 1.06`) | `0.000%` | `0.000%` | `0.000%` | ~1.05–1.24 s |

All training curves generated at `dθ = 0.04, γ = 1.20` are numerically converged to `< 0.7%` of the finest reference across both diffusive and stiff catalytic regimes.

---

## 2. Training Gap Closure, Disjoint Splits & Ensemble Gain (`A6`, `B4`, `B5`)

Script: `ml/train_v2.py` · Data: `paper/phase1/v2_evaluation.json`

- **Gap closed:** `v1.1` trained `Reversible` on $\Lambda \in [10, 10^4]$ and `Quasi-E` on $\Lambda \in [10^{-4}, 1.5]$, leaving $1.5 < \Lambda < 10$ ($\Delta E_p \approx 63\text{–}87\text{ mV}$) uncovered. `v2.0` uses the Matsuda–Ayabe boundary: `Reversible` $\Lambda \in [15, 10^4]$ and `Quasi-E` $\Lambda \in [10^{-4}, 8.0]$.
- **Strictly disjoint splits (zero shared underlying simulations):**
  - Train: `24,000` clean simulations (seed 100) → `48,000` augmented CVs (seed 101)
  - Validation (early stopping, temperature scaling, OOD threshold calibration): `3,200` separate simulations (seed 200) → `3,200` augmented CVs (seed 201)
  - Test (evaluated once): `4,000` separate simulations (seed 300) → `4,000` augmented CVs (seed 301)

### Individual networks vs. 3-MLP ensemble (`Xtest_v2`, `n = 4,000`)

| Model | Best val epoch | Disjoint val acc | Disjoint test acc | 95% Wilson CI |
|---|---:|---:|---:|---:|
| Seed 0 (`221 → 256 → 128 → 8`) | 76 | 93.53% | 94.48% | 93.72–95.14% |
| Seed 1 (`221 → 256 → 128 → 8`) | 94 | 94.06% | 94.53% | 93.78–95.19% |
| Seed 2 (`221 → 256 → 128 → 8`) | 115 | 94.50% | 95.18% | 94.47–95.80% |
| **ElectroSim v2.0 (3-MLP ensemble)** | n/a | **94.87%** | **95.20%** | **94.49–95.82%** |

Per-class test recall (`n = 500` each): `Reversible 99.0%`, `Quasi-E 93.2%`, `EC 99.2%`, `CE 100.0%`, `ECE 97.8%`, `EE 100.0%`, `EC' 94.4%`, `ECEC 78.0%`. (The sole major confusion remains catalytic plateau ambiguity `ECEC ↔ EC'`: 109 of 110 `ECEC` errors predict `EC'`.)

### Head-to-head `es-mech-v1.1` vs. `es-mech-v2.0`

| Benchmark | `es-mech-v1.1` | `es-mech-v2.0` | Change |
|---|---:|---:|---:|
| Disjoint `Xtest_v2` (`n = 4,000`) | 94.33% | **95.20%** | +0.87 pts |
| Newly closed gap $1.5 < \Lambda \le 8.0$ (`n = 75`) | 30.7% | **60.0%** | **+29.3 pts (2×)** |
| ECINN real E-family total (`n = 18`) | 15/18 (83.3%) | **18/18 (100.0%, 95% CI 82.4–100.0%)** | **+3/18** |
| - ECINN `Fe³⁺/Fe²⁺ / Pt` ($\Delta E_p = 78\text{–}115\text{ mV}$) | 2/5 | **5/5** | **Fixed completely** |
| Sheng et al. (2024) dev set (`n = 30`, per-curve) | 22/30 (73.3%) | **25/30 (83.3%, 95% CI 66.4–92.7%)** | **+3/30** |
| - Sheng substrate-free (`0 mM`, Reversible) | 6/6 | **6/6** | 100% |
| - Sheng clear EC (Nicholson $i_{pa}/i_{pc} \le 0.70$) | 10/10 | **10/10** | 100% |
| - Sheng per-set EC probability (`0 / 5 / 10 / 15 / 20 mM`) | `0.0 / 0.4 / 39.8 / 70.2 / 100.0%` | **`0.0 / 0.6 / 79.2 / 97.3 / 100.0%`** | Sharper monotonic trend |

---

## 3. Model Baselines Comparison (`B1`)

Script: `ml/baselines.py` · Data: `paper/phase1/baselines.json` · Figure: `paper/phase1/fig_baselines_comparison.png` / `.svg`

All models were selected/tuned strictly on `Xval_v2` and evaluated once on `Xtest_v2` (`n = 4,000`), ECINN (`n = 18`), and Sheng dev (`n = 30`):

| Model | Sim test acc (95% CI) | Macro-F1 | ECINN real (`n = 18`, 95% CI) | Sheng dev (`n = 30`) | Notes |
|---|---:|---:|---:|---:|---|
| Classical rules ($\Delta E_p$, ratio, plateau, peaks) | 41.08% (39.6–42.6%) | 0.372 | 14/18 (77.8%, 54.8–91.0%) | 26/30 (`0/6` sub-free) | Mislabels all 0 mM CoTPP as Quasi-E due to $iR$ drop |
| Logistic Regression (linear, L2) | 87.45% (86.4–88.4%) | 0.874 | 17/18 (94.4%, 74.2–99.0%) | 26/30 (`6/6` sub-free) | Misses Fe/Pt at 200 mV/s |
| Random Forest (300 trees) | 90.70% (89.8–91.6%) | 0.906 | 13/18 (72.2%, 49.1–87.5%) | 24/30 (`5/6` sub-free) | Fails **0/5** on real Fe/Pt (predicts CE) |
| HistGradientBoosting | 92.10% (91.2–92.9%) | 0.920 | 13/18 (72.2%, 49.1–87.5%) | 23/30 (`6/6` sub-free) | Fails **0/5** on real Fe/Pt (predicts CE) |
| Single MLP (`256 → 128`, seed 0) | 94.47% (93.7–95.1%) | 0.944 | 18/18 (100.0%, 82.4–100.0%) | 27/30 (`6/6` sub-free) | Strong single-net baseline |
| **ElectroSim v2.0 (3-MLP ensemble)** | **95.20% (94.5–95.8%)** | **0.952** | **18/18 (100.0%, 82.4–100.0%)** | **25/30 (`6/6` sub-free, `10/10` clear EC)** | Best simulated & real E-family accuracy |

**EchemNet comparison note:** EchemNet (Hoar et al., *ACS Electrochem.* 2025, 1, 52; `github.com/ZeroWeight/redox-detecting`) is licensed CC-BY-NC-ND 4.0 (preventing redistribution or integration), targets a different 8-class multi-redox taxonomy (`E, ECa, ECb, ECE, ECP, DISP, SR, T`) using Faster R-CNN on 1–6 scan rates, and does not distribute pretrained weights in its GitHub repository. Direct numerical comparison awaits pretrained checkpoints from the authors.

---

## 4. Controlled Augmentation Ablation Study (`B2`)

Script: `ml/ablations.py` · Data: `paper/phase1/ablations.json` · Figure: `paper/phase1/fig_ablations.png` / `.svg`

Matched 2-seed MLP ensembles trained from the exact same `24,000` clean `train_v2.npz` simulations with one laboratory artifact removed at a time (early stopped on disjoint `Xval_v2`; `Clean only` early stopped on clean `val_v2` so it trains to convergence):

| Condition | Clean sim test (`n = 4,000`) | Augmented sim test (`n = 4,000`) | ECINN real (`n = 18`) | Sheng dev (`n = 30`) | Sheng clear EC (`n = 10`) |
|---|---:|---:|---:|---:|---:|
| **Full augmentation** | **96.5%** | **94.8%** | **18/18 (100.0%)** | **26/30 (86.7%)** | **10/10** |
| Clean only (no artifacts) | 98.8% | **44.1%** | 14/18 (77.8%) | 18/30 (60.0%) | **0/10** |
| No charging current | 89.0% | **49.6%** | 14/18 (77.8%) | 25/30 (83.3%) | 7/10 |
| No uncompensated $iR$ drop | 90.0% | 85.7% | 15/18 (83.3%) | 26/30 (86.7%) | 10/10 |
| No window-edge onset | 94.9% | 90.6% | 13/18 (72.2%) | 26/30 (86.7%) | 10/10 |
| No sloping background | 94.3% | 90.6% | 16/18 (88.9%) | 26/30 (86.7%) | 10/10 |
| No random noise | 93.4% | 91.6% | 13/18 (72.2%) | 23/30 (76.7%) | 8/10 |
| No scan/sign flips | 96.8% | 95.1% | 15/18 (83.3%) | 23/30 (76.7%) | 10/10 |

**Key scientific finding:** Training on idealized simulated voltammograms achieves `98.8%` on clean simulations yet collapses to `44.1%` on realistic simulated CVs and **`0/10` on clear experimental EC curves**. Double-layer charging augmentation is the single largest contributor to sim-to-real transfer (`-45.2` pts on realistic test curves when removed; validation loss diverges from epoch 1), followed by uncompensated $iR$ drop (`-9.1` pts), window-edge onset, random noise, and sloping background. Removing *any* single artifact family lowers real ECINN performance below `18/18`.

---

## 5. Calibration & Selective Classification (`B3`)

Script: `ml/train_v2.py` · Data: `paper/phase1/v2_evaluation.json` · Figure: `paper/phase1/fig_calibration_coverage.png` / `.svg`

- Post-hoc temperature scaling fitted on disjoint `Xval_v2`: **$T = 0.930637$**
- Held-out test calibration (`n = 4,000`):
  - **ECE (15 bins):** `0.0085` (raw) → **`0.0054`** (calibrated)
  - **NLL:** `0.1220` → **`0.1215`**
  - **Brier score:** `0.0727` → **`0.0724`**
- **Selective classification (operational close-call rule, runner-up $p_2 \le 10\%$):**
  - Unflagged CVs: **81.27% coverage** at **99.23% accuracy**
  - Flagged close-call CVs (`18.73%`): `77.70%` accuracy (directing users to acquire additional scan rates precisely where single-CV physics is ambiguous).

---

## 6. Out-of-Domain (OOD) Detection (`A7`)

Script: `ml/train_v2.py` · Web implementation: `src/lib/mechanism/model.ts` (`scoreOod`), `src/app/api/extract/route.ts`, `src/components/electrosim/ai-analysis.tsx` · Figure: `paper/phase1/fig_ood_detection.png` / `.svg`

- **Method:** 24-component PCA (`99.42%` variance explained) combining reconstruction residual MSE and minimum class-conditional Mahalanobis distance across the 8 mechanism clusters in PCA space, normalized so `score > 1.00` equals the 99th-percentile threshold on disjoint `Xval_v2`.
- **In-distribution test FPR (`Xtest_v2`, `n = 4,000`):** **`1.20%`**
- **Real experimental lab CVs false-positive check (zero tuning on real data):**
  - ECINN (`n = 18`): **`0/18` flagged** (`max score = 0.352`)
  - Sheng et al. (`n = 30`): **`0/30` flagged** (`max score = 0.228`)
- **Synthetic OOD benchmark (`n = 200` per category, overall AUROC = `0.9830`):**

| Out-of-scope curve category | AUROC | TPR at threshold `score > 1.00` |
|---|---:|---:|
| Pure noise / random drift | **0.9976** | **99.0%** |
| Blank / pure capacitive box wave | **0.9954** | **96.0%** |
| Surface-adsorbed Laviron wave ($\text{sech}^2$, $\Delta E_p \approx 0$) | **0.9892** | **58.0%** |
| Clipped / saturated potentiostat trace | **0.9816** | **56.0%** |
| Multi-event (3 unrelated redox couples) | **0.9512** | 0.0% (well-ranked, scores ~0.65) |
| **Overall (1,000 OOD vs. 4,000 ID)** | **0.9830** | n/a |

In `/api/extract` smoke testing, a blank capacitive sweep that the raw neural network alone would misclassify as `ECE 100%` is flagged with `ood.score = 1.674` (`isOutOfDomain = true`), displaying an amber out-of-domain warning banner in the UI and prepending a warning to the mechanism reasoning.

---

## 7. Physical Multi-Scan Series Evaluation (`B6`)

Script: `ml/eval_multiscan.py` · Data: `paper/phase1/multiscan.json` · Figure: `paper/phase1/fig_multiscan.png` / `.svg`

Simulated `1,200` physical systems (`150` per mechanism, `7,200` CVs total) swept across `6` scan rates $v \in \{0.02, 0.05, 0.10, 0.20, 0.50, 1.00\}\text{ V/s}$ with physically coupled $\Lambda(v) \propto v^{-1/2}$, $K(v) \propto v^{-1}$, and charging/$iR \propto v^{1/2}$:

| Scan-rate subset | Arithmetic avg (app default) | Geometric mean (log-prob) | `ECEC` recall (arith / geom) | Other 7 mechanisms recall |
|---|---:|---:|---:|---:|
| 1 scan (`0.1 V/s`) | 96.08% | 96.08% | 69.3% / 69.3% | 99.3–100.0% |
| 2 scans (`0.05, 0.5 V/s`) | 96.75% | 96.75% | 74.0% / 74.0% | **100.0% all 7** |
| 3 scans (`0.02, 0.1, 1.0 V/s`) | 95.83% | **96.92%** | 66.7% / **76.7%** | 98.7–100.0% |
| 6 scans (`0.02–1.0 V/s`) | 96.42% | **96.83%** | 71.3% / **74.7%** | **100.0% all 7** |

Log-probability pooling improves `ECEC` separation by up to `+7.4` percentage points over a single CV because fast scan rates that resolve the intermediate chemical wave are not diluted by ambiguous catalytic plateaus at slow scan rates.

---

## 8. Phase 1 Verification & Go/No-Go Checklist

| Gate | Requirement | Status |
|---|---|---|
| `C1` | Simulator validated across intermediate kinetics (Nicholson, NS64, Savéant, CE) | **PASS** |
| `C2` | Spatial & temporal grid convergence quantified (`< 0.7%` error on training mesh) | **PASS** |
| `A6` | `1.5 < Λ < 10` training gap closed (`30.7% → 60.0%` on gap; `Fe/Pt 2/5 → 5/5`) | **PASS** |
| `B4` | Strictly disjoint train / val / test simulation seeds (zero leakage) | **PASS** |
| `B5` | Single-network vs. 3-MLP ensemble accuracy reported with 95% Wilson CIs | **PASS** |
| `B1` | Classical rules, Logistic Regression, Random Forest, HistGradientBoosting baselines | **PASS** |
| `B2` | Controlled 8-condition lab-artifact augmentation ablation study | **PASS** |
| `B3` | Post-hoc temperature scaling, reliability diagram, ECE/Brier, accuracy-coverage | **PASS** |
| `A7` | Lightweight OOD detector (`AUROC 0.983`, `0/48` real-data FPR) ported to web UI | **PASS** |
| `B6` | Physical multi-scan series benchmark (`1,200` systems × `6` scan rates) | **PASS** |
| Parity & build | Exact Python↔TS parity (`0.00e+0` / `4.44e-16` / `1.78e-15`), `24/24` quiz, `tsc`/`eslint`/`next build` = 0 errors | **PASS** |

---

## 9. Ready for Phase 2: Blind Experimental Validation Protocol

1. Record this commit hash and frozen `model-weights.json` SHA-256 (`A2FEEF1BBD4A016DC78E0AFA304694EB7092700210C73017BF40410C1A160485`) in your lab notebook / OSF pre-registration before taking new measurements.
2. Acquire fresh multi-scan CVs (5–6 scan rates each, e.g. `10–500 mV/s`) in Prof. Bhavana P's lab across at least **4–5 distinct mechanism classes** (target: `Reversible` e.g. ferrocene or $\text{Ru(NH}_3)_6^{3+}$, `Quasi-E` e.g. $\text{Fe(CN)}_6^{3-/4-}$ on bare GCE or $\text{Fe}^{3+/2+}$, `EC` e.g. ascorbic acid or acetaminophen oxidation, `EC'` e.g. a known electrocatalytic mediator + substrate, and `EE` e.g. viologen or anthraquinone or dual-couple mixture), plus **2 out-of-domain negative controls** (blank supporting electrolyte + a surface-adsorbed species or clipped scan).
3. Run the frozen `es-mech-v2.0` engine once on all newly collected files without touching any weights, preprocessing, or thresholds, and report every curve honestly (single-scan, multi-scan, OOD scores, and 95% Wilson CIs).
