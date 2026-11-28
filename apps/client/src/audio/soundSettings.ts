// 聲音設定：音樂音量、音效音量、全部靜音。存在這台裝置的瀏覽器裡。

export interface SoundSettings {
  music: number;
  sfx: number;
  muted: boolean;
}

export const DEFAULT_SOUND: SoundSettings = { music: 0.6, sfx: 0.8, muted: false };
const KEY = 'faith-journey.sound.v1';

const clamp01 = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);

function load(): SoundSettings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<SoundSettings> | null;
    if (s && typeof s === 'object') return { music: clamp01(s.music, DEFAULT_SOUND.music), sfx: clamp01(s.sfx, DEFAULT_SOUND.sfx), muted: s.muted === true };
  } catch {
    // 讀不到就用預設
  }
  return { ...DEFAULT_SOUND };
}

let current = load();
const listeners = new Set<() => void>();

export const getSoundSettings = () => current;
export function subscribeSound(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function setSoundSettings(patch: Partial<SoundSettings>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // 存不了也沒關係
  }
  listeners.forEach((f) => f());
}
export const resetSoundSettings = () => setSoundSettings({ ...DEFAULT_SOUND });
