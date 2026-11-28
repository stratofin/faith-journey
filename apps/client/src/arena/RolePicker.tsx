import { ROLES, ROLE_IDS, type RoleId } from '@faith/shared';
import { keyLabel } from '../game/input/bindings';
import { useBindings } from '../game/input/useBindings';

/**
 * 選角色：五種服事的樣式，外型與三個技能各不相同。不是等級，一開始都能選。
 * compact：等待房間裡用的精簡版（只有一排角色與目前角色的技能）。
 */
export function RolePicker({ value, onChange, compact = false, disabled = false }: { value: RoleId; onChange: (role: RoleId) => void; compact?: boolean; disabled?: boolean }) {
  const bindings = useBindings();
  const role = ROLES[value];
  const skills = [
    { key: keyLabel(bindings.lantern), how: '按住', ...role.skills.light },
    { key: keyLabel(bindings.shield), how: '按一下', ...role.skills.move },
    { key: keyLabel(bindings.burst), how: '集滿後按', ...role.skills.burst },
  ];
  return (
    <div className={`role-picker ${compact ? 'compact' : ''}`} data-testid="role-picker" data-value={value}>
      <div className="role-row" role="radiogroup" aria-label="選角色">
        {ROLE_IDS.map((id) => (
          <button
            key={id}
            role="radio"
            aria-checked={value === id}
            className={`role-card ${value === id ? 'on' : ''}`}
            data-role={id}
            disabled={disabled}
            onClick={() => onChange(id)}
          >
            <img src={`art/role-${id}.svg`} alt="" draggable={false} />
            <b>{ROLES[id].label}</b>
            <small>{ROLES[id].tagline}</small>
          </button>
        ))}
      </div>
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
    </div>
  );
}
