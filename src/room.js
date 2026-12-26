// 一個房間：身分驗證、電腦玩家排程、長輪詢。伺服器版與單機體驗版共用。
import { createGame, addPlayer, act, view, upgrade, RuleError } from './engine.js';
import { decide } from './bot.js';
export { RuleError };
const TRIES = 5, WAIT = 60000;
// 會透露身分的欄位。平常不傳給手機，輸入密碼後才由 peek 給
const HIDE = ['ghostRule', 'special', 'truth', 'liar', 'answer', 'awake', 'mates'];
const BOT_NAMES = ['阿宏', '小雯', '大寶', '阿芬', '志明', '小玉', '國棟', '美惠', '阿吉'];
export class Room {
  constructor({ state, tokens, pins, master, open = false, save = () => {}, delay = [700, 1900] } = {}) {
    this.s = state ? upgrade(state) : createGame(); this.tokens = tokens ?? {}; this.pins = pins ?? {}; this.open = open; this.master = /^\d{6,12}$/.test(master ?? '') ? master : null; this.save = save; this.delay = delay; this.waiters = new Set(); this.timers = new Map(); this.touched = Date.now();
    this.schedule();
  }
  dump() { return { state: this.s, tokens: this.tokens, pins: this.pins }; }
  who(token) { return typeof token === 'string' && Object.hasOwn(this.tokens, token) ? this.tokens[token] : null; }
  commit() { this.touched = Date.now(); this.save(this.dump()); const w = [...this.waiters]; this.waiters.clear(); w.forEach(f => f()); this.schedule(); }
  // 任何一步出錯就整個退回，不留半套狀態
  tx(fn) { const back = structuredClone(this.s); try { fn(); } catch (e) { this.s = back; throw e; } this.commit(); }
  join(name) {
    const id = crypto.randomUUID().slice(0, 13), token = crypto.randomUUID() + crypto.randomUUID();
    this.tx(() => { addPlayer(this.s, id, name); this.s.seq++; });
    const live = new Set(this.s.players.map(p => p.id)); for (const t in this.tokens) if (!live.has(this.tokens[t])) delete this.tokens[t]; for (const p in this.pins) if (!live.has(p)) delete this.pins[p];
    this.tokens[token] = id; this.save(this.dump()); return { token };
  }
  act(token, a) {
    const id = this.who(token); if (!id) throw new RuleError('你不在這個房間');
    if (a?.type === 'addBot') { if (id !== this.s.host) throw new RuleError('只有房主能這樣做');
      return this.tx(() => { const used = new Set(this.s.players.map(p => p.name)); addPlayer(this.s, crypto.randomUUID().slice(0, 13), BOT_NAMES.find(x => !used.has(x)), true); this.s.seq++; }); }
    this.tx(() => act(this.s, id, a ?? {}));
  }
  view(token) { const id = this.who(token); return id && this.s.players.some(p => p.id === id) ? this.safe(view(this.s, id), id) : { gone: true }; }
  safe(v, id) { delete v.self; if (v.d && v.phase !== 'end') { v.d = { ...v.d }; HIDE.forEach(k => delete v.d[k]); } v.pin = !!this.pins[id]; v.master = !!this.master; return v; }
  // 看身分牌：第一次設 4 位數密碼，之後每次都要輸入。萬用碼只存在伺服器設定裡；連續輸錯會鎖住，越錯越久
  peek(token, pin, next) {
    const id = this.who(token), raw = id && this.s.players.some(p => p.id === id) ? view(this.s, id) : null; if (!raw?.self) throw new RuleError('現在沒有身分牌可以看');
    const out = () => { const d = raw.d ?? {}; return { self: raw.self, answer: d.answer, target: d.target, mates: d.mates }; }; if (this.open) return out();
    const four = x => typeof x === 'string' && /^\d{4}$/.test(x), P = this.pins[id]; pin = String(pin ?? '').slice(0, 20);
    if (!P) { if (!four(pin)) throw new RuleError('密碼是 4 位數字'); this.pins[id] = { pin, bad: 0, until: 0 }; }
    else {
      const left = P.until - Date.now(); if (left > 0) throw new RuleError(`輸錯太多次，等 ${Math.ceil(left / 1000)} 秒再試`);
      if (pin !== P.pin && !(this.master && pin === this.master)) { P.bad++; const lock = P.bad % TRIES === 0; if (lock) P.until = Date.now() + Math.min(WAIT * 2 ** (P.bad / TRIES - 1), 15 * WAIT); this.save(this.dump()); throw new RuleError(lock ? '輸錯太多次，先等一下再試' : '密碼不對，再試一次'); }
      P.bad = 0; P.until = 0; if (next != null) { if (!four(next)) throw new RuleError('密碼是 4 位數字'); P.pin = next; }
    }
    this.save(this.dump()); return out();
  }
  // 沒有新消息就先等著，最多 wait 毫秒
  async poll(token, seq, wait = 20000) {
    if (seq === this.s.seq && this.who(token)) await new Promise(r => { const f = () => { clearTimeout(t); this.waiters.delete(f); r(); }, t = setTimeout(f, wait); this.waiters.add(f); });
    return this.view(token);
  }
  schedule() {
    for (const p of this.s.players) {
      if (!p.bot || this.timers.has(p.id) || !decide(view(this.s, p.id))) continue;
      const [a, b] = this.delay, slow = ['voted', 'result', 'escaped'].includes(this.s.phase) || this.s.d?.full ? 8 : this.s.phase === 'develop' ? 2.6 : 1;
      this.timers.set(p.id, setTimeout(() => {
        this.timers.delete(p.id); const q = this.s.players.find(x => x.id === p.id); if (!q?.bot) return;
        const m = decide(view(this.s, p.id)); if (!m) return;
        try { this.tx(() => act(this.s, p.id, m)); } catch (e) { console.error('bot', this.s.phase, m, e.message); }
      }, (a + Math.random() * (b - a)) * slow));
    }
  }
  stop() { this.timers.forEach(clearTimeout); this.timers.clear(); }
}
