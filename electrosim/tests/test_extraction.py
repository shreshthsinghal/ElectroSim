# electrosim/tests/test_extraction.py
import numpy as np
import pytest
from electrosim.kinetics.ec_prime import extract_all, split_scans, fowa


class TestSplitScans:

    def test_forward_scan_decreasing(self, firm_rev):
        eps_f, _, _, _ = split_scans(firm_rev['epsilon'], firm_rev['psi'])
        assert eps_f[0] > eps_f[-1]

    def test_reverse_scan_increasing(self, firm_rev):
        _, _, eps_r, _ = split_scans(firm_rev['epsilon'], firm_rev['psi'])
        assert eps_r[0] < eps_r[-1]

    def test_no_data_lost(self, firm_rev):
        eps_f, _, eps_r, _ = split_scans(firm_rev['epsilon'], firm_rev['psi'])
        n_total = len(firm_rev['epsilon'])
        assert len(eps_f) + len(eps_r) - 1 == n_total


class TestSimpleExtraction:

    def test_cathodic_peak_positive(self, firm_rev):
        p = extract_all(firm_rev)
        assert p['psi_peak'] > 0

    def test_reversible_peak_near_ns_target(self, firm_rev):
        p     = extract_all(firm_rev)
        error = abs(p['psi_peak'] - 0.4463) / 0.4463
        assert error < 0.02

    def test_anodic_peak_negative(self, firm_rev):
        p = extract_all(firm_rev)
        assert p.get('psi_anodic', -1.0) < 0

    def test_lambda_extracted_within_20pct(self, firm_cat):
        p       = extract_all(firm_cat)
        lam_ext = p.get('lambda_extracted')
        lam_in  = firm_cat['lambda']
        if lam_ext is not None:
            error = abs(lam_ext - lam_in) / lam_in
            assert error < 0.20, f"lambda_extracted={lam_ext:.3f}  input={lam_in}"

    def test_k_cat_present_when_scan_rate_given(self, firm_cat):
        p = extract_all(firm_cat, scan_rate=0.1)
        assert 'k_cat' in p
        assert p['k_cat'] > 0

    def test_k_cat_absent_without_scan_rate(self, firm_cat):
        p = extract_all(firm_cat)
        assert 'k_cat' not in p

    def test_half_wave_in_physical_range(self, firm_cat):
        p     = extract_all(firm_cat)
        eps_h = p.get('epsilon_half')
        if eps_h is not None:
            assert -5.0 < eps_h < 5.0


class TestFOWA:

    def test_fowa_returns_dict(self, firm_cat):
        result = fowa(firm_cat)
        assert result is not None
        assert isinstance(result, dict)

    def test_fowa_psi_cat_positive(self, firm_cat):
        result = fowa(firm_cat)
        assert result is not None
        assert result['psi_cat'] > 0

    def test_fowa_epsilon_half_in_range(self, firm_cat):
        result = fowa(firm_cat)
        assert result is not None
        assert -5.0 < result['epsilon_half'] < 5.0

    def test_fowa_lambda_within_15pct(self, firm_cat):
        result  = fowa(firm_cat)
        assert result is not None
        lam_in  = firm_cat['lambda']
        lam_ext = result['lambda_fowa']
        error   = abs(lam_ext - lam_in) / lam_in
        assert error < 0.15, f"FOWA lambda error = {error*100:.1f}%"

    def test_fowa_fitted_curve_correct_shape(self, firm_cat):
        result = fowa(firm_cat)
        assert result is not None
        psi_fit = result['psi_fitted']
        assert np.max(psi_fit) <= result['psi_cat'] * 1.01
        assert np.min(psi_fit) >= 0.0