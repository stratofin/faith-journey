import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { keyLabel } from '../game/input/bindings';
import { input } from '../game/input/InputState';
import { stickOutput, stickRadius } from '../game/input/touchSettings';
import { useBindings } from '../game/input/useBindings';
import { useTouchSettings } from '../game/input/useTouchSettings';

/**
 * 左側的方向圓盤。
 * - 手機、平板：用手指拖。
 * - 電腦：可以用滑鼠按住拖；四個方向的按鍵標在圓盤的上下左右（showKeys），
 *   用鍵盤移動時，中間的圓鈕也會跟著偏過去，看得出現在按的是哪個方向。
 * 生存關卡用兩個方向；舊版橫向卷軸只讀水平方向。
 */
export function VirtualJoystick({
  showKeys = false,
  test = false,
  onOutput,
}: {
  showKeys?: boolean;
  /** 設定畫面裡的測試圓盤：不操作角色，只把結果交給 onOutput */
  test?: boolean;
  onOutput?: (o: { x: number; y: number; push: number; speed: number; dx: number; dy: number; radius: number }) => void;
}) {
  const settings = useTouchSettings();
  const RADIUS = stickRadius(settings);
  const base = useRef<HTMLDivElement>(null);
  const pointerId = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [keys, setKeys] = useState({ x: 0, y: 0 });
  const bindings = useBindings();

  // 鍵盤移動時讓圓鈕跟著動（只是顯示；真正的操作在 keyboard.ts）
  useEffect(() => {
    if (!showKeys) return;
    const sync = () => setKeys((k) => (k.x === input.keyX && k.y === input.keyY ? k : { x: input.keyX, y: input.keyY }));
    const later = () => setTimeout(sync, 0); // 等 keyboard.ts 先更新
    window.addEventListener('keydown', later);
    window.addEventListener('keyup', later);
    window.addEventListener('blur', later);
    return () => {
      window.removeEventListener('keydown', later);
      window.removeEventListener('keyup', later);
      window.removeEventListener('blur', later);
    };
  }, [showKeys]);

  const update = (e: PointerEvent) => {
    const rect = base.current!.getBoundingClientRect();
    let dx = e.clientX - (rect.left + rect.width / 2);
    let dy = e.clientY - (rect.top + rect.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > RADIUS) {
      dx = (dx / len) * RADIUS;
      dy = (dy / len) * RADIUS;
    }
    setKnob({ x: dx, y: dy });
    // 推出起步距離就開始走，推到設定的位置就是全速（換算見 touchSettings.ts，可在設定裡調）
    const out = stickOutput(dx, dy, RADIUS, settings);
    onOutput?.({ ...out, dx, dy, radius: RADIUS });
    if (test) return;
    input.stickX = out.x;
    input.stickY = out.y; // 橫向卷軸的場景不讀 Y
  };

  const release = () => {
    pointerId.current = null;
    setKnob({ x: 0, y: 0 });
    onOutput?.({ x: 0, y: 0, push: 0, speed: 0, dx: 0, dy: 0, radius: RADIUS });
    if (test) return;
    input.stickX = 0;
    input.stickY = 0;
  };

  // 手指或滑鼠正在拖的時候以它為準；否則顯示鍵盤的方向
  const dragging = knob.x !== 0 || knob.y !== 0;
  const kLen = Math.hypot(keys.x, keys.y) || 1;
  const shown = dragging ? knob : { x: (keys.x / kLen) * RADIUS * 0.7, y: (keys.y / kLen) * RADIUS * 0.7 };

  return (
    <div
      ref={base}
      className={`joystick ${test ? 'joystick-test' : ''}`}
      data-testid={test ? 'test-joystick' : 'joystick'}
      onPointerDown={(e) => {
        pointerId.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        update(e);
      }}
      onPointerMove={(e) => pointerId.current === e.pointerId && update(e)}
      onPointerUp={release}
      onPointerCancel={release}
    >
      {showKeys && (
        <>
          <kbd className={`joy-key up ${keys.y < 0 ? 'on' : ''}`}>{keyLabel(bindings.up)}</kbd>
          <kbd className={`joy-key left ${keys.x < 0 ? 'on' : ''}`}>{keyLabel(bindings.left)}</kbd>
          <kbd className={`joy-key down ${keys.y > 0 ? 'on' : ''}`}>{keyLabel(bindings.down)}</kbd>
          <kbd className={`joy-key right ${keys.x > 0 ? 'on' : ''}`}>{keyLabel(bindings.right)}</kbd>
        </>
      )}
      <div className="joystick-knob" style={{ transform: `translate(${shown.x}px, ${shown.y}px)` }} />
    </div>
  );
}
