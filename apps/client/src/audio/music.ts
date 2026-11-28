// 背景音樂的排程：每 50 毫秒看一下，把接下來 0.3 秒內要響的音排進 Web Audio 的時間軸。
// 這樣即使畫面卡一下，音樂的拍子也不會亂。

import { INSTRUMENTS, type Ctx } from './instruments';
import type { Song } from './songs';

const LOOKAHEAD = 0.3;

/** 一首正在播的歌：自己的音量（淡入淡出）與「危險」層的音量 */
export class SongPlayer {
  readonly out: GainNode;
  private tension: GainNode;
  private base: GainNode;
  private startAt: number;
  /** 下一個要排的位置（拍） */
  private cursor = 0;
  private stopped = false;

  constructor(
    private ctx: Ctx,
    readonly song: Song,
    dest: AudioNode,
    fadeIn = 1.2,
  ) {
    this.out = ctx.createGain();
    this.out.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.out.gain.linearRampToValueAtTime(1, ctx.currentTime + fadeIn);
    this.out.connect(dest);
    this.base = ctx.createGain();
    this.base.connect(this.out);
    this.tension = ctx.createGain();
    this.tension.gain.value = 0;
    this.tension.connect(this.out);
    this.startAt = ctx.currentTime + 0.08;
  }

  private get spb() {
    return 60 / this.song.bpm;
  }

  /** 危險的程度 0～1：tension 層跟著淡入淡出 */
  setIntensity(v: number) {
    const t = this.ctx.currentTime;
    this.tension.gain.cancelScheduledValues(t);
    this.tension.gain.setTargetAtTime(Math.max(0, Math.min(1, v)), t, 0.6);
  }

  /** 把接下來要響的音排進去（until：排到哪個時間為止）。回傳這次排了幾個音 */
  schedule(until = this.ctx.currentTime + LOOKAHEAD): number {
    if (this.stopped) return 0;
    const { beats, tracks } = this.song;
    const spb = this.spb;
    let count = 0;
    const endBeat = (until - this.startAt) / spb;
    while (this.cursor < endBeat) {
      const from = this.cursor;
      const to = Math.min(endBeat, Math.floor(from / beats) * beats + beats);
      const loop = Math.floor(from / beats) * beats;
      for (const tr of tracks) {
        const bus = tr.layer === 'tension' ? this.tension : this.base;
        for (const n of tr.notes) {
          const at = loop + n.at;
          if (at < from || at >= to) continue;
          const t = this.startAt + at * spb;
          if (t < this.ctx.currentTime - 0.02) continue; // 已經來不及（例如分頁在背景）就跳過
          const g = this.ctx.createGain();
          g.gain.value = tr.gain;
          g.connect(bus);
          for (const m of n.midi) INSTRUMENTS[tr.inst](this.ctx, g, t, m, n.dur * spb, n.vel);
          count++;
        }
      }
      this.cursor = to;
    }
    return count;
  }

  /** 淡出後停下 */
  stop(fade = 1.2) {
    this.stopped = true;
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(Math.max(0.0001, this.out.gain.value), t);
    this.out.gain.linearRampToValueAtTime(0.0001, t + fade);
    setTimeout(() => this.out.disconnect(), (fade + 2) * 1000);
  }
}
