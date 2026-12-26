// 揭曉照片的那幾秒。每一張照片，不管正常或靈異，都先走一樣長、一樣內容的等待（空的場景加環境聲），時間到才分開
// 圖：img/rv/{場景}_n 空景、_g 靈異照片、_c 去背的鬼；聲音：img/s/b_ 等待、h_ 撲出來、w_ 同一場第二張、calm 沒事
const L = 3.6;                                   // 等待音效的全長（秒），結尾對齊揭曉
const LAMP = [.8, 1.5, 2.1, 2.6, 3.0];           // 長廊的燈在音效裡熄掉的時間
const WAIT = [2.4, 3.2, 2.0, 2.8, 3.5];          // 每張等多久，只看第幾場第幾張，跟照片內容無關
export const pace = (round, n) => (round >= 2 ? .78 : 1) * (n > 1 ? .72 : 1); // 後面幾場、同一場的第二張起，等短一點
// face：臉在整張照片裡的位置和寬度；box：去背圖在照片裡的範圍；k：撲到眼前時臉佔畫面短邊多少；at：臉停在畫面哪裡；cut：圖被切掉、要貼齊螢幕邊緣的那幾邊；near：第二張靈異照片湊近看的地方
export const SCENES = {
  lobby: { face: [.83, .455, .22], k: .66, at: [.6, .42], cut: 'rb', far: [.62, .5], near: [.1, .51, 4.2] },
  stairs: { face: [.475, .645, .13], k: .6, at: [.5, .5], cut: '', far: [.5, .36], near: [.475, .64, 3.4] },
  banquet: { face: [.36, .63, .15], k: .62, at: [.5, .44], cut: 'lb', far: [.5, .42], near: [.72, .47, 3.4] },
  corr: { face: [.86, .42, .38], k: .95, at: [.66, .46], cut: 'rtb', far: [.44, .43], near: [.8, .33, 3] },
  room: { face: [.535, .28, .11], k: .6, at: [.5, .52], cut: 't', far: [.5, .3], near: [.535, .28, 3.6] },
};
export const BOXES = {}; // 由 cut.json 產生，見檔尾
export function makeReveal({ img, opt, audio, vibrate }) {
  let now = null; const bufs = {}, pics = {}, calmer = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  const pic = f => pics[f] ??= Object.assign(new Image(), { src: img(`rv/${f}`) });
  const snd = f => bufs[f] ??= fetch(img(`s/${f}.mp3`)).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => new Promise((ok, no) => { const c = audio(); c ? c.decodeAudioData(b, ok, no) : no(); })).catch(() => { delete bufs[f]; return null; });
  // 上車放照片的時候先載好，五種圖和聲音每一場都一樣載，不會看得出結果
  const warm = k => { for (const f of [`${k}_n.webp`, `${k}_g.webp`, `${k}_c.webp`, ...(k === 'banquet' ? ['banquet_m.webp'] : [])]) pic(f).decode?.().catch(() => {}); if (opt.sound) for (const f of [`b_${k}`, `h_${k}`, `w_${k}`, 'calm', 'toll']) snd(f); };
  async function sound(f, { skip = 0, until = () => true, vol = 1 } = {}) {
    if (!opt.sound || !audio()) return null; const t0 = performance.now(), b = await snd(f); if (!b || !until()) return null;
    const c = audio(), late = (performance.now() - t0) / 1000, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.connect(g).connect(c.destination); if (skip + late >= b.duration) return null;
    g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(vol, c.currentTime + (skip ? .12 : .004)); s.start(0, skip + (late > .05 ? late : 0));
    return { stop(d = .05) { try { g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0, c.currentTime, d / 3); s.stop(c.currentTime + d + .05); } catch {} } };
  }
  function stop() { if (!now) return; const x = now; now = null; x.timers.forEach(clearTimeout); x.snds.forEach(s => s?.stop(.15)); x.el.remove(); x.done?.(); }
  // card：g 靈異、n 正常、其他是專屬卡；nth：這一場第幾張靈異；seed：第幾場第幾張；delay：先看照片從相機出來多久
  function play({ k, card, nth = 1, seed = 0, delay = 0, place, done, quick = 1, wait = Math.max(1.4, WAIT[Math.abs(seed) % WAIT.length] * quick) }) {
    stop(); if (!opt.scare) return done?.();
    const el = document.createElement('div'), W = innerWidth, H = innerHeight, S = Math.max(W, H), M = Math.min(W, H), C = SCENES[k], B = BOXES[k], still = calmer(), me = now = { el, timers: [], snds: [], done }, live = () => now === me;
    el.className = 'rvl'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '照片正在顯影');
    el.innerHTML = `<div class="st" style="width:${S}px;height:${S}px;left:${(W - S) / 2}px;top:${(H - S) / 2}px"><img class="n" alt=""><img class="g" alt=""></div><i class="dk"></i><img class="c" alt=""><i class="vg"></i><p class="cp"><b>${place[1]}</b><small>${place[2]}</small><span>${place[3]}</span></p>`;
    const q = s => el.querySelector(s), st = q('.st'), dk = q('.dk'), c = q('.c'); q('.n').src = pic(`${k}_n.webp`).src; q('.g').src = pic(`${k}_g.webp`).src; c.src = pic(`${k}_c.webp`).src; document.body.append(el);
    const at = (t, f) => me.timers.push(setTimeout(() => live() && f(), t * 1000)), an = (e, kf, s, o = {}) => e.animate(kf, { duration: Math.max(1, s * 1000), fill: 'forwards', easing: 'ease-in-out', ...o }), hear = (f, o) => sound(f, { until: live, ...o }).then(s => { if (!s) return; if (live()) me.snds.push(s); else s.stop(); });
    // 讓照片裡的某一點對到畫面的某一點，並且不露出邊
    const look = ([x, y], z, [tx, ty] = [.5, .5]) => { const lim = (v, d, s) => Math.min(-0, Math.max(d - s, v)), l = lim(tx * W - x * S * z, W, S * z), t = lim(ty * H - y * S * z, H, S * z); return `translate(${l - (W - S) / 2}px,${t - (H - S) / 2}px) scale(${z})`; };
    const T0 = delay, T = delay + wait, far = C.far; st.style.transformOrigin = '0 0'; const dim = (...a) => a.map(o => ({ opacity: o }));
    an(el, dim(0, 1), wait < .5 || !delay ? 0 : .4, { delay: T0 * 1000, fill: 'both' }); at(T0, () => hear(`b_${k}`, { skip: Math.max(0, L - wait) }));
    /* ---- 等待：只用空的場景 ---- */
    const back = s => Math.max(T0, T - s); // 揭曉前 s 秒
    if (k === 'room') an(st, [{ transform: look([.5, 1], 1.5, [.5, 1]) }, { transform: look([.5, 1], 1.5, [.5, 1]), offset: .15 }, { transform: look([.5, .06], 1.5, [.5, 0]) }], wait, { delay: T0 * 1000, fill: 'both' });
    else an(st, [{ transform: look(far, 1.06) }, { transform: look(far, k === 'banquet' ? 1.16 : 1.34) }], wait, { delay: T0 * 1000, fill: 'both', easing: 'linear' });
    if (k === 'corr') { dk.style.background = `radial-gradient(circle at 50% 46%,#000 var(--r),#0000 calc(var(--r) + 42%))`; dk.style.setProperty('--r', '-42%'); LAMP.forEach((t, i) => { if (L - t < wait) at(back(L - t), () => dk.style.setProperty('--r', `${-22 + i * 21}%`)); }); }
    else an(dk, dim(.25, .45, .3, .62), wait, { delay: T0 * 1000, fill: 'both' });
    if (k === 'banquet') at(back(.85), () => { dk.getAnimations().forEach(a => a.cancel()); dk.style.opacity = .84; });
    const end = (t, s = .5) => { at(t, () => an(el, dim(1, 0), s)); at(t + s, stop); }, skip = t => at(t, () => { el.onclick = stop; });
    // 等不及就點一下，直接揭曉。每張照片都能跳，看不出結果
    at(T0 + .7, () => { if (wait > .8) el.onclick = () => { me.done = null; play({ k, card, nth, seed, place, done, wait: .3, delay: 0 }); }; }); at(T, () => { el.onclick = null; });
    /* ---- 沒事 ---- */
    if (card !== 'g') { at(T, () => { hear('calm'); an(dk, dim(0), .35); dk.style.background = ''; }); return end(T + .45, .45); }
    /* ---- 同一場的第二張：燈暗，湊到耳邊 ---- */
    const show = t => { at(t, () => { dk.getAnimations().forEach(a => a.cancel()); dk.style.cssText = 'opacity:0'; c.style.opacity = 0; q('.g').style.opacity = 1; st.getAnimations().forEach(a => a.cancel()); an(st, [{ transform: look(C.face, 1) }, { transform: look(C.face, 1.09) }], 2.6, { easing: 'linear' }); el.classList.add('cap'); an(el.querySelector('.cp'), dim(0, 1), .3); }); };
    if (still) { at(T, () => { hear(`h_${k}`, { vol: .6 }); }); show(T); skip(T + .8); return end(T + 2.6); }
    if (nth > 1) {
      at(T, () => { hear(`w_${k}`); dk.getAnimations().forEach(a => a.cancel()); dk.style.cssText = 'opacity:1'; });
      at(T + .85, () => { q('.g').style.opacity = 1; st.getAnimations().forEach(a => a.cancel()); an(st, [{ transform: look(C.near, C.near[2] * .8) }, { transform: look(C.near, C.near[2]) }], 2.4, { easing: 'linear' }); an(dk, dim(1, .12), .9); }); skip(T + 1.6); return end(T + 3.1);
    }
    /* ---- 第一張：撲出來 ---- */
    const Z = C.k * M / C.face[2], w = B[2] * Z, hh = B[3] * Z; let l = C.at[0] * W - (C.face[0] - B[0]) * Z, t = C.at[1] * H - (C.face[1] - B[1]) * Z;
    if (C.cut.includes('r')) l = Math.max(l, W - w + 2); if (C.cut.includes('l')) l = Math.min(l, -2); if (C.cut.includes('b')) t = Math.max(t, H - hh + 2); if (C.cut.includes('t')) t = Math.min(t, -2);
    c.style.cssText = `left:${l}px;top:${t}px;width:${w}px;height:${hh}px;transform-origin:${(C.face[0] - B[0]) * Z}px ${(C.face[1] - B[1]) * Z}px`;
    const fx = l + (C.face[0] - B[0]) * Z, fy = t + (C.face[1] - B[1]) * Z, to = (x, y, z, r = 0) => `translate(${x * W - fx}px,${y * H - fy}px) scale(${z}) rotate(${r}deg)`, home = 'none';
    const dark = (o, s = .06) => { dk.getAnimations().forEach(a => a.cancel()); dk.style.background = ''; an(dk, dim(o), s); }, buzz = p => { try { vibrate?.(p); } catch {} };
    let hitAt = T, out = 1.05;
    at(T, () => { hear(`h_${k}`); c.style.opacity = 1; });
    if (k === 'lobby') at(T, () => { dark(.62); an(c, [{ transform: to(1.25, .62, .75, 14) }, { transform: to(fx / W, fy / H, 1.06, -3), offset: .72 }, { transform: home }], .24, { easing: 'cubic-bezier(.2,.7,.3,1)' }); });
    if (k === 'corr') { hitAt = T + .34; at(T, () => { dk.style.setProperty('--r', '-42%'); dark(.55, .3); an(c, [{ transform: to(.5, .47, .05), filter: 'brightness(.12) blur(3px)' }, { transform: to(.53, .47, .22), filter: 'brightness(.3) blur(2px)', offset: .55 }, { transform: home, filter: 'brightness(.9)' }], .36, { easing: 'cubic-bezier(.6,0,.9,.5)' }); }); }
    if (k === 'stairs') { hitAt = T + .72; const g = [[.5, .33, .12, 6], [.44, .42, .24, -9], [.56, .5, .46, 8]]; at(T, () => { dark(.3); c.style.filter = 'brightness(.6)'; an(c, [{ transform: to(.5, .2, .1) }, { transform: to(...g[0]) }], .1); }); at(T + .27, () => an(c, [{ transform: to(...g[0]) }, { transform: to(...g[1]) }], .1)); at(T + .5, () => an(c, [{ transform: to(...g[1]) }, { transform: to(...g[2]) }], .09)); at(T + .72, () => { c.style.filter = ''; dark(.6); an(c, [{ transform: to(...g[2]) }, { transform: to(fx / W, fy / H, 1.05, -4), offset: .7 }, { transform: home }], .13); }); }
    if (k === 'banquet') { hitAt = T + 1.05; c.style.visibility = 'hidden'; at(T, () => dark(1, .02)); at(T + .42, () => { q('.n').src = pic('banquet_m.webp').src; st.getAnimations().forEach(a => a.cancel()); an(st, [{ transform: look([.55, .44], 1.3) }, { transform: look([.55, .44], 1.42) }], .7, { easing: 'linear' }); dark(.12, .05); }); at(T + 1.05, () => { c.style.visibility = ''; dark(.55); an(c, [{ transform: to(.3, .95, .8, -10) }, { transform: to(fx / W, fy / H, 1.06, 3), offset: .7 }, { transform: home }], .16); }); }
    if (k === 'room') { hitAt = T + .46; c.style.visibility = 'hidden'; at(T, () => an(st, [0, 5, -4, 3, 0].map(x => ({ transform: `${look([.5, .06], 1.5, [.5, 0])} translateX(${x}px)` })), .4)); at(T + .4, () => { c.style.visibility = ''; dark(.6); an(c, [{ transform: to(.5, -.7, 1, 5) }, { transform: to(fx / W, fy / H + .05, 1.02, -3), offset: .5 }, { transform: to(fx / W, fy / H - .015, 1, 2), offset: .78 }, { transform: home }], .34, { easing: 'ease-out' }); }); }
    // 停在眼前，微微發抖，慢慢再靠近
    at(hitAt + (k === 'room' ? .3 : .16), () => { buzz([300, 60, 200]); const kf = Array.from({ length: 13 }, (_, i) => ({ transform: `translate(${((i * 37) % 7 - 3) * 1.6}px,${((i * 53) % 7 - 3) * 1.4}px) scale(${1 + i * .008})` })); an(c, kf, out, { easing: 'linear' }); });
    const off = hitAt + out + .2; at(off, () => { c.style.opacity = 0; dk.getAnimations().forEach(a => a.cancel()); dk.style.cssText = 'opacity:1'; }); show(off + .28); skip(hitAt + .8); end(off + 2.5);
  }
  return { play, stop, warm, sound, busy: () => !!now };
}
Object.assign(BOXES, /*boxes*/{"lobby": [0.5349, 0.3023, 0.4651, 0.6977], "stairs": [0.2605, 0.4058, 0.493, 0.586], "banquet": [0.0, 0.4756, 0.4593, 0.5244], "corr": [0.2837, 0.0, 0.7163, 1.0], "room": [0.2523, 0.0, 0.4326, 0.4791]}/*end*/);
