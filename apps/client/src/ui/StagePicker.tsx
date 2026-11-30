import { DIFFICULTY, STAGES, STAGE_ORDER, type Difficulty } from '@faith/shared';
import { t } from '../i18n';

const STAGE_KEY = 'faith-journey.stage.v1';

/** 上次選的關卡（存在這台裝置的瀏覽器） */
export function readStage(): string {
  try {
    const v = localStorage.getItem(STAGE_KEY);
    if (v && STAGES[v]) return v;
  } catch {
    // 不能讀 localStorage 時用預設
  }
  return STAGE_ORDER[0];
}

export function saveStage(id: string) {
  try {
    localStorage.setItem(STAGE_KEY, id);
  } catch {
    // 存不了也沒關係
  }
}

/** 難度按鈕下面的說明：特別關卡寫的是限時 */
export function difficultyHint(stageId: string, d: Difficulty): string {
  const escort = STAGES[stageId]?.escort;
  if (!escort) return DIFFICULTY[d].hint;
  const min = Math.round(escort.timeLimit[d] / 60);
  if (escort.walker) return d === 'easy' ? t('{0} 分鐘內陪他走到家', { 0: min }) : t('{0} 分鐘內陪他走到家；念頭更多、更快湧上來', { 0: min });
  return d === 'easy' ? t('{0} 分鐘內陪他走到', { 0: min }) : t('{0} 分鐘內陪他走到；十字架更重，石頭更多', { 0: min });
}

/** 選關卡：第一章、特別關卡 */
export function StagePicker({ value, onChange, disabled }: { value: string; onChange: (id: string) => void; disabled?: boolean }) {
  return (
    <div className="stage-row" role="radiogroup" aria-label={t('關卡')} data-testid="stage-picker" data-value={value}>
      {STAGE_ORDER.map((id) => {
        const st = STAGES[id]!;
        return (
          <button
            key={id}
            role="radio"
            aria-checked={value === id}
            className={`stage-pick ${value === id ? 'on' : ''} ${st.escort?.throng ? 'special' : ''}`}
            data-stage={id}
            disabled={disabled}
            onClick={() => {
              saveStage(id);
              onChange(id);
            }}
          >
            {st.title}
            {st.blurb && <small>{st.blurb}</small>}
          </button>
        );
      })}
    </div>
  );
}
