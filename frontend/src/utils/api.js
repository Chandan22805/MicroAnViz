// In production (Vercel), set VITE_API_URL to your Railway backend URL
// e.g. https://your-app.railway.app
// In dev, Vite's proxy handles /api -> localhost:3001
const BASE = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL}/api`
  : '/api';

const req = async (method, path, body) => {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' },
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${BASE}${path}`, opts);
  const json = await res.json();
  if (!json.success) throw new Error(json.error || 'Request failed');
  return json.data;
};

export const api = {
  health: () => fetch(`${BASE}/health`).then(r => r.json()),
  getGraph: () => req('GET', '/services/graph'),
  getServices: () => req('GET', '/services'),
  getService: id => req('GET', `/services/${id}`),
  createService: data => req('POST', '/services', data),
  updateService: (id, data) => req('PUT', `/services/${id}`, data),
  deleteService: id => req('DELETE', `/services/${id}`),
  addDependency: (id, data) => req('POST', `/services/${id}/dependencies`, data),
  removeDependency: (id, targetId) => req('DELETE', `/services/${id}/dependencies/${targetId}`),
  getCriticalPath: id => req('GET', `/services/${id}/critical-path`),
  detectCircular: () => req('GET', '/services/analyze/circular'),
  seedDemo: () => req('POST', '/services/seed/demo'),
};
