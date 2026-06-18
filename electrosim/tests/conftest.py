# electrosim/tests/conftest.py
import pytest
from electrosim.solvers.efd  import simulate_efd
from electrosim.solvers.cn   import simulate_cn
from electrosim.solvers.firm import simulate_firm

@pytest.fixture(scope='session')
def efd_rev():
    return simulate_efd(lambda_val=0.0, N_chi=100, D_M=0.45)

@pytest.fixture(scope='session')
def efd_cat():
    return simulate_efd(lambda_val=5.0, N_chi=100, D_M=0.45)

@pytest.fixture(scope='session')
def cn_rev():
    return simulate_cn(lambda_val=0.0, N_chi=100, D_M=0.45)

@pytest.fixture(scope='session')
def cn_cat():
    return simulate_cn(lambda_val=5.0, N_chi=100, D_M=0.45)

@pytest.fixture(scope='session')
def firm_rev():
    return simulate_firm(lambda_val=0.0, N_chi=50, D_M=1.0, gamma=4.0)

@pytest.fixture(scope='session')
def firm_cat():
    return simulate_firm(lambda_val=5.0, N_chi=50, D_M=1.0, gamma=4.0)