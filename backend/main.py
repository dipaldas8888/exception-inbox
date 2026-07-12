"""
main.py — FastAPI application.

Endpoints:
  GET  /exceptions          — list with optional ?product_code=&severity=&status= filters
  GET  /exceptions/{id}     — detail + 7-day trend
  PATCH /exceptions/{id}    — set status acknowledged | resolved
  GET  /products            — distinct product codes
  GET  /stats               — summary counts
"""

from __future__ import annotations

import os
import sys
from datetime import date, timedelta
from typing import Optional

from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from database import get_db, engine, Base
from models import Exception_, CleanActual, CleanPlan

Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Mini Exception Inbox API",
    description="Deficit exception detection for production vs plan.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Pydantic schemas ──────────────────────────────────────────────────────────

class ExceptionSummary(BaseModel):
    id: int
    product_code: str
    plant_id: str
    date: date
    planned_units: int
    units_produced: int
    deficit_pct: float
    severity: str
    status: str

    model_config = {"from_attributes": True}


class TrendPoint(BaseModel):
    date: date
    planned_units: Optional[int]
    units_produced: Optional[int]


class ExceptionDetail(ExceptionSummary):
    trend: list[TrendPoint]


class StatusUpdate(BaseModel):
    status: str


ALLOWED_STATUSES = {"acknowledged", "resolved"}


# ── Helpers ───────────────────────────────────────────────────────────────────

def _trend(db: Session, plant_id: str, product_code: str, ref_date: date) -> list[TrendPoint]:
    """Return the last 7 days (inclusive) plan vs actual for this product."""
    start = ref_date - timedelta(days=6)

    actuals = {
        row.date: row.units_produced
        for row in db.query(CleanActual)
        .filter(
            CleanActual.plant_id == plant_id,
            CleanActual.product_code == product_code,
            CleanActual.date >= start,
            CleanActual.date <= ref_date,
        )
        .all()
    }

    plans = {
        row.date: row.planned_units
        for row in db.query(CleanPlan)
        .filter(
            CleanPlan.plant_id == plant_id,
            CleanPlan.product_code == product_code,
            CleanPlan.date >= start,
            CleanPlan.date <= ref_date,
        )
        .all()
    }

    all_dates = sorted(set(list(actuals.keys()) + list(plans.keys())))
    return [
        TrendPoint(
            date=d,
            planned_units=plans.get(d),
            units_produced=actuals.get(d),
        )
        for d in all_dates
    ]


# ── Routes ────────────────────────────────────────────────────────────────────

@app.get("/exceptions", response_model=list[ExceptionSummary], tags=["exceptions"])
def list_exceptions(
    product_code: Optional[str] = Query(None),
    severity: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """List all exceptions sorted by date desc, worst deficit first within same day."""
    q = db.query(Exception_)
    if product_code:
        q = q.filter(Exception_.product_code == product_code)
    if severity:
        q = q.filter(Exception_.severity == severity)
    if status:
        q = q.filter(Exception_.status == status)
    return q.order_by(Exception_.date.desc(), Exception_.deficit_pct.desc()).all()


@app.get("/exceptions/{exception_id}", response_model=ExceptionDetail, tags=["exceptions"])
def get_exception(exception_id: int, db: Session = Depends(get_db)):
    """Detail view with 7-day plan vs actual trend."""
    exc = db.query(Exception_).filter(Exception_.id == exception_id).first()
    if not exc:
        raise HTTPException(status_code=404, detail="Exception not found")
    trend = _trend(db, exc.plant_id, exc.product_code, exc.date)
    return ExceptionDetail(
        **ExceptionSummary.model_validate(exc).model_dump(),
        trend=trend,
    )


@app.patch("/exceptions/{exception_id}", response_model=ExceptionSummary, tags=["exceptions"])
def update_exception_status(
    exception_id: int,
    body: StatusUpdate,
    db: Session = Depends(get_db),
):
    """Set status to acknowledged or resolved."""
    if body.status not in ALLOWED_STATUSES:
        raise HTTPException(
            status_code=422,
            detail=f"Invalid status '{body.status}'. Must be one of: {sorted(ALLOWED_STATUSES)}",
        )
    exc = db.query(Exception_).filter(Exception_.id == exception_id).first()
    if not exc:
        raise HTTPException(status_code=404, detail="Exception not found")
    exc.status = body.status
    db.commit()
    db.refresh(exc)
    return exc


@app.get("/products", tags=["meta"])
def list_products(db: Session = Depends(get_db)):
    """Distinct product codes that have exceptions."""
    rows = (
        db.query(Exception_.product_code)
        .distinct()
        .order_by(Exception_.product_code)
        .all()
    )
    return [r[0] for r in rows]


@app.get("/stats", tags=["meta"])
def stats(db: Session = Depends(get_db)):
    """Summary counts for the dashboard header."""
    total    = db.query(func.count(Exception_.id)).scalar()
    high     = db.query(func.count(Exception_.id)).filter(Exception_.severity == "high").scalar()
    medium   = db.query(func.count(Exception_.id)).filter(Exception_.severity == "medium").scalar()
    open_    = db.query(func.count(Exception_.id)).filter(Exception_.status == "open").scalar()
    ack      = db.query(func.count(Exception_.id)).filter(Exception_.status == "acknowledged").scalar()
    resolved = db.query(func.count(Exception_.id)).filter(Exception_.status == "resolved").scalar()
    return {
        "total": total, "high": high, "medium": medium,
        "open": open_, "acknowledged": ack, "resolved": resolved,
    }


@app.get("/health", tags=["meta"])
def health():
    return {"status": "ok"}
