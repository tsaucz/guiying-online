// 遊戲規則引擎。純函式庫：不碰網路、不碰畫面。
// 秘密只存在 state；玩家只會拿到 view(state, id) 算出來的那一份。
import { TABLE, DEFAULT_ROLES, DEFAULT_RULES, STAR_ROUND, STAR_FROM, AMULET_ROUNDS, MAX_REJECT, WIN, CHARM_ROUNDS, CHARMS, PLACES, ROLES, eyeSteps, EYE_MS } from './config.js';

// 數位實體版：桌上那台裝置自己的代號。它是房主，不是玩家，看不到任何秘密
export const TABLET = '@table';
export class RuleError extends Error {}
const need = (ok, msg) => { if (!ok) throw new RuleError(msg); };
const rnd = n => { // 不偏的安全亂數
  const lim = Math.floor(2 ** 32 / n) * n, a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return a[0] % n;
};
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const cleanName = s => String(s ?? '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, 8);

export function createGame() {
  return { phase: 'lobby', seq: 0, players: [], host: null, rules: { ...DEFAULT_RULES }, roles: {}, sizes: {}, log: [], game: 0, feedback: [], times: [] };
}
const P = (s, id) => s.players.find(p => p.id === id);
const camp = p => ROLES[p.role].camp;
const isDead = p => camp(p) === 'D';
const awake = s => s.players.filter(p => isDead(p) && !ROLES[p.role].lone);
const nextOf = (s, id) => s.players[(s.players.findIndex(p => p.id === id) + 1) % s.players.length].id;
const say = (s, kind, data = {}) => s.log.push({ r: s.round ?? 0, kind, ...data });
const go = (s, phase, d = {}) => { s.times.push({ phase: s.phase, round: s.round ?? 0, t: Date.now() }); s.phase = phase; s.d = d; };
export const rolesFor = (s, n) => s.roles[n] ?? DEFAULT_ROLES[n];
const atLeast3 = s => s.rules.mode === 'polaroid' && s.rules.min3;
const sizeKey = (s, n) => `${n}${s.rules.mode}${atLeast3(s) ? 3 : ''}`;
export const sizesFor = (s, n) => s.sizes[sizeKey(s, n)] ?? TABLE[n]?.team.map(x => atLeast3(s) ? Math.max(3, x) : x);
const possessOn = s => s.rules.mode === 'polaroid' && s.rules.possess;
const big = s => s.players.length >= STAR_FROM;
const charmUser = s => s.charm.holder ?? s.leader; // 7 人以上由持有者用，5、6 人局由當回合隊長用
const charmTargets = s => s.players.map(p => p.id).filter(i => i === s.possessed || (i !== charmUser(s) && !s.charm.held.includes(i))); // 中邪的人一定選得到，拿符咒的人自己中邪也可以
const charmNow = s => s.charm && s.charm.left > 0 && !blocked(s) && (!big(s) || CHARM_ROUNDS.includes(s.round)) && charmTargets(s).length > 0;
const blocked = s => s.blackout === s.round;
const needOf = s => s.round === STAR_ROUND && s.players.length >= STAR_FROM && s.rules.guard === 'star' ? 2 : 1;
const counts = (s, c) => !c.special && (s.rules.oldCounts || c.round === s.round); // 這一張算不算這一場的結果
const ghostsOf = s => s.d.shown.filter(c => c.ghost === true && counts(s, c)).length;
const amuletOn = s => s.rules.guard === 'amulet' && s.players.length >= STAR_FROM;
const amuletNow = s => amuletOn(s) && !s.amuletUsed && !s.d.stop && AMULET_ROUNDS.includes(s.round) && ghostsOf(s) === 1;

export function rolesProblem(list, n, rules = DEFAULT_RULES) {
  const c = TABLE[n]; if (!c) return '需要 5 到 10 人才能開始';
  const l = list.filter(r => ROLES[r].camp === 'L').length, d = list.length - l;
  if (l !== c.live) return `活人要選 ${c.live} 個，現在 ${l} 個`;
  if (d !== c.dead) return `亡者要選 ${c.dead} 個，現在 ${d} 個`;
  for (const r in ROLES) if (ROLES[r].need && !list.includes(r)) return `一定要有${ROLES[r].name}`;
  for (const r of list) { const R = ROLES[r]; if (R.min > n) return `${R.name}要 ${R.min} 人以上才能放`; if (R.mode && (R.mode !== rules.mode || !rules.possess)) return `${R.name}只能放在有中邪的拍立得玩法`; }
  return '';
}

export function addPlayer(s, id, name) {
  name = cleanName(name); need(name, '請輸入名字');
  const open = s.players.find(p => p.open && p.name === name);
  if (open) { // 認領房主放開的座位（換手機時用）
    const old = open.id; open.open = false;
    renameId(s, old, id); say(s, 'claimed', { p: id });
    return;
  }
  need(s.phase === 'lobby', '這一局已經開始了。如果你換了手機，請房主放開你的座位，再用一樣的名字加入');
  need(s.players.length < 10, '房間滿了，最多 10 人');
  need(!s.players.some(p => p.name === name), '這個名字有人用了，換一個');
  s.players.push({ id, name });
  if (!s.host) s.host = id;
}
function renameId(s, from, to) {
  // id 是亂數長字串，整份狀態一起換掉
  const j = JSON.parse(JSON.stringify(s).split(JSON.stringify(from)).join(JSON.stringify(to)));
  Object.keys(s).forEach(k => delete s[k]); Object.assign(s, j);
}

function start(s) {
  const n = s.players.length, list = rolesFor(s, n), bad = rolesProblem(list, n, s.rules); need(!bad, bad);
  s.players = s.players.map(p => ({ id: p.id, name: p.name }));
  const deal = shuffle(list); s.players.forEach((p, i) => { p.role = deal[i]; });
  Object.assign(s, { game: s.game + 1, round: 0, reject: 0, results: [], log: [], times: [], history: [], used: {}, amuletUsed: false, blackout: null, possessed: null, winner: null, film: [], feedback: [], suspects: [], charmTruth: [], haunted: [], leader: s.players[rnd(n)].id });
  s.firstLeader = s.leader;
  const i = s.players.findIndex(p => p.id === s.leader);
  const first = s.players[(i + n - 1) % n].id;
  s.charm = s.rules.charm ? { left: big(s) ? CHARMS.big : CHARMS.small, holder: big(s) ? first : null, held: big(s) ? [first] : [] } : null;
  s.notes = {}; // 開局知道的事
  for (const p of s.players) {
    const R = ROLES[p.role], out = [];
    if (isDead(p) && !R.lone) out.push({ text: '你的亡者同伴', ids: awake(s).filter(q => q !== p).map(q => q.id) });
    if (isDead(p) && R.lone) out.push({ text: '你不知道其他亡者是誰，他們也不知道你。', ids: [] });
    if (p.role === '07') out.push({ text: '你看到的亡者', ids: s.players.filter(q => isDead(q) && q.role !== '20').map(q => q.id), hidden: list.includes('20') });
    if (p.role === '01') { const ids = shuffle(s.players.filter(q => q.role === '07' || q.role === '13').map(q => q.id)); out.push({ text: ids.length > 1 ? '其中一位是真的驅魔少女' : '驅魔少女是', ids }); }
    if (p.role === '02') out.push({ text: `首位隊長是${isDead(P(s, s.leader)) ? '亡者' : '活人'}`, ids: [s.leader] });
    s.notes[p.id] = out;
  }
  go(s, 'night', { ready: [] });
}

function newTeam(s) { go(s, 'team', {}); }
// 拍立得玩法：小隊人數永遠照人數表。隊長不在車上（自己不上或中邪），他的照片交給一名隊員代放，所以照片多一張
const subOn = s => s.rules.mode === 'polaroid';
const mustLead = s => subOn(s) && s.rules.leaderMust && s.possessed !== s.leader;
const keepOn = (s, sub) => subOn(s) && (s.rules.keep === 'always' || (s.rules.keep === 'out' && !!sub));
const teamSize = s => sizesFor(s, s.players.length)[s.round];

function depart(s, team, sub) {
  const slots = [...team, ...(sub ? [sub] : [])];
  s.team = team; s.sub = sub; go(s, 'shoot', { slots, photos: slots.map(() => null), special: {}, done: [] });
}
function ghostRule(s, p) {
  const g = ROLES[p.role].ghost ?? 'no';
  if (g === 'early') return s.round <= 2 ? 'can' : 'no';
  return g;
}
function canSpecial(s, p) { const c = ROLES[p.role].card; return c && !s.used[c] && !blocked(s) ? c : null; }

// 裝進相機：新照片一定洗勻，誰都不能挑。相機裡原本留著的舊照片整疊放在最上面或最下面，順序不變
function toDevelop(s, top) {
  const d = s.d, round = s.round, pile = d.slots.map((id, i) => ({ by: id, ghost: d.photos[i], round }));
  for (const id in d.special) { pile.push({ by: id, special: d.special[id], round }); s.used[d.special[id]] = true; }
  const fresh = shuffle(pile); s.shot = { pile: top ? [...s.film, ...fresh] : [...fresh, ...s.film] }; s.film = [];
  go(s, 'develop', { shown: [], total: s.shot.pile.length, quota: d.slots.length - (keepOn(s, s.sub) ? 1 : 0) }); // quota：這一場要洗出幾張，專屬卡不算
  if (s.rules.mode === 'digital') while (!s.d.full) popPhoto(s); // 數位相機：拍完直接公布全部照片
}
function popPhoto(s) { // 公開下一張。拍立得玩法由隊長按一下快門出一張
  const c = s.shot.pile[s.d.shown.length]; s.d.shown.push(c);
  if (c.special === 'switch') s.blackout = s.round + 1;
  if (c.special === 'retake') s.d.stop = true;
  const n = s.d.shown.filter(x => counts(s, x)).length, hit = subOn(s) && c.ghost === true && counts(s, c) && ghostsOf(s) - (s.d.saved ? 1 : 0) >= needOf(s); // 拍立得玩法：拍到鬼就停，剩下的留在相機裡
  if (s.d.stop || hit || s.d.shown.length === s.d.total || (subOn(s) && n >= s.d.quota)) s.d.full = true;
}
function finishShot(s, voided, saved = false) {
  const { shown } = s.d, ghosts = ghostsOf(s), left = s.shot.pile.slice(shown.length);
  const h = { round: s.round, leader: s.leader, team: s.team, sub: s.sub, cards: shown.map(c => c.special ?? (c.ghost ? 'g' : 'n')), from: shown.map(c => c.round), left: voided ? 0 : left.length, all: [...shown, ...left.filter(c => c.round === s.round).map(c => ({ ...c, kept: true }))], need: needOf(s), votes: s.lastVotes };
  if (voided) {
    h.result = 'void';
    h.exposed = left.map(c => c.special ?? (c.ghost ? 'g' : 'n')); h.exposedFrom = left.map(c => c.round); // 重拍：相機裡剩下的，連舊照片一起全部翻開，相機清空
  } else { h.result = ghosts - (saved ? 1 : 0) >= needOf(s) ? 'ghost' : 'normal'; h.saved = saved && h.result === 'normal'; s.film = left; s.results.push(h.result); }
  h.ghosts = ghosts; s.history.push(h); say(s, 'shot', { result: h.result, ghosts });
  go(s, 'result', {});
}
// 看完結果接著去哪裡。照公開的結果就能推得，用來寫在按鈕上
function upNext(s) {
  const h = s.history.at(-1), k = x => s.results.filter(y => y === x).length; if (h.result === 'void') return 'team'; if (k('ghost') >= WIN) return 'end'; if (k('normal') >= WIN) return 'hunt';
  const e = h.result === 'ghost' && possessOn(s) && !(s.possessed && s.rules.possessLong), c = charmNow(s); return e && c ? s.rules.charmFirst ? 'charm' : 'escape' : e ? 'escape' : c ? 'charm' : 'team';
}
function afterResult(s) {
  const h = s.history.at(-1);
  if (h.result === 'void') { s.leader = nextOf(s, s.leader); s.reject = 0; return newTeam(s); }
  if (s.results.filter(x => x === 'ghost').length >= WIN) return end(s, 'D', 'ghosts');
  if (s.results.filter(x => x === 'normal').length >= WIN) return go(s, 'hunt', {});
  return s.rules.charmFirst ? charmStep(s) : escape(s); // 拍到鬼馬上接中邪，之後才輪到符咒
}
function charmStep(s) { return charmNow(s) ? go(s, 'charm', { step: 'pick' }) : s.rules.charmFirst ? escape(s) : nextRound(s); }
const afterCharm = s => s.rules.charmFirst ? escape(s) : nextRound(s), afterEscape = s => s.rules.charmFirst ? nextRound(s) : charmStep(s);
function escape(s) {
  if (!s.rules.possessLong) s.possessed = null;
  if (s.history.at(-1).result === 'ghost' && possessOn(s) && !s.possessed) return go(s, 'escape', { picks: {} }); // 同時最多一人中邪
  afterEscape(s);
}
function nextRound(s) { s.round++; s.reject = 0; s.leader = nextOf(s, s.leader); newTeam(s); }
function end(s, winner, how) { s.winner = winner; s.how = how; go(s, 'end', {}); s.endedAt = Date.now(); }

const HOST = {
  rules(s, a) {
    need(s.phase === 'lobby', '遊戲進行中不能改規則');
    const r = a.rules ?? {};
    if (['polaroid', 'digital'].includes(r.mode)) s.rules.mode = r.mode;
    for (const k of ['eyes', 'possess', 'possessLong', 'charm', 'leaderMust', 'oldCounts', 'min3']) if (typeof r[k] === 'boolean') s.rules[k] = r[k];
    if (['out', 'always', 'none'].includes(r.keep)) s.rules.keep = r.keep;
    if (['amulet', 'star', 'none'].includes(r.guard)) s.rules.guard = r.guard;
  },
  roles(s, a) {
    need(s.phase === 'lobby', '遊戲進行中不能換角色'); need(TABLE[a.n], '人數不對');
    if (a.reset) { delete s.roles[a.n]; return; }
    need(Array.isArray(a.list) && a.list.every(r => Object.hasOwn(ROLES, r)) && a.list.length < 20, '角色不對');
    s.roles[a.n] = [...new Set(a.list)];
  },
  size(s, a) {
    need(s.phase === 'lobby', '遊戲進行中不能改人數'); need(TABLE[a.n] && Number.isInteger(a.i) && a.i >= 0 && a.i < 5, '回合不對');
    const min = atLeast3(s) ? 3 : 2, v = [...sizesFor(s, a.n)];
    need(Number.isInteger(a.v) && a.v >= min && a.v <= Math.min(6, a.n - 1), `小隊人數要在 ${min} 到 ${Math.min(6, a.n - 1)} 之間`); v[a.i] = a.v; s.sizes[sizeKey(s, a.n)] = v;
  },
  kick(s, a) {
    need(s.phase === 'lobby', '遊戲進行中不能移除玩家'); need(a.p !== s.host, '不能移除自己');
    s.players = s.players.filter(p => p.id !== a.p);
  },
  start(s) { need(s.phase === 'lobby', '已經開始了'); start(s); },
  open(s, a) { const p = P(s, a.p); need(p && p.id !== s.host, '不能放開這個座位'); need(s.phase !== 'lobby' && s.phase !== 'end', '現在不需要'); p.open = true; say(s, 'open', { p: p.id }); },
  again(s) { need(s.phase === 'end', '這一局還沒結束'); s.players = s.players.map(p => ({ id: p.id, name: p.name })); go(s, 'lobby', {}); },
  abort(s) { need(s.phase !== 'lobby', '還沒開始'); s.players = s.players.map(p => ({ id: p.id, name: p.name })); s.aborted = true; go(s, 'lobby', {}); },
};
const PLAY = {
  ready(s, me) {
    need(s.phase === 'night', '已經開始了'); if (!s.d.ready.includes(me.id)) s.d.ready.push(me.id);
    if (s.d.ready.length === s.players.length) s.rules.eyes ? go(s, 'eyes', { i: 0, t: Date.now() }) : newTeam(s);
  },
  eyes(s, me, a) { // 默認階段往下一步。每支手機都會送，只有第一個算
    if (s.phase !== 'eyes' || a.i !== s.d.i) return; const S = steps(s); if (Date.now() - s.d.t < (s.table ? 300 : EYE_MS(S[a.i]) - 400)) return;
    a.i + 1 < S.length ? go(s, 'eyes', { i: a.i + 1, t: Date.now() }) : newTeam(s);
  },
  team(s, me, a) {
    need(s.phase === 'team', '現在不能組隊'); need(me.id === s.leader, '只有隊長能組隊');
    const t = [...new Set(a.team ?? [])]; need(t.every(id => P(s, id)), '名單不對'); need(!t.includes(s.possessed), '中邪的人不能上車');
    if (mustLead(s)) need(t.includes(me.id), '隊長要一起上車');
    const wantSub = subOn(s) && !t.includes(me.id), size = teamSize(s);
    need(t.length === size, `要選 ${size} 個人`); if (wantSub) need(t.includes(a.sub), '你不上車，要指定一名隊員替你放照片');
    const team = s.players.filter(p => t.includes(p.id)).map(p => p.id), sub = wantSub ? a.sub : null;
    if (s.reject >= MAX_REJECT) { s.lastVotes = null; say(s, 'forced', { p: me.id }); return depart(s, team, sub); }
    go(s, 'vote', { team, sub, votes: {} }); if (typeof a.pass === 'boolean') HOST.verdict(s, a); // 桌上那台：現場表決完，名單和結果一次送出
  },
  vote(s, me, a) {
    need(s.phase === 'vote' && !s.table, '現在不能投票'); need(typeof a.yes === 'boolean', '請選出發或反對'); s.d.votes[me.id] = a.yes;
    if (Object.keys(s.d.votes).length < s.players.length) return;
    const yes = Object.values(s.d.votes).filter(Boolean).length, pass = yes * 2 > s.players.length;
    say(s, 'vote', { leader: s.leader, team: s.d.team, votes: s.d.votes, pass }); s.lastVotes = s.d.votes;
    go(s, 'voted', { ...s.d, pass, yes });
  },
  shoot(s, me, a) {
    need(s.phase === 'shoot', '現在不能交照片'); need(s.d.slots.includes(me.id), '你這次沒有上車'); need(!s.d.done.includes(me.id), '你已經交了');
    const mine = s.d.slots.flatMap((id, i) => id === me.id ? [i] : []), g = ghostRule(s, me);
    need(Array.isArray(a.ghost) && a.ghost.length === mine.length && a.ghost.every(x => typeof x === 'boolean'), '請選好照片');
    need(g !== 'no' || !a.ghost.some(Boolean), '這張現在不能選，規則看你的身分牌'); need(g !== 'must' || a.ghost.every(Boolean), '這張現在不能選，規則看你的身分牌');
    if (a.special) { const c = canSpecial(s, me); need(c, '專屬卡現在不能放'); s.d.special[me.id] = c; }
    mine.forEach((i, k) => { s.d.photos[i] = a.ghost[k]; }); s.d.done.push(me.id);
    if (s.d.photos.every(x => x !== null)) { if (s.film.length) go(s, 'load', s.d); else toDevelop(s, false); }
  },
  load(s, me, a) { // 相機裡有舊照片：隊長決定整疊放最上面（這一場先洗）或最下面（繼續留著）
    need(s.phase === 'load', '現在不用放照片'); need(me.id === s.leader, '只有隊長能決定'); need(typeof a.top === 'boolean', '請選一個');
    say(s, 'load', { p: me.id, top: a.top, n: s.film.length }); toDevelop(s, a.top);
  },
  develop(s, me) {
    need(s.phase === 'develop', '現在不能按快門'); need(me.id === s.leader, '只有隊長能按快門');
    need(!s.d.full, '已經全部洗出來了');
    popPhoto(s);
  },
  next(s, me, a) { // 看完結果，往下走：隊長或房主按
    if (a.at && a.at !== s.phase) return; // 兩個人同時按，第二下不算
    need(me.id === s.leader || me.id === s.host, '等隊長或房主按下一步');
    if (s.phase === 'voted') {
      const { team, sub, pass } = s.d; if (pass) return depart(s, team, sub);
      s.reject++; s.leader = nextOf(s, s.leader); return newTeam(s);
    }
    if (s.phase === 'develop' && s.d.full) return amuletNow(s) ? go(s, 'amulet', s.d) : finishShot(s, s.d.stop, !!s.d.saved);
    if (s.phase === 'result') return afterResult(s);
    if (s.phase === 'escaped') return afterEscape(s);
    need(false, '現在還不能往下');
  },
  amulet(s, me, a) {
    need(s.phase === 'amulet', '現在不能用護身符'); need(me.id === s.leader, '只有隊長能決定'); need(typeof a.use === 'boolean', '請選一個');
    say(s, 'amulet', { p: me.id, use: a.use }); if (!a.use) return finishShot(s, false); s.amuletUsed = true; s.d.saved = true;
    if (!subOn(s) || s.d.shown.length === s.d.total || s.d.shown.filter(x => counts(s, x)).length >= s.d.quota) return finishShot(s, false, true);
    go(s, 'develop', { ...s.d, full: false }); // 擋掉這一張，照片還沒洗完就繼續洗
  },
  charm(s, me, a) { // use: check 查人，他正在中邪就順便解除 / skip 這次不用
    need(s.phase === 'charm' && s.d.step === 'pick', '現在不能用符咒'); need(me.id === charmUser(s), '符咒不在你手上');
    if (a.use === 'skip') { say(s, 'charm', { use: 'skip', from: me.id }); return afterCharm(s); }
    if (a.use === 'check' && a.p === me.id && s.possessed === me.id) { s.possessed = null; say(s, 'charm', { use: 'save', from: me.id, to: me.id }); return charmDone(s, me.id); } // 解除自己：不用查
    need(a.use === 'check' && charmTargets(s).includes(a.p), '不能查這個人'); s.d.target = a.p; s.d.step = 'push';
  },
  charmPush(s, me, a) { // 被查的人暗中回答
    need(s.phase === 'charm' && s.d.step === 'push' && me.id === s.d.target, '現在不用回答');
    const R = ROLES[me.role], truth = me.role === '05' ? true : isDead(me); need(typeof a.dead === 'boolean', '請選一個'); need(R.liar || a.dead === truth, '你的角色不能選這個，請選另一個');
    s.d.answer = a.dead; s.d.step = 'say';
  },
  charmSay(s, me, a) { // 用符咒的人公開說結果，可以說謊
    need(s.phase === 'charm' && s.d.step === 'say' && me.id === charmUser(s), '現在不能公布'); need(typeof a.dead === 'boolean', '請選一個');
    const { target, answer } = s.d; say(s, 'charm', { use: 'check', from: me.id, to: target, said: a.dead, freed: s.possessed === target }); if (s.possessed === target) s.possessed = null; // 查他，順便解除中邪
    (s.notes[me.id] ??= []).push({ text: `你用符咒查過，他選的是「${answer ? '亡者' : '活人'}」`, ids: [target] });
    s.charmTruth.push({ from: me.id, to: target, answer, said: a.dead }); charmDone(s, target);
  },
  dark(s, me, a) { // 逃跑階段：每個人都要選一個人，所以旁邊的人看不出誰是亡者
    need(s.phase === 'escape', '現在不是逃跑階段'); need(s.team.includes(a.p), '只能選剛才上車的人'); need(!(me.id in s.d.picks), '你已經選了');
    s.d.picks[me.id] = a.p; if (Object.keys(s.d.picks).length < s.players.length) return;
    const cnt = {}; for (const p of awake(s)) { const t = s.d.picks[p.id]; cnt[t] = (cnt[t] ?? 0) + 1; }
    const top = Math.max(...Object.values(cnt)), t = shuffle(Object.keys(cnt).filter(k => cnt[k] === top))[0];
    s.suspects.push({ round: s.round, picks: Object.fromEntries(Object.entries(s.d.picks).filter(([k]) => !awake(s).some(p => p.id === k))) });
    s.possessed = t; (s.haunted ??= []).push(t); say(s, 'possessed', { p: t }); go(s, 'escaped', { p: t });
  },
  hunt(s, me, a) {
    need(s.phase === 'hunt' && me.role === '19', '只有厲鬼能指認'); const t = P(s, a.p); need(t && t.id !== me.id, '請選一個人');
    s.hunted = t.id; t.role === '07' ? end(s, 'D', 'hunt') : end(s, 'L', 'survive');
  },
  feedback(s, me, a) {
    need(s.phase === 'end', '結束後才能填'); const f = { name: me.name, fun: Math.max(1, Math.min(5, a.fun | 0)), pace: String(a.pace ?? '').slice(0, 10), again: String(a.again ?? '').slice(0, 10), text: String(a.text ?? '').slice(0, 600) };
    s.feedback = s.feedback.filter(x => x.id !== me.id); s.feedback.push({ id: me.id, ...f });
  },
};
// 數位實體版：現場用實體投票卡表決，桌上那台只記有沒有過。pass 是 null 就回去改名單
HOST.verdict = (s, a) => {
  need(s.table && s.phase === 'vote', '現在不能表決'); const { team, sub } = s.d; if (a.pass === null) return newTeam(s); need(typeof a.pass === 'boolean', '請選一個');
  say(s, 'verdict', { leader: s.leader, team, pass: a.pass }); s.lastVotes = null; if (a.pass) return depart(s, team, sub);
  s.reject++; s.leader = nextOf(s, s.leader); newTeam(s);
};
HOST.seat = (s, a) => { // 照現場座位交換兩個人的號碼
  need(s.phase === 'lobby', '遊戲進行中不能換位置'); const i = s.players.findIndex(p => p.id === a.p), j = s.players.findIndex(p => p.id === a.q); need(i >= 0 && j >= 0, '請選兩個人'); [s.players[i], s.players[j]] = [s.players[j], s.players[i]];
};
// 只用一台：座位都由那台裝置開，大家輪流傳著看。切換時座位重來
HOST.one = (s, a) => { need(s.phase === 'lobby', '遊戲進行中不能換'); need(s.table, '要先開數位實體版'); need(typeof a.on === 'boolean', '請選一個'); if (!!s.one === a.on) return; s.one = a.on; s.players = []; };
HOST.name = (s, a) => { need(s.phase === 'lobby' && s.one, '現在不能改名字'); const p = P(s, a.p), x = cleanName(a.name); need(p && x, '請輸入名字'); need(!s.players.some(q => q !== p && q.name === x), '這個名字有人用了，換一個'); p.name = x; };
// 桌上那台代替誰操作：公開的動作由它按，要保密的動作一律在自己的手機
const hunter = s => s.players.find(p => p.role === '19');
const FOR = { eyes: s => s.players[0], team: s => P(s, s.leader), load: s => P(s, s.leader), develop: s => P(s, s.leader), amulet: s => P(s, s.leader), next: s => P(s, s.leader), charm: s => P(s, charmUser(s)), charmSay: s => P(s, charmUser(s)), hunt: hunter };
const steps = s => eyeSteps(rolesFor(s, s.players.length), s.players.findIndex(p => p.id === s.firstLeader) + 1, s.one);
// 默認階段：這一步輪到你睜眼的話，看得到誰
export function look(s, id) {
  need(s.phase === 'eyes', '現在不是默認階段'); const me = P(s, id), see = steps(s)[s.d.i].see; need(me, '你不在這個房間');
  if (!see || !(see === 'D' ? isDead(me) && !ROLES[me.role].lone : me.role === see)) return { mine: false };
  const n = s.notes[id][0]; return { mine: true, text: n.text, ids: n.ids };
}
function charmDone(s, p) { // 用掉一張。7 人以上把使用權交給那個人
  s.charm.left--; if (s.charm.holder) { s.charm.holder = p; if (!s.charm.held.includes(p)) s.charm.held.push(p); } afterCharm(s);
}
// 更新規則後，還開著的舊房間補上新欄位，讓那一局能玩完
export function upgrade(s) {
  if (s.phase === 'coin') { s.charm = null; escape(s); s.seq++; }
  for (const k of ['possessLong', 'charm', 'keep', 'oldCounts']) if (!(k in s.rules)) s.rules[k] = k === 'possessLong' ? s.phase === 'lobby' : DEFAULT_RULES[k];
  if (s.phase !== 'lobby' && !s.film) { // 改成「沒洗出來的留在相機裡」之前就開始的那一局
    s.film = []; if (s.phase === 'block') { toDevelop(s, false); s.seq++; }
    else if (['develop', 'amulet'].includes(s.phase)) { s.shot.pile.push(...(s.shot.kept ? [s.shot.kept] : [])); for (const c of [...s.shot.pile, ...s.d.shown]) c.round = s.round; s.d.quota = s.d.total - s.shot.pile.filter(c => c.special).length; s.d.total = s.shot.pile.length; }
  }
  s.charmTruth ??= []; s.rules.eyes ??= true;
  for (const p of s.players) if (p.bot) { p.bot = false; p.open = true; } // 舊房間留下的電腦座位
  if (s.phase === 'lobby') s.players = s.players.filter(p => !p.open);
  return s;
}

export function act(s, id, a) {
  const tab = id === TABLET && s.table, me = tab ? Object.hasOwn(FOR, a.type) && s.phase !== 'lobby' && s.phase !== 'end' ? FOR[a.type](s) : null : P(s, id); need(me || (tab && Object.hasOwn(HOST, a.type)), tab ? '這一步要在自己的手機上按' : '你不在這個房間');
  if (Object.hasOwn(HOST, a.type)) { need(s.host === id, '只有房主能這樣做'); HOST[a.type](s, a); }
  else if (a.type === 'leave') { need(s.phase === 'lobby', '遊戲進行中不能離開'); s.players = s.players.filter(p => p.id !== id); if (s.host === id) s.host = s.players[0]?.id ?? null; }
  else if (Object.hasOwn(PLAY, a.type)) PLAY[a.type](s, me, tab ? a : { ...a, pass: undefined }); else need(false, '不認得這個動作');
  s.seq++;
}

// 每位玩家看得到的畫面資料。新增欄位時要想：這會不會洩漏別人的秘密？
export function view(s, id) {
  const me = P(s, id), n = s.players.length, over = s.phase === 'end', playing = s.phase !== 'lobby';
  const v = {
    phase: s.phase, seq: s.seq, me: id, table: !!s.table, one: !!s.one, host: s.host, game: s.game, rules: s.rules, n,
    players: s.players.map(p => ({ id: p.id, name: p.name, open: !!p.open, ...(over ? { role: p.role } : {}) })),
    roles: rolesFor(s, Math.max(5, n)), sizes: sizesFor(s, Math.max(5, n)), rolesProblem: rolesProblem(rolesFor(s, Math.max(5, n)), n, s.rules),
  };
  if (!playing || (!me && id !== TABLET)) return v;
  Object.assign(v, {
    round: s.round, reject: s.reject, maxReject: MAX_REJECT, leader: s.leader, possessed: s.possessed, results: s.results, need: needOf(s), blackout: blocked(s), blackoutNext: s.blackout === s.round + 1,
    size: teamSize(s), mustLead: mustLead(s), subOn: subOn(s), sub: s.phase === 'team' ? null : ['vote', 'voted'].includes(s.phase) ? s.d.sub : s.sub ?? null, keeping: s.phase !== 'team' && keepOn(s, ['vote', 'voted'].includes(s.phase) ? s.d.sub : s.sub), place: PLACES[s.round], team: s.team ?? [], charm: s.charm ? { ...s.charm, user: charmUser(s) } : null, possessLong: s.rules.possessLong, amulet: amuletOn(s) ? { used: s.amuletUsed } : null, log: s.log,
    self: me && { role: me.role, camp: camp(me), notes: s.rules.eyes && ['night', 'eyes'].includes(s.phase) ? [] : s.notes[id], later: s.rules.eyes && ['night', 'eyes'].includes(s.phase), card: ROLES[me.role].card && !s.used[ROLES[me.role].card] ? ROLES[me.role].card : null },
    film: subOn(s) ? s.film.map(c => c.round) : [], history: s.history.map(h => ({ ...h, all: over ? h.all : undefined })),
  });
  const d = s.d;
  if (s.phase === 'night') v.d = { ready: d.ready };
  if (s.phase === 'eyes') v.d = { i: d.i, steps: steps(s) };
  if (s.phase === 'vote') v.d = { team: d.team, sub: d.sub, voted: Object.keys(d.votes), mine: d.votes[id] };
  if (s.phase === 'voted') v.d = d;
  if (s.phase === 'shoot') v.d = { slots: d.slots, done: d.done, ...(me ? { ghostRule: ghostRule(s, me), special: canSpecial(s, me) } : {}) };
  if (s.phase === 'load') v.d = {};
  if (s.phase === 'develop' || s.phase === 'amulet') v.d = { shown: d.shown.map(c => c.special ?? (c.ghost ? 'g' : 'n')), from: d.shown.map(c => c.round), todo: Math.max(0, d.quota - d.shown.filter(c => counts(s, c)).length), left: d.total - d.shown.length, saved: !!d.saved, hit: ghostsOf(s) - (d.saved ? 1 : 0) >= needOf(s), full: !!d.full, stop: !!d.stop };
  if (s.phase === 'charm') v.d = { step: d.step, target: d.target, targets: charmTargets(s), ...(id === charmUser(s) ? { answer: d.answer } : {}), ...(id === d.target ? { truth: me.role === '05' ? true : isDead(me), liar: !!ROLES[me.role].liar } : {}) };
  if (s.phase === 'escape') { const aw = awake(s).some(p => p.id === id); v.d = { done: Object.keys(d.picks), mine: d.picks[id], awake: aw, ...(aw ? { mates: awake(s).filter(p => p.id in d.picks).map(p => [p.id, d.picks[p.id]]) } : {}) }; }
  if (s.phase === 'result') v.d = { to: upNext(s) };
  if (s.phase === 'shoot') v.cards = !blocked(s) && s.players.some(p => ROLES[p.role].card && !s.used[ROLES[p.role].card]); // 還有沒有人可能放專屬卡：全桌都知道哪幾張用過了
  if (s.phase === 'escaped') v.d = { ...d, to: !s.rules.charmFirst && charmNow(s) ? 'charm' : 'team' };
  if (s.phase === 'hunt') v.d = { hunter: hunter(s).id };
  if (over) Object.assign(v, { winner: s.winner, how: s.how, hunted: s.hunted, charmTruth: s.charmTruth, haunted: s.haunted ?? [], fed: s.feedback.some(f => f.id === id), fedCount: s.feedback.length, feedback: id === s.host ? s.feedback.map(({ id: _, ...f }) => f) : undefined, times: id === s.host ? s.times : undefined, suspects: s.suspects });
  return v;
}
