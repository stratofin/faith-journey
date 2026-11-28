// 音效：全部即時合成。每個音效都是一個小函式，在 t 這個時間點發出聲音。
// 原則：溫和、不刺耳。受傷是悶悶的一聲，不用尖銳或嚇人的聲音；黑影散去是輕快的叮。

import { bell, hz, noise, pad, pluck, type Ctx } from './instruments';

type Play = (ctx: Ctx, out: AudioNode, t: number, v: number) => void;

function tone(ctx: Ctx, out: AudioNode, t: number, type: OscillatorType, f0: number, f1: number, dur: number, peak: number) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.01, dur / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
}

/** 一段濾過的噪音：風聲、衝刺、擋下石頭 */
function whoosh(ctx: Ctx, out: AudioNode, t: number, type: BiquadFilterType, f0: number, f1: number, dur: number, peak: number, q = 1) {
  const n = ctx.createBufferSource();
  n.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(out);
  n.start(t, Math.random());
  n.stop(t + dur + 0.05);
}

const PENTA = [74, 76, 78, 81, 83, 86]; // D 大調五聲音階：散去時隨機挑一個，聽起來像在彈一段旋律

export const SFX = {
  /** 提燈照出一片光：很輕的亮晶晶 */
  lantern: (ctx, out, t, v) => {
    tone(ctx, out, t, 'sine', 1320, 1500, 0.18, 0.04 * v);
    tone(ctx, out, t + 0.03, 'sine', 1980, 2100, 0.14, 0.015 * v);
  },
  /** 黑影散去：輕快的叮 */
  dispel: (ctx, out, t, v) => {
    const m = PENTA[Math.floor(Math.random() * PENTA.length)]!;
    bell(ctx, out, t, m, 0.25, 0.7 * v);
    tone(ctx, out, t, 'sine', hz(m) * 0.75, hz(m), 0.12, 0.05 * v);
  },
  /** 受傷：悶悶的一聲 */
  hurt: (ctx, out, t, v) => {
    tone(ctx, out, t, 'sine', 170, 70, 0.22, 0.35 * v);
    whoosh(ctx, out, t, 'lowpass', 900, 200, 0.18, 0.12 * v);
  },
  /** 倒下：三個往下的音 */
  down: (ctx, out, t, v) => {
    [69, 65, 62].forEach((m, i) => pluck(ctx, out, t + i * 0.16, m, 0.4, 0.8 * v));
  },
  /** 被扶起來：往上的琶音 */
  revive: (ctx, out, t, v) => {
    [62, 66, 69, 74].forEach((m, i) => bell(ctx, out, t + i * 0.08, m + 12, 0.4, 0.6 * v));
  },
  /** 回到安全點 */
  respawn: (ctx, out, t, v) => {
    whoosh(ctx, out, t, 'bandpass', 300, 2400, 0.6, 0.12 * v, 2);
    bell(ctx, out, t + 0.3, 81, 0.6, 0.5 * v);
  },
  /** 晨光：一個明亮的大和弦慢慢湧上來 */
  burst: (ctx, out, t, v) => {
    whoosh(ctx, out, t, 'bandpass', 400, 5000, 0.7, 0.18 * v, 1.5);
    [62, 66, 69, 74, 78].forEach((m, i) => bell(ctx, out, t + 0.05 + i * 0.04, m + 12, 0.8, 0.55 * v));
    [50, 57, 62].forEach((m) => pad(ctx, out, t, m, 0.6, 1.4 * v));
  },
  /** 村民的拒絕：一圈往外推的風 */
  refuse: (ctx, out, t, v) => {
    whoosh(ctx, out, t, 'bandpass', 1800, 300, 0.4, 0.38 * v, 1);
    tone(ctx, out, t, 'sine', 220, 330, 0.25, 0.12 * v);
  },
  /** 敲鑼 */
  gong: (ctx, out, t, v) => {
    [
      [98, 0.22, 3.2],
      [164, 0.12, 2.6],
      [230, 0.08, 2],
      [347, 0.05, 1.4],
      [523, 0.03, 0.9],
    ].forEach(([f, a, d]) => tone(ctx, out, t, 'sine', f!, f! * 0.985, d!, a! * v));
    whoosh(ctx, out, t, 'lowpass', 2500, 300, 0.4, 0.1 * v);
  },
  /** 教師的解開：往上掃的亮光 */
  unravel: (ctx, out, t, v) => {
    whoosh(ctx, out, t, 'highpass', 800, 7000, 0.5, 0.1 * v);
    [74, 79, 83, 86].forEach((m, i) => bell(ctx, out, t + i * 0.05, m, 0.3, 0.45 * v));
  },
  /** 救出一位村民：溫暖的兩個音 */
  rescued: (ctx, out, t, v) => {
    bell(ctx, out, t, 74, 0.6, 0.7 * v);
    bell(ctx, out, t + 0.18, 81, 0.9, 0.7 * v);
  },
  /** 完成一個目標：三個往上的音 */
  objective: (ctx, out, t, v) => {
    [67, 71, 74].forEach((m, i) => pluck(ctx, out, t + i * 0.12, m, 0.4, 0.9 * v));
    bell(ctx, out, t + 0.36, 79, 1, 0.6 * v);
  },
  /** 落石砸在地上 */
  impact: (ctx, out, t, v) => {
    tone(ctx, out, t, 'sine', 120, 45, 0.3, 0.3 * v);
    whoosh(ctx, out, t, 'lowpass', 1200, 150, 0.35, 0.16 * v);
  },
  /** 撿到麵包 */
  pickup: (ctx, out, t, v) => {
    pluck(ctx, out, t, 72, 0.2, 0.8 * v);
    pluck(ctx, out, t + 0.09, 79, 0.3, 0.8 * v);
  },
  /** 撿到聖經：鐘聲加上一個慢慢湧上來的和弦 */
  scripture: (ctx, out, t, v) => {
    [74, 78, 81, 86].forEach((m, i) => bell(ctx, out, t + i * 0.09, m, 1.2, 0.6 * v));
    [50, 54, 57, 62].forEach((m) => pad(ctx, out, t, m, 2.2, 1.3 * v));
  },
  /** 隊友撿到聖經：一聲輕輕的鐘 */
  scriptureOther: (ctx, out, t, v) => {
    bell(ctx, out, t, 86, 0.8, 0.4 * v);
  },
  /** 信仰事件開始：時間停下來 */
  event: (ctx, out, t, v) => {
    bell(ctx, out, t, 69, 1.5, 0.6 * v);
    bell(ctx, out, t + 0.25, 76, 1.5, 0.4 * v);
  },
  /** 一關結束 */
  complete: (ctx, out, t, v) => {
    [62, 66, 69, 74, 78, 81].forEach((m, i) => bell(ctx, out, t + i * 0.1, m, 1.4, 0.55 * v));
    [50, 57, 62, 66].forEach((m) => pad(ctx, out, t + 0.3, m, 2.5, 1.2 * v));
  },
  /** 特別關卡的結尾：低沉、安靜的鐘聲 */
  completeSolemn: (ctx, out, t, v) => {
    bell(ctx, out, t, 50, 3, 0.8 * v);
    bell(ctx, out, t + 1.2, 57, 3, 0.5 * v);
  },
  /** 石頭砸中耶穌：鈍鈍的一聲 */
  stoneHit: (ctx, out, t, v) => {
    tone(ctx, out, t, 'triangle', 240, 110, 0.14, 0.3 * v);
    whoosh(ctx, out, t, 'lowpass', 1600, 400, 0.1, 0.1 * v);
  },
  /** 替他擋下石頭：喀的一聲 */
  block: (ctx, out, t, v) => {
    whoosh(ctx, out, t, 'highpass', 2500, 1800, 0.07, 0.38 * v);
    tone(ctx, out, t, 'square', 600, 300, 0.05, 0.04 * v);
  },
  /** 搬開一顆石頭 */
  lift: (ctx, out, t, v) => {
    pluck(ctx, out, t, 67, 0.15, 0.6 * v);
    pluck(ctx, out, t + 0.07, 74, 0.2, 0.6 * v);
  },
  /** 耶穌停下來：一聲低沉的鐘 */
  jesusStop: (ctx, out, t, v) => {
    bell(ctx, out, t, 45, 2.4, 0.8 * v);
  },
  /** 耶穌繼續走 */
  jesusGo: (ctx, out, t, v) => {
    bell(ctx, out, t, 62, 0.8, 0.5 * v);
    bell(ctx, out, t + 0.2, 69, 1, 0.5 * v);
  },
  /** 衝刺 */
  dash: (ctx, out, t, v) => {
    whoosh(ctx, out, t, 'bandpass', 600, 2400, 0.25, 0.32 * v, 1.2);
  },
  /** 快速訊號 */
  signal: (ctx, out, t, v) => {
    pluck(ctx, out, t, 79, 0.15, 0.7 * v);
    pluck(ctx, out, t + 0.08, 84, 0.2, 0.6 * v);
  },
  /** 撿到光點：很小的一聲亮晶晶（很多顆時會被節流） */
  light: (ctx, out, t, v) => {
    const m = PENTA[Math.floor(Math.random() * PENTA.length)]! + 12;
    tone(ctx, out, t, 'sine', hz(m), hz(m) * 1.01, 0.09, 0.025 * v);
  },
  /** 光點集滿、升一級：往上爬的鐘聲 */
  levelup: (ctx, out, t, v) => {
    [69, 74, 78, 81, 86].forEach((m, i) => bell(ctx, out, t + i * 0.07, m, 0.9, 0.55 * v));
    [57, 62, 66].forEach((m) => pad(ctx, out, t + 0.1, m, 1.4, 0.8 * v));
  },
  /** 選了一個升級 */
  upgrade: (ctx, out, t, v) => {
    pluck(ctx, out, t, 74, 0.3, 0.8 * v);
    pluck(ctx, out, t + 0.06, 78, 0.3, 0.7 * v);
    bell(ctx, out, t + 0.12, 86, 0.7, 0.45 * v);
  },
  /** 介面按鈕 */
  click: (ctx, out, t, v) => {
    tone(ctx, out, t, 'sine', 900, 700, 0.05, 0.05 * v);
  },
} satisfies Record<string, Play>;

export type SfxId = keyof typeof SFX;
