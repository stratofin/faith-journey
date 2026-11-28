import { useSyncExternalStore } from 'react';
import { getTouchSettings, subscribeTouchSettings, type TouchSettings } from './touchSettings';

/** 目前的手機操作設定；改了設定，圓盤與按鈕會跟著變 */
export const useTouchSettings = (): TouchSettings => useSyncExternalStore(subscribeTouchSettings, getTouchSettings);
