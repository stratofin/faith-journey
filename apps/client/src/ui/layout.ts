// 畫面方向：電腦橫的、手機與平板直的。
// 依「主要的操作方式」決定：主要用手指（手機、平板）→ 直向版面；用滑鼠（電腦）→ 橫向版面。
// 結果寫在 <html> 上，CSS 依它排版：
//   data-layout="portrait" | "landscape"
//   data-rotate="1"  手機、平板被橫著拿：蓋上「請轉成直向」的提示
//   data-frame="letterbox"  電腦的視窗被拉成直的：遊戲維持橫的畫框，上下留白
//   data-device="phone" | "tablet" | "desktop"  平板（短邊 600 以上的觸控裝置）的小字會放大（tablet.css）
// 地圖大小不變；直向時鏡頭以畫面的短邊（寬）決定放大倍數，看得到的是一個直的範圍。

export type Layout = 'portrait' | 'landscape';

/** 電腦的視窗比這個還窄（寬÷高）時，畫框固定成 16:10 */
const MIN_DESKTOP_ASPECT = 1.25;
const DESKTOP_FRAME_ASPECT = 1.6;

export const isTouchDevice = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export function currentLayout(): Layout {
  return isTouchDevice() ? 'portrait' : 'landscape';
}

function apply() {
  const html = document.documentElement;
  const touch = isTouchDevice();
  const w = window.innerWidth;
  const h = window.innerHeight;
  html.dataset.layout = touch ? 'portrait' : 'landscape';
  html.dataset.rotate = touch && w > h ? '1' : '0';
  html.dataset.device = !touch ? 'desktop' : Math.min(screen.width, screen.height) >= 600 ? 'tablet' : 'phone';
  const letterbox = !touch && w / h < MIN_DESKTOP_ASPECT;
  html.dataset.frame = letterbox ? 'letterbox' : 'full';
  html.style.setProperty('--frame-h', letterbox ? `${Math.round(w / DESKTOP_FRAME_ASPECT)}px` : '100%');
}

/** 啟動時呼叫一次；之後轉向、改視窗大小、接上滑鼠時自動更新 */
export function watchLayout() {
  apply();
  window.addEventListener('resize', apply);
  window.addEventListener('orientationchange', apply);
  matchMedia('(pointer: coarse)').addEventListener?.('change', apply);
  // 安裝成 App 的手機版：試著鎖定直向（瀏覽器不支援就算了，靠提示）
  const orient = (screen as Screen & { orientation?: { lock?: (o: string) => Promise<void> } }).orientation;
  if (isTouchDevice()) orient?.lock?.('portrait').catch(() => {});
}
