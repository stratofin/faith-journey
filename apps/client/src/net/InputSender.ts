// 把操作送給伺服器。刻意不放在 Phaser 的畫面更新裡：
// 畫面掉幀或分頁被瀏覽器降速時，操作仍然照固定節奏送出。

import { input } from '../game/input/InputState';
import type { RoomClient } from './RoomClient';

const SEND_INTERVAL_MS = 50;

export function startInputSender(client: RoomClient): () => void {
  let lastMoveX = 0;
  const timer = setInterval(() => {
    const moveX = Math.round(input.moveX * 100) / 100;
    const jump = input.consume('jump');
    input.consume('interact'); // 驗證場景沒有可互動的東西，先消耗掉
    if (!jump && moveX === lastMoveX) return; // 沒有變化就不送
    lastMoveX = moveX;
    client.sendInput({ moveX, jump });
  }, SEND_INTERVAL_MS);
  return () => clearInterval(timer);
}
