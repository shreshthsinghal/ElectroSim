"""
ElectroSim
==========
Open-source Python toolkit for simulating and analysing EC' cyclic voltammetry.

Provides three numerical solvers (EFD, Crank-Nicolson, FIRM) and automated
parameter extraction (simple plateau method and FOWA sigmoid fit).

Quick start
-----------
    from electrosim.solvers.firm      import simulate_firm
    from electrosim.kinetics.ec_prime import extract_all, fowa

    result = simulate_firm(lambda_val=5.0)
    params = extract_all(result, scan_rate=0.1)
    print(params['k_cat'])
"""

from electrosim.solvers.efd       import simulate_efd
from electrosim.solvers.cn        import simulate_cn
from electrosim.solvers.firm      import simulate_firm
from electrosim.kinetics.ec_prime import extract_all, fowa

__version__ = "0.1.0"
__author__  = "Shreshth, Swapnil"

__all__ = [
    "simulate_efd",
    "simulate_cn",
    "simulate_firm",
    "extract_all",
    "fowa",
]