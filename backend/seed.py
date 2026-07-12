"""
seed.py — Ingest CSVs into the database and materialise exceptions.

Run once (or re-run safely — it clears and repopulates each table).

CSV schemas (column names intentionally differ):
  actual_production.csv : date       | plant_id | product_code | units_produced
  production_plan.csv   : plan_date  | plant    | sku          | planned_units

Real-world data quirks handled in clean_and_load():
  - plan_date mixed formats (YYYY-MM-DD and DD/MM/YYYY)
  - sku case inconsistency (fg-001 / FG-001 / ' FG-001 ')
  - planned_units stored as float64 (e.g. 61.0)
  - 2 null planned_units rows
  - negative planned_units values (-16) → dropped
  - 13 duplicate rows in plan → deduplicated

Usage:
    python seed.py
"""

import sys
import os
import pandas as pd
from sqlalchemy.orm import Session

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from database import engine, Base
from models import RawActual, RawPlan, CleanActual, CleanPlan, Exception_

# ── Paths ─────────────────────────────────────────────────────────────────────
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(BASE_DIR, "data")
ACTUAL_CSV = os.path.join(DATA_DIR, "actual_production.csv")
PLAN_CSV   = os.path.join(DATA_DIR, "production_plan.csv")

# ── Thresholds ────────────────────────────────────────────────────────────────
DEFICIT_THRESHOLD = 0.90   # below this → exception
HIGH_THRESHOLD    = 0.70   # below this → high severity


def inspect_data():
    """Full data QA — print everything interesting before touching the DB."""
    actual = pd.read_csv(ACTUAL_CSV)
    plan   = pd.read_csv(PLAN_CSV)

    print("\n" + "=" * 55)
    print("ACTUAL PRODUCTION — DATA INSPECTION")
    print("=" * 55)
    print(f"  Shape      : {actual.shape}")
    print(f"  Columns    : {actual.columns.tolist()}")
    print(f"  Dtypes     : {actual.dtypes.to_dict()}")
    print(f"  Nulls      : {actual.isnull().sum().to_dict()}")
    print(f"  Duplicates : {actual.duplicated().sum()}")
    print(f"  Date range : {actual['date'].min()} → {actual['date'].max()}")
    print(f"  Plants     : {sorted(actual['plant_id'].unique())}")
    print(f"  Products   : {sorted(actual['product_code'].unique())}")
    print(f"  units_produced — min:{actual['units_produced'].min()}  "
          f"max:{actual['units_produced'].max()}  "
          f"mean:{actual['units_produced'].mean():.1f}")
    print(f"  Sample:\n{actual.head(3).to_string(index=False)}\n")

    print("=" * 55)
    print("PRODUCTION PLAN — DATA INSPECTION (RAW, before cleaning)")
    print("=" * 55)
    print(f"  Shape      : {plan.shape}")
    print(f"  Columns    : {plan.columns.tolist()}")
    print(f"  Dtypes     : {plan.dtypes.to_dict()}")
    print(f"  Nulls      : {plan.isnull().sum().to_dict()}")
    print(f"  Duplicates : {plan.duplicated().sum()}")
    print(f"  Date range : {plan['plan_date'].min()} → {plan['plan_date'].max()} (RAW)")
    print(f"  Plants     : {sorted(plan['plant'].unique())}")

    raw_skus = sorted(plan['sku'].unique())
    print(f"  SKUs (raw) : {raw_skus}")
    print(f"  planned_units — min:{plan['planned_units'].min()}  "
          f"max:{plan['planned_units'].max()}  "
          f"nulls:{plan['planned_units'].isnull().sum()}")

    neg_rows = plan[plan['planned_units'] < 0]
    if len(neg_rows):
        print(f"\n  ⚠ NEGATIVE planned_units ({len(neg_rows)} rows):\n"
              f"{neg_rows.to_string(index=False)}")

    print(f"\n  Sample:\n{plan.head(5).to_string(index=False)}\n")

    return actual, plan


def create_tables():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    print("Tables created (fresh).")


def load_raw(db: Session, actual: pd.DataFrame, plan: pd.DataFrame):
    """Insert raw rows exactly as read from CSV — no transformation."""
    raw_actual_rows = [
        RawActual(
            date=str(row["date"]),
            plant_id=str(row["plant_id"]),
            product_code=str(row["product_code"]),
            units_produced=str(row["units_produced"]),
        )
        for _, row in actual.iterrows()
    ]
    db.bulk_save_objects(raw_actual_rows)

    raw_plan_rows = [
        RawPlan(
            plan_date=str(row["plan_date"]),
            plant=str(row["plant"]),
            sku=str(row["sku"]),
            planned_units=str(row["planned_units"]),
        )
        for _, row in plan.iterrows()
    ]
    db.bulk_save_objects(raw_plan_rows)
    db.commit()
    print(f"Raw tables loaded: {len(raw_actual_rows)} actual rows, "
          f"{len(raw_plan_rows)} plan rows.")


