import { useEffect, useState, type ReactNode } from 'react';
import { BIND_ACTIONS, isBindable, keyLabel, resetBindings, setBinding, type BindAction } from '../game/input/bindings';
import { resetTouchSettings } from '../game/input/touchSettings';
import { resetTouchLayout } from '../game/input/touchLayout';
import { useBindings } from '../game/input/useBindings';
import { ScreenGuide } from './ScreenGuide';
import { ModeSwitch } from './ModeSwitch';
import { SoundPanel } from '../audio/SoundPanel';
import { resetSoundSettings } from '../audio/soundSettings';
import { TouchSettingsPanel } from './TouchSettingsPanel';
import { t } from '../i18n';

type Tab = 'keys' | 'touch' | 'sound';
/** 手機、平板（主要用手指）一打開就先看手機設定；電腦先看鍵盤 */
const defaultTab = (): Tab => (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys');

/**
 * 操作說明與設定，分成兩頁：
 * - 電腦鍵盤：每個動作要用哪個按鍵。點一個動作，再按想用的鍵；那個鍵如果已經被別的動作用了，兩個動作互換。
 * - 手機・平板：圓盤的靈敏度、起步距離，圓盤與按鈕的大小，附測試區。
 */
export function ControlsPanel({ onClose, doneLabel = t('完成'), game, onExit }: { onClose: () => void; doneLabel?: string; game?: ReactNode; onExit?: () => void }) {
  /** 遊戲中打開時分兩頁：第一頁「遊戲」（任務、須知、繼續、離開），第二頁「操作設定」 */
  const [page, setPage] = useState<'game' | 'controls'>(game ? 'game' : 'controls');
  const bindings = useBindings();
  const [waiting, setWaiting] = useState<BindAction | null>(null);
  const [note, setNote] = useState('');
  const [tab, setTab] = useState<Tab>(defaultTab);

  useEffect(() => {
    // 面板開著的時候，鍵盤不操作角色：在最前面把按鍵攔下來
    const onKey = (e: KeyboardEvent) => {
      // 手機設定頁、聲音頁：只處理 Esc，其他按鍵留給滑桿（方向鍵可以微調）
      if (page === 'game' || tab === 'touch' || tab === 'sound') {
        if (e.code === 'Escape') {
          e.preventDefault();
          onClose();
        }
        return;
      }
      e.stopImmediatePropagation();
      e.preventDefault();
      if (e.repeat) return;
      if (!waiting) {
        if (e.code === 'Escape') onClose();
        return;
      }
      if (e.code === 'Escape') {
        setWaiting(null);
        setNote('');
        return;
      }
      if (!isBindable(e.code)) {
        setNote(e.code.startsWith('Arrow') ? t('方向鍵本來就可以移動，不用另外設定。請換一個鍵。') : t('這個鍵不能用，請換一個。'));
        return;
      }
      const swapped = setBinding(waiting, e.code);
      const name = (id: BindAction) => BIND_ACTIONS.find((a) => a.id === id)!.label;
      setNote(swapped ? t('「{0}」原本是「{1}」，已經和「{2}」互換。', { 0: keyLabel(e.code), 1: name(swapped), 2: name(waiting) }) : '');
      setWaiting(null);
    };
    // 只攔「按下」；「放開」照常傳下去，鍵盤才知道原本按著的鍵已經放開
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [waiting, onClose, tab, page]);

  return (
    <div className="panel-backdrop">
      <div className="panel controls-panel" data-testid="controls">
        {game ? (
          <div className="menu-pages" role="tablist">
            <button role="tab" aria-selected={page === 'game'} className={page === 'game' ? 'on' : ''} data-page="game" onClick={() => setPage('game')}>
              {t('⏸ 遊戲')}
            </button>
            <button role="tab" aria-selected={page === 'controls'} className={page === 'controls' ? 'on' : ''} data-page="controls" onClick={() => setPage('controls')}>
              {t('⚙ 操作設定')}
            </button>
          </div>
        ) : (
          <h2>{t('操作說明與設定')}</h2>
        )}
        {page === 'game' && game}
        {page === 'game' && (
          <div className="bind-actions game-actions">
            {onExit && (
              <button className="btn-link" data-action="exit-game" onClick={onExit}>
                {t('← 離開，回到選關')}
              </button>
            )}
            <button className="panel-confirm" data-action="close-controls" onClick={onClose}>
              {doneLabel}
            </button>
          </div>
        )}
        {page === 'controls' && (<>
        <ModeSwitch />
        <div className="controls-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'keys'} className={tab === 'keys' ? 'on' : ''} data-tab="keys" onClick={() => setTab('keys')}>
            {t('⌨ 電腦鍵盤')}
          </button>
          <button role="tab" aria-selected={tab === 'touch'} className={tab === 'touch' ? 'on' : ''} data-tab="touch" onClick={() => { setTab('touch'); setWaiting(null); }}>
            {t('✋ 手機・平板')}
          </button>
          <button role="tab" aria-selected={tab === 'sound'} className={tab === 'sound' ? 'on' : ''} data-tab="sound" onClick={() => { setTab('sound'); setWaiting(null); }}>
            {t('🔊 聲音')}
          </button>
        </div>
        {tab === 'touch' && <TouchSettingsPanel />}
        {tab === 'sound' && <SoundPanel />}
        {tab === 'keys' && (
        <div className="controls-columns">
          <ScreenGuide bindings={bindings} />
          <div>
        <h3>{t('電腦鍵盤的按鍵')}</h3>
        <p className="panel-note">{t('點一個動作，再按你想用的按鍵，左邊的說明圖會跟著變。方向鍵 ↑ ↓ ← → 永遠可以移動；圓盤和按鈕也可以用滑鼠按。手機與平板直接按畫面上的圓盤和按鈕。')}</p>
        <ul className="bind-list">
          {/* 輔助與全自動模式：技能一、二是自動的，不需要按鍵 */}
          {BIND_ACTIONS.filter((a) => a.id !== 'lantern' && a.id !== 'shield').map((a) => (
            <li key={a.id}>
              <span>
                {a.label}
                <small>{a.hint}</small>
              </span>
              <button
                className={`bind-key ${waiting === a.id ? 'waiting' : ''}`}
                data-bind={a.id}
                data-code={bindings[a.id]}
                onClick={() => {
                  setWaiting(waiting === a.id ? null : a.id);
                  setNote('');
                }}
              >
                {waiting === a.id ? t('請按一個鍵…') : keyLabel(bindings[a.id])}
              </button>
            </li>
          ))}
        </ul>
        <p className="panel-note bind-note" data-testid="bind-note" role="status">
          {note || (waiting ? t('按 Esc 取消。') : t('設定會記在這台裝置的瀏覽器裡。'))}
        </p>
          </div>
        </div>
        )}
        <div className="bind-actions">
          <button
            className="btn-link"
            data-action="reset-keys"
            onClick={() => {
              if (tab === 'touch') {
                resetTouchSettings();
                resetTouchLayout();
                return;
              }
              if (tab === 'sound') {
                resetSoundSettings();
                return;
              }
              resetBindings();
              setWaiting(null);
              setNote(t('已恢復預設：W A S D 移動，I 提燈，O 盾牌，P 晨光。'));
            }}
          >
            {tab === 'touch' ? t('手機設定恢復預設') : tab === 'sound' ? t('聲音恢復預設') : t('鍵盤恢復預設')}
          </button>
          <button className="panel-confirm" data-action="close-controls" onClick={onClose}>
            {doneLabel}
          </button>
        </div>
        </>)}
      </div>
    </div>
  );
}
