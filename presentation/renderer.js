// renderer.js — Renders each slide type from SLIDES data
// Called by main.js after the DOM is ready

function renderTitle(s) {
  return `
    <div class="slide-title">
      <div class="logo">${s.logo}</div>
      <h1>${s.title[0]}<span>${s.title[1]}</span></h1>
      <p>${s.subtitle}</p>
      <div class="tags">${s.tags.map(t => `<span class="tag">${t}</span>`).join('')}</div>
    </div>`;
}

function renderCards(s) {
  return `
    <div class="slide-header">
      <div class="eyebrow">${s.eyebrow}</div>
      <h2>${s.heading}</h2>
    </div>
    <div class="cards cols-${s.columns}">
      ${s.cards.map(c => `
        <div class="card">
          <div class="card-icon">${c.icon}</div>
          <h3>${c.title}</h3>
          <p>${c.body.replace(/\n/g, '<br>')}</p>
        </div>`).join('')}
    </div>`;
}

function renderFlow(s) {
  const flowHTML = s.flow.map((f, i) => `
    ${i > 0 ? '<span class="flow-arrow">→</span>' : ''}
    <div class="flow-box">
      <div class="fb-icon">${f.icon}</div>
      <div class="fb-label">${f.label}</div>
      <div class="fb-sub">${f.sub}</div>
    </div>`).join('');

  return `
    <div class="slide-header">
      <div class="eyebrow">${s.eyebrow}</div>
      <h2>${s.heading}</h2>
    </div>
    <div class="flow">${flowHTML}</div>
    <div class="cards cols-3" style="margin-top:16px">
      <div class="card"><div class="card-icon">📄</div><h3>Two CSVs — Different Schemas</h3><p>actual_production: date, plant_id, product_code, units_produced<br>production_plan: plan_date, plant, sku, planned_units</p></div>
      <div class="card"><div class="card-icon">🧹</div><h3>Raw → Clean → Exceptions</h3><p>Raw tables preserve originals as strings. Clean tables cast types and rename columns. Exceptions are materialised rows.</p></div>
      <div class="card"><div class="card-icon">🔄</div><h3>Status Lifecycle</h3><p>open → acknowledged → resolved<br>PATCH endpoint persists each transition to SQLite immediately.</p></div>
    </div>
    <p style="text-align:center;font-size:0.75rem;color:var(--muted);margin-top:16px">${s.note}</p>`;
}

function renderSchema(s) {
  return `
    <div class="slide-header">
      <div class="eyebrow">${s.eyebrow}</div>
      <h2>${s.heading}</h2>
    </div>
    <div class="schema-grid">
      ${s.schemas.map(sc => `
        <div class="schema-box">
          <h4>${sc.title}</h4>
          ${sc.rows.map(r => `
            <div class="schema-row">
              <span class="schema-col">${r.col}</span>
              <span class="schema-type">${r.type}</span>
              ${r.note ? `<span class="schema-note">${r.note}</span>` : ''}
            </div>`).join('')}
        </div>`).join('')}
    </div>
    <div style="margin-top:16px;padding:12px 16px;background:var(--raised);border:1px solid var(--border);border-radius:8px;font-size:0.75rem;color:var(--muted)">
      <strong style="color:var(--text)">Column mapping applied in seed.py:</strong>
      &nbsp; plan_date → date &nbsp;·&nbsp; plant → plant_id &nbsp;·&nbsp; sku → product_code &nbsp;·&nbsp; planned_units unchanged
    </div>`;
}

function renderDataIssues(s) {
  return `
    <div class="slide-header">
      <div class="eyebrow">${s.eyebrow}</div>
      <h2>${s.heading}</h2>
    </div>
    <table class="data-table">
      <thead>
        <tr><th>Issue</th><th>Detail</th><th>Fix Applied</th></tr>
      </thead>
      <tbody>
        ${s.issues.map(r => `
          <tr>
            <td><span class="badge ${r.badge}">${r.issue}</span></td>
            <td>${r.detail}</td>
            <td style="font-family:monospace;font-size:0.72rem;color:var(--green)">${r.fix}</td>
          </tr>`).join('')}
      </tbody>
    </table>
    <div style="margin-top:16px;padding:12px 16px;background:var(--raised);border:1px solid var(--border);border-radius:8px;font-size:0.78rem;color:var(--muted)">
      📊 <strong style="color:var(--text)">Result:</strong> ${s.result}
    </div>`;
}

function renderAPI(s) {
  const methodColor = { GET: '#60a5fa', PATCH: '#a78bfa', POST: '#4ade80' };
  return `
    <div class="slide-header">
      <div class="eyebrow">${s.eyebrow}</div>
      <h2>${s.heading}</h2>
    </div>
    <table class="data-table">
      <thead><tr><th>Method</th><th>Path</th><th>Description</th></tr></thead>
      <tbody>
        ${s.endpoints.map(e => `
          <tr>
            <td><span class="badge ok" style="background:${methodColor[e.method]}22;color:${methodColor[e.method]};border-color:${methodColor[e.method]}55">${e.method}</span></td>
            <td style="font-family:monospace;font-size:0.78rem;color:var(--text)">${e.path}</td>
            <td>${e.desc}</td>
          </tr>`).join('')}
      </tbody>
    </table>
    <div style="display:flex;gap:12px;margin-top:16px">
      <div class="card" style="flex:1"><div class="card-icon">🔒</div><h3>Validation</h3><p>PATCH returns 422 for invalid status values. GET returns 404 for unknown IDs.</p></div>
      <div class="card" style="flex:1"><div class="card-icon">📖</div><h3>Auto Docs</h3><p>FastAPI generates Swagger UI at /docs — full interactive API explorer out of the box.</p></div>
      <div class="card" style="flex:1"><div class="card-icon">🌐</div><h3>CORS</h3><p>CORSMiddleware configured for dev. Vite proxy forwards /exceptions → :8000 without headers.</p></div>
    </div>`;
}

function renderScreenshot(s) {
  return `
    <div class="slide-header">
      <div class="eyebrow">${s.eyebrow}</div>
      <h2>${s.heading}</h2>
    </div>
    <div class="screenshot-wrap">
      <img src="${s.img}" alt="${s.heading}" />
      <div class="screenshot-caption">
        ${s.pills.map(p => `<div class="cap-pill"><strong>${p.label}</strong>${p.value}</div>`).join('')}
      </div>
    </div>`;
}

function renderEnd(s) {
  return `
    <div class="slide-end">
      <div style="font-size:3rem;margin-bottom:16px">⚡</div>
      <h2>${s.heading}</h2>
      <p>${s.sub}</p>
      <div class="stat-row" style="margin-top:28px;justify-content:center">
        ${s.stats.map(st => `
          <div class="stat-box">
            <div class="sv ${st.cls}">${st.value}</div>
            <div class="sl">${st.label}</div>
          </div>`).join('')}
      </div>
      <div class="links">
        ${s.links.map(l => `<a class="link-pill" href="${l.href}" target="_blank">${l.label}</a>`).join('')}
      </div>
    </div>`;
}

window.renderSlide = function(s) {
  const renderers = {
    title: renderTitle,
    cards: renderCards,
    flow: renderFlow,
    schema: renderSchema,
    'data-issues': renderDataIssues,
    api: renderAPI,
    screenshot: renderScreenshot,
    end: renderEnd,
  };
  return renderers[s.type]?.(s) ?? `<p>Unknown slide type: ${s.type}</p>`;
};
