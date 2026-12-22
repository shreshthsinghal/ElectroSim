# ElectroSim

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25526099.svg)](https://doi.org/10.5281/zenodo.25526099)

**A free web platform for simulating cyclic voltammograms and identifying electrochemical reaction mechanisms.**

Live: **https://electrosim.vercel.app**. No installation, no sign-in.

ElectroSim has two linked parts:

1. **A simulator** that computes cyclic voltammograms from Fick's second law, Butler–Volmer electron transfer and first-order chemistry (implicit finite differences on an expanding grid, in dimensionless form).
2. **A mechanism engine (`es-mech-v2.1`)** that reads an uploaded CV and assigns one of eight mechanisms (E, quasi-reversible E, EC, CE, ECE, EE, EC′, ECEC). It uses a temperature-calibrated ensemble of three neural networks trained strictly on 48,000 simulated CVs with realistic laboratory imperfections, paired with a PCA + class-conditional Mahalanobis out-of-domain (OOD) detector. Each answer comes with calibrated probabilities, the runner-up, classical evidence (ΔEp, Nicholson-corrected peak ratio, peak width), close-call and out-of-domain warnings, and kinetic parameters only where the classical theory applies.

The site also has teaching tools: tutorials, a parameter explorer, a scan-rate overlay, guided foot-of-the-wave analysis, a mechanism quiz and a lecture mode.

## Scope and current limitations

- **Simulator in the browser:** the live Simulation Studio covers **E and EC′**. The research simulator (`ml/sim.py`) covers all eight mechanisms and generated the training data.
- **Mechanism engine:** one main redox event per CV, planar diffusion, first-order chemistry, no adsorbed species.
- **Accuracy (`es-mech-v2.1`):** **94.45%** (95% CI 93.70–95.12%) on 4,000 strictly disjoint held-out *simulated* CVs (calibrated ECE `0.0074`, synthetic OOD AUROC `0.9769`, `18/18` on ECINN with `0/18` OOD flags). On external multi-laboratory experimental benchmarks (`408` unseen CVs across `19` open-access peer-reviewed publications and `6+` potentiostat brands — see [`paper/phase2/PHASE2_SUMMARY.md`](paper/phase2/PHASE2_SUMMARY.md)), frozen `es-mech-v2.0` achieved **real-vs-real OOD AUROC `0.913`** (`0/112` non-`EE` ID FPs), **TEMPO `EC` kinetic-crossover tracking Spearman $\rho = 0.976$** ($p = 3.3 \times 10^{-5}$), and `38.0%` strict / `46.5%` E-family blind accuracy (`n = 129`), exposing two pure-simulator prior gaps (`u_start` pre-wave baseline shortcut and `EE` $\Delta E^\circ$ truncation). Pure-simulator remediation (`es-mech-v2.1`, zero real data in training) lifted Phase 2A Macro-F1 `0.445 → 0.553` (`EE 29.4% → 76.5%`, `EE` OOD FPs `14 → 0`, spurious `CE` `25 → 6`) and on a fresh **prospective blind** Phase 2B cohort (`53` CVs from four 2025 *Nature Communications* papers) boosted `E`-family accuracy `+26.3` pts (`31.6% → 57.9%`) with **real-vs-real OOD AUROC `0.9923`** (`91.2%` TPR at `1/19` ID FPR). Details in [`ml/README.md`](ml/README.md), [`paper/phase1/PHASE1_SUMMARY.md`](paper/phase1/PHASE1_SUMMARY.md), and [`paper/phase2/PHASE2_SUMMARY.md`](paper/phase2/PHASE2_SUMMARY.md).
- **Single curves are ambiguous for some pairs** (quasi-E/CE, EC/ECE, EC′/ECEC). Upload several scan rates of the same sample where possible.
- **No user accounts yet.** Saved Workspace sessions are visible to every visitor; assignments and grading are switched off until instructor sign-in exists.

## Data and privacy

Uploaded CV files are analysed and discarded; they are not stored. See [`PRIVACY.md`](PRIVACY.md) or `/privacy` in the app.

## Running locally

Requirements: [Bun](https://bun.sh) 1.3+ (or Node 20+), and a PostgreSQL database for the optional save/dashboard features.

```bash
git clone https://github.com/shreshthsinghal/ElectroSim.git
cd ElectroSim
bun install
cp .env.example .env      # fill in DATABASE_URL and DIRECT_URL (Supabase or any Postgres)
bun run db:generate
bun run db:push           # create the tables
bun run dev               # http://localhost:3000
```

The simulator and mechanism engine run without a database; only Workspace, the dashboard counters and (if enabled) assignments need one.

Optional: `NEXT_PUBLIC_ENABLE_ASSIGNMENTS=true` turns assignments and grading back on. Use it only on a private deployment.

## Reproducing the mechanism engine

Everything needed to regenerate the training data, retrain the ensemble and rerun every reported test is in [`ml/`](ml/README.md):

| Step | Script |
|---|---|
| Simulator validation & convergence | `ml/validate.py`, `ml/validate_full.py`, `ml/accuracy_test.ts` |
| Training / val / test data | `ml/gen.py`, `ml/build.py` |
| Preprocessing and augmentation | `ml/features.py` (mirrored in `src/lib/mechanism/features.ts`) |
| Training, calibration & OOD (`v2.1` / `v2.0`) | `ml/train_v21.py`, `ml/train_v2.py` (legacy `v1.1`: `ml/train_final.py`) |
| Baselines, ablations & multi-scan | `ml/baselines.py`, `ml/ablations.py`, `ml/eval_multiscan.py` |
| Experimental dev benchmarks | `ml/real_datasets.py`, `ml/eval_real.py` (ECINN), `ml/eval_sheng.py` (Zenodo 10587576) |
| External blind validation (Phase 2A & 2B) | `ml/phase2_parsers.py`, `ml/build_phase2_manifest.py`, `ml/eval_blind_phase2.py`, `ml/eval_remediation_v21.py`, `ml/build_phase2b_manifest.py`, `ml/eval_blind_phase2b.py` |
| Python ↔ website parity | `ml/parity_check.ts`, `ml/quiz_check.ts`, `ml/parse_test.ts` |

Experimental datasets are not redistributed here; the scripts say where to download them.

## Repository layout

| Path | Contents |
|---|---|
| `src/app` | Next.js pages and API routes (`/api/simulate`, `/api/extract`, …) |
| `src/lib/mechanism` | Mechanism engine: parser, features, calibrated ensemble + OOD detector (`model-weights.json`, version `es-mech-v2.1`) |
| `src/components/electrosim` | User interface |
| `ml/` | Research simulator, training pipeline and evaluation scripts |
| `prisma/` | Database schema |
| `electrosim/`, `python_api/` | Earlier Python prototype (summer 2026), kept for reference; not used by the live site |

## Citing ElectroSim

Please cite the software using [`CITATION.cff`](CITATION.cff) (GitHub shows a "Cite this repository" button) or the Zenodo archive DOI [10.5281/zenodo.25526099](https://doi.org/10.5281/zenodo.25526099) (`v2.0.0` / `es-mech-v2.0`; earlier `v1.0.0` / `es-mech-v1.1` archive: [10.5281/zenodo.25504215](https://doi.org/10.5281/zenodo.25504215)). A paper describing ElectroSim is in preparation.

## Licence

[MIT](LICENSE)
