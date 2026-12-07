import { useState } from 'react';
import { BABEL_ID, DIFFICULTY, STAGES, STAGE_ORDER, type Difficulty } from '@faith/shared';
import { readRecords } from '../records/records';
import { ControlsPanel } from '../arena/ControlsPanel';
import { difficultyHint, saveStage } from './StagePicker';
import { useSoundSettings } from '../audio/SoundPanel';
import { setSoundSettings } from '../audio/soundSettings';
import { LANGS, getLang, setLang, t } from '../i18n';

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
  onRecords,
  onLearn,
}: {
  stageId: string;
  onStage: (id: string) => void;
  onSolo: (difficulty: Difficulty) => void;
  onLobby: () => void;
  onTutorial: () => void;
  onRecords: () => void;
  onLearn: () => void;
}) {
  // 出發之前就可以先看畫面說明、設定電腦的按鍵
  const [controlsOpen, setControlsOpen] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>(readDifficulty);
  const pickDifficulty = (d: Difficulty) => {
    setDifficulty(d);
    try {
      localStorage.setItem(DIFFICULTY_KEY, d);
    } catch {
      // 存不了也沒關係
    }
  };
  /** 點關卡就出發（接著選角色） */
  const start = (id: string) => {
    saveStage(id);
    onStage(id);
    onSolo(difficulty);
  };
  return (
    <main className="title">
      <SoundToggle />
      <LangPicker />
      <div className="title-card">
        <p className="title-sub">Faith Journey — Until the Morning Comes</p>
        <h1>{t('信心之旅')}</h1>
        <p className="title-tag">{t('直到晨光來臨')}</p>
        {/* 先選難度，再點關卡就出發 */}
        <div className="title-difficulty" role="radiogroup" aria-label={t('難度')} data-testid="title-difficulty" data-value={difficulty}>
          {(['easy', 'hard'] as const).map((d) => (
            <button key={d} role="radio" aria-checked={difficulty === d} className={`title-diff ${d} ${difficulty === d ? 'on' : ''}`} data-difficulty={d} onClick={() => pickDifficulty(d)}>
              {DIFFICULTY[d].label}
            </button>
          ))}
        </div>
        <p className="title-pick">{t('點一個關卡就出發')}</p>
        <div className="stage-list" data-testid="stage-picker" data-value={stageId}>
          {STAGE_ORDER.map((id) => {
            const st = STAGES[id]!;
            return (
              <button key={id} className={`stage-start ${st.escort?.throng ? 'special' : ''} ${difficulty}`} data-stage={id} data-action="start-stage" onClick={() => start(id)}>
                <span className="stage-start-title">
                  {st.title}
                  <i aria-hidden>▶</i>
                </span>
                {st.blurb && <small>{st.blurb}</small>}
                <small className="stage-start-hint">{difficultyHint(id, difficulty)}</small>
              </button>
            );
          })}
          <BabelEntry difficulty={difficulty} onStart={() => start(BABEL_ID)} />
        </div>
        <div className="title-actions">
          <button className="btn-ghost solid" data-action="records" onClick={onRecords}>
            {t('📜 成績紀錄')}
          </button>
          <button className="btn-ghost solid" data-action="title-controls" onClick={() => setControlsOpen(true)}>
            {t('⚙ 操作說明與設定')}
          </button>
        </div>
        <button className="btn-link title-learn" data-action="learn" onClick={onLearn}>
          {t('🎓 再玩一次教學')}
        </button>
        {SOLO_ONLY ? (
          <p className="title-note" data-testid="test-build">
            <span className="title-note-long">
              {t('測試版・只開放單人。手機、平板請直著拿，電腦是橫的畫面；怎麼操作、電腦要按哪些鍵，都在上面的「操作說明與設定」。')}
              <br />
              {t('同行（最多三人）需要連線伺服器，這個版本還沒有開放；遊玩紀錄不會被保存。')}
              <br />
            </span>
            <span className="title-note-short">{t('測試版・只開放單人')}　</span>
            <span className="build-time" data-testid="build-time">{t('版本：')}{__BUILD_TIME__}</span>
          </p>
        ) : (
          <>
            <button className="btn-ghost solid" data-action="lobby" onClick={onLobby}>
              {t('同行（最多三人）／投影旁觀')}
            </button>
            <button className="btn-link" data-action="tutorial" onClick={onTutorial}>
              {t('舊版序章（橫向卷軸，待改版）')}
            </button>
            <p className="title-note">
              {t('開發中原型・')}<span className="build-time" data-testid="build-time">{t('版本：')}{__BUILD_TIME__}</span>
            </p>
          </>
        )}
      </div>
      {controlsOpen && (
        <div className="controls-layer">
          <ControlsPanel onClose={() => setControlsOpen(false)} doneLabel={t('好了，回到標題')} />
        </div>
      )}
    </main>
  );
}

const DIFFICULTY_KEY = 'faith-journey.difficulty.v1';

/** 上次選的難度（存在這台裝置的瀏覽器） */
function readDifficulty(): Difficulty {
  try {
    return localStorage.getItem(DIFFICULTY_KEY) === 'hard' ? 'hard' : 'easy';
  } catch {
    return 'easy';
  }
}

/** 標題畫面左上角：一鍵靜音／開聲音 */
function SoundToggle() {
  const s = useSoundSettings();
  return (
    <button
      className="title-sound"
      data-action="sound-toggle"
      aria-label={s.muted ? t('開啟聲音') : t('靜音')}
      title={s.muted ? t('開啟聲音') : t('靜音')}
      onClick={() => setSoundSettings({ muted: !s.muted })}
    >
      {s.muted ? '🔇' : '🔊'}
    </button>
  );
}

/** 語言切換（只在標題畫面；換了會重新載入頁面） */
function LangPicker() {
  const [open, setOpen] = useState(false);
  const cur = getLang();
  const label = LANGS.find((l) => l.id === cur)?.label ?? cur;
  return (
    <div className="title-lang" data-testid="lang-picker" data-value={cur}>
      <button aria-haspopup="listbox" aria-expanded={open} aria-label={`Language / 語言：${label}`} onClick={() => setOpen((o) => !o)}>
        🌐 {label}
      </button>
      {open && (
        <ul role="listbox">
          {LANGS.map((l) => (
            <li key={l.id}>
              <button role="option" aria-selected={l.id === cur} className={l.id === cur ? 'on' : ''} data-lang={l.id} lang={l.id} onClick={() => (l.id === cur ? setOpen(false) : setLang(l.id))}>
                {l.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** 無限巴別：標題畫面的入口（顯示自己在這台裝置上爬過最高的一層） */
function BabelEntry({ difficulty, onStart }: { difficulty: Difficulty; onStart: () => void }) {
  const st = STAGES[BABEL_ID]!;
  const best = readRecords()
    .filter((r) => r.stageId === BABEL_ID && r.difficulty === difficulty)
    .reduce((m, r) => Math.max(m, r.floor ?? 0), 0);
  return (
    <button className={`stage-start babel ${difficulty}`} data-stage={BABEL_ID} data-action="start-stage" onClick={onStart}>
      <span className="stage-start-title">
        🗼 {t(st.title)}
        <i aria-hidden>▶</i>
      </span>
      {st.blurb && <small>{t(st.blurb)}</small>}
      <small className="stage-start-hint">{best > 0 ? t('倒下一次就結束・你的最高：第 {n} 層', { n: best }) : t('倒下一次就結束・看你能爬多高')}</small>
    </button>
  );
}
