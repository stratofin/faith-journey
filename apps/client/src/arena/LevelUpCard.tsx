import { useEffect } from 'react';
import { ROLES, UPGRADES, type Loadout, type RoleId, type UpgradeId } from '@faith/shared';
import { t } from '../i18n';

/** 角色本身三個技能的升級，顯示成「技能一・提燈」這樣，知道是哪一個 */
function skillOf(id: UpgradeId, role: RoleId | null): string | null {
  if (!role) return null;
  const s = ROLES[role].skills;
  if (id === 'light') return t('技能一・{0}', { 0: s.light.name });
  if (id === 'move') return t('技能二・{0}', { 0: s.move.name });
  if (id === 'burst') return t('技能三・{0}', { 0: s.burst.name });
  return null;
}

/**
 * 升級三選一。光點與升級只存在這一趟，不影響結算的經驗與 Ekklesia。
 * 單人時遊戲暫停；連線時不暫停，邊走邊選。電腦可以按 1、2、3。
 */
export function LevelUpCard({
  level,
  offer,
  more,
  loadout,
  role,
  online,
  onPick,
}: {
  level: number;
  offer: { offerId: number; choices: UpgradeId[] };
  more: number;
  loadout: Loadout;
  role: RoleId | null;
  online: boolean;
  onPick: (offerId: number, choice: UpgradeId) => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const i = ['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'].indexOf(e.code) % 3;
      if (i < 0 || e.repeat) return;
      const choice = offer.choices[i];
      if (!choice) return;
      e.preventDefault();
      onPick(offer.offerId, choice);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [offer, onPick]);

  return (
    <div className={`levelup ${online ? 'levelup-online' : ''}`} data-testid="levelup" onPointerDown={(e) => e.stopPropagation()}>
      <p className="levelup-title">
        {t('光點集滿・第 {lv} 級', { lv: level })}{more > 1 && <span>{t('（還有 {n} 張）', { n: more - 1 })}</span>}
        <small>{online ? t('遊戲不會暫停，邊走邊選') : t('選一個，遊戲繼續')}</small>
      </p>
      <div className="levelup-choices">
        {offer.choices.map((id, i) => {
          const def = UPGRADES[id];
          const have = loadout[id] ?? 0;
          const once = def.kind === 'once';
          const text = def.levels[once ? 0 : Math.min(have, def.levels.length - 1)];
          return (
            <button key={id} className={`levelup-card kind-${def.kind}`} data-choice={id} onClick={() => onPick(offer.offerId, id)}>
              <span className="levelup-tag">{once ? t('一次') : have === 0 ? t('新') : `Lv ${have} → ${have + 1}`}</span>
              <b>{def.name}</b>
              {skillOf(id, role) && <small className="levelup-skill">{skillOf(id, role)}</small>}
              <span className="levelup-text">{text}</span>
              <kbd>{i + 1}</kbd>
            </button>
          );
        })}
      </div>
      <p className="levelup-note">{t('光點只用在這一趟，不影響結算的經驗與成長。')}</p>
    </div>
  );
}

/** 這一趟拿到的升級：小小一排 */
export function LoadoutRow({ loadout }: { loadout: Loadout }) {
  const items = (Object.entries(loadout) as [UpgradeId, number][]).filter(([, n]) => n > 0);
  if (items.length === 0) return null;
  return (
    <ul className="loadout" data-testid="loadout">
      {items.map(([id, n]) => (
        <li key={id} className={`kind-${UPGRADES[id].kind}`}>
          {UPGRADES[id].name}
          <b>{n}</b>
        </li>
      ))}
    </ul>
  );
}
