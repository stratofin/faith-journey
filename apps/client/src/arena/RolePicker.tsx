import { ROLES, ROLE_IDS, type RoleId } from '@faith/shared';
import { keyLabel } from '../game/input/bindings';
import { useBindings } from '../game/input/useBindings';
import { useControlMode } from '../game/input/controlMode';
import { t } from '../i18n';

/**
 * 選角色：五種同行者，外型與三個技能各不相同。不是等級，一開始都能選。
 * compact：等待房間裡用的精簡版（只有一排角色與目前角色的技能）。
 */
export function RolePicker({
  value,
  onChange,
  compact = false,
  disabled = false,
  random = false,
  onRandom,
}: {
  value: RoleId;
  onChange: (role: RoleId) => void;
  compact?: boolean;
  disabled?: boolean;
  /** 第六格「隨機」是否被選著（出發時才抽） */
  random?: boolean;
  /** 點第六格；沒給的話直接抽一個角色 */
  onRandom?: () => void;
}) {
  const bindings = useBindings();
  const role = ROLES[value];
  const mode = useControlMode();
  // 技能一、二一律自動；技能三在輔助模式要自己按，全自動模式也是自動
  const skills = [
    { key: t('自'), how: t('遇敵自動'), ...role.skills.light },
    { key: t('被'), how: t('被動'), ...role.skills.move },
    mode === 'auto' ? { key: t('自'), how: t('集滿自動放'), ...role.skills.burst } : { key: keyLabel(bindings.burst), how: t('頭上「!」時按'), ...role.skills.burst },
  ];
  return (
    <div className={`role-picker ${compact ? 'compact' : ''}`} data-testid="role-picker" data-value={value}>
      <div className="role-row" role="radiogroup" aria-label={t('選角色')}>
        {ROLE_IDS.map((id) => (
          <button
            key={id}
            role="radio"
            aria-checked={!random && value === id}
            className={`role-card ${!random && value === id ? 'on' : ''}`}
            data-role={id}
            disabled={disabled}
            onClick={() => onChange(id)}
          >
            <img src={`pixel/role-${id}.png`} alt="" draggable={false} />
            <b>{ROLES[id].label}</b>
            <small>{ROLES[id].tagline}</small>
          </button>
        ))}
        <button
          role="radio"
          aria-checked={random}
          className={`role-card role-random ${random ? 'on' : ''}`}
          data-role="random"
          disabled={disabled}
          onClick={() => {
            if (onRandom) onRandom();
            else onChange(randomRole(value));
          }}
        >
          <span className="role-random-mark" aria-hidden>?</span>
          <b>{t('隨機')}</b>
          <small>{t('出發時抽一個')}</small>
        </button>
      </div>
      {random ? (
        <p className="role-detail role-about" data-testid="role-detail">{t('出發的時候從五個角色裡隨機抽一個。想先看看每個角色的技能，點上面的角色。')}</p>
      ) : (
      <div className="role-detail" data-testid="role-detail">
        {!compact && (
          <p className="role-about">
            <b>{role.label}</b>　{role.about}
          </p>
        )}
        <ul className="role-skills">
          {skills.map((s) => (
            <li key={s.name}>
              <span className="role-skill-name">
                <kbd>{s.key}</kbd>
                {s.name}
                <small>{s.how}</small>
              </span>
              <span>{s.text}</span>
            </li>
          ))}
        </ul>
        {!compact && (
          <ul className="role-traits">
            {role.traits.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        )}
      </div>
      )}
    </div>
  );
}

/** 隨機抽一個角色（盡量不抽到現在這個） */
export function randomRole(not?: RoleId): RoleId {
  const pool = ROLE_IDS.filter((r) => r !== not);
  return pool[Math.floor(Math.random() * pool.length)] ?? ROLE_IDS[0]!;
}
