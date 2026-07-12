/** api.js — thin fetch wrappers for the FastAPI backend */

const BASE = '/';   // Vite proxies /exceptions → localhost:8000

export async function fetchExceptions({ productCode, severity, status } = {}) {
  const params = new URLSearchParams();
  if (productCode) params.set('product_code', productCode);
  if (severity)    params.set('severity', severity);
  if (status)      params.set('status', status);
  const qs = params.toString() ? `?${params}` : '';
  const res = await fetch(`/exceptions${qs}`);
  if (!res.ok) throw new Error(`GET /exceptions failed: ${res.status}`);
  return res.json();
}

export async function fetchException(id) {
  const res = await fetch(`/exceptions/${id}`);
  if (!res.ok) throw new Error(`GET /exceptions/${id} failed: ${res.status}`);
  return res.json();
}

export async function patchException(id, status) {
  const res = await fetch(`/exceptions/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) throw new Error(`PATCH /exceptions/${id} failed: ${res.status}`);
  return res.json();
}

export async function fetchStats() {
  const res = await fetch('/stats');
  if (!res.ok) throw new Error(`GET /stats failed: ${res.status}`);
  return res.json();
}

export async function fetchProducts() {
  const res = await fetch('/products');
  if (!res.ok) throw new Error(`GET /products failed: ${res.status}`);
  return res.json();
}
