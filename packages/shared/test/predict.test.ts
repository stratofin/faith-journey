import { describe, expect, it } from 'vitest';
import { ARENA, ArenaSim, EMPTY_INPUT, SelfPredictor, type ArenaInput, type ArenaSnapshot, type StageDef } from '../src';

/** 測試用的小地圖不需要經文（正式關卡的經文另有測試把關） */
const J = { source: 'creative' as const, text: '' };

// 模擬一條有延遲的連線：伺服器每秒 30 步、每秒送 20 次快照；前端每秒畫 60 格。
// 檢查「自己的角色先行預測」在各種延遲下的手感：馬上動、不被拉回、停下來之後和伺服器一致。

const stage: StageDef = {
  id: 'net',
  title: '',
  width: 2000,
  height: 1000,
  start: { x: 400, y: 500 },
  obstacles: [{ kind: 'rock', x: 900, y: 420, w: 80, h: 160 }],
  traps: [{ id: 'm', kind: 'mud', x: 1200, y: 0, w: 300, h: 1000 }],
  pickups: [],
  objectives: [{ kind: 'reach', text: '', jesus: J, zone: { x: 1950, y: 950, r: 10 } }],
};

function play(latencyMs: number, jitterMs: number, script: (tMs: number) => ArenaInput, totalMs: number, fps = 60) {
  const frameMs = 1000 / fps;
  const sim = new ArenaSim(stage, [{ id: 'me', name: '甲', look: 'p1', role: 'apostle' }], 1);
  const pred = new SelfPredictor(stage, 'me');
  let rnd = 7;
  const jitter = () => {
    rnd = (rnd * 1103515245 + 12345) & 0x7fffffff;
    return (rnd / 0x7fffffff) * jitterMs;
  };
  const toServer: { at: number; input: ArenaInput; seq: number }[] = [];
  const toClient: { at: number; snap: ArenaSnapshot }[] = [];
  const ack = { seq: 0, age: 0 };
  let seq = 0;
  let lastKey = '';
  let latest: ArenaSnapshot = { ...sim.snapshot() };
  const frames: { t: number; x: number; y: number; input: ArenaInput; server: { x: number; y: number } }[] = [];
  let nextSim = 0;
  let nextSnap = 0;
  let nextFrame = 0;
  for (let t = 0; t <= totalMs; t += 1) {
    // 伺服器收到操作
    while (toServer.length && toServer[0]!.at <= t) {
      const m = toServer.shift()!;
      sim.setInput('me', m.input);
      ack.seq = m.seq;
      ack.age = 0;
    }
    if (t >= nextSim) {
      sim.step(1 / 30);
      ack.age += 1000 / 30;
      nextSim += 1000 / 30;
    }
    if (t >= nextSnap) {
      toClient.push({ at: t + latencyMs + jitter(), snap: { ...sim.snapshot(), acks: { me: { ...ack } } } });
      nextSnap += 50;
    }
    // 前端收到快照
    while (toClient.length && toClient[0]!.at <= t) {
      latest = toClient.shift()!.snap;
      pred.onSnapshot(latest, t);
    }
    if (t >= nextFrame) {
      const input = script(t);
      const key = `${input.moveX},${input.moveY}`;
      if (key !== lastKey) {
        lastKey = key;
        seq += 1;
        pred.noteSent(seq, t, frameMs);
        toServer.push({ at: t + latencyMs + jitter(), input, seq });
      }
      const p = pred.step(latest, input, frameMs / 1000, t)!;
      const me = sim.snapshot().players[0]!;
      frames.push({ t, x: p.x, y: p.y, input, server: { x: me.x, y: me.y } });
      nextFrame += frameMs;
    }
  }
  return { frames, pred, sim };
}

const right: ArenaInput = { ...EMPTY_INPUT, moveX: 1 };
const still: ArenaInput = { ...EMPTY_INPUT };

