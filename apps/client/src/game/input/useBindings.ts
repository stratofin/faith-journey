import { useSyncExternalStore } from 'react';
import { getBindings, subscribeBindings, type Bindings } from './bindings';

/** 目前的按鍵設定；玩家改了設定，畫面上的按鍵提示會跟著變 */
export const useBindings = (): Bindings => useSyncExternalStore(subscribeBindings, getBindings);
