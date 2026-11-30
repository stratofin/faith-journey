// 畫面文字的翻譯掛勾。shared 不認識畫面語言：client 啟動時用 setTextTranslator 接上自己的 t()；
// 伺服器沒有接，就維持繁體中文原文。
let translate: (zh: string) => string = (zh) => zh;

export function setTextTranslator(fn: (zh: string) => string) {
  translate = fn;
}

/** 翻成目前語言，再把「{名字}」換成參數 */
export function tr(zh: string, vars?: Record<string, unknown>): string {
  let s = translate(zh);
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}
