// 無限巴別：每一層一張隨機生成的地圖。撐過一段時間，地圖上出現往上的階梯；
// 走上去就到下一層（新的地圖、更多更強的小黑黑）。倒下一次就結束，記下爬到第幾層、撐了多久。
// 同一個亂數種子＋同一層，生成的地圖一定一樣（連線時大家看到同一張圖）。

import type { Obstacle, ObstacleKind, ShadowKind, StageDef, TrapDef, Vec } from './types';

export const BABEL_ID = 'babel';

const W = 3200;
const H = 2200;

/** 第幾層開始出現哪一種小黑黑 */
const UNLOCK: { floor: number; kind: ShadowKind }[] = [
  { floor: 1, kind: 'anxiety' },
  { floor: 1, kind: 'loneliness' },
  { floor: 2, kind: 'rumination' },
  { floor: 3, kind: 'fear' },
  { floor: 4, kind: 'rumor' },
  { floor: 5, kind: 'grasp' },
  { floor: 6, kind: 'apathy' },
  { floor: 8, kind: 'billow' },
];

/** 每一層要撐幾秒才出現階梯 */
export const babelSurviveSeconds = (floor: number) => 45 + Math.min(floor - 1, 6) * 5;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SIZE: Record<string, { w: number; h: number }> = {
  tree: { w: 46, h: 40 },
  cypress: { w: 40, h: 40 },
  palm: { w: 40, h: 40 },
  rock: { w: 80, h: 56 },
  house: { w: 190, h: 120 },
};

const far = (a: Vec, b: Vec, d: number) => Math.hypot(a.x - b.x, a.y - b.y) > d;

/** 從起點走得到 to 嗎（40 單位一格；障礙物外擴一個人的寬度，水也算擋住） */
export function babelReachable(from: Vec, to: Vec, obstacles: Obstacle[]): boolean {
  const C = 40;
  const cols = Math.ceil(W / C);
  const rows = Math.ceil(H / C);
  const blocked = new Uint8Array(cols * rows);
  for (const o of obstacles) {
    const pad = 22;
    for (let cy = Math.max(0, Math.floor((o.y - pad) / C)); cy <= Math.min(rows - 1, Math.floor((o.y + o.h + pad) / C)); cy++)
      for (let cx = Math.max(0, Math.floor((o.x - pad) / C)); cx <= Math.min(cols - 1, Math.floor((o.x + o.w + pad) / C)); cx++) blocked[cy * cols + cx] = 1;
  }
  const at = (v: Vec) => Math.floor(v.y / C) * cols + Math.floor(v.x / C);
  const goal = at(to);
  const seen = new Uint8Array(cols * rows);
  const queue = [at(from)];
  seen[queue[0]!] = 1;
  blocked[goal] = 0;
  while (queue.length) {
    const i = queue.pop()!;
    if (i === goal) return true;
    const x = i % cols;
    const y = (i - x) / cols;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const j = ny * cols + nx;
      if (seen[j] || blocked[j]) continue;
      seen[j] = 1;
      queue.push(j);
    }
  }
  return false;
}

/** 第 floor 層的地圖（floor 從 1 開始）。階梯一定走得到：走不到就換一張重新生成 */
export function babelFloor(seed: number, floor: number): StageDef {
  let stage = generate(seed, floor, 0);
  for (let attempt = 1; attempt < 12; attempt++) {
    const goal = stage.objectives[1];
    if (goal?.kind === 'reach' && babelReachable(stage.start, goal.zone, stage.obstacles)) break;
    stage = generate(seed, floor, attempt);
  }
  return stage;
}

