import { useState } from 'react';
import { DIFFICULTY, STAGES, type Difficulty, type RoleId } from '@faith/shared';
import { RolePicker, randomRole } from '../arena/RolePicker';
import { readRole, saveRole } from '../arena/roleChoice';

/** 單人出發之前：選角色 */
export function RoleScreen({ difficulty, stageId, onStart, onBack }: { difficulty: Difficulty; stageId?: string; onStart: (role: RoleId) => void; onBack: () => void }) {
  const [role, setRole] = useState<RoleId>(readRole);
  const [random, setRandom] = useState(false);
  return (
    <main className="title role-screen">
      <div className="title-card role-screen-card">
        <header className="role-screen-head">
          <button className="btn-link" data-action="role-back" onClick={onBack}>
            ← 回標題
          </button>
          <h2>選一個角色</h2>
          <span className="role-screen-level">
            {stageId && STAGES[stageId]?.escort?.throng ? `特別・${DIFFICULTY[difficulty].label}` : DIFFICULTY[difficulty].label}
          </span>
        </header>
        <p className="title-note role-screen-note">五種同行者，不分高低，都能選。</p>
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
          出發
        </button>
      </div>
    </main>
  );
}
