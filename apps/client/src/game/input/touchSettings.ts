// 手機・平板的操作設定：圓盤的靈敏度、起步距離，圓盤與按鈕的大小。
// 存在這台裝置的瀏覽器裡。遊戲裡的圓盤與設定畫面的測試圓盤用同一套換算（stickOutput），
// 所以測試時的手感就是遊戲裡的手感。

export interface TouchSettings {
  /** 靈敏度 0～1：越高，推越短就到全速 */
  sensitivity: number;
  /** 起步距離 0～1：推出中心多遠才開始走（相對於可推動的範圍）。太小容易誤觸，太大要推比較遠 */
  deadZone: number;
  /** 圓盤大小（倍率） */
  stickSize: number;
  /** 右側按鈕大小（倍率） */
  buttonSize: number;
}

export const DEFAULT_TOUCH: TouchSettings = { sensitivity: 0.5, deadZone: 0.14, stickSize: 1, buttonSize: 1 };

/** 每一項可以調的範圍 */
export const TOUCH_LIMITS: Record<keyof TouchSettings, { min: number; max: number; step: number }> = {
  sensitivity: { min: 0, max: 1, step: 0.05 },
  deadZone: { min: 0.04, max: 0.3, step: 0.01 },
  stickSize: { min: 0.8, max: 1.4, step: 0.05 },
  buttonSize: { min: 0.8, max: 1.4, step: 0.05 },
};

/** 靈敏度換成「推到可推動範圍的幾成就是全速」：靈敏度 0 要推到九成，1 只要三成 */
export const fullSpeedAt = (s: TouchSettings) => 0.9 - 0.6 * s.sensitivity;

/** 一推出起步距離時的最低速度（太慢會像沒反應） */
const MIN_SPEED = 0.4;

/**
 * 手指（或滑鼠）離圓盤中心的位移 → 移動方向與速度。
 * dx、dy 是位移（像素），radius 是圓鈕可推動的半徑（像素）。回傳的 x、y 長度就是速度（0～1）。
 */
export function stickOutput(dx: number, dy: number, radius: number, s: TouchSettings): { x: number; y: number; push: number; speed: number } {
  const m = Math.min(1, Math.hypot(dx, dy) / radius);
  const full = Math.max(s.deadZone + 0.05, fullSpeedAt(s));
  const speed = m < s.deadZone ? 0 : Math.min(1, Math.max(MIN_SPEED, MIN_SPEED + ((1 - MIN_SPEED) * (m - s.deadZone)) / (full - s.deadZone)));
  const l = Math.hypot(dx, dy) || 1;
  return { x: speed ? (dx / l) * speed : 0, y: speed ? (dy / l) * speed : 0, push: m, speed };
}

const STORAGE_KEY = 'faith-journey.touch.v1';

const clampTo = (k: keyof TouchSettings, v: unknown) => {
  const { min, max } = TOUCH_LIMITS[k];
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : DEFAULT_TOUCH[k];
};

function load(): TouchSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<TouchSettings> | null;
    if (saved && typeof saved === 'object') {
      return {
        sensitivity: clampTo('sensitivity', saved.sensitivity),
        deadZone: clampTo('deadZone', saved.deadZone),
        stickSize: clampTo('stickSize', saved.stickSize),
        buttonSize: clampTo('buttonSize', saved.buttonSize),
      };
    }
  } catch {
    // 讀不到（無痕模式、被停用）就用預設
  }
  return { ...DEFAULT_TOUCH };
}

let current: TouchSettings = load();
const listeners = new Set<() => void>();

/** 把大小套到整個頁面（CSS 變數），遊戲畫面、測試區都跟著變 */
function applySizes() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement.style;
  root.setProperty('--joy-scale', String(current.stickSize));
  root.setProperty('--btn-scale', String(current.buttonSize));
}
applySizes();

function commit(next: TouchSettings) {
  current = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 存不了也沒關係：這一次遊玩仍然有效
  }
  applySizes();
  listeners.forEach((fn) => fn());
}

export const getTouchSettings = (): TouchSettings => current;

export function subscribeTouchSettings(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setTouchSetting<K extends keyof TouchSettings>(key: K, value: number) {
  commit({ ...current, [key]: clampTo(key, value) });
}

export const resetTouchSettings = () => commit({ ...DEFAULT_TOUCH });

/** 圓鈕可推動的半徑（像素），跟著圓盤大小變 */
export const stickRadius = (s: TouchSettings) => 52 * s.stickSize;
