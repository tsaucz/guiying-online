// 只給自動測試用的試跑程式，不會放進遊戲。只看 view() 給它的資料，跟真人看到的一樣，不偷看。
import { ROLES } from './src/config.js';
const R = Math.random, pick = a => a[Math.floor(R() * a.length)];
export function decide(v) {
  const me = v.me, d = v.d ?? {}, ids = v.players.map(p => p.id), dead = v.self?.camp === 'D';
  const known = {}; // 開局知道的亡者
  if (v.self) for (const x of v.self.notes) {
    if (x.text === '你的亡者同伴' || x.text === '你看到的亡者') x.ids.forEach(i => { known[i] = 1; });
    if (x.text === '首位隊長是亡者') known[x.ids[0]] = 1; if (x.text === '首位隊長是活人') known[x.ids[0]] = 0;
    if (x.text.startsWith('你用符咒查')) known[x.ids[0]] = x.text.includes('亡者') ? .8 : .1;
  }
  const sus = Object.fromEntries(ids.map(i => [i, .3 + R() * .08]));
  // 靈異照片算在它拍的那一場的小隊頭上；洗出來都正常，那一隊就少一點嫌疑
  const teamOf = r => (v.history.find(h => h.round === r && h.result !== 'void')?.team ?? v.team ?? []).filter(i => i !== me);
  for (const h of v.history ?? []) { if (h.result === 'void') continue; h.cards.forEach((c, i) => { const t = teamOf(h.from[i]); if (c === 'g') for (const p of t) sus[p] += .7 / t.length; if (c === 'n') for (const p of t) sus[p] -= .08 / t.length; }); }
  const pub = { ...sus }; for (const i in known) sus[i] = known[i]; sus[me] = dead ? 1 : 0;
  const low = l => [...l].sort((a, b) => sus[a] - sus[b]), high = l => low(l).reverse(), mate = i => i === me || (dead && known[i]);
  switch (v.phase) {
    case 'night': return d.ready.includes(me) ? null : { type: 'ready' };
    case 'team': {
      if (v.leader !== me) return null;
      const free = ids.filter(i => i !== v.possessed), inn = free.includes(me) && (v.mustLead || !v.subOn || R() < .8), size = v.size;
      const t = inn ? [me] : [], rest = dead ? free.filter(i => i !== me).sort((a, b) => pub[a] - pub[b]) : low(free.filter(i => i !== me));
      if (dead && v.need > 1) { const m = rest.find(mate); if (m) t.push(m); }
      for (const i of rest) if (t.length < size && !t.includes(i)) t.push(i);
      return { type: 'team', team: t, sub: inn || !v.subOn ? undefined : (dead ? t.find(mate) : 0) || low(t)[0] };
    }
    case 'vote': {
      if (d.voted.includes(me)) return null; if (v.leader === me) return { type: 'vote', yes: true };
      const g = d.team.filter(mate).length; if (dead) return { type: 'vote', yes: g >= v.need ? R() < .9 : R() < .4 };
      return { type: 'vote', yes: Math.max(...d.team.map(i => sus[i])) < .5 + v.reject * .12 || R() < .15 };
    }
    case 'voted': case 'result': case 'escaped': return v.leader === me ? { type: 'next' } : null;
    case 'shoot': {
      if (!d.slots.includes(me) || d.done.includes(me)) return null;
      const k = d.slots.filter(i => i === me).length, g = d.ghostRule;
      return { type: 'shoot', ghost: Array.from({ length: k }, () => g === 'must' || (g === 'can' && R() < (v.round ? .85 : .6))), special: !!d.special && (d.special === 'switch' ? R() < .3 : v.round > 1 && Math.max(...d.slots.map(i => sus[i])) > .5) };
    }
    case 'load': { // 舊的一疊和新的一疊，哪邊比較像有鬼
      if (v.leader !== me) return null; const av = t => t.length ? t.reduce((a, i) => a + sus[i], 0) / t.length : 0;
      const old = v.film.reduce((a, r) => a + av(teamOf(r)), 0) / v.film.length, fresh = av([...v.team, ...(v.sub ? [v.sub] : [])]); return { type: 'load', top: dead ? old > fresh : old < fresh };
    }
    case 'develop': return v.leader === me ? { type: d.full ? 'next' : 'develop' } : null;
    case 'amulet': return v.leader === me ? { type: 'amulet', use: !dead } : null;
    case 'charm': {
      if (d.step === 'push') return d.target === me ? { type: 'charmPush', dead: d.liar ? false : d.truth } : null;
      if (v.charm.user !== me) return null;
      if (d.step === 'say') return { type: 'charmSay', dead: dead ? (mate(d.target) ? false : R() < .5) : d.answer };
      const p = v.possessed, small = !v.charm.holder;
      if (p && (dead ? mate(p) : p === me || sus[p] < .6)) return { type: 'charm', use: 'check', p };
      if (dead && p) d.targets = d.targets.filter(i => i !== p); if (!d.targets.length || (small && v.round < 2 && R() < .7)) return { type: 'charm', use: 'skip' };
      return { type: 'charm', use: 'check', p: dead ? pick(d.targets) : high(d.targets)[0] };
    }
    case 'escape': {
      if (d.done.includes(me)) return null; if (!d.awake) return { type: 'dark', p: high(v.team.filter(i => i !== me).length ? v.team.filter(i => i !== me) : v.team)[0] };
      if (d.mates.length && R() < .8) return { type: 'dark', p: d.mates[0][1] };
      const l = v.team.filter(i => !mate(i)); return { type: 'dark', p: pick(l.length ? l : v.team) };
    }
    case 'hunt': {
      if (v.self.role !== '19') return null; const sc = {};
      for (const i of ids.filter(i => !mate(i))) { sc[i] = R(); for (const x of v.log) if (x.kind === 'vote' && x.votes[i] === !x.team.some(mate)) sc[i] += .5; }
      return { type: 'hunt', p: Object.keys(sc).sort((a, b) => sc[b] - sc[a])[0] };
    }
  }
  return null;
}
