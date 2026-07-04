from datetime import datetime
from uuid import uuid4

import numpy as np
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.calibration import calibrate, detect_drift, promote_state
from app.config import settings
from app.database import get_db
from app.models import CalibrationHistory, ItemCalibration
from app.schemas import (
    CalibrationRunItem,
    CalibrationRunRequest,
    CalibrationRunResponse,
    ItemCalibrationOut,
)

router = APIRouter()


def _build_matrix(rows) -> tuple[np.ndarray, list[str]]:
    """Turn a list of {item_id: 0/1} response rows into a (persons x items)
    matrix with np.nan for items a person did not answer."""
    item_ids: list[str] = []
    seen: set[str] = set()
    for r in rows:
        for iid in r.responses:
            if iid not in seen:
                seen.add(iid)
                item_ids.append(iid)
    idx = {iid: j for j, iid in enumerate(item_ids)}
    mat = np.full((len(rows), len(item_ids)), np.nan)
    for i, r in enumerate(rows):
        for iid, val in r.responses.items():
            mat[i, idx[iid]] = float(1 if val else 0)
    return mat, item_ids


@router.post("/calibration/run", response_model=CalibrationRunResponse, status_code=201)
async def run_calibration(req: CalibrationRunRequest, db: AsyncSession = Depends(get_db)):
    """Run one MMLE/EM calibration batch over the provided responses.

    This is the dev/test entry point; in production the nightly worker
    (`app/worker.py`) pulls real responses and invokes the same core."""
    if not req.rows:
        raise HTTPException(status_code=400, detail="Se requieren filas de respuesta")

    matrix, item_ids = _build_matrix(req.rows)

    # Seed priors from any existing calibration so c/d and drift carry over.
    priors: dict[int, dict] = {}
    existing_b: dict[str, float] = {}
    for j, iid in enumerate(item_ids):
        prev = await db.get(ItemCalibration, iid)
        if prev is not None:
            priors[j] = {"a": prev.a, "b": prev.b, "c": prev.c, "d": prev.d}
            existing_b[iid] = prev.b

    result = calibrate(matrix, priors=priors, max_iter=req.max_iter, tol=req.tol)

    run_id = str(uuid4())
    out_items: list[CalibrationRunItem] = []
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
        out_items.append(
            CalibrationRunItem(
                item_id=iid, a=p.a, b=p.b, c=p.c, d=p.d,
                n_responses=p.n_responses, state=state,
                delta_b=delta_b, drift=drift,
            )
        )

    await db.commit()
    return CalibrationRunResponse(
        run_id=run_id,
        n_iter=result.n_iter,
        converged=result.converged,
        log_likelihood=result.log_likelihood,
        items=out_items,
    )


@router.get("/calibration/items/{item_id}", response_model=ItemCalibrationOut)
async def get_item_calibration(item_id: str, db: AsyncSession = Depends(get_db)):
    cal = await db.get(ItemCalibration, item_id)
    if cal is None:
        raise HTTPException(status_code=404, detail="Item sin calibrar")
    return ItemCalibrationOut.model_validate(cal)


@router.get("/health")
async def health():
    return {"status": "ok", "service": "calibration-svc"}
