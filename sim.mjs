// 引擎測試：各人數、各種開關跑完整局，同時檢查 view 不外洩
import {createGame,addPlayer,act,view,sizesFor} from './src/engine.js';import {decide} from './autoplay.js';import {ROLES,DEFAULT_ROLES} from './src/config.js';
const L=['07','01','02','03','04','05','06','08'],D=['19','13','20','21','22','23','25','26'];
let games=0,stat={},ph={},leaks=0,voids=0,am=0,cu=0,cs=0;
const sh=a=>a.map(x=>[Math.random(),x]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
import {TABLE,CARDS} from './src/config.js';let old=0;
for(let n=5;n<=10;n++)for(let k=0;k<+(process.argv[2]||150);k++){
 const s=createGame();for(let i=0;i<n;i++)addPlayer(s,'id'+i+'x','P'+i);
 const host='id0x';const variant=k%5;
 if(k%10==4)act(s,host,{type:'rules',rules:{min3:true}});if(variant==1)act(s,host,{type:'rules',rules:{mode:'digital'}});
 if(variant==2)act(s,host,{type:'rules',rules:k%2?{charm:false}:{possessLong:false}});
 if(k%4==1)act(s,host,{type:'rules',rules:{keep:['always','none'][k%8==1?1:0],leaderMust:k%8==1}});
 if(k%3==2)act(s,host,{type:'rules',rules:{oldCounts:false}});if(k%7==3)s.rules.charmFirst=true;
 if(variant==3)act(s,host,{type:'rules',rules:{guard:['star','none'][k%2]}});
 if(variant){const l=['07',...sh([...L.slice(1),...(n>=7&&![1,2].includes(variant)?['30','30x']:[])]).filter(r=>r!=='30x')].slice(0,TABLE[n].live),d=['19',...sh(D.slice(1))].slice(0,TABLE[n].dead);act(s,host,{type:'roles',n,list:[...l,...d]});}
 s.rules.eyes=false;act(s,host,{type:'start'});let g=0;
 while(s.phase!='end'){if(++g>2000)throw Error('stuck '+s.phase);ph[s.phase]=(ph[s.phase]||0)+1;let moved=false;
  for(const p of sh(s.players)){const v=view(s,p.id);
   // 外洩檢查：別人的角色、未公開照片
   const j=JSON.stringify({...v,self:0,roles:0});
   if(/"role":/.test(j)||/"ghost":/.test(j)||/"by":/.test(j)||/photos/.test(j)||/"picks"/.test(j))leaks++;
   if(s.phase=='vote'&&JSON.stringify(v).includes('"votes":'+JSON.stringify(s.d.votes))&&Object.keys(s.d.votes).length)leaks++;
   if(s.phase=='escape'&&!v.d.awake&&v.d.mates)leaks++;
   const m=decide(v);if(m){act(s,p.id,m);moved=true;break}}
  if(!moved)throw Error('dead '+s.phase+JSON.stringify(s.d));}
 {const c=s.log.filter(x=>x.kind==='charm'&&x.use!=='skip');cu+=c.length;cs+=c.filter(x=>x.use==='save'||x.freed).length;if(c.length>(n>=7?3:1)||(n>=7&&c.some(x=>x.r<1||x.r>3))||(s.rules.mode==='digital'&&c.some(x=>x.use==='save'||x.freed))||(!s.rules.charm&&c.length))throw Error('charm');
  let who=null;for(const x of s.log){if(x.kind==='possessed'){if(who&&s.rules.possessLong)throw Error('two possessed');who=x.p}if(x.kind==='charm'&&(x.use==='save'||x.freed)){if(x.to!==who)throw Error('save');who=null}if(x.kind==='vote'&&s.rules.possessLong&&who&&x.team.includes(who))throw Error('possessed in team')}}
 am+=s.history.filter(h=>h.saved).length;for(const h of s.history)if(h.saved&&(n<7||h.round<2||h.ghosts!=1||h.result!='normal'))throw Error('amulet');if(s.history.filter(h=>h.saved).length>1)throw Error('amulet2');voids+=s.history.filter(h=>h.result=='void').length;games++;
 for(const h of s.history)for(const c of h.all)if(c.ghost&&ROLES[s.players.find(p=>p.id===c.by).role].camp==='L')throw Error('live ghost');
 // 每一張照片都對得上：洗出來的、留在相機裡的，加起來等於放進去的
 {let film=0;for(const h of s.history){const want=sizesFor(s,n)[h.round],pol=s.rules.mode=='polaroid',mine=h.all.filter(x=>!x.special&&x.round===h.round).length,sp=h.all.filter(x=>x.special&&x.round===h.round).length;
  if(mine!==want+(h.sub?1:0)||h.team.length!==want||(h.sub&&h.team.includes(h.leader))||(pol&&!h.sub&&!h.team.includes(h.leader)))throw Error('count');
  const inn=film+mine+sp,out=h.cards.length;film=h.result==='void'?0:inn-out;if(h.left!==film||(!pol&&film))throw Error('film '+h.left+' '+film);if(h.result==='void'&&h.exposed.length!==inn-out)throw Error('exposed');
  const g=h.cards.filter((c,i)=>c==='g'&&(s.rules.oldCounts||h.from[i]===h.round)).length,q=want+(h.sub?1:0)-(pol&&(s.rules.keep==='always'||(s.rules.keep==='out'&&h.sub))?1:0),shown=h.cards.filter((c,i)=>!CARDS[c]&&(s.rules.oldCounts||h.from[i]===h.round)).length;
  if(g!==h.ghosts||(h.result==='normal'&&shown!==q)||(pol&&h.result==='ghost'&&h.cards.at(-1)!=='g')||shown>q)throw Error('quota '+JSON.stringify([g,h.ghosts,h.result,shown,q,h.cards]));if(h.cards.some((c,i)=>h.from[i]!==h.round))old++}}
 if(!variant){stat[n]??={L:0,D:0,ghosts:0};stat[n][s.winner]++;if(s.how=='ghosts')stat[n].ghosts++}
}
console.log({games,leaks,am,cu,cs,voids,old,ph,stat});
