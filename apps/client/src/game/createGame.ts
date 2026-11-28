import Phaser from 'phaser';
import { PALETTE } from '@faith/shared';
import { ArenaScene } from '../arena/ArenaScene';
import { PixelArenaScene } from '../arena/pixel/PixelArenaScene';
import { OnlineScene } from './scenes/OnlineScene';
import { TutorialScene } from './scenes/TutorialScene';

/** 生存關卡預設用點陣畫面；網址加 ?render=paper 可以切回舊的手繪畫面比對（過渡期用） */
const usePaper = () => new URLSearchParams(location.search).get('render') === 'paper';
const SCENES = { arena: ArenaScene, tutorial: TutorialScene, online: OnlineScene };

/** 畫布的實際像素倍率。手機螢幕多半是 2–3 倍，超過 2 倍對這種畫風差異不大，但會明顯變慢。 */
const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 2);

/**
 * 建立 Phaser 遊戲並掛到指定的 DOM 元素上。
 * 畫布以裝置的實際像素繪製（再用 zoom 縮回版面大小），在高解析度手機上線條才不會糊。
 */
export function createGame(parent: HTMLElement, scene: keyof typeof SCENES): Phaser.Game {
  const ratio = pixelRatio();
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: PALETTE.sky,
    scale: {
      mode: Phaser.Scale.NONE,
      width: Math.round(parent.clientWidth * ratio),
      height: Math.round(parent.clientHeight * ratio),
      zoom: 1 / ratio,
    },
    // 觸控操作由 React 介面層處理，Phaser 只需要鍵盤
    input: { keyboard: true, mouse: false, touch: false },
    scene: [scene === 'arena' && !usePaper() ? PixelArenaScene : SCENES[scene]],
  });

  const resize = () => game.scale.resize(Math.round(parent.clientWidth * ratio), Math.round(parent.clientHeight * ratio));
  window.addEventListener('resize', resize);
  game.events.once(Phaser.Core.Events.DESTROY, () => window.removeEventListener('resize', resize));
  // 偵錯（網址加 ?debug）：讓自動測試讀得到鏡頭等狀態
  if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __game?: Phaser.Game }).__game = game;
  return game;
}
