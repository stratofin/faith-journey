// 生存關卡的連線冒煙測試：需要先啟動伺服器，再執行 npm run smoke:arena。
// 三個自動玩家加一個旁觀者，從開房一路玩到結算。

import { Client, type Room } from '@colyseus/sdk';
import {
  ARENA_C2S,
  ARENA_ROOM,
  ARENA_S2C,
  EMPTY_INPUT,
  autoPlay,
  autoPick,
  unpackSnapshot,
  type PackedSnapshot,
  type ArenaEvent,
  type ArenaInput,
  type ArenaSettlement,
  type ArenaSnapshot,
} from '@faith/shared';

const url = process.env.SERVER_URL ?? 'ws://localhost:2567';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const check = (ok: boolean, label: string) => {
  console.log(`${ok ? '✅' : '❌'} ${label}`);
  if (!ok) process.exitCode = 1;
};

interface Bot {
  room: Room;
  snap: ArenaSnapshot | null;
  settlement: ArenaSettlement | null;
  events: ArenaEvent[];
  lastX: number;
  lastY: number;
  stuck: number;
}
const attach = (room: Room): Bot => {
  const bot: Bot = { room, snap: null, settlement: null, events: [], lastX: 0, lastY: 0, stuck: 0 };
  room.onMessage(ARENA_S2C.snap, (s: PackedSnapshot) => (bot.snap = unpackSnapshot(s)));
  room.onMessage(ARENA_S2C.events, (e: ArenaEvent[]) => bot.events.push(...e));
  room.onMessage(ARENA_S2C.settlement, (s: ArenaSettlement) => (bot.settlement = s));
  return bot;
};

const a = attach(await new Client(url).create(ARENA_ROOM, { nickname: '甲' }));
const code = a.room.roomId;
check(/^[A-Z2-9]{5}$/.test(code), `建立房間，代碼 ${code}`);
const b = attach(await new Client(url).joinById(code, { nickname: '乙' }));
const c = attach(await new Client(url).joinById(code, { nickname: '丙' }));
const viewer = attach(await new Client(url).joinById(code, { nickname: '投影', role: 'spectator' }));
await sleep(300);
const st = () => a.room.state as any;
check(st().players.size === 3 && st().spectators === 1 && st().phase === 'gathering', '三位玩家加一位旁觀者在大廳等待');

let fourth = false;
try {
  await new Client(url).joinById(code, { nickname: '丁' });
} catch {
  fourth = true;
}
check(fourth, '第四位玩家無法加入');

// 角色：每個人選自己的；不能改別人的，不存在的角色被忽略
const seatOf = (bot: Bot) => (a.room.state as any).players.get(bot.room.sessionId);
check(seatOf(a).character === 'villager' && seatOf(b).character === 'villager', '沒有指定角色時預設是村民');
a.room.send(ARENA_C2S.character, { character: 'pastor' });
b.room.send(ARENA_C2S.character, { character: 'evangelist' });
c.room.send(ARENA_C2S.character, { character: 'emperor' });
await sleep(300);
check(seatOf(a).character === 'pastor' && seatOf(b).character === 'evangelist' && seatOf(c).character === 'villager', '各自選了角色；不存在的角色被忽略');

// 難度：預設簡單；只有房主能改，而且只接受 easy / hard
check(st().difficulty === 'easy', '房間預設難度是簡單');
b.room.send(ARENA_C2S.difficulty, { difficulty: 'hard' });
await sleep(300);
check(st().difficulty === 'easy', '不是房主的人不能改難度');
a.room.send(ARENA_C2S.difficulty, { difficulty: 'impossible' });
a.room.send(ARENA_C2S.difficulty, { difficulty: 'hard' });
await sleep(300);
check(st().difficulty === 'hard', '房主可以改成困難；不存在的難度被忽略');

b.room.send(ARENA_C2S.start);
await sleep(300);
check(st().phase === 'gathering', '不是房主的人按出發沒有作用');
a.room.send(ARENA_C2S.start);
await sleep(400);
check(st().phase === 'playing' && a.snap?.players.length === 3, '房主出發後，三個人都在場上');
check(a.snap?.difficulty === 'hard', '這一局用房主選的難度（困難）');
check(a.snap?.players.map((p) => p.role).sort().join() === 'evangelist,pastor,villager', '場上三個人是各自選的角色（牧師、傳道、村民）');
a.room.send(ARENA_C2S.character, { character: 'apostle' });
await sleep(300);
check(seatOf(a).character === 'pastor', '出發之後不能再換角色');
a.room.send(ARENA_C2S.difficulty, { difficulty: 'easy' });
await sleep(300);
check(st().difficulty === 'hard', '出發之後不能再改難度');
check(viewer.snap?.players.length === 3, '旁觀者收到同樣的畫面');

