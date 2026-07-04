"""Unit tests for the MMLE/EM IRT calibration core, including a convergence
test that recovers known item difficulties from synthetic response data."""
import numpy as np
import pytest

from app.calibration import (
    calibrate,
    detect_drift,
    prob_4pl,
    promote_state,
    simulate_responses,
)


def test_prob_4pl_bounds_and_monotonicity():
    # 2PL special case (c=d=0): P(b) = 0.5, increasing in theta.
    assert prob_4pl(0.0, a=1.0, b=0.0, c=0.0, d=0.0) == pytest.approx(0.5)
    assert prob_4pl(3.0, 1.0, 0.0) > prob_4pl(-3.0, 1.0, 0.0)
    # guessing raises the floor.
    assert prob_4pl(-10.0, a=1.0, b=0.0, c=0.25, d=0.0) == pytest.approx(0.25, abs=1e-3)


def test_promote_state_thresholds():
    assert promote_state(10) == "uncalibrated"
    assert promote_state(50) == "provisional"
    assert promote_state(199) == "provisional"
    assert promote_state(200) == "calibrated"
    assert promote_state(500, drift=True) == "needs_review"


def test_detect_drift():
    assert detect_drift(None, 2.0) == (False, 0.0)
    flagged, delta = detect_drift(0.0, 1.5, threshold=1.0)
    assert flagged is True and delta == pytest.approx(1.5)
    flagged, delta = detect_drift(0.0, 0.5, threshold=1.0)
    assert flagged is False and delta == pytest.approx(0.5)


def test_mmle_recovers_known_difficulties():
    """CONVERGENCE TEST: simulate responses from known IRT parameters and
    verify MMLE-EM recovers the difficulty (b) of each item within tolerance."""
    true_params = [
        {"a": 1.0, "b": -1.5, "c": 0.2, "d": 0.0},
        {"a": 1.2, "b": -0.5, "c": 0.2, "d": 0.0},
        {"a": 1.0, "b": 0.0, "c": 0.2, "d": 0.0},
        {"a": 1.5, "b": 0.8, "c": 0.2, "d": 0.0},
        {"a": 1.0, "b": 1.5, "c": 0.2, "d": 0.0},
    ]
    R = simulate_responses(true_params, n_persons=2000, seed=7)

    # Hold c,d at their (known) priors; estimate a, b via MMLE-EM.
    result = calibrate(R, default_c=0.2, default_d=0.0, max_iter=200, tol=1e-4)

    assert result.converged, "EM should converge within max_iter"
    # marginal log-likelihood must be non-decreasing across EM iterations.
    hist = np.array(result.history)
    assert np.all(np.diff(hist) >= -1e-4), "EM log-likelihood should not decrease"

    est_b = np.array([result.params[str(i)].b for i in range(len(true_params))])
    true_b = np.array([p["b"] for p in true_params])

    # per-item recovery within a reasonable tolerance for finite samples.
    assert np.max(np.abs(est_b - true_b)) < 0.35, (
        f"b recovery too coarse: est={est_b}, true={true_b}"
    )
    # difficulty ordering must be preserved.
    assert list(np.argsort(est_b)) == list(np.argsort(true_b))
    # correlation near-perfect.
    assert np.corrcoef(est_b, true_b)[0, 1] > 0.98


def test_mmle_handles_missing_responses():
    true_params = [{"a": 1.0, "b": 0.0, "c": 0.2}, {"a": 1.0, "b": 1.0, "c": 0.2}]
    R = simulate_responses(true_params, n_persons=600, seed=3)
    # blank out a chunk of responses for item 1.
    R[:200, 1] = np.nan
    result = calibrate(R, default_c=0.2)
    assert result.params["1"].n_responses == 400
    assert result.params["0"].n_responses == 600
    # still recovers ordering (item 1 harder than item 0).
    assert result.params["1"].b > result.params["0"].b
