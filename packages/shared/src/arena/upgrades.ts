// 當局升級：黑影散去留下光點，全隊一起累積；每升一級，每個人各自三選一。
// 光點、等級與升級只存在這一趟，結算（computeArenaResult）不看它們——
// 這個遊戲獎勵的是把人帶回來，不是打倒多少東西。永久成長的規則不變。
//
// 名稱與說明都是創作內容，描述遊戲裡的動作；刻意避開「八項生命特質」（信心、德行、知識……）的名稱，
// 以免和永久成長混在一起。升級不是角色的等級：角色本身不會變成別的角色。

import { kitOf, type RoleId, type RoleKit } from './roles';

export type UpgradeId =
  // 角色本身的三個技能
  | 'light'
  | 'move'
  | 'burst'
  // 共用的新技能（每個角色都能拿）
  | 'orbit'
  | 'echo'
  | 'seeker'
  // 被動
  | 'swift'
  | 'magnet'
  | 'steady'
  | 'mend'
  | 'helper'
  // 全部拿滿之後的一次性選項
  | 'heal'
  | 'charge';

export type UpgradeKind = 'role' | 'skill' | 'passive' | 'once';

export interface UpgradeDef {
  id: UpgradeId;
  kind: UpgradeKind;
  name: string;
  /** 每一級的說明（index 0 = 拿到第 1 級時） */
  levels: string[];
}

export const UPGRADES: Record<UpgradeId, UpgradeDef> = {
  light: { id: 'light', kind: 'role', name: '光更亮', levels: ['技能一的範圍 +12%', '技能一多 1 點', '技能一的冷卻 −12%', '技能一的範圍 +12%', '技能一多 1 點'] },
  move: { id: 'move', kind: 'role', name: '被動更強', levels: ['技能二（被動）的效果 +25%', '技能二（被動）的效果 +25%', '技能二（被動）的效果 +25%', '技能二（被動）的效果 +25%'] },
  burst: { id: 'burst', kind: 'role', name: '晨光來得快', levels: ['技能三集得快 20%', '技能三集得快 20%', '技能三集得快 20%', '技能三集得快 20%'] },
  orbit: { id: 'orbit', kind: 'skill', name: '環繞的光', levels: ['一顆光球繞著你轉，碰到的黑影受 1 點', '光球變成兩顆', '光球繞得更遠', '光球變成三顆', '光球變成四顆'] },
  echo: { id: 'echo', kind: 'skill', name: '回聲', levels: ['每隔 3.2 秒，一圈光從你身邊往外擴散', '擴散得更遠', '間隔縮短為 2.6 秒', '多 1 點', '間隔縮短為 2 秒'] },
  seeker: { id: 'seeker', kind: 'skill', name: '尋路的光', levels: ['每隔 1.3 秒射出一道光，飛向最近的黑影', '一次射出兩道', '間隔縮短為 1 秒', '光可以穿過一個黑影', '一次射出三道'] },
  swift: { id: 'swift', kind: 'passive', name: '輕裝', levels: ['移動速度 +6%', '移動速度 +6%', '移動速度 +6%', '移動速度 +6%'] },
  magnet: { id: 'magnet', kind: 'passive', name: '拾光', levels: ['光點的吸取範圍 +35%', '光點的吸取範圍 +35%', '光點的吸取範圍 +35%', '光點的吸取範圍 +35%'] },
  steady: { id: 'steady', kind: 'passive', name: '站穩', levels: ['受到的傷害 −7%', '受到的傷害 −7%', '受到的傷害 −7%', '受到的傷害 −7%'] },
  mend: { id: 'mend', kind: 'passive', name: '喘口氣', levels: ['每秒恢復 0.5 體力', '每秒恢復 1 體力', '每秒恢復 1.5 體力'] },
  helper: { id: 'helper', kind: 'passive', name: '伸出手', levels: ['扶起隊友、救人快 20%', '扶起隊友、救人快 20%', '扶起隊友、救人快 20%'] },
  heal: { id: 'heal', kind: 'once', name: '麵包', levels: ['馬上恢復 40 體力'] },
  charge: { id: 'charge', kind: 'once', name: '晨光', levels: ['技能三馬上集到一半'] },
};

/** 欄位上限：共用的新技能最多 3 個、被動最多 4 個 */
export const SLOTS = { skill: 3, passive: 4 } as const;

export const maxLevel = (id: UpgradeId) => UPGRADES[id].levels.length;

/** 光點與升級曲線 */
export const LIGHT = {
  /** 每種黑影散去留下的光點 */
  drop: { anxiety: 1, rumination: 2, loneliness: 3, fear: 1, rumor: 2, apathy: 3, grasp: 1, billow: 4 } as Record<string, number>,
  /** 吸取範圍；進到範圍內的光點飛向玩家 */
  magnet: 100,
  flySpeed: 460,
  collect: 18,
  /** 場上光點太多時，把最舊的合併成一顆 */
  maxMotes: 150,
  /** 升到下一級要幾個光點 */
  nextAt: (level: number) => 8 + 10 * level + level * level,
} as const;

