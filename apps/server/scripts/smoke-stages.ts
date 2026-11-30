// 新章節的連線冒煙測試：每一關開一個房間，兩個自動玩家（簡單）從開房玩到結算。
// 需要先啟動伺服器（可以加 FAITH_SIM_SPEED=4 加快），再執行：npx tsx scripts/smoke-stages.ts [關卡代號…]

import { Client, type Room } from '@colyseus/sdk';
import { ARENA_C2S, ARENA_ROOM, ARENA_S2C, STAGE_ORDER, autoPick, autoPlay, newAutoPlayerState, unpackSnapshot, type ArenaSettlement, type ArenaSnapshot, type PackedSnapshot } from '@faith/shared';

const url = process.env.SERVER_URL ?? 'ws://localhost:2567';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ids = process.argv.slice(2).length ? process.argv.slice(2) : STAGE_ORDER.filter((id) => id !== 'village');
let failed = false;

for (const levelId of ids) {
  const started = Date.now();
  const bots: { room: Room; snap: ArenaSnapshot | null; settlement: ArenaSettlement | null; state: ReturnType<typeof newAutoPlayerState> }[] = [];
  const attach = (room: Room) => {
    const bot = { room, snap: null as ArenaSnapshot | null, settlement: null as ArenaSettlement | null, state: newAutoPlayerState() };
    room.onMessage(ARENA_S2C.snap, (s: PackedSnapshot) => (bot.snap = unpackSnapshot(s)));
    room.onMessage(ARENA_S2C.events, () => {});
    room.onMessage(ARENA_S2C.settlement, (s: ArenaSettlement) => (bot.settlement = s));
    bots.push(bot);
    return bot;
  };
  const a = attach(await new Client(url).create(ARENA_ROOM, { nickname: '甲', character: 'apostle', levelId }));
  attach(await new Client(url).joinById(a.room.roomId, { nickname: '乙', character: 'teacher' }));
  await sleep(300);
  const stageId = (a.room.state as { stageId?: string }).stageId;
  a.room.send(ARENA_C2S.start);
  let sawFields = false;
  while (!a.settlement && Date.now() - started < 300000) {
    for (const bot of bots) {
      if (!bot.snap) continue;
      if (typeof bot.snap.sway === 'number' && Array.isArray(bot.snap.items) && 'fallsLeft' in bot.snap) sawFields = true;
      if (bot.snap.phase === 'event') bot.room.send(ARENA_C2S.choice, { optionId: 'meal' });
      if (bot.snap.phase !== 'playing') continue;
      const pick = autoPick(bot.snap, bot.room.sessionId);
      if (pick) bot.room.send(ARENA_C2S.upgrade, pick);
      bot.room.send(ARENA_C2S.input, autoPlay(bot.snap, bot.room.sessionId, bot.state));
    }
    await sleep(66);
  }
  const s = a.settlement;
  const ok = stageId === levelId && !!s && sawFields && (s.outcome === null || s.outcome === undefined || s.outcome === 'arrived');
  if (!ok) failed = true;
  console.log(`${ok ? '✅' : '❌'} ${levelId}：房間關卡 ${stageId}，${s ? `結算（${s.outcome ?? '走完'}），驅散 ${s.stats.dispelled}、倒下 ${s.stats.falls}` : '沒有走完'}，${Math.round((Date.now() - started) / 1000)} 秒`);
  await Promise.all(bots.map((b) => b.room.leave()));
}
console.log(failed ? '\n有項目未通過' : '\n全部通過');
process.exit(failed ? 1 : 0);
