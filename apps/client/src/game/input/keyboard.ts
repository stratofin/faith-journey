// 鍵盤操作（電腦版）。掛在 window 上，不依賴 Phaser。
//
// 生存關卡的按鍵可以由玩家自己設定（見 bindings.ts），預設是：
//   W A S D 移動（方向鍵永遠也可以移動）
//   I  提燈：按住時朝「移動方向的反方向」照出一片寬三角形的光（邊退邊照）；
//      按著改變方向，光會跟著掃過去。方向的規則在 shared 的模擬裡，手機按住「燈」也完全一樣
//   O  盾牌衝刺
//   P  晨光：朝「前進的方向」放出一道弧形的光，可攻可守
// 舊版橫向序章固定使用：A D／方向鍵移動、空白鍵／W／↑ 跳躍、E 互動

import { getBindings } from './bindings';
import { input } from './InputState';

const JUMP = new Set(['Space', 'ArrowUp', 'KeyW']);

export function attachKeyboard(): () => void {
  const held = new Set<string>();
  const sync = () => {
    const b = getBindings();
    const has = (...keys: string[]) => keys.some((k) => held.has(k));
    input.keyX = (has(b.right, 'ArrowRight') ? 1 : 0) - (has(b.left, 'ArrowLeft') ? 1 : 0);
    input.keyY = (has(b.down, 'ArrowDown') ? 1 : 0) - (has(b.up, 'ArrowUp') ? 1 : 0);
    input.keyFiring = held.has(b.lantern);
  };
  const down = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement | null)?.tagName === 'INPUT') return;
    const b = getBindings();
    if (!e.repeat && JUMP.has(e.code)) input.press('jump');
    if (!e.repeat && e.code === 'KeyE') input.press('interact');
    if (!e.repeat && e.code === b.shield) input.press('dash');
    if (!e.repeat && e.code === b.burst) input.press('burst');
    // 空白鍵、方向鍵拿來操作時，不要讓網頁跟著捲動
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    held.add(e.code);
    sync();
  };
  const up = (e: KeyboardEvent) => {
    held.delete(e.code);
    sync();
  };
  // 視窗失去焦點時放開所有按鍵，避免角色一直走
  const blur = () => {
    held.clear();
    sync();
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', blur);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    window.removeEventListener('blur', blur);
    input.keyX = input.keyY = 0;
    input.keyFiring = false;
  };
}
