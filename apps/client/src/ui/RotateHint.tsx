/** 直向拿手機時提示轉成橫向（顯示與否由 CSS 的 orientation 判斷） */
export function RotateHint() {
  return (
    <div className="rotate-hint" role="alert">
      <div className="rotate-icon" aria-hidden />
      <p>請把手機轉成橫向</p>
    </div>
  );
}
