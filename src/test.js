// 測試頁：一個人試數位實體版。開一間真的房間，用假玩家坐滿，假玩家只按「手機上的事」；畫面和規則都跟正式版同一套
import { api } from './net.js';
import { PLACES } from './config.js';
const $ = q => document.querySelector(q), sleep = ms => new Promise(r => setTimeout(r, ms)), pick = a => a[Math.floor(Math.random() * a.length)], mix = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
const NAMES = ['阿宏', '小雯', '大寶', '阿芬', '志明', '小玉', '國棟', '美惠', '阿吉', '春嬌'], PIN = '0000';
// 後面的字：p 只在大家用手機時有，o 只在只用一台時有
const JUMP = [['lobby', '從頭開始', '掃碼、排座位', 'p'], ['lobby', '從頭開始', '選人數、排座位', 'o'], ['night', '看身分牌', '輪流傳著看', 'o'], ['eyes', '默認階段', '聽旁白'], ['team', '派票', '點圓片，再表決'], ['shoot', '手機放照片', '上車的人偷偷選', 'p'], ['shoot', '放照片', '上車的人輪流選', 'o'], ['develop', '按快門', '照片一張一張出來'], ['load', '放舊照片', '最上面或最下面'], ['charm', '符咒', '查驗，順便解除中邪'], ['escape', '選誰中邪', '輪流傳著選', 'o'], ['escaped', '中邪', '有鬼臉和聲音'], ['hunt', '抓交替', '厲鬼認驅魔少女'], ['end', '結局', '公布身分']];
let code, table, seats = [], n = 5, v = null, open = -1, run = 0, fast = false, busy = false, one = false; // one：只用一台；open：正在看哪支手機，-1 是桌上那台
let dev = 'auto'; const SIZE = { auto: ['這個螢幕'], pad: ['iPad', 1080, 740], open: ['折疊機展開', 720, 780], shut: ['折疊機收合', 344, 780], phone: ['一般手機', 390, 740] }; // 桌上那台的大小，玩到一半也能換
const mine = id => seats.find(s => s.id === id), poll = (t, seq = -1) => api.poll(code, t, seq), tab = a => api.act(code, table, a);
window.oneSeats = { code: null, t: {} }; // 只用一台時，座位由這裡和桌面共用
window.seatFor = q => q.includes('s=') ? { code, token: seats[+q.split('s=')[1]]?.token } : { code, token: table };
const toast = t => { const e = $('#msg'); e.textContent = t; e.className = 'on'; clearTimeout(toast.t); toast.t = setTimeout(() => { e.className = ''; }, 4000); };

async function add() {
  if (v.one) { let k = 1; while (v.players.some(p => p.name === `玩家${k}`)) k++; const x = await api.join(code, `玩家${k}`, table); window.oneSeats.t[x.id] = x.token; return; }
  const name = NAMES.find(x => !(v?.players ?? []).some(p => p.name === x) && !seats.some(s => s.name === x)), { token } = await api.join(code, name), me = await poll(token); seats.push({ name, token, id: me.me }); }
