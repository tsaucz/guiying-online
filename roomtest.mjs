// 房間層測試：各人數跑完整局不會卡住；換手機認領座位；非本人不能操作
import {Room} from './src/room.js';import {view} from './src/engine.js';import {decide} from './autoplay.js';
const NAMES=[...'甲乙丙丁戊己庚辛壬癸'],fill=(r,n)=>Array.from({length:n},(_,i)=>r.join(NAMES[i]).token);
const one=n=>{const r=new Room();r.s.rules.eyes=false;const T=fill(r,n);r.act(T[0],{type:'start'});for(let k=0;k<4000&&r.s.phase!=='end';k++){const t=T[k%n],m=decide(view(r.s,r.who(t)));if(m)r.act(t,m)}return r.s.phase==='end'?'ok':'STUCK '+r.s.phase};
const o=await Promise.all([5,6,7,8,9,10].flatMap(n=>Array.from({length:12},()=>one(n))));console.log(o.filter(x=>x=='ok').length,o.filter(x=>x!='ok').slice(0,3));
const r=new Room();r.s.rules.eyes=false;const [h,p]=fill(r,5);r.act(h,{type:'start'});
const role=r.peek(p,'1234').self.role;const t=f=>{try{f();return'沒擋'}catch(e){return e.message}};
console.log(t(()=>r.act(p,{type:'abort'})),t(()=>r.join('子')),t(()=>r.join('乙')),t(()=>r.act('x',{type:'ready'})));
r.act(h,{type:'open',p:r.view(p).me});const q=r.join('乙').token;console.log('認領後同身分',r.peek(q,'4321').self.role===role,'舊手機',r.view(p))
// 身分牌密碼：畫面資料不帶身分、輸錯會鎖、萬用碼、改密碼
{const r=new Room({master:'9999999'}),[h]=fill(r,5);r.act(h,{type:'start'});const ok=(c,m)=>{if(!c)throw Error('密碼測試：'+m)};
const s=JSON.stringify(r.view(h));ok(!/"(self|camp|notes|ghostRule|truth|awake)"/.test(s),'畫面帶了身分');ok(r.view(h).pin===false,'一開始沒密碼');ok(t(()=>r.peek(h,'12'))!=='沒擋','長度');ok(r.peek(h,'1111').self.role,'設密碼');ok(t(()=>r.peek(h,'2222')).includes('不對'),'錯的');ok(r.peek(h,'9999999').self,'萬用碼');ok(r.peek(h,'1111','3333').self&&t(()=>r.peek(h,'1111')).includes('不對')&&r.peek(h,'3333').self,'改密碼');
for(let i=0;i<5;i++)t(()=>r.peek(h,'0000'));ok(t(()=>r.peek(h,'3333')).includes('秒'),'鎖住');ok(!JSON.stringify(r.view(h)).includes('3333'),'密碼外洩');const r2=new Room(structuredClone(r.dump()));ok(t(()=>r2.peek(h,'9999999'))!=='沒擋'&&r2.view(h).pin,'重啟後還在');console.log('密碼 ok')}

{const r=new Room(),[h]=fill(r,5);if(t(()=>r.act(h,{type:'addBot'}))==='沒擋')throw Error('不能有電腦玩家')}
{const r=new Room({master:'7391'}),[h]=fill(r,5);r.act(h,{type:'start'});r.peek(h,'1111');if(!r.peek(h,'7391').self||t(()=>r.peek(h,'7392'))==='沒擋')throw Error('4 位數萬用碼')}