function generate(seed: number, floor: number, attempt: number): StageDef {
  const r = rng((seed * 2654435761 + floor * 40503 + attempt * 9973) >>> 0);
  const pick = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)]!;
  const between = (a: number, b: number) => a + r() * (b - a);

  // 起點與階梯：離得夠遠（至少大半張地圖）
  const start = { x: Math.round(between(400, W - 400)), y: Math.round(between(400, H - 400)) };
  let stairs = start;
  for (let i = 0; i < 200 && !far(start, stairs, 1500); i++) stairs = { x: Math.round(between(260, W - 260)), y: Math.round(between(260, H - 260)) };
  // 找不到夠遠的點：放在起點的對角
  if (!far(start, stairs, 1500)) stairs = { x: start.x < W / 2 ? W - 300 : 300, y: start.y < H / 2 ? H - 300 : 300 };

  const clear = (x: number, y: number, w: number, h: number, pad: number) => {
    const c = { x: x + w / 2, y: y + h / 2 };
    return far(c, start, 280 + pad) && far(c, stairs, 240 + pad);
  };
  const placed: { x: number; y: number; w: number; h: number }[] = [];
  const free = (x: number, y: number, w: number, h: number) =>
    placed.every((o) => x + w + 60 < o.x || o.x + o.w + 60 < x || y + h + 60 < o.y || o.y + o.h + 60 < y);

  // 水池：第二層開始，一到三個
  const obstacles: Obstacle[] = [];
  const ponds = floor < 2 ? 0 : 1 + Math.floor(r() * Math.min(3, floor / 2));
  for (let i = 0, tries = 0; i < ponds && tries < 40; tries++) {
    const w = Math.round(between(220, 420));
    const h = Math.round(between(160, 300));
    const x = Math.round(between(200, W - 200 - w));
    const y = Math.round(between(200, H - 200 - h));
    if (!clear(x, y, w, h, 120) || !free(x, y, w, h)) continue;
    obstacles.push({ kind: 'water', x, y, w, h });
    placed.push({ x, y, w, h });
    i++;
  }
  // 樹、石頭、房子：越高層越多
  const count = Math.min(46, 18 + floor * 3);
  const kinds: ObstacleKind[] = ['tree', 'tree', 'rock', 'rock', 'cypress', 'palm', 'house'];
  for (let i = 0, tries = 0; i < count && tries < 400; tries++) {
    const kind = pick(kinds);
    const s = SIZE[kind]!;
    const x = Math.round(between(80, W - 80 - s.w));
    const y = Math.round(between(80, H - 80 - s.h));
    if (!clear(x, y, s.w, s.h, 0) || !free(x, y, s.w, s.h)) continue;
    obstacles.push({ kind, x, y, w: s.w, h: s.h });
    placed.push({ x, y, w: s.w, h: s.h });
    i++;
  }

  // 陷阱：泥地一開始就有；荊棘從第二層、落石從第四層開始
  const traps: TrapDef[] = [];
  const trap = (make: (x: number, y: number, w: number, h: number) => TrapDef, w: number, h: number) => {
    for (let tries = 0; tries < 30; tries++) {
      const x = Math.round(between(120, W - 120 - w));
      const y = Math.round(between(120, H - 120 - h));
      if (!clear(x, y, w, h, 60) || !free(x, y, w, h)) continue;
      traps.push(make(x, y, w, h));
      placed.push({ x, y, w, h });
      return;
    }
  };
  for (let i = 0; i < 2; i++) trap((x, y, w, h) => ({ id: `mud-${i}`, kind: 'mud', x, y, w, h }), 220, 150);
  for (let i = 0; i < Math.min(6, floor - 1); i++)
    trap((x, y, w, h) => ({ id: `thorns-${i}`, kind: 'thorns', x, y, w, h, period: between(2.8, 3.6), active: 1.2, offset: between(0, 3) }), 110, 90);
  for (let i = 0; i < Math.min(3, floor - 3); i++) trap((x, y, w, h) => ({ id: `rockfall-${i}`, kind: 'rockfall', x, y, w, h, every: Math.max(0.8, 1.5 - floor * 0.05) }), 320, 320);

  // 麵包：幾個散在地圖上
  const pickups: Vec[] = [];
  for (let i = 0; i < 3; i++) pickups.push({ x: Math.round(between(200, W - 200)), y: Math.round(between(200, H - 200)) });

  // 小黑黑：越高層種類越多、出現得越快、同時越多
  const pool = UNLOCK.filter((u) => u.floor <= floor).map((u) => u.kind);
  const kindsNow: ShadowKind[] = [...pool, 'anxiety', 'loneliness'];
  // 第一層從溫和開始，之後一層比一層密
  const every = Math.max(0.3, 1.7 - floor * 0.12);
  const max = Math.min(90, 6 + floor * 6);

  return {
    id: BABEL_ID,
    endless: true,
    title: '無限巴別',
    blurb: '每一層都是隨機的地圖：撐過一段時間，找到往上的階梯。小黑黑會越來越多，倒下一次就結束，看你能爬到第幾層。',
    mood: { night: Math.min(0.75, 0.2 + floor * 0.06), rain: floor % 3 === 0 },
    width: W,
    height: H,
    start,
    obstacles,
    traps,
    pickups,
    objectives: [
      {
        kind: 'survive',
        seconds: babelSurviveSeconds(floor),
        jesus: { source: 'scripture', reference: '以賽亞書 40:31', text: '但那等候耶和華的必從新得力。他們必如鷹展翅上騰；他們奔跑卻不困倦，行走卻不疲乏。' },
        text: '撐下去：小黑黑會越來越多',
        spawn: { kinds: kindsNow, every, max },
      },
      {
        kind: 'reach',
        jesus: { source: 'scripture', reference: '詩篇 121:1', text: '我要向山舉目；我的幫助從何而來？' },
        text: '階梯出現了：跟著箭頭走上去',
        zone: { ...stairs, r: 90 },
        spawn: { kinds: kindsNow, every: every * 0.85, max: Math.round(max * 1.15) },
      },
    ],
    ending: {
      title: '無限巴別',
      verse: { source: 'scripture', reference: '詩篇 121:2', text: '我的幫助從造天地的耶和華而來。' },
      note: '巴別塔是人想靠自己蓋到天上的塔（創世記 11 章）。在這裡爬得多高都只是遊戲；真正的幫助，不是靠自己爬上去得來的。（遊戲創作內容）',
    },
  };
}

/** 關卡選單用的樣子（真正的地圖在出發時依亂數種子生成） */
export const stageBabel: StageDef = babelFloor(1, 1);
