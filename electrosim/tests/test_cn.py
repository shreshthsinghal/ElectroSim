# electrosim/tests/test_cn.py
import numpy as np
import pytest
from electrosim.solvers.cn import simulate_cn

TARGET = 0.4463


class TestCNReversible:

    def test_peak_current_near_target(self, cn_rev):
        psi_p = np.max(cn_rev['psi'])
        error = abs(psi_p - TARGET) / TARGET
        assert error < 0.02, f"psi_p={psi_p:.4f}  error={error*100:.2f}%"

    def test_required_keys_present(self, cn_rev):
        for key in ('epsilon', 'psi', 'lambda', 'D_M', 'N_chi'):
            assert key in cn_rev

    def test_arrays_same_length(self, cn_rev):
        assert len(cn_rev['epsilon']) == len(cn_rev['psi'])

    def test_no_nan_or_inf(self, cn_rev):
        assert not np.any(np.isnan(cn_rev['psi']))
        assert not np.any(np.isinf(cn_rev['psi']))

    def test_stable_at_large_DM(self):
        """CN must stay stable at D_M=2.0 - EFD would explode here."""
        result = simulate_cn(lambda_val=0.0, N_chi=100, D_M=2.0)
        psi_p  = np.max(result['psi'])
        assert not np.any(np.isnan(result['psi']))
        assert not np.any(np.isinf(result['psi']))
        assert abs(psi_p - TARGET) / TARGET < 0.02

    def test_agrees_with_efd_peak(self, cn_rev, efd_rev):
        """CN and EFD peaks must agree within 2%."""
        error = abs(np.max(cn_rev['psi']) - np.max(efd_rev['psi'])) / np.max(efd_rev['psi'])
        assert error < 0.02


class TestCNCatalytic:

    def test_catalytic_exceeds_reversible(self, cn_rev, cn_cat):
        assert np.max(cn_cat['psi']) > np.max(cn_rev['psi'])

    def test_no_nan_or_inf(self, cn_cat):
        assert not np.any(np.isnan(cn_cat['psi']))
        assert not np.any(np.isinf(cn_cat['psi']))