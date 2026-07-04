"""
Nightly IRT calibration worker (ADR-009).

In production this runs as a scheduled job at 02:00 UTC (e.g. a Kubernetes
CronJob or Celery beat schedule) that:

  1. Pulls recent response data for items with enough new responses.
  2. Assembles a (persons x items) response matrix.
  3. Calls ``app.calibration.calibrate`` (MMLE/EM) to re-estimate (a, b).
  4. Applies state promotion (uncalibrated -> provisional -> calibrated) and
     drift detection (|Δb| > 1.0 -> needs_review).
  5. Persists ``ItemCalibration`` + appends ``CalibrationHistory``.

In dev/test the same logic is exercised synchronously through the
``POST /calibration/run`` endpoint, so this module keeps the plumbing thin.

Invocation
----------
Manual / cron:
    python -m app.worker

Kubernetes CronJob (illustrative):
    schedule: "0 2 * * *"      # 02:00 UTC daily
    command: ["python", "-m", "app.worker"]
"""
from __future__ import annotations

import asyncio
from datetime import datetime
from uuid import uuid4

import numpy as np
from sqlalchemy import select

from app.calibration import calibrate, detect_drift, promote_state
from app.config import settings
from app.database import async_session
from app.models import CalibrationHistory, ItemCalibration


async def calibrate_matrix(
    response_matrix: np.ndarray,
    item_ids: list[str],
    *,
    session_factory=async_session,
) -> str:
    """Core worker step: calibrate a prepared matrix and persist results.

    Returns the ``run_id``. Reusable by the endpoint and by scheduled runs.
    """
    run_id = str(uuid4())
    async with session_factory() as db:
        priors: dict[int, dict] = {}
        existing_b: dict[str, float] = {}
        for j, iid in enumerate(item_ids):
            prev = await db.get(ItemCalibration, iid)
            if prev is not None:
                priors[j] = {"a": prev.a, "b": prev.b, "c": prev.c, "d": prev.d}
                existing_b[iid] = prev.b

        result = calibrate(response_matrix, priors=priors)

        for j, iid in enumerate(item_ids):
            p = result.params[str(j)]
            drift, delta_b = detect_drift(
                existing_b.get(iid), p.b, threshold=settings.DRIFT_B_THRESHOLD
            )
            state = promote_state(
                p.n_responses,
                drift=drift,
                provisional_min=settings.PROVISIONAL_MIN_RESPONSES,
                calibrated_min=settings.CALIBRATED_MIN_RESPONSES,
            )
            cal = await db.get(ItemCalibration, iid)
            if cal is None:
                cal = ItemCalibration(item_id=iid, created_at=datetime.utcnow())
                db.add(cal)
            cal.a, cal.b, cal.c, cal.d = p.a, p.b, p.c, p.d
            cal.n_responses = p.n_responses
            cal.state = state
            cal.updated_at = datetime.utcnow()
            db.add(
                CalibrationHistory(
                    item_id=iid, a=p.a, b=p.b, c=p.c, d=p.d,
                    n_responses=p.n_responses, state=state,
                    delta_b=delta_b, drift=1 if drift else 0, run_id=run_id,
                )
            )
        await db.commit()
    return run_id


async def run_nightly() -> None:
    """Entry point for the scheduled nightly batch.

    A full implementation would query the responses store for items with new
    data since the last run and assemble the matrix. That data source is out
    of scope for this service in dev, so this is intentionally a no-op stub
    that documents where the production wiring goes.
    """
    # TODO(prod): fetch recent responses, build matrix + item_ids, then:
    #   await calibrate_matrix(matrix, item_ids)
    return None


if __name__ == "__main__":
    asyncio.run(run_nightly())
