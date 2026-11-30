import { useEffect, useRef, useState } from 'react';
import { tutorialChoiceEvents, tutorialChristians, type SourcedText } from '@faith/shared';
import { Typewriter } from '../ui/Typewriter';
import { t, tv } from '../i18n';

type Step = { kind: 'lines'; lines: SourcedText[]; index: number; then: 'choose' | 'done' } | { kind: 'choose' };

/**
 * 信仰事件：黑影散去、時間停下來，聽一個人說話，然後回應他。
 * 選項沒有對錯，也不計分。連線時三個人都看得到，第一個回應完的人決定，其他人的畫面會跟著關閉。
 * 說的話、問題、之後發生的事都用打字機一個字一個字出現；點一下先顯示全部，再點一下才到下一句。
 * 翻頁：手機點畫面任何地方都可以（不只對話框）；電腦也可以按 Enter 或空白鍵。
 */

/** 有滑鼠的裝置：提示也寫上 Enter／空白鍵 */
const hasMouse = () => typeof matchMedia !== 'function' || !matchMedia('(pointer: coarse)').matches;
const NEXT_KEYS = new Set(['Enter', 'NumpadEnter', 'Space']);
export function EventOverlay({ eventId, readOnly, onChoose }: { eventId: string; readOnly: boolean; onChoose: (optionId: string) => void }) {
  const event = tutorialChoiceEvents[eventId];
  const [step, setStep] = useState<Step>({ kind: 'lines', lines: event?.opening ?? [], index: 0, then: 'choose' });
  const [picked, setPicked] = useState<string | null>(null);
  // 打字的狀態跟著「現在是哪一句」走：換了一句，狀態自動從頭開始。
  // （不能用 effect 在換句之後才歸零：新的一句可能已經先打完了，會被歸零蓋掉，選項就永遠不出現）
  const lineKey = step.kind === 'lines' ? `${step.then}-${step.index}-${step.lines[step.index]?.text ?? ''}` : `choose-${picked ?? ''}`;
  const [tw, setTw] = useState({ key: lineKey, typed: false, skip: false });
  const cur = tw.key === lineKey ? tw : { key: lineKey, typed: false, skip: false };
  /** 這一句已經整句顯示出來了（選項畫面：問題打完了） */
  const typed = cur.typed;
  /** 玩家點了一下：這一句直接顯示全部 */
  const skip = cur.skip;
  const markTyped = (k: string) => setTw((t) => ({ ...(t.key === k ? t : { key: k, typed: false, skip: false }), typed: true }));
  const skipNow = () => setTw((t) => ({ ...(t.key === lineKey ? t : { key: lineKey, typed: false, skip: false }), skip: true }));

  useEffect(() => {
    setStep({ kind: 'lines', lines: event?.opening ?? [], index: 0, then: 'choose' });
    setPicked(null);
  }, [eventId, event]);

  // 鍵盤翻頁的監聽只掛一次，實際的處理放在 ref 裡（下面每次畫面更新都換成最新的）
  const onKeyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => onKeyRef.current(e);
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  if (!event) return null;
  const speaker = tutorialChristians[event.npcRef]?.displayName ?? t('村民');

  const advance = () => {
    if (step.kind !== 'lines') return;
    // 還在打字：先顯示整句
    if (!typed) {
      skipNow();
      return;
    }
    if (step.index + 1 < step.lines.length) setStep({ ...step, index: step.index + 1 });
    else if (step.then === 'choose') setStep({ kind: 'choose' });
    else if (picked) onChoose(picked);
  };

  // 鍵盤：Enter 或空白鍵和點一下一樣（還在打字就先顯示整句，打完了才翻頁）。
  // 用最新的 advance，所以放在 ref 裡；監聽只掛一次。
  onKeyRef.current = (e: KeyboardEvent) => {
    if (!NEXT_KEYS.has(e.code)) return;
    // 用 Tab 停在某個選項上按 Enter：照瀏覽器原本的行為選它，不攔
    if ((e.target as HTMLElement | null)?.tagName === 'BUTTON') return;
    // 對話開著時，這兩個鍵只拿來翻頁，不要再傳給遊戲（例如有人把技能設在空白鍵）
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    if (step.kind === 'lines') advance();
    else if (!typed) skipNow();
  };
  const pick = (optionId: string) => {
    const option = event.options.find((o) => o.id === optionId)!;
    setPicked(optionId);
    setStep({ kind: 'lines', lines: event.reflection ? [...option.outcome, event.reflection] : option.outcome, index: 0, then: 'done' });
  };

  return (
    // 點畫面任何地方都算：對話時翻頁；問題還在打字時先顯示整句（點到選項按鈕也會經過這裡，那時問題早已打完）
    <div className="panel-backdrop event-backdrop" data-testid="event-backdrop" onPointerDown={step.kind === 'lines' ? advance : typed ? undefined : skipNow}>
      {step.kind === 'lines' ? (
        <div className="panel event-lines" data-testid="event-lines">
          <p className="dialog-speaker">{speaker}</p>
          <p className="dialog-line">
            <Typewriter key={lineKey} text={step.lines[step.index] ? tv(step.lines[step.index]!).text : ''} skip={skip} onDone={() => markTyped(lineKey)} />
          </p>
          <p className="dialog-meta">
            <span>{step.lines[step.index]?.source === 'scripture' ? t('依據經文 · {0}', { 0: tv(step.lines[step.index]!).reference }) : t('遊戲創作內容')}</span>
            <span>
              {step.index + 1} / {step.lines.length} · {typed ? (hasMouse() ? t('點畫面或按 Enter／空白鍵繼續') : t('點畫面任何地方繼續')) : t('點一下顯示全部')}
            </span>
          </p>
        </div>
      ) : (
        <div className="panel" data-testid="event-choice">
          <p className="dialog-speaker">{speaker}</p>
          <p className="panel-prompt">
            <Typewriter key={lineKey} text={event.prompt} skip={skip} onDone={() => markTyped(lineKey)} />
          </p>
          {readOnly ? (
            <p className="panel-note">{t('等玩家回應中…')}</p>
          ) : (
            <div className={`panel-options ${typed ? '' : 'waiting'}`}>
              {event.options.map((o) => (
                <button key={o.id} className="panel-option" data-option={o.id} onClick={() => pick(o.id)}>
                  {t(o.label)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
