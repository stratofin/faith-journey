import { useEffect, useState } from 'react';
import { LIFE_SKILL_IDS, LIFE_SKILL_LABELS, LIFE_SKILL_SCRIPTURE, MAX_SKILL_LEVEL, RESET_RULE } from '@faith/shared';
import { bus, type PanelPayload } from '../bridge/EventBus';
import { t } from '../i18n';

/** 需要玩家回應的面板：選擇、任務、技能、重置規則、完成。 */
export function PanelHost() {
  const [panel, setPanel] = useState<PanelPayload | null>(null);

  useEffect(() => bus.on('panel:open', setPanel), []);

  if (!panel) return null;

  const close = (result?: string) => {
    setPanel(null);
    bus.emit('panel:closed', { id: panel.id, result });
  };

  return (
    <div className="panel-backdrop">
      <div className="panel" role="dialog" aria-modal="true">
        {panel.kind === 'choice' && (
          <>
            <p className="dialog-speaker">{panel.speaker}</p>
            <p className="panel-prompt">{panel.prompt}</p>
            <div className="panel-options">
              {panel.options.map((o) => (
                <button key={o.id} className="panel-option" data-option={o.id} onClick={() => close(o.id)}>
                  {o.label}
                </button>
              ))}
            </div>
          </>
        )}

        {panel.kind === 'objective' && (
          <>
            <h2>{t('序章的目標')}</h2>
            <ol className="panel-list">
              {panel.items.map((item, i) => (
                <li key={i} className={item.done ? 'done' : ''}>
                  {item.done ? '✓ ' : ''}
                  {item.text}
                </li>
              ))}
            </ol>
            <button className="panel-confirm" onClick={() => close()}>
              {t('知道了')}
            </button>
          </>
        )}

        {panel.kind === 'skills' && (
          <>
            <h2>{t('八項生命特質')}</h2>
            <p className="panel-note">{t('依據')} {LIFE_SKILL_SCRIPTURE}{t('。完成使命後獲得經驗，可以用來成長其中一項。')}</p>
            <ul className="skill-grid">
              {LIFE_SKILL_IDS.map((id) => (
                <li key={id}>
                  <span>{LIFE_SKILL_LABELS[id]}</span>
                  <span className="pips" aria-label={`0 / ${MAX_SKILL_LEVEL}`}>
                    {Array.from({ length: MAX_SKILL_LEVEL }, (_, i) => (
                      <i key={i} />
                    ))}
                  </span>
                </li>
              ))}
            </ul>
            <p className="panel-note">{t('等級只代表遊戲裡解鎖了哪些互動，不代表你真實的屬靈狀態。')}</p>
            <button className="panel-confirm" onClick={() => close()}>
              {t('知道了')}
            </button>
          </>
        )}

        {panel.kind === 'resetRule' && (
          <>
            <h2>{t('每一趟使命，都重新開始')}</h2>
            <div className="panel-columns">
              <div>
                <h3>{t('會一直跟著你')}</h3>
                <ul>
                  {RESET_RULE.kept.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3>{t('每一局都重來')}</h3>
                <ul>
                  {RESET_RULE.reset.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            </div>
            <button className="panel-confirm" onClick={() => close('confirmed')}>
              {t('我了解了')}
            </button>
          </>
        )}

        {panel.kind === 'complete' && (
          <>
            <h2>{t('序章完成')}</h2>
            <p className="panel-prompt">{t('你已經學會這趟旅程需要的每一件事。')}</p>
            <p className="panel-note">
              {t('三人合作大廳還在製作中。完成紀錄目前只存在這台裝置，接上帳號後才會跨裝置保存。')}
            </p>
            <button className="panel-confirm" onClick={() => close('exit')}>
              {t('回到標題')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
