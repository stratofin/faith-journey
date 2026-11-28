import { useRef, useState, type PointerEvent } from 'react';
import { input } from '../game/input/InputState';
import { stickOutput, stickRadius } from '../game/input/touchSettings';
import { useTouchSettings } from '../game/input/useTouchSettings';
import type { TouchLayout } from '../game/input/touchLayout';

/** 畫面左邊這一部分按下去是方向；右邊按下去是大絕招 */
const LEFT_PART = 0.55;

/**
 * 手機・平板的觸控層：鋪滿遊戲畫面，在介面按鈕的下面。
 * - 方向（layout.stick = 'float'）：手指在畫面偏左的地方按下，那裡出現一個 60% 透明度的圓盤；拖動就走，放開就消失。
 * - 大絕招（layout.burst = 'tap'，canBurst）：已經有一根手指在控制方向時，再點任何地方；
 *   或直接點畫面偏右的地方。集滿了才會放（頭上有「!」）。
 */
export function TouchLayer({ layout, canBurst, burstReady }: { layout: TouchLayout; canBurst: boolean; burstReady: boolean }) {
  const settings = useTouchSettings();
  const R = stickRadius(settings);
  const stickId = useRef<number | null>(null);
  const [stick, setStick] = useState<{ ox: number; oy: number; dx: number; dy: number } | null>(null);
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number; ok: boolean }[]>([]);

  const tapBurst = (x: number, y: number) => {
    if (!canBurst) return;
    if (burstReady) input.press('burst');
    const id = performance.now();
    setRipples((r) => [...r.slice(-3), { id, x, y, ok: burstReady }]);
    setTimeout(() => setRipples((r) => r.filter((q) => q.id !== id)), 450);
  };

  const move = (e: PointerEvent, ox: number, oy: number) => {
    let dx = e.clientX - ox;
    let dy = e.clientY - oy;
    const l = Math.hypot(dx, dy);
    if (l > R) {
      dx = (dx / l) * R;
      dy = (dy / l) * R;
    }
    const out = stickOutput(dx, dy, R, settings);
    input.stickX = out.x;
    input.stickY = out.y;
    setStick({ ox, oy, dx, dy });
  };

  const release = (e: PointerEvent) => {
    if (e.pointerId !== stickId.current) return;
    stickId.current = null;
    input.stickX = 0;
    input.stickY = 0;
    setStick(null);
  };

  return (
    <div
      className="touch-layer"
      data-testid="touch-layer"
      data-stick={layout.stick}
      data-burst={layout.burst}
      onPointerDown={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const leftSide = e.clientX - rect.left < rect.width * LEFT_PART;
        if (layout.stick === 'float' && stickId.current === null && leftSide) {
          stickId.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e, e.clientX, e.clientY);
          return;
        }
        if (layout.burst === 'tap') tapBurst(e.clientX - rect.left, e.clientY - rect.top);
      }}
      onPointerMove={(e) => {
        if (e.pointerId === stickId.current && stick) move(e, stick.ox, stick.oy);
      }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      {stick && (
        <div className="float-stick" data-testid="float-stick" style={{ left: stick.ox, top: stick.oy, width: R * 2 + 36, height: R * 2 + 36 }}>
          <i style={{ transform: `translate(calc(-50% + ${stick.dx}px), calc(-50% + ${stick.dy}px))` }} />
        </div>
      )}
      {ripples.map((r) => (
        <span key={r.id} className={`tap-ripple ${r.ok ? 'ok' : ''}`} style={{ left: r.x, top: r.y }} />
      ))}
    </div>
  );
}
