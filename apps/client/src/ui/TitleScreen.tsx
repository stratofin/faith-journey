import { useState } from 'react';
import { DIFFICULTY, type Difficulty } from '@faith/shared';
import { ControlsPanel } from '../arena/ControlsPanel';
import { StagePicker, difficultyHint } from './StagePicker';
import { useSoundSettings } from '../audio/SoundPanel';
import { setSoundSettings } from '../audio/soundSettings';

/**
 * 測試版（VITE_TEST_BUILD=solo）：只有網頁、沒有連線伺服器，所以只開放單人。
 * 不把還不能用的功能擺出來（不宣稱未完成的功能）。
 */
const SOLO_ONLY = import.meta.env.VITE_TEST_BUILD === 'solo';

export function TitleScreen({
  stageId,
  onStage,
  onSolo,
  onLobby,
  onTutorial,
}: {
  stageId: string;
  onStage: (id: string) => void;
  onSolo: (difficulty: Difficulty) => void;
  onLobby: () => void;
  onTutorial: () => void;
}) {
  // 出發之前就可以先看畫面說明、設定電腦的按鍵
  const [controlsOpen, setControlsOpen] = useState(false);
  return (
    <main className="title">
      <SoundToggle />
      <div className="title-card">
        <p className="title-sub">Faith Journey — Until the Morning Comes</p>
        <h1>信心之旅</h1>
        <p className="title-tag">直到晨光來臨</p>
        <StagePicker value={stageId} onChange={onStage} />
        <p className="title-pick">一個人出發</p>
        <div className="difficulty-row">
          <button className="btn-primary" data-action="solo" onClick={() => onSolo('easy')}>
            {DIFFICULTY.easy.label}
            <small>{difficultyHint(stageId, 'easy')}</small>
          </button>
          <button className="btn-primary hard" data-action="solo-hard" onClick={() => onSolo('hard')}>
            {DIFFICULTY.hard.label}
            <small>{difficultyHint(stageId, 'hard')}</small>
          </button>
        </div>
        <button className="btn-ghost solid" data-action="title-controls" onClick={() => setControlsOpen(true)}>
          ⚙ 操作說明與設定
        </button>
        {SOLO_ONLY ? (
          <p className="title-note" data-testid="test-build">
            測試版・只開放單人。手機、平板請直著拿，電腦是橫的畫面；怎麼操作、電腦要按哪些鍵，都在上面的「操作說明與設定」。
            <br />
            同行（最多三人）需要連線伺服器，這個版本還沒有開放；遊玩紀錄不會被保存。
            <br />
            <span className="build-time" data-testid="build-time">版本：{__BUILD_TIME__}</span>
          </p>
        ) : (
          <>
            <button className="btn-ghost solid" data-action="lobby" onClick={onLobby}>
              同行（最多三人）／投影旁觀
            </button>
            <button className="btn-link" data-action="tutorial" onClick={onTutorial}>
              舊版序章（橫向卷軸，待改版）
            </button>
            <p className="title-note">
              開發中原型・<span className="build-time" data-testid="build-time">版本：{__BUILD_TIME__}</span>
            </p>
          </>
        )}
      </div>
      {controlsOpen && (
        <div className="controls-layer">
          <ControlsPanel onClose={() => setControlsOpen(false)} doneLabel="好了，回到標題" />
        </div>
      )}
    </main>
  );
}

/** 標題畫面左上角：一鍵靜音／開聲音 */
function SoundToggle() {
  const s = useSoundSettings();
  return (
    <button
      className="title-sound"
      data-action="sound-toggle"
      aria-label={s.muted ? '開啟聲音' : '靜音'}
      title={s.muted ? '開啟聲音' : '靜音'}
      onClick={() => setSoundSettings({ muted: !s.muted })}
    >
      {s.muted ? '🔇' : '🔊'}
    </button>
  );
}
