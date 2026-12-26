// 玩家畫面。資料只來自 api（伺服器或單機），這裡不放任何規則判斷以外的秘密。
import { ROLES, CARDS, PLACES, TABLE, EYE_MS } from './config.js';
import { STORIES } from './stories.js';
import { makeReveal, pace } from './reveal.js';
export function startUI(api, img) {
  const $ = q => document.querySelector(q), app = $('#app'), h = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const box = api.store ?? { getItem: k => localStorage.getItem(k), setItem: (k, x) => localStorage.setItem(k, x), removeItem: k => localStorage.removeItem(k) };
  const store = { get(k) { try { return box.getItem('gysl-' + k); } catch { return null; } }, set(k, v) { try { v == null ? box.removeItem('gysl-' + k) : box.setItem('gysl-' + k, v); } catch {} } };
  let v = null, code = null, token = null, ui = {}, key = '', last = '', busy = false, turn = false, run = 0, off = false;
  const opt = { sound: store.get('sound') !== '0', scare: store.get('scare') !== '0' };
  const blank = p => !!v.one && /^玩家\d+$/.test(p.name); // 只用一台時可以不寫名字，只叫號碼
  const nm = id => { const i = v.players.findIndex(p => p.id === id), p = v.players[i]; return !p ? '？' : blank(p) ? `${i + 1} 號` : h(p.name); }, list = ids => ids.map(nm).join('、');
  const T = () => v?.me === '@table', PH = () => !!v?.table && !T(), ONE = () => T() && !!v.one; // 數位實體版。T：這台是桌上那台裝置；PH：大家用手機時的手機；ONE：只用一台
  const mq = matchMedia('(max-width:599px),(max-height:559px)'), CP = () => T() && mq.matches; // CP：桌上那台是手機或收起來的折疊機，圓片排成兩排，不繞桌一圈
  const isHost = () => v.host === v.me, lead = () => T() || (!PH() && v.leader === v.me);

  /* ---------- 聲音：全部即時合成 ---------- */
  let ac; const audio = () => { try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); } catch {} return ac; };
  const noise = (t, dur, f, g, type = 'bandpass') => { const b = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length); const s = ac.createBufferSource(), q = ac.createBiquadFilter(), a = ac.createGain(); s.buffer = b; q.type = type; q.frequency.value = f; a.gain.value = g; s.connect(q).connect(a).connect(ac.destination); s.start(ac.currentTime + t); };
  const tone = (t, dur, f, to, g, type = 'sawtooth') => { const o = ac.createOscillator(), a = ac.createGain(), n = ac.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(to, n + dur); a.gain.setValueAtTime(g, n); a.gain.exponentialRampToValueAtTime(.001, n + dur); o.connect(a).connect(ac.destination); o.start(n); o.stop(n + dur); };
  const sfx = { shot() { noise(0, .05, 2600, .5); noise(.09, .05, 1500, .4); noise(.25, .9, 420, .22); }, ghost() { tone(2.6, 1.8, 70, 38, .4); tone(2.6, 1.8, 74, 41, .3); }, scare() { [913, 1190, 1477, 640].forEach(f => tone(0, 1.1, f, f * .6, .22)); noise(0, .9, 1800, .7, 'highpass'); tone(0, 1.2, 90, 30, .6); }, turn() { tone(0, .16, 660, 640, .12, 'sine'); tone(.17, .26, 880, 860, .12, 'sine'); }, knock() { noise(0, .06, 160, 1, 'lowpass'); } };
  const play = k => { if (opt.sound && audio()) try { sfx[k](); } catch {} };
  document.addEventListener('pointerdown', audio); try { navigator.audioSession.type = 'playback'; } catch {} // iPad 開靜音時網頁音效也要出來；切出去再回來，點一下就恢復
  const rv = makeReveal({ img, opt, audio, vibrate: p => navigator.vibrate?.(p) });

  const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2800); };
  const place = (g, i = v.round) => img(`${PLACES[i][0]}_${g}`);

  /* ---------- 桌上的東西 ---------- */
  const prop = (n, c = '', alt = '') => `<img class="${c}" src="${img(n + '.webp')}" alt="${alt}">`;
  // 這一場誰拿到車票（公開資訊）
  const riding = id => (['vote', 'voted'].includes(v.phase) ? v.d.team : ['shoot', 'load', 'develop', 'amulet', 'result', 'escape'].includes(v.phase) ? v.team : []).includes(id);
  // 一位玩家＝一枚圓片。場記板是隊長，黃色車票是上車，青色圓片是中邪
  const seat = (p, o = {}) => {
    const i = v.players.indexOf(p) + 1, me = p.id === v.me, L = p.id === v.leader && !['lobby', 'end'].includes(v.phase), X = v.possessed === p.id, T = o.tic ?? riding(p.id), sub = o.note ?? (T && v.sub === p.id && ['vote', 'voted', 'shoot'].includes(v.phase) ? '代放一張' : p.open ? '等他回來' : '');
    const say = [no(p.id), me && '你', L && '隊長', X && '中邪', T && '上車', o.say, sub].filter(Boolean).join('，'), tag = o.act ? 'button' : 'div';
    return `<${tag} class="tk ${o.cls ?? ''} ${o.act ? 'sel' : ''}" ${o.act ? `type="button" data-a="${o.act}" data-p="${p.id}" aria-pressed="${/\bon\b/.test(o.cls ?? '')}"` : 'role="img"'} aria-label="${say}" ${o.dis ? 'disabled' : ''}><span class="d ${X ? 'x' : me ? 'me' : ''}"><i>${me && !v.table ? '你' : i}</i>${L ? prop('slate', 'ld') : ''}${T ? '<em class="tic">上車</em>' : ''}${X ? `<img class="mk" src="${img('poss')}" alt="">` : ''}${o.card ?? ''}</span>${blank(p) ? v.phase === 'lobby' ? '<b class="dim">寫名字</b>' : '' : `<b>${h(p.name)}</b>`}${sub ? `<small>${sub}</small>` : ''}</${tag}>`;
  };
  let ringF = null; // 大螢幕上，圓片不排成一排，改成繞桌一圈（見 table()）
  const seats = f => T() && !CP() ? (ringF = f, '') : PH() && v.phase !== 'escape' ? '' : `<div class="seats" style="--c:${v.n <= 5 ? 5 : Math.ceil(v.n / 2)}">${v.players.map(p => seat(p, f?.(p))).join('')}</div>`;
  const shot = (c, from) => mini(c, from !== v.round && (c === 'g' || c === 'n') ? c === 'g' ? '舊靈異' : '舊正常' : undefined, from); // 洗出來的一張；上一場留下的會標「舊」
  const mini = (c, cap, i = v.round) => c === 'n' || c === 'g' ? `<span class="pol"><span class="im"><img src="${place(c, i)}" alt=""></span><span class="cap">${cap ?? (c === 'g' ? '靈異' : '正常')}</span></span>` : CARDS[c] ? `<span class="pol"><span class="im"><img src="${img(c)}" alt=""></span><span class="cap">${cap ?? CARDS[c].name}</span></span>` : `<span class="bk1">${prop('back-ph')}${cap ? `<b>${cap}</b>` : ''}</span>`;
  const small = n => prop(n, 'sm1');
  // 兩台相機：拍立得（紅色快門按得下去）和數位相機
  const camera = (photo = '', press = false) => { const dg = v.rules.mode === 'digital'; return `<div class="cam ${dg ? 'dg' : ''} ${photo ? 'has' : ''}">${prop(dg ? 'cam-digital' : 'cam-instant', 'c', dg ? '數位相機' : '拍立得相機')}${press ? '<button type="button" class="sh" data-a="develop" aria-label="按快門"></button>' : ''}${photo}</div>`; };
  // 一排照片：翻開的、蓋著的、還沒放的
  const row = (a, label) => `<div class="line" role="img" aria-label="${label}">${a.join('')}</div>`, slot = '<span class="slot"></span>';
  const btn = (a, t, o = {}) => `<button type="button" class="btn ${o.cls ?? ''}" data-a="${a}" ${o.dis ? 'disabled' : ''}>${t}</button>`;
  const nextBtn = t => lead() || isHost() ? btn('next', t) : '';
  const sw = (a, k, on, t, s, dis) => `<button type="button" class="opt" role="switch" aria-checked="${!!on}" data-a="${a}" data-k="${k}" ${dis ? 'disabled' : ''}><span><b>${t}</b>${s ? `<small>${s}</small>` : ''}</span><i></i></button>`;

  const flip = () => Math.random() < .5, two = (f, a, b) => f ? b + a : a + b; // 左右隨機
  const WHO = '一般角色只能選真的。變臉鬼兩個都可以選，膽小的收音師只能選亡者。'; // 每個被查的人看到的都一樣

  /* ---------- 首頁與大廳 ---------- */
  function home(err) {
    v = null; document.body.classList.remove('dark'); const inv = (location.hash.match(/^#(\d{5})$/) || [])[1] ?? '';
    app.innerHTML = `<div class="home"><img src="${img('hotel.webp')}" alt="夜裡的玫瑰酒店，招牌只剩鬼店兩個字亮著"><h1>鬼影實錄</h1><p>照片洗出來，總是多了一個人。</p>
<form id="f"><input type="text" id="name" maxlength="8" placeholder="你的名字" aria-label="你的名字" autocomplete="off" value="${h(store.get('name') ?? '')}">
${inv ? `<input type="hidden" id="code" value="${inv}">${btn('join', `加入 ${inv} 房`)}` : `<div class="row"><input type="text" id="code" inputmode="numeric" maxlength="5" placeholder="5 位數房號" aria-label="房號" autocomplete="off" value="${inv}"><button type="button" class="btn fix" style="width:auto" data-a="join">加入</button></div>${btn('create', '開新房間<small>各自用手機，線上玩</small>', { cls: 'b2 two2' })}${btn('table', '數位實體版<small>坐在一起，用一台裝置當桌面</small>', { cls: 'b2 tb two2' })}`}</form><button type="button" class="tx" data-a="how" style="margin-top:8px">怎麼玩</button>${err ? `<p class="rt" style="margin-top:12px">${h(err)}</p>` : ''}</div>`;
    last = '';
  }
  const link = () => api.link?.(code) ?? `${location.origin}${location.pathname}#${code}`;
  function lobby() {
    const n = v.n, H = isHost(), k = Math.max(5, n), c = TABLE[k], L = Object.keys(ROLES).filter(r => ROLES[r].camp === 'L'), D = Object.keys(ROLES).filter(r => ROLES[r].camp === 'D'), bal = v.roles.reduce((a, r) => a + ROLES[r].bal, 0), R = v.rules, pol = R.mode === 'polaroid';
    const chips = l => `<div class="rl">${l.map(r => `<button type="button" class="${v.roles.includes(r) ? 'on' : ''} ${ROLES[r].camp}" data-a="role" data-r="${r}" aria-pressed="${v.roles.includes(r)}"><img src="${img('a' + r)}" alt="" loading="lazy">${ROLES[r].name}</button>`).join('')}</div>`;
    const set = `<div class="modes">${[['polaroid', '拍立得玩法', 'cam-instant'], ['digital', '數位相機玩法', 'cam-digital']].map(([m, t, x]) => `<button type="button" data-a="mode" data-m="${m}" class="${R.mode === m ? 'on' : ''}" aria-pressed="${R.mode === m}" ${H ? '' : 'disabled'}>${prop(x)}<b>${t}</b></button>`).join('')}</div>
<div><details data-k="rules" ${ui.rules ? 'open' : ''}><summary>規則設定</summary><div>${H ? '' : '<p class="dim sm">只有房主能改。</p>'}
${sw('rule', 'eyes', R.eyes, '默認階段', '開局全員閉眼，亡者、驅魔少女等人輪流睜眼相認', !H)}${pol ? sw('rule', 'possess', R.possess, '逃跑階段與中邪', '拍到鬼之後，亡者讓一個人中邪，不能上車', !H) + sw('rule', 'possessLong', R.possessLong, '中邪到符咒解除為止', '關掉的話，只停下一次', !H) + sw('rule', 'leaderMust', R.leaderMust, '隊長一定上車', '關掉的話，隊長可以不上車，把自己的照片交給一名隊員代放', !H) + `<div><b>留一張在相機裡不洗</b><div class="pick" style="margin-top:8px">${[['out', '隊長不在車上時'], ['always', '每次都留'], ['none', '都不留']].map(([k, t]) => `<button type="button" data-a="keep" data-m="${k}" class="${R.keep === k ? 'on' : ''}">${t}</button>`).join('')}</div><p class="dim sm" style="margin-top:8px">照片自動洗勻，最後一張留下，沒有人知道是誰的。</p></div>` + sw('rule', 'oldCounts', R.oldCounts, '舊照片也算這一場', '關掉的話，洗出相機裡的舊照片只是揭曉，不影響輸贏', !H) : ''}
${pol && n <= 7 ? sw('rule', 'min3', R.min3, '每次至少 3 人上車', '原表有些場次只派 2 人', !H) : ''}${sw('rule', 'charm', R.charm, '符咒', `${n >= 7 ? '三張，第 2～4 場結束各可用一張' : '一張，由當回合隊長決定'}。查一個人是不是亡者${pol ? '，他正在中邪就順便解除' : ''}`, !H)}${n >= 7 ? `<div><b>後半場的保護</b><div class="pick" style="margin-top:8px">${[['amulet', '護身符'], ['star', '第 4 次要兩張'], ['none', '都不要']].map(([k, t]) => `<button type="button" data-a="guard" data-m="${k}" class="${R.guard === k ? 'on' : ''}">${t}</button>`).join('')}</div><p class="dim sm" style="margin-top:8px">${{ amulet: pol ? '第 3～5 場，洗出靈異照片時，隊長可以當場擋掉那一張，再繼續洗。整局一次。' : '第 3～5 場，剛好洗出一張靈異照片時，隊長可以用護身符擋掉。整局一次。', star: '第 4 場要洗出兩張靈異照片才算拍到鬼。', none: '洗出一張靈異照片就算拍到鬼。' }[R.guard]}</p></div>` : '<p class="dim sm">護身符 7 人以上才有。</p>'}
<p class="dim sm">每次小隊人數（${k} 人局）</p><div class="step">${v.sizes.map((x, i) => `<div><small>第 ${i + 1} 次</small>${H ? `<button type="button" data-a="size" data-i="${i}" data-v="${x + 1}" aria-label="第 ${i + 1} 次加一人">＋</button>` : ''}<b>${x}</b>${H ? `<button type="button" data-a="size" data-i="${i}" data-v="${x - 1}" aria-label="第 ${i + 1} 次減一人">－</button>` : ''}</div>`).join('')}</div></div></details>
<details data-k="roles" ${ui.roles ? 'open' : ''}><summary>角色：${k} 人局</summary><div><p class="dim sm">活人 ${c.live} 個、亡者 ${c.dead} 個。平衡值加總 ${bal > 0 ? '+' : ''}${bal}，越接近 0 越平均（這是設計時的估計，要靠試玩驗證）。</p>${H ? btn('roleReset', '用建議組合', { cls: 'b2' }) : ''}<h3>活人</h3>${chips(L)}<h3>亡者</h3>${chips(D)}</div></details></div>`;
    if (T()) return set;
    return [`<main class="lob"><div class="code"><p>房號</p><b>${code}</b>${ui.qr ? api.qr(link()) : ''}</div><div class="row">${btn('copy', '邀請朋友', { cls: 'b2' })}${btn('qr', ui.qr ? '收起 QR 碼' : 'QR 碼', { cls: 'b2' })}</div>
<div class="seats" style="--c:5">${v.players.map(p => `<div class="sw">${seat(p, { note: p.id === v.host ? '房主' : '' })}${H && p.id !== v.me ? `<button type="button" class="kx" data-a="kick" data-p="${p.id}" aria-label="移除 ${h(p.name)}">✕</button>` : ''}</div>`).join('')}</div>
${set}</main>`,
      `${H ? btn('start', v.rolesProblem ? h(v.rolesProblem) : '開始', { dis: !!v.rolesProblem }) : `<p class="cue">等房主 ${nm(v.host)} 開始</p>`}<div class="row"><button type="button" class="tx" data-a="how">說明</button><button type="button" class="tx" data-a="leave">離開房間</button></div>`];
  }

  /* ---------- 遊戲畫面：桌上只有指示物，文字都在「說明」那本小冊 ---------- */
  function topbar() {
    const [mine, txt] = now(), star = i => i === 3 && v.n >= 7 && v.rules.guard === 'star', ch = v.charm?.left ?? 0, bell = v.amulet && !v.amulet.used, film = v.film?.length ?? 0;
    const rounds = v.sizes.map((x, i) => { const r = v.results[i], cur = i === v.round && !r; return `<button type="button" class="rp ${r ?? ''} ${cur ? 'cur' : ''}" data-a="rd" data-i="${i}" aria-label="第 ${i + 1} 場 ${PLACES[i][1]}，${r ? r === 'ghost' ? '拍到鬼' : '正常' : `${x} 人上車`}${cur ? '，現在這一場' : ''}"><span class="im">${r || cur ? `<img src="${place(r === 'ghost' ? 'g' : 'n', i)}" alt="">` : ''}${cur && v.reject ? `<i class="rej">${'✕'.repeat(v.reject)}</i>` : ''}</span><span class="cap">${r === 'ghost' ? '有鬼' : r === 'normal' ? '正常' : `${x} 人${star(i) ? '＊' : ''}`}</span></button>`; }).join('');
    return `<div class="top">${PH() ? '' : `<div class="rounds">${rounds}</div>`}<div class="cr"><div class="cue ${mine ? 'mine' : ''}" role="status">${txt}</div>${(ch || bell || film) && !PH() ? `<div class="sup" role="img" aria-label="${[ch && `符咒 ${ch} 張`, bell && '護身符還在', film && `相機裡有 ${film} 張舊照片`].filter(Boolean).join('，')}">${prop('talisman').repeat(ch)}${bell ? prop('bell', v.round < 2 ? 'zz' : '') : ''}${film ? `<span class="flm">${prop('back-ph')}<b>${film}</b></span>` : ''}</div>` : ''}</div></div>`;
  }
  const wait = ids => ids.length > 2 ? `等 ${ids.length} 個人` : `等 ${list(ids)}`, rest = done => v.players.map(p => p.id).filter(i => !done.includes(i));
  // 桌上唯一的一句話：輪到你做什麼，或現在在等誰。[是不是輪到你, 文字]
  function now() {
    if (PH()) return phoneNow(); if (T()) return tableNow();
    const d = v.d ?? {}, L = lead(), nx = t => L || isHost() ? [true, t] : [false, `${t}，等 ${nm(v.leader)}`];
    switch (v.phase) {
      case 'night': return d.ready.includes(v.me) ? [false, `${wait(rest(d.ready))} 看身分`] : [true, ui.seen ? '記好了，蓋回去' : '翻開你的身分牌'];
      case 'eyes': return [false, d.steps[d.i].o];
      case 'team': { if (!L) return [false, `等隊長 ${nm(v.leader)} 選人`]; const t = ui.team ?? [], k = v.size - t.length; return [true, k > 0 ? t.length || v.mustLead ? `點圓片發車票，還有 ${k} 張` : `派 ${k} 個人上車，你可以不上車` : v.subOn && !t.includes(v.me) && !ui.sub ? '你沒上車，照片交給誰放？' : '名單好了，開始投票']; }
      case 'vote': return d.voted.includes(v.me) ? [false, `${wait(rest(d.voted))} 投票`] : [true, '這些人可以上車嗎？'];
      case 'voted': return nx(d.pass ? '過半同意，出發' : '沒過半，換隊長');
      case 'shoot': return d.slots.includes(v.me) && !d.done.includes(v.me) ? [true, d.slots.filter(i => i === v.me).length > 1 ? '兩副照片，各選一張' : '選一張照片放進相機'] : [false, `${wait([...new Set(d.slots)].filter(i => !d.done.includes(i)))} 放照片`];
      case 'load': return L ? [true, `相機裡有 ${v.film.length} 張舊照片，放哪裡？`] : [false, `等隊長 ${nm(v.leader)} 放舊照片`];
      case 'develop': return d.full ? nx(v.rules.mode === 'digital' ? '照片出來了' : d.hit ? '拍到鬼了' : '這一場的照片出完了') : L ? [true, d.saved && d.shown.at(-1) === 'g' ? '擋掉了，繼續按快門' : '按紅色快門'] : [false, `等隊長 ${nm(v.leader)} 按快門`];
      case 'amulet': return L ? [true, '用護身符擋掉這張嗎？'] : [false, `等隊長 ${nm(v.leader)} 決定護身符`];
      case 'result': { const x = v.history.at(-1); return nx(x.result === 'ghost' ? '這一場拍到鬼' : x.saved ? '護身符擋掉了' : x.result === 'void' ? '重拍，這一場不算' : '這一場正常'); }
      case 'charm': { const U = v.charm.user; return d.step === 'push' ? d.target === v.me ? [true, `${nm(U)} 用符咒查你，選一個`] : [false, `等 ${nm(d.target)} 回答符咒`] : U === v.me ? [true, d.step === 'say' ? '看答案，再公開說結果' : '符咒用在誰身上？'] : [false, `等 ${nm(U)} ${d.step === 'say' ? '說結果' : '用符咒'}`]; }
      case 'escape': return d.mine ? [false, `${wait(rest(d.done))} 選人`] : [true, '選一個人，別讓旁邊看到'];
      case 'escaped': return nx(v.d.p === v.me ? '你中邪了' : `${nm(v.d.p)} 中邪了`);
      case 'hunt': return d.hunter === v.me ? [true, '誰是驅魔少女？'] : [false, `等 ${nm(d.hunter)} 指認驅魔少女`];
      case 'end': return isHost() ? [true, '這一局結束了'] : [false, '等房主開下一局'];
    }
  }
  function phoneNow() {
    const d = v.d ?? {}, L = v.leader === v.me, on = v.team.includes(v.me);
    switch (v.phase) {
      case 'night': return d.ready.includes(v.me) ? [false, '看好了，等其他人'] : [true, ui.seen ? '記好了，蓋回去' : '翻開你的身分牌'];
      case 'eyes': return [false, '手機蓋在桌上，聽旁白'];
      case 'team': return L ? [true, '你是隊長，在桌上那台派票'] : [false, '一起討論，再用投票卡表決'];
      case 'vote': return [false, '用投票卡表決'];
      case 'shoot': return d.slots.includes(v.me) && !d.done.includes(v.me) ? [true, d.slots.filter(i => i === v.me).length > 1 ? '兩副照片，各選一張' : '選一張照片放進相機'] : [false, on ? '放好了，看桌上' : '你沒有上車，看桌上'];
      case 'charm': return d.step === 'push' && d.target === v.me ? [true, '符咒查到你，選一個'] : d.step === 'say' && v.charm.user === v.me ? [true, '看答案，再開口說結果'] : [false, '看桌上'];
      case 'escape': return d.mine ? [false, '選好了，等其他人'] : [true, '選一個人，別讓旁邊看到'];
      case 'escaped': return [false, d.p === v.me ? '你中邪了，不能上車' : '看桌上'];
      case 'end': return [false, '這一局結束了'];
      default: return [false, L ? '你是隊長，看桌上' : '看桌上'];
    }
  }
  const who = l => l.length > 3 ? `還有 ${l.length} 人` : `還差 ${l.map(i => v.players.findIndex(p => p.id === i) + 1).join('、')} 號`; // 桌上那台：一眼看出還差誰
  const no = id => { const i = v.players.findIndex(p => p.id === id); return `${i + 1} 號${i < 0 || blank(v.players[i]) ? '' : ' ' + nm(id)}`; };
  function tableNow() {
    const d = v.d ?? {}, l = no(v.leader);
    switch (v.phase) {
      case 'night': return [false, `用手機翻開身分牌，${who(rest(d.ready))}`];
      case 'eyes': return [false, '默認階段'];
      case 'team': { const t = ui.team ?? [], k = v.size - t.length; return [true, k > 0 ? t.length || v.mustLead ? `隊長 ${l}，還要派 ${k} 張車票` : `隊長 ${l}，派 ${v.size} 人，自己可以不上車` : v.subOn && !t.includes(v.leader) && !ui.sub ? '隊長沒上車，照片交給誰放？' : v.reject >= v.maxReject ? '名單好了，這一隊直接出發' : '名單好了，用投票卡表決']; }
      case 'vote': return [true, '用投票卡表決，過半才出任務'];
      case 'shoot': return [false, `看手機放照片，${who([...new Set(d.slots.filter(i => !d.done.includes(i)))])}`];
      case 'load': return [true, `${v.one ? '放回桌上，' : ''}隊長 ${l}，舊照片放哪裡？`];
      case 'develop': return [true, d.full ? d.hit && v.rules.mode !== 'digital' ? '拍到鬼了' : '照片出完了' : d.saved && d.shown.at(-1) === 'g' ? '擋掉了，繼續按快門' : d.shown.length ? `隊長 ${l}，還有照片沒看` : `${v.one ? '放回桌上，' : ''}隊長 ${l}，按紅色快門`];
      case 'amulet': return [true, `隊長 ${l}，用護身符擋掉嗎？`];
      case 'charm': { const U = no(v.charm.user); return [d.step !== 'push', d.step === 'push' ? `${no(d.target)}，看手機回答` : d.step === 'say' ? v.one ? `${U}，公開說結果` : `${U} 看手機，再公開說結果` : `${U}，符咒用在誰身上？`]; }
      case 'escape': return [false, `每個人都看手機選一個人，${who(rest(d.done))}`];
      case 'escaped': return [true, `${no(d.p)} 中邪了`];
      case 'hunt': return [true, `厲鬼 ${no(d.hunter)}，誰是驅魔少女？`];
      case 'end': return [true, '這一局結束了'];
    }
    const x = v.history.at(-1); return [true, x.result === 'ghost' ? '這一場拍到鬼' : x.saved ? '護身符擋掉了' : x.result === 'void' ? '重拍，這一場不算' : '這一場正常'];
  }
  const mem = {}, stamp = (t, c) => `<p class="stamp ${c}">${t}</p>`;
  const vt = (a, y, t, c = '', on, dis) => `<button type="button" class="vt ${c}" data-a="${a}" data-y="${y}" ${dis ? 'disabled' : ''} ${on == null ? '' : `aria-pressed="${on}"`}>${t}</button>`;
  const S = {
    // 大家用手機時，手機沒事做的畫面：大大的號碼和身上的指示物
    idle() { const p = v.players.find(x => x.id === v.me); return [`<div class="mid me1">${seat(p)}</div>`, '']; },
    night() {
      const d = v.d.ready;
      if (T()) return [`<div class="mid stage"><span class="card1">${prop('back-id')}</span></div>${seats(p => ({ card: d.includes(p.id) ? small('back-id') : '' }))}`, ''];
      return [`<div class="mid stage"><button type="button" class="card1" data-a="id" aria-label="翻開身分牌">${prop('back-id')}</button></div>${seats(p => ({ card: d.includes(p.id) ? small('back-id') : '', say: d.includes(p.id) ? '看好了' : '' }))}`, d.includes(v.me) ? '' : ui.seen ? btn('ready', '我看好了') : btn('id', '翻開')];
    },
    eyes() {
      const st = v.d.steps[v.d.i], L = ui.look; document.body.classList.add('dark');
      if (PH()) return [`<div class="mid eye"><span class="lid"></span><p>眼睛閉好，聽旁白</p></div>`, ''];
      if (T()) { const b = `<div class="votes">${vt('eyeP', 0, ui.pause ? '繼續' : '暫停')}${vt('eyeR', 0, '再唸一次')}${vt('eyeN', 0, '下一步')}</div>`, m = `<div class="mid eye"><span class="lid ${st.see ? 'open' : ''}"></span><p class="told">${st.t}</p></div>`; return CP() ? [m + b, ''] : [m + seats(() => ({})), b]; }
      return [`<div class="mid eye"><button type="button" class="hold" data-hold aria-label="按住睜眼"><span class="lid ${L ? 'open' : ''}"></span></button><p>${L ? L.mine ? L.text : '現在不是你睜眼' : st.see ? '按住眼睛，看看是不是你' : '眼睛閉好'}</p></div>${seats(p => ({ cls: L?.mine ? L.ids.includes(p.id) ? 'on' : 'off' : '' }))}`, ''];
    },
    team() {
      const me = lead(), I = T() ? v.leader : v.me, t = ui.team ??= v.mustLead ? [I] : [], out = v.subOn && !t.includes(I), size = v.size, left = me ? size - t.length : size;
      const full = t.length === size, ask = me && full && out, ok = full && (!out || !!ui.sub), mid = `<div class="mid duo"><span class="pol spot"><span class="im"><img src="${place('n')}" alt=""></span><span class="cap">${v.place[1]}<small>${v.place[2]}</small></span></span>${ask ? `<div class="use subs">${t.map(i => `<button type="button" class="vt ${ui.sub === i ? 'on' : ''}" data-a="sub" data-p="${i}" aria-pressed="${ui.sub === i}">${nm(i)}代放</button>`).join('')}</div>` : `<div class="tics" role="img" aria-label="還有 ${left} 張車票">${Array(size).fill().map((_, i) => `<em class="tic ${i < left ? '' : 'gone'}">上車</em>`).join('')}</div>`}</div>`;
      if (!me) return [mid + seats(), ''];
      return [mid + seats(p => ({ act: 'pick', tic: t.includes(p.id), cls: t.includes(p.id) ? 'on' : p.id === v.possessed ? 'off' : '', dis: p.id === v.possessed || (v.mustLead && p.id === I), note: ui.sub === p.id && ask ? '代放一張' : undefined })),
        T() && v.reject < v.maxReject ? `<div class="votes">${vt('verdict', 1, '出任務', 'y', null, !ok)}${vt('verdict', 0, '沒過，換隊長', '', null, !ok)}</div>` : btn('team', v.reject >= v.maxReject ? '直接出發' : '開始投票', { dis: !ok })];
    },
    vote() {
      if (T()) return [`<div class="mid duo votes big2">${[[1, 'vote-go', '出任務'], [0, 'vote-no', '沒過，換隊長']].map(([y, n, t]) => `<button type="button" class="card1 vc" data-a="verdict" data-y="${y}" aria-label="${t}">${prop(n)}<b>${t}</b></button>`).join('')}</div>${seats()}`, '<button type="button" class="tx" data-a="redo">改名單</button>'];
      if (PH()) return S.idle();
      const m = v.d.mine, c = (y, n, t) => `<button type="button" class="card1 vc ${m === y ? 'on' : m == null ? '' : 'low'}" data-a="vote" data-y="${+y}" aria-pressed="${m === y}" aria-label="${t}">${prop(n)}</button>`;
      return [`<div class="mid duo votes">${c(true, 'vote-go', '出發')}${c(false, 'vote-no', '反對')}</div>${seats(p => ({ card: v.d.voted.includes(p.id) ? small('back-vote') : '', say: v.d.voted.includes(p.id) ? '投好了' : '' }))}`, ''];
    },
    voted() {
      const d = v.d; return [`<div class="mid duo tally"><div class="${d.pass ? '' : 'low'}">${prop('vote-go', '', '出發')}<b>${d.yes}</b></div><div class="${d.pass ? 'low' : ''}">${prop('vote-no', '', '反對')}<b>${v.n - d.yes}</b></div></div>${seats(p => ({ card: small(d.votes[p.id] ? 'vote-go' : 'vote-no'), say: d.votes[p.id] ? '投出發' : '投反對', cls: d.votes[p.id] ? 'yes' : 'no' }))}`, nextBtn(d.pass ? '出發' : '換隊長')];
    },
    shoot() {
      const d = v.d, mine = d.slots.filter(i => i === v.me).length, k = d.slots.filter(i => d.done.includes(i)).length, S1 = seats(p => ({ card: d.done.includes(p.id) ? small('back-ph') : '', say: d.done.includes(p.id) ? '放好了' : '' }));
      if (PH() && (!mine || d.done.includes(v.me))) return S.idle();
      if (!mine || d.done.includes(v.me)) return [`<div class="mid">${camera()}${row(d.slots.map((_, i) => i < k ? mini('') : slot), `相機收到 ${k} 張，一共 ${d.slots.length} 張`)}</div>${S1}`, ''];
      const g = ui.g ??= Array(mine).fill(null), sp = v.cards, one = (i, x, G) => `<button type="button" class="pol ${x === !!G ? 'on' : ''}" data-a="ph" data-i="${i}" data-g="${G}" aria-pressed="${x === !!G}"><span class="im"><img src="${place(G ? 'g' : 'n')}" alt=""></span><span class="cap">${G ? '靈異' : '正常'}</span></button>`;
      return [`<div class="mid"><div class="${mine > 1 ? 'decks' : 'decks o'}">${g.map((x, i) => `<div>${mine > 1 ? `<em class="lb">${i ? '隊長的' : '你的'}</em>` : ''}<div class="two">${one(i, x, 0)}${one(i, x, 1)}</div></div>`).join('')}</div>${sp ? `<button type="button" class="spc ${ui.sp ? 'on' : ''}" data-a="sp" aria-pressed="${!!ui.sp}">${prop('back-ph')}<b>${ui.sp ? '專屬卡也放' : '加放專屬卡'}</b></button>` : ''}</div>${S1}`, btn('shoot', '放進相機', { dis: g.includes(null) })];
    },
    load() { // 相機裡有舊照片：整疊放最上面或最下面。沒有人看得到內容
      const n = v.film.length, c = (y, t, u) => `<button type="button" class="vt" data-a="load" data-y="${y}">${t}<small>${u}</small></button>`;
      return [`<div class="mid duo"><div class="stk" role="img" aria-label="舊照片 ${n} 張">${prop('back-ph').repeat(Math.min(n, 4))}<b>舊照片 ${n} 張</b></div>${lead() ? `<div class="use ld2">${c(1, '放最上面', '這一場先洗出來')}${c(0, '放最下面', '繼續留在相機裡')}</div>` : ''}</div>${seats()}`, ''];
    },
    develop() {
      const d = v.d;
      if (v.rules.mode === 'digital') return [`<div class="mid">${camera()}<div class="fan n${d.shown.length}">${d.shown.map(x => mini(x)).join('')}</div></div>${seats()}`, nextBtn('繼續')];
      const resume = d.saved && !d.full && d.shown.at(-1) === 'g', N = d.shown.length, n = resume ? 0 : N, c = d.shown[N - 1], at = d.from[N - 1], pic = c === 'n' || c === 'g', old = N && at !== v.round; // resume：剛用護身符擋掉，接著洗
      const go = d.full ? 0 : Math.min(d.todo, d.left), rest = d.stop ? 0 : d.left - go; // go：這一場還要洗幾張；rest：會留在相機裡的
      const out = n ? `<span class="pol dev" id="ph${n}"><span class="im"><img src="${pic ? place('n', at) : img(c)}" alt=""><img class="g" src="${pic ? place(c, at) : img(c)}" alt=""></span><span class="cap"><span>${pic ? PLACES[at][1] + (old ? '（舊）' : '') : CARDS[c].name}</span><span class="late ${c === 'g' ? 'gst' : ''}">${pic ? c === 'g' ? '有鬼' : '正常' : '專屬卡'}</span></span></span>` : '';
      return [`<div class="mid">${camera(out, !d.full && lead())}${row([...d.shown.slice(0, n ? -1 : undefined).map((x, i) => shot(x, d.from[i])), ...(n ? [slot] : []), ...Array(go).fill(mini('')), ...(rest ? [mini('', `留 ${rest} 張`)] : [])], `已經出 ${N} 張，還要出 ${go} 張，相機裡會留 ${rest} 張`)}</div>${seats()}`, d.full ? `<div class="late">${nextBtn('繼續')}</div>` : T() && !n && !resume ? '' : lead() ? `<div class="${n ? 'late' : ''}">${btn('develop', n ? '再按快門，看下一張' : '按快門', { cls: 'red' })}</div>` : ''];
    },
    amulet() {
      return [`<div class="mid duo">${prop('bell', 'bell', '護身符')}<div class="fan n${Math.max(2, v.d.shown.length)}">${v.d.shown.map((c, i) => shot(c, v.d.from[i])).join('')}</div></div>${seats()}`, lead() ? `<div class="votes">${vt('amulet', 1, v.rules.mode === 'digital' ? '用掉' : '擋掉，繼續洗')}${vt('amulet', 0, '先不用')}</div>` : ''];
    },
    result() {
      const x = v.history.at(-1), g = x.result === 'ghost', all = [...x.cards.map((c, i) => shot(c, x.from[i])), ...(x.exposed ? x.exposed.map((c, i) => shot(c, x.exposedFrom[i])) : x.left ? [mini('', `留 ${x.left} 張`)] : [])];
      return [`<div class="mid"><div class="fan n${all.length}">${all.join('')}</div>${stamp(g ? '拍到鬼' : x.result === 'void' ? '作廢' : '正常', g ? 'g' : x.result === 'void' ? 'v' : 'n')}${x.saved ? prop('bell', 'bell s') : ''}${v.blackoutNext ? '<p class="cue">下一場停電，符咒和專屬卡不能用</p>' : ''}</div>${seats()}`, nextBtn({ team: x.result === 'void' ? '換隊長，重拍' : `下一場，${PLACES[Math.min(4, v.round + 1)][1]}`, charm: '接著用符咒', escape: '接著中邪', hunt: '最後一關', end: '看結局' }[v.d?.to] ?? '繼續')];
    },
    charm() {
      const d = v.d, me = T() || v.charm.user === v.me, t = d.target, X = v.possessed, fu = `<div class="mid">${prop('talisman', 'fu', '符咒')}</div>`, S1 = seats(p => ({ card: p.id === v.charm.user ? small('talisman') : '', say: p.id === v.charm.user ? '拿著符咒' : '', cls: p.id === t && d.step !== 'pick' ? 'on' : '' }));
      const duo = x => `<div class="mid duo">${prop('talisman', 'fu', '符咒')}<div class="use">${x}</div></div>${S1}`;
      if (PH() && !(d.step === 'push' && t === v.me)) return d.step === 'say' && v.charm.user === v.me ? [duo('<button type="button" class="vt y" data-a="id">看答案</button>'), ''] : S.idle();
      if (d.step === 'pick' && me) return [`<div class="mid duo">${prop('talisman', 'fu', '符咒')}${X ? `<p class="fx">${X === v.charm.user ? '你中邪了，選自己可以解除，但不會查驗' : `${nm(X)} 正在中邪，查他就順便解除`}</p>` : ''}</div>${seats(p => { const o = d.targets.includes(p.id); return { act: 'cp', cls: ui.c === p.id ? 'on' : o ? '' : 'off', dis: !o, card: ui.c === p.id ? small('talisman') : '' }; })}`,
        btn('charmCheck', ui.c && ui.c === X ? X === v.charm.user ? '解除自己的中邪' : '查他，順便解除' : '查他', { dis: !ui.c }), '<button type="button" class="tx" data-a="charmSkip">這次不用</button>'];
      if (d.step === 'push' && t === v.me) { const f = ui.f2 ??= { x: flip() }; return [duo(two(f.x, vt('push', 1, '亡者'), vt('push', 0, '活人')) + `<p class="dim sm">${WHO}</p>`), '']; }
      if (d.step === 'say' && me) return [duo((T() ? '' : '<button type="button" class="vt y" data-a="id">看答案</button>') + vt('told', 1, '說他是亡者') + vt('told', 0, '說他不是')), ''];
      return [fu + S1, ''];
    },
    escape() {
      const d = v.d, mine = d.mine; document.body.classList.add('dark');
      if (T()) return [`<div class="mid"><span class="card1 nite">${prop('back-ph')}</span></div>${seats(p => ({ cls: v.team.includes(p.id) ? '' : 'off', card: d.done.includes(p.id) ? small('back-ph') : '' }))}`, ''];
      return [`<div class="mid"><span class="card1 nite">${prop('back-ph')}</span></div>${seats(p => { const ok = v.team.includes(p.id); return { act: 'dk', tic: false, cls: (mine ?? ui.k) === p.id ? 'on' : ok ? '' : 'off', dis: !!mine || !ok }; })}`, mine ? '' : btn('dark', '就選他', { dis: !ui.k })];
    },
    escaped() { return [`<div class="mid"><span class="card1 pc"><img src="${img('poss')}" alt="中邪：一隻蒼白的手蓋在另一隻手上"><b>中邪</b></span></div>${seats(p => ({ cls: p.id === v.d.p ? 'on' : '' }))}`, nextBtn(v.d.to === 'charm' ? '接著用符咒' : `下一場，${PLACES[Math.min(4, v.round + 1)][1]}`)]; },
    hunt() {
      const m = T() || v.d.hunter === v.me, I = v.d.hunter; return [`<div class="mid duo"><span class="pol"><span class="im"><img src="${img('a19')}" alt=""></span><span class="cap">厲鬼老闆娘</span></span><span class="pol"><span class="im"><img src="${img('a07')}" alt=""></span><span class="cap">驅魔少女？</span></span></div>${seats(p => m ? { act: 'hk', cls: ui.h === p.id ? 'on' : p.id === I ? 'off' : '', dis: p.id === I } : { cls: p.id === v.d.hunter ? 'on' : '' })}`, m ? btn('hunt', '就是他', { dis: !ui.h, cls: 'red' }) : ''];
    },
    end() {
      const D = v.winner === 'D', END = { ghosts: ['亡者獲勝', '老闆娘把照片夾進登記簿，一格一格寫上你們的名字。主桌的空椅子坐滿了。玫瑰酒店，今晚客滿。'], hunt: ['亡者逆轉', '老闆娘走到她面前，客氣地笑了笑：「原來是你。」只有她看得見出去的門。她一被留下，門就不見了。'], survive: ['活人獲勝', '櫃檯的鈴自己響了一聲，門開了，外面天剛亮。車開了十分鐘，司機的手機響了：「你們怎麼開走了？我們還在便利商店等。」'] }[v.how], f = ui.f ??= {};
      const ask = (k, q, o) => `<div><h3>${q}</h3><div class="pick" style="margin-top:8px">${o.map(([val, t]) => `<button type="button" data-a="fb" data-k="${k}" data-v="${val}" class="${String(f[k]) === String(val) ? 'on' : ''}">${t}</button>`).join('')}</div></div>`;
      return [`${stamp(END[0], D ? 'g' : 'n')}<div class="rv">${v.players.map(p => `<div class="${ROLES[p.role].camp}"><img src="${img('a' + p.role)}" alt=""><b>${nm(p.id)}</b><br>${ROLES[p.role].name}${v.hunted === p.id ? '<br>被指認' : ''}${p.role === '30' && !D ? `<br>${v.haunted.includes(p.id) ? '中邪過，一起贏' : '沒中邪過，算輸'}` : ''}</div>`).join('')}</div>
<details><summary>後來怎麼了</summary><div><p class="hand">${END[1]}</p></div></details>
${T() ? '' : v.fed ? `<p class="say">收到你的意見了，謝謝。（${v.fedCount} 份）</p>` : `<div class="end">${ask('fun', '好不好玩？', [[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5 很好玩']])}${ask('pace', '節奏', [['太拖', '太拖'], ['剛好', '剛好'], ['太快', '太快']])}${ask('again', '想再玩一局嗎？', [['想', '想'], ['看情況', '看情況'], ['不想', '不想']])}<div><h3>哪裡看不懂、無聊或不公平？</h3><textarea id="ftext" style="margin-top:8px" maxlength="600" aria-label="意見">${h(f.text)}</textarea></div>${btn('feedback', '送出意見', { dis: !f.fun, cls: 'b2' })}</div>`}
${isHost() ? btn('export', `複製試玩紀錄（${v.fedCount} 份意見）`, { cls: 'b2' }) : ''}`, isHost() ? btn('again', '再玩一局') : ''];
    },
  };

  /* ---------- 蓋在上面的頁面 ---------- */
  function sheet(html, cls = '') { const o = $('#ov'); o.innerHTML = `<div class="ov ${cls}"><div><button type="button" class="x" data-a="close">關閉</button>${html}</div></div>`; o.querySelector('.x').focus({ preventScroll: true }); }
  const close = () => { $('#ov').innerHTML = ''; pad = pinOk = null; };
  // 角色卡先整批載好，再用記憶體裡的圖顯示：不會等圖，網路紀錄也看不出是哪一張
  const cards = {};
  const warm = () => v.roles.forEach(async r => { if (cards[r] !== undefined) return; cards[r] = null; for (let i = 0; i < 4; i++) { try { const q = await fetch(img(`c${r}.webp`)); if (!q.ok) throw 0; cards[r] = URL.createObjectURL(await q.blob()); return; } catch { await new Promise(z => setTimeout(z, 1500)); } } delete cards[r]; });
  let pad = null, pinOk = null, asking = false, pinned = null;
  // 密碼鍵盤。mode：enter 輸入、set 第一次設、new 改密碼。畫面對每個人都一樣
  function drawPad() {
    const P = pad, t = P.mode === 'enter' ? '輸入密碼' : P.first ? '再按一次' : P.mode === 'new' ? '設新的 4 位數密碼' : '設一組 4 位數密碼', n = P.val.length, see = P.id && P.mode === 'set'; // see：輪到誰設密碼時直接看得到數字，就不用按兩次
    const dots = `<p class="dots ${see ? 'see' : ''}" role="status" aria-label="已輸入 ${n} 位">${Array.from({ length: Math.max(4, n) }, (_, i) => `<i class="${i < n ? 'on' : ''}">${see ? P.val[i] ?? '' : ''}</i>`).join('')}</p><p class="msg" role="alert">${P.msg ?? ''}</p>`;
    sheet(`<div class="pad ${P.id ? 'who1' : ''}"><div class="pt">${P.id ? head(P.id, t, P.hand, P.fresh) : `<h2>${t}</h2>`}${dots}</div><div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, 'B'].map(k => `<button type="button" data-a="key" data-k="${k}" ${k === 'C' ? 'aria-label="清除"' : k === 'B' ? 'aria-label="刪一位"' : ''}>${k === 'C' ? '清除' : k === 'B' ? '⌫' : k}</button>`).join('')}</div>${P.man ? btn('unlock', '打開', { dis: n < 4 }) : ''}<p class="dim">${P.mode !== 'enter' ? '每次看身分牌都要輸入，別讓旁邊看到。' : v.master ? '忘記密碼可以用萬用碼。' : ''}</p></div>`, P.hand ? 'hand' : ''); P.fresh = false;
  }
  // 傳給下一位時，最上面那一塊：大大的號碼和要做什麼
  const head = (id, t, hand, fresh) => `<div class="hd ${fresh ? 'new' : ''}">${seat(v.players.find(p => p.id === id), { tic: false })}<h2>${hand ? `請交給 ${no(id)}<br>` : ''}<span>${t}</span></h2></div>`;
  const openPad = (mode, o) => { pad = { mode, val: '', old: pinOk, ...o }; drawPad(); };
  function press(k) {
    const P = pad; if (!P || P.wait) return; P.msg = ''; if (k === 'C') P.val = ''; else if (k === 'B') P.val = P.val.slice(0, -1); else if (P.val.length < (P.mode === 'enter' ? 12 : 4)) P.val += k;
    if (P.val.length === 4 && ((P.mode === 'enter' && !P.man) || (P.id && P.mode === 'set'))) { drawPad(); return unlock(); }
    if (P.mode !== 'enter' && P.val.length === 4) { if (!P.first) { P.first = P.val; P.val = ''; } else if (P.first === P.val) return unlock(); else Object.assign(P, { first: null, val: '', msg: '兩次不一樣，重新設一次' }); }
    drawPad();
  }
  async function unlock() {
    if (asking) return; asking = true; const P = pad; if (P) { if (P.val.length < 4) { asking = false; return; } P.wait = true; }
    try { if (P?.cb) { const r = await api.peek(code, P.tok, P.val); if (pad === P) { close(); if (P.mode === 'set' && v.pins && !v.pins.includes(P.id)) v.pins.push(P.id); P.cb(r, P.val, P.mode === 'set'); } return; } const r = P?.mode === 'new' ? await api.peek(code, token, P.old, P.val) : await api.peek(code, token, P?.val); if (pad !== P) return; pinOk = P?.val ?? null; pinned = token; pad = null; ui.seen = true; draw(); identity(r); if (P?.mode === 'new') toast('密碼改好了'); }
    catch (e) { if (P && pad === P) { Object.assign(P, { wait: false, val: '', first: null, man: P.mode === 'enter' && v.master, msg: e.message || '連不上，再試一次' }); drawPad(); } else toast(e.message || '連不上，再試一次'); } finally { asking = false; }
  }
  const about = r => {
    const s = r.self, R = ROLES[s.role], D = s.camp === 'D', names = a => `<div class="names">${a.map(i => `<b>${nm(i)}</b>`).join('')}</div>`;
    const now = r.answer != null ? `<p class="say">${nm(r.target)} 選的是「${r.answer ? '亡者' : '活人'}」。只有你知道，你可以照實說，也可以說謊。</p>` : r.mates?.length ? `<div><h3>同伴選了誰</h3>${r.mates.map(m => `<p>${nm(m[0])} 選 ${nm(m[1])}</p>`).join('')}</div>` : '';
    return { now, pic: `<div class="idc"><img src="${cards[s.role] || img(`c${s.role}.webp`)}" alt="${R.name}的身分牌"></div>`, name: `<h2 class="idn"><small>No. ${s.role}</small>${R.name}<span class="tag ${s.camp}">${D ? '亡者' : '活人'}</span></h2>`, text: `${s.notes.map(n => `<div><h3>${n.text}</h3>${n.ids.length ? names(n.ids) : ''}${n.hidden ? '<p class="dim sm" style="margin-top:6px">場上還有一個無影鬼，你看不到。</p>' : ''}</div>`).join('')}
<div><h3>能力</h3><p>${R.text}</p></div><div><h3>怎麼贏</h3><p>${D ? '三次拍到鬼，或在最後認出驅魔少女。' : '拍到三次正常照片，而且驅魔少女不能被厲鬼認出來。'}</p></div>${s.later && !v.one ? '<p class="dim">默認階段結束後，這裡會多出你知道的事。</p>' : ''}${s.card ? `<div><h3>專屬卡：${CARDS[s.card].name}</h3><p>${CARDS[s.card].text}上車拍照時可以偷偷多放進去，整局一次。</p></div>` : ''}
<div><h3>你的故事</h3><p class="say">${STORIES[s.role]}</p></div>` };
  };
  function identity(r) {
    const s = r.self, a = about(r); sheet(`${a.now}${a.pic}${a.name}${a.text}${btn('close', '蓋回去')}<button type="button" class="tx" data-a="newpin">改密碼</button>`, 'idv');
    const im = $('#ov .idc img'); im.addEventListener('error', () => { im.src = img(`c${s.role}.webp`) + '?again'; }, { once: true });
  }

  /* ---------- 說明小冊：這一步、怎麼玩、角色、紀錄、設定 ---------- */
  const TABS = () => v && v.phase !== 'lobby' ? [['now', '這一步'], ['how', '怎麼玩'], ['who', '角色'], ['rec', '紀錄'], ['set', '設定']] : [['how', '怎麼玩'], ...(v ? [['who', '角色']] : []), ['set', '設定']];
  let tab = 'how';
  function book(t, flip) {
    const T = TABS(), a = T.findIndex(x => x[0] === tab), b = T.findIndex(x => x[0] === t), old = flip && $('#ov .leaf'), back = b < a; tab = t; if (t === 'now') { store.set('read-' + v.phase, '1'); mem[v.phase] = 1; $('.bkb')?.classList.remove('new'); }
    const leaf = `<div class="leaf" tabindex="0">${{ now: pNow, how: pHow, who: pWho, rec: records, set: pSet }[t]()}</div>`;
    if (old && b !== a) { const g = old.cloneNode(true); g.classList.add('go', back ? 'bw' : 'fw'); g.inert = true; g.scrollTop = 0; $('#ov .leaf').outerHTML = leaf; $('#ov .pg').append(g); g.addEventListener('animationend', () => g.remove()); setTimeout(() => g.remove(), 700); $('#ov .tabs').innerHTML = tabs(T); $('#ov .tabs .on')?.focus({ preventScroll: true }); return; }
    const y = $('#ov .bk') && tab === t ? $('#ov .leaf')?.scrollTop : 0;
    $('#ov').innerHTML = `<div class="ov bk" role="dialog" aria-label="說明"><div class="bkw"><div class="bkh"><b>說明</b><button type="button" class="x" data-a="close">關閉</button></div><div class="tabs">${tabs(T)}</div><div class="pg">${leaf}</div></div></div>`; $('#ov .leaf').scrollTop = y ?? 0; $('#ov .x').focus({ preventScroll: true });
  }
  const tabs = T => T.map(x => `<button type="button" data-a="tab" data-t="${x[0]}" class="${x[0] === tab ? 'on' : ''}" aria-pressed="${x[0] === tab}">${x[1]}</button>`).join('');
  const li = a => a.filter(Boolean).map(x => `<p>${x}</p>`).join('');
  function pNow() {
    const d = v.d ?? {}, pol = v.rules.mode === 'polaroid', many = v.size + 1, keepTxt = v.rules.keep === 'none' ? '' : `，洗出 ${v.size} 張，最後 1 張留在相機裡`, x = v.history?.at(-1), big = !!v.charm?.holder;
    const T = {
      night: ['看身分', ['找個沒人看得到螢幕的角度再翻開身分牌。', '大部分人是活人，有幾個是亡者混進來的。活人要拍到三次正常；亡者要讓大家三次拍到鬼。', '第一次翻開要設一組 4 位數密碼。之後點左下角的身分牌，輸入密碼就能再看。']],
      eyes: ['默認階段', v.table ? ['旁白會唸出每一步。手機蓋在桌上，叫到你才睜眼。', '亡者先認彼此，再輪到驅魔少女和乩童學徒等人。看到的人之後也會寫在你的身分牌裡。'] : ['大家的手機一起往下走。輪到誰睜眼，誰就看得到自己該認識的人。', '每一步都按住眼睛試一下，這樣旁邊的人看不出你是誰。看到的人之後也會寫在你的身分牌裡。']],
      team: ['隊長選人', [`隊長點圓片發車票，這一場派 ${v.size} 個人上車拍照。隊長是旁邊放著場記板的人。`, v.mustLead ? '這一局設定隊長一定要上車。' : '再點一次就收回車票。隊長也可以不發給自己。', v.subOn && !v.mustLead && `隊長不上車的話，要指定車上一個人替他放照片。那一次一共 ${many} 張${keepTxt}。`, v.possessed && `${nm(v.possessed)} 中邪了，不能上車。輪到他當隊長時還是可以選人。`, v.reject >= v.maxReject ? `已經流標 ${v.reject} 次，這一隊不投票，直接出發。` : v.reject ? `已經流標 ${v.reject} 次。連續流標 ${v.maxReject} 次，下一隊直接出發。` : '車上有亡者，就可能拍到鬼。大家先討論。', v.need > 1 && '這一場要兩張靈異照片才算拍到鬼。']],
      vote: v.table ? ['表決', ['大家用實體投票卡，一起翻開。贊成超過一半，就按「出任務」。', '沒過就按「沒過，換隊長」。']] : ['投票', ['拿到車票的人就是這次的名單。全部投完才會一起公開，開票前可以改。', '超過一半投「出發」才上車。沒過就換下一位隊長。覺得名單裡有亡者，就投反對。', v.d?.sub && `隊長 ${nm(v.leader)} 不上車，照片由 ${nm(v.d.sub)} 代放，一共 ${many} 張${v.keeping ? '，最後 1 張留在相機裡' : ''}。`]],
      voted: ['開票', [`${d.yes} 票出發，${v.n - d.yes} 票反對。圓片旁邊的牌是每個人投的。`]],
      shoot: ['放照片', ['每個上車的人偷偷放一張照片進相機。放完會洗牌，沒有人知道哪張是誰的。', '活人只能放正常照片，亡者可以放靈異照片。', v.sub && `隊長 ${nm(v.leader)} 不在車上，照片由 ${nm(v.sub)} 代放。兩副都照代放的人自己的身分選，跟隊長是誰無關。`, v.roles.some(r => ROLES[r].card) && '有專屬卡的人可以偷偷多放進去，整局一次。']],
      load: ['放舊照片', [`相機裡有 ${v.film?.length} 張之前沒洗出來的照片，沒有人知道內容。隊長決定整疊放哪裡。`, `放最上面：這一場先洗出來${v.rules.oldCounts ? '，算這一場的結果，也佔這一場的張數' : '，只是揭曉，不影響輸贏'}。`, '放最下面：繼續留在相機裡。', '新放的照片一定自動洗勻，誰都不能挑。']],
      develop: [pol ? '按快門' : '公布照片', [pol ? '隊長按一下紅色快門，出來一張照片。沒拍到鬼就按到這一場的張數出完。' : '所有照片一次全部公布。', v.need > 1 ? '這一場要兩張靈異照片才算拍到鬼。' : pol ? '一出現靈異照片，這一場馬上失敗，不再繼續按。沒洗出來的照片都留在相機裡。' : '只要出現一張靈異照片，這一場就算拍到鬼。', ...(d.shown ?? []).filter(c => CARDS[c]).map(c => `<b>${CARDS[c].name}</b>：${CARDS[c].text}`)]],
      amulet: ['護身符', ['由這一場的隊長決定，大家可以給意見。用了就擋掉這張靈異照片' + (pol ? '。' : '，這一場改算正常。'), '整局只能用一次，只有第 3、4、5 場能用，而且只擋得掉一張。' + (pol ? '擋掉以後繼續洗，再出現靈異照片就擋不住了。' : '')]],
      result: ['結果', !x ? [] : [x.result === 'void' ? '相機裡剩下的照片全部翻開。換下一位隊長，同一個地點再拍一次。' : x.result === 'ghost' ? `${pol ? '洗出靈異照片，這一場馬上失敗。' : `出現 ${x.ghosts} 張靈異照片，算一次拍到鬼。`}${!pol && x.ghosts > 1 && v.amulet && !v.amulet.used && x.round >= 2 ? '護身符只擋得掉一張，所以這次擋不住。' : ''}` : x.saved ? `隊長 ${nm(x.leader)} 用掉護身符，靈異照片不算。` : x.ghosts ? `洗出 ${x.ghosts} 張靈異照片，這一場要 ${x.need} 張才算。` : '洗出來的照片都沒有拍到人。', x.result === 'ghost' && v.possessed && v.possessLong && pol && `${nm(v.possessed)} 還在中邪，所以亡者這次不能再選人。`, x.left > 0 && `相機裡留著 ${x.left} 張沒洗出來的照片，下次拍照會用到。`, v.blackoutNext && '電閘被拉下了。下一場不能用專屬卡，也不能用符咒查人。', '先到三次就分勝負。']],
      charm: ['符咒', [`還有 ${v.charm?.left} 張，現在由 ${nm(v.charm?.user)} 決定。用來查一個人是不是亡者。`, pol && '查的那個人如果正在中邪，就同時解除。拿符咒的人自己中邪，也可以用在自己身上，只解除、不查驗。', '被查的人自己選「活人」或「亡者」，只有拿符咒的人看得到。看完再公開說結果，他可以說謊。', WHO + '選錯了系統會擋下來。', big ? '用了之後，使用權會交給那個人。拿過符咒的人不能再被查。' : '整局只有這一張，由當回合的隊長決定。']],
      escape: ['逃跑', ['每次拍到鬼，亡者會讓一個剛才上車的人中邪。亡者選最多的那個人會中邪。', '亡者可以打開身分牌，看同伴選了誰。每個人都要選，這樣旁邊的人看不出誰是亡者。活人選自己最懷疑的，結束後才公開。']],
      escaped: ['中邪', [`${v.possessLong ? '用符咒解除之前都不能上車' : '下一次拍照不能上車'}，但還是可以討論、投票。`, '輪到中邪的人當隊長時，可以選人，只是要指定別人替他放照片。']],
      hunt: ['抓交替', ['活人拍到三次正常，還差一關。厲鬼老闆娘要指認誰是驅魔少女，指中，亡者逆轉獲勝。', '亡者可以公開討論。活人可以演戲，混淆他們。']],
      end: ['結束', ['「紀錄」裡可以看到每張照片是誰放的。']],
    }[v.phase];
    const st = [['team', '選人'], ['vote', '投票'], ['shoot', '放照片'], ...(v.phase === 'load' ? [['load', '舊照片']] : []), ['develop', pol ? '按快門' : '公布']], cur = st.findIndex(k => k[0] === ({ voted: 'vote', result: 'develop', amulet: 'develop' }[v.phase] ?? v.phase));
    const L = [['<em class="tic">上車</em>', '車票：這一場上車拍照的人'], [prop('slate'), '場記板：這一場的隊長'], ...(pol && v.rules.possess ? [[`<img src="${img('poss')}" alt="">`, '青色圓片：中邪，不能上車']] : []), ...(v.charm ? [[prop('talisman'), `符咒：還有 ${v.charm.left} 張`]] : []), ...(v.amulet ? [[prop('bell'), `護身符：${v.amulet.used ? '用掉了' : '第 3 場起可以用'}`]] : []), ...(v.film?.length ? [[prop('back-ph'), `相機裡的舊照片：${v.film.length} 張，沒有人知道內容`]] : []), ['<i class="rej">✕</i>', `流標：現在 ${v.reject} 次`]];
    return `${cur < 0 ? '' : `<ol class="rail">${st.map((k, i) => `<li class="${i < cur ? 'ok' : i === cur ? 'cur' : ''}">${k[1]}</li>`).join('')}</ol>`}<h2>${T[0]}</h2><p class="dim">第 ${v.round + 1} 場　${v.place[1]}　${v.place[2]}${v.blackout ? '　停電中' : ''}</p>${li(T[1])}<h3>桌上的東西</h3><div class="leg">${L.map(k => `<span>${k[0]}</span><p>${k[1]}</p>`).join('')}</div>`;
  }
  function pHow() {
    const dg = v?.rules?.mode === 'digital', s = [['lobby_n', '選人、投票', `隊長選幾個人上車，全員投票，超過一半同意才出發。${dg ? '隊長也可以不選自己。' : '隊長也可以不上車，把自己的照片交給一名隊員代放。'}`], ['stairs_g', '放照片進相機', '上車的人各放一張。活人只能放正常照片，亡者可以放靈異照片。'],
      dg ? ['corr_g', '公布照片', '全部交齊後，照片洗牌，直接全部公布。有一張靈異，就算拍到鬼。'] : ['corr_g', '按快門，出照片', '照片洗勻後，隊長按一下快門出一張。一出現靈異照片，這一場馬上失敗。沒洗出來的照片留在相機裡，下一場由隊長決定放最上面先洗，或放最下面繼續留著。'],
      ...(dg ? [] : [['poss', '拍到鬼會中邪', '亡者讓一個人中邪，他不能上車拍照，但還能討論、投票、當隊長。用符咒才能解除。']]), ['a19', '三次分勝負', '三次拍到鬼，亡者獲勝。三次正常之後，厲鬼還有一次機會指認驅魔少女，指中就逆轉。']];
    return `<h2>怎麼玩</h2><p class="dim">5～10 人，每人用自己的手機。約 30～45 分鐘。</p>${s.map(x => `<div class="how"><img src="${img(x[0])}" alt=""><div><h3>${x[1]}</h3><p>${x[2]}</p></div></div>`).join('')}<h3>兩種玩法</h3>${li(['<b>拍立得玩法</b>：按快門，照片一張一張出來。隊長不上車要請隊員代放。拍到鬼會有人中邪。', '<b>數位相機玩法</b>：拍完直接公布全部照片。沒有代放，也沒有中邪。'])}<h3>道具</h3>${li(['<b>護身符</b>：7 人以上才有。第 3、4、5 場選一場用，擋掉一張靈異照片。', `<b>符咒</b>：查一個人是不是亡者${dg ? '' : '，他正在中邪就順便解除'}。7 人以上有三張，第 2、3、4 場結束各可以用一張，用完把使用權交給那個人。5、6 人只有一張，由當回合的隊長決定。`])}<p><a href="https://claude.ai/artifact/EaUpuaJ4BS8L4d1T4iUv9x" target="_blank" rel="noopener">看完整規則書</a></p>`;
  }
  const pWho = () => `<h2>${v.phase === 'lobby' ? '這次的角色' : '這一局的角色'}</h2>${v.roles.map(r => `<div class="how"><img src="${img('a' + r)}" alt=""><div><h3>${ROLES[r].name}<span class="tag ${ROLES[r].camp}">${ROLES[r].camp === 'D' ? '亡者' : '活人'}</span></h3><p>${ROLES[r].text}</p></div></div>`).join('')}`;
  function records() {
    const L = [...v.log].filter(x => ['vote', 'verdict', 'forced', 'charm', 'amulet', 'possessed', 'shot', 'load', 'open', 'claimed'].includes(x.kind)); let hi = 0;
    const out = [0, 1, 2, 3, 4].map(r => { const it = L.filter(x => x.r === r); if (!it.length) return ''; return `<div class="hist" id="r${r}"><h3>第 ${r + 1} 場　${PLACES[r][1]}</h3>${it.map(x => {
      if (x.kind === 'vote') { const y = v.players.filter(p => x.votes[p.id]).map(p => p.id), n = v.players.filter(p => !x.votes[p.id]).map(p => p.id); return `<p class="sm">隊長 ${nm(x.leader)} 選了 <b>${list(x.team)}</b>：<b>${x.pass ? '出發' : '流標'}</b><br><span class="dim">贊成 ${list(y) || '無'}<br>反對 ${list(n) || '無'}</span></p>`; }
      if (x.kind === 'verdict') return `<p class="sm">隊長 ${nm(x.leader)} 選了 <b>${list(x.team)}</b>：<b>${x.pass ? '出任務' : '沒過'}</b></p>`;
      if (x.kind === 'forced') return `<p class="sm">流標太多次，隊長 ${nm(x.p)} 直接出發。</p>`;
      if (x.kind === 'amulet') return `<p class="sm">隊長 ${nm(x.p)} ${x.use ? '用掉護身符，擋掉一張靈異照片' : '沒有用護身符'}。</p>`;
      if (x.kind === 'load') return `<p class="sm">隊長 ${nm(x.p)} 把 ${x.n} 張舊照片放在最${x.top ? '上' : '下'}面。</p>`;
      if (x.kind === 'charm') return `<p class="sm">${nm(x.from)} ${x.use === 'skip' ? '沒有用符咒' : x.use === 'save' ? `用符咒解除了自己的中邪` : `用符咒查了 ${nm(x.to)}，${x.freed ? '同時解除中邪，' : ''}公開說他「${x.said ? '是' : '不是'}」亡者`}。</p>`;
      if (x.kind === 'possessed') return `<p class="sm">${nm(x.p)} 中邪。</p>`;
      if (x.kind === 'open') return `<p class="sm">${nm(x.p)} 的座位放開了，等他換手機回來。</p>`; if (x.kind === 'claimed') return `<p class="sm">${nm(x.p)} 換手機回來了。</p>`;
      const e = v.history[hi++]; return `<p class="sm">上車：<b>${list(e.team)}</b>${e.sub ? `（${nm(e.sub)} 替隊長多放一張）` : ''}${e.left ? `；相機裡留著 ${e.left} 張` : ''}</p><div class="minis">${e.all ? e.all.map(c => mini(c.special ?? (c.ghost ? 'g' : 'n'), nm(c.by) + (c.kept ? '（沒洗）' : c.round !== e.round ? '（舊）' : ''), c.round)).join('') : e.cards.concat(e.exposed ?? []).map((c, i) => { const f = e.from.concat(e.exposedFrom ?? [])[i]; return mini(c, f !== e.round && 'gn'.includes(c) ? c === 'g' ? '舊靈異' : '舊正常' : undefined, f); }).join('')}</div>`;
    }).join('')}</div>`; }).join('');
    // 誰上過哪幾場、那一場結果如何（公開資訊）
    const H = v.history.filter(x => x.result !== 'void'), grid = H.length ? `<table class="who"><tr><th></th>${H.map(x => `<th>${x.round + 1}</th>`).join('')}</tr>${v.players.map(p => `<tr><th>${h(p.name)}</th>${H.map(x => `<td>${x.team.includes(p.id) ? `<i class="${x.result}">${x.result === 'ghost' ? '鬼' : '正'}</i>` : ''}</td>`).join('')}</tr>`).join('')}</table><p class="dim sm">誰上過哪一場。鬼：那一場拍到鬼。</p>` : '';
    const sus = v.suspects?.length ? `<div class="hist"><h3>逃跑時大家懷疑誰</h3>${v.suspects.map(x => `<p class="sm">第 ${x.round + 1} 場：${Object.entries(x.picks).map(([a, b]) => `${nm(a)} 懷疑 ${nm(b)}`).join('、')}</p>`).join('')}</div>` : '';
    const ct = v.charmTruth?.length ? `<div class="hist"><h3>符咒的真相</h3>${v.charmTruth.map(x => `<p class="sm">${nm(x.from)} 查 ${nm(x.to)}：選「${x.answer ? '亡者' : '活人'}」，他說${x.said ? '是亡者' : '不是亡者'}</p>`).join('')}</div>` : '';
    return `<h2>紀錄</h2>${grid}${out || '<p class="dim">還沒有紀錄。</p>'}${ct}${sus}`;
  }
  function pSet() {
    const P = v && v.phase !== 'lobby' && v.phase !== 'end';
    return `<h2>設定</h2>${sw('opt', 'sound', opt.sound, '聲音', '快門聲、驚嚇音效和旁白')}${sw('opt', 'scare', opt.scare, '驚嚇畫面', '拍到鬼和中邪時，整個螢幕會嚇你')}
${P && isHost() ? `<div class="hist"><h3>房主</h3><p class="dim sm">有人換手機或連不回來時，先放開他的座位。他用一樣的名字再加入，就能接著玩。</p><div class="pick">${v.players.filter(p => p.id !== v.me && !p.open).map(p => `<button type="button" data-a="open" data-p="${p.id}">放開 ${h(p.name)}</button>`).join('')}</div>${ui.ab ? btn('abort', '確定結束這一局', { cls: 'red' }) : btn('ab', '中止這一局，回大廳', { cls: 'b2' })}</div>` : ''}${P ? `<div class="hist"><p class="dim sm">這支手機想去別的房間時用。遊戲會等你回來；你不回來的話，這一局就會停在那裡。</p>${btn('out', '這支手機離開房間', { cls: 'b2' })}</div>` : ''}`;
  }
  function report() {
    const t = [`《鬼影實錄》線上試玩紀錄`, `${v.n} 人，${v.rules.mode === 'polaroid' ? '拍立得玩法' : '數位相機玩法'}，中邪 ${v.rules.possess && v.rules.mode === 'polaroid' ? v.rules.possessLong ? '到符咒解除' : '停一次' : '無'}，符咒 ${v.rules.charm ? v.n >= 7 ? 3 : 1 : 0} 張，保護 ${v.n >= 7 ? { amulet: '護身符', star: '第 4 次要兩張', none: '無' }[v.rules.guard] : '無'}，小隊 ${v.sizes.join('/')}`, `結果：${{ ghosts: '亡者獲勝（三次拍到鬼）', hunt: '亡者逆轉（認出驅魔少女）', survive: '活人獲勝' }[v.how]}`, `身分：${v.players.map(p => `${p.name}=${ROLES[p.role].name}`).join('、')}`];
    const N = i => v.players.find(p => p.id === i)?.name;
    for (const e of v.history) t.push(`第 ${e.round + 1} 場 隊長 ${N(e.leader)}：${e.all.map(c => `${N(c.by)}${c.special ? '+' + CARDS[c.special].name : c.ghost ? '靈異' : '正常'}${c.kept ? '(沒洗)' : c.round !== e.round ? `(第 ${c.round + 1} 場的舊照片)` : ''}`).join('、')} → ${{ ghost: '拍到鬼', normal: '正常', void: '重拍' }[e.result]}${e.saved ? '（護身符擋掉）' : ''}`);
    const rej = v.log.filter(x => (x.kind === 'vote' || x.kind === 'verdict') && !x.pass).length; if (v.times.length) { const a = v.times[0].t, z = v.times.at(-1).t; t.push(`流標 ${rej} 次，全長 ${Math.round((z - a) / 60000)} 分鐘`); }
    for (const f of v.feedback) t.push(`【${f.name}】好玩 ${f.fun}/5，節奏 ${f.pace || '未填'}，再玩 ${f.again || '未填'}：${f.text || '（沒寫）'}`); return t.join('\n');
  }

  /* ---------- 更新 ---------- */
  function draw() {
    if (!v) return; if (T()) { paint(table()); return handPad(); }
    const [body, foot, extra] = PH() && v.phase === 'lobby' ? [`<main class="lob"><div class="mid me1">${seat(v.players.find(p => p.id === v.me))}</div><p class="cue">等桌上那台開始</p></main>`, '<div class="row"><button type="button" class="tx" data-a="how">說明</button><button type="button" class="tx" data-a="leave">離開房間</button></div>'] : v.phase === 'lobby' ? lobby() : PH() && ['team', 'load', 'develop', 'amulet', 'result', 'escaped', 'hunt'].includes(v.phase) ? S.idle() : S[v.phase]();
    const html = v.phase === 'lobby' ? body + `<div class="foot">${foot}</div>` : `${topbar()}<main>${body}</main><div class="foot">${extra ?? ''}<div class="dock"><button type="button" class="idb" data-a="id" aria-label="看我的身分">${prop('back-id')}<span>身分</span></button><div class="act">${foot}</div><button type="button" class="bkb ${store.get('read-' + v.phase) || mem[v.phase] ? '' : 'new'}" data-a="how"><i></i><b>說明</b></button></div></div>`;
    paint(html);
  }
  function paint(html) {
    if (html === last) return; const f = document.activeElement?.id, pos = document.activeElement?.selectionStart; last = html; app.innerHTML = html; if (f) { const e = document.getElementById(f); if (e) { e.focus(); try { e.setSelectionRange(pos, pos); } catch {} } }
  }
  /* ---------- 桌上那台：大家繞一圈坐，圓片照座位排，公開的動作都在這裡按 ---------- */
  function ring(f) {
    const n = v.players.length, pw = x => Math.sign(x) * Math.abs(x) ** .55;
    return v.players.map((p, i) => { const a = (i / Math.max(n, 5)) * 2 * Math.PI - Math.PI / 2; return `<div class="at" style="--x:${pw(Math.cos(a)).toFixed(3)};--y:${pw(Math.sin(a)).toFixed(3)}">${seat(p, f?.(p, i))}</div>`; }).join('');
  }
  // 手機或收起來的折疊機當桌面：跟各自用手機時同一種直排版面，圓片排成兩排
  const board = f => `<div class="seats" style="--c:5">${v.players.map((p, i) => seat(p, f?.(p, i))).join('')}</div>`;
  function compact() {
    const [body, foot, extra] = S[v.phase](), e = v.phase === 'eyes', id = v.one && !['eyes', 'end'].includes(v.phase);
    return `<div class="cp ${v.phase === 'team' && !ui.team?.length ? 'new' : ''}">${e || v.phase === 'end' ? '' : topbar()}<main>${body}</main><div class="foot">${extra ?? ''}<div class="dock">${id ? `<button type="button" class="idb" data-a="who" aria-label="再看一次身分牌">${prop('back-id')}<span>身分</span></button>` : '<span></span>'}<div class="act acts">${foot}</div><button type="button" class="bkb" data-a="how"><i></i><b>說明</b></button></div></div></div>`;
  }
  function table() {
    if (v.phase === 'lobby') {
      if (ui.set) return `<main class="lob tset"><div class="row"><h2>規則與角色</h2><button type="button" class="tx fix" data-a="tset">回到桌面</button></div>${lobby()}</main>`;
      const s = ui.sw, ok = !v.rolesProblem, how2 = `<div class="votes how2">${[[0, '大家用手機'], [1, '只用這一台']].map(([k, t]) => `<button type="button" class="vt ${!!v.one === !!k ? 'on' : ''}" data-a="one" data-y="${k}" aria-pressed="${!!v.one === !!k}">${t}</button>`).join('')}</div>`, links = `<div class="row lnk"><button type="button" class="tx" data-a="tset">規則與角色</button><button type="button" class="tx" data-a="how">說明</button><button type="button" class="tx" data-a="out">收桌</button></div>`;
      const wrap = (f, x) => CP() ? `<main class="lob cpl"><h2>數位實體版</h2>${x[0]}${board(f)}${x[1]}</main>` : `<div class="tbl">${ring(f)}<div class="ctr">${x.join('')}</div></div>`;
      if (v.one) return wrap(() => ({ act: 'nameit' }), [`${how2}<div class="code cnt"><p>幾個人玩</p><div>${[5, 6, 7, 8, 9, 10].map(k => `<button type="button" data-a="count" data-n="${k}" class="${k === v.n ? 'on' : ''}" aria-pressed="${k === v.n}">${k}</button>`).join('')}</div></div>`, `<p class="cue">照座位坐一圈，點圓片可以寫名字</p><div class="acts">${btn('start', ok ? '開始' : h(v.rolesProblem), { dis: !ok })}</div>${links}`]);
      return wrap(p => ({ act: 'swap', cls: s === p.id ? 'on' : '' }), [`${how2}<div class="code"><p>掃碼入座，房號</p><b>${code}</b>${api.qr(link())}</div>`, `<p class="cue">${s ? '再點一個人，兩人換位置' : v.n < 5 ? `已經 ${v.n} 人，要 5 到 10 人` : '照座位排好了嗎？點兩個人可以互換'}</p>
<div class="acts">${s ? btn('tkick', `請 ${nm(s)} 離開`, { cls: 'b2' }) : btn('start', ok ? '開始' : h(v.rolesProblem), { dis: !ok })}</div>${links}`]);
    }
    const pv = ONE() && v.phase !== 'end' && passing(); if (pv) return pv;
    if (CP()) return compact();
    ringF = null; const [body, foot, extra] = S[v.phase](), end = v.phase === 'end';
    return `<div class="tbl ${end ? 'fin' : ''} ${v.phase === 'team' && !ui.team?.length ? 'new' : ''}">${end ? '' : ring(ringF)}<div class="ctr">${v.phase === 'eyes' ? '' : topbar()}<main>${body}</main><div class="acts">${extra ?? ''}${foot}</div></div>${v.one && !['eyes', 'end'].includes(v.phase) ? `<button type="button" class="idb" data-a="who" aria-label="再看一次身分牌">${prop('back-id')}<span>身分</span></button>` : ''}<button type="button" class="bkb" data-a="how"><i></i><b>說明</b></button></div>`;
  }
  /* ---------- 只用一台：輪流傳著看。每個人的畫面和按的次數都一樣，左右隨機，旁邊看不出選了什麼 ---------- */
  const seatsOf = api.seats ?? (() => { try { return JSON.parse(store.get('one')) ?? {}; } catch { return {}; } })(); // 這台裝置開的座位 { code, t: { 玩家 id: token } }
  const tok = id => seatsOf.t?.[id], keepSeats = () => store.set('one', JSON.stringify(seatsOf));
  let ps = null, back = null, pw = null, counting = false; // ps 正在傳給誰；back 等裝置放回桌上；pw 有人想再看身分牌
  function queue() {
    const d = v.d ?? {}, ids = v.players.map(p => p.id);
    switch (v.phase) {
      case 'night': return ids.filter(i => !d.ready.includes(i));
      case 'shoot': return ids.filter(i => d.slots.includes(i) && !d.done.includes(i));
      case 'escape': return ids.filter(i => !d.done.includes(i));
      case 'charm': return d.step === 'push' ? [d.target] : d.step === 'say' && ui.told == null ? [v.charm.user] : [];
    }
    return [];
  }
  function passing() {
    document.body.classList.remove('dark'); if (back) return `<div class="tbl pass"><div class="mid">${prop('back-ph', 'pbk')}<h2>放回桌子中間，大家一起看</h2>${btn('psBack', '放好了')}</div></div>`;
    if (pw) return pw.r ? secret(pw) : `<div class="tbl pass"><h2>誰要看身分牌？</h2><div class="seats" style="--c:5">${v.players.map(p => seat(p, { act: 'whoIs' })).join('')}</div><button type="button" class="tx" data-a="whoX">回到桌面</button></div>`;
    const l = queue(), id = l[0]; if (!id) { ps = null; return ''; } const kind = v.phase === 'charm' ? v.d.step : v.phase, k = [v.game, v.round, kind, id].join();
    // 放照片和選人的畫面本身沒有秘密，直接輪到下一位；要看身分或答符咒的，先輸入自己的密碼
    if (ps?.k !== k) { if (ps) play('turn'); ps = { k, id, kind, fresh: true, step: ['shoot', 'escape'].includes(kind) ? 'do' : 'hand', side: [flip(), flip(), flip()], team: [...v.team].sort(() => Math.random() - .5) }; }
    if (ps.r) return secret(ps);
    if (ps.step === 'hand') return `<div class="tbl pass">${head(id, HAND[kind], true, false)}${btn('psMe', `我是 ${v.players.findIndex(p => p.id === id) + 1} 號`)}</div>`;
    const x = `<div class="tbl pass">${acting()}<div class="row pf"><p class="dim">${l.length > 1 ? `後面還有 ${l.length - 1} 人` : kind === 'push' ? '' : '最後一位'}</p><button type="button" class="tx" data-a="psId">先看身分牌</button></div></div>`; ps.fresh = false; return x;
  }
  const HAND = { night: '看自己的身分牌', push: '有人用符咒查你', say: '看符咒的答案' };
  function acting() {
    if (ps.kind === 'push') return `${head(ps.id, `${no(v.charm.user)} 用符咒查你，選一個`, false, ps.fresh)}<div class="votes">${two(ps.side[0], vt('psPush', 1, '亡者'), vt('psPush', 0, '活人'))}</div><p class="dim">${WHO}</p>`;
    if (ps.kind === 'escape') return `${head(ps.id, '選一個人，別讓旁邊看到', true, ps.fresh)}<div class="seats" style="--c:${ps.team.length > 3 ? 3 : ps.team.length}">${ps.team.map(i => seat(v.players.find(p => p.id === i), { act: 'psDk', tic: false, cls: ps.p === i ? 'on' : '' })).join('')}</div>${btn('psDark', '就選他', { dis: !ps.p })}`;
    const n = v.d.slots.filter(i => i === ps.id).length, g = ps.g ??= Array(n).fill(null), ask = v.cards, one = (i, G) => `<button type="button" class="pol ${g[i] === !!G ? 'on' : ''}" data-a="psPh" data-i="${i}" data-g="${G}" aria-pressed="${g[i] === !!G}"><span class="im"><img src="${place(G ? 'g' : 'n')}" alt=""></span><span class="cap">${G ? '靈異' : '正常'}</span></button>`, sp = y => vt('psSp', y, y ? '放專屬卡' : '不放專屬卡', ps.sp === !!y ? 'on' : '', ps.sp === !!y);
    return `${head(ps.id, n > 1 ? '兩副照片，各選一張' : '選一張照片放進相機', true, ps.fresh)}<div class="decks ${n > 1 ? '' : 'o'}">${g.map((_, i) => `<div>${n > 1 ? `<em class="lb">${i ? '隊長的' : '你的'}</em>` : ''}<div class="two">${two(ps.side[i], one(i, 0), one(i, 1))}</div></div>`).join('')}</div>${ask ? `<div class="votes">${two(ps.side[2], sp(0), sp(1))}</div>` : ''}${btn('psShoot', '放進相機', { dis: g.includes(null) || (ask && ps.sp == null) })}`;
  }
  // 畫好以後，輪到要輸入密碼的人就直接打開鍵盤
  function handPad() {
    if (pad?.hand && (!ONE() || v.phase === 'lobby' || back || pw || !ps || ps.id !== pad.id || ps.step !== 'hand' || ps.r)) close(); // 已經輪不到他了，鍵盤要收起來
    if (v.phase === 'lobby') return;
    if (!ONE() || back || pw || !ps || ps.step !== 'hand' || ps.r || ps.pad || pad || $('.scare')) return; ps.pad = true; const o = ps;
    openHand(o);
  }
  const openHand = o => openPad(v.pins?.includes(o.id) ? 'enter' : 'set', { tok: tok(o.id), id: o.id, hand: true, fresh: true, cb: (r, pin, first) => { if (ps !== o) return; if (o.kind === 'push') o.step = 'do'; else { o.r = r; o.pin = first ? pin : null; warm(); } draw(); } });
  // 按住才看得到，放開就蓋上。內容先放好，只切換顯示，手指底下的按鈕不會被換掉
  function secret(o) {
    const a = about(o.r), ans = o.kind === 'say';
    return `<div class="tbl pass sec" id="sec"><div class="hid">${o.pin ? `<p class="pin">你的密碼 <b>${o.pin}</b></p>` : ''}${ans ? `<p class="ans">${no(o.r.target)} 選的是<b>${o.r.answer ? '亡者' : '活人'}</b></p>` : `${a.pic}<div class="abt">${a.name}${a.text}</div>`}</div><div class="cov">${prop(ans ? 'talisman' : 'back-id')}</div><div class="hb"><button type="button" class="btn hold" data-peek>${ans ? '按住看結果，放開就關掉' : '按住看身分牌'}</button>${ans ? '' : btn(o === pw ? 'whoX' : 'psDone', '看好了', { dis: !o.saw, cls: 'b2' })}</div></div>`;
  }
  const peekOff = () => { const e = $('#sec.on'); if (!e) return; e.classList.remove('on'); const o = pw ?? ps; if (!o) return; o.saw = true; if (o.kind === 'say') { ps = null; ui.told = 0; draw(); } else { const b = e.querySelector('[data-a]'); if (b) b.disabled = false; } };
  document.addEventListener('pointerdown', e => { if (e.target.closest?.('[data-peek]')) $('#sec')?.classList.add('on'); });
  for (const k of ['pointerup', 'pointercancel', 'blur']) addEventListener(k, peekOff);
  const askPin = (id, cb) => { if (!tok(id)) return toast('這個座位不是這台裝置開的'); openPad(v.pins?.includes(id) ? 'enter' : 'set', { tok: tok(id), id, fresh: true, cb }); };
  // 替一個座位送出動作。桌面的新狀態通常已經由長輪詢送到，沒有才再問一次，少等一趟
  async function as(id, a) { if (busy) return; busy = true; try { const r = await api.act(code, tok(id), a); for (let i = 0; i < 12 && v.seq < r.seq; i++) await new Promise(z => setTimeout(z, 25)); if (v.seq < r.seq) take(await api.poll(code, token, -1)); return true; } catch (e) { toast(e.message || '沒有送出，再試一次'); } finally { busy = false; } }
  async function count(n) {
    if (counting) return; counting = true;
    try { if (seatsOf.code !== code) { seatsOf.code = code; seatsOf.t = {}; } while (v.one && v.n !== n) { if (v.n < n) { let k = 1; while (v.players.some(p => p.name === `玩家${k}`)) k++; const r = await api.join(code, `玩家${k}`, token); seatsOf.t[r.id] = r.token; keepSeats(); take(await api.poll(code, token, -1)); } else take(await api.act(code, token, { type: 'kick', p: v.players.at(-1).id })); } }
    catch (e) { toast(e.message || '沒有成功，再按一次'); } finally { counting = false; }
  }
  // 桌上那台唸出默認階段：先用預錄旁白，放不出來才用裝置內建語音，再不行就照字數停留
  const voice = new Audio(), clips = {}; voice.preload = 'auto';
  const clip = c => clips[c] ??= fetch(img(`v/${c}.mp3`)).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(b => URL.createObjectURL(b.slice(0, b.size, 'audio/mpeg'))).catch(() => { delete clips[c]; return null; });
  let eyeT = 0, eyeKey = '', run2 = 0; const hush = () => { clearTimeout(eyeT); run2++; voice.onended = voice.onerror = null; voice.pause(); try { speechSynthesis.cancel(); } catch {} };
  const narrate = async (st, done) => {
    const my = run2, old = () => { if (my === run2) { run2++; speak(st.t, done); } }; if (!opt.sound) return old();
    const u = await clip(st.c); if (my !== run2) return; if (!u) return old();
    voice.onended = () => { if (my === run2) { run2++; clearTimeout(eyeT); done(); } }; voice.onerror = old; voice.src = u; eyeT = setTimeout(old, 32000); voice.play().catch(old);
  };
  const speak = (t, done) => {
    let once = false; const fin = () => { if (once) return; once = true; clearTimeout(eyeT); done(); }, max = 2500 + t.length * 330;
    try { if (!opt.sound) throw 0; const u = new SpeechSynthesisUtterance(t), vs = speechSynthesis.getVoices().filter(x => /^zh/i.test(x.lang)); u.voice = vs.find(x => /TW|Hant/i.test(x.lang)) ?? vs[0] ?? null; u.lang = u.voice?.lang ?? 'zh-TW'; u.rate = .82; u.pitch = .7; u.onend = () => setTimeout(fin, 300); if (!vs.length) throw 0; speechSynthesis.speak(u); eyeT = setTimeout(fin, max * 1.6); }
    catch { eyeT = setTimeout(fin, max * .7); }
  };
  const nextEye = i => api.act(code, token, { type: 'eyes', i }).then(take).catch(() => {});
  function runEyes(again) {
    if (v.phase !== 'eyes') { if (eyeKey) { hush(); eyeKey = ''; } return; } const i = v.d.i, k = `${v.game}-${i}`; if (k === eyeKey && !again) return; eyeKey = k; hush(); const st = v.d.steps[i];
    if (PH() || back) return; if (!T()) { eyeT = setTimeout(function f() { if (v?.phase === 'eyes' && v.d.i === i) { nextEye(i); eyeT = setTimeout(f, 1500); } }, EYE_MS(st) + 200); return; }
    if (ui.pause) return; for (const x of v.d.steps) clip(x.c); narrate(st, () => { eyeT = setTimeout(() => { if (!ui.pause && v?.phase === 'eyes' && v.d.i === i) nextEye(i); }, st.see ? 5000 : 1500); });
  }
  function take(nv) {
    if (nv.gone) { store.set('seat', null); token = null; run++; close(); return home('你已經不在那個房間了。'); }
    if (v && nv.seq <= v.seq) return; const old = v, had = ONE() && old.phase !== 'lobby' && queue().length; v = nv; const k = [v.phase, v.game, v.round, v.leader, v.reject, v.d?.step, v.d?.i].join();
    if (k !== key) { back = null; pw = null; if (had && v.phase !== 'lobby' && !queue().length && v.phase !== old.phase && (['eyes', 'escaped'].includes(v.phase) || v.d?.shown?.length)) back = v.phase === 'escaped' ? () => { play('knock'); setTimeout(() => { if (v?.phase === 'escaped') scare(`${no(v.d.p)} 中邪了`); }, 900); } : () => {}; if (old && old.phase !== v.phase) { mem[old.phase] = 1; store.set('read-' + old.phase, '1'); } $('#toast').classList.remove('on'); $('#toast').textContent = ''; const fresh = key !== ''; key = k; ui = v.phase === 'lobby' ? { qr: ui.qr, rules: ui.rules, roles: ui.roles } : v.phase === 'eyes' ? { pause: ui.pause } : {}; document.body.classList.remove('dark'); if (fresh && v.phase !== 'night') { if (v.phase !== 'lobby' && !pad) close(); } scrollTo(0, 0);
      if (old && !back && v.phase === 'escaped' && (v.d.p === v.me || T())) scare(T() ? `${no(v.d.p)} 中邪了` : undefined); if (old && !ONE() && v.phase === 'escape') play('knock'); }
    if (v.phase !== 'develop' && old?.phase === 'develop') rv.stop();
    if (!PH() && v.phase === 'shoot' && old?.phase !== 'shoot') for (const i of new Set([v.round, ...v.film])) rv.warm(PLACES[i][0]);
    if (old && !PH() && v.phase === 'develop' && ['develop', 'shoot'].includes(old.phase) && v.d.shown.length > (old.d.shown?.length ?? 0)) { const f = reveal(); if (back) back = f; else f(); }
    if (old && !PH() && v.phase === 'result' && old.phase !== 'result' && v.history.at(-1).result === 'ghost') { rv.sound('toll'); }
    if (old && v.phase === 'result' && old.phase !== 'result' && v.d.to === 'escape') later('result', 2600);
    const my = v.phase !== 'lobby' && v.phase !== 'end' && now()[0]; if (my && !turn && old && !T() && !document.querySelector('.scare')) { play('turn'); try { navigator.vibrate?.(60); } catch {} } turn = my;
    if (v.phase !== 'lobby' && !T()) warm(); draw(); runEyes();
  }
  // 揭曉剛出來的照片。數位相機一次全部公布，拍立得一張一張來
  const reveal = () => { const d = v.d, dg = v.rules.mode === 'digital', n = d.shown.length, gs = d.shown.filter(c => c === 'g').length, card = dg ? gs ? 'g' : 'n' : d.shown[n - 1], place = dg ? v.place : PLACES[d.from[n - 1]]; return () => { play('shot'); if (card === 'g' && !opt.scare) play('ghost'); rv.play({ k: place[0], card, nth: dg ? 1 : gs, seed: v.game + v.round * 2 + n, quick: pace(v.round, n), delay: dg ? 0 : v.round || n > 1 ? .8 : 1.3, place, done: () => goOn(d) }); }; };
  // 桌上那台或隊長的手機：照片都看完了，停一下就自己翻到結果；拍到鬼再自己接到中邪。正在看說明就不動，按鈕也還在
  let goT = 0; const later = (ph, ms) => { if (!lead()) return; clearTimeout(goT); const s = v.seq; goT = setTimeout(() => { if (v?.seq === s && v.phase === ph && !$('#ov').innerHTML) A.next(); }, ms); }, goOn = d => { if (d.full) later('develop', !opt.scare ? 5000 : d.hit ? 1500 : 2000); };
  function scare(t = '抓到你了') { if (!opt.scare) return; $('#ov').innerHTML = `<button type="button" class="scare" data-a="close" aria-label="關閉"><img src="${img('poss')}" alt=""><span>${t}</span></button>`; play('scare'); try { navigator.vibrate?.([400, 80, 600]); } catch {} const e = $('.scare'); setTimeout(() => e?.isConnected && close(), 2800); }
  async function loop() { const my = ++run; let bad = 0; while (my === run && token) { try { const nv = await api.poll(code, token, v?.seq ?? -1); if (my !== run) return; if (off) { off = false; toast('連線恢復了'); } bad = 0; take(nv); } catch (e) { if (my !== run) return; if (++bad === 2) { off = true; toast('連線中斷，正在重連'); } await new Promise(r => setTimeout(r, Math.min(5000, 700 * bad))); } } }
  document.addEventListener('visibilitychange', () => { if (document.hidden && $('#ov .idv')) close(); if (document.hidden) rv.stop(); if (document.hidden && ONE()) { ps = pw = null; if (pad) close(); draw(); } if (!document.hidden && token) { loop(); wake(); } });
  mq.addEventListener('change', () => { if (T()) { rv.stop(); draw(); } }); // 折疊機開合、手機轉向：同一局直接換版面
  const wake = () => { try { navigator.wakeLock?.request('screen').catch(() => {}); } catch {} };
  async function send(a) { if (busy) return; busy = true; try { take(await api.act(code, token, a)); return true; } catch (e) { toast(e.message || '沒有送出，再試一次'); } finally { busy = false; } }
  function seatIn(r) { code = r.code; token = r.token; key = ''; v = null; store.set('seat', JSON.stringify({ code, token })); try { history.replaceState(null, '', '#' + code); } catch {} wake(); loop(); }
  const hello = () => { voice.src = img('v/hush.mp3'); voice.play().catch(() => {}); try { speechSynthesis.getVoices(); speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); } catch {} }; // iPad 要先由手指點一下，之後才能自動說話
  async function enter(fn) { const name = $('#name').value.trim(); if (!name) return toast('先輸入你的名字'); if (busy) return; busy = true; store.set('name', name); try { seatIn(await fn(name)); } catch (e) { toast(e.message || '連不上，再試一次'); } finally { busy = false; } }
  const A = {
    create: () => enter(n => api.create(n)), table: async () => { if (busy) return; busy = true; try { hello(); const r = await api.create('', 0, true); seatIn(r); } catch (e) { toast(e.message || '連不上，再試一次'); } finally { busy = false; } },
    tset: () => { ui.set = !ui.set; draw(); }, swap: b => { const p = b.dataset.p; if (!ui.sw) ui.sw = p; else { const q = ui.sw; ui.sw = null; if (q !== p) { send({ type: 'seat', p, q }); return; } } draw(); }, tkick: () => { const p = ui.sw; ui.sw = null; send({ type: 'kick', p }); }, verdict: b => send({ type: v.phase === 'team' ? 'team' : 'verdict', team: ui.team, sub: ui.sub, pass: b.dataset.y === '1' }), redo: () => send({ type: 'verdict', pass: null }),
    eyeP: () => { ui.pause = !ui.pause; draw(); ui.pause ? hush() : runEyes(true); }, eyeR: () => { ui.pause = false; draw(); runEyes(true); }, eyeN: () => { ui.pause = false; hush(); nextEye(v.d.i); },
    join: () => { const c = $('#code').value.replace(/\D/g, ''); if (c.length !== 5) return toast('房號是 5 位數字'); enter(n => api.join(c, n)); },
    copy: async () => { try { if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: '鬼影實錄', text: `來玩《鬼影實錄》，房號 ${code}`, url: link() }); else { await navigator.clipboard.writeText(link()); toast('連結複製好了'); } } catch (e) { if (e.name !== 'AbortError') toast(link()); } },
    qr: () => { ui.qr = !ui.qr; draw(); }, id: () => openPad(v.pin || pinned === token ? 'enter' : 'set'), key: b => press(b.dataset.k), unlock, newpin: () => openPad('new'), rec: () => book('rec'), rd: b => { book('rec'); document.getElementById('r' + b.dataset.i)?.scrollIntoView({ block: 'start' }); }, tab: b => book(b.dataset.t, true), close, ab: () => { ui.ab = true; book('set'); },
    out: () => { store.set('seat', null); token = null; run++; close(); try { history.replaceState(null, '', location.pathname); } catch {} home(); },
    mode: b => send({ type: 'rules', rules: { mode: b.dataset.m } }), keep: b => send({ type: 'rules', rules: { keep: b.dataset.m } }), guard: b => send({ type: 'rules', rules: { guard: b.dataset.m } }), rule: b => { const k = b.dataset.k; send({ type: 'rules', rules: { [k]: !v.rules[k] } }); },
    size: b => send({ type: 'size', n: Math.max(5, v.n), i: +b.dataset.i, v: +b.dataset.v }), role: b => { if (!isHost()) return toast(ROLES[b.dataset.r].text); const r = b.dataset.r; toast(ROLES[r].text); send({ type: 'roles', n: Math.max(5, v.n), list: v.roles.includes(r) ? v.roles.filter(x => x !== r) : [...v.roles, r] }); }, roleReset: () => send({ type: 'roles', n: Math.max(5, v.n), reset: true }),
    kick: b => send({ type: 'kick', p: b.dataset.p }), open: b => { close(); send({ type: 'open', p: b.dataset.p }); }, abort: () => { close(); send({ type: 'abort' }); }, leave: async () => { await send({ type: 'leave' }); },
    pick: b => { const p = b.dataset.p, t = ui.team, i = t.indexOf(p); if (i >= 0) t.splice(i, 1); else { if (t.length >= v.size) t.pop(); t.push(p); } // 票發完了再點別人，就把最後一張換給他
      if (!t.includes(ui.sub)) ui.sub = null; draw(); },
    sub: b => { ui.sub = b.dataset.p; draw(); }, team: () => send({ type: 'team', team: ui.team, sub: ui.sub }), vote: b => send({ type: 'vote', yes: b.dataset.y === '1' }),
    how: () => book(v && v.phase !== 'lobby' ? 'now' : 'how'),
    ph: b => { ui.g[+b.dataset.i] = b.dataset.g === '1'; draw(); }, sp: () => { ui.sp = !ui.sp; draw(); }, shoot: async () => { if (!await send({ type: 'shoot', ghost: ui.g, special: !!ui.sp })) { ui.g = null; ui.sp = false; draw(); } }, load: b => send({ type: 'load', top: b.dataset.y === '1' }),
    cp: b => { ui.c = b.dataset.p; draw(); }, charmCheck: () => send({ type: 'charm', use: 'check', p: ui.c }), charmSkip: () => send({ type: 'charm', use: 'skip' }), push: b => send({ type: 'charmPush', dead: b.dataset.y === '1' }), amulet: b => send({ type: 'amulet', use: b.dataset.y === '1' }), told: b => send({ type: 'charmSay', dead: b.dataset.y === '1' }),
    dk: b => { ui.k = b.dataset.p; draw(); }, dark: () => send({ type: 'dark', p: ui.k }), hk: b => { ui.h = b.dataset.p; draw(); }, hunt: () => send({ type: 'hunt', p: ui.h }),
    fb: b => { ui.f[b.dataset.k] = b.dataset.k === 'fun' ? +b.dataset.v : b.dataset.v; draw(); }, feedback: () => send({ type: 'feedback', ...ui.f }),
    export: async () => { const t = report(); try { await navigator.clipboard.writeText(t); toast('複製好了，貼到 LINE 或給 Claude'); } catch { sheet(`<h2>試玩紀錄</h2><textarea readonly style="min-height:60vh">${h(t)}</textarea>`); } },
    opt: b => { const k = b.dataset.k; opt[k] = !opt[k]; store.set(k, opt[k] ? '1' : '0'); b.setAttribute('aria-checked', opt[k]); },
  };
  Object.assign(A, {
    one: async b => { const on = b.dataset.y === '1'; if (on === !!v.one) return; if (await send({ type: 'one', on }) && on) count(5); }, count: b => count(+b.dataset.n),
    nameit: b => { const p = v.players.find(x => x.id === b.dataset.p); sheet(`<h2>${v.players.indexOf(p) + 1} 號叫什麼名字</h2><input type="text" id="pname" data-p="${p.id}" maxlength="8" autocomplete="off" aria-label="名字" value="${blank(p) ? '' : h(p.name)}">${btn('nameOk', '寫好了')}`); $('#pname').focus(); },
    nameOk: async () => { const e = $('#pname'), name = e.value.trim(); if (!name) return close(); if (await send({ type: 'name', p: e.dataset.p, name })) close(); },
    psMe: () => openHand(ps),
    psDone: () => as(ps.id, { type: 'ready' }), psBack: () => { const f = back; back = null; if (v.phase === 'eyes') hello(); f?.(); draw(); eyeKey = ''; runEyes(); },
    psId: () => askPin(ps.id, r => { pw = { r }; draw(); }), who: () => { pw = {}; draw(); }, whoIs: b => askPin(b.dataset.p, r => { pw = { r }; draw(); }), whoX: () => { pw = null; draw(); },
    psPh: b => { ps.g[+b.dataset.i] = b.dataset.g === '1'; draw(); }, psSp: b => { ps.sp = b.dataset.y === '1'; draw(); }, psShoot: async () => { const o = ps; if (!await as(o.id, { type: 'shoot', ghost: o.g, special: !!o.sp })) { o.g = o.sp = null; draw(); } },
    psDk: b => { ps.p = b.dataset.p; draw(); }, psDark: () => as(ps.id, { type: 'dark', p: ps.p }), psPush: b => as(ps.id, { type: 'charmPush', dead: b.dataset.y === '1' }),
  });
  const check = A.charmCheck; A.charmCheck = () => ONE() && ui.c !== v.charm.user ? askPin(v.charm.user, check) : check(); // 只用一台：查的人先輸入自己的密碼，再交給對方選
  A.next = () => send({ type: 'next', at: v.phase });
  A.start = () => { if (T()) hello(); send({ type: 'start' }); };
  for (const k of ['ready', 'develop', 'again']) A[k] ??= () => send({ type: k });
  document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) { e.preventDefault(); A[b.dataset.a]?.(b); } });
  // 默認階段：按住才睜眼，放開就閉上
  const shut = () => { if (ui.look || ui.press) { ui.look = ui.press = null; draw(); } };
  document.addEventListener('pointerdown', async e => { if (!e.target.closest?.('[data-hold]')) return; const at = ui.press = v.d.i + 1; try { const L = await api.look(code, token); if (ui.press === at) { ui.look = L; draw(); } } catch {} });
  for (const k of ['pointerup', 'pointercancel', 'blur']) addEventListener(k, shut); document.addEventListener('contextmenu', e => { if (e.target.closest?.('[data-hold]')) e.preventDefault(); });
  document.addEventListener('input', e => { if (e.target.id === 'ftext') (ui.f ??= {}).text = e.target.value; });
  document.addEventListener('submit', e => { e.preventDefault(); if ($('#code').value) A.join(); });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'pname') A.nameOk(); });
  document.addEventListener('toggle', e => { if (e.target.dataset?.k) ui[e.target.dataset.k] = e.target.open; }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); if (pad && !e.ctrlKey && !e.metaKey) { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('B'); } });
  // 重新整理或手機睡著後，回到原本的座位
  let saved = null; try { saved = JSON.parse(store.get('seat')); } catch {}
  const inv = (location.hash.match(/^#(\d{5})$/) || [])[1];
  if (saved?.token && (!inv || inv === saved.code)) { code = saved.code; token = saved.token; app.innerHTML = '<main><p>回到房間中</p></main>'; loop(); } else home();
  const demo = (i, card, nth = 1) => { audio(); rv.warm(PLACES[i][0]); setTimeout(() => { play('shot'); rv.play({ k: PLACES[i][0], card, nth, seed: Math.random() * 5 | 0, delay: .3, place: PLACES[i] }); }, 700); }; // 測試頁直接看某一場的揭曉
  return { hello, demo };
}
