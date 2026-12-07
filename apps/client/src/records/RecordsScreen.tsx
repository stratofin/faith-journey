import { useMemo, useState } from 'react';
import { BABEL_ID, DIFFICULTY, ROLES, STAGES, STAGE_ORDER, isRoleId, travelerCard, type Difficulty } from '@faith/shared';
import { getLang, t } from '../i18n';
import { clearRecords, finished, readRecords, type RunRecord } from './records';

/**
 * 成績紀錄：這台裝置上每一趟的紀錄，依關卡分組。
 * 只記錄、不排名次（遊戲不鼓勵比誰驅散得多）。「大家的紀錄」等雲端接上後再開放。
 */
export function RecordsScreen({ onBack }: { onBack: () => void }) {
  const [records, setRecords] = useState<RunRecord[]>(readRecords);
  const [tab, setTab] = useState<'mine' | 'all'>('mine');
  const [filter, setFilter] = useState<'any' | Difficulty>('any');
  const [confirmClear, setConfirmClear] = useState(false);
  const shown = useMemo(() => records.filter((r) => filter === 'any' || r.difficulty === filter), [records, filter]);
  const total = useMemo(() => summarize(shown), [shown]);

  return (
    <main className="title records-screen">
      <div className="title-card records-card">
        <header className="role-screen-head">
          <button className="btn-link" data-action="records-back" onClick={onBack}>
            {t('← 回標題')}
          </button>
          <h2>{t('成績紀錄')}</h2>
          <span />
        </header>

        <div className="records-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'mine'} className={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')}>
            {t('我的紀錄')}
          </button>
          <button role="tab" aria-selected={tab === 'all'} className={tab === 'all' ? 'on' : ''} data-action="records-all" onClick={() => setTab('all')}>
            {t('大家的紀錄')}
          </button>
        </div>

        {tab === 'all' ? (
          <div className="records-empty" data-testid="records-all">
            <p>{t('大家的紀錄還沒開放。')}</p>
            <p className="title-note">{t('接上帳號與雲端之後，這裡會列出其他旅人走過的路。只記錄，不排名次。')}</p>
          </div>
        ) : (
          <>
            <p className="title-note records-note">{t('每走完（或沒走完）一關，都會自動記在這台裝置的瀏覽器裡。換裝置或清除瀏覽器資料就會不見。')}</p>
            <div className="records-filter" role="radiogroup" aria-label={t('難度')}>
              {(['any', 'easy', 'hard'] as const).map((d) => (
                <button key={d} role="radio" aria-checked={filter === d} className={filter === d ? 'on' : ''} data-filter={d} onClick={() => setFilter(d)}>
                  {d === 'any' ? t('全部') : t(DIFFICULTY[d].label)}
                </button>
              ))}
            </div>

            {shown.length === 0 ? (
              <div className="records-empty" data-testid="records-empty">
                <p>{t('還沒有紀錄。點一個關卡出發吧！')}</p>
              </div>
            ) : (
              <>
                <div className="records-total" data-testid="records-total">
                  <span>
                    {t('走過')} <b>{total.runs}</b> {t('趟')}
                  </span>
                  <span>
                    {t('走完')} <b>{total.done}</b> {t('趟')}
                  </span>
                  <span>
                    {t('扶起隊友')} <b>{total.revives}</b> {t('次')}
                  </span>
                  <span>
                    {t('一共走了')} <b>{fmtTime(total.seconds)}</b>
                  </span>
                </div>
                {[...STAGE_ORDER, BABEL_ID].filter((id) => shown.some((r) => r.stageId === id)).map((id) => (
                  <StageRecords key={id} stageId={id} runs={shown.filter((r) => r.stageId === id).reverse()} />
                ))}
              </>
            )}

            {records.length > 0 &&
              (confirmClear ? (
                <p className="records-clear">
                  {t('確定要清除這台裝置上的所有紀錄嗎？清除後無法復原。')}
                  <button
                    className="btn-link danger"
                    data-action="records-clear-yes"
                    onClick={() => {
                      clearRecords();
                      setRecords([]);
                      setConfirmClear(false);
                    }}
                  >
                    {t('清除')}
                  </button>
                  <button className="btn-link" onClick={() => setConfirmClear(false)}>
                    {t('取消')}
                  </button>
                </p>
              ) : (
                <p className="records-clear">
                  <button className="btn-link" data-action="records-clear" onClick={() => setConfirmClear(true)}>
                    {t('清除所有紀錄')}
                  </button>
                </p>
              ))}
          </>
        )}
      </div>
    </main>
  );
}

