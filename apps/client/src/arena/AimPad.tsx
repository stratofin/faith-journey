import { useState } from 'react';
import { input } from '../game/input/InputState';
import { t } from '../i18n';

/**
 * 右側的提燈：按住就持續照出光。
 * 方向不能另外指定：光永遠照向移動方向的反方向，和電腦版按住 I 完全相同（規則在 shared 的模擬裡）。
 */
export function AimPad({ keyName = 'I', label = t('燈'), title = t('提燈') }: { keyName?: string; label?: string; title?: string }) {
  const [held, setHeld] = useState(false);
  const release = () => {
    setHeld(false);
    input.padFiring = false;
  };
  return (
    <div
      className={`aimpad ${held ? 'held' : ''}`}
      role="button"
      aria-label={t('{0}：按住', { 0: title })}
      data-testid="lantern"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        input.padFiring = true;
        setHeld(true);
      }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <div className="aimpad-knob">
        {label}
        <kbd>{keyName}</kbd>
      </div>
    </div>
  );
}
