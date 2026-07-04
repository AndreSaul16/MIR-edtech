"""
IRT 4PL auto-calibration — Marginal Maximum Likelihood via the EM
(Bock-Aitkin) algorithm. Pure numpy/scipy, no DB, fully testable.

Model (consistent with algorithm-svc `irt.py`):
    P(θ) = d + (1 - d) * (c + (1 - c) * σ(a (θ - b)))
where σ is the logistic function, a=discrimination, b=difficulty,
c=pseudo-guessing (lower asymptote), d=inattention.

EM overview
-----------
Latent abilities θ are integrated out over a fixed N(0, 1) quadrature grid
(this fixes the metric so a and b are identified).

  E-step: for each respondent compute the posterior distribution over the
          quadrature nodes given their response pattern, then accumulate the
          expected number of respondents (Nbar) and expected number correct
          (rbar) at each node for every item.

  M-step: for each item, maximise the expected complete-data log-likelihood
          Σ_q [ rbar·log P + (Nbar - rbar)·log(1 - P) ] over (a, b) — a small,
          well-conditioned 2-D optimisation solved with L-BFGS-B. c and d are
          held at supplied priors by default (they are weakly identified and
          promoted separately); they can optionally be estimated.

Iterates until the parameter update falls below ``tol`` or ``max_iter``.
"""
from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
from scipy.optimize import minimize
from scipy.special import expit
from scipy.stats import norm

_EPS = 1e-6


def prob_4pl(theta, a: float, b: float, c: float = 0.0, d: float = 0.0):
    """4PL success probability. Accepts scalars or numpy arrays for ``theta``."""
    logistic = expit(a * (np.asarray(theta, dtype=float) - b))
    inner = c + (1.0 - c) * logistic
    return d + (1.0 - d) * inner


@dataclass
class ItemParams:
    a: float = 1.0
    b: float = 0.0
    c: float = 0.2
    d: float = 0.0
    n_responses: int = 0


@dataclass
class CalibrationResult:
    params: dict[str, ItemParams]
    n_iter: int
    converged: bool
    log_likelihood: float = 0.0
    history: list[float] = field(default_factory=list)


def _quadrature(n_points: int, span: float = 4.0):
    nodes = np.linspace(-span, span, n_points)
    weights = norm.pdf(nodes)
    weights /= weights.sum()
    return nodes, weights


def _neg_expected_ll_item(params, nodes, rbar_i, nbar_i, c, d):
    a, b = params
    p = np.clip(prob_4pl(nodes, a, b, c, d), _EPS, 1.0 - _EPS)
    return -np.sum(rbar_i * np.log(p) + (nbar_i - rbar_i) * np.log(1.0 - p))


