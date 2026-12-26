import { startUI } from './ui.js';
import { Room } from './room.js';
let room;
startUI({
  solo: true, async create(name, n) { room?.stop(); room = new Room({ open: true, delay: [500, 1500] }); const r = room.join(name); while (room.s.players.length < n) room.act(r.token, { type: 'addBot' }); return { ...r, code: '00000' }; },
  async act(c, t, a) { room.act(t, a); return room.view(t); }, peek: async (c, t) => room.peek(t), poll: (c, t, s) => room.poll(t, s),
}, n => `img/${n.includes(".") ? n : n + ".jpg"}`);
