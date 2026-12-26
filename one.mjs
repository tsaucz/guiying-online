// 只用一台，不用別的手機：用真的畫面按完整局。node one.mjs 網址 人數 截圖資料夾 寬 高
// MODE=digital 數位相機玩法；FOLD=寬x高 玩到一半反覆開合折疊機
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright');
const [, , U = 'http://localhost:8787', n = '7', D = '', W = '1080', H = '740'] = process.argv, N = +n;
const b = await chromium.launch(), errs = [], seen = new Set(), count = {}, log = [], R = a => a[Math.floor(Math.random() * a.length)];
const T = await (await b.newContext({ viewport: { width: +W, height: +H } })).newPage(); T.setDefaultTimeout(9000);
const snap = async k => { if (!D || seen.has(k)) return; seen.add(k); await T.waitForTimeout(350); await T.screenshot({ path: `${D}/${String(seen.size).padStart(2, '0')}${k}.png` }); };
T.on('pageerror', e => errs.push(e.message));
T.on('response', async r => {
  if (r.status() < 400 || r.status() === 404) return; const t = await r.text().catch(() => '');
  if (t.includes('你的角色不能選這個')) { count.擋下 = (count.擋下 ?? 0) + 1; await snap('防呆提示'); } else if (!t.includes('看你的身分牌') && !t.includes('專屬卡現在')) errs.push(t);
});
await T.goto(U); await T.click('[data-a=table]'); await T.waitForSelector('.how2'); await snap('開桌');
await T.click('[data-a=one][data-y="1"]'); await T.waitForFunction(() => document.querySelectorAll('.tk').length === 5);
if (N !== 5) await T.click(`[data-a=count][data-n="${N}"]`);
await T.waitForFunction(k => document.querySelectorAll('.tk').length === k, N); await snap('只用一台');
const st = () => T.evaluate(() => {
  const f = s => [...document.querySelectorAll(s)].filter(x => !x.disabled && x.offsetWidth);
  if (f('.scare')[0]) return 'scare'; if (f('[data-k="1"]')[0]) return 'pad'; if (f('#sec')[0]) return 'sec';
  for (const a of ['psBack', 'psMe', 'psPush', 'psPh', 'psDk', 'again', 'eyeN']) if (f(`[data-a=${a}]`)[0]) return a;
  if (f('.acts [data-a=verdict]')[0]) return 'verdict'; const x = f('.acts .btn,.sh')[0]; if (x) return x.dataset.a;
  return f('[data-a=pick],[data-a=verdict],[data-a=load],[data-a=amulet],[data-a=told],[data-a=cp],[data-a=hk]')[0]?.dataset.a ?? 'wait';
});
const tall = {}, lay = () => T.evaluate(() => {
  const c = document.querySelector('.pass') ?? document.querySelector('.ctr') ?? document.querySelector('.cp'); if (!c) return [];
  if (c.scrollHeight > innerHeight + 2 || c.scrollWidth > innerWidth + 1) return [`捲動 ${c.scrollWidth}x${c.scrollHeight}`];
  return [...c.querySelectorAll('button,h2,.pol,.cam')].filter(x => { const r = x.getBoundingClientRect(); return r.width && !x.closest('.abt') && (r.bottom > innerHeight + 2 || r.right > innerWidth + 2 || r.top < -2); }).map(x => x.className || x.tagName).slice(0, 4);
});
// 真的用手指點：被別的東西蓋住就會失敗
const any = async s => { const l = T.locator(`${s}:not([disabled])`), k = await l.count(), ok = []; for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) ok.push(i); if (ok.length) await l.nth(R(ok)).click({ timeout: 5000 }).catch(e => { errs.push(`點不到 ${s} ${(e.message.match(/<[^>]+> (from .*)?intercepts/) ?? [''])[0].slice(0, 160)}`); }); };
if (process.env.MODE) { await T.click('[data-a=tset]'); await T.click(`[data-a=mode][data-m=${process.env.MODE}]`); await T.waitForTimeout(400); await T.click('[data-a=tset]'); }
await T.click('[data-a=start]'); const t0 = Date.now(); let done = 0, who = 0, turns = 0, open = false, taps = 0; const fz = process.env.FOLD?.split('x').map(Number), fold = fz && { width: fz[0], height: fz[1] }; await T.exposeFunction('tap', () => { taps++; }); await T.evaluate(() => document.addEventListener('pointerdown', () => window.tap(), true));
while (Date.now() - t0 < 400000) {
  if (await T.$('.rvl')) { if (!count.揭曉) await snap('揭曉等待'); count.揭曉 = (count.揭曉 ?? 0) + 1; await T.waitForFunction(() => !document.querySelector('.rvl'), null, { timeout: 20000 }); }
  const a = await st(); log.push(a); count[a] = (count[a] ?? 0) + 1; const h = await T.evaluate(() => document.querySelector('.pass h2')?.innerText ?? '');
  if (a !== 'wait') { const l = await lay(); if (l.length && !['pad', 'scare', 'again'].includes(a)) { if (l[0].startsWith('捲動')) tall[a] = l[0]; else errs.push(`版面 ${a} ${l}`); } await snap(a === 'psMe' && h.includes('交回給') ? '交回來' : a); }
  if (a === 'again') { done = 1; break; }
  if (a === 'scare') await T.click('.scare');
  else if (a === 'pad') { for (const c of '1234') await T.click(`[data-k="${c}"]`); if (await T.$('[data-a=unlock]')) await T.click('[data-a=unlock]').catch(() => {}); await T.waitForTimeout(150); }
  else if (a === 'sec') {
    const ans = await T.$('.ans'); await T.locator('[data-peek]').hover(); await T.mouse.down(); await T.waitForTimeout(60); await snap(ans ? '查驗結果按住' : '身分按住'); await T.mouse.up(); await T.waitForTimeout(80);
    if (await T.evaluate(() => { const e = document.querySelector('.sec .hid'), c = e && getComputedStyle(e); return !!e && c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > 0; })) errs.push('放開後還看得到');
    if (ans) { count.看結果 = (count.看結果 ?? 0) + 1; if (await T.$('.ans')) errs.push('結果沒關掉'); } else await T.click('.sec [data-a]');
  }
  else if (a === 'psPh') { for (let i = 0; i < await T.locator('.pass .two').count(); i++) await T.locator('.pass .two').nth(i).locator('button').nth(+(Math.random() < .5)).click(); if (await T.$('[data-a=psSp]')) await any('[data-a=psSp]'); await T.click('[data-a=psShoot]'); }
  else if (a === 'psDk') { await any('[data-a=psDk]'); await T.click('[data-a=psDark]'); }
  else if (a === 'pick') {
    if (!who) { who = 1; await T.click('[data-a=who]'); await snap('再看身分'); await T.click('[data-a=whoIs]:nth-child(2)'); await T.waitForSelector('[data-k="1"]'); continue; }
    if (await T.$('[data-a=sub]')) await any('[data-a=sub]'); else await any('[data-a=pick]:not(.on)');
  }
  else if (a === 'verdict') await T.click(`[data-a=verdict][data-y="${Math.random() < .8 ? 1 : 0}"]`);
  else if (['load', 'cp', 'hk', 'told', 'amulet', 'psPush'].includes(a)) await any(`[data-a=${a}]`);
  else if (a === 'eyeN') { await T.waitForTimeout(150); await T.click('[data-a=eyeN]').catch(() => {}); }
  else if (a === 'develop') { await T.waitForTimeout(250); await T.click(await T.$('.acts [data-a=develop]') ? '.acts [data-a=develop]' : '.sh'); } // 要真的點得到
  else if (a !== 'wait') { if (await T.$('.cam .dev')) await T.waitForTimeout(D ? 1500 : 300); if (a === 'next' && await T.$('.cam .dev')) { count.自動往下 = (count.自動往下 ?? 0) + 1; await T.waitForFunction(() => !document.querySelector('.cam'), null, { timeout: 7000 }).catch(() => errs.push('沒有自動翻到結果')); } else await any(`[data-a=${a}]`); }
  if (fold && ++turns % 5 === 0) { open = !open; await T.setViewportSize(open ? fold : { width: +W, height: +H }); }
  await T.waitForTimeout(110);
}
if (done) { await snap('結局'); await T.reload(); await T.waitForSelector('[data-a=again]'); await T.click('[data-a=again]'); await T.waitForSelector('.how2'); await snap('下一局'); }
else { console.log(log.slice(-30).join(' ')); await T.screenshot({ path: '/tmp/stuck.png' }); }
console.log(JSON.stringify({ N, size: `${W}x${H}`, done: !!done, sec: (Date.now() - t0) / 1000 | 0, taps, tall, count, errs: [...new Set(errs)].slice(0, 8) })); await b.close();
