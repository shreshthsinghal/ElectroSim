# electrosim/tests/test_efd.py
import numpy as np
import pytest
from electrosim.solvers.efd import simulate_efd

TARGET = 0.4463


class TestEFDReversible:

    def test_peak_current_near_target(self, efd_rev):
        """psi_p must be within 2% of Nicholson-Shain 0.4463."""
        psi_p = np.max(efd_rev['psi'])
        error = abs(psi_p - TARGET) / TARGET
        assert error < 0.02, f"psi_p={psi_p:.4f}  error={error*100:.2f}%"

    def test_required_keys_present(self, efd_rev):
        for key in ('epsilon', 'psi', 'lambda', 'D_M', 'N_chi'):
            assert key in efd_rev, f"Missing key: {key}"

    def test_arrays_same_length(self, efd_rev):
        assert len(efd_rev['epsilon']) == len(efd_rev['psi'])

    def test_potential_covers_full_sweep(self, efd_rev):
        assert np.max(efd_rev['epsilon']) > 4.5
        assert np.min(efd_rev['epsilon']) < -4.5

    def test_cathodic_current_positive(self, efd_rev):
        assert np.max(efd_rev['psi']) > 0

    def test_stability_parameter_valid(self, efd_rev):
        assert efd_rev['D_M'] <= 0.5

    def test_no_nan_or_inf(self, efd_rev):
        assert not np.any(np.isnan(efd_rev['psi']))
        assert not np.any(np.isinf(efd_rev['psi']))


class TestEFDCatalytic:

    def test_catalytic_exceeds_reversible(self, efd_rev, efd_cat):
        assert np.max(efd_cat['psi']) > np.max(efd_rev['psi'])

    def test_plateau_near_sqrt_lambda(self, efd_cat):
        psi_max = np.max(efd_cat['psi'])
        lam     = efd_cat['lambda']
        error   = abs(psi_max - np.sqrt(lam)) / np.sqrt(lam)
        assert error < 0.20, f"psi_max={psi_max:.3f}  sqrt(lam)={np.sqrt(lam):.3f}"

    def test_monotone_increase_with_lambda(self):
        peaks = [
            np.max(simulate_efd(lambda_val=lam, N_chi=80, D_M=0.45)['psi'])
            for lam in [0.0, 0.5, 2.0, 5.0]
        ]
        assert all(peaks[i] < peaks[i+1] for i in range(len(peaks)-1))

    def test_no_nan_or_inf(self, efd_cat):
        assert not np.any(np.isnan(efd_cat['psi']))
        assert not np.any(np.isinf(efd_cat['psi']))