// 操作模式：輔助（技能一、二自動，技能三自己按）或全自動（只控制移動）。
// 存在這台裝置的瀏覽器裡；遊戲中在 ⚙ 設定裡可以隨時切換，下一步就生效。
// 規則在 shared 的 autocast.ts，由模擬（連線時是伺服器）判斷，手機與電腦一樣。

import { useSyncExternalStore } from 'react';
import { DEFAULT_CONTROL_MODE, type ControlMode } from '@faith/shared';
import { t } from '../../i18n';

const STORAGE_KEY = 'faith-journey.control-mode.v1';
const subs = new Set<() => void>();

function read(): ControlMode {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'assist' || v === 'auto' ? v : DEFAULT_CONTROL_MODE;
  } catch {
    return DEFAULT_CONTROL_MODE;
  }
}

let current: ControlMode = read();

export const getControlMode = () => current;

export function setControlMode(mode: ControlMode) {
  if (mode === current || mode === 'manual') return;
  current = mode;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // 無痕模式等情況存不了：這一次仍然有效
  }
  subs.forEach((cb) => cb());
}

export function subscribeControlMode(cb: () => void) {
  subs.add(cb);
  return () => subs.delete(cb);
}

export const useControlMode = (): ControlMode => useSyncExternalStore(subscribeControlMode, getControlMode);

export const CONTROL_MODE_TEXT: Record<'assist' | 'auto', { label: string; hint: string }> = {
  assist: { label: t('輔助'), hint: t('光與技能二自動放，晨光（技能三）集滿後自己按') },
  auto: { label: t('全自動'), hint: t('只控制移動，三個技能都自動放') },
};
