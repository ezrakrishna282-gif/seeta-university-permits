const isNativeApp = typeof window !== 'undefined' && (window.Capacitor?.isNativePlatform?.() || window.location.hostname === 'localhost' && window.location.port === '');
const API_BASE = (window.seetaConfig?.apiBase || import.meta.env.VITE_API_URL || (!isNativeApp && window.location.protocol.startsWith('http') ? window.location.origin : 'https://seeta-university-permits.onrender.com')).replace(/\/$/, '');

export function apiUrl(path) { return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`; }

export function assetUrl(value) { if (!value) return ''; if (/^(data:|https?:|file:)/i.test(value)) return value; return apiUrl(value); }

export async function apiRequest(path, { token, ...options } = {}) {
  const headers = new Headers(options.headers || {});
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) { headers.set('Content-Type', 'application/json'); }
  const response = await fetch(apiUrl(path), { ...options, headers });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Server returned ${response.status}.`);
  return payload;
}