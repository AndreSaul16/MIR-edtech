from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class ResponseRow(BaseModel):
    """One person's responses: item_id -> 1 (correct) / 0 (incorrect)."""
    user_id: Optional[str] = None
    responses: dict[str, int]


class CalibrationRunRequest(BaseModel):
    """A batch of response patterns to calibrate over (dev/test entry point)."""
    rows: list[ResponseRow]
    max_iter: int = 100
    tol: float = 1e-4


class ItemCalibrationOut(BaseModel):
    item_id: str
    a: float
    b: float
    c: float
    d: float
    n_responses: int
    state: str
    updated_at: Optional[datetime] = None
    model_config = {"from_attributes": True}


class CalibrationRunItem(BaseModel):
    item_id: str
    a: float
    b: float
    c: float
    d: float
    n_responses: int
    state: str
    delta_b: float
    drift: bool


class CalibrationRunResponse(BaseModel):
    run_id: str
    n_iter: int
    converged: bool
    log_likelihood: float
    items: list[CalibrationRunItem]
