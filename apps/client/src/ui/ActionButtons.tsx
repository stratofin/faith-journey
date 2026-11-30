import { useEffect, useState } from 'react';
import { bus } from '../bridge/EventBus';
import { input } from '../game/input/InputState';
import { t } from '../i18n';

/** 「技能」在教學走到「個人成長」這一步時開放 */
const ENABLE_SKILLS_AT = 10;

/** 右側操作按鈕：跳躍、互動、技能。「合作」是為正式三人玩法預留的位置，尚未開放。 */
export function ActionButtons() {
  const [stepIndex, setStepIndex] = useState(0);
  useEffect(() => bus.on('hud:tutorial', (p) => setStepIndex(p.stepIndex)), []);

  return (
    <div className="actions">
      <button
        className="act act-small act-skills"
        disabled={stepIndex < ENABLE_SKILLS_AT}
        onClick={() => bus.emit('panel:request', { kind: 'skills' })}
      >
        {t('技能')}
      </button>
      <button className="act act-small" disabled aria-label={t('合作（尚未開放）')}>
        {t('合作')}
      </button>
      <button className="act act-interact" onPointerDown={() => input.press('interact')}>
        {t('互動')}
      </button>
      <button className="act act-jump" onPointerDown={() => input.press('jump')}>
        {t('跳')}
      </button>
    </div>
  );
}
