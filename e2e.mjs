// 多支模擬手機：用真的畫面按完整局
import {createRequire} from 'node:module';const {chromium}=createRequire(import.meta.url)('playwright');
const URL=process.argv[2]||'http://localhost:8787',N=+(process.argv[3]||5),opts=(process.argv[4]||'').split(','),shot=process.argv[5];
const b=await chromium.launch(),errs=[],pages=[];const seen=new Set();
for(let i=0;i<N;i++){const c=await b.newContext({viewport:{width:390,height:780},deviceScaleFactor:1});await c.route(/fonts\./,r=>r.abort());const p=await c.newPage();p.on('response',async r=>{if(r.status()>=400){const t=await r.text();if(!/看你的身分牌|專屬卡現在/.test(t))errs.push(r.status()+t)}});p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()=='error'&&!/ERR_FAILED|status of 400/.test(m.text())&&errs.push(m.text()));p.setDefaultTimeout(8000);pages.push(p)}
const snap=async(p,n)=>{if(shot&&!seen.has(n)){seen.add(n);await p.waitForTimeout(n.startsWith('dev')?3000:250);await p.screenshot({path:`${shot}/${n}.png`})}};
await pages[0].goto(URL);await pages[0].fill('#name','房主');await snap(pages[0],'home');await pages[0].click('[data-a=create]');await pages[0].waitForSelector('.code b');
const code=(await pages[0].textContent('.code b')).trim();
await Promise.all(pages.slice(1).map(async(p,i)=>{await p.goto(URL+'/#'+code);await p.fill('#name','玩家'+(i+1));await p.click('[data-a=join]');await p.waitForSelector('.code')}));
const h=pages[0];if(opts.includes('digital')){await h.click('[data-m=digital]');await h.waitForTimeout(150)}if(opts.includes('short')){await h.click('details[data-k=rules] summary');await h.click('[data-k=possessLong]');await h.waitForTimeout(150)}
if(opts.includes('cards')){await h.click('details[data-k=roles] summary');for(const r of ['06','02','04','03']){await h.click(`[data-r="${r}"]`);await h.waitForTimeout(150)}await h.click('details[data-k=roles] summary');}
await snap(h,'lobby');await h.waitForFunction(()=>!document.querySelector('[data-a=start]')?.disabled);await h.click('[data-a=start]');
const tall={};const t0=Date.now();let done=false,games=0;const acts=async(p,i)=>{ // 回傳是否做了事
 return p.evaluate(()=>{const r0=a=>a[Math.floor(Math.random()*a.length)],q=s=>[...document.querySelectorAll(s)].filter(x=>!x.disabled),go=x=>{if(x){x.scrollIntoView({block:'nearest'});const b=x.getBoundingClientRect(),t=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);if(t&&!x.contains(t)&&!t.closest('#toast'))(window.__cov??=[]).push(x.dataset.a+' 被 '+(t.className||t.tagName)+' 蓋住');x.click();return x.dataset.a}};const T=document.querySelector('main')?.innerText||'';
  if(q('.pad').length){const n=document.querySelectorAll('.dots .on').length,u=q('[data-a=unlock]')[0];return go(u&&n>=4?u:q('[data-a=key][data-k="1"]')[0])}if(document.querySelector('#toast.on')&&q('[data-a=ph]').length&&document.querySelector('.foot .btn:not(:disabled)')&&Math.random()<.6)return go(r0(q('[data-a=ph]')));if(q('.scare').length)return go(q('.scare')[0]);if(q('#ov .x').length)return go(q('#ov .x')[0]);
  const f=q('.foot .btn')[0];if(f&&!['again','leave'].includes(f.dataset.a))return go(f);
  if(document.querySelector('.stage [data-a=id]')&&!document.querySelector('[data-a=ready]:not(:disabled)')&&document.querySelector('[data-a=ready]'))return go(q('.stage [data-a=id]')[0]);
  const r=a=>a[Math.floor(Math.random()*a.length)];
  const cu=q('[data-a=cu]:not(.on)');if(cu.length&&Math.random()<.3)return go(cu[0]);if(q('[data-a=charmSkip]').length&&Math.random()<.1)return go(q('[data-a=charmSkip]')[0]);
  if(document.querySelector('.foot [data-a=team]')){const w=q('[data-a=pick].on').find(x=>x.querySelector('.me'));if(w&&Math.random()<.35)return go(w);const u=q('[data-a=sub]');return go(r(u.length?u:q('[data-a=pick]:not(.on):not(.off)')))}
  if(q('[data-a=vote]').length&&!document.querySelector('.vc.on'))return go(q('[data-a=vote]')[Math.random()<.75?0:1]);
  if(document.querySelector('.foot [data-a=shoot]')){for(const row of document.querySelectorAll('.two'))if(!row.querySelector('.on')){return go(r([...row.querySelectorAll('button:not(:disabled)')]))}}
  for(const a of ['bl','cp','dk','hk'])if(document.querySelector(`.foot .btn:disabled`)&&q(`[data-a=${a}]`).length)return go(r(q(`[data-a=${a}]`)));
  for(const a of ['push','told','amulet'])if(q(`[data-a=${a}]`).length)return go(r(q(`[data-a=${a}]`)));
 })};
while(Date.now()-t0<(+process.env.T||45000)){let any=false;await Promise.all(pages.map(p=>p.waitForFunction(()=>!document.querySelector('.rvl'),null,{timeout:25000})));for(let i=0;i<N;i++){const p=pages[i];const nm=await p.evaluate(()=>{const f=document.querySelector('.foot .btn')?.dataset.a,s=document.querySelector('.scare');if(s)return'scare';const h=document.querySelector('.cue')?.innerText||'';return (f||'wait')+'_'+h.replace(/[^\u4e00-\u9fff]/g,'').replace(/玩家|房主/g,'').slice(0,9)});await snap(p,nm);if(shot&&nm.startsWith('ready')&&i<2&&!seen.has('id'+i)){await p.evaluate(()=>document.querySelector('.idb').click());await snap(p,'id'+i)}
 const sw=await p.evaluate(()=>{const s=document.querySelector('.spc:not(.on)');if(s&&!window.__sp){window.__sp=1;s.click();return 1}});const a=await acts(p,i);if(a){any=true}
 if(process.env.W!=='0'){const o=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);if(o)errs.push('overflow '+nm);const y=await p.evaluate(()=>document.documentElement.scrollHeight-innerHeight);if(y>2&&!nm.startsWith('again'))tall[nm]=Math.max(tall[nm]??0,y)}}
 if(await h.$('[data-a=again]')){done=true;break}if(!any)await h.waitForTimeout(120)}
if(done){const p=pages[1];await p.waitForSelector('[data-k=fun]');await p.click('[data-k=fun][data-v="4"]');await p.fill('#ftext','測試<b>意見');await p.click('[data-a=feedback]');await p.waitForSelector('.say');await snap(h,'end');await h.click('.rp');await snap(h,'records');await h.click('#ov .x');await h.reload();await h.waitForSelector('[data-a=again]');await h.click('[data-a=again]');await p.waitForSelector('.code')}
if(!done)for(const p of pages.slice(0,3))console.log((await p.evaluate(()=>document.body.innerText)).replace(/\n+/g,'|').slice(0,260));
for(const p of pages)errs.push(...await p.evaluate(()=>window.__cov??[]));console.log(JSON.stringify({URL,N,opts,done,sec:(Date.now()-t0)/1000,errs:[...new Set(errs)].slice(0,6),tall}));await b.close();
