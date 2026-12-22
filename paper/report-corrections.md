# Text corrections for the report and the paper draft (Phase 0)

Each item says **where**, **what to change** and **why**. Section numbers refer to the end-semester report (PROJECT REPORT, 57 pp).

## 1. Claims that must match the software

| Where | Replace | With | Why |
|---|---|---|---|
| Abstract, §4.6 "Interpretation", Ch 11 item 1 | "agrees with all of them to within 0.5%" / "Every check agrees to within 0.5%" | "all current and plateau checks agree within 0.5% and all peak-potential checks within 3 mV" | EC′ at K = 300 is +0.52 %; EE peaks differ by up to 3 mV (absolute, not %). |
| Slide 7 / any figure caption | "within 0.4 % on every analytic check" | same wording as above; label which rows come from the research simulator (EE) and which from the website simulator | The table mixes both simulators. |
| §9.1 Simulation Studio | "sets the concentration, diffusion coefficient, electrode area, scan rate, k⁰, α, and the catalytic rate" | "sets the scan rate and catalytic rate constant; electron transfer is treated as Nernstian (α fixed at 0.5) in the current version" | α is locked ("Coming in v0.2") and k⁰ is not an input in the live Studio. |
| §10.2 novelty item 2 | "A user can simulate the suggested mechanism with the same equations that trained the classifier" | "The classifier was trained on the same validated physics as the simulator; the live Studio currently simulates E and EC′, and the research simulator (all eight mechanisms) is in the open-source repository" | Only 2 of 8 mechanisms are simulated in the browser. |
| Fig 9.2 | current screenshot (shows k₀ for an EC result) | **done**: retaken from the live site (`paper/figures/fig_9_2_mechanism_analysis.png`, 22 Dec 2026): shows `k₀: n/a` (`coupled chemistry: ΔEp not kinetic`), `Engine v5-trained (es-mech-v1.1)`, and privacy notice; Fig 9.1 retaken as `paper/figures/fig_9_1_simulation_studio.png` | Screenshot contradicted §7.4. |
| Fig 9.2 caption | n/a | add: "The 'overall' percentage averages heuristic scores for peak detection, mechanism and parameters; it is not a calibrated probability." | Reviewers will ask what 90.4 % means. |
| §9.2 Instructors | "assignments with automatic grading; a grading dashboard" | "assignments and auto-grading are implemented but switched off on the public site until instructor sign-in is added" | Feature now disabled (no accounts = anyone could edit grades). |
| §9.3 / Table 9.1 | "saved work is visible to everyone" | keep, and add: "Uploaded CV files are analysed and discarded; only sessions a user explicitly saves are stored (see PRIVACY.md)." | Verified in code: `/api/extract` writes nothing. |
| §7.4 close-call warning | "when the top two probabilities are near each other" | "when the runner-up has more than 10 % probability and the pair is one that a single CV cannot separate (quasi-E/CE, EC/ECE, EC′/ECEC, reversible/quasi-E)" | This is the rule in `src/app/api/extract/route.ts`. |
| §7.5 several scan rates | "the evidence is combined" | "the class probabilities are averaged over the scans (up to 12)" | States the actual combination rule. |

## 2. Internal consistency

| Where | Change |
|---|---|
| §1.4 Scope | "single-electron-transfer couples" → "mechanisms built from one-electron transfer steps" (EE, ECE and ECEC involve two electrons). |
| Ch 7 headings | "7.2 Stages 2–5" → "Stages 2–4"; "7.3 Stage 5" stays; "7.4 Stage 6" stays. |
| §3.2 item 1 vs Table 6.1 | Reversible is defined as Λ ≥ 15 but the E class is sampled from Λ = 10, and quasi-E only up to 1.5. Until the model is retrained (Phase 1), state both ranges explicitly and add to Limitations: "CVs with ΔEp of roughly 65–89 mV (1.5 < Λ < 10) lie between the two training ranges." |
| Fig 2.2 | **done**: regenerated with fine point spacing (`paper/figures/make_fig_2_2.py` → `fig_2_2_reversible_cv.svg` / `.png`: `Epc = −28.5 mV`, `Epa = +29.8 mV`, `ΔEp = 58.3 mV`); drop the 4.6 mV caveat. |
| §5.7 | Report all three single networks on the 3,200-curve **test** set, not their validation scores. |
| §8.4 / Fig 8.4 | Say the reference labels come from Sheng et al.'s model (not chemists), and that Fig 8.4 compares trends, not accuracy. Name the 11 "clearly EC" curves. Treat this dataset as a development set (it influenced training). |
| §8.4 interpretation | Replace "transition zone" explanation of the EE/ECE assignments at fast scans with: "At fast scan rates some curves were assigned EE or ECE, which is not physically expected; uncompensated resistance and charging current are the likely causes and are under investigation." |
| Table 8.1 | Move the quiz check (24/24) out of "tests" into "consistency checks": the curves come from the same simulator. |
| Title | "Physics-Trained Neural Network" → "Neural Network Trained on Physics-Based Simulations" (avoids confusion with physics-informed networks such as ECINN). |
| Abbreviations | Add CoTPP, DMF, n-BuBr, iR, E½, IUPAC. |
| Table of contents | Add page numbers. Remove the duplicated Fig 9.5 caption. Fix the truncated Fig 5.2(b) title. |

## 3. Figures generated with AI

Report Figs 2.1, 2.3 and 6.1 were generated with Google Gemini. Replace them with the code-drawn versions in `paper/figures/` (regenerate with `python paper/figures/make_schematics.py`):

| Report figure | Replacement |
|---|---|
| Fig 2.1 three-electrode cell | `fig_three_electrode_cell.svg` / `.png` |
| Fig 2.3 diffusion layer | `fig_diffusion_layer.svg` / `.png` (and `fig_diffusion_layer_wide.svg` / `.png` for slides; now also shows concentration profiles) |
| Fig 6.1 training pipeline | `fig_training_pipeline.svg` / `.png` (and `fig_training_pipeline_strip.svg` / `.png` for slide 11) |

New captions should drop "(Illustration generated with Google Gemini)". Slides 3, 6 and 11 have been updated in `END SEM PPT (Phase 0 updated).pptx`.

## 4. Disclosures the paper will need

- **AI assistance (draft, edit to match what actually happened):** "Parts of the ElectroSim source code were written with the assistance of AI coding tools (Anthropic Claude; the Z.ai development environment), as recorded in the repository history. The authors reviewed, tested and take responsibility for all code, and made all scientific and design decisions. [Language editing of the manuscript used … / no AI tools were used to write the manuscript.]" ACS asks for this in the Acknowledgments or Methods; JOSS needs a dedicated AI-usage section.
- **Data availability:** code and trained weights archived on Zenodo at DOI `10.5281/zenodo.25504215` (v1.0.0, `es-mech-v1.1`, weights SHA-256 `AF65D54CBB049D10A86D2921BADFB53608FEAABFBFB45428667A18F5808E5477`); experimental data from ECINN (GPL-3.0, not redistributed) and Zenodo 10587576 (cite with its licence).
- **Contributions:** the Summer 2026 Python prototype (`electrosim/`, `python_api/`) was co-developed with another student (see git history and `electrosim/__init__.py`). Decide with your supervisor whether this is acknowledged in the paper; reviewers and the repository history will show it either way.

## 5. References to fix

Copy the DOIs already on deck slide 19 into the report's reference list (refs 1–7), add author names for MAGICV (Ambrose et al.), cite the ECINN paper rather than only the GitHub repository, and verify volume/page details for refs 8–19.