async function drop() { const s = seats.pop(); await tab({ type: 'kick', p: s.id }); }
// 桌上那台自己換了玩法或人數，外框跟著換
function sync(x) {
  v = x; if (!!v.one !== one) { one = !!v.one; seats = []; open = -1; $('#p')?.remove(); fit(); }
  if (one) { seats = v.players.map(p => Object.assign(seats.find(s => s.id === p.id) ?? {}, { name: p.name, id: p.id, token: window.oneSeats.t[p.id] })); if (v.phase === 'lobby' && v.players.length >= 5 && !busy) n = v.players.length; }
  return v;
}
async function mode(on) { if (busy || on === one) return; busy = true; try { v = await poll(table); if (v.phase === 'end') await tab({ type: 'again' }); else if (v.phase !== 'lobby') await tab({ type: 'abort' }); view(-1); await tab({ type: 'one', on }); await fill(); } catch (e) { toast(e.message); } busy = false; draw(); }
// 大廳裡維持 n 個人；真的手機掃碼進來，就換掉一個假玩家
async function fill() { sync(await poll(table)); while (v.phase === 'lobby' && v.players.length !== n) { if (v.players.length < n) await add(); else if (seats.length) await drop(); else break; sync(await poll(table)); } }
async function fresh() {
  const my = ++run; const on = one; code = table = null; seats = []; v = null; open = -1; one = false; const r = await api.create('', 0, true); code = r.code; table = r.token; window.oneSeats.code = code; window.oneSeats.t = {}; if (on) await tab({ type: 'one', on }); await fill(); frame(); draw(); loop(my);
}
async function loop(my) {
  let bad = 0;
  while (my === run) { try { const x = await poll(table, v?.seq ?? -1); if (my !== run) return; bad = 0; if (x.gone) return toast('這一桌收掉了，按「跳到」重新開始'); sync(x); draw(); if (!fast && !busy && !one) { if (v.phase === 'lobby' && v.players.length !== n) { await fill(); draw(); } else await phones(600); } } catch { if (++bad > 4) toast('連線不穩，正在重試'); await sleep(900 * bad); } }
}

