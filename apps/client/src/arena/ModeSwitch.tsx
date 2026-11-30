import { CONTROL_MODE_TEXT, setControlMode, useControlMode } from '../game/input/controlMode';
import { t } from '../i18n';

/** 操作模式：輔助／全自動。設定面板最上面，以及標題畫面都可以切換 */
export function ModeSwitch() {
  const mode = useControlMode();
  return (
    <div className="mode-switch" role="radiogroup" aria-label={t('操作模式')} data-testid="mode-switch" data-value={mode}>
      <span className="mode-title">{t('操作模式')}</span>
      {(['assist', 'auto'] as const).map((m) => (
        <button key={m} role="radio" aria-checked={mode === m} className={mode === m ? 'on' : ''} data-mode={m} onClick={() => setControlMode(m)}>
          {CONTROL_MODE_TEXT[m].label}
          <small>{CONTROL_MODE_TEXT[m].hint}</small>
        </button>
      ))}
    </div>
  );
}
