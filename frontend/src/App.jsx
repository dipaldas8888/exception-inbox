import { useState, useEffect, useCallback } from 'react'
import {
  fetchExceptions,
  fetchException,
  patchException,
  fetchStats,
  fetchProducts,
} from './api.js'

// ── Helpers ───────────────────────────────────────────────────────────────
function fmtDate(iso) {
  // iso = "2018-01-07"
  const d = new Date(iso + 'T00:00:00')
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
}

function fmtShortDate(iso) {
  const d = new Date(iso + 'T00:00:00')
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function groupByDate(exceptions) {
  // Returns [{date, items}] sorted newest first (already sorted from API)
  const map = new Map()
  for (const exc of exceptions) {
    if (!map.has(exc.date)) map.set(exc.date, [])
    map.get(exc.date).push(exc)
  }
  return Array.from(map.entries()).map(([date, items]) => ({ date, items }))
}

// ── SeverityBadge ─────────────────────────────────────────────────────────
function SeverityBadge({ severity }) {
  return (
    <span className={`exc-badge badge-${severity}`}>
      {severity === 'high' ? '🔴 High' : '🟠 Med'}
    </span>
  )
}

// ── StatusBadge ───────────────────────────────────────────────────────────
function StatusBadge({ status }) {
  const icons = { open: '●', acknowledged: '◑', resolved: '✓' }
  return (
    <span className={`exc-badge badge-${status}`}>
      {icons[status]} {status}
    </span>
  )
}

// ── ExceptionRow ──────────────────────────────────────────────────────────
function ExceptionRow({ exc, selected, onClick }) {
  const pct = (exc.deficit_pct * 100).toFixed(1)
  return (
    <div
      className={`exc-row ${selected ? 'selected' : ''}`}
      onClick={() => onClick(exc.id)}
      id={`exc-row-${exc.id}`}
    >
      <div className={`exc-severity-bar ${exc.severity}`} />
      <div className="exc-info">
        <div className="exc-product">{exc.product_code}</div>
        <div className="exc-meta">
          {exc.plant_id} &nbsp;·&nbsp; {exc.units_produced} / {exc.planned_units} units &nbsp;·&nbsp;
          <StatusBadge status={exc.status} />
        </div>
      </div>
      <div className={`exc-deficit ${exc.severity}`}>−{pct}%</div>
    </div>
  )
}

// ── DayGroup ──────────────────────────────────────────────────────────────
function DayGroup({ date, items, selectedId, onSelect }) {
  const [open, setOpen] = useState(true)
  const highCount = items.filter(e => e.severity === 'high').length

  return (
    <div className="day-group">
      <div className="day-header" onClick={() => setOpen(o => !o)}>
        <span className={`day-chevron ${open ? 'open' : ''}`}>▶</span>
        <span className="day-label">{fmtDate(date)}</span>
        {highCount > 0 && (
          <span className="exc-badge badge-high" style={{ fontSize: '0.6rem' }}>
            {highCount} high
          </span>
        )}
        <span className="day-count">{items.length}</span>
      </div>
      {open && items.map(exc => (
        <ExceptionRow
          key={exc.id}
          exc={exc}
          selected={exc.id === selectedId}
          onClick={onSelect}
        />
      ))}
    </div>
  )
}

// ── TrendChart ────────────────────────────────────────────────────────────
function TrendChart({ trend }) {
  if (!trend || trend.length === 0) return <p className="empty-state">No trend data.</p>

  const maxVal = Math.max(
    ...trend.map(t => Math.max(t.planned_units ?? 0, t.units_produced ?? 0)),
    1,
  )

  return (
    <div>
      <div className="trend-chart">
        {trend.map((t, i) => {
          const planH  = ((t.planned_units ?? 0) / maxVal) * 90
          const actH   = ((t.units_produced ?? 0) / maxVal) * 90
          const isDeficit = t.units_produced != null && t.planned_units != null &&
            t.units_produced < 0.9 * t.planned_units

          return (
            <div className="trend-bar-group" key={i}>
              <div className="bar-tooltip">
                {fmtShortDate(t.date)}<br />
                Plan: {t.planned_units ?? '–'}<br />
                Actual: {t.units_produced ?? '–'}
              </div>
              <div className="trend-bars">
                <div
                  className={`trend-bar plan`}
                  style={{ height: `${planH}px` }}
                />
                <div
                  className={`trend-bar ${isDeficit ? 'deficit-bar' : 'actual'}`}
                  style={{ height: `${actH}px` }}
                />
              </div>
              <div className="trend-date-label">{fmtShortDate(t.date).replace(' ', '\n')}</div>
            </div>
          )
        })}
      </div>
      <div className="trend-legend">
        <div className="legend-item"><div className="legend-dot plan" /> Planned</div>
        <div className="legend-item"><div className="legend-dot actual" /> Actual</div>
      </div>

      {/* Table */}
      <table className="trend-table" style={{ marginTop: '16px' }}>
        <thead>
          <tr>
            <th>Date</th>
            <th>Planned</th>
            <th>Actual</th>
            <th>Deficit %</th>
          </tr>
        </thead>
        <tbody>
          {trend.map((t, i) => {
            const def = t.planned_units && t.units_produced != null
              ? ((t.planned_units - t.units_produced) / t.planned_units * 100).toFixed(1)
              : null
            const isExc = t.units_produced != null && t.planned_units != null &&
              t.units_produced < 0.9 * t.planned_units
            return (
              <tr key={i} className={isExc ? 'is-exception' : ''}>
                <td>{fmtDate(t.date)}</td>
                <td>{t.planned_units ?? '–'}</td>
                <td style={{ color: isExc ? 'var(--high-text)' : 'inherit' }}>
                  {t.units_produced ?? '–'}
                </td>
                <td style={{ color: isExc ? 'var(--high-text)' : 'var(--text-muted)' }}>
                  {def !== null ? `−${def}%` : '–'}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// ── DetailPanel ───────────────────────────────────────────────────────────
function DetailPanel({ excId, onStatusChange }) {
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(false)
  const [patching, setPatching] = useState(false)

  useEffect(() => {
    if (!excId) { setDetail(null); return }
    setLoading(true)
    fetchException(excId)
      .then(setDetail)
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [excId])

  const handleStatus = useCallback(async (status) => {
    if (!detail) return
    setPatching(true)
    try {
      const updated = await patchException(detail.id, status)
      // PATCH response has no trend — merge only status into existing detail
      setDetail(prev => ({ ...prev, status: updated.status }))
      onStatusChange(updated)  // propagate to inbox list
    } catch (e) {
      console.error(e)
    } finally {
      setPatching(false)
    }
  }, [detail, onStatusChange])

  if (!excId) {
    return (
      <div className="detail-panel">
        <div className="detail-empty">
          <div className="detail-empty-icon">📋</div>
          <p>Select an exception from the inbox to see details</p>
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="detail-panel">
        <div className="loading-spinner"><div className="spinner" /> Loading…</div>
      </div>
    )
  }

  if (!detail) return null

  const defPct = (detail.deficit_pct * 100).toFixed(1)
  const isResolved = detail.status === 'resolved'

  return (
    <div className="detail-panel">
      <div className="detail-content">
        {/* Header */}
        <div className="detail-header">
          <div className="detail-title-block">
            <div className="detail-product">
            {detail.product_code} &nbsp;
            <SeverityBadge severity={detail.severity} />
          </div>
          <div className="detail-date">
            {fmtDate(detail.date)} &nbsp;·&nbsp; {detail.plant_id} &nbsp;·&nbsp; <StatusBadge status={detail.status} />
          </div>
          </div>
          <div className="detail-actions">
            <button
              id={`btn-ack-${detail.id}`}
              className="btn btn-ack"
              disabled={patching || detail.status !== 'open'}
              onClick={() => handleStatus('acknowledged')}
            >
              ◑ Acknowledge
            </button>
            <button
              id={`btn-resolve-${detail.id}`}
              className="btn btn-resolve"
              disabled={patching || isResolved}
              onClick={() => handleStatus('resolved')}
            >
              ✓ Resolve
            </button>
          </div>
        </div>

        {/* Stats cards */}
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-card-label">Planned Units</div>
            <div className="stat-card-value planned">{detail.planned_units}</div>
            <div className="stat-card-sub">Target for the day</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">Actual Units</div>
            <div className="stat-card-value actual">{detail.units_produced}</div>
            <div className="stat-card-sub">Actually produced</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">Deficit</div>
            <div className="stat-card-value deficit">−{defPct}%</div>
            <div className="stat-card-sub">{detail.planned_units - detail.units_produced} units short</div>
          </div>
        </div>

        {/* 7-day trend */}
        <div className="trend-section">
          <div className="section-title">7-Day Plan vs Actual Trend</div>
          <TrendChart trend={detail.trend} />
        </div>
      </div>
    </div>
  )
}

// ── Header ────────────────────────────────────────────────────────────────
function Header({ stats }) {
  return (
    <header className="header">
      <div className="header-brand">
        <div className="brand-icon">⚡</div>
        <div className="brand-name">Exception<span>Inbox</span></div>
      </div>
      {stats && (
        <div className="header-stats">
          <div className="stat-pill">
            <span className="stat-dot high" />
            {stats.high} High
          </div>
          <div className="stat-pill">
            <span className="stat-dot med" />
            {stats.medium} Medium
          </div>
          <div className="stat-pill">
            <span className="stat-dot open" />
            {stats.open} Open
          </div>
        </div>
      )}
    </header>
  )
}

// ── App ───────────────────────────────────────────────────────────────────
export default function App() {
  const [exceptions, setExceptions] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState(null)
  const [stats, setStats] = useState(null)
  const [products, setProducts] = useState([])

  // Filters
  const [filterProduct, setFilterProduct] = useState('')
  const [filterSeverity, setFilterSeverity] = useState('')
  const [filterStatus, setFilterStatus] = useState('')

  const loadExceptions = useCallback(() => {
    setLoading(true)
    fetchExceptions({
      productCode: filterProduct || undefined,
      severity: filterSeverity || undefined,
      status: filterStatus || undefined,
    })
      .then(setExceptions)
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [filterProduct, filterSeverity, filterStatus])

  useEffect(() => { loadExceptions() }, [loadExceptions])

  useEffect(() => {
    fetchStats().then(setStats).catch(console.error)
    fetchProducts().then(setProducts).catch(console.error)
  }, [])

  // When a status update happens in DetailPanel, patch that row in-place
  const handleStatusChange = useCallback((updated) => {
    setExceptions(prev =>
      prev.map(e => e.id === updated.id ? { ...e, status: updated.status } : e)
    )
    // Refresh stats
    fetchStats().then(setStats).catch(console.error)
  }, [])

  const groups = groupByDate(exceptions)

  return (
    <div className="layout">
      <Header stats={stats} />
      <div className="main-content">
        {/* Inbox */}
        <aside className="inbox">
          <div className="inbox-toolbar">
            <div className="inbox-title">
              {exceptions.length} exception{exceptions.length !== 1 ? 's' : ''}
              {(filterProduct || filterSeverity || filterStatus) ? ' (filtered)' : ''}
            </div>
            <div className="filter-row">
              <select
                id="filter-product"
                className="filter-select"
                value={filterProduct}
                onChange={e => { setFilterProduct(e.target.value); setSelectedId(null) }}
              >
                <option value="">All products</option>
                {products.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
              <select
                id="filter-severity"
                className="filter-select"
                value={filterSeverity}
                onChange={e => { setFilterSeverity(e.target.value); setSelectedId(null) }}
              >
                <option value="">All severity</option>
                <option value="high">🔴 High</option>
                <option value="medium">🟠 Medium</option>
              </select>
            </div>
            <div className="filter-row">
              <select
                id="filter-status"
                className="filter-select"
                value={filterStatus}
                onChange={e => { setFilterStatus(e.target.value); setSelectedId(null) }}
              >
                <option value="">All statuses</option>
                <option value="open">● Open</option>
                <option value="acknowledged">◑ Acknowledged</option>
                <option value="resolved">✓ Resolved</option>
              </select>
            </div>
          </div>

          <div className="inbox-list">
            {loading && (
              <div className="loading-spinner">
                <div className="spinner" /> Loading exceptions…
              </div>
            )}
            {!loading && groups.length === 0 && (
              <div className="empty-state">
                <div className="empty-icon">✅</div>
                <p>No exceptions match the current filters.</p>
              </div>
            )}
            {!loading && groups.map(({ date, items }) => (
              <DayGroup
                key={date}
                date={date}
                items={items}
                selectedId={selectedId}
                onSelect={id => setSelectedId(id === selectedId ? null : id)}
              />
            ))}
          </div>
        </aside>

        {/* Detail */}
        <DetailPanel
          excId={selectedId}
          onStatusChange={handleStatusChange}
        />
      </div>
    </div>
  )
}
