import { useEffect, useState } from 'react';
import { bus, type TutorialHudPayload } from '../bridge/EventBus';
import { t } from '../i18n';

/** 第幾步之後才出現的介面（教學會依序介紹） */
const SHOW_OBJECTIVE_BUTTON_AT = 7;
const SHOW_SUPPLIES_AT = 8;

export function Hud({ onExit }: { onExit: () => void }) {
  const [step, setStep] = useState<TutorialHudPayload | null>(null);
  const [carrying, setCarrying] = useState<string | null>(null);
  const [bread, setBread] = useState<number | null>(null);

  useEffect(() => {
    const offs = [
      bus.on('hud:tutorial', setStep),
      bus.on('hud:carrying', (p) => setCarrying(p.item)),
      bus.on('hud:supplies', (p) => setBread(p.bread)),
    ];
    return () => offs.forEach((off) => off());
  }, []);

  const index = step?.stepIndex ?? 0;

  return (
    <>
      <div className="hud-objective">
        <p className="hud-chapter">{t('序章《信仰的起點》')}</p>
        {step && !step.completed && !step.reachedPrototypeEnd && (
          <>
            <p className="hud-step">
              {t('步驟')} {step.stepIndex + 1} / {step.total} · {step.teaches}
            </p>
            <p className="hud-text">{step.objective}</p>
          </>
        )}
        {step?.reachedPrototypeEnd && (
          <>
            <p className="hud-step">
              {t('已完成')} {step.stepIndex} / {step.total} {t('個步驟')}
            </p>
            <p className="hud-text">{t('原型目前到這裡。「')}{step.teaches}{t('」之後的步驟尚未製作。')}</p>
          </>
        )}
        {step?.completed && <p className="hud-step">{t('序章完成（')}{step.total} / {step.total}）</p>}
        {carrying && <p className="hud-carry">{t('搬運中：')}{carrying}{t('（移動變慢）')}</p>}
      </div>
      <div className="hud-top-right">
        {index >= SHOW_SUPPLIES_AT && bread !== null && (
          <span className="hud-chip" aria-label={t('隊伍物資')}>
            {t('麵包 ×')}{bread}
          </span>
        )}
        {index >= SHOW_OBJECTIVE_BUTTON_AT && (
          <button className="hud-pill" onClick={() => bus.emit('panel:request', { kind: 'objective' })}>
            {t('任務')}
          </button>
        )}
        <button className="hud-exit" onClick={onExit} aria-label={t('回到標題')}>
          ✕
        </button>
      </div>
    </>
  );
}
