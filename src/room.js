// 一個房間：身分驗證、電腦玩家排程、長輪詢。伺服器版與單機體驗版共用。
import { createGame, addPlayer, act, view, upgrade, RuleError } from './engine.js';
import { decide } from './bot.js';
export { RuleError };
const BOT_NAMES = ['阿宏', '小雯', '大寶', '阿芬', '志明', '小玉', '國棟', '美惠', '阿吉'];
export class Room {
  constructor({ state, tokens, save = () => {}, delay = [700, 1900] } = {}) {
    this.s = state ? upgrade(state) : createGame(); this.tokens = tokens ?? {}; this.save = save; this.delay = delay; this.waiters = new Set(); this.timers = new Map(); this.touched = Date.now();
    this.schedule();
  }
  dump() { return { state: this.s, tokens: this.tokens }; }
  who(token) { return typeof token === 'string' && Object.hasOwn(this.tokens, token) ? this.tokens[token] : null; }
  commit() { this.touched = Date.now(); this.save(this.dump()); const w = [...this.waiters]; this.waiters.clear(); w.forEach(f => f()); this.schedule(); }
  // 任何一步出錯就整個退回，不留半套狀態
  tx(fn) { const back = structuredClone(this.s); try { fn(); } catch (e) { this.s = back; throw e; } this.commit(); }
  join(name) {
    const id = crypto.randomUUID().slice(0, 13), token = crypto.randomUUID() + crypto.randomUUID();
    this.tx(() => { addPlayer(this.s, id, name); this.s.seq++; });
    const live = new Set(this.s.players.map(p => p.id)); for (const t in this.tokens) if (!live.has(this.tokens[t])) delete this.tokens[t];
    this.tokens[token] = id; this.save(this.dump()); return { token };
  }
  act(token, a) {
    const id = this.who(token); if (!id) throw new RuleError('你不在這個房間');
    if (a?.type === 'addBot') { if (id !== this.s.host) throw new RuleError('只有房主能這樣做');
      return this.tx(() => { const used = new Set(this.s.players.map(p => p.name)); addPlayer(this.s, crypto.randomUUID().slice(0, 13), BOT_NAMES.find(x => !used.has(x)), true); this.s.seq++; }); }
    this.tx(() => act(this.s, id, a ?? {}));
  }
  view(token) { const id = this.who(token); return id && this.s.players.some(p => p.id === id) ? view(this.s, id) : { gone: true }; }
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
