// 本機進度紀錄（暫時作法）。
// 規格要求教學完成狀態由伺服器永久保存並可跨裝置讀取；那要等 Phase 4 接上帳號。
// 在那之前先記在這台裝置的瀏覽器裡，換裝置或清除瀏覽資料就會消失。

const KEY = 'faith.tutorialCompletedVersion';

export function markTutorialCompleted(version: number): void {
  try {
    localStorage.setItem(KEY, String(version));
  } catch {
    // 無痕模式等情況可能無法寫入，略過即可
  }
}

export function getTutorialCompletedVersion(): number | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? Number(raw) : null;
  } catch {
    return null;
  }
}
