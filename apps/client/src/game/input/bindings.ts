import { t } from '../../i18n';
// 電腦版的按鍵設定。玩家可以在遊戲裡的「操作設定」自己改，存在這台裝置的瀏覽器裡。
// 方向鍵（↑ ↓ ← →）永遠可以用來移動，不佔用設定。

export type BindAction = 'up' | 'left' | 'down' | 'right' | 'lantern' | 'shield' | 'burst';

export const BIND_ACTIONS: { id: BindAction; label: string; hint: string }[] = [
  { id: 'up', label: t('往上'), hint: t('移動') },
  { id: 'left', label: t('往左'), hint: t('移動') },
  { id: 'down', label: t('往下'), hint: t('移動') },
  { id: 'right', label: t('往右'), hint: t('移動') },
  { id: 'lantern', label: t('技能一'), hint: t('按住。提燈、拒絕、講解、牧杖（依角色）') },
  { id: 'shield', label: t('技能二'), hint: t('按一下。衝刺或佈置（依角色）') },
  { id: 'burst', label: t('技能三'), hint: t('集滿後按。晨光等大招（依角色）') },
];

export type Bindings = Record<BindAction, string>;

export const DEFAULT_BINDINGS: Bindings = {
  up: 'KeyW',
  left: 'KeyA',
  down: 'KeyS',
  right: 'KeyD',
  lantern: 'KeyI',
  shield: 'KeyO',
  burst: 'KeyP',
};

/** 不能拿來設定的按鍵：方向鍵已經固定是移動；Esc 用來取消；其餘是瀏覽器或系統在用的 */
const RESERVED = new Set(['Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'MetaLeft', 'MetaRight', 'ContextMenu', 'F5', 'F11', 'F12']);
export const isBindable = (code: string) => code !== '' && !RESERVED.has(code);

const STORAGE_KEY = 'faith-journey.keys.v1';

function load(): Bindings {
  const out = { ...DEFAULT_BINDINGS };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<Bindings> | null;
    if (saved && typeof saved === 'object') {
      for (const { id } of BIND_ACTIONS) {
        const code = saved[id];
        if (typeof code === 'string' && isBindable(code)) out[id] = code;
      }
      // 存檔裡如果有兩個動作用到同一個鍵，就整份放棄，回到預設
      if (new Set(Object.values(out)).size !== BIND_ACTIONS.length) return { ...DEFAULT_BINDINGS };
    }
  } catch {
    // 讀不到（無痕模式、被停用）就用預設
  }
  return out;
}

let current: Bindings = load();
const listeners = new Set<() => void>();

function commit(next: Bindings) {
  current = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 存不了也沒關係：這一次遊玩仍然有效
  }
  listeners.forEach((fn) => fn());
}

export const getBindings = (): Bindings => current;

/** 給 React 的 useSyncExternalStore 用 */
export function subscribeBindings(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * 把一個動作改成新的按鍵。如果那個鍵已經被別的動作用了，兩個動作互換，不會出現一鍵兩用。
 * 回傳被換走的動作（沒有就是 null）。
 */
export function setBinding(action: BindAction, code: string): BindAction | null {
  if (!isBindable(code) || current[action] === code) return null;
  const next = { ...current };
  const other = BIND_ACTIONS.find((a) => a.id !== action && current[a.id] === code)?.id ?? null;
  if (other) next[other] = current[action];
  next[action] = code;
  commit(next);
  return other;
}

export const resetBindings = () => commit({ ...DEFAULT_BINDINGS });

const NAMES: Record<string, string> = {
  Space: t('空白'),
  Enter: 'Enter',
  ShiftLeft: t('左Shift'),
  ShiftRight: t('右Shift'),
  ControlLeft: t('左Ctrl'),
  ControlRight: t('右Ctrl'),
  AltLeft: t('左Alt'),
  AltRight: t('右Alt'),
  Backspace: t('←刪'),
  CapsLock: 'Caps',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
};

/** 按鍵在畫面上顯示的名字 */
export function keyLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return t('數字鍵{0}', { 0: code.slice(6) });
  return NAMES[code] ?? code;
}