def clean_and_load(db: Session, actual: pd.DataFrame, plan: pd.DataFrame):
    """
    Clean both DataFrames and load into clean_* tables.

    Cleaning steps applied:
      actual:
        - date: parse YYYY-MM-DD → datetime.date
        - strip whitespace from plant_id, product_code
        - drop nulls, drop units_produced < 0

      plan (messier — real-world quirks):
        - plan_date: parse BOTH 'YYYY-MM-DD' and 'DD/MM/YYYY' formats (dayfirst fallback)
        - sku: strip whitespace + uppercase → normalises 'fg-004 ', ' FG-001' → 'FG-004', 'FG-001'
        - planned_units: float → int (61.0 → 61)
        - drop nulls in planned_units
        - drop rows where planned_units ≤ 0 (negative values are data errors)
        - drop duplicates on (date, plant_id, product_code) — keep first

      Column mapping (plan → clean_plan):
        plan_date → date
        plant     → plant_id
        sku       → product_code
        planned_units stays as planned_units
    """
    print("\n── Cleaning actual_production ──────────────────────────")
    a = actual.copy()
    a["plant_id"]      = a["plant_id"].str.strip()
    a["product_code"]  = a["product_code"].str.strip()
    a["date"]          = pd.to_datetime(a["date"]).dt.date
    a["units_produced"] = pd.to_numeric(a["units_produced"], errors="coerce").astype("Int64")
    before = len(a)
    a = a.dropna(subset=["date", "plant_id", "product_code", "units_produced"])
    a = a[a["units_produced"] >= 0]
    print(f"  {before} → {len(a)} rows after cleaning (dropped {before - len(a)})")

    clean_actual_rows = [
        CleanActual(
            date=row["date"],
            plant_id=str(row["plant_id"]),
            product_code=str(row["product_code"]),
            units_produced=int(row["units_produced"]),
        )
        for _, row in a.iterrows()
    ]
    db.bulk_save_objects(clean_actual_rows)

    print("\n── Cleaning production_plan ────────────────────────────")
    p = plan.copy()

    # ① Normalise SKU: strip whitespace + uppercase
    p["sku"] = p["sku"].str.strip().str.upper()
    print(f"  SKUs after normalisation: {sorted(p['sku'].unique())}")

    # ② Parse mixed date formats (YYYY-MM-DD and DD/MM/YYYY)
    p["plan_date"] = pd.to_datetime(p["plan_date"], dayfirst=True, format="mixed").dt.date

    # ③ Convert planned_units: float → int (drops nulls gracefully)
    p["planned_units"] = pd.to_numeric(p["planned_units"], errors="coerce")

    before = len(p)
    # ④ Drop nulls
    null_count = p["planned_units"].isnull().sum()
    p = p.dropna(subset=["plan_date", "plant", "sku", "planned_units"])
    print(f"  Dropped {null_count} null planned_units rows")

    # ⑤ Drop negative/zero planned_units
    neg_count = (p["planned_units"] <= 0).sum()
    p = p[p["planned_units"] > 0]
    print(f"  Dropped {neg_count} non-positive planned_units rows")

    # ⑥ Rename columns to unified schema
    p = p.rename(columns={
        "plan_date":     "date",
        "plant":         "plant_id",
        "sku":           "product_code",
    })
    p["planned_units"] = p["planned_units"].astype(int)

    # ⑦ Dedup on (date, plant_id, product_code) — keep first occurrence
    dup_count = p.duplicated(subset=["date", "plant_id", "product_code"]).sum()
    p = p.drop_duplicates(subset=["date", "plant_id", "product_code"], keep="first")
    print(f"  Dropped {dup_count} duplicate (date, plant, sku) rows")

    print(f"  {before} → {len(p)} rows after all cleaning (dropped {before - len(p)})")

    clean_plan_rows = [
        CleanPlan(
            date=row["date"],
            plant_id=str(row["plant_id"]),
            product_code=str(row["product_code"]),
            planned_units=int(row["planned_units"]),
        )
        for _, row in p.iterrows()
    ]
    db.bulk_save_objects(clean_plan_rows)
    db.commit()
    print("\nClean tables populated.")

    return a, p


def detect_exceptions(db: Session, actual_df: pd.DataFrame, plan_df: pd.DataFrame):
    """
    Inner-join actuals and plan on (date, plant_id, product_code).
    Exception when: units_produced < 0.9 × planned_units
    """
    merged = pd.merge(
        actual_df[["date", "plant_id", "product_code", "units_produced"]],
        plan_df[["date", "plant_id", "product_code", "planned_units"]],
        on=["date", "plant_id", "product_code"],
        how="inner",
    )
    print(f"\n── Exception detection ─────────────────────────────────")
    print(f"  Joined rows: {len(merged)} "
          f"(actual={len(actual_df)}, plan={len(plan_df)})")
    unmatched = len(actual_df) - len(merged)
    if unmatched:
        print(f"  ⚠ {unmatched} actual rows had no matching plan row (excluded)")

    merged["deficit_pct"] = (
        (merged["planned_units"] - merged["units_produced"]) / merged["planned_units"]
    )

    exc = merged[merged["deficit_pct"] > (1 - DEFICIT_THRESHOLD)].copy()
    exc["severity"] = exc["deficit_pct"].apply(
        lambda d: "high" if d > (1 - HIGH_THRESHOLD) else "medium"
    )

    exception_rows = [
        Exception_(
            product_code=str(row["product_code"]),
            plant_id=str(row["plant_id"]),
            date=row["date"],
            planned_units=int(row["planned_units"]),
            units_produced=int(row["units_produced"]),
            deficit_pct=float(row["deficit_pct"]),
            severity=row["severity"],
            status="open",
        )
        for _, row in exc.iterrows()
    ]
    db.bulk_save_objects(exception_rows)
    db.commit()

    high_count = exc[exc["severity"] == "high"].shape[0]
    med_count  = exc[exc["severity"] == "medium"].shape[0]
    print(f"  Exceptions: {len(exception_rows)} total "
          f"({high_count} high, {med_count} medium)")


def main():
    print("Starting data ingestion pipeline…")
    actual, plan = inspect_data()
    create_tables()

    with Session(engine) as db:
        load_raw(db, actual, plan)
        clean_actual, clean_plan = clean_and_load(db, actual, plan)
        detect_exceptions(db, clean_actual, clean_plan)

    print("\n✓ Seed complete. Database ready.\n")


if __name__ == "__main__":
    main()
