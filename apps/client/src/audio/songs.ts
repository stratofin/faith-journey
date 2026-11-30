// 背景音樂：全部是這個遊戲原創的曲子，用簡單的記譜寫成資料，由 music.ts 依拍子排程播放。
//
// 記譜：用空白隔開，每一個是「音/拍數」。音名像 D5、F#4、Bb3；和弦用 + 連起來（D3+F#3+A3）；
// 休止符寫 -。拍數省略就是 1 拍。例："F#5/1.5 E5/0.5 D5 A4"。

import type { InstrumentId } from './instruments';
import { t } from '../i18n';

export type SongId = 'dawn' | 'field' | 'listen' | 'road';

export interface Note {
  /** 從這一圈開始算的第幾拍 */
  at: number;
  midi: number[];
  dur: number;
  vel: number;
}

export interface Track {
  inst: InstrumentId;
  /** 這一軌的音量 */
  gain: number;
  /** base：一直都在；tension：危險時（黑影很多、耶穌停下來）才淡入 */
  layer: 'base' | 'tension';
  notes: Note[];
}

export interface Song {
  id: SongId;
  title: string;
  bpm: number;
  /** 一圈幾拍（播完就從頭再來） */
  beats: number;
  tracks: Track[];
}

const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** 音名 → MIDI（C4 = 60） */
export function midiOf(name: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(t('看不懂的音名：{0}', { 0: name }));
  return 12 * (Number(m[3]) + 1) + NAMES[m[1]!]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

/** 把一行記譜換成音符；start 是從第幾拍開始 */
export function seq(text: string, start = 0, vel = 1): Note[] {
  const out: Note[] = [];
  let at = start;
  for (const tok of text.trim().split(/\s+/)) {
    const [what, d] = tok.split('/');
    const dur = d ? Number(d) : 1;
    if (what !== '-') out.push({ at, midi: what!.split('+').map(midiOf), dur, vel });
    at += dur;
  }
  return out;
}

/** 每一拍（或每半拍）重複同一個音型：分解和弦用 */
function arp(chords: string[], pattern: number[], step: number, beatsPerChord: number, vel = 0.8): Note[] {
  const out: Note[] = [];
  chords.forEach((c, i) => {
    const tones = c.split('+').map(midiOf);
    for (let k = 0; k < beatsPerChord / step; k++) {
      const idx = pattern[k % pattern.length]!;
      const midi = idx < tones.length ? tones[idx]! : tones[idx % tones.length]! + 12;
      out.push({ at: i * beatsPerChord + k * step, midi: [midi], dur: step, vel: vel * (k % 2 ? 0.75 : 1) });
    }
  });
  return out;
}

/** 每 every 拍打一下（沙鈴、鼓） */
function hits(beats: number, every: number, offset = 0, vel = 1): Note[] {
  const out: Note[] = [];
  for (let t = offset; t < beats; t += every) out.push({ at: t, midi: [60], dur: 0.1, vel });
  return out;
}

const chordsToPad = (chords: string[], beatsEach: number, vel = 1) => chords.map((c, i) => ({ at: i * beatsEach, midi: c.split('+').map(midiOf), dur: beatsEach, vel }));

// ── 晨光（標題、選角色、結算）：D 大調，溫暖、緩慢 ──
const DAWN_CHORDS = ['D3+F#3+A3', 'B2+D3+F#3', 'G2+B2+D3', 'A2+C#3+E3', 'D3+F#3+A3', 'B2+D3+F#3', 'G2+B2+D3', 'A2+C#3+E3'];
const dawn: Song = {
  id: 'dawn',
  title: t('晨光'),
  bpm: 76,
  beats: 32,
  tracks: [
    { inst: 'pad', gain: 1, layer: 'base', notes: chordsToPad(DAWN_CHORDS, 4) },
    { inst: 'pluck', gain: 0.55, layer: 'base', notes: arp(DAWN_CHORDS.map((c) => c.replace(/(\d)/g, (n) => String(Number(n) + 1))), [0, 1, 2, 1, 3, 2, 1, 2], 0.5, 4, 0.7) },
    { inst: 'bass', gain: 0.8, layer: 'base', notes: seq('D2/4 B1/4 G1/4 A1/4 D2/4 B1/4 G1/2 A1/2 D2/4') },
    {
      inst: 'flute',
      gain: 0.9,
      layer: 'base',
      notes: seq('F#5/1.5 E5/0.5 D5 A4  B4/1.5 C#5/0.5 D5/2  B4 D5 G5/1.5 F#5/0.5  E5/3 -  F#5/1.5 E5/0.5 D5 A4  B4/1.5 D5/0.5 F#5/2  G5 F#5 E5 C#5  D5/3 -', 0, 0.9),
    },
    { inst: 'bell', gain: 0.5, layer: 'base', notes: seq('D6/8 A5/8 D6/8 A5/8', 0, 0.6) },
  ],
};

// ── 田野（第一章）：G 大調，輕快的民謠；危險時加入低音的脈動 ──
const FIELD_CHORDS = ['G3+B3+D4', 'C3+E3+G3', 'G3+B3+D4', 'D3+F#3+A3', 'E3+G3+B3', 'C3+E3+G3', 'D3+F#3+A3', 'G3+B3+D4'];
const field: Song = {
  id: 'field',
  title: t('田野'),
  bpm: 96,
  beats: 32,
  tracks: [
    { inst: 'pad', gain: 0.6, layer: 'base', notes: chordsToPad(FIELD_CHORDS, 4, 0.8) },
    { inst: 'pluck', gain: 0.6, layer: 'base', notes: arp(FIELD_CHORDS, [0, 2, 1, 2, 0, 2, 1, 2], 0.5, 4, 0.75) },
    { inst: 'bass', gain: 0.8, layer: 'base', notes: seq('G2/2 D2/2 C2/2 G2/2 G2/2 D2/2 D2/2 A2/2 E2/2 B2/2 C2/2 G2/2 D2/2 A2/2 G2/4') },
    { inst: 'shaker', gain: 0.8, layer: 'base', notes: hits(32, 0.5, 0.5) },
    { inst: 'drum', gain: 0.45, layer: 'base', notes: hits(32, 2) },
    {
      inst: 'flute',
      gain: 0.85,
      layer: 'base',
      notes: seq('D5 B4/0.5 D5/0.5 E5 D5  E5 G5 E5 D5  B4 A4/0.5 B4/0.5 D5/2  A4/3 -  B4 D5 E5 G5  E5 D5/0.5 E5/0.5 G5 E5  D5 B4 A4 D5  G4/3 -', 0, 0.85),
    },
    // 危險：低音的八分音符脈動、更密的鼓
    { inst: 'bass', gain: 0.9, layer: 'tension', notes: arp(['G1+D2', 'C2+G2', 'G1+D2', 'D2+A2', 'E2+B2', 'C2+G2', 'D2+A2', 'G1+D2'], [0, 0, 1, 0], 0.5, 4, 0.8) },
    { inst: 'drum', gain: 0.5, layer: 'tension', notes: hits(32, 1, 1, 0.7) },
    { inst: 'cello', gain: 0.8, layer: 'tension', notes: seq('B3/8 C4/8 B3/8 D4/8', 0, 0.7) },
  ],
};

// ── 傾聽（信仰事件、特別關卡的結尾）：F 大調，只有長音與偶爾的鐘聲 ──
const LISTEN_CHORDS = ['F3+A3+C4', 'D3+F3+A3', 'Bb2+D3+F3', 'C3+E3+G3'];
const listen: Song = {
  id: 'listen',
  title: t('傾聽'),
  bpm: 60,
  beats: 16,
  tracks: [
    { inst: 'pad', gain: 1, layer: 'base', notes: chordsToPad(LISTEN_CHORDS, 4, 0.9) },
    { inst: 'bass', gain: 0.5, layer: 'base', notes: seq('F2/4 D2/4 Bb1/4 C2/4', 0, 0.7) },
    { inst: 'bell', gain: 0.55, layer: 'base', notes: seq('- C6/3 - A5/3 - F5/3 - G5/3', 0, 0.6) },
  ],
};

// ── 往各各他（特別關卡）：D 小調、3/4 拍，緩慢而莊重；耶穌停下來時加入更低的長音 ──
const road: Song = {
  id: 'road',
  title: t('往各各他'),
  bpm: 58,
  beats: 24,
  tracks: [
    { inst: 'pad', gain: 0.9, layer: 'base', notes: chordsToPad(['D3+F3+A3', 'Bb2+D3+F3', 'G2+Bb2+D3', 'A2+C#3+E3', 'D3+F3+A3', 'Bb2+D3+F3', 'G2+Bb2+D3', 'A2+C#3+E3'], 3, 0.85) },
    { inst: 'cello', gain: 1, layer: 'base', notes: seq('D2/3 Bb1/3 G1/3 A1/3 D2/3 Bb1/3 G1/3 A1/3', 0, 0.9) },
    { inst: 'flute', gain: 0.75, layer: 'base', notes: seq('A4/2 F4  G4/2 D4  E4 F4 G4  A4/3  D5/2 C5  Bb4/2 A4  G4 F4 E4  D4/3', 0, 0.75) },
    // 像腳步：每小節第一拍一聲輕鼓
    { inst: 'drum', gain: 0.35, layer: 'base', notes: hits(24, 3, 0, 0.8) },
    { inst: 'cello', gain: 0.9, layer: 'tension', notes: seq('D3/6 C#3/6 D3/6 E3/6', 0, 0.8) },
    { inst: 'bell', gain: 0.4, layer: 'tension', notes: seq('D4/6 D4/6 D4/6 C#4/6', 0, 0.6) },
  ],
};

export const SONGS: Record<SongId, Song> = { dawn, field, listen, road };
