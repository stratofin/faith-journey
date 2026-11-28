// 三人合作機關（純函式）。
// 規格 17-4：三人合作不能只是三個角色出現在畫面上。
// 這個機關要求「每一塊踏板上各有一位不同的玩家，並同時維持一段時間」才會開啟。

import type { Rect } from './sim';
import { overlaps } from './sim';

export interface CoopGateDef {
  id: string;
  /** 需要同時被踩住的踏板，數量即所需人數 */
  plates: Rect[];
  /** 需要連續維持的秒數 */
  holdSeconds: number;
  /** 開啟後會消失的障礙（例如斷橋缺口上的閘門） */
  barrier: Rect;
}

export interface CoopGateRuntime {
  held: number; // 已連續維持的秒數
  open: boolean;
  /** 每塊踏板目前是否有人 */
  occupied: boolean[];
}

export function createGateRuntime(def: CoopGateDef): CoopGateRuntime {
  return { held: 0, open: false, occupied: def.plates.map(() => false) };
}

/**
 * 判斷踏板是否能一對一分配給不同玩家。
 * 人數很少（≤3），用回溯法即可。
 */
function canAssign(plateToPlayers: number[][], plate = 0, used = new Set<number>()): boolean {
  if (plate === plateToPlayers.length) return true;
  for (const p of plateToPlayers[plate] ?? []) {
    if (used.has(p)) continue;
    used.add(p);
    if (canAssign(plateToPlayers, plate + 1, used)) return true;
    used.delete(p);
  }
  return false;
}

export function stepCoopGate(
  def: CoopGateDef,
  rt: CoopGateRuntime,
  playerRects: readonly Rect[],
  dt: number,
): CoopGateRuntime {
  if (rt.open) return rt; // 開啟後維持開啟
  const plateToPlayers = def.plates.map((plate) =>
    playerRects.map((r, i) => (overlaps(r, plate) ? i : -1)).filter((i) => i >= 0),
  );
  rt.occupied = plateToPlayers.map((list) => list.length > 0);
  if (canAssign(plateToPlayers)) {
    rt.held += dt;
    if (rt.held >= def.holdSeconds) rt.open = true;
  } else {
    rt.held = 0; // 有人離開就重新計時
  }
  return rt;
}