const PAGE = 5;

function StageRecords({ stageId, runs }: { stageId: string; runs: RunRecord[] }) {
  const [more, setMore] = useState(false);
  const stage = STAGES[stageId];
  if (!stage) return null;
  const done = runs.filter(finished).length;
  // 無限巴別沒有「走完」：改成顯示自己爬過最高的一層
  const top = stageId === BABEL_ID ? Math.max(...runs.map((r) => r.floor ?? 1)) : 0;
  const list = more ? runs : runs.slice(0, PAGE);
  return (
    <section className="records-stage" data-stage={stageId}>
      <h3>
        {t(stage.title)}
        <small>{stageId === BABEL_ID ? t('爬過 {a} 次・最高第 {b} 層', { a: runs.length, b: top }) : t('走過 {a} 趟・走完 {b} 趟', { a: runs.length, b: done })}</small>
      </h3>
      <ul>
        {list.map((r) => (
          <RecordRow key={r.id} r={r} />
        ))}
      </ul>
      {runs.length > PAGE && (
        <button className="btn-link" onClick={() => setMore((m) => !m)}>
          {more ? t('收起') : t('看全部 {n} 筆', { n: runs.length })}
        </button>
      )}
    </section>
  );
}

function RecordRow({ r }: { r: RunRecord }) {
  const role = r.role && isRoleId(r.role) ? r.role : null;
  const label = role ? t(ROLES[role].label) : t('旅人');
  const title = r.run ? travelerCard(r.run, label).title : label;
  return (
    <li className={`records-row ${finished(r) ? 'done' : 'missed'}`}>
      <div className="records-row-head">
        <span className={`records-outcome ${r.stageId === BABEL_ID ? 'babel' : r.outcome}`}>{outcomeLabel(r)}</span>
        <span className={`records-diff ${r.difficulty}`}>{t(DIFFICULTY[r.difficulty].label)}</span>
        <b>{fmtTime(r.seconds)}</b>
        <time dateTime={new Date(r.at).toISOString()}>{fmtDate(r.at)}</time>
      </div>
      <div className="records-row-title">
        {r.nickname && <span className="records-nick">{r.nickname}・</span>}
        {title}
        {r.playerCount > 1 && <span className="records-team">{t('（{n} 人同行）', { n: r.playerCount })}</span>}
      </div>
      <div className="records-row-stats">{statLine(r)}</div>
    </li>
  );
}

function outcomeLabel(r: RunRecord) {
  if (r.stageId === BABEL_ID) return t('第 {n} 層', { n: r.floor ?? 1 });
  switch (r.outcome) {
    case 'arrived':
      return t('走到了');
    case 'timeout':
      return t('時間到了');
    case 'failed':
      return t('沒走完');
    default:
      return t('走完');
  }
}

/** 每一關最有意義的幾個數字（和結算畫面一樣） */
function statLine(r: RunRecord) {
  const s = r.stats;
  const parts: string[] = [];
  if (s.blocked != null || s.lifted != null) {
    if (s.blocked) parts.push(t('替他擋下石頭 {n}', { n: s.blocked }));
    if (s.lifted) parts.push(t('清掉的重擔 {n}', { n: s.lifted }));
  }
  if (s.fed) parts.push(t('分到餅和魚 {n} 人', { n: s.fed }));
  if (s.gathered) parts.push(t('收拾零碎 {n} 份', { n: s.gathered }));
  if (s.rescued) parts.push(t('帶回 {n} 人', { n: s.rescued }));
  if (s.revives) parts.push(t('扶起隊友 {n} 次', { n: s.revives }));
  parts.push(t('驅散黑影 {n}', { n: s.dispelled }));
  if (s.falls) parts.push(t('全隊倒下 {n} 次', { n: s.falls }));
  if (r.level) parts.push(t('第 {n} 級', { n: r.level }));
  return parts.join('・');
}

function summarize(list: RunRecord[]) {
  return list.reduce(
    (a, r) => ({ runs: a.runs + 1, done: a.done + (finished(r) ? 1 : 0), revives: a.revives + (r.stats.revives ?? 0), seconds: a.seconds + r.seconds }),
    { runs: 0, done: 0, revives: 0, seconds: 0 },
  );
}

const fmtTime = (sec: number) => t('{m} 分 {s} 秒', { m: Math.floor(sec / 60), s: String(Math.round(sec) % 60).padStart(2, '0') });

function fmtDate(ms: number) {
  try {
    return new Date(ms).toLocaleString(getLang(), { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return new Date(ms).toLocaleString();
  }
}