describe('連線時自己角色的預測', () => {
  for (const [latency, jitter] of [[20, 5], [60, 20], [120, 40], [200, 60]] as const) {
    it(`單程延遲 ${latency}ms（抖動 ${jitter}ms）：按下去的那一格就動，一路不被拉回，停下來之後和伺服器一致`, () => {
      // 0.3 秒開始往右走 1.5 秒，然後停
      const { frames, pred } = play(latency, jitter, (t) => (t >= 300 && t < 1800 ? right : still), 3200);
      const startIdx = frames.findIndex((f) => f.t >= 300);
      const x0 = frames[startIdx - 1]!.x;
      // 按下去的那一格就動了（不用等一來一回的延遲）
      expect(frames[startIdx]!.x - x0).toBeGreaterThan(2);
      // 移動中：每一格都往前，步幅接近「速度 × 一格的時間」，沒有倒退也沒有突然跳一大步
      const walking = frames.filter((f) => f.t > 320 && f.t < 1790);
      const stepIdeal = ARENA.moveSpeed / 60;
      // 最小的一步（從無限大開始取最小）：必須大於 0，代表每一格都往前
      let worstBack = Infinity;
      let worstJump = 0;
      for (let i = 1; i < walking.length; i++) {
        const d = walking[i]!.x - walking[i - 1]!.x;
        worstBack = Math.min(worstBack, d);
        worstJump = Math.max(worstJump, d);
      }
      expect(worstBack).toBeGreaterThan(stepIdeal * 0.3); // 每一格都往前，沒有停頓也沒有倒退
      expect(worstJump).toBeLessThan(stepIdeal * 2.2); // 修正分散在好幾格，看不出跳動
      // 放開的那一格就停：之後的位移只剩下很小的對帳修正
      const stopIdx = frames.findIndex((f) => f.t >= 1800);
      const after = frames.slice(stopIdx);
      const settle = Math.max(...after.map((f) => Math.abs(f.x - after[0]!.x)));
      expect(settle).toBeLessThan(12);
      // 最後和伺服器的位置一致
      const last = frames[frames.length - 1]!;
      expect(Math.abs(last.x - last.server.x)).toBeLessThan(1.5);
      expect(Math.abs(last.y - last.server.y)).toBeLessThan(1.5);
      // 順便估出來的領先時間，大約是一來一回的延遲
      expect(pred.lag).toBeGreaterThan(latency);
      expect(pred.lag).toBeLessThan(latency * 2 + jitter * 2 + 150);
    });
  }

  for (const fps of [10, 24, 30, 120]) {
    it(`畫面每秒 ${fps} 格（舊手機卡頓、或高更新率螢幕）：走路不被往回拉，停下來之後不會再往前滑`, () => {
      const frameMs = 1000 / fps;
      const { frames } = play(80, 25, (t) => (t >= 300 && t < 1800 ? right : still), 3500, fps);
      // 走路中：平均速度等於規則的速度（沒有一直被拉回）
      const walking = frames.filter((f) => f.t > 500 && f.t < 1750);
      const speed = ((walking[walking.length - 1]!.x - walking[0]!.x) / (walking[walking.length - 1]!.t - walking[0]!.t)) * 1000;
      expect(Math.abs(speed - ARENA.moveSpeed)).toBeLessThan(ARENA.moveSpeed * 0.04);
      // 放開之後：最多再滑一點點（角色身寬約 45）
      const stopIdx = frames.findIndex((f) => f.t >= 1800);
      const after = frames.slice(stopIdx);
      const drift = Math.max(...after.map((f) => Math.abs(f.x - after[0]!.x)));
      expect(drift).toBeLessThan(Math.max(4, (ARENA.moveSpeed * frameMs) / 1000 / 2));
      const last = frames[frames.length - 1]!;
      expect(Math.abs(last.x - last.server.x)).toBeLessThan(1.5);
    });
  }

  it('撞到石頭：預測和伺服器用同一段碰撞，不會先穿過去再被拉回來', () => {
    // 從 (356,500) 往右走，會撞上 x=900 的石頭左邊
    const { frames } = play(100, 20, (t) => (t >= 100 && t < 4000 ? right : still), 5000);
    const maxX = Math.max(...frames.map((f) => f.x));
    expect(maxX).toBeLessThan(900 - ARENA.playerRadius + 1.5); // 從來沒有穿進石頭
    let worstBack = 0;
    for (let i = 1; i < frames.length; i++) worstBack = Math.min(worstBack, frames[i]!.x - frames[i - 1]!.x);
    expect(worstBack).toBeGreaterThan(-1.5);
    const last = frames[frames.length - 1]!;
    expect(Math.abs(last.x - last.server.x)).toBeLessThan(1.5);
  });

  it('走進泥地：預測也跟著變慢（使徒會被泥地拖慢），不會衝過頭再被拉回', () => {
    const muddy: StageDef = { ...stage, obstacles: [], start: { x: 1100, y: 500 } };
    const sim = new ArenaSim(muddy, [{ id: 'me', name: '甲', look: 'p1', role: 'apostle' }], 1);
    const pred = new SelfPredictor(muddy, 'me');
    // 沒有延遲的理想情況下，預測每一步都應該和伺服器完全相同
    let worst = 0;
    for (let k = 0; k < 150; k++) {
      sim.setInput('me', right);
      const snap = sim.snapshot();
      const p = pred.step(snap, right, 1 / 30, k * 33.3)!;
      sim.step(1 / 30);
      const me = sim.snapshot().players[0]!;
      worst = Math.max(worst, Math.abs(p.x - me.x));
    }
    expect(worst).toBeLessThan(0.6); // 規則一致（含泥地變慢）；快照座標取到小數一位
  });

  it('被伺服器拉回安全點、衝刺：直接對齊，不慢慢滑過去', () => {
    const sim = new ArenaSim(stage, [{ id: 'me', name: '甲', look: 'p1'}  /* 沒有角色：原本的盾牌衝刺 */], 1);
    const pred = new SelfPredictor(stage, 'me');
    let snap = sim.snapshot();
    pred.step(snap, still, 1 / 60, 0);
    // 衝刺
    sim.setInput('me', { ...EMPTY_INPUT, moveX: 1, dash: true });
    for (let k = 0; k < 3; k++) sim.step(1 / 30);
    snap = sim.snapshot();
    expect(snap.players[0]!.dashing).toBe(true);
    pred.onSnapshot(snap, 200);
    const p = pred.step(snap, right, 1 / 60, 200)!;
    expect(Math.abs(p.x - snap.players[0]!.x)).toBeLessThan(0.1);
    expect(p.walking).toBe(false);
  });
});