/* ---------- 假玩家：只做手機上的事 ---------- */
const attempt = async (s, ...as) => { for (const a of as) try { await api.act(code, s.token, a); return true; } catch {} return false; };
async function phones(wait, ghost, max) { // ghost：快轉時指定要不要出靈異
  const d = v.d ?? {}, free = s => s && s !== seats[open], ph = v.phase, key = [v.game, v.round, ph, d.step].join();
  const todo = seats.filter(free).filter(s => ph === 'night' ? !d.ready.includes(s.id) : ph === 'shoot' ? d.slots.includes(s.id) && !d.done.includes(s.id) : ph === 'escape' ? !d.done.includes(s.id) : ph === 'charm' && d.step === 'push' ? d.target === s.id : false);
  const go = async s => {
    if (wait) await sleep(wait * (.5 + Math.random())); if (s === seats[open] || [v.game, v.round, v.phase, v.d?.step].join() !== key) return;
    if (ph === 'night') await attempt(s, { type: 'ready' });
    if (ph === 'shoot') { const k = d.slots.filter(i => i === s.id).length, g = ghost ?? Math.random() < .6, f = x => ({ type: 'shoot', ghost: Array(k).fill(x) }); await attempt(s, f(g), f(!g)); }
    if (ph === 'charm') { const y = Math.random() < .5; await attempt(s, { type: 'charmPush', dead: y }, { type: 'charmPush', dead: !y }); }
    if (ph === 'escape') await attempt(s, { type: 'dark', p: pick(v.team) });
  };
  if (!wait) await Promise.all(todo.slice(0, max).map(go)); else for (const s of mix(todo)) await go(s);
  return todo.length;
}
/* ---------- 桌上那台的一步 ---------- */
let away = false; // 要看「放舊照片」：讓隊長不上車，相機裡就一定會留下照片
async function step(ghost) {
  const d = v.d ?? {}, ids = v.players.map(p => p.id);
  switch (v.phase) {
    case 'lobby': return tab({ type: 'start' });
    case 'eyes': return tab({ type: 'eyes', i: d.i });
    case 'team': {
      const camp = i => mine(i)?.camp, ok = mix(ids.filter(i => i !== v.possessed)), team = []; const put = i => { if (i && ok.includes(i) && !team.includes(i) && team.length < v.size) team.push(i); };
      if (ghost) ok.filter(i => camp(i) === 'D').slice(0, 2).forEach(put); if (ghost === false) ok.filter(i => camp(i) === 'L').forEach(put); else if (!away) put(v.leader); if (v.mustLead && !team.includes(v.leader)) { team.pop(); put(v.leader); } ok.filter(i => !away || i !== v.leader).forEach(put); ok.forEach(put);
      return tab({ type: 'team', team, sub: team[0] });
    }
    case 'vote': return tab({ type: 'verdict', pass: true });
    case 'load': return tab({ type: 'load', top: ghost == null && Math.random() < .5 });
    case 'develop': return tab(d.full ? { type: 'next', at: 'develop' } : { type: 'develop' });
    case 'result': case 'escaped': return tab({ type: 'next', at: v.phase });
    case 'amulet': return tab({ type: 'amulet', use: false });
    case 'charm': return d.step === 'pick' ? tab({ type: 'charm', use: 'skip' }) : d.step === 'say' ? tab({ type: 'charmSay', dead: Math.random() < .5 }) : null;
    case 'hunt': return tab({ type: 'hunt', p: pick(ids.filter(i => i !== d.hunter)) });
    case 'end': return tab({ type: 'again' });
  }
}
// 重新開一局，快轉到指定的地方。照規則一步一步按，只是按得很快
async function jump(to) {
  if (busy) return; busy = fast = true; away = to === 'load'; $('#t')?.contentWindow?.hello?.(); view(-1); $('#panel').hidden = true; $('#fast').hidden = false;
  try {
    if (!v || !table) await fresh(); v = await poll(table); if (v.gone) { await fresh(); await poll(table).then(sync); }
    if (v.phase === 'end') await tab({ type: 'again' }); else if (v.phase !== 'lobby') await tab({ type: 'abort' });
    await fill(); await tab({ type: 'rules', rules: { eyes: ['eyes', 'lobby', 'night'].includes(to), charm: true, mode: 'polaroid', possess: true } });
    if (to !== 'lobby') {
      const ghost = to === 'escaped' || to === 'escape' ? true : to === 'hunt' || to === 'end' ? false : undefined; v = await tab({ type: 'start' });
      if (to !== 'night') await Promise.all(seats.map(async s => { s.camp = null; s.pin = false; try { s.camp = (await api.peek(code, s.token, PIN)).self.camp; s.pin = true; } catch {} }));
      for (let i = 0; i < 400; i++) {
        if (v.phase === to || v.phase === 'end') break; const q = v.seq;
        v = await phones(0, ghost) ? await poll(table) : await step(ghost) ?? await poll(table);
        if (v.seq === q) { toast('在等真的手機按'); await sleep(700); v = await poll(table); }
      }
      if (v.phase !== to) toast('這次沒走到，再按一次');
    }
  } catch (e) { toast(e.message || '沒有成功，再按一次'); }
  busy = fast = away = false; $('#fast').hidden = true; const rider = to === 'shoot' && !one && v?.phase === 'shoot' ? seats.findIndex(s => v.d.slots.includes(s.id)) : -1; if (rider >= 0) view(rider); draw(); if (!one) phones(600); else if (to !== 'lobby') setTimeout(() => $('#t')?.contentDocument?.querySelector('[data-a=psBack]')?.click(), 400);
}
async function size(k) { if (busy) return; n = k; busy = true; try { v = await poll(table); if (v.phase === 'end') await tab({ type: 'again' }); else if (v.phase !== 'lobby') await tab({ type: 'abort' }); view(-1); await fill(); } catch (e) { toast(e.message); } busy = false; $('#panel').hidden = true; draw(); }

