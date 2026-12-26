// 測試頁：一個人試平板版。開一間真的房間，用假玩家坐滿，假玩家只按「手機上的事」；畫面和規則都跟正式版同一套
import { api } from './net.js';
const $ = q => document.querySelector(q), sleep = ms => new Promise(r => setTimeout(r, ms)), pick = a => a[Math.floor(Math.random() * a.length)], mix = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
const NAMES = ['阿宏', '小雯', '大寶', '阿芬', '志明', '小玉', '國棟', '美惠', '阿吉', '春嬌'], PIN = '0000';
const JUMP = [['lobby', '從頭開始', '掃碼、排座位'], ['eyes', '默認階段', '聽旁白'], ['team', '派票', '點圓片，再表決'], ['shoot', '手機放照片', '上車的人偷偷選'], ['develop', '按快門', '照片一張一張出來'], ['escaped', '中邪', '有鬼臉和聲音'], ['hunt', '抓交替', '厲鬼認驅魔少女'], ['end', '結局', '公布身分']];
let code, table, seats = [], n = 5, v = null, open = -1, run = 0, fast = false, busy = false; // open：正在看哪支手機，-1 是平板
const mine = id => seats.find(s => s.id === id), poll = (t, seq = -1) => api.poll(code, t, seq), tab = a => api.act(code, table, a);
window.seatFor = q => q.includes('s=') ? { code, token: seats[+q.split('s=')[1]]?.token } : { code, token: table };
const toast = t => { const e = $('#msg'); e.textContent = t; e.className = 'on'; clearTimeout(toast.t); toast.t = setTimeout(() => { e.className = ''; }, 4000); };

async function add() { const name = NAMES.find(x => !(v?.players ?? []).some(p => p.name === x) && !seats.some(s => s.name === x)), { token } = await api.join(code, name), me = await poll(token); seats.push({ name, token, id: me.me }); }
async function drop() { const s = seats.pop(); await tab({ type: 'kick', p: s.id }); }
// 大廳裡維持 n 個人；真的手機掃碼進來，就換掉一個假玩家
async function fill() { v = await poll(table); while (v.phase === 'lobby' && v.players.length !== n) { if (v.players.length < n) await add(); else if (seats.length) await drop(); else break; v = await poll(table); } }
async function fresh() {
  const my = ++run; code = table = null; seats = []; v = null; open = -1; const r = await api.create('', 0, true); code = r.code; table = r.token; await fill(); frame(); draw(); loop(my);
}
async function loop(my) {
  let bad = 0;
  while (my === run) { try { const x = await poll(table, v?.seq ?? -1); if (my !== run) return; bad = 0; if (x.gone) return toast('這一桌收掉了，按「跳到」重新開始'); v = x; draw(); if (!fast && !busy) { if (v.phase === 'lobby' && v.players.length !== n) await fill(); else await phones(600); } } catch { if (++bad > 4) toast('連線不穩，正在重試'); await sleep(900 * bad); } }
}

