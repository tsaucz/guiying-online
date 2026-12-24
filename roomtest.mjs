// 房間層測試：電腦玩家排程不會卡住；換手機認領座位；非本人不能操作
import {Room} from './src/room.js';import {decide} from './src/bot.js';
const one=async n=>{const r=new Room({delay:[1,4]});const t=r.join('我').token;while(r.s.players.length<n)r.act(t,{type:'addBot'});r.act(t,{type:'start'});const b=Date.now();while(r.s.phase!='end'){const m=decide(r.view(t));if(m)try{r.act(t,m)}catch(e){console.log(e.message)}await new Promise(x=>setTimeout(x,2));if(Date.now()-b>15000)return 'STUCK '+r.s.phase+JSON.stringify(r.s.d)}return 'ok'};
const o=await Promise.all([5,6,7,8,9,10].flatMap(n=>Array.from({length:12},()=>one(n))));console.log(o.filter(x=>x=='ok').length,o.filter(x=>x!='ok').slice(0,3));
const r=new Room({delay:[1e6,1e6]}),h=r.join('甲').token,p=r.join('乙').token;for(let i=0;i<3;i++)r.act(h,{type:'addBot'});r.act(h,{type:'start'});
const role=r.view(p).self.role;const t=f=>{try{f();return'沒擋'}catch(e){return e.message}};
console.log(t(()=>r.act(p,{type:'abort'})),t(()=>r.join('丙')),t(()=>r.join('乙')),t(()=>r.act('x',{type:'ready'})));
r.act(h,{type:'bot',p:r.view(p).me});const q=r.join('乙').token;console.log('認領後同身分',r.view(q).self.role===role,'舊手機',r.view(p));process.exit()
