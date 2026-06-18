"""Parameter extraction from EC' cyclic voltammograms."""

from .ec_prime import extract_all, fowa, split_scans

__all__ = ["extract_all", "fowa", "split_scans"]