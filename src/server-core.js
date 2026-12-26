// HTTP 介面，Node 與 Cloudflare 共用。getRoom(code, create) 由各平台提供。
import { RuleError } from './room.js';
export const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
export async function roomApi(room, op, b) {
  try {
    if (op === 'join') return json(room.join(b.name, b.table === true, b.by));
    if (op === 'act') { room.act(b.token, b.action); return json(room.view(b.token)); }
    if (op === 'peek') return json(room.peek(b.token, b.pin, b.next));
    if (op === 'look') return json(room.look(b.token));
    if (op === 'poll') return json(await room.poll(b.token, b.seq));
    return json({ error: '找不到' }, 404);
  } catch (e) { if (e instanceof RuleError) return json({ error: e.message }, 400); console.error(e); return json({ error: '伺服器出錯，再試一次' }, 500); }
}
export async function readBody(req) { const t = await req.text(); if (t.length > 20000) throw new Error('big'); const b = JSON.parse(t || '{}'); return b && typeof b === 'object' ? b : {}; }
export const HEAD = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'SAMEORIGIN' };
