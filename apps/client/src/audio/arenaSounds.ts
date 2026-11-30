// 遊戲畫面的聲音：依照快照決定背景音樂與緊張程度，依照事件播放音效。
// 只看「快照」與「事件」，所以單人、連線、投影旁觀都一樣。

import { SHADOWS, type ArenaEvent, type ArenaSnapshot, type StageDef } from '@faith/shared';
import { audio } from './engine';
import type { SfxId } from './sfx';
import type { SongId } from './songs';

/** 依照現在的狀態選背景音樂 */
export function songFor(snap: ArenaSnapshot): SongId {
  if (snap.phase === 'event') return 'listen';
  if (snap.phase === 'complete') return snap.outcome ? 'listen' : 'dawn';
  return snap.escort ? 'road' : 'field';
}

/** 每一格畫面：背景音樂、緊張程度、自己的提燈與衝刺 */
export class ArenaSounds {
  private wasFlash = false;
  private wasDash = false;

  /** mood：關卡的氣氛（下不下雨、夜有多暗） */
  constructor(
    private myId: string,
    private mood: StageDef['mood'] = undefined,
    /** 走完時用比較莊重的音效（往各各他的路）；其他關卡用一般的 */
    private solemn = false,
  ) {}

  /** 離開這一關：雨停 */
  stop() {
    audio.setRain(0);
  }

  frame(snap: ArenaSnapshot) {
    audio.setSong(songFor(snap));
    const me = snap.players.find((p) => p.id === this.myId);
    // 緊張：身邊的黑影越多越緊張；特別關卡再看耶穌身上的重擔
    let tension = 0;
    if (me && snap.phase === 'playing') {
      // 點陣版黑影很多：身邊 6 隻開始緊張、30 隻以上最緊張
      const near = snap.shadows.filter((s) => !s.cling && Math.hypot(s.x - me.x, s.y - me.y) < 420).length;
      tension = Math.min(1, Math.max(0, (near - 6) / 24));
    }
    if (snap.escort && snap.phase === 'playing') {
      const e = snap.escort;
      tension = Math.max(tension, e.stopped ? 1 : (e.load / e.stopAt) * 0.8);
    }
    audio.setIntensity(tension);
    // 雨夜：每完成一個目標雨小一些，走完時雨停（和畫面的夜色同一個規則）
    const m = this.mood;
    audio.setRain(m?.rain && snap.phase !== 'complete' ? 1 - (0.55 * snap.objective.index) / Math.max(1, snap.objective.total) : 0);
    if (me) {
      // 自動施放時光一直在放，提燈聲小一點，不要變成背景噪音
      if (me.flash && !this.wasFlash) audio.play('lantern', { gain: me.mode === 'manual' ? 1 : 0.5 });
      if (me.dashing && !this.wasDash) audio.play('dash');
      this.wasFlash = me.flash;
      this.wasDash = me.dashing;
    }
  }

  /** 事件 → 音效。離自己越遠越小聲，左右聲道跟著位置 */
  event(e: ArenaEvent, snap: ArenaSnapshot | null) {
    const me = snap?.players.find((p) => p.id === this.myId);
    const at = (x: number, y: number) => {
      if (!me) return {};
      const dx = x - me.x;
      const d = Math.hypot(dx, y - me.y);
      return { pan: Math.max(-0.8, Math.min(0.8, dx / 600)), gain: d < 400 ? 1 : Math.max(0.2, 1 - (d - 400) / 900) };
    };
    const mine = (id: string) => id === this.myId;
    const play = (id: SfxId, o: { pan?: number; gain?: number } = {}) => audio.play(id, o);
    switch (e.type) {
      case 'dispel':
        play('dispel', { ...at(e.x, e.y), gain: (at(e.x, e.y).gain ?? 1) * (SHADOWS[e.kind].radius > 20 ? 1.2 : 0.9) });
        break;
      case 'hurt':
        if (mine(e.id)) play('hurt');
        break;
      case 'down':
        play('down', { gain: mine(e.id) ? 1 : 0.6 });
        break;
      case 'revive':
        play('revive', { gain: mine(e.id) ? 1 : 0.7 });
        break;
      case 'respawn':
        play('respawn');
        break;
      case 'burst':
        play('burst', at(e.x, e.y));
        break;
      case 'refuse':
        play('refuse', at(e.x, e.y));
        break;
      case 'gong':
        play('gong');
        break;
      case 'unravel':
        play('unravel', at(e.x, e.y));
        break;
      case 'rescued':
        play('rescued');
        break;
      case 'objective':
        play('objective');
        break;
      case 'impact':
        play('impact', at(e.x, e.y));
        break;
      case 'pickup':
        if (mine(e.id)) play('pickup');
        break;
      case 'scripture':
        play(mine(e.id) ? 'scripture' : 'scriptureOther');
        break;
      case 'event':
        play('event');
        break;
      case 'complete':
        play(this.solemn ? 'completeSolemn' : 'complete');
        break;
      case 'stone-hit':
        play('stoneHit', at(e.x, e.y));
        break;
      case 'block':
        play('block', at(e.x, e.y));
        break;
      case 'lift':
        play('lift', at(e.x, e.y));
        break;
      case 'jesus-stop':
        play('jesusStop');
        break;
      case 'jesus-go':
        play('jesusGo');
        break;
      case 'signal':
        play('signal');
        break;
      case 'light':
        play('light', { gain: 0.8 });
        break;
      case 'levelup':
        play('levelup');
        break;
      case 'upgrade':
        if (mine(e.id)) play('upgrade');
        break;
    }
  }
}
