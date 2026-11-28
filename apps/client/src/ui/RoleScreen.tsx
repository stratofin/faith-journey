import { useState } from 'react';
import { DIFFICULTY, STAGES, type Difficulty, type RoleId } from '@faith/shared';
import { RolePicker } from '../arena/RolePicker';
import { readRole, saveRole } from '../arena/roleChoice';

/** 單人出發之前：選角色 */
export function RoleScreen({ difficulty, stageId, onStart, onBack }: { difficulty: Difficulty; stageId?: string; onStart: (role: RoleId) => void; onBack: () => void }) {
  const [role, setRole] = useState<RoleId>(readRole);
  return (
    <main className="title role-screen">
      <div className="title-card role-screen-card">
        <header className="role-screen-head">
          <button className="btn-link" data-action="role-back" onClick={onBack}>
            ← 回標題
          </button>
          <h2>選一個角色</h2>
          <span className="role-screen-level">
            {stageId && STAGES[stageId]?.escort ? '特別關卡・' : ''}
            {DIFFICULTY[difficulty].label}
          </span>
        </header>
        <p className="title-note role-screen-note">五種服事的樣式，不分高低，一開始都能選。外型與三個技能各不相同。</p>
        <RolePicker value={role} onChange={setRole} />
        <button
          className="btn-primary"
          data-action="role-start"
          onClick={() => {
            saveRole(role);
            onStart(role);
          }}
        >
          出發
        </button>
      </div>
    </main>
  );
}