/* ---------- 假玩家：只做手機上的事 ---------- */
const attempt = async (s, ...as) => { for (const a of as) try { await api.act(code, s.token, a); return true; } catch {} return false; };
async function phones(wait, ghost) { // ghost：快轉時指定要不要出靈異
  const d = v.d ?? {}, free = s => s && s !== seats[open], ph = v.phase, key = [v.game, v.round, ph, d.step].join();
  const todo = seats.filter(free).filter(s => ph === 'night' ? !d.ready.includes(s.id) : ph === 'shoot' ? d.slots.includes(s.id) && !d.done.includes(s.id) : ph === 'escape' ? !d.done.includes(s.id) : ph === 'charm' && d.step === 'push' ? d.target === s.id : false);
  const one = async s => {
    if (wait) await sleep(wait * (.5 + Math.random())); if (s === seats[open] || [v.game, v.round, v.phase, v.d?.step].join() !== key) return;
    if (ph === 'night') await attempt(s, { type: 'ready' });
    if (ph === 'shoot') { const k = d.slots.filter(i => i === s.id).length, g = ghost ?? Math.random() < .6, f = x => ({ type: 'shoot', ghost: Array(k).fill(x) }); await attempt(s, f(g), f(!g)); }
    if (ph === 'escape') await attempt(s, { type: 'dark', p: pick(v.team) });
    if (ph === 'charm') { const y = Math.random() < .5; await attempt(s, { type: 'charmPush', dead: y }, { type: 'charmPush', dead: !y }); }
  };
  if (!wait) await Promise.all(todo.map(one)); else for (const s of mix(todo)) await one(s);
  return todo.length;
}
/* ---------- 平板上的一步 ---------- */
async function step(ghost) {
  const d = v.d ?? {}, ids = v.players.map(p => p.id);
  switch (v.phase) {
    case 'lobby': return tab({ type: 'start' });
    case 'eyes': return tab({ type: 'eyes', i: d.i });
    case 'team': {
      const camp = i => mine(i)?.camp, ok = mix(ids.filter(i => i !== v.possessed)), team = []; const put = i => { if (i && ok.includes(i) && !team.includes(i) && team.length < v.size) team.push(i); };
      if (ghost) ok.filter(i => camp(i) === 'D').slice(0, 2).forEach(put); if (ghost === false) ok.filter(i => camp(i) === 'L').forEach(put); else put(v.leader); if (v.mustLead && !team.includes(v.leader)) { team.pop(); put(v.leader); } ok.forEach(put);
      return tab({ type: 'team', team, sub: team[0] });
    }
    case 'vote': return tab({ type: 'verdict', pass: true });
    case 'block': { const l = d.slots.map((s, i) => i), good = l.filter(i => mine(d.slots[i])?.camp === (ghost ? 'L' : 'D')); return tab({ type: 'block', i: ghost != null && good.length ? good[0] : pick(l) }); }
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
  if (busy) return; busy = fast = true; $('#t')?.contentWindow?.hello?.(); view(-1); $('#panel').hidden = true; $('#fast').hidden = false;
  try {
    if (!v || !table) await fresh(); v = await poll(table); if (v.gone) { await fresh(); v = await poll(table); }
    if (v.phase === 'end') await tab({ type: 'again' }); else if (v.phase !== 'lobby') await tab({ type: 'abort' });
    await fill(); await tab({ type: 'rules', rules: { eyes: to === 'eyes' || to === 'lobby', mode: 'polaroid', possess: true } });
    if (to !== 'lobby') {
      const ghost = to === 'escaped' ? true : to === 'hunt' || to === 'end' ? false : undefined; v = await tab({ type: 'start' });
      await Promise.all(seats.map(async s => { s.camp = null; s.pin = false; try { s.camp = (await api.peek(code, s.token, PIN)).self.camp; s.pin = true; } catch {} }));
      for (let i = 0; i < 400; i++) {
        if (v.phase === to || v.phase === 'end') break; const q = v.seq;
        v = await phones(0, ghost) ? await poll(table) : await step(ghost) ?? await poll(table);
        if (v.seq === q) { toast('在等真的手機按'); await sleep(700); v = await poll(table); }
      }
      if (v.phase !== to) toast('這次沒走到，再按一次');
    }
  } catch (e) { toast(e.message || '沒有成功，再按一次'); }
  busy = fast = false; $('#fast').hidden = true; const rider = to === 'shoot' && v?.phase === 'shoot' ? seats.findIndex(s => v.d.slots.includes(s.id)) : -1; if (rider >= 0) view(rider); draw(); phones(600);
}
async function size(k) { if (busy) return; n = k; busy = true; try { v = await poll(table); if (v.phase === 'end') await tab({ type: 'again' }); else if (v.phase !== 'lobby') await tab({ type: 'abort' }); view(-1); await fill(); } catch (e) { toast(e.message); } busy = false; $('#panel').hidden = true; draw(); }

/* ---------- 外框 ---------- */
function frame() { $('#stage').innerHTML = `<iframe id="t" src="/test-frame?f=table" title="平板畫面" allow="autoplay; screen-wake-lock"></iframe>`; fit(); }
function view(i) {
  open = i; $('#p')?.remove(); if (i >= 0) { const f = document.createElement('iframe'); f.id = 'p'; f.title = `${seats[i].name}的手機`; f.src = `/test-frame?s=${i}`; $('#stage').append(f); } fit(); draw(); if (i < 0 && v && !fast) phones(600);
}
function fit() {
  const W = $('#stage').clientWidth, H = $('#stage').clientHeight, put = (f, s, w, h) => { if (f) f.style.cssText = `width:${w}px;height:${h}px;transform:translate(${(W - w * s) / 2}px,${(H - h * s) / 2}px) scale(${s})`; };
  const s = Math.min(1, H > W ? W / 820 : Math.min(W / 1000, H / 720)); put($('#t'), s, Math.round(W / s), Math.round(H / s));
  const q = W < 700 && H > W ? W / 390 : Math.min(1.25, H / 760); put($('#p'), q, 390, Math.round(H / q)); if ($('#t')) $('#t').style.visibility = open < 0 ? '' : 'hidden';
}
let sig = '';
function draw() {
  const no = s => v ? v.players.findIndex(p => p.id === s.id) + 1 : 0, l = seats.map((s, i) => [no(s), i, s]).filter(x => x[0]).sort((a, b) => a[0] - b[0]), k = JSON.stringify([l.map(x => [x[0], x[1]]), open, v?.phase, seats[open]?.pin, n, busy]); if (k === sig) return; sig = k;
  $('#tabs').innerHTML = `<button data-v="-1" class="${open < 0 ? 'on' : ''}">平板</button>` + l.map(([a, i, s]) => `<button data-v="${i}" class="${open === i ? 'on' : ''}">${a} ${s.name}</button>`).join('');
  $('#note').textContent = open < 0 ? '平板由你按，其他人的手機會自動按。' : v?.phase === 'lobby' ? '這是他手機上看到的畫面。' : `這支手機現在由你按。${seats[open].pin ? `密碼是 ${PIN}。` : ''}按「平板」就換回自動。`;
  $('#sizes').innerHTML = [5, 6, 7, 8, 9, 10].map(x => `<button data-n="${x}" class="${x === n ? 'on' : ''}">${x}</button>`).join('');
}
$('#jumps').innerHTML = JUMP.map(([k, t, s]) => `<button data-j="${k}"><b>${t}</b><small>${s}</small></button>`).join('');
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.v) view(+d.v); else if (d.j) jump(d.j); else if (d.n) size(+d.n); else if (b.id === 'menu') $('#panel').hidden = !$('#panel').hidden; else if (b.id === 'back') $('#panel').hidden = true;
  else if (b.id === 'auto') { if (!busy) { $('#t')?.contentWindow?.hello?.(); view(-1); $('#panel').hidden = true; step().catch(x => toast(x.message)); } }
});
addEventListener('resize', fit); fresh().catch(e => toast(e.message));