/* ---------- 外框 ---------- */
function frame() { $('#stage').innerHTML = `<iframe id="t" src="/test-frame?f=table" title="桌面" allow="autoplay; screen-wake-lock"></iframe>`; fit(); }
function view(i) {
  open = i; $('#p')?.remove(); if (i >= 0) { const f = document.createElement('iframe'); f.id = 'p'; f.title = `${seats[i].name}的手機`; f.src = `/test-frame?s=${i}`; $('#stage').append(f); } fit(); draw(); if (i < 0 && v && !fast && !one) phones(600);
}
function fit() {
  const W = $('#stage').clientWidth, H = $('#stage').clientHeight, put = (f, s, w, h) => { if (f) f.style.cssText = `width:${w}px;height:${h}px;transform:translate(${(W - w * s) / 2}px,${(H - h * s) / 2}px) scale(${s})`; };
  const z = SIZE[dev]; if (z[1]) put($('#t'), Math.min(1.2, W / z[1], H / z[2]), z[1], z[2]); else put($('#t'), 1, W, H);
  const q = W < 700 && H > W ? W / 390 : Math.min(1.25, H / 760); put($('#p'), q, 390, Math.round(H / q)); if ($('#t')) $('#t').style.visibility = open < 0 ? '' : 'hidden';
}
let sig = '';
function draw() {
  const no = s => v ? v.players.findIndex(p => p.id === s.id) + 1 : 0, l = seats.map((s, i) => [no(s), i, s]).filter(x => x[0]).sort((a, b) => a[0] - b[0]), k = JSON.stringify([l.map(x => [x[0], x[1]]), open, v?.phase, seats[open]?.pin, n, busy, one, dev, seats.every(s => s.pin)]); if (k === sig) return; sig = k;
  $('#tabs').innerHTML = `<button data-v="-1" class="${open < 0 ? 'on' : ''}">桌面</button>` + (one ? [] : l).map(([a, i, s]) => `<button data-v="${i}" class="${open === i ? 'on' : ''}">${a} ${s.name}</button>`).join('');
  $('#note').textContent = one ? `只用一台，每個人都由你扮演。${seats.length && seats.every(s => s.pin) ? `密碼都是 ${PIN}。` : ''}` : open < 0 ? '桌面由你按，其他人的手機會自動按。' : v?.phase === 'lobby' ? '這是他手機上看到的畫面。' : `這支手機現在由你按。${seats[open].pin ? `密碼是 ${PIN}。` : ''}按「桌面」就換回自動。`;
  $('#sizes').innerHTML = [5, 6, 7, 8, 9, 10].map(x => `<button data-n="${x}" class="${x === n ? 'on' : ''}">${x}</button>`).join('');
  $('#ghosts').innerHTML = PLACES.map((p, i) => `<button data-g="${i}"><b>${p[1]}</b><small>${['門房撲過來', '從樓梯爬下來', '整桌人盯著你', '從走廊衝過來', '從天花板掉下來'][i]}</small></button>`).join('') + '<button data-g="9"><b>正常照片</b><small>一樣的等待，最後沒事</small></button>';
  $('#dev').innerHTML = Object.entries(SIZE).map(([k, x]) => `<button data-s="${k}" class="${dev === k ? 'on' : ''}">${x[0]}</button>`).join('');
  $('#modes').innerHTML = [[0, '大家用手機'], [1, '只用這一台']].map(([k, t]) => `<button data-m="${k}" class="${+one === k ? 'on' : ''}">${t}</button>`).join('');
  $('#jumps').innerHTML = JUMP.filter(x => !x[3] || x[3] === (one ? 'o' : 'p')).map(([k, t, s]) => `<button data-j="${k}"><b>${t}</b><small>${s}</small></button>`).join('');
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.v) view(+d.v); else if (d.s) { dev = d.s; view(-1); $('#panel').hidden = true; fit(); draw(); } else if (d.j) jump(d.j); else if (d.n) size(+d.n); else if (d.m) mode(d.m === '1'); else if (d.g) { view(-1); $('#panel').hidden = true; const i = +d.g; $('#t').contentWindow.demo(i === 9 ? Math.floor(Math.random() * 5) : i, i === 9 ? 'n' : 'g', +$('#nth').checked + 1); } else if (b.id === 'menu') $('#panel').hidden = !$('#panel').hidden; else if (b.id === 'back') $('#panel').hidden = true;
  else if (b.id === 'auto') { if (!busy) { $('#t')?.contentWindow?.hello?.(); view(-1); $('#panel').hidden = true; (async () => { if (!(one && await phones(0, undefined, 1))) await step(); })().catch(x => toast(x.message)); } }
});
addEventListener('resize', fit); fresh().catch(e => toast(e.message));
