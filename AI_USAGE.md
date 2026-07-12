# AI Usage — Mini Exception Inbox

## Tools Used

- **Antigravity (Claude Sonnet)** — primary tool for scaffolding backend and frontend code

---

## 5 Most Important Prompts (Verbatim)

### Prompt 1
> "Build a Mini Exception Inbox: ingest two CSVs into SQLite (keeping raw vs clean tables separate), detect plan-vs-actual deficit exceptions, serve them via FastAPI (GET /exceptions with filtering + sorting, GET /exceptions/{id} with 7-day trend, PATCH /exceptions/{id} for status), and build a React inbox UI with day-by-day grouping, collapsible groups, severity badges, a detail panel with chart, and status update buttons."

**What came back:** Full scaffolding of `database.py`, `models.py`, `seed.py`, `main.py`, and `App.jsx` with all the required endpoints and UI components.

---

### Prompt 2
> "The seed.py needs to separately handle raw ingest (strings, original column names) and clean ingest (typed, renamed columns). The plan CSV has columns prod_date, line_id, sku, planned_qty — map them to date, store, item, planned_units. Drop rows with nulls or negative values before writing to clean tables."

**What came back:** Correct `RawPlan` ORM model keeping original column names, `CleanPlan` with renamed columns, and `clean_and_load()` function using `pd.rename()` followed by type coercion and null/negative filtering.

---

### Prompt 3
> "The exceptions table must track status (open/acknowledged/resolved). The PATCH endpoint should only allow 'acknowledged' or 'resolved' values and return 422 for anything else. Make status updates persist to SQLite."

**What came back:** `ALLOWED_STATUSES` set, 422 guard, and `db.commit()` + `db.refresh()` after the UPDATE. Also added `onupdate=func.now()` to `updated_at` in the model.

---

### Prompt 4
> "Build the React inbox as a day-by-day timeline: group exceptions by date (newest first), each day is a collapsible section showing worst deficit first. Clicking an exception loads a detail panel with planned/actual/deficit stats and a 7-day bar chart. Status buttons (Acknowledge / Resolve) update without a full reload."

**What came back:** `groupByDate()` utility, `DayGroup` component with `useState(open)`, `ExceptionRow` with selection highlight, `DetailPanel` with `useEffect` on `excId`, `TrendChart` with CSS bar groups, and `patchException()` updating both the detail state and the inbox list in place.

---

### Prompt 5
> "Add a /stats endpoint returning total, high, medium, open, acknowledged, resolved counts. Show those in the header as pill badges. Also add a /products endpoint for the product filter dropdown."

**What came back:** `/stats` and `/products` routes using `func.count()` and `.distinct()`, `Header` component consuming the stats, and `fetchProducts()` + `fetchStats()` in `api.js`.

---

## Case Where the AI Was Wrong

**Issue:** The initial `seed.py` used `actual_df.rename(columns={"sales": "units_produced"})` *inside* `detect_exceptions()` and also passed `plan_df` with original column names — so the merge key `planned_units` didn't exist and the join silently produced zero rows.

**How I caught it:** After running seed the first time, `GET /exceptions` returned an empty list. I printed `merged.columns` and `merged.head()` and saw the merge had produced no rows. The column `planned_units` was being referenced but the plan DataFrame still had `planned_qty` at that point.

**Fix:** Renamed the plan columns in `clean_and_load()` before returning the cleaned DataFrame, and passed the already-renamed DataFrame into `detect_exceptions()`. Also added a print of `len(exc)` after filtering to confirm exceptions were actually being written.

---

## Rough AI vs Hand-Written Split

| Category | % AI-generated | Notes |
|----------|---------------|-------|
| Backend boilerplate (FastAPI, SQLAlchemy setup) | ~85% | Minor hand edits to CORS, route guards |
| seed.py logic | ~70% | Bug fix for column mismatch was manual |
| React components | ~80% | Hand-tuned CSS bar chart sizing |
| CSS design system | ~75% | Color palette + spacing hand-adjusted |
| Documentation (README, APPROACH, AI_USAGE) | ~60% | Structure AI, content hand-written |

**Overall: roughly 75% AI-generated, 25% hand-written/verified/fixed.**
