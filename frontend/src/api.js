const isNativeApp = typeof window !== 'undefined' && (window.Capacitor?.isNativePlatform?.() || (window.location.hostname === 'localhost' && window.location.port === ''));
const API_BASE = (import.meta.env.VITE_API_URL || (!isNativeApp && window.location.protocol.startsWith('http') ? window.location.origin : 'https://seeta-university-permits.onrender.com')).replace(/\/$/, '');
const CACHE_KEY = 'seeta_offline_cache_v1';
const QUEUE_KEY = 'seeta_offline_queue_v1';
const readCache = () => { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch { return {}; } };
const writeCache = (k, v) => { try { const c = readCache(); c[k] = v; localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch {} };
const queueMutation = (item) => { try { const q = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); q.push({ ...item, ts: Date.now() }); localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); } catch {} };
export async function flushOfflineQueue(token) { try { const q = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); if (!q.length) return; const rest = []; for (const item of q) { try { const r = await fetch(apiUrl(item.path), { method: item.method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: item.body }); if (!r.ok) rest.push(item); } catch { rest.push(item); } } localStorage.setItem(QUEUE_KEY, JSON.stringify(rest)); } catch {} }
export function apiUrl(path) { return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`; }
export function assetUrl(value) { if (!value) return ''; if (/^(data:|https?:|file:)/i.test(value)) return value; return apiUrl(value); }
function offlineFallback(path, options) {
  const c = readCache(); const method = (options.method || 'GET').toUpperCase();
  const body = options.body && typeof options.body === 'string' ? JSON.parse(options.body || '{}') : {};
  if (path.includes('/api/portal/login')) {
    const u = String(body.username || '').trim().toUpperCase(); const p = String(body.password || '');
    if (body.panel === 'ADMIN' && u === 'ADMIN' && p === 'admin@SU') return { token: 'offline-admin-token', role: 'ADMIN', name: 'System Administrator (Offline)' };
    if (body.panel === 'INVIGILATOR' && u === 'INVIGILATOR' && p === 'invigilator@SU') return { token: 'offline-invig-token', role: 'INVIGILATOR', name: 'Invigilator (Offline)' };
    const regList = c['/api/admin/registry']?.students || [];
    const st = regList.find(s => String(s.reg_no).toUpperCase() === u) || c['student_' + u]?.student;
    if (body.panel === 'STUDENT' && st) { writeCache('offline_active_reg', st.reg_no); return { token: 'offline-student-' + st.reg_no, role: 'STUDENT', name: st.full_name, reg_no: st.reg_no }; }
    throw new Error('Offline mode: connect once to sync student records, or check credentials.');
  }
  if (path.includes('/api/student/me')) {
    const activeReg = c['offline_active_reg'];
    if (activeReg && c['student_' + activeReg]) return c['student_' + activeReg];
    const reg = c['/api/admin/registry'] || {}; const st = (reg.students || []).find(s => s.reg_no === activeReg) || (reg.students || [])[0];
    if (st) return { student: st, papers: (reg.papers || []).filter(p => p.reg_no === st.reg_no) };
  }
  if (path.includes('/api/invigilator/verify')) {
    const qr = String(body.qrToken || '').trim().toUpperCase();
    const reg = c['/api/admin/registry'] || {}; const st = (reg.students || []).find(s => String(s.reg_no).toUpperCase() === qr);
    queueMutation({ path, method, body: JSON.stringify(body) });
    if (!st) return { valid: false, message: 'OFFLINE SCAN: Student ' + qr + ' not in local cache.' };
    const ok = st.permit_status === 1 || st.permit_status === 2;
    return { valid: ok, message: ok ? 'OFFLINE VERIFIED: ' + st.full_name + ' (' + st.reg_no + ') CLEARED' : 'OFFLINE BLOCKED: ' + st.full_name + ' NOT ELIGIBLE', student: st, papers: (reg.papers || []).filter(p => p.reg_no === st.reg_no) };
  }
  if (method === 'GET') {
    if (c[path]) return c[path];
    if (path.includes('/api/public/catalog') && c['/api/admin/registry']) { const r = c['/api/admin/registry']; return { faculties: r.faculties || [], lecturers: r.lecturers || [], invigilators: r.invigilators || [], modules: r.modules || [], students: r.students || [] }; }
    if (path.includes('/api/reports/summary')) { const sts = c['/api/admin/registry']?.students || []; return { totalStudents: sts.length, eligible: sts.filter(s => s.permit_status === 1).length, overrides: sts.filter(s => s.permit_status === 2).length, suspended: sts.filter(s => s.permit_status === 0).length, logs: [] }; }
  } else {
    queueMutation({ path, method, body: typeof options.body === 'string' ? options.body : '{}' });
    return { message: 'Saved offline  |  will auto-sync when internet reconnects.' };
  }
  return c['/api/admin/registry'] || { faculties: [], lecturers: [], invigilators: [], modules: [], students: [], papers: [], reports: [] };
}
export async function apiRequest(path, { token, ...options } = {}) {
  const headers = new Headers(options.headers || {});
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const method = (options.method || 'GET').toUpperCase();
  try {
    const ctrl = new AbortController(); const tid = setTimeout(() => ctrl.abort(), 25000); const response = await fetch(apiUrl(path), { ...options, headers, signal: ctrl.signal }).finally(() => clearTimeout(tid));
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) { if (response.status >= 500) return offlineFallback(path, options); throw new Error(payload.error || `Server returned ${response.status}.`); }
    if (method === 'GET') writeCache(path, payload);
    if (path.includes('/api/student/me') && payload.student) { writeCache('student_' + String(payload.student.reg_no).toUpperCase(), payload); writeCache('offline_active_reg', String(payload.student.reg_no).toUpperCase()); }
    if (path.includes('/api/portal/login') && payload.reg_no) writeCache('offline_active_reg', String(payload.reg_no).toUpperCase());
    if (token && !String(token).startsWith('offline-')) flushOfflineQueue(token);
    return payload;
  } catch (err) {
    if (!navigator.onLine || err.name === 'AbortError' || err instanceof TypeError || /Failed to fetch|NetworkError|Load failed|abort/i.test(err.message)) {
      return offlineFallback(path, options);
    }
    throw err;
  }
}