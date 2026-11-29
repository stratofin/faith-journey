// 連線用的精簡快照：數量多的東西（黑影、光點、暗球、尋路的光）改成一長串整數，
// 不用每一個都帶欄位名稱。滿畫面三百隻黑影時，一份快照從約 30 KB 降到約 6 KB。
// 只在網路上用；兩端拿到的都是原本的 ArenaSnapshot，畫面不需要知道有這一層。

import type { ArenaSnapshot, ShadowKind } from './types';

const KINDS: ShadowKind[] = ['fear', 'rumor', 'apathy', 'grasp', 'anxiety', 'rumination', 'loneliness', 'billow'];
const KIND_INDEX: Record<ShadowKind, number> = { fear: 0, rumor: 1, apathy: 2, grasp: 3, anxiety: 4, rumination: 5, loneliness: 6, billow: 7 };

export interface PackedSnapshot extends Omit<ArenaSnapshot, 'shadows' | 'motes' | 'bolts' | 'shots'> {
  /** 版本：之後改格式時用來分辨 */
  pv: 1;
  /** 黑影：每隻 4 個整數 [id, 種類＋狀態, x, y]；種類在低三位，hit = 8、stun = 16、cling = 32 */
  sh: number[];
  /** 光點：每顆 4 個整數 [id, x, y, 值] */
  mo: number[];
  /** 尋路的光：每道 4 個整數 [id, x, y, 角度 × 100] */
  bo: number[];
  /** 暗球：每顆 3 個整數 [id, x, y] */
  dk: number[];
}

export function packSnapshot(s: ArenaSnapshot): PackedSnapshot {
  const { shadows, motes, bolts, shots, ...rest } = s;
  const sh: number[] = [];
  for (const d of shadows) sh.push(d.id, KIND_INDEX[d.kind] | (d.hit ? 8 : 0) | (d.stun ? 16 : 0) | (d.cling ? 32 : 0), Math.round(d.x), Math.round(d.y));
  const mo: number[] = [];
  for (const m of motes) mo.push(m.id, Math.round(m.x), Math.round(m.y), m.v);
  const bo: number[] = [];
  for (const b of bolts) bo.push(b.id, Math.round(b.x), Math.round(b.y), Math.round(b.angle * 100));
  const dk: number[] = [];
  for (const d of shots) dk.push(d.id, Math.round(d.x), Math.round(d.y));
  return { ...rest, pv: 1, sh, mo, bo, dk };
}

export const isPackedSnapshot = (v: unknown): v is PackedSnapshot => !!v && typeof v === 'object' && (v as { pv?: unknown }).pv === 1;

export function unpackSnapshot(p: PackedSnapshot): ArenaSnapshot {
  const { pv: _pv, sh, mo, bo, dk, ...rest } = p;
  const shadows: ArenaSnapshot['shadows'] = [];
  for (let i = 0; i + 3 < sh.length; i += 4) {
    const f = sh[i + 1]!;
    shadows.push({ id: sh[i]!, kind: KINDS[f & 7]!, x: sh[i + 2]!, y: sh[i + 3]!, hit: (f & 8) !== 0, stun: (f & 16) !== 0, ...(f & 32 ? { cling: true } : {}) });
  }
  const motes: ArenaSnapshot['motes'] = [];
  for (let i = 0; i + 3 < mo.length; i += 4) motes.push({ id: mo[i]!, x: mo[i + 1]!, y: mo[i + 2]!, v: mo[i + 3]! });
  const bolts: ArenaSnapshot['bolts'] = [];
  for (let i = 0; i + 3 < bo.length; i += 4) bolts.push({ id: bo[i]!, x: bo[i + 1]!, y: bo[i + 2]!, angle: bo[i + 3]! / 100 });
  const shots: ArenaSnapshot['shots'] = [];
  for (let i = 0; i + 2 < dk.length; i += 3) shots.push({ id: dk[i]!, x: dk[i + 1]!, y: dk[i + 2]!, kind: 'dark' });
  return { ...rest, shadows, motes, bolts, shots };
}
