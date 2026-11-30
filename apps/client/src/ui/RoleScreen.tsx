import { useState } from 'react';
import { DIFFICULTY, STAGES, type Difficulty, type RoleId } from '@faith/shared';
import { RolePicker, randomRole } from '../arena/RolePicker';
import { readRole, saveRole } from '../arena/roleChoice';
import { t } from '../i18n';

/** 單人出發之前：選角色 */
export function RoleScreen({ difficulty, stageId, onStart, onBack }: { difficulty: Difficulty; stageId?: string; onStart: (role: RoleId) => void; onBack: () => void }) {
  const [role, setRole] = useState<RoleId>(readRole);
  const [random, setRandom] = useState(false);
  return (
    <main className="title role-screen">
      <div className="title-card role-screen-card">
        <header className="role-screen-head">
          <button className="btn-link" data-action="role-back" onClick={onBack}>
            {t('← 回標題')}
          </button>
          <h2>{t('選一個角色')}</h2>
          <span className="role-screen-level">
            {stageId && STAGES[stageId]?.escort?.throng ? t('特別・{0}', { 0: DIFFICULTY[difficulty].label }) : DIFFICULTY[difficulty].label}
          </span>
        </header>
        <p className="title-note role-screen-note">{t('五種同行者，不分高低，都能選。')}</p>
        <RolePicker value={role} random={random} onChange={(r) => { setRole(r); setRandom(false); }} onRandom={() => setRandom(true)} />
        <button
          className="btn-primary"
          data-action="role-start"
          onClick={() => {
            const pick = random ? randomRole() : role;
            if (!random) saveRole(pick);
            onStart(pick);
          }}
        >
          {t('出發')}
        </button>
      </div>
    </main>
  );
}
