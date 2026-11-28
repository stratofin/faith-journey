// 樂器：全部用 Web Audio 即時合成（不需要音檔）。
// 每個樂器都是「在某個時間點、某個音高，彈一個音」的函式，可以接到即時的 AudioContext，
// 也可以接到 OfflineAudioContext（輸出試聽檔用）。

export type Ctx = BaseAudioContext;

/** MIDI 音高 → 頻率 */
export const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

const noiseCache = new WeakMap<Ctx, AudioBuffer>();
/** 兩秒的白噪音（沙鈴、風聲、腳步用） */
export function noise(ctx: Ctx): AudioBuffer {
  let b = noiseCache.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = b.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < d.length; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      d[i] = (seed / 0x7fffffff) * 2 - 1;
    }
    noiseCache.set(ctx, b);
  }
  return b;
}

/** 音量包絡：attack 秒內升到 peak，之後在 decay 秒內指數衰減 */
function env(ctx: Ctx, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  return g;
}

function osc(ctx: Ctx, type: OscillatorType, f: number, t: number, end: number, out: AudioNode, detune = 0) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.detune.value = detune;
  o.connect(out);
  o.start(t);
  o.stop(end);
  return o;
}

/** 撥弦（像木吉他、里拉琴）：三角波＋高八度的正弦，很快地衰減 */
export function pluck(ctx: Ctx, out: AudioNode, t: number, midi: number, dur: number, vel = 1) {
  const f = hz(midi);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(9000, f * 6), t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(400, f * 1.5), t + 0.4);
  const decay = Math.min(1.6, 0.35 + dur * 0.6);
  const g = env(ctx, t, 0.22 * vel, 0.004, decay);
  lp.connect(g).connect(out);
  osc(ctx, 'triangle', f, t, t + decay + 0.1, lp);
  const g2 = env(ctx, t, 0.06 * vel, 0.003, decay * 0.5);
  g2.connect(out);
  osc(ctx, 'sine', f * 2, t, t + decay, g2);
}

/** 柔和的長音（弦樂墊底）：三個微微走音的鋸齒波，經過低通濾波，慢慢進、慢慢出 */
export function pad(ctx: Ctx, out: AudioNode, t: number, midi: number, dur: number, vel = 1) {
  const f = hz(midi);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = Math.min(1800, 500 + f * 1.2);
  lp.Q.value = 0.3;
  const g = ctx.createGain();
  const peak = 0.045 * vel;
  const attack = Math.min(0.9, dur * 0.35);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, t + Math.max(attack, dur - 0.1));
  g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.9);
  lp.connect(g).connect(out);
  for (const d of [-7, 0, 7]) osc(ctx, 'sawtooth', f, t, t + dur + 1, lp, d);
}

/** 笛子：正弦＋一點三角波，帶一點顫音 */
export function flute(ctx: Ctx, out: AudioNode, t: number, midi: number, dur: number, vel = 1) {
  const f = hz(midi);
  const g = ctx.createGain();
  const peak = 0.11 * vel;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.06);
  g.gain.setValueAtTime(peak * 0.85, t + Math.max(0.08, dur - 0.08));
  g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.18);
  g.connect(out);
  const vib = ctx.createOscillator();
  const vibAmt = ctx.createGain();
  vib.frequency.value = 5.2;
  vibAmt.gain.setValueAtTime(0, t);
  vibAmt.gain.linearRampToValueAtTime(f * 0.006, t + Math.min(0.4, dur));
  vib.connect(vibAmt);
  const a = osc(ctx, 'sine', f, t, t + dur + 0.25, g);
  const b2 = ctx.createGain();
  b2.gain.value = 0.18;
  b2.connect(g);
  const b = osc(ctx, 'triangle', f, t, t + dur + 0.25, b2);
  vibAmt.connect(a.frequency);
  vibAmt.connect(b.frequency);
  vib.start(t);
  vib.stop(t + dur + 0.25);
  // 一點氣音
  const n = ctx.createBufferSource();
  n.buffer = noise(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = f * 2;
  bp.Q.value = 2;
  const ng = env(ctx, t, 0.012 * vel, 0.03, 0.15);
  n.connect(bp).connect(ng).connect(out);
  n.start(t, Math.random());
  n.stop(t + 0.3);
}

/** 鐘聲：幾個不成整數倍的正弦泛音 */
export function bell(ctx: Ctx, out: AudioNode, t: number, midi: number, dur: number, vel = 1) {
  const f = hz(midi);
  const len = Math.max(1.2, dur * 1.5);
  [
    [1, 0.12, len],
    [2, 0.05, len * 0.6],
    [2.76, 0.035, len * 0.45],
    [5.4, 0.018, len * 0.25],
  ].forEach(([r, a, d]) => {
    const g = env(ctx, t, a! * vel, 0.003, d!);
    g.connect(out);
    osc(ctx, 'sine', f * r!, t, t + d! + 0.05, g);
  });
}

/** 低音：正弦＋一點三角波 */
export function bass(ctx: Ctx, out: AudioNode, t: number, midi: number, dur: number, vel = 1) {
  const f = hz(midi);
  const g = ctx.createGain();
  const peak = 0.16 * vel;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.02);
  g.gain.exponentialRampToValueAtTime(peak * 0.5, t + Math.max(0.05, dur * 0.7));
  g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.08);
  g.connect(out);
  osc(ctx, 'sine', f, t, t + dur + 0.1, g);
  const g2 = ctx.createGain();
  g2.gain.value = 0.25;
  g2.connect(g);
  osc(ctx, 'triangle', f, t, t + dur + 0.1, g2);
}

/** 大提琴般的低音長音（特別關卡）：鋸齒波經過低通，慢慢起來 */
export function cello(ctx: Ctx, out: AudioNode, t: number, midi: number, dur: number, vel = 1) {
  const f = hz(midi);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = Math.min(1400, f * 4);
  const g = ctx.createGain();
  const peak = 0.07 * vel;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.25);
  g.gain.setValueAtTime(peak, t + Math.max(0.3, dur - 0.2));
  g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.5);
  lp.connect(g).connect(out);
  for (const d of [-4, 4]) osc(ctx, 'sawtooth', f, t, t + dur + 0.6, lp, d);
}

/** 沙鈴：一小段高頻噪音 */
export function shaker(ctx: Ctx, out: AudioNode, t: number, _midi: number, _dur: number, vel = 1) {
  const n = ctx.createBufferSource();
  n.buffer = noise(ctx);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 6500;
  const g = env(ctx, t, 0.05 * vel, 0.005, 0.07);
  n.connect(hp).connect(g).connect(out);
  n.start(t, Math.random() * 1.5);
  n.stop(t + 0.12);
}

/** 輕輕的鼓（像手鼓、也像腳步）：正弦的音高快速往下掉 */
export function drum(ctx: Ctx, out: AudioNode, t: number, _midi: number, _dur: number, vel = 1) {
  const g = env(ctx, t, 0.3 * vel, 0.004, 0.28);
  g.connect(out);
  const o = osc(ctx, 'sine', 110, t, t + 0.35, g);
  o.frequency.exponentialRampToValueAtTime(48, t + 0.25);
}

export const INSTRUMENTS = { pluck, pad, flute, bell, bass, cello, shaker, drum };
export type InstrumentId = keyof typeof INSTRUMENTS;
