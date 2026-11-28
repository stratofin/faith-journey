// 聲音引擎：一個 AudioContext，分成音樂與音效兩條音量，最後經過一個壓縮器（避免爆音）。
//
// 瀏覽器規定要等玩家第一次點擊或按鍵之後才能出聲（手機尤其嚴格），
// 所以在那之前先記住「要播哪首歌」，解鎖的那一刻才開始。
// 分頁切到背景時暫停聲音，回來再繼續。

import { SongPlayer } from './music';
import { SFX, type SfxId } from './sfx';
import { noise } from './instruments';
import { SONGS, type SongId } from './songs';
import { getSoundSettings, subscribeSound } from './soundSettings';

/** 同一個音效在這段時間內只響一次（很多黑影同時散去時不會疊成一團） */
const THROTTLE: Partial<Record<SfxId, number>> = { light: 0.07, levelup: 0.4, dispel: 0.06, lantern: 0.12, stoneHit: 0.08, block: 0.06, lift: 0.1, click: 0.04 };

class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private player: SongPlayer | null = null;
  private wanted: SongId | null = null;
  private intensity = 0;
  private last = new Map<SfxId, number>();
  private timer: ReturnType<typeof setInterval> | null = null;
  /** 環境音：雨聲（0～1） */
  private rain = 0;
  private rainGain: GainNode | null = null;
  /** 測試用：播了哪些音效、排了多少音 */
  readonly log: { sfx: SfxId[]; notes: number } = { sfx: [], notes: 0 };

  constructor() {
    subscribeSound(() => this.applyVolumes());
    if (typeof window === 'undefined') return;
    const unlock = () => {
      this.unlock();
      if (this.ctx?.state === 'running') {
        window.removeEventListener('pointerdown', unlock, true);
        window.removeEventListener('keydown', unlock, true);
        window.removeEventListener('touchend', unlock, true);
      }
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    window.addEventListener('touchend', unlock, true);
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else void this.ctx.resume();
    });
  }

  get song(): SongId | null {
    return this.wanted;
  }

  get running(): boolean {
    return this.ctx?.state === 'running';
  }

  /** 第一次點擊或按鍵：建立聲音、開始播放等著的歌 */
  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC({ latencyHint: 'interactive' });
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 12;
      comp.ratio.value = 4;
      this.master = this.ctx.createGain();
      this.master.connect(comp).connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.musicBus.connect(this.master);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.connect(this.master);
      this.applyVolumes();
      this.timer = setInterval(() => this.tick(), 50);
      this.startRain();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (this.wanted && !this.player) this.startSong(this.wanted);
  }

  private applyVolumes() {
    if (!this.ctx) return;
    const s = getSoundSettings();
    const t = this.ctx.currentTime;
    // 音量用平方：滑桿中間聽起來就是「一半」
    this.master.gain.setTargetAtTime(s.muted ? 0 : 1, t, 0.05);
    this.musicBus.gain.setTargetAtTime(s.music * s.music * 0.9, t, 0.1);
    this.sfxBus.gain.setTargetAtTime(s.sfx * s.sfx * 1.1, t, 0.05);
  }

  private tick() {
    if (this.player && this.running) this.log.notes += this.player.schedule();
  }

  private startSong(id: SongId) {
    if (!this.ctx) return;
    this.player?.stop();
    this.player = new SongPlayer(this.ctx, SONGS[id], this.musicBus);
    this.player.setIntensity(this.intensity);
    this.log.notes += this.player.schedule();
  }

  /** 換背景音樂（null = 停）。同一首就不重來 */
  setSong(id: SongId | null) {
    if (id === this.wanted) return;
    this.wanted = id;
    if (!this.ctx) return; // 還沒解鎖：解鎖時再開始
    if (!id) {
      this.player?.stop();
      this.player = null;
      return;
    }
    this.startSong(id);
  }

  /** 雨聲：兩層濾過的噪音（細雨的沙沙聲＋低低的雨幕），音量跟著 rain 走，跟音效同一條音量 */
  private startRain() {
    const ctx = this.ctx;
    if (!ctx || this.rainGain) return;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    this.rainGain.connect(this.sfxBus);
    const layer = (type: BiquadFilterType, freq: number, q: number, level: number) => {
      const src = ctx.createBufferSource();
      src.buffer = noise(ctx);
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = level;
      src.connect(f).connect(g).connect(this.rainGain!);
      src.start(0, Math.random());
    };
    layer('highpass', 3200, 0.5, 0.05); // 沙沙聲
    layer('lowpass', 700, 0.4, 0.09); // 雨幕
    this.applyRain();
  }

  private applyRain() {
    if (!this.ctx || !this.rainGain) return;
    this.rainGain.gain.setTargetAtTime(this.rain, this.ctx.currentTime, 0.8);
  }

  /** 雨下多大（0 = 停）。第一章是雨夜，越接近天亮雨越小 */
  setRain(v: number) {
    const q = Math.round(Math.max(0, Math.min(1, v)) * 20) / 20;
    if (q === this.rain) return;
    this.rain = q;
    this.applyRain();
  }

  /** 危險的程度 0～1（黑影很多、耶穌停下來）：音樂的緊張層跟著淡入 */
  setIntensity(v: number) {
    const q = Math.round(v * 10) / 10;
    if (q === this.intensity) return;
    this.intensity = q;
    this.player?.setIntensity(q);
  }

  /**
   * 播一個音效。pan：-1 左 ～ 1 右；gain：額外的音量（遠處的聲音小一點）。
   */
  play(id: SfxId, opts: { pan?: number; gain?: number; delay?: number } = {}) {
    if (!this.ctx || !this.running) return;
    const t = this.ctx.currentTime + (opts.delay ?? 0);
    const gap = THROTTLE[id];
    if (gap && t - (this.last.get(id) ?? -1) < gap) return;
    this.last.set(id, t);
    let out: AudioNode = this.sfxBus;
    if (opts.pan) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, opts.pan));
      p.connect(this.sfxBus);
      out = p;
    }
    SFX[id](this.ctx, out, t, opts.gain ?? 1);
    this.log.sfx.push(id);
    if (this.log.sfx.length > 200) this.log.sfx.splice(0, 100);
  }
}

