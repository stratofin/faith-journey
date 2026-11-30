// 啟動時把 @faith/shared 裡的內容（關卡、角色、強化、事件、對白…）換成目前的語言。
// 語言在一次頁面載入裡不會變（換語言會重新載入頁面），所以直接在原物件上替換一次就好。
// 經文物件 { source: 'scripture', reference, text } 依出處換成各語言的譯本。
// 只換含中文的字串：id、種類這些英文字串不受影響。連線時伺服器送來的是繁體原文，畫面上再經過 t()。
import * as shared from '@faith/shared';
import { getLang, t, tv } from './index';

const CJK = /[㐀-鿿]/;

function walk(o: unknown, seen: WeakSet<object>) {
  if (!o || typeof o !== 'object' || seen.has(o)) return;
  seen.add(o);
  if (Array.isArray(o)) {
    for (let i = 0; i < o.length; i++) {
      const v = o[i];
      if (typeof v === 'string') {
        if (CJK.test(v)) o[i] = t(v);
      } else if (typeof v === 'object') walk(v, seen);
      else if (typeof v === 'number') return; // 數字陣列（地圖格子等）：不用看
    }
    return;
  }
  const proto = Object.getPrototypeOf(o);
  if (proto !== Object.prototype && proto !== null) return; // 類別實例、Map 等不碰
  const rec = o as Record<string, unknown>;
  if (rec.source === 'scripture' && typeof rec.text === 'string') {
    const v = tv(rec as unknown as shared.SourcedText);
    rec.text = v.text;
    rec.reference = v.reference;
    return;
  }
  for (const k of Object.keys(rec)) {
    const v = rec[k];
    if (typeof v === 'string') {
      if (CJK.test(v)) rec[k] = t(v);
    } else if (typeof v === 'object') walk(v, seen);
  }
}

export function localizeShared() {
  shared.setTextTranslator(t);
  if (getLang() === 'zh-Hant') return;
  const seen = new WeakSet<object>();
  for (const v of Object.values(shared)) if (typeof v === 'object') walk(v, seen);
}
