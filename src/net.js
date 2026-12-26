// 跟伺服器說話。正式頁與測試頁共用
import qrcode from './qr.js';
export async function call(path, body, ms = 32000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: c.signal }); const j = await r.json(); if (!r.ok) throw new Error(j.error || '伺服器出錯，再試一次'); return j; }
  catch (e) { throw e.name === 'AbortError' || e instanceof TypeError ? new Error('連不上，再試一次') : e; } finally { clearTimeout(t); }
}
export const api = {
  create: (name, n, table) => call('/api/create', { name, table }), join: async (code, name, by) => ({ ...await call(`/api/${code}/join`, { name, by }), code }), act: (code, token, action) => call(`/api/${code}/act`, { token, action }, 12000), peek: (code, token, pin, next) => call(`/api/${code}/peek`, { token, pin, next }, 12000), look: (code, token) => call(`/api/${code}/look`, { token }, 8000), poll: (code, token, seq) => call(`/api/${code}/poll`, { token, seq }),
  qr: t => { const q = qrcode(0, 'M'); q.addData(t); q.make(); return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); },
};
export const img = n => `/img/${n.includes('.') ? n : n + '.jpg'}`;
