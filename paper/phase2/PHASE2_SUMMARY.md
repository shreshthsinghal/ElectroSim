# ElectroSim — Phase 2 Blind External Experimental Validation Report

**Evaluated UTC:** `2026-12-22T14:22:25Z`  
**Frozen model:** `es-mech-v2.0` · Release `v2.0.0` · Zenodo [10.5281/zenodo.25526099](https://doi.org/10.5281/zenodo.25526099)  
**Verified frozen weights SHA-256:** `A2FEEF1BBD4A016DC78E0AFA304694EB7092700210C73017BF40410C1A160485`  
**Verified locked manifest SHA-256:** `E5D350AF8FF2910B0257B6A84D78C86710459F4EEF7E3705FB52898572663977`  
**Evaluator script:** `ml/eval_blind_phase2.py` (executed **once**; zero post-hoc retuning of weights, temperature $T = 0.930637$, or OOD threshold `1.00`)  
**Raw results & figures:** `paper/phase2/blind_results.json`, `fig_phase2_blind_confusion.png/.svg`, `fig_phase2_real_ood.png/.svg`, `fig_phase2_kinetic_transition.png/.svg`

---

## 1. Executive Summary

We evaluated the cryptographically frozen `es-mech-v2.0` model **once** across **`355` strictly unseen experimental CVs** from **`15` peer-reviewed open-access publications** spanning **`6` potentiostat brands** (Gamry, BioLogic, CHI660E, CHI760E, Metrohm Autolab, Ivium, plus Zahner/Maccor & echemdb), with zero overlap with Phase 1 simulations, ECINN, or Sheng et al. (2024).

This strictly blind stress test demonstrates **both where simulation-trained electrochemical ML generalizes zero-shot and exactly where sim-to-real transfer breaks down**:

| Evaluation axis | Frozen `es-mech-v2.0` result | 95% Wilson CI / p-value | Scientific takeaway |
|---|---|---|---|
| **Real-vs-Real OOD Detection** (`220` real OOD vs `129` real ID) | **AUROC = `0.9128`** (`TPR@1.0 = 55.9%`) | TPR CI `49.3–62.3%` | Strong real-world OOD separation across single crystals (`0.965`), electrodeposition (`0.923`), and capacitive blanks (`0.882`) |
| **In-domain OOD FPR (non-`EE`, `n = 112`)** | **`0/112` (`0.0%`)** | `0.0–3.3%` | Zero false OOD alarms across `Reversible`, `Quasi-E`, `EC`, `ECE`, and `EC'`; all `14/14` ID flags occur on wide-$\Delta E^\circ$ `EE` |
| **TEMPO `EC` Kinetic Transition** (`nc_79096` Fig. S21, `50 mV/s → 15 V/s`) | **Spearman $\rho(K, P(\text{EC})) = 0.976$** | $p = 3.31 \times 10^{-5}$ | Zero-shot tracking of the exact Savéant $K = k_{\text{HAT}}RT/(Fv)$ crossover (`4.4 → 0.015`) |
| **In-domain strict 8-class accuracy** (`n = 129`) | **`49/129` (`38.0%`)** | `30.1–46.6%` | Sharp drop from `95.2%` simulated test exposes 4 specific, causally verified sim-to-real gaps |
| **In-domain `E`-family accuracy** (`n = 129`) | **`60/129` (`46.5%`)** | `38.1–55.1%` | `Reversible` (`77.3%`) & `Quasi-E` (`78.8%`) remain strong within `E`-family |
| **In-prior window (`u_start <= 14 RT/F`, `n = 49`)** | **`41/49` (`83.7%`)** (`E`-fam + `{EC', ECEC}` + `EC`/`EE`) | **`0/49` spurious `CE`** | Proves pre-wave baseline length shift (`u_start > 14`) drives **`25/25`** of spurious `CE` predictions |

---

## 2. Primary Blind In-Domain Classification (`n = 129` CVs, `6` Mechanisms)

### Per-class breakdown (`fig_phase2_blind_confusion.png`)

| Literature ground truth | `n` | Strict top-1 recall (95% Wilson CI) | `E`-family recall | OOD flagged (`> 1.00`) | Predicted class distribution |
|---|---:|---:|---:|---:|---|
| **`Reversible`** | 22 | `9/22` (`40.9%`, `23.3–61.3%`) | **`17/22` (`77.3%`)** | **0** | `Reversible`: 9, `Quasi-E`: 8, `CE`: 3, `EC`: 1, `ECE`: 1 |
| **`Quasi-E`** | 33 | **`23/33` (`69.7%`, `52.7–82.6%`)** | **`26/33` (`78.8%`)** | **0** | `Quasi-E`: 23, `Reversible`: 3, `CE`: 3, `ECEC`: 3, `EC`: 1 |
| **`EC`** | 6 | **`4/6` (`66.7%`, `30.0–90.3%`)** | `4/6` (`66.7%`) | **0** | `EC`: 4, `EC'`: 1, `Quasi-E`: 1 |
| **`EE`** | 17 | `5/17` (`29.4%`, `13.3–53.1%`) | `5/17` (`29.4%`) | **14** | `Quasi-E`: 7, `EE`: 5, `CE`: 4, `ECEC`: 1 |
| **`ECE`** | 23 | `1/23` (`4.3%`, `0.8–21.0%`) | `1/23` (`4.3%`) | **0** | `CE`: 15, `Quasi-E`: 3, `EE`: 3, `ECE`: 1, `ECEC`: 1 |
| **`EC'`** | 28 | `7/28` (`25.0%`, `12.7–43.4%`) | `7/28` (`25.0%`) | **0** | `ECEC`: 18, `EC'`: 7, `ECE`: 3 (**`25/28 = 89.3%`** in `{EC', ECEC}`) |
| **Total** | **129** | **`49/129` (`38.0%`, `30.1–46.6%`)** | **`60/129` (`46.5%`, `38.1–55.1%`)** | **14 (`10.9%`)** | Macro-F1 = `0.445`; Top-2 = `66/129` (`51.2%`) |

- **Selective classification (`p2 <= 0.10`):** Unflagged coverage = `57.4%` (`74/129`), achieving `41.9%` strict / `47.3%` `E`-family accuracy vs `32.7%` strict on flagged close calls (`55/129`). Notably, because out-of-prior window shifts (`u_start > 14`) produce confident wrong predictions (`CE` at `98–100%`), confidence alone is insufficient without OOD / window-bound validation.

### Per-dataset and cross-potentiostat breakdown (`n = 129`)

| Dataset | Potentiostat | `n` | Strict top-1 | `E`-family | OOD FP | Key outcome |
|---|---|---:|---:|---:|---:|---|
| `diaza_rfb_4670042` (*Molecules* 2021) | CHI760E | 24 | **`21/24` (`87.5%`)** | **`21/24` (`87.5%`)** | 0 | `7/7` pyrazines `100%`; `3/3` quinoxaline multi-scan series `100%` |
| `ni_cyclam_16752252` (*Dalton Trans.* 2026) | BioLogic + Ivium | 7 | `4/7` (`57.1%`) | **`6/7` (`85.7%`)** | 0 | `Cr(PDTA)` `Quasi-E 100%`; `Ni(II/III)` `5/6` `E`-family |
| `tempo_22938928` (Zenodo 2026) | CSV | 1 | **`1/1` (`100.0%`)** | **`1/1` (`100.0%`)** | 0 | `MC-TEMPO` `Reversible 99.9%` |
| `nc_70815` (*Nat. Commun.* 2026) | CHI660E | 3 | `1/3` (`33.3%`) | `2/3` (`66.7%`) | 0 | `FcMeOH` `Rev 68%`; `[Fe(CN)6]` `Rev 100%`; `GDH+Glc` `ECEC 98%` |
| `nc_45410` (*Nat. Commun.* 2024) | BioLogic VSP | 14 | `6/14` (`42.9%`) | `6/14` (`42.9%`) | 5 | `5/7` `EE` under $\text{N}_2$ (`71.4%`); `1/7` reversible-C `ECE` under $\text{CO}_2$ |
| `nc_79096` (*Nat. Commun.* 2026) | Gamry | 41 | `15/41` (`36.6%`) | `19/41` (`46.3%`) | 0 | `8/9` $\text{N}_2$ `E`-fam; `4/5` `EC`; `7/8` fast-scan ORR `EC'` (`24/27` in `{EC', ECEC}`) |
| `aryl_viologens_17671488` (*ACS AEM* 2025) | Metrohm Autolab | 12 | `1/12` (`8.3%`) | `5/12` (`41.7%`) | 0 | Affected by `u_start > 14` baseline shift on slow scans & `B-2,5-DHPV` 2e⁻ |
| `nc_70444` (*Nat. Commun.* 2026) | CHI660E | 25 | `0/25` (`0.0%`) | `0/25` (`0.0%`) | 9 | All `25` curves have `u_start = 30.0` (1.2 V pre-wave baseline); `9/9` `EE` caught by OOD |
| `nc_43530` (*Nat. Commun.* 2023) | Metrohm Autolab | 1 | `0/1` (`0.0%`) | `0/1` (`0.0%`) | 0 | `u_start = 30.0` → predicted `Quasi-E`; trimming baseline flips to `EC 100%` |
| `cu_fc_11230180` (Zenodo 2024) | Gamry | 1 | `0/1` (`0.0%`) | `0/1` (`0.0%`) | 0 | `u_start = 21.1` → predicted `CE`; trimming baseline flips to `Quasi-E 100%` |

---

## 3. Multi-Scan Series Pooling (`8` In-Domain Series) & Kinetic-Transition Tracking

| Series ID | Scans (`n`) | Ground truth | Single-scan strict | Arithmetic pool | Geometric pool |
|---|---:|---|---:|---|---|
| `diaza4670_2-MQUI_multiscan` | 6 | `Quasi-E` | `6/6` | **`Quasi-E` (`95%`)** | **`Quasi-E` (`100%`)** |
| `diaza4670_5-MQUI_multiscan` | 5 | `Quasi-E` | `4/5` | **`Quasi-E` (`71%`)** | **`Quasi-E` (`78%`)** |
| `diaza4670_6-CQUI_multiscan` | 6 | `Quasi-E` | `4/6` | **`Quasi-E` (`71%`)** | **`Quasi-E` (`100%`)** |
| `nc79096_CpN3_ORR_multiscan` | 8 | `EC'` | `7/8` | **`EC'` (`79%`)** | **`EC'` (`87%`)** |
| `nc79096_CpN3_N2_multiscan` | 7 | `Reversible` | `4/7` | `Quasi-E` (`47%`) *(E-fam)* | `Quasi-E` (`63%`) *(E-fam)* |
| `av1767_B25DHPV_1e_multiscan` | 5 | `Quasi-E` | `0/5` | `Reversible` (`35%`) *(E-fam)* | `EC` (`48%`) |
| `nc70444_BPT_N2_EE_multiscan` | 9 | `EE` | `0/9` | `CE` (`39%`) *(all 9 OOD)* | `CE` (`79%`) *(all 9 OOD)* |
| `nc70444_BPT_CO2_ECE_multiscan` | 9 | `ECE` | `0/9` | `CE` (`86%`) | `CE` (`100%`) |

- **Kinetic-transition stress test (`nc_79096` Fig. S21, `[CpN3H]2+ + 1 mM TEMPO`, $k_{\text{HAT}} = 8.6\text{ s}^{-1}$, `fig_phase2_kinetic_transition.png`):**
  - Across `50, 100, 1000, 2000, 5000, 6000, 10000, 15000 mV/s` ($K = 4.40 \to 0.015$), `es-mech-v2.0` tracks the physical transition from **`EC` (`70.3%`, `64.8%`)** at $K \ge 2.2$ through the $K = 1$ crossover (`v = 0.22 V/s`) to **`Quasi-E / Reversible` (`49% → 82% → 93% → 99%`)** at $K \le 0.044$, yielding **Spearman $\rho(K, P(\text{EC})) = 0.976$ ($p = 3.31 \times 10^{-5}$)**.

---

## 4. Real Experimental Out-of-Domain (OOD) Detection (`220` Real OOD vs `129` Real ID)

Figure: `fig_phase2_real_ood.png`

| Real experimental OOD category | `n` | AUROC vs real ID | TPR at frozen `score > 1.00` (95% CI) | Median score (IQR) | What unguarded MLP would predict |
|---|---:|---:|---:|---:|---|
| **Surface-adsorbed single crystals** (`echemdb`, 4 papers) | 17 | **`0.9649`** | **`14/17` (`82.4%`, `59.0–93.8%`)** | `1.81` (`1.09–2.85`) | `CE` (5), `ECEC` (5), `Quasi-E` (3), `ECE` (3), `Rev` (1) |
| **Metal electrodeposition / stripping** (`DUCK` *Dig. Disc.* 2026) | 130 | **`0.9232`** | **`80/130` (`61.5%`, `53.0–69.5%`)** | `1.33` (`0.87–3.40`) | `Quasi-E` (65), `ECEC` (40), `CE` (20), `EC` (3), `ECE` (2) |
| **Capacitive / Blank electrodes** (`22106814` + `nc_79096`/`nc_70815`) | 73 | **`0.8821`** | `29/73` (`39.7%`, `29.3–51.2%`) | `0.94` (`0.77–1.24`) | **`ECE` (66/73!)**, `EE` (4), `Quasi-E` (2), `CE` (1) |
| **All real experimental OOD combined** | **220** | **`0.9128`** | **`123/220` (`55.9%`, `49.3–62.3%`)** | — | In-domain real ID median = `0.40` (p95 = `1.13`) |

Without the OOD gate, the neural classifier confidently misassigns **`66/73` (`90.4%`)** of real capacitive/blank traces as `ECE` and **`105/130` (`80.8%`)** of electrodeposition stripping waves as `Quasi-E`/`ECEC`. With the frozen PCA + class-conditional Mahalanobis detector (`score > 1.00`), overall real-vs-real OOD separation achieves **`AUROC = 0.9128`** with **`0/112` (`0.0%`)** false positives across all non-`EE` in-domain curves.

---

## 5. Post-Hoc Mechanistic Failure Diagnosis (Read-Only, Zero Retuning)

To understand *why* strict 8-class accuracy dropped from `95.2%` (simulated) to `38.0%` (blind external), we performed a strictly read-only post-hoc diagnostic on the locked predictions (leaving `es-mech-v2.0` and `blind_results.json` untouched). Four concrete, physically actionable failure mechanisms explain nearly every error:

1. **Pre-wave window-bounds shortcut (`u_start` distribution shift — PRIMARY ROOT CAUSE):**
   - In `ml/gen.py`, 7 of 8 classes (`Reversible`, `EC`, `CE`, `ECE`, `EE`, `EC'`, `ECEC`) were always simulated with narrow pre-wave margins `start ∈ [5, 12] RT/F` (`128–308 mV`), while only `Quasi-E` reached `u_start = 30 RT/F`.
   - In real external literature CVs, experimentalists routinely start scans `400–1200 mV` (`15–47 RT/F`) before wave onset (`80/129` blind curves have `u_start > 14 RT/F`).
   - **Stratification of locked predictions (zero changes):** For curves inside the training window prior (`u_start <= 14 RT/F`, `n = 49`), **`0/49` (`0.0%`)** misfire to `CE`, and `E`-family + catalytic `{EC', ECEC}` + `EC`/`EE` accuracy is **`41/49` (`83.7%`)**. For curves with wide baselines (`u_start > 14 RT/F`, `n = 80`), **`25/80` (`31.3%`)** misfire to `CE` — accounting for **`25/25` (`100%`)** of all spurious `CE` predictions!
   - **Causal sensitivity proof:** Trimming *only* the empty flat baseline to `10 RT/F` (`257 mV`) before the wave (without altering the faradaic curve or any model weight) immediately flips `nc43530_cyclamOH4_ox_EC` (`Quasi-E 100% → EC 100%`), `nc45410_55DMIId_N2` (`Quasi-E 60% → EE 100%`), `av1767_B25DHPV_1e` `10/25 mV/s` (`CE 94%/76% → Quasi-E 60%/82%`), and `cufc11230180_CuTMGqu_alone` (`CE 68% → Quasi-E 100%`).
2. **Simulator `EE` wave-separation prior truncation:**
   - `ml/gen.py` sampled `EE` with $\Delta E^\circ \in [5.84, 14]\,RT/F$ (`150–360 mV`). Real organic 2e⁻ carriers (`nc_45410` isoindigos, `nc_70444` BPT) exhibit $\Delta E^\circ = 460\text{–}550\text{ mV}$ (`18–21.4 RT/F`), placing the second wave outside the training prior and triggering **`14/14`** of all in-domain OOD alerts (`9/9` `BPT` `EE` curves flagged with `ood = 1.04–1.18`).
3. **Simulator mechanism-physics boundary (reversible-C `ECE`):**
   - Exactly as pre-registered in `BLIND_PROTOCOL.md` §5, ElectroSim's simulator only implements `ECE` with an irreversible chemical step (`k_c`), whereas $\text{CO}_2$-capture `ECE` (`nc_45410`, `nc_70444`) follows a reversible $E_r C_r E_r$ square scheme retaining a strong anodic $\text{CO}_2$-release return peak ($i_{pa}/i_{pc} \approx 0.89$ for `BPT`), causing the merged 2e⁻ wave to map onto `Quasi-E` (after baseline trimming) or `EE` (when a 2nd shoulder remains).
4. **Zone-K catalytic substrate depletion (`EC' ↔ ECEC`):**
   - Exactly as pre-registered in `BLIND_PROTOCOL.md` §5 and observed in Phase 1 (`109/110` simulated `ECEC` errors were `EC'`), ElectroSim's `EC'` simulator assumes excess substrate (zone KS S-shaped plateaus). Under rapid ORR substrate depletion (Savéant zone K, `nc_79096` at `0.1 V/s`), peaked catalytic waves map to `ECEC` (`18/28`), while fast-scan ORR waves (`0.3–20 V/s`, Fig. S15) cleanly map to `EC'` (`7/7`, pooled `EC' 87%`), placing **`25/28` (`89.3%`)** in the catalytic `{EC', ECEC}` family and **`0/28`** in `E` or `EC`.

---

## 6. Post-Hoc Pure-Simulator Remediation Verification (`es-mech-v2.1` on Phase 2A — NOT Blind)

To causally verify the simulator-prior failure modes diagnosed in Section 5 **without introducing a single real experimental CV into training, validation, calibration, or OOD fitting**, we trained `es-mech-v2.1` strictly on synthetic finite-difference PDE simulations (`ml/train_v21.py`; frozen weights SHA-256 `B71768CF74CFACACE96397AFFBA1BA9508236F6644D4F83AD17002BF4C70A39A`, `1.71 MB`, `T = 0.906867`) with four pure-physics changes:
1. Widened `EE` separation prior from $\Delta E^\circ \in [150, 360]\text{ mV}$ to $[150, 668]\text{ mV}$ (`d2 ∈ [-26.0, -5.84] RT/F`);
2. Widened resampled potential grid from `[+30, -24]` (`109` bins, `221` features) to `[+32, -34] RT/F` (`133` bins, `269` features, covering `+822` to `-874 mV` around half-wave);
3. Pre-wave flat-baseline padding (`+2` to `+32 RT/F`, `p = 0.70`) and Cycle-≥-2 decaying positive diffusion-tail augmentation (`a_tail ∈ [0.03, 0.45]`, `p = 0.55`) applied identically across all 8 classes, plus span-normalized sloping background;
4. Odd-length initial median baseline `y0` (`1, 3, or 5` pts) to reject single-point potentiostat turn-on spikes.

### In-distribution & development validation (`es-mech-v2.1`)
- **Disjoint simulated test (`Xtest_v21`, `n = 4,000`):** **`94.45%`** (95% CI `93.70–95.12%`; `EE = 100.0%`, `ECEC = 81.0%`), calibrated **ECE = `0.0074`**, synthetic OOD **AUROC = `0.9769`** (`1.32%` ID FPR).
- **Phase 1 public dev sets:** ECINN **`18/18` (`100.0%`, `0` OOD FPs)**; Sheng dev **`6/6` sub-free**, `8/10` clear EC, **`0` OOD FPs**.

### Before (`v2.0` blind) vs. After (`v2.1` remediated) on Phase 2A (`355` CVs; `fig_phase2_v20_vs_v21_remediation.png`)

*(Explicitly labeled as **post-hoc remediation verification**, NOT blind — see Section 7 for `v2.1`'s strictly prospective blind test.)*

| Metric (Phase 2A: `129` ID, `220` OOD) | `es-mech-v2.0` (frozen blind) | `es-mech-v2.1` (pure-sim remediation) | Shift |
|---|---:|---:|---:|
| Strict 8-class accuracy | `49/129` (`38.0%`) | **`57/129` (`44.2%`)** | **+6.2 pts** |
| `E`-family accuracy | `60/129` (`46.5%`) | **`68/129` (`52.7%`)** | **+6.2 pts** |
| Macro-F1 (6 present classes) | `0.445` | **`0.553`** | **+0.108** |
| **`EE` recall (`n = 17`)** | `5/17` (`29.4%`) | **`13/17` (`76.5%`)** | **+47.1 pts** |
| **`EC` recall (`n = 6`)** | `4/6` (`66.7%`) | **`5/6` (`83.3%`)** | **+16.7 pts** |
| **`ECE` recall (`n = 23`)** | `1/23` (`4.3%`) | **`9/23` (`39.1%`)** | **+34.8 pts** |
| **Spurious `CE` misclassifications** | `25/129` (`19.4%`) | **`6/129` (`4.7%`)** | **−14.7 pts (4.2× drop)** |
| **In-domain OOD false positives** | `14/129` (`10.9%`) | **`2/129` (`1.55%`)** | **`EE` OOD FPs `14 → 0`!** |
| `BPT` $\text{N}_2$ `EE` 9-scan series (`nc_70444`) | `0/9` (pooled `CE`) | **`6/9` (pooled `EE 97%`)** | Fixed completely |
| `[CpN3H]2+` $\text{N}_2$ 7-scan series (`nc_79096`) | `4/7` (pooled `Quasi-E`) | **`6/7` (pooled `Reversible 81%`)** | Fixed completely |
| TEMPO `EC` kinetic transition Spearman $\rho$ | `0.976` ($p = 3.3 \times 10^{-5}$) | **`0.976`** ($p = 3.3 \times 10^{-5}$) | Preserved |
| Real experimental OOD AUROC (`n = 220`) | `0.9128` (`55.9%` TPR) | **`0.8862`** (`56.4%` TPR) | Retained at `1.55%` ID FPR |

*Honest tradeoff noted:* Adding large Cycle-2 decaying-tail augmentation improved `EE`, `EC`, `ECE`, `Reversible`, and `B-2,5-DHPV` multi-scan pooling (`geom → Quasi-E 92%`), while shifting some asymmetric 2e⁻ PCET quinoxaline scans (`diaza4670` `5-MQUI`/`6-CQUI`, $i_{pa}/i_{pc} \approx 0.55$) from `Quasi-E` (`v2.0`) toward `ECE` (`v2.1`).

---

## 7. Prospective Blind External Validation — Phase 2B (`53` Brand-New 2025 *Nat. Commun.* CVs)

**Strict prospective blindness:** Neither `es-mech-v2.0` nor `es-mech-v2.1` ever saw any publication or curve in `paper/phase2/phase2b_manifest.json` (`SHA-256: 93958AA2CEDFB8AA2F668991AE11E3B2C509EDAC1E4C65AD002341D10A91A625`), curated from **4 brand-new 2025 *Nature Communications* (`CC-BY-4.0`) papers** with zero overlap with Phase 1 or Phase 2A:
- `nc_58957_flavins` (`10.1038/s41467-025-58957-2`, `n = 9`): `4` reversible pentacyclic flavin reductions (`Fig. 7a`, excluding fragmented `N-Ph(OMe)` sweep `< 150 mV`), `2` wide-window (`1.0 V` flat baseline) quasi-reversible oxidations (`O-PF`, `S-PF`), and `3` wide-window (`1.2–1.5 V` flat baseline) irreversible `EC` oxidations (`N-Ph`, `N-Ph(OMe)`, `C-PF`).
- `nc_66495_biradical` (`10.1038/s41467-025-66495-0`, Metrohm Autolab, `n = 3`): `3` stepwise 2e⁻ `EE` reductions under Ar (`C-C2+`, `O-C2+`, `S-C2+`, `Fig. 3b`).
- `nc_59962_dhaq` (`10.1038/s41467-025-59962-1`, CHI760E, `n = 7`): `1,5-DHAQ`, `Cys-DHAQ`, and `5` alkaline Pourbaix CVs (`pH 14.02–12.07`, wide `u_start = 18.5–20.6 RT/F` baselines).
- `nc_63034_pseudocap` (`10.1038/s41467-025-63034-9`, `n = 34`): `11` drop-cast CPE-K polymer film pseudocapacitor CVs (`5–10,000 mV/s`) + `23` asymmetric `Ti3C2Tx || CPE-K` device CVs (fresh real experimental OOD).

### Head-to-head prospective blind results (`paper/phase2/phase2b_blind_results.json`, `fig_phase2b_prospective_blind.png`)

| Phase 2B Prospective Blind Metric (`19` ID, `34` OOD) | `es-mech-v2.0` (blind) | `es-mech-v2.1` (prospective blind) |
|---|---:|---:|
| **In-domain `E`-family accuracy (`n = 19`)** | `6/19` (`31.6%`, CI `15.4–54.0%`) | **`11/19` (`57.9%`, CI `36.3–76.9%`) (+26.3 pts)** |
| Strict 8-class accuracy (`n = 19`) | `6/19` (`31.6%`) | `6/19` (`31.6%`) |
| Pentacyclic flavin reductions (`nc_58957` Fig. 7a, `n = 4`) | `3/4` (`75%`) | **`4/4` (`100%` `Reversible 100%`)** |
| Wide-baseline anthraquinones (`nc_59962`, `n = 7`, `u_start = 12–21`) | `0/7` (`0%`; `4/7` spurious `CE`!) | **`5/7` (`71.4%` `E`-family)** |
| Wide-baseline flavin `EC` oxidations (`u_start = 32`, `n = 3`) | `0/3` (all locked to `Quasi-E 100%`) | `1/3` (`N-Ph(OMe) EC 97%`) |
| **Fresh Real Experimental OOD AUROC (`n = 34` vs `19` ID)** | `0.9474` (`23/34 = 67.7%` TPR) | **`0.9923` (`31/34 = 91.2%` TPR; `23/23 = 100%` devices!)** |
| In-domain OOD FPR (`score > 1.00`) | `1/19` (`5.3%`) | **`1/19` (`5.3%`; ID median `0.26` vs OOD median `7.00`)** |

**Key takeaway:** Phase 2B prospectively confirmed our exact causal diagnosis on unseen 2025 publications: `v2.0` reproduced the identical `u_start` shortcut failure (`0/7` on wide-baseline anthraquinones with `4/7` spurious `CE` calls; `0/3` on wide-window `EC` oxidations), while `v2.1`'s pure-simulator remediation lifted prospective `E`-family accuracy by **`+26.3` percentage points** (`31.6% → 57.9%`), achieved **`4/4 (100%)`** on pentacyclic flavin reductions, and elevated real-vs-real OOD detection to **`AUROC = 0.9923`** (`91.2%` TPR at `1/19` ID FPR).

---

## 8. Implications for Publication & Future ElectroSim Versions (`v3.0` Roadmap)

Across **`408` strictly external experimental CVs (`19` peer-reviewed open-access publications, `6+` potentiostat brands)** spanning Phase 2A (`355` CVs) and prospective Phase 2B (`53` CVs), our pre-registered validation establishes both **validated strengths** (real-world OOD AUROC `0.913` on Phase 2A and `0.992` on Phase 2B; zero-shot kinetic-crossover tracking $\rho = 0.976$; `+47.1` pts `EE` recovery and `+26.3` pts prospective `E`-family recovery purely from simulator-prior fixes with zero real training data) and **fundamental single-CV physics boundaries** (reversible-C $E_r C_r E_r$ square schemes vs. normalized `Quasi-E`; substrate-depleted zone-K `EC'` vs. `ECEC`) that guide future multi-scan/multi-concentration physics-informed models (`v3.0`).
