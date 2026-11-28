// 關卡資料。關卡是「資料」不是「程式」，新增地圖時只需要新增一份 LevelData。

import { BODY_H, type Rect } from './sim';
import type { CoopGateDef } from './coop';

export type InteractableKind =
  | 'npc'
  | 'investigate'
  | 'pickup'
  | 'deliver'
  | 'supply' // 分配隊伍物資
  | 'faithEvent' // 信仰事件
  | 'gathering'; // Ekklesia 聚集點

export interface InteractableDef {
  id: string;
  kind: InteractableKind;
  x: number; // 中心點 x
  y: number; // 腳底 y
  /** 對應內容資料（NPC id、線索 id、物品 id） */
  ref: string;
}

export interface LevelData {
  id: string;
  title: string;
  width: number;
  height: number;
  groundY: number;
  spawns: { x: number; y: number }[];
  solids: Rect[];
  interactables: InteractableDef[];
  coopGates: CoopGateDef[];
}

const GROUND_Y = 600;
const ground = (width: number): Rect => ({ x: 0, y: GROUND_Y, w: width, h: 200 });

/** 序章《信仰的起點》教學場景（單機，合作段落使用兩位明確標示的模擬夥伴） */
export const TUTORIAL_GATE_ID = 'tutorial-gate';

export const tutorialLevel: LevelData = {
  id: 'tutorial',
  title: '信仰的起點',
  width: 3900,
  height: 800,
  groundY: GROUND_Y,
  // 第 1 個是玩家；第 2、3 個是合作段落的模擬夥伴
  spawns: [
    { x: 120, y: GROUND_Y - BODY_H },
    { x: 2060, y: GROUND_Y - BODY_H },
    { x: 2120, y: GROUND_Y - BODY_H },
  ],
  solids: [
    ground(3900),
    // 需要跳躍才能越過的石階
    { x: 560, y: GROUND_Y - 60, w: 110, h: 60 },
  ],
  interactables: [
    { id: 'npc-welcome', kind: 'npc', x: 920, y: GROUND_Y, ref: 'christian-tutorial-01' },
    { id: 'board', kind: 'investigate', x: 1220, y: GROUND_Y, ref: 'clue-bread' },
    { id: 'bread', kind: 'pickup', x: 1520, y: GROUND_Y, ref: 'item-bread-basket' },
    { id: 'npc-need', kind: 'deliver', x: 1920, y: GROUND_Y, ref: 'christian-tutorial-02' },
    { id: 'npc-traveler', kind: 'supply', x: 2980, y: GROUND_Y, ref: 'supply-traveler' },
    { id: 'npc-weary', kind: 'faithEvent', x: 3280, y: GROUND_Y, ref: 'faith-event-overtime' },
    { id: 'npc-host', kind: 'gathering', x: 3600, y: GROUND_Y, ref: 'christian-tutorial-05' },
  ],
  coopGates: [
    {
      id: TUTORIAL_GATE_ID,
      plates: [
        { x: 2240, y: GROUND_Y - 8, w: 90, h: 8 },
        { x: 2420, y: GROUND_Y - 8, w: 90, h: 8 },
        { x: 2600, y: GROUND_Y - 8, w: 90, h: 8 },
      ],
      holdSeconds: 1.5,
      barrier: { x: 2760, y: GROUND_Y - 200, w: 40, h: 200 },
    },
  ],
};

/**
 * 三人合作驗證場景：三塊踏板要同時各站一人，橋閘才會開。
 * 這是系統驗證用的最小場景，不是第一章正式地圖（第一章於 Phase 2 製作）。
 */
export const coopSandboxLevel: LevelData = {
  id: 'coop-sandbox',
  title: '合作機關驗證場',
  width: 1600,
  height: 800,
  groundY: GROUND_Y,
  spawns: [
    { x: 80, y: GROUND_Y - BODY_H },
    { x: 140, y: GROUND_Y - BODY_H },
    { x: 200, y: GROUND_Y - BODY_H },
  ],
  solids: [ground(1600)],
  interactables: [],
  coopGates: [
    {
      id: 'bridge-gate',
      plates: [
        { x: 320, y: GROUND_Y - 8, w: 90, h: 8 },
        { x: 540, y: GROUND_Y - 8, w: 90, h: 8 },
        { x: 760, y: GROUND_Y - 8, w: 90, h: 8 },
      ],
      holdSeconds: 1.5,
      barrier: { x: 1000, y: GROUND_Y - 200, w: 40, h: 200 },
    },
  ],
};

export const LEVELS: Record<string, LevelData> = {
  [tutorialLevel.id]: tutorialLevel,
  [coopSandboxLevel.id]: coopSandboxLevel,
};
