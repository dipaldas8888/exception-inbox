# Mini Exception Inbox

> Detect plan-vs-actual production deficits, surface them in an operator inbox, and act on each one without leaving the UI.

## One-Command Startup

```bash
./start.sh
```

This script:
1. Installs Python dependencies (into the existing venv)
2. Seeds the database from the CSVs
3. Starts the FastAPI backend on **port 8000**
4. Installs Node dependencies and starts the React frontend on **port 5173**

Then open **http://localhost:5173** in your browser.

---

## Requirements

| Tool | Version tested |
|------|---------------|
| Python | 3.10 + |
| Node.js | 18 + |
| npm | 9 + |

The Python venv is already set up in `backend/venv/`. All packages (FastAPI, SQLAlchemy, pandas, uvicorn) are pre-installed.

---

## System Architecture Overview

```
┌──────────┐    ┌──────────────────────────┐    ┌──────────────┐    ┌──────────────┐
│  CSVs    │ →  │  seed.py (ingest + clean │ →  │  FastAPI     │ →  │  React       │
│ (raw)    │    │  + exception detection)  │    │  REST API    │    │  Inbox UI    │
└──────────┘    └──────────────────────────┘    └──────────────┘    └──────────────┘
                              │
                              ↓
                      ┌──────────────┐
                      │  SQLite DB   │
                      │  (exception_ │
                      │   inbox.db)  │
                      └──────────────┘
```

### Tech Stack

| Layer | Choice | Reason |
|-------|--------|--------|
| Database | SQLite | Zero setup, file-based, good enough for this scope |
| ORM | SQLAlchemy 2 | Type-safe queries, easy migrations path |
| Backend | FastAPI + Uvicorn | Python, async, auto OpenAPI docs at `/docs` |
| Data ingest | pandas | Fast CSV read, type coercion, join logic |
| Frontend | React 19 + Vite | Fast dev loop, no-build-step proxy |

### Database Schema

```
raw_actual     — raw CSV rows (strings, no transformation)
raw_plan       — raw CSV rows (original column names: prod_date, line_id, sku, planned_qty)
    ↓               ↓
clean_actual   — typed rows (date, store, item, units_produced)
clean_plan     — renamed + typed (date, store, item, planned_units)
    └──────────────────────────────────────────────┐
                                                   ↓
exceptions  (id, product_code, date, store, item,
             planned_units, units_produced,
             deficit_pct, severity, status,
             created_at, updated_at)
```

---

## API Reference

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/exceptions` | List all, filterable by `product_code`, `severity`, `status` |
| `GET` | `/exceptions/{id}` | Detail + 7-day trend |
| `PATCH` | `/exceptions/{id}` | Set `status` → `acknowledged` \| `resolved` |
| `GET` | `/products` | Distinct product codes |
| `GET` | `/stats` | Summary counts (total, high, medium, open, ack, resolved) |
| `GET` | `/docs` | FastAPI auto-generated Swagger UI |

---

## Project Structure

```
mini-exception/
├── data/
│   ├── actual_production.csv
│   └── production_plan.csv
├── backend/
│   ├── database.py      # SQLAlchemy engine + session
│   ├── models.py        # ORM table definitions
│   ├── seed.py          # CSV → DB ingest + exception detection
│   ├── main.py          # FastAPI app + routes
│   └── venv/            # Python virtual environment
├── frontend/
│   ├── src/
│   │   ├── main.jsx     # React entry
│   │   ├── App.jsx      # Full inbox UI
│   │   ├── api.js       # fetch wrappers
│   │   └── index.css    # design system
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── start.sh             # one-command launcher
├── APPROACH.md
├── AI_USAGE.md
└── README.md
```

---

## Key Design Decisions

- **SQLite over Postgres** — zero infrastructure, single file, trivially portable. The scope doesn't need concurrent writes.
- **Raw vs clean tables** — `raw_*` tables are written first as string-typed rows so the original CSV is always recoverable. `clean_*` tables apply type casting and column renaming separately.
- **Materialised exceptions** — exceptions are rows in a table, not a view or computed at request time. This means PATCH (status mutation) is a simple UPDATE, and queries are fast.
- **product_code format** — `S{store}-P{item}` gives a human-readable, unique key that's easy to filter on.
- **Vite dev proxy** — `vite.config.js` proxies `/exceptions`, `/products`, `/stats` to `localhost:8000` so the frontend never needs CORS headers in dev, and no env vars are required.