/** 拿了哪些升級、各幾級 */
export type Loadout = Partial<Record<UpgradeId, number>>;

/** 升級換算成的數值 */
export interface RunMods {
  lightRange: number;
  lightDamage: number;
  lightCooldown: number;
  moveCooldown: number;
  chargeGain: number;
  moveSpeed: number;
  magnet: number;
  damageTaken: number;
  regen: number;
  help: number;
  orbit: { count: number; radius: number } | null;
  echo: { every: number; max: number; damage: number } | null;
  seeker: { every: number; count: number; pierce: number } | null;
}

const lv = (l: Loadout, id: UpgradeId) => l[id] ?? 0;

export function modsOf(l: Loadout): RunMods {
  const light = lv(l, 'light');
  const orbit = lv(l, 'orbit');
  const echo = lv(l, 'echo');
  const seeker = lv(l, 'seeker');
  return {
    lightRange: 1 + 0.12 * ((light >= 1 ? 1 : 0) + (light >= 4 ? 1 : 0)),
    lightDamage: (light >= 2 ? 1 : 0) + (light >= 5 ? 1 : 0),
    lightCooldown: light >= 3 ? 0.88 : 1,
    moveCooldown: Math.pow(0.88, lv(l, 'move')),
    chargeGain: 1 + 0.2 * lv(l, 'burst'),
    moveSpeed: 1 + 0.06 * lv(l, 'swift'),
    magnet: 1 + 0.35 * lv(l, 'magnet'),
    damageTaken: 1 - 0.07 * lv(l, 'steady'),
    regen: 0.5 * lv(l, 'mend'),
    help: 1 + 0.2 * lv(l, 'helper'),
    orbit: orbit ? { count: orbit >= 5 ? 4 : orbit >= 4 ? 3 : orbit >= 2 ? 2 : 1, radius: orbit >= 3 ? 92 : 70 } : null,
    echo: echo ? { every: echo >= 5 ? 2 : echo >= 3 ? 2.6 : 3.2, max: echo >= 2 ? 210 : 160, damage: echo >= 4 ? 2 : 1 } : null,
    seeker: seeker ? { every: seeker >= 3 ? 1 : 1.3, count: seeker >= 5 ? 3 : seeker >= 2 ? 2 : 1, pierce: seeker >= 4 ? 1 : 0 } : null,
  };
}

/** 套用升級之後的技能配置（技能一的範圍、傷害、冷卻；技能二的冷卻） */
export function kitWith(role: RoleId | null, l: Loadout): RoleKit {
  const base = kitOf(role);
  const m = modsOf(l);
  const light =
    base.light.type === 'cone'
      ? { ...base.light, range: base.light.range * m.lightRange, damage: base.light.damage + m.lightDamage, cooldown: base.light.cooldown * m.lightCooldown }
      : { ...base.light, radius: base.light.radius * m.lightRange, damage: base.light.damage + m.lightDamage, cooldown: base.light.cooldown * m.lightCooldown };
  if (base.move.type === 'passive') {
    // 被動技能：每一級效果 +25%
    const k = 1 + 0.25 * lv(l, 'move');
    const p = base.move;
    const scale = (v?: number) => (v === undefined ? undefined : v * k);
    return { ...base, light, move: { ...p, speed: scale(p.speed), lowHpSpeed: scale(p.lowHpSpeed), regen: scale(p.regen), allyRegen: scale(p.allyRegen), guard: p.guard === undefined ? undefined : Math.min(0.6, p.guard * k) } };
  }
  return { ...base, light, move: { ...base.move, cooldown: base.move.cooldown * m.moveCooldown } };
}

/** 這個人現在可以拿的升級 */
export function candidates(l: Loadout): UpgradeId[] {
  const owned = (kind: UpgradeKind) => (Object.keys(l) as UpgradeId[]).filter((id) => UPGRADES[id].kind === kind && lv(l, id) > 0).length;
  const out: UpgradeId[] = [];
  for (const def of Object.values(UPGRADES)) {
    if (def.kind === 'once') continue;
    const have = lv(l, def.id);
    if (have >= def.levels.length) continue;
    if (have === 0 && def.kind === 'skill' && owned('skill') >= SLOTS.skill) continue;
    if (have === 0 && def.kind === 'passive' && owned('passive') >= SLOTS.passive) continue;
    out.push(def.id);
  }
  return out;
}

/** 抽三個不重複的選項；可以拿的不夠三個時，補上一次性的選項 */
export function rollOffer(l: Loadout, rand: () => number): UpgradeId[] {
  const pool = candidates(l);
  const picks: UpgradeId[] = [];
  while (picks.length < 3 && pool.length > 0) picks.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]!);
  for (const once of ['heal', 'charge'] as UpgradeId[]) if (picks.length < 3) picks.push(once);
  return picks;
}

export const isUpgradeId = (v: unknown): v is UpgradeId => typeof v === 'string' && v in UPGRADES;
