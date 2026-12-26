// 代放規則：代放的人照自己的陣營，跟隊長無關
import {createGame,addPlayer,act,view} from './src/engine.js';import {ROLES} from './src/config.js';
const dead=p=>ROLES[p.role].camp==='D',seen={};
for(let k=0;k<400;k++){const s=createGame();for(let i=0;i<10;i++)addPlayer(s,'x'+i,'P'+i);s.rules.eyes=false;act(s,'x0',{type:'start'});for(const p of s.players)act(s,p.id,{type:'ready'});
 const L=s.players.find(p=>p.id===s.leader),o=s.players.filter(p=>p!==L).slice(0,3),b=o[0];act(s,L.id,{type:'team',team:o.map(p=>p.id),sub:b.id});for(const p of s.players)act(s,p.id,{type:'vote',yes:true});act(s,L.id,{type:'next'});
 const t=g=>{try{act(s,b.id,{type:'shoot',ghost:g});return true}catch{return false}};
 const v=view(s,b.id);if(v.d.slots.filter(i=>i===b.id).length!==2)throw Error('要兩張');
 if(!dead(b)&&(t([true,true])||t([true,false])||t([false,true])))throw Error('活人代放出了靈異');if(!t(dead(b)?[false,true]:[false,false]))throw Error('擋錯');
 for(const p of o.slice(1))act(s,p.id,{type:'shoot',ghost:[false]});if(s.phase!=='block')throw Error('要留一張');act(s,L.id,{type:'block',i:0});if(s.shot.pile.length!==3)throw Error('要洗三張');
 const n=(dead(L)?'亡者':'活人')+'隊長/'+(dead(b)?'亡者':'活人')+'代放';seen[n]=(seen[n]??0)+1}
console.log('代放規則 ok',seen);
