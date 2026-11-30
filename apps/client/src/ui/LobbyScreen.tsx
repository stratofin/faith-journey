import { useState } from 'react';
import { JOIN_ERROR, ROOM_CODE_LENGTH, type JoinRole } from '@faith/shared';
import { readRole } from '../arena/roleChoice';
import { NetArenaSource, arena } from '../arena/source';
import { StagePicker } from './StagePicker';
import { t } from '../i18n';

const NICK_KEY = 'faith.nickname';
export const readNick = () => {
  try {
    return localStorage.getItem(NICK_KEY) ?? '';
  } catch {
    return '';
  }
};
export const saveNick = (name: string) => {
  try {
    localStorage.setItem(NICK_KEY, name);
  } catch {
    // 無法儲存暱稱不影響遊玩
  }
};

/** 把加入失敗的原因轉成給玩家看的話 */
function describeJoinError(e: unknown): string {
  const code = (e as { code?: number } | null)?.code;
  if (code === JOIN_ERROR.roomFull) return t('這個房間已經有三位玩家了。');
  if (code === JOIN_ERROR.missionStarted) return t('這一趟已經出發，沒辦法中途加入。可以改用投影旁觀。');
  if (code === JOIN_ERROR.spectatorsFull) return t('這個房間的旁觀連線已經滿了。');
  const message = (e as { message?: string } | null)?.message ?? '';
  if (/not found|invalid|locked/i.test(message)) return t('找不到這個房間，請確認代碼。');
  return t('連不上伺服器，請確認網路後再試一次。');
}

/** 同行大廳：開一個房間、用代碼加入，或以投影旁觀加入。 */
export function LobbyScreen({ stageId, onStage, onJoined, onBack }: { stageId: string; onStage: (id: string) => void; onJoined: () => void; onBack: () => void }) {
  const [nickname, setNickname] = useState(readNick);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const name = nickname.trim();
  const codeReady = code.length === ROOM_CODE_LENGTH;

  const connect = async (make: () => Promise<NetArenaSource>) => {
    setBusy(true);
    setError('');
    saveNick(name);
    try {
      arena.current = await make();
      onJoined();
    } catch (e) {
      setError(describeJoinError(e));
      setBusy(false);
    }
  };
  const join = (role: JoinRole) => connect(() => NetArenaSource.join(code, name || t('投影'), role, readRole()));

  return (
    <main className="title">
      <div className="title-card lobby">
        <h2>{t('同行大廳')}</h2>
        <label className="field">
          <span>{t('暱稱')}</span>
          <input value={nickname} maxLength={12} placeholder={t('大家怎麼叫你')} onChange={(e) => setNickname(e.target.value)} autoComplete="off" />
        </label>

        <div className="lobby-columns">
          <section>
            <h3>{t('開一個房間')}</h3>
            <p>{t('建立後把代碼傳給同行的人，最多三個人。')}</p>
            <StagePicker value={stageId} onChange={onStage} />
            <button className="btn-primary" data-action="create" disabled={busy || !name} onClick={() => connect(() => NetArenaSource.create(name, readRole(), stageId))}>
              {t('建立房間')}
            </button>
          </section>

          <section>
            <h3>{t('加入房間')}</h3>
            <input
              className="code-input"
              value={code}
              maxLength={ROOM_CODE_LENGTH}
              placeholder={t('房間代碼')}
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            />
            <button className="btn-primary" data-action="join" disabled={busy || !name || !codeReady} onClick={() => join('player')}>
              {t('加入')}
            </button>
            <button className="btn-ghost solid" data-action="spectate" disabled={busy || !codeReady} onClick={() => join('spectator')}>
              {t('投影旁觀（只看，不操作）')}
            </button>
          </section>
        </div>

        {error && (
          <p className="lobby-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn-link" onClick={onBack} disabled={busy}>
          {t('← 回到標題')}
        </button>
      </div>
    </main>
  );
}