let late = false;
try {
  await new Client(url).joinById(code, { nickname: '遲到' });
} catch {
  late = true;
}
check(late, '使命開始後不能中途加入');

// 旁觀者送出的操作不會讓任何人移動；不合法的操作也不會弄壞伺服器
const before = JSON.stringify(a.snap!.players.map((p) => [p.x, p.y]));
viewer.room.send(ARENA_C2S.input, { ...EMPTY_INPUT, moveX: 1 });
viewer.room.send(ARENA_C2S.signal, { kind: 'here' });
a.room.send(ARENA_C2S.input, { moveX: 'x', aimX: 1e9, fire: 'yes' });
await sleep(400);
// 輔助模式下技能二會自動閃躲（衝刺會移動位置），所以看的是「有沒有在走」，不是位置有沒有變
void before;
check(a.snap!.players.every((p) => !p.moving), '旁觀者的操作與不合法的輸入都不會讓角色走動');

a.room.send(ARENA_C2S.signal, { kind: 'help' });
// 操作模式：c 改成全自動、a 送不合法的模式（會被忽略）；不合法的升級選擇也會被忽略
c.room.send(ARENA_C2S.mode, { mode: 'auto' });
a.room.send(ARENA_C2S.mode, { mode: 'cheat' });
a.room.send(ARENA_C2S.upgrade, { offerId: 12345, choice: 'light' });
await sleep(300);
check(c.snap?.players.find((p) => p.id === c.room.sessionId)?.mode === 'auto' && a.snap?.players.find((p) => p.id === a.room.sessionId)?.mode === 'assist', '操作模式：各自設定，不合法的模式被忽略（預設是輔助）');

// 自動玩家（shared 的測試用玩家）：朝目標走、繞著目標照光、黑影貼近就衝刺、晨光集滿就放、隊友倒下就去扶
const think = (bot: Bot): ArenaInput => autoPlay(bot.snap!, bot.room.sessionId, bot);

let sawEvent = false;
let sawUpgrade = false;
const started = Date.now();
while (!a.settlement && Date.now() - started < 420000) {
  for (const bot of [a, b, c]) {
    if (!bot.snap) continue;
    if (bot.snap.phase === 'event') {
      sawEvent = true;
      // 不存在的選項會被拒絕；真正的選項才會讓遊戲繼續
      bot.room.send(ARENA_C2S.choice, { optionId: 'not-an-option' });
      if (bot === c) bot.room.send(ARENA_C2S.choice, { optionId: 'meal' });
    } else if (bot.snap.phase === 'playing') {
      const pick = autoPick(bot.snap, bot.room.sessionId);
      if (pick) {
        sawUpgrade = true;
        bot.room.send(ARENA_C2S.upgrade, pick);
      }
      bot.room.send(ARENA_C2S.input, think(bot));
    }
  }
  await sleep(66);
}

check(!!a.settlement, `三個自動玩家把整關走完（${Math.round((Date.now() - started) / 1000)} 秒）`);
check(sawEvent, '途中遇到信仰事件，遊戲暫停等待回應');
check(sawUpgrade && (a.snap?.run.level ?? 0) > 1 && Object.keys(a.snap?.players[0]?.loadout ?? {}).length > 0, `光點全隊共享、升到第 ${a.snap?.run.level} 級，每個人各自選了升級`);
check(a.events.some((e) => e.type === 'signal' && e.kind === 'help') && viewer.events.some((e) => e.type === 'signal'), '快速訊號送達隊友與旁觀者');
const s = a.settlement!;
check(s.stats.rescued === 6 && s.playerCount === 3, `結算：救出 ${s.stats.rescued} 人、驅散 ${s.stats.dispelled} 個黑影、扶起隊友 ${s.stats.revives} 次、全隊倒下 ${s.stats.falls} 次`);
check(s.xpGranted > 0 && s.totalXp === s.xpGranted, `個人成長：經驗 +${s.xpGranted}`);
check(s.ekklesia.care === 2 && (s.ekklesia.teamwork ?? 0) >= 1 && s.ekklesiaStage === 'building', `Ekklesia 進入「建造」（關懷 ${s.ekklesia.care}、配搭 ${s.ekklesia.teamwork}、承擔 ${s.ekklesia.burden}、差派 ${s.ekklesia.sending}）`);
check(!!b.settlement && !!c.settlement && viewer.settlement?.totalXp === null, '每位玩家各自收到結算；旁觀者沒有個人成長');
await sleep(300); // 等狀態同步送到
check(st().phase === 'settlement', '房間進入結算階段');

await Promise.all([a, b, c, viewer].map((x) => x.room.leave()));
console.log(process.exitCode ? '\n有項目未通過' : '\n全部通過');
process.exit(process.exitCode ?? 0);
