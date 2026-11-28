import { useEffect, useRef, useState } from 'react';

/** 每秒出現幾個字。約 30 字：跟得上眼睛讀的速度，又不會讓人等 */
export const TYPE_CPS = 30;
/** 標點後多停一下（毫秒），斷句比較好讀 */
const PAUSE: Record<string, number> = { '，': 90, '、': 70, '：': 90, '；': 90, '。': 160, '？': 160, '！': 160, '…': 120, '」': 60 };

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * 打字機：文字一個字一個字出現。
 * - skip 變成 true（玩家點了一下）就立刻顯示全文。
 * - 系統設定「減少動態效果」時直接顯示全文。
 * - 還沒出現的字先以透明佔位，整段的版面一開始就固定，不會一行一行把框撐開。
 */
export function Typewriter({ text, skip = false, onDone, cps: cpsProp = TYPE_CPS }: { text: string; skip?: boolean; onDone?: () => void; cps?: number }) {
  // 自動測試可以在 ?debug 下把速度調慢（window.__typeCps），才看得清楚每一個步驟；平常不會用到
  const cps = (globalThis as { __typeCps?: number }).__typeCps ?? cpsProp;
  const chars = Array.from(text);
  const [typedCount, setShown] = useState(() => (reducedMotion() ? chars.length : 0));
  // 玩家點了一下（skip）就直接是全文：由這裡決定，不交給打字的迴圈，迴圈也就不會再把它蓋回去
  const shown = skip ? chars.length : typedCount;
  const done = shown >= chars.length;
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  // 換了一句話：從頭開始
  useEffect(() => {
    setShown(reducedMotion() ? Array.from(text).length : 0);
  }, [text]);

  useEffect(() => {
    if (done) {
      doneRef.current?.();
      return;
    }
    // 依經過的時間決定出現幾個字（不是每格加一個字），畫面卡頓也不會變慢
    let raf = 0;
    let budget = 0;
    let last = performance.now();
    let i = shown;
    const step = (now: number) => {
      budget += now - last;
      last = now;
      while (i < chars.length) {
        const cost = 1000 / cps + (i > 0 ? (PAUSE[chars[i - 1]!] ?? 0) : 0);
        if (budget < cost) break;
        budget -= cost;
        i += 1;
      }
      setShown(i);
      if (i < chars.length) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // 只在換句子或跳過時重新開始；shown 在迴圈裡自己累加
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, done, cps]);

  return (
    <span className="typewriter" data-testid="typewriter" data-done={done ? '1' : '0'} aria-label={text}>
      <span aria-hidden>{chars.slice(0, shown).join('')}</span>
      <span aria-hidden className="typewriter-rest">
        {chars.slice(shown).join('')}
      </span>
    </span>
  );
}
