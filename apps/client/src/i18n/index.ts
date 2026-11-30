// 多語言。原文是繁體中文：程式裡的文字直接寫繁體中文，經過 t() 換成目前的語言。
// - 英文、韓文、日文：dict/<語言>.json，以繁體中文原文為鍵（找不到就顯示原文）。
// - 簡體中文：dict/zh-Hans.json，由 tools/i18n/build.mjs 用 OpenCC 從繁體自動轉換產生。
// - 經文：verses.json，以出處（例如「馬可福音 4:35」）為鍵，各語言用公版譯本（見 docs/I18N.md）。
// 語言只能在標題畫面切換（遊戲進行中畫面上的名牌不會跟著換）。

import { useSyncExternalStore } from 'react';
import type { SourcedText } from '@faith/shared';
import en from './dict/en.json';
import ko from './dict/ko.json';
import ja from './dict/ja.json';
import hans from './dict/zh-Hans.json';
import verses from './verses.json';

export type Lang = 'zh-Hant' | 'zh-Hans' | 'en' | 'ko' | 'ja';
export const LANGS: { id: Lang; label: string; short: string }[] = [
  { id: 'zh-Hant', label: '繁體中文', short: '繁' },
  { id: 'zh-Hans', label: '简体中文', short: '简' },
  { id: 'en', label: 'English', short: 'EN' },
  { id: 'ko', label: '한국어', short: '한' },
  { id: 'ja', label: '日本語', short: '日' },
];

const DICTS: Record<Lang, Record<string, string>> = { 'zh-Hant': {}, 'zh-Hans': hans, en, ko, ja };
const VERSES = verses as Record<string, Partial<Record<Lang, { text: string; reference: string }>>>;

const KEY = 'faith-journey.lang.v1';

/** 第一次打開：依瀏覽器的語言決定；之後用玩家自己選的 */
function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY) as Lang | null;
    if (saved && saved in DICTS) return saved;
  } catch {
    // 讀不到就用瀏覽器的語言
  }
  const nav = (typeof navigator !== 'undefined' ? navigator.language : 'zh-TW').toLowerCase();
  if (nav.startsWith('ko')) return 'ko';
  if (nav.startsWith('ja')) return 'ja';
  if (nav.startsWith('en')) return 'en';
  if (nav === 'zh-cn' || nav === 'zh-sg' || nav.startsWith('zh-hans')) return 'zh-Hans';
  return 'zh-Hant';
}

let current: Lang = detect();
const listeners = new Set<() => void>();

/** 頁面的 lang 屬性與字型（韓文、日文、簡體用各自的字型） */
function applyDocument() {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = current;
  document.documentElement.dataset.lang = current;
}
applyDocument();

export const getLang = (): Lang => current;
export function setLang(lang: Lang) {
  current = lang;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // 存不了也沒關係
  }
  applyDocument();
  listeners.forEach((fn) => fn());
  // 關卡、角色等內容在啟動時換一次語言；重新載入讓所有畫面一起換
  if (typeof location !== 'undefined') location.reload();
}
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
/** 目前的語言；換語言時用到它的元件會重畫 */
export const useLang = (): Lang => useSyncExternalStore(subscribe, getLang);

/**
 * 把繁體中文原文換成目前的語言。可以帶參數：t('還剩 {n} 次機會', { n: 2 })。
 * 原文裡的「{名字}」會換成參數；找不到翻譯就顯示原文。
 */
export function t(zh: string, vars?: Record<string, unknown>): string {
  let s = current === 'zh-Hant' ? zh : (DICTS[current][zh] ?? zh);
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** 經文：依出處換成目前語言的譯本；沒有就用原文（和合本） */
export function tv(v: SourcedText): SourcedText {
  if (v.source !== 'scripture') return { ...v, text: t(v.text) }; // 創作內容：一般翻譯
  if (current === 'zh-Hant') return v;
  const hit = v.reference ? VERSES[v.reference]?.[current] : undefined;
  return hit ? { source: 'scripture', reference: hit.reference, text: hit.text } : v;
}

/** 出處文字（例如結尾「路加福音 15:11-32」這種寫在說明裡的）：換成目前語言的書名 */
export function tref(reference: string): string {
  return VERSES[reference]?.[current]?.reference ?? t(reference);
}

/** 畫面上（Phaser）文字用的字型 */
export function fontFamily(): string {
  switch (current) {
    case 'ko':
      return '"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif';
    case 'ja':
      return '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic",sans-serif';
    case 'zh-Hans':
      return '"PingFang SC","Noto Sans SC","Microsoft YaHei",sans-serif';
    default:
      return '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
  }
}
