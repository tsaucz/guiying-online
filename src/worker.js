// Cloudflare Worker：每個房間一個 Durable Object，秘密只存在那裡面。網頁與圖片由 public/ 靜態提供。
import { DurableObject } from 'cloudflare:workers';
import { Room } from './room.js';
import { roomApi, readBody, json } from './server-core.js';
const KEEP = 24 * 3600 * 1000; // 房間閒置一天後刪除
export class GameRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => { const d = await ctx.storage.get('d'); if (d) this.room = this.make(d); });
  }
  make(d) { return new Room({ ...d, master: this.env.MASTER_PIN, save: x => { this.ctx.storage.put('d', structuredClone(x)); this.ctx.storage.setAlarm(Date.now() + KEEP); } }); }
  async fetch(req) {
    const op = new URL(req.url).pathname.split('/')[3]; let b; try { b = await readBody(req); } catch { return json({ error: '資料不對' }, 400); }
    if (op === 'create') { if (this.room) return json({ taken: true }, 409); this.room = this.make({}); const r = await roomApi(this.room, 'join', b); if (!r.ok) this.room = null; return r; }
    if (!this.room) return op === 'poll' ? json({ gone: true }) : json({ error: '找不到這個房間，檢查房號' }, 404);
    return roomApi(this.room, op, b);
  }
  async alarm() { this.room?.stop(); this.room = null; await this.ctx.storage.deleteAll(); }
}
export default {
  async fetch(req, env) {
    const u = new URL(req.url), m = u.pathname.match(/^\/api\/(\d{5})\/(join|act|poll|peek)$/), go = (code, op, body) => env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(`https://room/api/${code}/${op}`, { method: 'POST', body });
    if (req.method === 'POST' && u.pathname === '/api/create') {
      const body = await req.text();
      for (let i = 0; i < 6; i++) { const code = String(10000 + crypto.getRandomValues(new Uint32Array(1))[0] % 90000), r = await go(code, 'create', body); if (r.status === 409) continue; const j = await r.json(); return json(r.ok ? { ...j, code } : j, r.status); }
      return json({ error: '現在房間太多，等一下再試' }, 503);
    }
    if (req.method === 'POST' && m) return go(m[1], m[2], await req.text());
    return json({ error: '找不到' }, 404);
  },
};
