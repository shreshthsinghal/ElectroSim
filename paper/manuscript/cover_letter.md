# Cover Letter (RSC *Digital Discovery*)

**Date:** [Insert submission date]  
**To:** The Editorial Board, *Digital Discovery*, Royal Society of Chemistry  
**From:** Prof. Bhavana P (Corresponding Author) and Shreshth Singhal  
Department of Chemistry, Birla Institute of Technology and Science, Pilani, K. K. Birla Goa Campus, Zuarinagar, Goa 403726, India  
**Corresponding Author Email:** [Insert institutional BITS Pilani email for RSC Read & Publish OA verification]

---

Dear Editor,

We are pleased to submit our original Research Article entitled **"ElectroSim: Calibrated Pure-Simulator Machine Learning for Cyclic Voltammetry Mechanism Identification and Pre-Registered Multi-Laboratory Failure Diagnosis Across 408 Experimental Voltammograms"** for consideration in *Digital Discovery*.

Machine learning models trained on digital finite-difference simulations promise rapid mechanistic screening of cyclic voltammograms (CVs), yet their reliability across unseen laboratories, potentiostats, and out-of-scope electrode processes remains poorly quantified. In particular, existing studies rarely combine (i) calibrated uncertainty and explicit out-of-domain (OOD) rejection, (ii) cryptographically pre-registered multi-laboratory blind benchmarks that honestly report failure modes, and (iii) an openly accessible, zero-installation software platform usable directly by bench chemists and students.

In this work, we introduce **ElectroSim** (`https://electrosim.vercel.app`, MIT licence), a free, no-login browser platform uniting a validated dimensionless finite-difference CV simulator with a temperature-calibrated 3-MLP mechanism ensemble and an unsupervised PCA-Mahalanobis OOD detector across eight planar-diffusion mechanisms (reversible E, quasi-reversible E, EC, CE, ECE, EE, EC', and ECEC). Crucially, we present a **cryptographically pre-registered, closed-loop sim-to-real validation study across 408 unseen experimental CVs drawn from 20 independent open-access sources** (17 peer-reviewed journal articles and 3 Zenodo repositories) spanning six potentiostat brands:

1. **Simulator Fidelity, Baselines, and Controlled Ablations (Phase 1):** Our dimensionless PDE solver reproduces classical Nicholson, Nicholson-Shain, and Savéant working curves to `< 0.7%` convergence error. On 4,000 strictly disjoint simulated CVs with realistic laboratory imperfections, frozen `es-mech-v2.0` reaches `95.20%` accuracy (`ECE = 0.0054`), outperforming classical rules (`41.1%`) and linear/tree baselines (`87.5-92.1%`). Controlled ablations prove that idealized simulation training collapses to `44.1%` under laboratory artifacts (`0/10` on experimental EC curves), with double-layer charging augmentation contributing `-45.2` percentage points.
2. **Pre-Registered Multi-Laboratory Blind Stress Test (Phase 2A, 355 CVs):** After cryptographically archiving `es-mech-v2.0` on Zenodo (`10.5281/zenodo.25526099`), single-shot blind evaluation across 16 external sources yielded strong real-vs-real OOD rejection (`AUROC = 0.9128`, 95% CI `0.880-0.943`; `0/112` non-EE false alarms, rescuing `66/73` capacitive blanks from confident ECE hallucinations) and zero-shot tracking of the Savéant kinetic crossover of a molecular TEMPO EC system (`Spearman rho = 0.976`, `p = 3.31e-5`), while transparently exposing a drop to `38.0%` strict 8-class accuracy.
3. **Causal Pure-Simulator Remediation and Prospective Blind Confirmation (Phase 2B, 53 CVs):** Read-only causal diagnosis traced remediable blind errors to two pure-simulator prior omissions: narrow pre-wave baseline windows (`u_start <= 14 RT/F`, driving `25/25` spurious CE calls) and truncated EE separation (`Delta E^0 <= 360 mV`, causing `14/14` in-domain OOD flags). Repairing only these priors strictly inside the PDE simulator (with **zero real experimental CVs in training**) produced `es-mech-v2.1`, lifting Phase 2A EE recall by `+47.1` pts (`p = 0.0078`), cutting spurious CE calls `4.2x` (`p = 3.81e-6`), and eliminating all `14/14` EE OOD false alarms (`p = 0.0042`), while transparently reporting a Cycle-2 tradeoff on asymmetric quinoxalines (`p = 0.0225`). Head-to-head strictly prospective blind evaluation on 53 unseen CVs from four 2025 *Nature Communications* papers confirmed `+26.3` pts E-family recovery (`31.6% -> 57.9%`; `4/4` flavins `100%` reversible) and a statistically significant jump in real-vs-real OOD detection to `AUROC = 0.9923` (`95% CI 0.972-1.000`, paired bootstrap `p = 0.0272`; `91.2%` TPR at `1/19` ID FPR, `p = 0.0078`).

**Why *Digital Discovery*:** Our manuscript sits squarely at the intersection of scientific machine learning, FAIR electrochemical data benchmarking (including the recently published *Digital Discovery* DUCK database, 2026, 5, 1736), honest failure-mode analysis, and open-source chemical software. Every figure, table, statistical test, pinned Python environment (`ml/requirements.txt`, `ml/environment.yml`), walkthrough notebook (`notebooks/01_electrosim_walkthrough.ipynb`), and passing GitHub Actions CI check is packaged for *Digital Discovery*'s dedicated Data and Code Review and permanently archived on Zenodo (`v2.1.0`, DOI: `10.5281/zenodo.25542012`; pre-registered `v2.0.0` freeze: `10.5281/zenodo.25526099`), with full compliance with the Artrith et al. (*Nat. Chem.* 2021) ML-in-chemistry checklist (Table S6).

**Generative AI Disclosure (RSC Policy):** During the preparation of this software and manuscript, the authors used AI-assisted coding and language tools (Google Antigravity / Gemini, Anthropic Claude, and Z.ai) for web-interface engineering, refactoring, and prose editing. The authors reviewed, tested, and edited all outputs and take full responsibility for the scientific methodology, numerical validation, and content of this publication.

**Open Access Eligibility Note:** The corresponding author (Prof. Bhavana P) is affiliated with BITS Pilani, India, and requests institutional Read & Publish / ONOS Gold Open Access verification if eligible at acceptance.

We confirm that this manuscript is original, has not been published elsewhere, is not under consideration by any other journal, and has been approved by all authors. We have no conflicts of interest to disclose. A list of six independent suggested reviewers with no conflicts of interest is enclosed in `suggested_reviewers.md`.

Thank you for your time and consideration.

Sincerely,

**Prof. Bhavana P** (Corresponding Author)  
**Shreshth Singhal**  
Department of Chemistry, BITS Pilani, K. K. Birla Goa Campus, Goa 403726, India

---

*Backup Venue Note (ACS Electrochemistry): If submitting instead to ACS Electrochemistry, keep this identical scientific summary, retain the Safety Statement in Methods and the Generative AI Disclosure in Acknowledgements, and attach the 600-DPI 8 x 4 cm TOC graphic (`figures/toc_graphic.tif`) as the initial-submission TOC/Abstract graphic (ACS requires max 8.25 x 4.45 cm, which our 8.0 x 4.0 cm TIFF satisfies directly).*
