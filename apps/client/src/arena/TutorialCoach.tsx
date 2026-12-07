import { useEffect, useRef, useState } from 'react';
import type { ControlMode } from '@faith/shared';
import { t } from '../i18n';
import type { ArenaSource } from './source';

/**
 * 互動教學：一張卡片一步一步帶第一次玩的人，做到了才出現下一步。
 * 教學關（stageTutorial）的第二個目標（照散小黑黑）先擋著，教完升級與大絕招才放行。
 * 右上角一直有「跳過教學」。
 */

/** 這台裝置教過了沒（做完或跳過都算） */
const KEY = 'faith-journey.tutorial.v1';
export function tutorialSeen(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return true; // 存不了的瀏覽器不要每次都擋
  }
}
export function markTutorial(how: 'done' | 'skipped') {
  try {
    localStorage.setItem(KEY, how);
  } catch {
    // 沒關係
  }
}

type StepId = 'move' | 'reach' | 'scatter' | 'motes' | 'level' | 'burst' | 'free' | 'arrow';
const ORDER: StepId[] = ['move', 'reach', 'scatter', 'motes', 'level', 'burst', 'free', 'arrow'];

interface Facts {
  moved: number;
  index: number;
  complete: boolean;
  dispelled: number;
  light: number;
  level: number;
  offer: boolean;
  charge: number;
  burstUsed: boolean;
}

const DONE: Record<StepId, (f: Facts) => boolean> = {
  move: (f) => f.moved > 160 || f.index >= 1,
  reach: (f) => f.index >= 1,
  scatter: (f) => f.dispelled >= 3,
  motes: (f) => f.light > 0 || f.level > 1,
  level: (f) => f.level >= 2 && !f.offer,
  burst: (f) => f.burstUsed,
  free: (f) => f.index >= 2,
  arrow: (f) => f.complete,
};

type Gated = ArenaSource & { setGate?: (i: number | null) => void; fillCharge?: () => void };

export function TutorialCoach({
  src,
  hud,
  mode,
  touch,
  burstTap,
  burstKey,
  onSkip,
}: {
  src: Gated;
  hud: { objective: { index: number }; phase: string; run: { level: number; light: number }; me: { charge: number; offer: unknown } | null };
  mode: ControlMode;
  touch: boolean;
  burstTap: boolean;
  burstKey: string;
  onSkip: () => void;
}) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const sawFull = useRef(false);
  const burstUsed = useRef(false);
  const filled = useRef(false);
  const [done, setDone] = useState<Set<StepId>>(new Set());
  const [cheer, setCheer] = useState(0);

  // 一開始：第二個目標（照散小黑黑）先擋住，教完升級與大絕招才放行
  useEffect(() => {
    src.setGate?.(1);
    return () => src.setGate?.(null);
  }, [src]);

  const snap = src.snapshot();
  const me = snap?.players.find((p) => p.id === src.myId);
  if (me && !start.current) start.current = { x: me.x, y: me.y };
  const charge = hud.me?.charge ?? 0;
  if (charge >= 100) sawFull.current = true;
  if (sawFull.current && charge < 60) burstUsed.current = true;
  const facts: Facts = {
    moved: me && start.current ? Math.hypot(me.x - start.current.x, me.y - start.current.y) : 0,
    index: hud.objective.index,
    complete: hud.phase === 'complete',
    dispelled: snap?.stats.dispelled ?? 0,
    light: hud.run.light,
    level: hud.run.level,
    offer: !!hud.me?.offer,
    charge,
    burstUsed: burstUsed.current,
  };
  // 現在這一步：第一個還沒做到的
  const current = ORDER.find((id) => !done.has(id) && !DONE[id](facts)) ?? null;

  useEffect(() => {
    const newly = ORDER.filter((id) => !done.has(id) && DONE[id](facts));
    if (newly.length === 0) return;
    setDone((d) => new Set([...d, ...newly]));
    setCheer(Date.now());
  });

  // 教到大絕招：馬上集滿，頭上出現「!」
  useEffect(() => {
    if (current === 'burst' && !filled.current && charge < 100) {
      filled.current = true;
      src.fillCharge?.();
    }
    // 升級與大絕招都教完了：放行，可以把他救出來、往終點走
    if (current === 'free' || current === 'arrow' || current === null) src.setGate?.(null);
  }, [current, charge, src]);

  const showCheer = cheer > 0 && Date.now() - cheer < 1200;
  const n = current ? ORDER.indexOf(current) + 1 : ORDER.length;

  return (
    <div className="tutorial-coach" data-testid="tutorial-coach" data-step={current ?? 'done'}>
      <div className="tutorial-head">
        <span>{t('教學 {a} / {b}', { a: Math.min(n, ORDER.length), b: ORDER.length })}</span>
        <button className="tutorial-skip" data-action="tutorial-skip" onClick={onSkip}>
          {t('跳過教學 ›')}
        </button>
      </div>
      {current && <p key={current} className="tutorial-text">{stepText(current, facts, mode, touch, burstTap, burstKey)}</p>}
      {showCheer && <span className="tutorial-cheer">{t('✓ 做得好！')}</span>}
    </div>
  );
}

function stepText(id: StepId, f: Facts, mode: ControlMode, touch: boolean, burstTap: boolean, burstKey: string): string {
  switch (id) {
    case 'move':
      return touch ? t('👆 手指按住畫面左半邊，往想去的方向拖，角色就會走。') : t('⌨ 用 W A S D 或方向鍵走走看。');
    case 'reach':
      return t('走到前面發光的圈圈。看不到的時候，跟著畫面上方的箭頭走。');
    case 'scatter':
      return t('小黑黑出現了！靠近它們，角色的燈會自動照散它們，不用按任何鍵。');
    case 'motes':
      return t('小黑黑散去會留下光點。走過去，就會把光點吸過來。');
    case 'level':
      return f.offer ? t('升級了！從三張卡片裡點一張，這一趟的技能就會變強。') : t('繼續照散小黑黑、撿光點。畫面上方的光條集滿就會升級。');
    case 'burst':
      if (mode === 'auto') return t('大絕招集滿了（頭上的「!」）。全自動模式會在小黑黑多的時候自己放出來，靠近小黑黑看看。');
      return touch && burstTap
        ? t('角色頭上出現「!」：大絕招集滿了！點畫面任何地方，放出去。')
        : touch
          ? t('角色頭上出現「!」：大絕招集滿了！按右下角的大按鈕，放出去。')
          : t('角色頭上出現「!」：大絕招集滿了！按 {key} 或右下角的大按鈕，放出去。', { key: burstKey });
    case 'free':
      return t('把從他身上湧出來的小黑黑照散完，幫他脫困。右上角看得到進度。');
    case 'arrow':
      return t('最後一步：跟著畫面上方的箭頭，走到最後的圈圈。每一關都是這樣找下一個目標。');
  }
}