def calibrate(
    response_matrix,
    *,
    priors: dict | None = None,
    n_quad: int = 41,
    max_iter: int = 100,
    tol: float = 1e-4,
    a_bounds: tuple[float, float] = (0.2, 4.0),
    b_bounds: tuple[float, float] = (-5.0, 5.0),
    default_c: float = 0.2,
    default_d: float = 0.0,
) -> CalibrationResult:
    """
    Estimate 4PL (a, b) per item by MMLE-EM, holding (c, d) at their priors.

    Parameters
    ----------
    response_matrix : array-like, shape (n_persons, n_items)
        Binary responses (1 correct / 0 incorrect). ``np.nan`` marks a
        response the person did not give (item skipped).
    priors : optional mapping column-index -> {"a","b","c","d"}
        Starting values / fixed c,d per item. Missing entries use data-driven
        defaults.

    Returns
    -------
    CalibrationResult with ``params[str(col_index)] = ItemParams``.
    """
    R = np.asarray(response_matrix, dtype=float)
    if R.ndim != 2:
        raise ValueError("response_matrix must be 2-D (persons x items)")
    n_persons, n_items = R.shape
    priors = priors or {}

    observed = ~np.isnan(R)
    U = np.nan_to_num(R, nan=0.0)          # correct indicator (0 where missing)
    Umask = U * observed                   # correct & observed
    obs = observed.astype(float)

    n_obs_per_item = observed.sum(axis=0).astype(int)

    # ---- initialisation --------------------------------------------------
    a = np.empty(n_items)
    b = np.empty(n_items)
    c = np.empty(n_items)
    d = np.empty(n_items)
    for i in range(n_items):
        pr = priors.get(i, priors.get(str(i), {}))
        c[i] = float(pr.get("c", default_c))
        d[i] = float(pr.get("d", default_d))
        a[i] = float(pr.get("a", 1.0))
        if "b" in pr:
            b[i] = float(pr["b"])
        else:
            # proportion correct -> initial difficulty via probit link.
            n_i = max(int(n_obs_per_item[i]), 1)
            p_correct = np.clip(Umask[:, i].sum() / n_i, 0.05, 0.95)
            b[i] = float(np.clip(-norm.ppf(p_correct), b_bounds[0], b_bounds[1]))

    nodes, weights = _quadrature(n_quad)
    log_prior = np.log(weights)

    history: list[float] = []
    converged = False
    it = 0
    for it in range(1, max_iter + 1):
        # ---- E-step ------------------------------------------------------
        # P: (n_quad, n_items)
        P = np.clip(prob_4pl(nodes[:, None], a[None, :], b[None, :], c[None, :], d[None, :]),
                    _EPS, 1.0 - _EPS)
        logP = np.log(P)
        log1mP = np.log(1.0 - P)

        # person-by-node log-likelihood of the observed responses.
        # loglik[j, q] = Σ_i obs[j,i] ( u[j,i] logP[q,i] + (1-u[j,i]) log1mP[q,i] )
        loglik = Umask @ logP.T + (obs - Umask) @ log1mP.T   # (n_persons, n_quad)
        w = loglik + log_prior[None, :]
        w -= w.max(axis=1, keepdims=True)
        post = np.exp(w)
        post /= post.sum(axis=1, keepdims=True)              # (n_persons, n_quad)

        # marginal log-likelihood (for monitoring / convergence).
        ll = float(np.sum(np.log((np.exp(loglik + log_prior[None, :])).sum(axis=1))))
        history.append(ll)

        # expected counts at each node for each item.
        Nbar = post.T @ obs        # (n_quad, n_items)
        rbar = post.T @ Umask      # (n_quad, n_items)

        # ---- M-step ------------------------------------------------------
        a_new = a.copy()
        b_new = b.copy()
        for i in range(n_items):
            if n_obs_per_item[i] == 0:
                continue
            res = minimize(
                _neg_expected_ll_item,
                x0=np.array([a[i], b[i]]),
                args=(nodes, rbar[:, i], Nbar[:, i], c[i], d[i]),
                method="L-BFGS-B",
                bounds=[a_bounds, b_bounds],
            )
            a_new[i], b_new[i] = res.x

        delta = max(
            float(np.max(np.abs(a_new - a))) if n_items else 0.0,
            float(np.max(np.abs(b_new - b))) if n_items else 0.0,
        )
        a, b = a_new, b_new
        if delta < tol:
            converged = True
            break

    params = {
        str(i): ItemParams(
            a=float(a[i]), b=float(b[i]), c=float(c[i]), d=float(d[i]),
            n_responses=int(n_obs_per_item[i]),
        )
        for i in range(n_items)
    }
    return CalibrationResult(
        params=params,
        n_iter=it,
        converged=converged,
        log_likelihood=history[-1] if history else 0.0,
        history=history,
    )


# --------------------------------------------------------------------------- #
# State promotion & drift (ADR-009)
# --------------------------------------------------------------------------- #
def promote_state(
    n_responses: int,
    drift: bool = False,
    provisional_min: int = 50,
    calibrated_min: int = 200,
) -> str:
    """uncalibrated -> provisional (n>=50) -> calibrated (n>=200).
    A drift flag overrides to ``needs_review``."""
    if drift:
        return "needs_review"
    if n_responses >= calibrated_min:
        return "calibrated"
    if n_responses >= provisional_min:
        return "provisional"
    return "uncalibrated"


def detect_drift(old_b: float | None, new_b: float, threshold: float = 1.0) -> tuple[bool, float]:
    """Return (drift_flagged, |Δb|). No prior estimate -> no drift."""
    if old_b is None:
        return False, 0.0
    delta = abs(new_b - old_b)
    return delta > threshold, delta


# --------------------------------------------------------------------------- #
# Synthetic-data helper (used by tests and dev tooling)
# --------------------------------------------------------------------------- #
def simulate_responses(
    true_params: list[dict],
    n_persons: int = 800,
    seed: int | None = 0,
):
    """Generate a (n_persons x n_items) binary response matrix from known 4PL
    parameters and abilities θ ~ N(0, 1)."""
    rng = np.random.default_rng(seed)
    theta = rng.normal(0.0, 1.0, size=n_persons)
    n_items = len(true_params)
    R = np.empty((n_persons, n_items))
    for i, p in enumerate(true_params):
        prob = prob_4pl(theta, p["a"], p["b"], p.get("c", 0.0), p.get("d", 0.0))
        R[:, i] = (rng.random(n_persons) < prob).astype(float)
    return R
