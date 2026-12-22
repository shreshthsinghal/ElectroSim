# ElectroSim

Open-source Python toolkit for simulating and analysing **EC' (electrocatalytic) cyclic voltammetry**.

ElectroSim is the first open-source Python implementation of the FIRM (Fast Implicit Recursive Method) algorithm for the EC' mechanism, filling the gap left by commercial tools such as DigiElch.

---

## What it does

- Simulates cyclic voltammograms for the EC' catalytic mechanism across the full λ range
- Provides three independently validated numerical solvers with increasing sophistication
- Automatically extracts kinetic parameters (k_cat, λ, ε½) from simulated or experimental CV data
- Ships with a full pytest test suite (44 tests) that validates all solvers against the Nicholson–Shain (1964) analytical benchmark

---

## Installation

```bash
git clone https://github.com/your-username/ElectroSim.git
cd ElectroSim
pip install -r requirements.txt
```

---

## Quick Start

```python
from electrosim.solvers.firm      import simulate_firm
from electrosim.kinetics.ec_prime import extract_all, fowa

# Simulate EC' catalytic CV at lambda = 5
result = simulate_firm(lambda_val=5.0, N_chi=50, D_M=1.0)

# Simple parameter extraction
params = extract_all(result, scan_rate=0.1, n_electrons=1, T=298.15)
print(f"lambda extracted : {params['lambda_extracted']:.3f}")
print(f"k_cat            : {params['k_cat']:.2f} s-1")

# FOWA sigmoid fit (more accurate at moderate-to-high lambda)
fw = fowa(result, scan_rate=0.1)
print(f"FOWA lambda      : {fw['lambda_fowa']:.3f}")
print(f"FOWA k_cat       : {fw['k_cat']:.2f} s-1")
```

---

## Solvers

| Solver | Method | Grid | D_M limit | Accuracy (psi_p vs 0.4463) |
|--------|--------|------|-----------|---------------------------|
| `simulate_efd` | Explicit Finite Difference | Uniform | <= 0.5 | 0.03% (N=200) |
| `simulate_cn` | Crank-Nicolson | Uniform | Any | 0.60% (N=200) |
| `simulate_firm` | FIRM on sinh grid | Non-uniform | Any | 0.31% (N=50) |

**FIRM uses 4× fewer grid points than EFD/CN for the same accuracy**, which is the core numerical contribution.

---

## The EC' Mechanism

ElectroSim models the EC' (electrocatalytic) two-step cycle:
Step E  (electrochemical):  O + ne-  →  R
Step C' (chemical):         R + S    →  O + P
The dimensionless kinetic parameter **λ = k_cat × RT / (nFv)** controls the wave shape:

| λ | Behaviour | Curve shape |
|---|-----------|-------------|
| 0 | Reversible (no catalysis) | Classic twin peaks |
| 0.1–1 | Weak catalysis | Peak growing, return shrinking |
| 2–5 | Moderate catalysis | S-shape forming |
| ≥ 10 | Full catalytic plateau | Flat plateau, scans overlap |

---

## Parameter Extraction

Two methods are available:

### Simple plateau method
```python
from electrosim.kinetics.ec_prime import extract_all

params = extract_all(result, scan_rate=0.1)
# Returns: psi_peak, psi_cat, lambda_extracted, epsilon_half, k_cat
```

Uses `lambda = psi_cat^2`. Best at low lambda where plateau detection is reliable.

### FOWA: Foot of the Wave Analysis
```python
from electrosim.kinetics.ec_prime import fowa

fw = fowa(result, scan_rate=0.1)
# Returns: psi_cat, epsilon_half, lambda_fowa, k_cat (+ uncertainties)
```

Fits the sigmoid model `psi = psi_cat / (1 + exp(epsilon - epsilon_half))` to the rising wave. Best at moderate-to-high lambda.

---

## API Reference

### Solvers

```python
simulate_efd(lambda_val=0.0, N_chi=200, D_M=0.45)
simulate_cn (lambda_val=0.0, N_chi=200, D_M=0.45)
simulate_firm(lambda_val=0.0, N_chi=50, D_M=1.0, gamma=4.0)
```

All solvers return a dict with:

| Key | Description |
|-----|-------------|
| `epsilon` | Dimensionless potential array |
| `psi` | Dimensionless current array |
| `lambda` | Input lambda value |
| `D_M` | Stability parameter used |
| `N_chi` | Number of grid points |

FIRM also returns `chi` (sinh grid positions) and `h_min` (finest grid spacing).

### Extraction

```python
extract_all(result, scan_rate=None, n_electrons=1, T=298.15)
fowa(result, scan_rate=None, n_electrons=1, T=298.15,
     eps_low=-4.0, eps_high=1.5)
```

`k_cat` (s⁻¹) is only computed when `scan_rate` (V/s) is provided.

---

## Validation

The Nicholson–Shain (1964) analytical benchmark:

> **psi_p = 0.4463** for any reversible system at 25°C (n = 1)

All three solvers reproduce this to within 1%:
Solver       N     psi_p   Error   Time
EFD          200   0.4461  0.03%   8.6 s
CN           200   0.4436  0.60%   2.2 s
FIRM          50   0.4449  0.31%   2.5 s
---

## Running Tests

```bash
pytest
```

Output: **44 passed** covering all three solvers, parameter extraction, and FOWA.

Individual test files:

```bash
pytest electrosim/tests/test_efd.py        # EFD solver
pytest electrosim/tests/test_cn.py         # Crank-Nicolson solver
pytest electrosim/tests/test_firm.py       # FIRM solver
pytest electrosim/tests/test_extraction.py # Parameter extraction + FOWA
```

---

## Project Structure
ElectroSim/
├── electrosim/
│   ├── init.py
│   ├── solvers/
│   │   ├── efd.py           # Explicit Finite Difference solver
│   │   ├── cn.py            # Crank-Nicolson solver
│   │   └── firm.py          # FIRM on sinh grid (publication novelty)
│   ├── kinetics/
│   │   └── ec_prime.py      # Parameter extraction + FOWA
│   └── tests/
│       ├── conftest.py
│       ├── test_efd.py
│       ├── test_cn.py
│       ├── test_firm.py
│       └── test_extraction.py
├── results/                  # Saved plots
├── main.py                   # Example script
├── requirements.txt
├── pytest.ini
└── README.md
---

## References

1. Nicholson, R.S. & Shain, I. (1964). Theory of Stationary Electrode Polarography.
   *Analytical Chemistry*, 36(4), 706–723.
   DOI: [10.1021/ac60213a004](https://doi.org/10.1021/ac60213a004)

2. Savéant, J.M. & Vianello, E. (1967). General theory for voltammetric waves
   with coupled chemical reactions of any order.
   *Electrochimica Acta*, 12(6), 629–646.
   DOI: [10.1016/0013-4686(67)80059-4](https://doi.org/10.1016/0013-4686(67)80059-4)

3. Rudolph, M. (1991). A fast implicit finite difference algorithm for the
   digital simulation of electrochemical processes.
   *Journal of Electroanalytical Chemistry*, 314(1–2), 13–26.
   DOI: [10.1016/0022-0728(91)85406-B](https://doi.org/10.1016/0022-0728(91)85406-B)

4. Dempsey, J.L. et al. (2014). Evaluation of Homogeneous Electrocatalysts
   by Cyclic Voltammetry. *Inorganic Chemistry*, 53(10), 4851–4861.
   DOI: [10.1021/ic500658x](https://doi.org/10.1021/ic500658x)

---

## License

MIT License: free to use, modify, and distribute with attribution.
