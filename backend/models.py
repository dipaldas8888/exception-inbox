"""
models.py — SQLAlchemy ORM models.

Schema:
  raw_actual   → raw rows from actual_production.csv (no transformation)
  raw_plan     → raw rows from production_plan.csv (original column names preserved)
  clean_plan   → normalised plan rows (column names unified with actuals)
  clean_actual → normalised actual rows (typed)
  exceptions   → materialised deficit exceptions with status tracking
"""

from sqlalchemy import Column, Integer, String, Float, Date, DateTime, func
from database import Base


class RawActual(Base):
    """Raw ingest of actual_production.csv — zero transformation."""
    __tablename__ = "raw_actual"

    id = Column(Integer, primary_key=True, autoincrement=True)
    date         = Column(String, nullable=False)
    plant_id     = Column(String, nullable=False)
    product_code = Column(String, nullable=False)
    units_produced = Column(String, nullable=False)   # kept as string (raw)
    ingested_at  = Column(DateTime, server_default=func.now())


class RawPlan(Base):
    """
    Raw ingest of production_plan.csv.
    Column names differ from actuals intentionally:
      prod_date | plant | sku | planned_qty
    We preserve the original names here for traceability.
    """
    __tablename__ = "raw_plan"

    id          = Column(Integer, primary_key=True, autoincrement=True)
    plan_date      = Column(String, nullable=False)
    plant          = Column(String, nullable=False)
    sku            = Column(String, nullable=False)
    planned_units  = Column(String, nullable=False)
    ingested_at    = Column(DateTime, server_default=func.now())


class CleanActual(Base):
    """
    Cleaned actual production table — types cast, ready for joins.
    """
    __tablename__ = "clean_actual"

    id             = Column(Integer, primary_key=True, autoincrement=True)
    date           = Column(Date, nullable=False)
    plant_id       = Column(String, nullable=False)
    product_code   = Column(String, nullable=False)
    units_produced = Column(Integer, nullable=False)


class CleanPlan(Base):
    """
    Cleaned / normalised plan table.
    Column mapping applied:
      prod_date → date
      plant     → plant_id
      sku       → product_code
      planned_qty → planned_units
    """
    __tablename__ = "clean_plan"

    id            = Column(Integer, primary_key=True, autoincrement=True)
    date          = Column(Date, nullable=False)
    plant_id      = Column(String, nullable=False)
    product_code  = Column(String, nullable=False)
    planned_units = Column(Integer, nullable=False)


class Exception_(Base):
    """
    Materialised deficit exceptions.
    A row exists here only when:  units_produced < 0.9 × planned_units
    severity: 'high'   if units_produced < 0.70 × planned_units
              'medium' otherwise
    status  : 'open' | 'acknowledged' | 'resolved'
    """
    __tablename__ = "exceptions"

    id             = Column(Integer, primary_key=True, autoincrement=True)
    product_code   = Column(String, nullable=False, index=True)
    plant_id       = Column(String, nullable=False)
    date           = Column(Date, nullable=False, index=True)
    planned_units  = Column(Integer, nullable=False)
    units_produced = Column(Integer, nullable=False)
    deficit_pct    = Column(Float, nullable=False)   # fraction 0–1
    severity       = Column(String, nullable=False)  # 'high' | 'medium'
    status         = Column(String, nullable=False, default="open")
    created_at     = Column(DateTime, server_default=func.now())
    updated_at     = Column(DateTime, server_default=func.now(), onupdate=func.now())
