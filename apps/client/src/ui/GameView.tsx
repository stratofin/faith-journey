import { useEffect, useRef } from 'react';
import { createGame } from '../game/createGame';
import { input } from '../game/input/InputState';
import { ActionButtons } from './ActionButtons';
import { DialogBox } from './DialogBox';
import { bus } from '../bridge/EventBus';
import { Hud } from './Hud';
import { PanelHost } from './PanelHost';
import { VirtualJoystick } from './VirtualJoystick';

/** 遊戲畫面：底層是 Phaser 畫布，上層是 React 的觸控操作與資訊介面 */
export function GameView({ onExit }: { onExit: () => void }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const game = createGame(host.current!, 'tutorial');
    const off = bus.on('panel:closed', ({ id, result }) => {
      if (id === 'complete' && result === 'exit') onExit();
    });
    return () => {
      off();
      input.reset();
      game.destroy(true);
    };
  }, [onExit]);

  return (
    <div className="game-root">
      <div ref={host} className="game-canvas" />
      <div className="overlay">
        <Hud onExit={onExit} />
        <VirtualJoystick />
        <ActionButtons />
        <DialogBox />
        <PanelHost />
      </div>
    </div>
  );
}
