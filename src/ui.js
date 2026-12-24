// 玩家畫面。資料只來自 api（伺服器或單機），這裡不放任何規則判斷以外的秘密。
import { ROLES, CARDS, PLACES, TABLE } from './config.js';
export function startUI(api, img) {
  const $ = q => document.querySelector(q), app = $('#app'), h = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const store = { get(k) { try { return localStorage.getItem('gysl-' + k); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem('gysl-' + k) : localStorage.setItem('gysl-' + k, v); } catch {} } };
  let v = null, code = null, token = null, ui = {}, key = '', last = '', busy = false, turn = false, run = 0, off = false;
  const opt = { sound: store.get('sound') !== '0', scare: store.get('scare') !== '0' };
  const nm = id => h(v.players.find(p => p.id === id)?.name ?? '？'), list = ids => ids.map(nm).join('、');
  const isHost = () => v.host === v.me, lead = () => v.leader === v.me;

  /* ---------- 聲音：全部即時合成 ---------- */
  let ac; const audio = () => { try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch {} return ac; };
  const noise = (t, dur, f, g, type = 'bandpass') => { const b = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length); const s = ac.createBufferSource(), q = ac.createBiquadFilter(), a = ac.createGain(); s.buffer = b; q.type = type; q.frequency.value = f; a.gain.value = g; s.connect(q).connect(a).connect(ac.destination); s.start(ac.currentTime + t); };
  const tone = (t, dur, f, to, g, type = 'sawtooth') => { const o = ac.createOscillator(), a = ac.createGain(), n = ac.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(to, n + dur); a.gain.setValueAtTime(g, n); a.gain.exponentialRampToValueAtTime(.001, n + dur); o.connect(a).connect(ac.destination); o.start(n); o.stop(n + dur); };
  const sfx = { shot() { noise(0, .05, 2600, .5); noise(.09, .05, 1500, .4); noise(.25, .9, 420, .22); }, ghost() { tone(1, 1.8, 70, 38, .4); tone(1, 1.8, 74, 41, .3); }, scare() { [913, 1190, 1477, 640].forEach(f => tone(0, 1.1, f, f * .6, .22)); noise(0, .9, 1800, .7, 'highpass'); tone(0, 1.2, 90, 30, .6); }, turn() { tone(0, .16, 660, 640, .12, 'sine'); tone(.17, .26, 880, 860, .12, 'sine'); }, knock() { noise(0, .06, 160, 1, 'lowpass'); } };
  const play = k => { if (opt.sound && audio()) try { sfx[k](); } catch {} };
  document.addEventListener('pointerdown', audio, { once: true });

  const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2800); };
  const place = (g, i = v.round) => img(`${PLACES[i][0]}_${g}`);

  /* ---------- 小零件 ---------- */
  const person = (p, o = {}) => { const i = v.players.indexOf(p) + 1, tags = [p.id === v.leader && v.phase !== 'lobby' && '隊長', v.possessed === p.id && '中邪中', p.id === v.host && v.phase === 'lobby' && '房主', p.id === v.me && '你', p.bot && (p.open ? '電腦代打' : '電腦'), o.note].filter(Boolean).join('・'); return `<${o.act ? 'button type="button"' : 'div'} class="p ${o.cls ?? ''} ${o.act ? 'sel' : ''} ${p.id === v.me ? 'me' : ''} ${v.possessed === p.id ? 'poss' : ''}" ${o.act ? `data-a="${o.act}" data-p="${p.id}" aria-pressed="${/\bon\b/.test(o.cls ?? '')}"` : ''} ${o.dis ? 'disabled' : ''}><span class="no">${i}</span><span><b>${h(p.name)}</b>${tags ? `<small>${tags}</small>` : ''}${trips(p.id)}</span>${o.chk ? `<span class="chk">${o.chk}</span>` : ''}</${o.act ? 'button' : 'div'}>`; };
  // 每個人名字下面的小方塊：上過哪幾場、那一場結果如何（公開資訊）
  const trips = id => { if (!v.history || v.phase === 'end') return ''; const t = v.history.filter(x => x.result !== 'void' && x.team.includes(id)); return t.length ? `<span class="tr" role="img" aria-label="${t.map(x => `第 ${x.round + 1} 場${x.result === 'ghost' ? '拍到鬼' : '正常'}`).join('、')}">${t.map(x => `<i class="${x.result}">${x.round + 1}</i>`).join('')}</span>` : ''; };
  const people = f => `<div class="ppl">${v.players.map(p => person(p, f?.(p))).join('')}</div>`;
  const mini = (c, cap, i = v.round) => c === 'n' || c === 'g' ? `<span class="pol"><span class="im"><img src="${place(c, i)}" alt=""></span><span class="cap">${cap ?? (c === 'g' ? '靈異' : '正常')}</span></span>` : CARDS[c] ? `<span class="pol"><span class="im"><img src="${img(c)}" alt=""></span><span class="cap">${cap ?? CARDS[c].name}</span></span>` : `<span class="pol back"><span class="im"></span><span class="cap">${cap ?? ''}</span></span>`;
  // 拍立得相機：上面是機身，照片從下面的出片口吐出來
  const camera = (label, photo = '', press = false) => `<div class="cam ${photo ? 'has' : ''}"><div class="body"><span class="fl"></span><span class="eye"></span><span class="lens"></span>${press ? '<button type="button" class="sh" data-a="develop" aria-label="按快門"></button>' : '<span class="sh"></span>'}<span class="cnt">${label}</span><span class="slot"></span></div>${photo ? `<div class="tray">${photo}</div>` : ''}</div>`;
  const btn = (a, t, o = {}) => `<button type="button" class="btn ${o.cls ?? ''}" data-a="${a}" ${o.dis ? 'disabled' : ''}>${t}</button>`;
  const nextBtn = t => lead() || isHost() ? btn('next', t) : '';
  const sw = (a, k, on, t, s, dis) => `<button type="button" class="opt" role="switch" aria-checked="${!!on}" data-a="${a}" data-k="${k}" ${dis ? 'disabled' : ''}><span><b>${t}</b>${s ? `<small>${s}</small>` : ''}</span><i></i></button>`;

  /* ---------- 首頁與大廳 ---------- */
  function home(err) {
    v = null; document.body.classList.remove('dark'); const inv = (location.hash.match(/^#(\d{5})$/) || [])[1] ?? '';
    app.innerHTML = `<div class="home"><img src="${img('hotel')}" alt="夜裡的玫瑰酒店，招牌只剩鬼店兩個字亮著"><h1>鬼影實錄</h1><p>照片洗出來，總是多了一個人。<br><span class="dim">5～10 人，每人用自己的手機。約 30～45 分鐘。</span></p>
<form id="f"><input type="text" id="name" maxlength="8" placeholder="你的名字" aria-label="你的名字" autocomplete="off" value="${h(store.get('name') ?? '')}">
${api.solo ? `<div><p class="dim sm" style="margin-bottom:8px">單人體驗：其他人都由電腦扮演。選總人數：</p><div class="pick" id="cnt">${[5, 6, 7, 8, 9, 10].map(n => `<button type="button" data-a="cnt" data-n="${n}" class="${n === (ui.cnt ?? 7) ? 'on' : ''}">${n}</button>`).join('')}</div></div>${btn('solo', '進入玫瑰酒店')}`
        : `<div class="row"><input type="text" id="code" inputmode="numeric" maxlength="5" placeholder="5 位數房號" aria-label="房號" autocomplete="off" value="${inv}"><button type="button" class="btn fix" style="width:auto" data-a="join">加入</button></div>${btn('create', '開新房間', { cls: 'b2' })}`}</form><button type="button" class="tx" data-a="how" style="margin-top:8px">第一次玩？先看怎麼玩</button>${err ? `<p class="rt" style="margin-top:12px">${h(err)}</p>` : ''}</div>`;
    last = '';
  }
  const link = () => `${location.origin}${location.pathname}#${code}`;
  function lobby() {
    const n = v.n, H = isHost(), k = Math.max(5, n), c = TABLE[k], L = Object.keys(ROLES).filter(r => ROLES[r].camp === 'L'), D = Object.keys(ROLES).filter(r => ROLES[r].camp === 'D'), bal = v.roles.reduce((a, r) => a + ROLES[r].bal, 0), R = v.rules, pol = R.mode === 'polaroid';
    const chips = l => `<div class="rl">${l.map(r => `<button type="button" class="${v.roles.includes(r) ? 'on' : ''} ${ROLES[r].camp}" data-a="role" data-r="${r}" aria-pressed="${v.roles.includes(r)}"><img src="${img('a' + r)}" alt="" loading="lazy">${ROLES[r].name}</button>`).join('')}</div>`;
    return [`<main>${api.solo ? '<h2>大廳</h2>' : `<div class="code"><div class="clap"></div><p class="dim" style="margin-top:10px">房號</p><b>${code}</b>${ui.qr ? api.qr(link()) : ''}</div><div class="row">${btn('copy', '複製邀請連結', { cls: 'b2' })}${btn('qr', ui.qr ? '收起 QR 碼' : '顯示 QR 碼', { cls: 'b2' })}</div>`}
<div class="row"><h3>${n} 人在場</h3>${H && n < 10 ? `<button type="button" class="tx fix" data-a="addBot">加一位電腦玩家</button>` : ''}</div>
${v.players.map(p => `<div class="row">${person(p)}${H && p.id !== v.me ? `<button type="button" class="tx fix" data-a="kick" data-p="${p.id}" aria-label="移除 ${h(p.name)}">移除</button>` : ''}</div>`).join('')}
<div><h3>玩法</h3><div class="modes">${[['polaroid', '拍立得玩法', '按快門，照片一張一張吐出來。隊長不上車要請隊員代放。拍到鬼會有人中邪。'], ['digital', '數位相機玩法', '拍完直接公布全部照片。沒有代放，也沒有中邪。']].map(([m, t, x]) => `<button type="button" data-a="mode" data-m="${m}" class="${R.mode === m ? 'on' : ''}" aria-pressed="${R.mode === m}" ${H ? '' : 'disabled'}><b>${t}</b><small>${x}</small></button>`).join('')}</div>${H ? '' : '<p class="dim sm">由房主選。</p>'}</div>
<div><details data-k="rules" ${ui.rules ? 'open' : ''}><summary>其他規則</summary><div>${H ? '' : '<p class="dim sm">只有房主能改。</p>'}
${pol ? sw('rule', 'possess', R.possess, '逃跑階段與中邪', '拍到鬼之後，亡者讓一個人中邪，不能上車', !H) + sw('rule', 'possessLong', R.possessLong, '中邪到符咒解除為止', '關掉的話，只停下一次', !H) + sw('rule', 'leaderMust', R.leaderMust, '隊長一定上車', '關掉的話，隊長可以不上車，把自己的照片交給一名隊員代放', !H) + `<div><b>留一張在相機裡不洗</b><div class="pick" style="margin-top:8px">${[['out', '隊長不在車上時'], ['always', '每次都留'], ['none', '都不留']].map(([k, t]) => `<button type="button" data-a="keep" data-m="${k}" class="${R.keep === k ? 'on' : ''}">${t}</button>`).join('')}</div><p class="dim sm" style="margin-top:8px">隊長決定留哪一張。</p></div>` : ''}${pol && R.keep !== 'none' ? sw('rule', 'retakeShowsKept', R.retakeShowsKept, '重拍時連擋下的照片也翻開', '', !H) : ''}
${pol && n <= 7 ? sw('rule', 'min3', R.min3, '每次至少 3 人上車', '原表有些場次只派 2 人', !H) : ''}${sw('rule', 'charm', R.charm, '符咒', `${n >= 7 ? '三張，第 2～4 場結束各可用一張' : '一張，由當回合隊長決定'}。${pol ? '查一個人，或救一個中邪的人' : '查一個人是不是亡者'}`, !H)}${n >= 7 ? `<div><b>後半場的保護</b><div class="pick" style="margin-top:8px">${[['amulet', '護身符'], ['star', '第 4 次要兩張'], ['none', '都不要']].map(([k, t]) => `<button type="button" data-a="guard" data-m="${k}" class="${R.guard === k ? 'on' : ''}">${t}</button>`).join('')}</div><p class="dim sm" style="margin-top:8px">${{ amulet: '第 3～5 場，剛好洗出一張靈異照片時，隊長可以用護身符擋掉。整局一次。', star: '第 4 場要洗出兩張靈異照片才算拍到鬼。', none: '洗出一張靈異照片就算拍到鬼。' }[R.guard]}</p></div>` : '<p class="dim sm">護身符 7 人以上才有。</p>'}
<p class="dim sm">每次小隊人數（${k} 人局）</p><div class="step">${v.sizes.map((x, i) => `<div><small>第 ${i + 1} 次</small>${H ? `<button type="button" data-a="size" data-i="${i}" data-v="${x + 1}" aria-label="第 ${i + 1} 次加一人">＋</button>` : ''}<b>${x}</b>${H ? `<button type="button" data-a="size" data-i="${i}" data-v="${x - 1}" aria-label="第 ${i + 1} 次減一人">－</button>` : ''}</div>`).join('')}</div></div></details>
<details data-k="roles" ${ui.roles ? 'open' : ''}><summary>角色：${k} 人局</summary><div><p class="dim sm">活人 ${c.live} 個、亡者 ${c.dead} 個。平衡值加總 ${bal > 0 ? '+' : ''}${bal}，越接近 0 越平均（這是設計時的估計，要靠試玩驗證）。</p>${H ? btn('roleReset', '用建議組合', { cls: 'b2' }) : ''}<h3>活人</h3>${chips(L)}<h3>亡者</h3>${chips(D)}</div></details></div></main>`,
      `${H ? btn('start', v.rolesProblem ? h(v.rolesProblem) : '開始', { dis: !!v.rolesProblem }) : `<p style="text-align:center">等房主 ${nm(v.host)} 開始</p>`}<div class="row"><button type="button" class="tx" data-a="how">怎麼玩</button><button type="button" class="tx" data-a="leave">離開房間</button></div>`];
  }

  /* ---------- 遊戲畫面 ---------- */
  function topbar() {
    const [, pn, tm] = v.place, sizes = v.sizes;
    const [mine, txt] = now(); return `<div class="top"><div class="clap"></div><div class="bar"><div class="where">第 ${v.round + 1} 場　${pn}<small>${tm}${v.reject ? `・流標 ${v.reject} 次` : ''}${v.blackout ? '・停電中' : ''}${v.amulet ? `・護身符${v.amulet.used ? '用掉了' : v.round < 2 ? '第 3 場起' : '還在'}` : ''}${v.charm ? `・符咒 ${v.charm.left} 張` : ''}</small></div><div class="trk" role="img" aria-label="正常 ${v.results.filter(x => x === 'normal').length} 次，拍到鬼 ${v.results.filter(x => x === 'ghost').length} 次">${sizes.map((x, i) => `<i class="${v.results[i] ?? ''} ${i === v.round && !v.results[i] ? 'now' : ''} ${i === 3 && v.n >= 7 && v.rules.guard === 'star' && !v.results[i] ? 'star' : ''}">${v.results[i] ? `<b>${v.results[i] === 'ghost' ? '鬼' : ''}</b>` : ''}</i>`).join('')}</div></div>${rail()}<div class="turn ${mine ? 'mine' : ''}" role="status">${mine ? '<b>輪到你</b>' : ''}<span>${txt}</span></div></div>`;
  }
  const wait = ids => ids.length > 3 ? `等 ${ids.length} 個人` : `等 ${list(ids)}`, rest = done => v.players.map(p => p.id).filter(i => !done.includes(i));
  // 每個畫面最上面那一條：輪到你做什麼，或現在在等誰。[是不是輪到你, 文字]
  function now() {
    const d = v.d ?? {}, L = lead(), nx = t => L || isHost() ? [true, t] : [false, `等隊長 ${nm(v.leader)} 或房主繼續`];
    switch (v.phase) {
      case 'night': return d.ready.includes(v.me) ? [false, `${wait(rest(d.ready))} 看身分`] : [true, ui.seen ? '看完了，按「我看好了」' : '翻開你的身分牌'];
      case 'team': return L ? [true, '你是隊長，選人上車'] : [false, `等隊長 ${nm(v.leader)} 選人，大家先討論`];
      case 'vote': return d.voted.includes(v.me) ? [false, `${wait(rest(d.voted))} 投票`] : [true, '投票：讓這些人上車嗎'];
      case 'voted': return nx(d.pass ? '開票了，按「上車拍照」' : '流標了，換下一位隊長');
      case 'shoot': return d.slots.includes(v.me) && !d.done.includes(v.me) ? [true, d.slots.filter(i => i === v.me).length > 1 ? '兩副照片各選一張' : '選一張照片，放進相機'] : [false, `${wait([...new Set(d.slots)].filter(i => !d.done.includes(i)))} 放照片`];
      case 'block': return L ? [true, '點你最懷疑的人，擋下他的照片'] : [false, `等隊長 ${nm(v.leader)} 擋一張照片`];
      case 'develop': return d.full ? nx('照片公布完了，看結果') : L ? [true, `按快門，相機裡還有 ${d.total - d.shown.length} 張`] : [false, `等隊長 ${nm(v.leader)} 按快門`];
      case 'amulet': return L ? [true, '決定要不要用護身符'] : [false, `等隊長 ${nm(v.leader)} 決定護身符`];
      case 'result': return nx('看完結果，按「繼續」');
      case 'charm': { const U = v.charm.user; return d.step === 'push' ? d.target === v.me ? [true, '回答符咒的問題'] : [false, `等 ${nm(d.target)} 回答`] : U === v.me ? [true, d.step === 'say' ? '公開說出結果' : '要不要用符咒'] : [false, `等 ${nm(U)} ${d.step === 'say' ? '公布結果' : '決定符咒'}`]; }
      case 'escape': return v.me && d.mine ? [false, `${wait(rest(d.done))} 選人`] : [true, '選一個人，別讓旁邊看到'];
      case 'escaped': return nx('看完按「下一場」');
      case 'hunt': return d.hunter === v.me ? [true, '指認誰是驅魔少女'] : [false, `等 ${nm(d.hunter)} 指認`];
      case 'end': return isHost() ? [true, '這一局結束了'] : [false, '這一局結束了，等房主開下一局'];
    }
  }
  const STEPS = () => [['team', '選人'], ['vote', '投票'], ['shoot', '放照片'], ...(v.keeping || (v.phase === 'team' && v.subOn && (v.rules.keep === 'always' || (v.rules.keep === 'out' && lead() && ui.team && !ui.team.includes(v.me)))) ? [['block', '擋一張']] : []), ['develop', v.rules.mode === 'polaroid' ? '按快門' : '公布照片']];
  const rail = () => { const st = STEPS(), i = st.findIndex(x => x[0] === ({ voted: 'vote', result: 'develop', amulet: 'develop' }[v.phase] ?? v.phase)); return i < 0 ? '' : `<ol class="rail" aria-label="這一場的步驟">${st.map((x, k) => `<li class="${k < i ? 'ok' : k === i ? 'cur' : ''}" ${k === i ? 'aria-current="step"' : ''}>${x[1]}</li>`).join('')}</ol>`; };
  // 第一次遇到才出現的一句話。內容不分身分，旁人看不出你是誰
  const TIPS = {
    night: '大部分人是活人，有幾個是亡者混進來的。活人要拍到三次正常；亡者要讓大家三次拍到鬼。身分不能給別人看。',
    team: '隊長選人上車拍照。車上有亡者，就可能拍到鬼。名字下面的數字是他上過第幾場，黃色正常，青色拍到鬼。',
    vote: '超過一半投「出發」才上車。沒過就換下一位隊長。覺得名單裡有亡者，就投反對。',
    shoot: '每個上車的人偷偷放一張照片進相機。放完會洗牌，沒有人知道哪張是誰的。',
    block: '隊長憑懷疑擋下一張照片，不洗出來。擋中靈異照片，就救了這一場。',
    develop: '所有照片都會公開。只要出現一張靈異照片，這一場就算拍到鬼。',
    amulet: '護身符整局只能用一次，只有第 3、4、5 場能用，由當場的隊長決定。它只擋得掉一張靈異照片。',
    charm: '符咒有兩種用法：查一個人是不是亡者，或救一個中邪的人。查完要公開說結果，說謊也可以。',
    escape: '每次拍到鬼，亡者會讓一個人中邪，不能上車拍照。每個人都要選，這樣旁邊的人看不出誰是亡者。',
    hunt: '活人拍到三次正常，還差一關：厲鬼如果認出誰是驅魔少女，亡者就逆轉獲勝。',
  };
  const mem = {}, tip = () => TIPS[v.phase] && !mem[v.phase] && store.get('tip-' + v.phase) !== '1' ? `<div class="tip"><p>${TIPS[v.phase]}</p><button type="button" data-a="tip">知道了</button></div>` : '';
  function howto() {
    const dg = v?.rules?.mode === 'digital', s = [['lobby_n', '選人、投票', `隊長選幾個人上車，全員投票，超過一半同意才出發。${dg ? '隊長也可以不選自己。' : '隊長也可以不上車，把自己的照片交給一名隊員代放。'}`], ['stairs_g', '放照片進相機', '上車的人各放一張。活人只能放正常照片，亡者可以放靈異照片。'],
      dg ? ['corr_g', '公布照片', '全部交齊後，照片洗牌，直接全部公布。有一張靈異，就算拍到鬼。'] : ['corr_g', '按快門，出照片', '照片洗牌後，隊長按一下快門吐出一張，直到出完。有一張靈異，就算拍到鬼。隊長不在車上時會多一張照片，由隊長選一張留在相機裡不洗。'],
      ...(dg ? [] : [['poss', '拍到鬼會中邪', '亡者讓一個人中邪，他不能上車拍照，但還能討論、投票、當隊長。用符咒才能解除。']]), ['a19', '三次分勝負', '三次拍到鬼，亡者獲勝。三次正常之後，厲鬼還有一次機會指認驅魔少女，指中就逆轉。']];
    sheet(`<h2>怎麼玩</h2>${s.map(x => `<div class="how"><img src="${img(x[0])}" alt=""><div><h3>${x[1]}</h3><p>${x[2]}</p></div></div>`).join('')}<p class="dim">${dg ? '這是數位相機玩法。' : '這是拍立得玩法。房主也可以改選數位相機玩法：拍完直接公布全部照片，沒有代放，也沒有中邪。'}7 人以上還有護身符：第 3、4、5 場選一場用，擋掉一張靈異照片。</p><p class="dim">符咒可以查一個人是不是亡者${dg ? '' : '，或救一個中邪的人'}。7 人以上有三張，第 2、3、4 場結束各可以用一張，用完把使用權交給那個人。5、6 人只有一張，由當回合的隊長決定。</p>${v?.roles && v.phase !== 'lobby' ? `<div class="hist"><h3>這一局有這些角色</h3>${v.roles.map(r => `<p class="sm"><b class="${ROLES[r].camp === 'D' ? 'gt' : 'at'}">${ROLES[r].name}</b>　${ROLES[r].text}</p>`).join('')}</div>` : ''}${btn('tips', '重新顯示每一步的提示', { cls: 'b2' })}<p class="sm"><a href="https://claude.ai/artifact/EaUpuaJ4BS8L4d1T4iUv9x" target="_blank" rel="noopener" style="color:var(--ac)">看完整規則書</a></p>`);
  }
  const S = {
    night() {
      const d = v.d.ready.includes(v.me);
      return [`<h2>先看你的身分</h2><p>找個沒人看得到螢幕的角度再翻開。</p><div class="stage" style="width:min(72%,250px)"><button type="button" class="pol back" data-a="id"><span class="im"></span><span class="cap">翻開身分牌</span></button></div>`, d ? '' : ui.seen ? btn('ready', '我看好了') : btn('id', '翻開身分牌')];
    },
    team() {
      const me = lead(), canGo = v.subOn && !v.mustLead && v.possessed !== v.me, t = ui.team ??= v.mustLead || canGo ? [v.me] : [], out = v.subOn && !t.includes(v.me), size = v.size, poss = v.possessed;
      const intro = `<div class="ban"><img src="${place('n')}" alt=""><div><h2>${v.place[1]}</h2><p>這一場派 ${v.size} 個人拍照${v.need > 1 ? '。<b class="at">要兩張靈異照片才算拍到鬼</b>' : ''}</p></div></div>${v.reject >= v.maxReject ? `<p class="say">已經流標 ${v.reject} 次。這一隊不投票，直接出發。</p>` : ''}`;
      if (!me) return [`${intro}${people()}`, ''];
      if (ui.sub && !t.includes(ui.sub)) ui.sub = null;
      return [`${intro}${v.possessed === v.me ? `<p>你中邪了，不能上車，但名單由你決定。選 ${size} 個人${v.subOn ? `，再指定其中一人替你放照片。這次一共 ${size + 1} 張${v.rules.keep === 'none' ? '' : `，洗出 ${size} 張，留 1 張在相機裡`}` : ''}。</p>` : v.mustLead ? '<p>你是隊長，一定要上車，已經幫你選好自己。</p>' : canGo ? `<div><h3>你自己要上車嗎？</h3><div class="pick" style="margin-top:8px"><button type="button" data-a="go" data-y="1" class="${out ? '' : 'on'}">我要上車</button><button type="button" data-a="go" data-y="0" class="${out ? 'on' : ''}">我不上車</button></div></div><p>${out ? `選 ${size} 個人上車，再指定其中一人替你放照片。這次一共 ${size + 1} 張${v.rules.keep === 'none' ? '' : `，洗出 ${size} 張，留 1 張在相機裡`}。` : `再選 ${size - 1} 個人一起上車。`}</p>` : '<p>你是隊長。選誰都可以，也可以選自己。</p>'}${people(p => ({ act: 'pick', cls: t.includes(p.id) ? 'on' : p.id === poss ? 'off' : '', dis: p.id === poss || ((v.mustLead || canGo) && p.id === v.me) }))}`,
        `${out && t.length === size ? `<h3>你的照片交給誰放？</h3><div class="pick">${t.map(i => `<button type="button" data-a="sub" data-p="${i}" class="${ui.sub === i ? 'on' : ''}">${nm(i)}</button>`).join('')}</div>` : ''}` + btn('team', t.length !== size ? `已選 ${t.length}／${size} 人` : out && !ui.sub ? '還要指定誰替你放照片' : v.reject >= v.maxReject ? '直接出發' : '送出名單，開始投票', { dis: t.length !== size || (out && !ui.sub) })];
    },
    vote() {
      const m = v.d.mine;
      return [`<h2>讓這些人上車嗎？</h2><div class="ppl">${v.d.team.map(i => person(v.players.find(p => p.id === i), { note: v.d.sub === i ? '替隊長多放一張，共放兩張' : '' })).join('')}</div>${v.d.sub ? `<p>隊長 ${nm(v.leader)} 不上車，照片由 ${nm(v.d.sub)} 代放。這次一共 ${v.size + 1} 張${v.keeping ? '，留 1 張不洗' : ''}。</p>` : `<p class="dim">這次一共 ${v.size} 張照片${v.keeping ? '，留 1 張不洗' : ''}。</p>`}
<div class="votes"><button type="button" class="vt y ${m === true ? 'on' : ''}" data-a="vote" data-y="1" aria-pressed="${m === true}"><i></i><span>出發</span></button><button type="button" class="vt x ${m === false ? 'on' : ''}" data-a="vote" data-y="0" aria-pressed="${m === false}"><i></i><span>反對</span></button></div>
<p class="dim">${m == null ? '全部投完才會一起公開。' : `你投了「${m ? '出發' : '反對'}」。開票前還可以改。`}</p>`, ''];
    },
    voted() {
      const d = v.d; return [`<p class="big ${d.pass ? 'at' : 'rt'}">${d.pass ? '出發' : '流標'}</p><p>${d.yes} 票出發，${v.n - d.yes} 票反對。${d.pass ? '' : '隊長換下一位。'}</p>${people(p => ({ cls: d.votes[p.id] ? 'yes' : 'no', chk: d.votes[p.id] ? '出發' : '反對', note: d.team.includes(p.id) ? '在名單上' : '' }))}`, nextBtn(d.pass ? '上車拍照' : '下一位隊長')];
    },
    shoot() {
      const d = v.d, mine = d.slots.filter(i => i === v.me).length, left = [...new Set(d.slots)].filter(i => !d.done.includes(i));
      if (!mine || d.done.includes(v.me)) return [`<h2>${mine ? '照片放進相機了' : '小隊正在放照片'}</h2>${camera(`已放 ${d.slots.filter(i => d.done.includes(i)).length}／${d.slots.length} 張`)}<p>上車的人：${list([...new Set(d.slots)])}</p>${v.sub ? `<p>隊長 ${nm(v.leader)} 不在車上，他的照片由 ${nm(v.sub)} 代放。這次一共 ${d.slots.length} 張${v.keeping ? '，會留 1 張在相機裡' : ''}。</p>` : ''}`, ''];
      const g = ui.g ??= Array(mine).fill(null), hasCards = v.roles.some(r => ROLES[r].card);
      return [`<h2>${mine > 1 ? '放兩張照片進相機' : '放一張照片進相機'}</h2><p>${mine > 1 ? '兩副照片，每副選一張。兩副都照你自己的身分選，跟隊長是誰無關：' : '點一張選起來。'}活人只能放正常照片，亡者可以選。</p>${mine > 1 ? '<div class="decks">' : ''}${g.map((x, i) => `${mine > 1 ? `<div><h3>${i ? '隊長的' : '你自己的'}</h3>` : ''}<div class="two"><button type="button" class="pol ${x === false ? 'on' : ''}" data-a="ph" data-i="${i}" data-g="0" aria-pressed="${x === false}"><span class="im"><img src="${place('n')}" alt=""></span><span class="cap">正常</span></button><button type="button" class="pol ${x === true ? 'on' : ''}" data-a="ph" data-i="${i}" data-g="1" aria-pressed="${x === true}"><span class="im"><img src="${place('g')}" alt=""></span><span class="cap">靈異</span></button></div>${mine > 1 ? '</div>' : ''}`).join('')}${mine > 1 ? '</div>' : ''}<p class="dim">忘了自己是誰，按下面的「我的身分」。</p>${hasCards ? sw('sp', '', ui.sp, '偷偷多放專屬卡', '有專屬卡的人才能放，整局一次') : ''}`, btn('shoot', g.includes(null) ? mine > 1 ? `還要選 ${g.filter(x => x === null).length} 張` : '先選好照片' : mine > 1 ? '兩張一起放進相機' : '放進相機', { dis: g.includes(null) })];
    },
    block() {
      const me = lead(); return [`<h2>擋下一張照片</h2><p>被擋的那張不會洗出來，遊戲結束前沒有人知道是什麼。</p><div class="two">${v.d.slots.map((id, i) => { const k = v.d.slots.filter(x => x === id).length > 1 ? (v.d.slots.indexOf(id) === i ? '①' : '②') : ''; return `<button type="button" class="pol back ${ui.b === i ? 'on' : ''}" data-a="bl" data-i="${i}" aria-pressed="${ui.b === i}" ${me ? '' : 'style="cursor:default"'}><span class="im"></span><span class="cap">${nm(id)}${k}</span></button>`; }).join('')}</div>`, me ? btn('block', ui.b == null ? '選一張' : `擋下 ${nm(v.d.slots[ui.b])} 的照片`, { dis: ui.b == null }) : ''];
    },
    develop() {
      const d = v.d, n = d.shown.length, c = d.shown[n - 1], pic = c === 'n' || c === 'g', kept = d.keptBy ? `・${nm(d.keptBy)} 的照片留在相機裡` : '';
      if (v.rules.mode === 'digital') return [`<h2>這一場的照片</h2><div class="two">${d.shown.map(x => mini(x)).join('')}</div>`, nextBtn('看結果')];
      const out = n ? `<div class="pol dev"><span class="im"><img src="${pic ? place('n') : img(c)}" alt=""><img class="g" src="${pic ? place(c) : img(c)}" alt=""></span><span class="cap">${pic ? v.place[1] : CARDS[c].name}<small>${v.place[2]}</small></span></div>` : '';
      return [`${camera(n < d.total && !d.stop ? `相機裡還有 ${d.total - n} 張` : '照片出完了', out, !d.full && lead())}
${n ? `<div class="late" style="text-align:center">${c === 'g' ? `<p class="big gt">拍到鬼了</p><p class="hand">${v.place[3]}</p>` : c === 'n' ? '<p class="big">沒拍到人</p>' : `<p class="say"><b>${CARDS[c].name}</b>：${CARDS[c].text}</p>`}</div>` : `<p style="text-align:center">${lead() ? '照片洗好牌了，按快門吐出第一張。' : `照片洗好牌了，看隊長 ${nm(v.leader)} 按快門。`}</p>`}
<p class="dim" style="text-align:center">第 ${n}／${d.total} 張${kept}</p>${n > 1 ? `<div class="minis">${d.shown.slice(0, -1).map(x => mini(x)).join('')}</div>` : ''}`, d.full ? `<div class="late">${nextBtn('看結果')}</div>` : lead() ? `<div class="${n ? 'late' : ''}">${btn('develop', n ? '再按一下快門' : '按下快門')}</div>` : ''];
    },
    amulet() {
      const g = lead(); return [`<h2>要用護身符擋掉嗎？</h2><p>出現一張靈異照片。用了就擋掉它，這一場改算正常${v.rules.mode === 'polaroid' && v.rules.possess ? '，也不會有人中邪' : ''}。第 3、4、5 場之中只能用一次。</p><div class="minis">${v.d.shown.map(c => mini(c)).join('')}</div>${g ? `<div class="votes"><button type="button" class="vt" data-a="amulet" data-y="1"><span>用掉</span></button><button type="button" class="vt" data-a="amulet" data-y="0"><span>先不用</span></button></div>` : `<p>由隊長 ${nm(v.leader)} 決定，大家可以給意見。</p>`}`, ''];
    },
    result() {
      const x = v.history.at(-1), g = x.result === 'ghost', still = v.possessed && v.possessLong && v.rules.mode === 'polaroid'; return [`<p class="big ${g ? 'gt' : x.result === 'void' ? '' : 'at'}">${g ? '這一場拍到鬼' : x.saved ? '護身符擋掉了' : x.result === 'void' ? '重拍，這一場不算' : '正常照片'}</p><p>${x.result === 'void' ? '相機裡剩下的照片全部翻開。換下一位隊長，同一個地點再拍一次。' : g ? `出現 ${x.ghosts} 張靈異照片，算一次拍到鬼。${x.ghosts > 1 && v.amulet && !v.amulet.used && x.round >= 2 ? '護身符只擋得掉一張，所以這次擋不住。' : ''}${still ? `${nm(v.possessed)} 還在中邪。沒有先用符咒救他，亡者這次就不能再選人。` : ''}`  : x.saved ? `隊長 ${nm(x.leader)} 用掉護身符，靈異照片不算，這一場是正常。` : x.ghosts ? `洗出 ${x.ghosts} 張靈異照片，這一場要 ${x.need} 張才算。` : '洗出來的照片都沒有拍到人。'}</p><div class="minis">${x.cards.map(c => mini(c)).join('')}${x.exposed ? x.exposed.map(c => mini(c)).join('') : x.keptBy ? mini('', '沒洗') : ''}</div>${v.blackoutNext ? '<p class="say">電閘被拉下了。下一回合不能用專屬卡，也不能查驗。</p>' : ''}<p>目前正常 ${v.results.filter(r => r === 'normal').length} 次，拍到鬼 ${v.results.filter(r => r === 'ghost').length} 次。先到三次就分勝負。</p><p class="dim">上車的人：${list(x.team)}</p>`, nextBtn('繼續')];
    },
    charm() {
      const d = v.d, U = v.charm.user, me = U === v.me, t = d.target, big = !!v.charm.holder, pol = v.rules.mode === 'polaroid', mode = ui.cu ?? (d.targets.length ? 'check' : 'save');
      if (d.step === 'pick' && !me) return [`<h2>${nm(U)} 決定要不要用符咒</h2><p>符咒還有 ${v.charm.left} 張。可以查一個人是不是亡者${pol ? '，或救一個中邪的人' : ''}。${big ? '用了之後，使用權會交給那個人。' : ''}</p>${people()}`, ''];
      if (d.step === 'pick') return [`<h2>要用符咒嗎？</h2><p>還有 ${v.charm.left} 張，一張只能選一種用法。${big ? '用了之後，使用權會交給那個人。' : '由當回合的隊長決定，整局只有這一張。'}</p>${pol ? `<div class="modes"><button type="button" data-a="cu" data-m="check" class="${mode === 'check' ? 'on' : ''}" aria-pressed="${mode === 'check'}" ${d.targets.length ? '' : 'disabled'}><b>查一個人</b><small>他是不是亡者</small></button><button type="button" data-a="cu" data-m="save" class="${mode === 'save' ? 'on' : ''}" aria-pressed="${mode === 'save'}" ${d.save ? '' : 'disabled'}><b>救一個人</b><small>${d.save ? `解除 ${nm(v.possessed)} 的中邪` : '現在沒有人中邪'}</small></button></div>` : ''}
${mode === 'check' ? people(p => { const o = d.targets.includes(p.id); return { act: 'cp', cls: ui.c === p.id ? 'on' : o ? '' : 'off', dis: !o, note: !o && p.id !== v.me ? '拿過符咒' : '' }; }) : ''}`,
        `${mode === 'save' ? btn('charmSave', `救 ${nm(v.possessed)}`, { dis: !d.save }) : btn('charmCheck', ui.c ? `查 ${nm(ui.c)}` : '選一個人', { dis: !ui.c })}<button type="button" class="tx" data-a="charmSkip">這次不用</button>`];
      if (d.step === 'push' && t === v.me) return [`<h2>${nm(U)} 用符咒查你：你是亡者嗎？</h2><p>只有 ${nm(U)} 看得到你的答案。${d.liar ? '你可以說謊。' : '你只能照實回答。'}</p><div class="votes"><button type="button" class="vt" data-a="push" data-y="1"><span>是</span></button><button type="button" class="vt" data-a="push" data-y="0"><span>不是</span></button></div>`, ''];
      if (d.step === 'say' && me) return [`<h2>他回答「${d.answer ? '是' : '不是'}」</h2><p>只有你看得到。現在當著大家的面，你要說 ${nm(t)} 是不是亡者？可以說謊。</p><div class="votes"><button type="button" class="vt" data-a="told" data-y="1"><span>他是</span></button><button type="button" class="vt" data-a="told" data-y="0"><span>他不是</span></button></div>`, ''];
      return [`<h2>${nm(U)} 正在查 ${nm(t)}</h2><p>${nm(U)} 會公開說結果，但他可能說謊。</p>${people()}`, ''];
    },
    escape() {
      const d = v.d, a = d.awake, mine = d.mine; document.body.classList.add('dark');
      return [`<h2>拍到鬼，快逃</h2><p>從剛才上車的人裡選一個。${a ? '亡者選最多的那個人會中邪。' : '選你最懷疑的，結束後才公開。'}</p><div class="ppl">${v.team.map(i => person(v.players.find(p => p.id === i), { act: 'dk', cls: (mine ?? ui.k) === i ? 'on' : '', dis: !!mine, note: a && d.mates.filter(m => m[1] === i).length ? `${list(d.mates.filter(m => m[1] === i).map(m => m[0]))} 選了` : '' })).join('')}</div>`, mine ? '' : btn('dark', ui.k ? `就選 ${nm(ui.k)}` : '選一個人', { dis: !ui.k })];
    },
    escaped() { const m = v.d.p === v.me; return [`<div class="stage"><div class="pol"><span class="im"><img src="${img('poss')}" alt="一隻蒼白的手蓋在另一隻手上" style="object-position:50% 40%"></span><span class="cap">${nm(v.d.p)}</span></div></div><p class="big gt" style="text-align:center">${m ? '你' : nm(v.d.p)} 中邪了</p><p>${v.possessLong ? '用符咒解除之前都不能上車' : '下一次拍照不能上車'}，但還是可以討論、投票。輪到${m ? '你' : '他'}當隊長時，可以組隊，只是要指定別人替他放照片。</p>`, nextBtn('下一場')]; },
    hunt() {
      const m = v.d.hunter === v.me; return [`<p class="big">抓交替</p><p>三張正常照片到手，但還沒結束。${nm(v.d.hunter)} 是厲鬼老闆娘，要指認誰是驅魔少女。指中，亡者逆轉獲勝。</p><p class="dim">亡者可以公開討論。活人可以演戲，混淆他們。</p>${people(p => m ? { act: 'hk', cls: ui.h === p.id ? 'on' : p.id === v.me ? 'off' : '', dis: p.id === v.me } : {})}`, m ? btn('hunt', ui.h ? `指認 ${nm(ui.h)}` : '選一個人', { dis: !ui.h, cls: 'red' }) : ''];
    },
    end() {
      const D = v.winner === 'D', T = { ghosts: ['亡者獲勝', '老闆娘把照片夾進登記簿，一格一格寫上你們的名字。主桌的空椅子坐滿了。玫瑰酒店，今晚客滿。'], hunt: ['亡者逆轉獲勝', '老闆娘走到她面前，客氣地笑了笑：「原來是你。」只有她看得見出去的門。她一被留下，門就不見了。'], survive: ['活人獲勝', '櫃檯的鈴自己響了一聲，門開了，外面天剛亮。車開了十分鐘，司機的手機響了：「你們怎麼開走了？我們還在便利商店等。」'] }[v.how], f = ui.f ??= {};
      const ask = (k, q, o) => `<div><h3>${q}</h3><div class="pick" style="margin-top:8px">${o.map(([val, t]) => `<button type="button" data-a="fb" data-k="${k}" data-v="${val}" class="${String(f[k]) === String(val) ? 'on' : ''}">${t}</button>`).join('')}</div></div>`;
      return [`<p class="big ${D ? 'gt' : 'at'}">${T[0]}</p><p class="hand">${T[1]}</p>${v.hunted ? `<p>${nm(v.d?.hunter ?? v.players.find(p => p.role === '19').id)} 指認了 ${nm(v.hunted)}。</p>` : ''}${(() => { const p = v.players.find(p => p.role === '30'); if (!p || D) return ''; const ok = v.haunted.includes(p.id); return `<p class="say">${nm(p.id)} 是金牌主持人，${ok ? '中邪過，跟活人一起贏。' : '整局都沒中邪過，只有他算輸。'}</p>`; })()}
<div class="rv">${v.players.map(p => `<div class="${ROLES[p.role].camp}"><img src="${img('a' + p.role)}" alt=""><b>${h(p.name)}</b><br>${ROLES[p.role].name}</div>`).join('')}</div>
${api.solo ? '' : v.fed ? `<p class="say">收到你的意見了，謝謝。（${v.fedCount} 份）</p>` : `<div class="end"><h2>幫忙填一下，一分鐘</h2>${ask('fun', '好不好玩？', [[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5 很好玩']])}${ask('pace', '節奏', [['太拖', '太拖'], ['剛好', '剛好'], ['太快', '太快']])}${ask('again', '想再玩一局嗎？', [['想', '想'], ['看情況', '看情況'], ['不想', '不想']])}<div><h3>哪裡看不懂、無聊或不公平？</h3><textarea id="ftext" style="margin-top:8px" maxlength="600" aria-label="意見">${h(f.text)}</textarea></div>${btn('feedback', '送出意見', { dis: !f.fun })}</div>`}
${isHost() && !api.solo ? btn('export', `複製試玩紀錄（${v.fedCount} 份意見）`, { cls: 'b2' }) : ''}`, isHost() ? btn('again', '回大廳，再玩一局') : ''];
    },
  };

  /* ---------- 蓋在上面的頁面 ---------- */
  function sheet(html) { const o = $('#ov'); o.innerHTML = `<div class="ov"><div><button type="button" class="x" data-a="close">關閉</button>${html}</div></div>`; o.querySelector('.x').focus(); }
  const close = () => { $('#ov').innerHTML = ''; };
  const BOARD = { '30': [245, 601, 328, 229], '05': [251, 497, 318, 251], '06': [251, 532, 318, 233], '08': [259, 585, 301, 231], '13': [238, 727, 335, 235] };
  function identity() {
    const s = v.self, R = ROLES[s.role], b = BOARD[s.role] ?? [246, 600, 327, 230];
    sheet(`<div class="idc"><img src="${img('a' + s.role)}" alt="${R.name}的試鏡照"><div class="nm" style="left:${b[0] / 8.15}%;top:${(b[1] - 14) / 10.87}%;width:${b[2] / 8.15}%;height:${b[3] / 10.87}%"><small>No. ${s.role}</small>${R.name.replace(' ', '<br>').replace('金牌主', '金牌<br>主')}</div></div><p style="text-align:center"><span class="tag ${s.camp}">${s.camp === 'D' ? '亡者' : '活人'}</span></p><p>${R.text}</p>${s.camp === 'D' ? '<p class="dim">亡者要三次拍到鬼，或在最後認出驅魔少女。</p>' : '<p class="dim">活人要拍到三張正常照片，而且驅魔少女不能被厲鬼認出來。</p>'}${s.notes.map(n => `<div><h3>${n.text}</h3>${n.ids.length ? `<div class="names">${n.ids.map(i => `<b>${nm(i)}</b>`).join('')}</div>` : ''}${n.hidden ? '<p class="dim sm" style="margin-top:6px">場上還有一個無影鬼，你看不到。</p>' : ''}</div>`).join('')}${s.card ? `<p class="say">你有一張專屬卡：${CARDS[s.card].name}。上車拍照時可以偷偷多放進去。</p>` : ''}${btn('close', '蓋回去')}`);
  }
  function records() {
    const L = [...v.log].filter(x => ['vote', 'forced', 'charm', 'amulet', 'possessed', 'shot', 'bot', 'claimed'].includes(x.kind)); let hi = 0;
    const out = [0, 1, 2, 3, 4].map(r => { const it = L.filter(x => x.r === r); if (!it.length) return ''; return `<div class="hist"><h3>第 ${r + 1} 場　${PLACES[r][1]}</h3>${it.map(x => {
      if (x.kind === 'vote') { const y = v.players.filter(p => x.votes[p.id]).map(p => p.id), n = v.players.filter(p => !x.votes[p.id]).map(p => p.id); return `<p class="sm">隊長 ${nm(x.leader)} 選了 <b>${list(x.team)}</b>：${x.pass ? '<b class="at">出發</b>' : '<b class="rt">流標</b>'}<br><span class="dim">贊成 ${list(y) || '無'}<br>反對 ${list(n) || '無'}</span></p>`; }
      if (x.kind === 'forced') return `<p class="sm">流標太多次，隊長 ${nm(x.p)} 直接出發。</p>`;
      if (x.kind === 'amulet') return `<p class="sm">隊長 ${nm(x.p)} ${x.use ? '用掉護身符，擋掉一張靈異照片' : '沒有用護身符'}。</p>`;
      if (x.kind === 'charm') return `<p class="sm">${nm(x.from)} ${x.use === 'skip' ? '沒有用符咒' : x.use === 'save' ? `用符咒救了 ${nm(x.to)}，中邪解除` : `用符咒查了 ${nm(x.to)}，公開說他「${x.said ? '是' : '不是'}」亡者`}。</p>`;
      if (x.kind === 'possessed') return `<p class="sm">${nm(x.p)} 中邪。</p>`;
      if (x.kind === 'bot') return `<p class="sm">${nm(x.p)} 改由電腦代打，座位開放中。</p>`; if (x.kind === 'claimed') return `<p class="sm">${nm(x.p)} 換手機回來了。</p>`;
      const e = v.history[hi++]; return `<p class="sm">上車：<b>${list(e.team)}</b>${e.sub ? `（${nm(e.sub)} 替隊長多放一張）` : ''}${e.keptBy ? `；${nm(e.keptBy)} 的照片沒洗` : ''}</p><div class="minis">${e.all ? e.all.map(c => mini(c.special ?? (c.ghost ? 'g' : 'n'), nm(c.by), e.round)).join('') : e.cards.concat(e.exposed ?? []).map(c => mini(c, undefined, e.round)).join('')}</div>`;
    }).join('')}</div>`; }).join('');
    const sus = v.suspects?.length ? `<div class="hist"><h3>逃跑時大家懷疑誰</h3>${v.suspects.map(x => `<p class="sm">第 ${x.round + 1} 場：${Object.entries(x.picks).map(([a, b]) => `${nm(a)} 懷疑 ${nm(b)}`).join('、')}</p>`).join('')}</div>` : '';
    const ct = v.charmTruth?.length ? `<div class="hist"><h3>符咒的真相</h3>${v.charmTruth.map(x => `<p class="sm">${nm(x.from)} 查 ${nm(x.to)}：回答「${x.answer ? '是' : '不是'}」，他說「${x.said ? '是' : '不是'}」</p>`).join('')}</div>` : '';
    sheet(`<h2>紀錄</h2>${out || '<p class="dim">還沒有紀錄。</p>'}${ct}${sus}`);
  }
  function more() {
    const P = v.phase !== 'lobby' && v.phase !== 'end';
    sheet(`<h2>更多</h2>${sw('opt', 'sound', opt.sound, '聲音', '快門聲、驚嚇音效')}${sw('opt', 'scare', opt.scare, '驚嚇畫面', '中邪時整個螢幕跳出鬼臉')}
${P && isHost() ? `<div class="hist"><h3>房主</h3>${api.solo ? '' : `<p class="dim sm">有人斷線或離開時，可以讓電腦代打。他用一樣的名字再加入，就能拿回座位。</p><div class="pick">${v.players.filter(p => p.id !== v.me && !p.bot).map(p => `<button type="button" data-a="bot" data-p="${p.id}">${h(p.name)} 換電腦</button>`).join('')}</div>`}${ui.ab ? btn('abort', '確定結束這一局', { cls: 'red' }) : btn('ab', '中止這一局，回大廳', { cls: 'b2' })}</div>` : ''}${P && !api.solo ? `<div class="hist"><p class="dim sm">這支手機想去別的房間時用。遊戲會等你回來；你不回來的話，請房主換電腦代打。</p>${btn('out', '這支手機離開房間', { cls: 'b2' })}</div>` : ''}`);
  }
  function report() {
    const t = [`《鬼影實錄》線上試玩紀錄`, `${v.n} 人（電腦 ${v.players.filter(p => p.bot).length}），${v.rules.mode === 'polaroid' ? '拍立得玩法' : '數位相機玩法'}，中邪 ${v.rules.possess && v.rules.mode === 'polaroid' ? v.rules.possessLong ? '到符咒解除' : '停一次' : '無'}，符咒 ${v.rules.charm ? v.n >= 7 ? 3 : 1 : 0} 張，保護 ${v.n >= 7 ? { amulet: '護身符', star: '第 4 次要兩張', none: '無' }[v.rules.guard] : '無'}，小隊 ${v.sizes.join('/')}`, `結果：${{ ghosts: '亡者獲勝（三次拍到鬼）', hunt: '亡者逆轉（認出驅魔少女）', survive: '活人獲勝' }[v.how]}`, `身分：${v.players.map(p => `${p.name}${p.bot ? '(電腦)' : ''}=${ROLES[p.role].name}`).join('、')}`];
    const N = i => v.players.find(p => p.id === i)?.name;
    for (const e of v.history) t.push(`第 ${e.round + 1} 場 隊長 ${N(e.leader)}：${e.all.map(c => `${N(c.by)}${c.special ? '+' + CARDS[c.special].name : c.ghost ? '靈異' : '正常'}${c.kept ? '(擋下)' : ''}`).join('、')} → ${{ ghost: '拍到鬼', normal: '正常', void: '重拍' }[e.result]}${e.saved ? '（護身符擋掉）' : ''}`);
    const rej = v.log.filter(x => x.kind === 'vote' && !x.pass).length; if (v.times.length) { const a = v.times[0].t, z = v.times.at(-1).t; t.push(`流標 ${rej} 次，全長 ${Math.round((z - a) / 60000)} 分鐘`); }
    for (const f of v.feedback) t.push(`【${f.name}】好玩 ${f.fun}/5，節奏 ${f.pace || '未填'}，再玩 ${f.again || '未填'}：${f.text || '（沒寫）'}`); return t.join('\n');
  }

  /* ---------- 更新 ---------- */
  function draw() {
    if (!v) return; const [body, foot] = v.phase === 'lobby' ? lobby() : S[v.phase]();
    const html = v.phase === 'lobby' ? body + `<div class="foot">${foot}</div>` : `${topbar()}<main>${tip()}${body}</main><div class="foot">${foot}<div class="menu"><button type="button" data-a="id">我的身分</button><button type="button" data-a="rec">紀錄</button><button type="button" data-a="how">怎麼玩</button><button type="button" data-a="more">更多</button></div></div>`;
    if (html === last) return; const f = document.activeElement?.id, pos = document.activeElement?.selectionStart; last = html; app.innerHTML = html; if (f) { const e = document.getElementById(f); if (e) { e.focus(); try { e.setSelectionRange(pos, pos); } catch {} } }
  }
  function take(nv) {
    if (nv.gone) { store.set('seat', null); token = null; run++; close(); return home('你已經不在那個房間了。'); }
    if (v && nv.seq < v.seq) return; const old = v; v = nv; const k = [v.phase, v.game, v.round, v.leader, v.reject, v.d?.step].join();
    if (k !== key) { $('#toast').classList.remove('on'); const fresh = key !== ''; key = k; ui = v.phase === 'lobby' ? { qr: ui.qr, rules: ui.rules, roles: ui.roles } : {}; document.body.classList.remove('dark'); if (fresh && v.phase !== 'night') { if (v.phase !== 'lobby') close(); } scrollTo(0, 0);
      if (old && v.phase === 'escaped' && v.d.p === v.me) scare(); if (old && v.phase === 'escape') play('knock'); }
    if (old && v.phase === 'develop' && old.phase === 'develop' && v.d.shown.length > old.d.shown.length) { play('shot'); if (v.d.shown.at(-1) === 'g') play('ghost'); }
    if (old && v.phase === 'develop' && old.phase === 'shoot' && v.d.shown.length) { play('shot'); if (v.d.shown.includes('g')) play('ghost'); }
    const my = v.phase !== 'lobby' && v.phase !== 'end' && now()[0]; if (my && !turn && old && !document.querySelector('.scare')) { play('turn'); try { navigator.vibrate?.(60); } catch {} } turn = my;
    draw();
  }
  function scare() { if (!opt.scare) return; $('#ov').innerHTML = `<button type="button" class="scare" data-a="close" aria-label="關閉"><img src="${img('poss')}" alt=""><span>抓到你了</span></button>`; play('scare'); try { navigator.vibrate?.([400, 80, 600]); } catch {} }
  async function loop() { const my = ++run; let bad = 0; while (my === run && token) { try { const nv = await api.poll(code, token, v?.seq ?? -1); if (my !== run) return; if (off) { off = false; toast('連線恢復了'); } bad = 0; take(nv); } catch (e) { if (my !== run) return; if (++bad === 2) { off = true; toast('連線中斷，正在重連'); } await new Promise(r => setTimeout(r, Math.min(5000, 700 * bad))); } } }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && token) { loop(); wake(); } });
  const wake = () => { try { navigator.wakeLock?.request('screen').catch(() => {}); } catch {} };
  async function send(a) { if (busy) return; busy = true; try { take(await api.act(code, token, a)); } catch (e) { toast(e.message || '沒有送出，再試一次'); } finally { busy = false; } }
  async function enter(fn) { const name = $('#name').value.trim(); if (!name) return toast('先輸入你的名字'); if (busy) return; busy = true; store.set('name', name); try { const r = await fn(name); code = r.code; token = r.token; key = ''; v = null; if (!api.solo) { store.set('seat', JSON.stringify({ code, token })); try { history.replaceState(null, '', '#' + code); } catch {} } wake(); loop(); } catch (e) { toast(e.message || '連不上，再試一次'); } finally { busy = false; } }
  const A = {
    create: () => enter(n => api.create(n)), join: () => { const c = $('#code').value.replace(/\D/g, ''); if (c.length !== 5) return toast('房號是 5 位數字'); enter(n => api.join(c, n)); }, solo: () => enter(n => api.create(n, ui.cnt ?? 7)),
    cnt: b => { ui.cnt = +b.dataset.n; $('#cnt').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); },
    copy: async () => { try { if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: '鬼影實錄', text: `來玩《鬼影實錄》，房號 ${code}`, url: link() }); else { await navigator.clipboard.writeText(link()); toast('連結複製好了'); } } catch (e) { if (e.name !== 'AbortError') toast(link()); } },
    qr: () => { ui.qr = !ui.qr; draw(); }, id: () => { ui.seen = true; draw(); identity(); }, rec: records, more, close, ab: () => { ui.ab = true; more(); },
    out: () => { store.set('seat', null); token = null; run++; close(); try { history.replaceState(null, '', location.pathname); } catch {} home(); },
    mode: b => send({ type: 'rules', rules: { mode: b.dataset.m } }), keep: b => send({ type: 'rules', rules: { keep: b.dataset.m } }), guard: b => send({ type: 'rules', rules: { guard: b.dataset.m } }), rule: b => { const k = b.dataset.k; send({ type: 'rules', rules: { [k]: !v.rules[k] } }); },
    size: b => send({ type: 'size', n: Math.max(5, v.n), i: +b.dataset.i, v: +b.dataset.v }), role: b => { if (!isHost()) return toast(ROLES[b.dataset.r].text); const r = b.dataset.r; toast(ROLES[r].text); send({ type: 'roles', n: Math.max(5, v.n), list: v.roles.includes(r) ? v.roles.filter(x => x !== r) : [...v.roles, r] }); }, roleReset: () => send({ type: 'roles', n: Math.max(5, v.n), reset: true }),
    kick: b => send({ type: 'kick', p: b.dataset.p }), bot: b => { close(); send({ type: 'bot', p: b.dataset.p }); }, abort: () => { close(); send({ type: 'abort' }); }, leave: async () => { await send({ type: 'leave' }); if (api.solo) { run++; token = null; home(); } },
    pick: b => { const p = b.dataset.p, t = ui.team, i = t.indexOf(p); if (i >= 0) t.splice(i, 1); else { if (t.length >= v.size) return toast('人數滿了，先取消一個'); t.push(p); } draw(); },
    go: b => { const y = b.dataset.y === '1', i = ui.team.indexOf(v.me); if (y && i < 0) ui.team.unshift(v.me); if (!y && i >= 0) ui.team.splice(i, 1); while (ui.team.length > v.size) ui.team.pop(); ui.sub = null; draw(); },
    sub: b => { ui.sub = b.dataset.p; draw(); }, team: () => send({ type: 'team', team: ui.team, sub: ui.sub }), vote: b => send({ type: 'vote', yes: b.dataset.y === '1' }),
    how: howto, tip: () => { store.set('tip-' + v.phase, '1'); mem[v.phase] = 1; draw(); }, tips: () => { Object.keys(TIPS).forEach(k => { store.set('tip-' + k, null); delete mem[k]; }); close(); if (v) draw(); toast('提示會再出現'); },
    ph: b => { const r = v.d.ghostRule, w = b.dataset.g === '1'; if (w && r === 'no') return toast('這張現在不能選，規則看「我的身分」'); if (!w && r === 'must') return toast('這張現在不能選，規則看「我的身分」'); ui.g[+b.dataset.i] = b.dataset.g === '1'; draw(); }, sp: () => { if (!v.d.special) return toast(v.self.card ? '停電了，這一場不能用' : '你沒有專屬卡可以放'); ui.sp = !ui.sp; draw(); }, shoot: () => send({ type: 'shoot', ghost: ui.g, special: !!ui.sp }), bl: b => { if (!lead()) return; ui.b = +b.dataset.i; draw(); }, block: () => send({ type: 'block', i: ui.b }),
    cp: b => { ui.c = b.dataset.p; draw(); }, cu: b => { ui.cu = b.dataset.m; ui.c = null; draw(); }, charmCheck: () => send({ type: 'charm', use: 'check', p: ui.c }), charmSave: () => send({ type: 'charm', use: 'save' }), charmSkip: () => send({ type: 'charm', use: 'skip' }), push: b => { const y = b.dataset.y === '1'; if (!v.d.liar && y !== v.d.truth) return toast('這個不能選，規則看「我的身分」'); send({ type: 'charmPush', dead: y }); }, amulet: b => send({ type: 'amulet', use: b.dataset.y === '1' }), told: b => send({ type: 'charmSay', dead: b.dataset.y === '1' }),
    dk: b => { ui.k = b.dataset.p; draw(); }, dark: () => send({ type: 'dark', p: ui.k }), hk: b => { ui.h = b.dataset.p; draw(); }, hunt: () => send({ type: 'hunt', p: ui.h }),
    fb: b => { ui.f[b.dataset.k] = b.dataset.k === 'fun' ? +b.dataset.v : b.dataset.v; draw(); }, feedback: () => send({ type: 'feedback', ...ui.f }),
    export: async () => { const t = report(); try { await navigator.clipboard.writeText(t); toast('複製好了，貼到 LINE 或給 Claude'); } catch { sheet(`<h2>試玩紀錄</h2><textarea readonly style="min-height:60vh">${h(t)}</textarea>`); } },
    opt: b => { const k = b.dataset.k; opt[k] = !opt[k]; store.set(k, opt[k] ? '1' : '0'); b.setAttribute('aria-checked', opt[k]); },
  };
  A.next = () => send({ type: 'next', at: v.phase });
  for (const k of ['ready', 'develop', 'start', 'again', 'addBot']) A[k] ??= () => send({ type: k });
  document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) { e.preventDefault(); A[b.dataset.a]?.(b); } });
  document.addEventListener('input', e => { if (e.target.id === 'ftext') (ui.f ??= {}).text = e.target.value; });
  document.addEventListener('submit', e => { e.preventDefault(); if (api.solo) A.solo(); else if ($('#code').value) A.join(); });
  document.addEventListener('toggle', e => { if (e.target.dataset?.k) ui[e.target.dataset.k] = e.target.open; }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  // 重新整理或手機睡著後，回到原本的座位
  let seat = null; try { seat = JSON.parse(store.get('seat')); } catch {}
  const inv = (location.hash.match(/^#(\d{5})$/) || [])[1];
  if (!api.solo && seat?.token && (!inv || inv === seat.code)) { code = seat.code; token = seat.token; app.innerHTML = '<main><p>回到房間中</p></main>'; loop(); } else home();
}