export const audio = new AudioEngine();
if (typeof window !== 'undefined' && new URLSearchParams(location.search).has('debug')) (window as unknown as { __audio: AudioEngine }).__audio = audio;

/**
 * 測試與試聽檔用：把一首歌（或一串音效）離線算成聲音，回傳 16 位元立體聲 PCM 的 base64。
 * 只有網址帶 ?debug 時掛在 window 上。
 */
async function renderOffline(build: (ctx: OfflineAudioContext, out: AudioNode) => void, seconds: number): Promise<string> {
  const rate = 44100;
  const ctx = new OfflineAudioContext(2, rate * seconds, rate);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 12;
  comp.ratio.value = 4;
  comp.connect(ctx.destination);
  const gain = ctx.createGain();
  gain.gain.value = 0.85;
  gain.connect(comp);
  build(ctx, gain);
  const buf = await ctx.startRendering();
  const l = buf.getChannelData(0);
  const r = buf.getChannelData(1);
  const pcm = new Int16Array(l.length * 2);
  for (let i = 0; i < l.length; i++) {
    pcm[i * 2] = Math.max(-1, Math.min(1, l[i]!)) * 32767;
    pcm[i * 2 + 1] = Math.max(-1, Math.min(1, r[i]!)) * 32767;
  }
  const bytes = new Uint8Array(pcm.buffer);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

if (typeof window !== 'undefined' && new URLSearchParams(location.search).has('debug')) {
  const w = window as unknown as Record<string, unknown>;
  w.__renderSong = (id: SongId, seconds: number, tension = 0) =>
    renderOffline((ctx, out) => {
      const p = new SongPlayer(ctx, SONGS[id], out, 0.5);
      p.setIntensity(tension);
      p.schedule(seconds);
    }, seconds);
  w.__renderSfx = (ids: SfxId[], gap: number) =>
    renderOffline((ctx, out) => {
      ids.forEach((id, i) => SFX[id](ctx, out, 0.2 + i * gap, 1));
    }, Math.ceil(0.2 + ids.length * gap + 2));
}
