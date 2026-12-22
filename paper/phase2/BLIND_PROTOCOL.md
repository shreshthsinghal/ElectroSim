# ElectroSim — Phase 2 Pre-Registered Blind External Experimental Validation Protocol

> [!IMPORTANT]
> **STRICT BLINDNESS STATUS: LOCKED — ZERO INFERENCE PERFORMED.**  
> Not a single curve in `paper/phase2/blind_manifest.json` has been evaluated by `es-mech-v2.0` (or any baseline classifier). All dataset selections, exclusions, and ground-truth labels below were frozen strictly from peer-reviewed publication text and raw-file data-integrity checks prior to running `ml/eval_blind_phase2.py`.

---

## 1. Cryptographic Pre-Registration Freeze

| Artifact | Path / Identifier | SHA-256 / DOI |
|---|---|---|
| **Frozen model weights** (`es-mech-v2.0`) | `src/lib/mechanism/model-weights.json` | `A2FEEF1BBD4A016DC78E0AFA304694EB7092700210C73017BF40410C1A160485` |
| **Zenodo pre-registration release** | `v2.0.0` (commit `8641897`) | [10.5281/zenodo.25526099](https://doi.org/10.5281/zenodo.25526099) |
| **Locked blind manifest** | `paper/phase2/blind_manifest.json` | `E5D350AF8FF2910B0257B6A84D78C86710459F4EEF7E3705FB52898572663977` |
| **Locked one-shot evaluator** | `ml/eval_blind_phase2.py` | Enforces SHA-256 verification before scoring |
| **Frozen hyperparameters** | Temperature $T = 0.930637$; OOD flag `score > 1.00`; close-call `p2 > 0.10` | Unchanged from Phase 1 |

**Zero overlap guarantee:** Every dataset in this benchmark is strictly independent of ElectroSim's Phase 1 training simulations (`ml/sim.py`), the Chen & Compton ECINN dataset, and the Sheng et al. (*Nat. Commun.* 2024, Zenodo `10587576`) development dataset. Raw third-party files reside exclusively in gitignored `ml/realdata/phase2_blind/` and are not redistributed in git.

---

## 2. Locked Benchmark Overview (`355` Experimental CVs Across `15` Open-Access Sources)

### 2A. Primary Blind In-Domain Mechanism Set (`n = 129` CVs, `6` Mechanisms, `9` Publications, `5+` Potentiostats)

| Ground-truth mechanism | Curves (`n`) | Publications | Multi-scan series | Chemical systems & literature basis |
|---|---:|---:|---:|---|
| **`Reversible`** | **22** | 6 | 1 (`7` scans) | `[CpN3H]2+` under $\text{N}_2$ (`nc_79096` Fig. S4/S5/S20A); `MC-TEMPO` (`22938928`); `(SPr)2V`, `AV-3c/3e/3f` (`17671488`); `[Cu(TMGqu)2]PF6` (`11230180`); `Ni(cyclam)` Ni(II/III) (`16752252`); `FcMeOH` w/o glucose (`nc_70815` Fig. 2b) |
| **`Quasi-E`** | **33** | 4 | 4 (`22` scans) | `K4Fe(CN)6` & `B-2,5-DHPV` 1e⁻ 5-scan series (`17671488`); `Cr(PDTA)` (`16752252`); `Pz, MPz, DMPz, TMPz, CPz, BCPz, TCPz` + `6-CQUI`, `2-MQUI`, `5-MQUI` multi-scan series (`4670042`); `[Fe(CN)6]3-/4-` on bare GCE (`nc_70815` Fig. S8b) |
| **`EC`** | **6** | 2 | *(+6 fast-scan transition)* | `[CpN3H]2+` + 10 mM TEMPO (`nc_79096` Fig. S20A), + 1 mM TEMPO slow-scan $K \ge 2.2$ (`Fig. S21`, Savéant −30 mV/decade proof, $k_{\text{HAT}} = 8.6\text{ s}^{-1}$), air / $\text{O}_2 + \text{Et}_3\text{NH}^+$ without catalysis (`Fig. S5`); `cyclam(OH)4` anodic $E_r C_i$ (`nc_43530` Fig. 8b) |
| **`EE`** | **17** | 3 | 1 (`9` scans) | Pure single-molecule stepwise 2e⁻ couples under $\text{N}_2$: `B-2,5-DHPV` 2e⁻ (`17671488` Fig. S2); `7` isoindigo derivatives (`nc_45410` Fig. 2c & 4a); `BPT` 9-scan series `10–300 mV/s` (`nc_70444` Fig. S31/S28a, Fc-free) |
| **`ECE`** | **23** | 2 | 1 (`9` scans) | Electrochemically mediated $\text{CO}_2$ capture explicitly assigned as `ECE`: `7` isoindigo derivatives under $\text{CO}_2$ (`nc_45410` Fig. 2c & 4a); `BPT` under pure $\text{CO}_2$ 9-scan series (`nc_70444` Fig. S31/S28b = Fig. 2a) + `3–100% CO2` series (`Fig. 2d`, Fc-free) |
| **`EC'`** | **28** | 2 | 1 (`8` scans) | Molecular ORR electrocatalysis (`nc_79096` `[CpN3H]2+` + $\text{O}_2$ + `[p-BrC6H4NH3][BF4]`: Fig. 2A air/$\text{O}_2$, Fig. 2C acid titration, Fig. S13 $\text{O}_2$ titration, Fig. S15 `0.1–20 V/s` series, Fig. S20B — FOWA `EC'` in Savéant zone K); enzymatic mediated catalysis (`nc_70815` `FcMeOH + GDH + 4 mM D-glucose`, Fig. 2b) |
| **Total In-Domain** | **129** | **9** | **8 series** | **Potentiostats:** Gamry (`43`), CHI660E (`28`), CHI760E (`24`), BioLogic (`15`), Metrohm Autolab (`13`), Ivium (`6`) |

> [!NOTE]
> **Mechanisms not represented in public raw repositories (`CE` and `ECEC`):** No peer-reviewed, permissively licensed (`CC-BY` / `MIT`) open raw CV dataset with an explicit, unambiguous soluble `CE` or `ECEC` mechanistic assignment was identified in Zenodo / Europe PMC / Springer Nature Source Data. Rather than fabricating or loosely relabelling ambiguous curves, `CE` and `ECEC` remain validated computationally in Phase 1 and are explicitly noted as open targets for future wet-lab testing.

### 2B. Kinetic-Transition Tracking Series (`n = 8` scans total: `2` slow-scan in Part 2A + `6` fast-scan `kinetic_transition`)

- **`[CpN3H]2+` (1 mM) + 1 mM TEMPO under $\text{N}_2$ (`nc_79096` Fig. S21, `50 mV/s` to `15 V/s`):** The authors measure $k_{\text{HAT}} = 8.6\text{ s}^{-1}$. Across `50, 100, 1000, 2000, 5000, 6000, 10000, 15000 mV/s`, the dimensionless kinetic parameter $K = k_{\text{HAT}} RT / (Fv)$ spans `4.4 → 0.015`. Slow scans (`50, 100 mV/s`, $K \ge 2.2$) belong in primary `EC`; fast scans (`1–15 V/s`, $K \le 0.22$) physically outrun the chemical step and transition toward reversible `E`. We pre-register evaluating the Spearman rank correlation $\rho(K, P(\text{EC}))$ across all 8 scan rates.

### 2C. Real Experimental Out-of-Domain (OOD) Negative Controls (`n = 220` CVs, `3` Real Physical OOD Families)

| OOD category | Curves (`n`) | Publications / Repositories | Why out of ElectroSim scope |
|---|---:|---|---|
| **Capacitive / Blank electrodes** | **73** | Zenodo `22106814` (`70` porous carbon / $\text{TiO}_2$ supercapacitor CVs, `1–50 mV/s`); `nc_79096` Fig. S7 blank GC (`1`); `nc_70815` Fig. S8a bare GCE & Fig. 3b PBS control (`2`) | Pure non-faradaic double-layer charging / no soluble redox analyte |
| **Surface-adsorbed single crystals** | **17** | `echemdb` (`CC-BY-4.0`): Strmcnik 2010 *Nat. Chem.* Pt(111) (`3`), Engstfeld 2018 *Chem. Eur. J.* Cu(100) (`4`), Hermann 2021 *Electrochim. Acta* Au(111) (`6`), Schönig 2023 *PCCP* Au(111) (`4`) | Surface-confined $H_{\text{UPD}}$, anion/OH adsorption butterfly peaks (non-diffusional) |
| **Metal electrodeposition / stripping** | **130** | DUCK TL dataset (*Digital Discovery* 2026, `10.1039/d6dd00019c`, Zenodo `18015308`, `CC-BY-4.0`): $\text{Bi}^{3+}/\text{HTeO}_2^+$, $\text{AgNO}_3/\text{H}_2\text{SeO}_3$, $\text{CuSO}_4/\text{H}_2\text{SeO}_3$, EDOT | Solid-phase nucleation loops, sharp anodic stripping spikes, electropolymerization |
| **Total Real OOD** | **220** | **8 publications** | Tested head-to-head against the `129` real in-domain CVs |

---

## 3. Source Citations, DOIs & Licences

| Dataset ID | Peer-Reviewed Paper / Repository | DOI | License |
|---|---|---|---|
| `nc_79096` | *Nat. Commun.* (2026), Rapid & selective metal-free $\text{O}_2$ reduction using molecular $\text{CpN}_3$ | `10.1038/s41467-026-79096-2` | CC-BY-4.0 |
| `nc_45410` | *Nat. Commun.* 15 (2024), Redox-tunable isoindigos for EMCC | `10.1038/s41467-024-45410-z` | CC-BY-4.0 |
| `nc_70444` | *Nat. Commun.* (2026), Thiadiazole redox carrier for electrochemical air capture | `10.1038/s41467-026-70444-w` | CC-BY-4.0 |
| `nc_43530` | *Nat. Commun.* 14 (2023), Crown-hydroxylamines chelating N,O-ligands | `10.1038/s41467-023-43530-6` | CC-BY-4.0 |
| `nc_70815` | *Nat. Commun.* (2026), Electrochemical tyrosine-click bioconjugation & GDH sensing | `10.1038/s41467-026-70815-3` | CC-BY-4.0 |
| `aryl_viologens_17671488` | *ACS Appl. Energy Mater.* (2025), Aryl viologens for alkaline RFBs | `10.1021/acsaem.5c02255` · `10.5281/zenodo.17671488` | CC-BY-4.0 |
| `tempo_22938928` | Finding the Right TEMPO (ARFB catholytes) | `10.5281/zenodo.22938928` | CC-BY-4.0 |
| `cu_fc_11230180` | Analytical CV data for $[\text{Cu(TMGqu)}_2]\text{PF}_6$ | `10.5281/zenodo.11230180` | CC-BY-4.0 |
| `ni_cyclam_16752252` | *Dalton Trans.* (2026), Homogeneous redox-catalysed $\text{CO}_2$ reduction by Ni(cyclam) & Cr(PDTA) | `10.1039/d5dt02738a` · `10.5281/zenodo.16752252` | CC-BY-4.0 |
| `diaza_rfb_4670042` | *Molecules* 26, 2227 (2021), Aromatic 1,4-diaza molecules for RFBs | `10.3390/molecules26082227` · `10.5281/zenodo.4670042` | MIT |
| `echemdb_*` (4 papers) | Strmcnik 2010 (*Nat. Chem.*), Engstfeld 2018 (*Chem. Eur. J.*), Hermann 2021 (*Electrochim. Acta*), Schönig 2023 (*PCCP*) | `10.1038/nchem.771`, `10.1002/chem.201803418`, `10.1016/j.electacta.2021.138279`, `10.1039/D2CP04680F` | CC-BY-4.0 |
| `supercap_ood_22106814` | Charge-storage evolution of $\text{TiO}_2$ ALD-coated AC supercapacitors | `10.5281/zenodo.22106814` | CC-BY-4.0 |
| `duck_18015308` | *Digital Discovery* (2026), DUCK TL electrodeposition voltammetry database | `10.1039/d6dd00019c` · `10.5281/zenodo.18015308` | CC-BY-4.0 |

---

## 4. Transparent Pre-Inference Exclusions (Decided Strictly Before Inference)

1. **Corrupted source-spreadsheet columns:** `nc_79096` Fig. S4 `700Vs` / `800Vs` (Excel zero-padded `E = 0.0 V` tails) and Fig. 2C `1.6 mM acid` (Excel drag-fill artifact reaching `+8.55 V`).
2. **Fragmented ADC potential readback (`span < 150 mV`):** `aryl_viologens_17671488` `AV-3d.txt` (`WE(1).Potential` ADC jitter breaks monotonic sweep splitting at `22.6 mV < 150 mV`; automatically excluded by the pre-registered geometric integrity gate in `ml/build_phase2_manifest.py` without modifying frozen `ml/features.py`).
3. **Dual-analyte internal-standard windows:** Scans containing an added ferrocene internal standard alongside the target analyte in the same potential window (`nc_45410` Fig. 2c Fc; `nc_70444` Fig. 1, Fig. 4d, Fig. 5g; `cu_fc_11230180` `[Cu(TMGqu)2]+Fc`) — excluded so every `EE` entry is a pure single-molecule stepwise 2e⁻ system and every `OOD` blank is truly analyte-free.
4. **Solid-state / precipitation / solvent-wall curves:** `cv_s1_s3_s4_23645553` (solid-state OLED thin films), `17671488` `AV-3a/3b/PV` (electrode precipitation/stripping spikes), `nc_43530` Fig. 8c/8d (dominated by solvent oxidation wall at `+1.18 V`), `tempo_22938928` `DEA-TEMPO` (degradation wave without mechanistic rate assignment), `16752252` full 2.1 V dual-redox-center windows.
5. **Exact duplicates removed:** `nc_70444` Fig. 2a (duplicated verbatim in Fig. S31 S28b); `nc_79096` Fig. 1A col 0 (duplicated verbatim in Fig. S4 col 0); `diaza_rfb_4670042` `Pz` & `5-MQUI` duplicate `50 mV/s` file.

---

## 5. Pre-Registered Evaluation Metrics & Scientific Stress Tests

When `ml/eval_blind_phase2.py` is executed **once** after approval, **every** metric below will be reported verbatim in the manuscript without post-hoc retuning:

1. **Primary In-Domain Classification (`n = 129`):**
   - Strict 8-class top-1 accuracy & macro-F1 (with 95% Wilson CIs)
   - `E`-family accuracy (`Reversible` $\cup$ `Quasi-E` combined, mirroring Phase 1 & ECINN/Sheng due to experimental $iR$-induced $\Delta E_p$ boundary shift around `65–90 mV`)
   - Per-class recall (`Reversible`, `Quasi-E`, `EC`, `EE`, `ECE`, `EC'`) & full `6 × 8` confusion matrix
   - Per-dataset and per-potentiostat generalization breakdown
   - Selective classification accuracy & coverage at frozen close-call rule `p2 <= 0.10`
2. **Multi-Scan Series Pooling (`8` in-domain series):** Single-scan accuracy vs. arithmetic mean (app default) vs. geometric mean (log-probability) pooling.
3. **Physical Kinetic-Transition Stress Test (`nc_79096` Fig. S21 TEMPO EC):** Spearman $\rho(K, P(\text{EC}))$ across `50 mV/s → 15 V/s` ($K = 4.4 \to 0.015$).
4. **Real Experimental OOD Detection (`220` real OOD vs. `129` real In-Domain):** Overall & per-category AUROC, TPR at frozen `score > 1.00`, and in-domain FPR at `score > 1.00`.
5. **Explicit Pre-Registered Stress-Test Hypotheses (Expected Failure Modes to Diagnose Honestly):**
   - *Reversible-C `ECE` (`nc_45410` & `nc_70444` under $\text{CO}_2$):* ElectroSim's simulator models `ECE` with an irreversible chemical step (`k_c`), whereas EMCC $\text{CO}_2$ capture follows a reversible $E_r C_r E_r$ square scheme with an anodic $\text{CO}_2$-release return peak. Any confusion between merged-wave $\text{CO}_2$ `ECE` and `Quasi-E` / `EC` tests simulator-scope boundaries honestly.
   - *Zone-K vs. S-shaped `EC'` (`nc_79096` ORR vs. `nc_70815` GDH):* ElectroSim's `EC'` training set assumes excess substrate (Savéant zone KS S-shaped plateaus), whereas rapid ORR in `nc_79096` lies in substrate-depleted Savéant zone K (peaked catalytic waves without return peaks, resembling `EC` on a single scan without baseline-ratio context). Reporting both regimes transparently directly informs future simulator extensions.

---

## 6. Sign-Off Gate

- [x] **Author / Supervisor Review:** Approved (`"run blind evaluation"`, 2026-12-22).
- [x] **Execute Once:** Ran `python ml/eval_blind_phase2.py` (`2026-12-22T14:22:25Z`, verified frozen weights SHA-256 `A2FEEF1B...160485` and manifest SHA-256 `E5D350AF...663977`; outputs saved to `paper/phase2/blind_results.json` and 3 publication figures).
- [x] **No Post-Hoc Retuning:** Frozen `es-mech-v2.0` weights, temperature, and OOD thresholds untouched; full blind results and causal failure diagnosis documented verbatim in `paper/phase2/PHASE2_SUMMARY.md`.
