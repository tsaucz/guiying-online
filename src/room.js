// 一個房間：身分驗證、身分牌密碼、長輪詢。
import { createGame, addPlayer, act, view, upgrade, look, TABLET, RuleError } from './engine.js';
export { RuleError };
const TRIES = 5, WAIT = 60000;
// 會透露身分的欄位。平常不傳給手機，輸入密碼後才由 peek 給
const HIDE = ['ghostRule', 'special', 'answer', 'truth', 'liar', 'awake', 'mates'];
export class Room {
  constructor({ state, tokens, pins, master, save = () => {} } = {}) {
    this.s = state ? upgrade(state) : createGame(); this.tokens = tokens ?? {}; this.pins = pins ?? {}; this.master = /^\d{4,12}$/.test(master ?? '') ? master : null; this.save = save; this.waiters = new Set(); this.touched = Date.now();
  }
  dump() { return { state: this.s, tokens: this.tokens, pins: this.pins }; }
  who(token) { return typeof token === 'string' && Object.hasOwn(this.tokens, token) ? this.tokens[token] : null; }
  commit() { this.touched = Date.now(); this.save(this.dump()); const w = [...this.waiters]; this.waiters.clear(); w.forEach(f => f()); }
  // 任何一步出錯就整個退回，不留半套狀態
  tx(fn) { const back = structuredClone(this.s); try { fn(); } catch (e) { this.s = back; throw e; } this.commit(); }
  join(name, table, by) {
    if (table && !this.s.host && !this.s.players.length) { const token = crypto.randomUUID() + crypto.randomUUID(); this.tx(() => { Object.assign(this.s, { table: true, host: TABLET }); this.s.seq++; }); this.tokens[token] = TABLET; this.save(this.dump()); return { token }; }
    if (this.s.one && this.who(by) !== TABLET) throw new RuleError('這一桌只用一台裝置玩，不用加入');
    const id = crypto.randomUUID().slice(0, 13), token = crypto.randomUUID() + crypto.randomUUID();
    this.tx(() => { addPlayer(this.s, id, name); this.s.seq++; });
    const live = new Set([TABLET, ...this.s.players.map(p => p.id)]); for (const t in this.tokens) if (!live.has(this.tokens[t])) delete this.tokens[t]; for (const p in this.pins) if (!live.has(p)) delete this.pins[p];
    this.tokens[token] = id; this.save(this.dump()); return { token, id };
  }
  act(token, a) {
    const id = this.who(token); if (!id) throw new RuleError('你不在這個房間');
    this.tx(() => act(this.s, id, a ?? {}));
  }
  view(token) { const id = this.who(token); return id && (id === TABLET || this.s.players.some(p => p.id === id)) ? this.safe(view(this.s, id), id) : { gone: true }; }
  safe(v, id) { delete v.self; if (v.d && v.phase !== 'end') { v.d = { ...v.d }; HIDE.forEach(k => delete v.d[k]); } v.pin = !!this.pins[id]; v.master = !!this.master; if (id === TABLET) v.pins = Object.keys(this.pins); return v; }
  // 看身分牌：第一次設 4 位數密碼，之後每次都要輸入。萬用碼只存在伺服器設定裡；連續輸錯會鎖住，越錯越久
  peek(token, pin, next) {
    const id = this.who(token), raw = id && this.s.players.some(p => p.id === id) ? view(this.s, id) : null; if (!raw?.self) throw new RuleError('現在沒有身分牌可以看');
    const out = () => { const d = raw.d ?? {}; return { self: raw.self, answer: d.answer, target: d.target, mates: d.mates }; };
    const four = x => typeof x === 'string' && /^\d{4}$/.test(x), P = this.pins[id]; pin = String(pin ?? '').slice(0, 20);
    if (!P) { if (!four(pin)) throw new RuleError('密碼是 4 位數字'); this.pins[id] = { pin, bad: 0, until: 0 }; }
    else {
      const left = P.until - Date.now(); if (left > 0) throw new RuleError(`輸錯太多次，等 ${Math.ceil(left / 1000)} 秒再試`);
      if (pin !== P.pin && !(this.master && pin === this.master)) { P.bad++; const lock = P.bad % TRIES === 0; if (lock) P.until = Date.now() + Math.min(WAIT * 2 ** (P.bad / TRIES - 1), 15 * WAIT); this.save(this.dump()); throw new RuleError(lock ? '輸錯太多次，先等一下再試' : '密碼不對，再試一次'); }
      P.bad = 0; P.until = 0; if (next != null) { if (!four(next)) throw new RuleError('密碼是 4 位數字'); P.pin = next; }
    }
    this.save(this.dump()); return out();
  }
  look(token) { return look(this.s, this.who(token)); }
  // 沒有新消息就先等著，最多 wait 毫秒
  async poll(token, seq, wait = 20000) {
    if (seq === this.s.seq && this.who(token)) await new Promise(r => { const f = () => { clearTimeout(t); this.waiters.delete(f); r(); }, t = setTimeout(f, wait); this.waiters.add(f); });
    return this.view(token);
  }
}
