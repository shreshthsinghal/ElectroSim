# Contributing to ElectroSim

Thank you for your interest in contributing to ElectroSim! This repository hosts both the live Next.js/TypeScript web platform (`https://electrosim.vercel.app`) and the open-source Python PDE simulation, training, and pre-registered validation pipeline (`ml/` and `paper/`).

## Ways to Contribute

- **New electrochemical mechanisms or PDE physics extensions:** Reversible chemical steps (`E_r C_r E_r` square schemes), finite-substrate `EC'` catalysis (Savéant zones K/KT), or multi-cycle steady-state PDE solvers (`ml/sim.py`).
- **Open-access experimental CV benchmarks:** Permissively licensed (CC-BY or MIT) raw CV datasets, especially unambiguous soluble `CE` and `ECEC` multi-scan series not yet represented in public repositories.
- **Potentiostat file parsers:** Additional instrument export formats in `src/lib/mechanism/parse.ts` with corresponding regression tests in `ml/parse_test.ts`.
- **Web UI and educational modules:** Improvements to Simulation Studio, Mechanism Analysis, tutorials, or accessibility in `src/components/electrosim/`.

## Development & Verification Checklist

Before opening a pull request, please verify that all automated checks pass:

```bash
# 1. Python simulator physics validation
python ml/validate.py

# 2. TypeScript type-check, lint, mechanism consistency, and build
npx tsc --noEmit
npm run lint
npx tsx ml/quiz_check.ts
npx tsx ml/parse_test.ts
npx tsx ml/accuracy_test.ts
npm run build
```

If you modify `ml/features.py`, `src/lib/mechanism/features.ts`, or `src/lib/mechanism/model-weights.json`, you must also verify bit-exact Python/TypeScript parity:

```bash
npx tsx ml/parity_check.ts
```

## Scientific Integrity & Pre-Registration Policy

- **Never commit raw third-party experimental CV files** into Git (`ml/realdata/` is gitignored). Add persistent DOIs, licence metadata, and deterministic parsing rules instead.
- **Never edit cryptographically locked benchmark manifests** (`paper/phase2/blind_manifest.json`, `paper/phase2/phase2b_manifest.json`) or frozen release checksums. Any new benchmark cohort should be added as a separate, versioned manifest.
- **Keep training strictly synthetic** unless explicitly proposing a clearly separated hybrid fine-tuning branch.

## Licence

All contributions are licensed under the [MIT License](LICENSE).
