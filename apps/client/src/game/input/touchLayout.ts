// 手機・平板的畫面配置：方向圓盤與大絕招按鈕要不要一直顯示在畫面上。
// 預設兩個都隱藏，讓遊戲畫面乾淨、寬一點：
// - 方向：手指在畫面偏左的任何地方按下，那裡就出現一個半透明的圓盤，放開就消失。
// - 大絕招：角色頭上出現「!」時，點畫面任何一個地方（控制方向的那根手指以外）就放出去。
// 存在這台裝置的瀏覽器裡。

import { useSyncExternalStore } from 'react';

export type StickLayout = 'float' | 'fixed';
export type BurstLayout = 'tap' | 'button';
export interface TouchLayout {
  stick: StickLayout;
  burst: BurstLayout;
}

export const DEFAULT_LAYOUT: TouchLayout = { stick: 'float', burst: 'tap' };
const KEY = 'faith-journey.touch-layout.v1';

function load(): TouchLayout {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<TouchLayout> | null;
    return {
      stick: s?.stick === 'fixed' ? 'fixed' : 'float',
      burst: s?.burst === 'button' ? 'button' : 'tap',
    };
  } catch {
    return { ...DEFAULT_LAYOUT };
  }
}

let current = load();
const listeners = new Set<() => void>();

export const getTouchLayout = () => current;
export function setTouchLayout(next: Partial<TouchLayout>) {
  current = { ...current, ...next };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // 存不了也沒關係
  }
  listeners.forEach((fn) => fn());
}
export const resetTouchLayout = () => setTouchLayout({ ...DEFAULT_LAYOUT });
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const useTouchLayout = (): TouchLayout => useSyncExternalStore(subscribe, getTouchLayout);

/** 主要用手指操作的裝置（手機、平板） */
export const isTouchDevice = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
