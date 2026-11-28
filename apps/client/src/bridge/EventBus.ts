// Phaser（遊戲畫面）與 React（介面）之間唯一的溝通管道。
// 兩邊不直接互相引用，只透過這裡定義好的事件交換資料。

import type { SourcedText } from '@faith/shared';

export interface DialogPayload {
  id: string;
  speaker: string;
  lines: SourcedText[];
}

export interface TutorialHudPayload {
  stepIndex: number;
  total: number;
  teaches: string;
  objective: string;
  /** 下一步尚未實作時為 true：原型到此為止 */
  reachedPrototypeEnd: boolean;
  completed: boolean;
}

/** 需要玩家回應的面板。開啟與關閉都由場景發起，場景在面板開著時會暫停角色。 */
export type PanelPayload =
  | { id: string; kind: 'choice'; speaker: string; prompt: string; options: { id: string; label: string }[] }
  | { id: string; kind: 'objective'; items: { text: string; done: boolean }[] }
  | { id: string; kind: 'skills' }
  | { id: string; kind: 'resetRule' }
  | { id: string; kind: 'complete' };

export interface BusEvents {
  'hud:tutorial': TutorialHudPayload;
  'hud:carrying': { item: string | null };
  'hud:supplies': { bread: number };
  'dialog:open': DialogPayload;
  'dialog:advance': undefined;
  'dialog:closed': { id: string };
  /** 介面按鈕請求開啟面板（任務、技能） */
  'panel:request': { kind: 'objective' | 'skills' };
  'panel:open': PanelPayload;
  'panel:closed': { id: string; result?: string };
}

type Handler<T> = (payload: T) => void;

class EventBus {
  private handlers = new Map<keyof BusEvents, Set<Handler<any>>>();

  on<K extends keyof BusEvents>(type: K, handler: Handler<BusEvents[K]>): () => void {
    let set = this.handlers.get(type);
    if (!set) this.handlers.set(type, (set = new Set()));
    set.add(handler);
    return () => set.delete(handler);
  }

  emit<K extends keyof BusEvents>(type: K, ...payload: BusEvents[K] extends undefined ? [] : [BusEvents[K]]): void {
    this.handlers.get(type)?.forEach((h) => h(payload[0]));
  }
}

export const bus = new EventBus();
