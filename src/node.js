// 在自己電腦跑的版本：node server.mjs，然後開 http://localhost:8787
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { Room } from './room.js'; import { roomApi, json, HEAD } from './server-core.js';
const PUB = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public'), rooms = new Map(), TYPE = { '.html': 'text/html; charset=utf-8', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
setInterval(() => rooms.forEach((r, k) => { if (Date.now() - r.touched > 864e5) rooms.delete(k); }), 6e5).unref();
http.createServer(async (q, s) => {
  const u = new URL(q.url, 'http://x'), send = async r => { s.writeHead(r.status, { ...HEAD, ...Object.fromEntries(r.headers) }); s.end(await r.text()); };
  if (q.method === 'POST') {
    let t = ''; for await (const c of q) { t += c; if (t.length > 20000) return q.destroy(); } let b; try { b = JSON.parse(t || '{}') ?? {}; } catch { return send(json({ error: '資料不對' }, 400)); }
    if (u.pathname === '/api/create') { let code; do code = String(10000 + crypto.getRandomValues(new Uint32Array(1))[0] % 90000); while (rooms.has(code)); const room = new Room({ master: process.env.MASTER_PIN }), r = await roomApi(room, 'join', b); if (!r.ok) return send(r); rooms.set(code, room); return send(json({ ...await r.json(), code })); }
    const m = u.pathname.match(/^\/api\/(\d{5})\/(join|act|poll|peek|look)$/), room = m && rooms.get(m[1]); if (!room) return send(m?.[2] === 'poll' ? json({ gone: true }) : json({ error: '找不到這個房間，檢查房號' }, 404)); return send(await roomApi(room, m[2], b));
  }
  const f = path.join(PUB, path.normalize(u.pathname === '/' ? '/index.html' : /^\/test(-frame)?$/.test(u.pathname) ? u.pathname + '.html' : decodeURIComponent(u.pathname))); if (!f.startsWith(PUB + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { ...HEAD, 'content-type': TYPE[path.extname(f)] ?? 'application/octet-stream', 'cache-control': /\.(jpg|webp)$/.test(f) ? 'max-age=86400' : 'no-cache' }); fs.createReadStream(f).pipe(s);
}).listen(process.env.PORT || 8787, () => console.log('鬼影實錄 http://localhost:' + (process.env.PORT || 8787)));
