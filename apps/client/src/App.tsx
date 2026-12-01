import { useCallback, useEffect, useState } from 'react';
import { audio } from './audio/engine';
import type { Difficulty, RoleId } from '@faith/shared';
import { ArenaView } from './arena/ArenaView';
import { LocalArenaSource, arena } from './arena/source';
import { GameView } from './ui/GameView';
import { LobbyScreen, readNick } from './ui/LobbyScreen';
import { RoleScreen } from './ui/RoleScreen';
import { RotateHint } from './ui/RotateHint';
import { TitleScreen } from './ui/TitleScreen';
import { RecordsScreen } from './records/RecordsScreen';
import { readStage } from './ui/StagePicker';
import { t } from './i18n';

type Screen = 'title' | 'role' | 'arena' | 'lobby' | 'tutorial' | 'records';

export function App() {
  const [screen, setScreen] = useState<Screen>('title');
  // 標題、選角色、大廳：播「晨光」；進到遊戲之後由遊戲畫面決定
  useEffect(() => {
    if (screen !== 'arena') audio.setSong('dawn');
  }, [screen]);
  // 按鈕：輕輕的一聲
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('button')) audio.play('click');
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
  const toTitle = useCallback(() => setScreen('title'), []);
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [stageId, setStageId] = useState<string>(readStage);
  const [lastRole, setLastRole] = useState<RoleId | null>(null);

  const enter = (next: Screen) => {
    // 手機上盡量進入全螢幕；不支援（例如 iOS Safari）就維持原樣
    if (next === 'arena' || next === 'tutorial') document.documentElement.requestFullscreen?.().catch(() => {});
    setScreen(next);
  };

  // 單人：先選難度（標題），再選角色，然後出發
  const pickRole = (d: Difficulty) => {
    setDifficulty(d);
    setScreen('role');
  };
  const solo = (role: RoleId) => {
    // 模擬直接在這台裝置上跑，不需要伺服器
    setLastRole(role);
    arena.current = new LocalArenaSource(readNick() || t('旅人'), difficulty, role, stageId);
    enter('arena');
  };
  // 特別關卡時間到了：用同樣的難度與角色再走一次
  const retry = () => {
    if (!lastRole) return toTitle();
    arena.current = new LocalArenaSource(readNick() || t('旅人'), difficulty, lastRole, stageId);
    setScreen('title');
    setTimeout(() => setScreen('arena'), 0);
  };

  return (
    <>
      {screen === 'title' && (
        <TitleScreen stageId={stageId} onStage={setStageId} onSolo={pickRole} onLobby={() => enter('lobby')} onTutorial={() => enter('tutorial')} onRecords={() => setScreen('records')} />
      )}
      {screen === 'role' && <RoleScreen difficulty={difficulty} stageId={stageId} onStart={solo} onBack={toTitle} />}
      {screen === 'arena' && <ArenaView onExit={toTitle} onRetry={retry} />}
      {screen === 'lobby' && <LobbyScreen stageId={stageId} onStage={setStageId} onJoined={() => enter('arena')} onBack={toTitle} />}
      {screen === 'tutorial' && <GameView onExit={toTitle} />}
      {screen === 'records' && <RecordsScreen onBack={toTitle} />}
      <RotateHint />
    </>
  );
}
