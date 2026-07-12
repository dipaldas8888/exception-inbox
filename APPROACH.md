# Approach — Mini Exception Inbox

## What I Built

A three-layer system: a Python ingest pipeline that reads two CSVs with different schemas, detects plan-vs-actual deficits, and writes them as rows into SQLite; a FastAPI REST API that serves those rows with filtering and status mutation; and a React inbox UI where an operator clicks through exceptions day-by-day.

## Process Flow

```mermaid
graph LR
    A[actual_production.csv] --> B[seed.py: raw ingest]
    C[production_plan.csv]   --> B
    B --> D[raw_actual table]
    B --> E[raw_plan table]
    D --> F[clean_actual table]
    E --> G[clean_plan: rename cols + cast types]
    F --> H[pandas merge on date × store × item]
    G --> H
    H --> I{deficit_pct > 10%?}
    I -- yes --> J[exceptions table\nstatus=open]
    I -- no  --> K[skip]
    J --> L[FastAPI /exceptions]
    L --> M[React Inbox UI]
    M -- PATCH status --> L
    L -- UPDATE --> J
```

## Data Observations

- `actual_production.csv` columns: `date, store, item, sales`
- `production_plan.csv` columns: `prod_date, line_id, sku, planned_qty` (all different names)
- Plan values are systematically higher than actuals — especially on weekends (day 7 pattern) which are planned high but often under-delivered
- No nulls found in either dataset after inspection
- Column mapping: `prod_date→date`, `line_id→store`, `sku→item`, `planned_qty→planned_units`

## Thresholds Applied

| Condition | Classification |
|-----------|---------------|
| `actual < 0.90 × plan` | Exception (deficit) |
| `actual < 0.70 × plan` | High severity |
| `0.70 × plan ≤ actual < 0.90 × plan` | Medium severity |

## Tradeoffs

| Decision | Alternative | Why I chose this |
|----------|-------------|-----------------|
| SQLite | Postgres | Zero setup; single-file portability; scope doesn't need concurrent writes |
| Materialised exceptions table | Computed view | PATCH is a simple UPDATE; query is O(indexed rows) not a full scan |
| Vite dev proxy | Env-var base URL | No env vars needed; works out of the box |
| Bar chart (CSS/React) | Recharts/Chart.js | Zero extra dependencies; full control over styling |
| Raw + clean table split | Single table | Original data stays recoverable; cleaning logic is auditable |

## What I'd Do Differently

- Add a `docker-compose.yml` for true one-command reproducibility with Postgres
- Add pagination to `GET /exceptions` for large datasets
- Add WebSocket push so the inbox auto-refreshes when new exceptions are detected
- Implement a re-run of the exception detection pipeline on-demand via `POST /ingest`
- Add unit tests for the deficit calculation logic and the PATCH state machine
