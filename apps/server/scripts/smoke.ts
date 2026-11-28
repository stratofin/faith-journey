// 連線冒煙測試：需要先啟動伺服器（npm run dev:server），再執行 npm run smoke。
// 驗證：房間代碼加入、第 4 人被拒、三人到齊才開始、三人合作機關、結算與經驗發放。

import { Client, type Room } from '@colyseus/sdk';
import { C2S, ROOM_NAME, S2C, coopSandboxLevel, type SettlementPayload } from '@faith/shared';

const url = process.env.SERVER_URL ?? 'ws://localhost:2567';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const check = (ok: boolean, label: string) => {
  console.log(`${ok ? '✅' : '❌'} ${label}`);
  if (!ok) process.exitCode = 1;
};

const quiet = (room: Room) => {
  room.onMessage(S2C.notice, () => {});
  return room;
};

const a = quiet(await new Client(url).create(ROOM_NAME, { nickname: '甲', levelId: coopSandboxLevel.id }));
const code = a.roomId;
check(/^[A-Z2-9]{5}$/.test(code), `建立房間，代碼 ${code}`);

const b = quiet(await new Client(url).joinById(code, { nickname: '乙' }));
await sleep(200);
check((a.state as any).phase === 'gathering', '兩人時仍在等待（未開始任務）');

const c = quiet(await new Client(url).joinById(code, { nickname: '丙' }));
await sleep(200);
check((a.state as any).phase === 'mission', '三人到齊後任務開始');

let fourthRejected = false;
try {
  await new Client(url).joinById(code, { nickname: '丁' });
} catch {
  fourthRejected = true;
}
check(fourthRejected, '第四位玩家無法加入');

// 投影旁觀：可以加入，但不是玩家
const viewer = quiet(await new Client(url).joinById(code, { nickname: '投影', role: 'spectator' }));
await sleep(200);
check((a.state as any).players.size === 3 && (a.state as any).spectators === 1, '旁觀者加入後，玩家仍是三位');
const viewerStart = { ...(viewer.state as any).players.get(a.sessionId) };
viewer.send(C2S.input, { moveX: 1, jump: true });
viewer.send(C2S.signal, { kind: 'here' });

// 快速訊號：玩家發出，其他玩家與旁觀者都收得到；連發會被冷卻擋下
const heard: string[] = [];
b.onMessage(S2C.signal, (m: { kind: string }) => heard.push(`b:${m.kind}`));
viewer.onMessage(S2C.signal, (m: { kind: string }) => heard.push(`v:${m.kind}`));
a.onMessage(S2C.signal, () => {});
c.onMessage(S2C.signal, () => {});
a.send(C2S.signal, { kind: 'help' });
a.send(C2S.signal, { kind: 'help' });
a.send(C2S.signal, { kind: '<script>' });
await sleep(400);
check(heard.sort().join(',') === 'b:help,v:help', '快速訊號送達其他玩家與旁觀者，旁觀者的訊號、連發與不合法內容都被擋下');
check((a.state as any).players.size === 3 && (viewer.state as any).players.get(a.sessionId).x === viewerStart.x, '旁觀者送出的操作不會移動任何角色');

const rooms: Room[] = [a, b, c];
const settlements: SettlementPayload[] = [];
rooms.forEach((r) => r.onMessage(S2C.settlement, (p: SettlementPayload) => settlements.push(p)));

// 先只讓兩個人站上踏板：機關不應開啟
const plates = coopSandboxLevel.coopGates[0]!.plates;
const walkTo = async (room: Room, targetX: number) => {
  for (let i = 0; i < 200; i++) {
    const me = (room.state as any).players.get(room.sessionId);
    const dx = targetX - me.x;
    if (Math.abs(dx) < 12) break;
    room.send(C2S.input, { moveX: Math.sign(dx), jump: false });
    await sleep(33);
  }
  room.send(C2S.input, { moveX: 0, jump: false });
};

await Promise.all([walkTo(a, plates[0]!.x + 25), walkTo(b, plates[1]!.x + 25)]);
await sleep(2200);
check((a.state as any).gates.get('bridge-gate').open === false, '只有兩人踩踏板時，機關不會開');

await walkTo(c, plates[2]!.x + 25);
await sleep(2200);
check((a.state as any).gates.get('bridge-gate').open === true, '三人各踩一塊踏板後，機關開啟');
check((a.state as any).ekklesia.teamwork === 1, 'Ekklesia「彼此配搭」因合作而成長');
check((a.state as any).phase === 'settlement', '進入結算');
check(settlements.length === 3 && settlements.every((s) => s.xpGranted === 100), '三位玩家各收到一次經驗結算');

check((viewer.state as any).phase === 'settlement', '旁觀者同步看到結算');
await Promise.all([...rooms, viewer].map((r) => r.leave()));
console.log(process.exitCode ? '\n有項目未通過' : '\n全部通過');
process.exit(process.exitCode ?? 0);
