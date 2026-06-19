# electrosim/tests/test_firm.py
import numpy as np
import pytest
from electrosim.solvers.firm import simulate_firm

TARGET = 0.4463


class TestFIRMReversible:

    def test_peak_current_near_target(self, firm_rev):
        psi_p = np.max(firm_rev['psi'])
        error = abs(psi_p - TARGET) / TARGET
        assert error < 0.02, f"psi_p={psi_p:.4f}  error={error*100:.2f}%"

    def test_required_keys_present(self, firm_rev):
        for key in ('epsilon', 'psi', 'lambda', 'D_M', 'N_chi', 'chi'):
            assert key in firm_rev

    def test_sinh_grid_starts_at_zero(self, firm_rev):
        assert firm_rev['chi'][0] == pytest.approx(0.0, abs=1e-10)

    def test_sinh_grid_ends_at_chi_max(self, firm_rev):
        assert firm_rev['chi'][-1] == pytest.approx(6.0, rel=1e-6)

    def test_sinh_grid_is_expanding(self, firm_rev):
        spacings = np.diff(firm_rev['chi'])
        assert spacings[0] < spacings[-1], "Grid must be finer near electrode"
        assert np.all(spacings > 0)

    def test_no_nan_or_inf(self, firm_rev):
        assert not np.any(np.isnan(firm_rev['psi']))
        assert not np.any(np.isinf(firm_rev['psi']))


class TestFIRMCatalytic:

    def test_catalytic_exceeds_reversible(self, firm_rev, firm_cat):
        assert np.max(firm_cat['psi']) > np.max(firm_rev['psi'])

    def test_plateau_near_sqrt_lambda(self, firm_cat):
        psi_max = np.max(firm_cat['psi'])
        lam     = firm_cat['lambda']
        error   = abs(psi_max - np.sqrt(lam)) / np.sqrt(lam)
        assert error < 0.20

    def test_monotone_increase_with_lambda(self):
        peaks = [
            np.max(simulate_firm(lambda_val=lam, N_chi=30, D_M=1.0)['psi'])
            for lam in [0.0, 0.5, 2.0, 5.0]
        ]
        assert all(peaks[i] < peaks[i+1] for i in range(len(peaks)-1))

    def test_no_nan_or_inf(self, firm_cat):
        assert not np.any(np.isnan(firm_cat['psi']))
        assert not np.any(np.isinf(firm_cat['psi']))