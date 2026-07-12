// slides-data.js — All slide definitions as data objects
// type: 'title' | 'cards' | 'screenshot' | 'flow' | 'schema' | 'data-issues' | 'two-col' | 'end'

window.SLIDES = [
  // 1. Title
  {
    type: 'title',
    logo: '⚡',
    title: ['Mini ', 'Exception Inbox'],
    subtitle: 'Ingesting messy factory CSVs, detecting plan-vs-actual deficits, and surfacing them in an operator inbox backed by a REST API.',
    tags: ['FastAPI · Python', 'SQLite · SQLAlchemy', 'React · Vite', 'Real Kaggle Data'],
  },

  // 2. Problem
  {
    type: 'cards',
    eyebrow: 'Context',
    heading: 'What Problem Are We Solving?',
    columns: 3,
    cards: [
      { icon: '🏭', title: 'Production Gaps', body: 'Every day, factories produce less than planned. These gaps — if untracked — become delivery failures.' },
      { icon: '📋', title: '500 Alerts/Day', body: 'Raw dashboards overwhelm planners. They need a prioritised inbox of only what matters.' },
      { icon: '⚡', title: 'Act Without Leaving', body: 'Acknowledge or resolve an exception directly in the UI — no ERP login required.' },
    ],
  },

  // 3. Architecture flow
  {
    type: 'flow',
    eyebrow: 'Architecture',
    heading: 'System Pipeline — End to End',
    flow: [
      { icon: '📄', label: 'CSVs', sub: 'raw data' },
      { icon: '🔧', label: 'seed.py', sub: 'ingest + clean' },
      { icon: '🗄️', label: 'SQLite', sub: '5 tables' },
      { icon: '🚀', label: 'FastAPI', sub: 'REST API' },
      { icon: '⚛️', label: 'React', sub: 'Inbox UI' },
    ],
    note: 'One-command startup via start.sh · API auto-docs at /docs',
  },

  // 4. DB Schema
  {
    type: 'schema',
    eyebrow: 'Database',
    heading: 'Schema — 5 Tables, Clear Separation',
    schemas: [
      {
        title: 'raw_actual (1,080 rows)',
        rows: [
          { col: 'date', type: 'TEXT', note: 'original string' },
          { col: 'plant_id', type: 'TEXT', note: '' },
          { col: 'product_code', type: 'TEXT', note: '' },
          { col: 'units_produced', type: 'TEXT', note: 'preserved as-is' },
        ],
      },
      {
        title: 'raw_plan (1,085 rows)',
        rows: [
          { col: 'plan_date', type: 'TEXT', note: 'original col name' },
          { col: 'plant', type: 'TEXT', note: '' },
          { col: 'sku', type: 'TEXT', note: 'original col name' },
          { col: 'planned_units', type: 'TEXT', note: 'float as string' },
        ],
      },
      {
        title: 'clean_actual (1,080 rows)',
        rows: [
          { col: 'date', type: 'DATE', note: 'typed' },
          { col: 'plant_id', type: 'TEXT', note: 'stripped' },
          { col: 'product_code', type: 'TEXT', note: 'stripped' },
          { col: 'units_produced', type: 'INTEGER', note: '' },
        ],
      },
      {
        title: 'exceptions (269 rows)',
        rows: [
          { col: 'product_code', type: 'TEXT', note: 'indexed' },
          { col: 'deficit_pct', type: 'FLOAT', note: '0–1' },
          { col: 'severity', type: 'TEXT', note: 'high | medium' },
          { col: 'status', type: 'TEXT', note: 'open | ack | resolved' },
        ],
      },
    ],
  },

  // 5. Data quirks
  {
    type: 'data-issues',
    eyebrow: 'Data Handling',
    heading: 'What Was Found in production_plan.csv',
    issues: [
      { issue: 'Mixed date formats', detail: 'Some rows DD/MM/YYYY, others YYYY-MM-DD', fix: 'pd.to_datetime(dayfirst=True, format="mixed")', badge: 'bad' },
      { issue: 'Dirty SKU values', detail: '" FG-001", "fg-004 ", "fg-007" — 30 variants', fix: '.str.strip().str.upper()', badge: 'bad' },
      { issue: 'Float planned_units', detail: '61.0, 43.0 — stored as float64', fix: 'Cast to int after nulls removed', badge: 'bad' },
      { issue: 'Null planned_units', detail: '2 rows with NaN', fix: 'dropna() before cast', badge: 'bad' },
      { issue: 'Negative values', detail: '-9, -15, -16 — physically impossible', fix: 'Filter: planned_units > 0', badge: 'bad' },
      { issue: '13 duplicate rows', detail: 'Exact duplicates on (date, plant, sku)', fix: 'drop_duplicates(keep="first")', badge: 'bad' },
    ],
    result: '1,085 raw rows → 1,064 clean rows → 757 joined → 269 exceptions',
  },

  // 6. Exception logic
  {
    type: 'cards',
    eyebrow: 'Exception Detection',
    heading: 'How Exceptions Are Detected',
    columns: 3,
    cards: [
      { icon: '🔗', title: 'Inner Join', body: 'Merge clean_actual + clean_plan on (date, plant_id, product_code). 323 actual rows had no plan — excluded.' },
      { icon: '📐', title: 'Threshold Rule', body: 'Exception if:\nunits_produced < 0.9 × planned_units\n\ndeficit_pct = (plan − actual) / plan' },
      { icon: '🎯', title: 'Severity Split', body: 'HIGH: actual < 70% of plan\nMEDIUM: 70–90% of plan\n\nMaterialised as DB rows with status tracking.' },
    ],
  },

  // 7. API
  {
    type: 'api',
    eyebrow: 'Backend — FastAPI',
    heading: 'REST Endpoints',
    endpoints: [
      { method: 'GET', path: '/exceptions', desc: 'List all, filterable by product_code, severity, status. Sorted date desc, worst deficit first within day.' },
      { method: 'GET', path: '/exceptions/{id}', desc: 'Detail view: planned, actual, deficit_pct + last 7-day plan-vs-actual trend for that product.' },
      { method: 'PATCH', path: '/exceptions/{id}', desc: 'Set status → acknowledged | resolved. Persists to SQLite. Returns 422 for invalid values.' },
      { method: 'GET', path: '/products', desc: 'Distinct product codes with exceptions — powers the filter dropdown.' },
      { method: 'GET', path: '/stats', desc: 'Summary counts: total, high, medium, open, acknowledged, resolved.' },
    ],
  },

  // 8. Inbox UI screenshot
  {
    type: 'screenshot',
    eyebrow: 'Frontend — React',
    heading: 'Exception Inbox — Day-by-Day Timeline',
    img: '../ppt_assets/inbox_overview.png',
    pills: [
      { label: 'Exceptions', value: '269 total' },
      { label: 'Products', value: 'FG-001 to FG-012' },
      { label: 'Newest first', value: 'Mar 31, 2017' },
      { label: 'Collapsible', value: 'day groups' },
    ],
  },

  // 9. Detail panel screenshot
  {
    type: 'screenshot',
    eyebrow: 'Frontend — Detail Panel',
    heading: 'Click → Planned / Actual / Deficit + 7-Day Trend',
    img: '../ppt_assets/trend_chart.png',
    pills: [
      { label: 'Stat cards', value: 'Planned · Actual · Deficit' },
      { label: 'Bar chart', value: '7-day trend' },
      { label: 'Deficit rows', value: 'highlighted red' },
      { label: 'Table', value: 'full data below chart' },
    ],
  },

  // 10. Status update screenshot
  {
    type: 'screenshot',
    eyebrow: 'Frontend — Status Update',
    heading: 'Acknowledge / Resolve Without Page Reload',
    img: '../ppt_assets/acknowledged.png',
    pills: [
      { label: 'PATCH /exceptions/{id}', value: 'persists to DB' },
      { label: 'Badge updates', value: 'immediately' },
      { label: 'Trend preserved', value: 'no data loss' },
      { label: 'Header stats', value: 'refresh on update' },
    ],
  },

  // 11. Tradeoffs
  {
    type: 'cards',
    eyebrow: 'Key Decisions',
    heading: 'Tradeoffs Made',
    columns: 2,
    cards: [
      { icon: '🗄️', title: 'SQLite over Postgres', body: 'Zero infrastructure. Single file. Trivially portable. The scope does not need concurrent writes.' },
      { icon: '📦', title: 'Materialised Exceptions', body: 'Written as DB rows at ingest time — not computed on the fly. PATCH is a simple UPDATE, queries are fast.' },
      { icon: '🔀', title: 'Raw + Clean Tables', body: 'Raw tables preserve originals as strings. Clean tables apply typing + renaming separately. Original data always recoverable.' },
      { icon: '🔌', title: 'Vite Dev Proxy', body: 'Proxies /exceptions → localhost:8000. No env vars needed, no CORS config in dev.' },
    ],
  },

  // 12. What I'd change
  {
    type: 'cards',
    eyebrow: 'Reflection',
    heading: "What I'd Do Differently",
    columns: 3,
    cards: [
      { icon: '🐳', title: 'Docker Compose', body: 'True one-command reproducibility with Postgres instead of SQLite.' },
      { icon: '📄', title: 'Pagination', body: 'GET /exceptions needs limit/offset for large datasets.' },
      { icon: '🔔', title: 'WebSocket Push', body: 'Auto-refresh the inbox when new exceptions are detected — no manual reload.' },
      { icon: '🧪', title: 'Unit Tests', body: 'Test the deficit calculation logic and the PATCH state machine (open → ack → resolved).' },
      { icon: '🔄', title: 'Re-ingest API', body: 'POST /ingest to re-run the pipeline on demand without restarting.' },
      { icon: '📊', title: 'Richer Charts', body: 'Recharts or Nivo for interactive tooltips and zoom on the 7-day trend.' },
    ],
  },

  // 13. End
  {
    type: 'end',
    heading: 'Thank You',
    sub: 'Mini Exception Inbox — built with FastAPI · SQLite · React',
    links: [
      { label: '🌐 Live App', href: 'http://localhost:5173' },
      { label: '📖 API Docs', href: 'http://localhost:8000/docs' },
    ],
    stats: [
      { value: '269', label: 'Exceptions detected', cls: 'high' },
      { value: '21', label: 'High severity', cls: 'high' },
      { value: '757', label: 'Rows joined', cls: 'blue' },
      { value: '5', label: 'Data quirks fixed', cls: 'green' },
    ],
  },
];
