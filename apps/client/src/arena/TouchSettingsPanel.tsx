import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { TOUCH_LIMITS, fullSpeedAt, setTouchSetting, stickOutput, type TouchSettings } from '../game/input/touchSettings';
import { useTouchSettings } from '../game/input/useTouchSettings';
import { VirtualJoystick } from '../ui/VirtualJoystick';
import { setTouchLayout, useTouchLayout } from '../game/input/touchLayout';
import { t } from '../i18n';

type StickReading = { x: number; y: number; push: number; speed: number; dx: number; dy: number; radius: number };
const IDLE: StickReading = { x: 0, y: 0, push: 0, speed: 0, dx: 0, dy: 0, radius: 52 };

const pct = (v: number) => `${Math.round(v * 100)}%`;

const SLIDERS: { key: keyof TouchSettings; label: string; low: string; high: string; hint: string; show: (s: TouchSettings) => string }[] = [
  { key: 'sensitivity', label: t('圓盤靈敏度'), low: t('要推遠'), high: t('輕推就全速'), hint: t('推到多遠才是全速'), show: (s) => t('推到 {0} 全速', { 0: pct(fullSpeedAt(s)) }) },
  { key: 'deadZone', label: t('起步距離'), low: t('一碰就走'), high: t('推遠才走'), hint: t('太小容易誤觸，太大要推比較遠'), show: (s) => pct(s.deadZone) },
  { key: 'stickSize', label: t('圓盤大小'), low: t('小'), high: t('大'), hint: '', show: (s) => pct(s.stickSize) },
  { key: 'buttonSize', label: t('按鈕大小'), low: t('小'), high: t('大'), hint: t('右邊的燈與技能按鈕'), show: (s) => pct(s.buttonSize) },
];

/**
 * 手機・平板的操作設定：左邊是測試區（用和遊戲一樣的換算），右邊是滑桿。
 * 測試區：拖測試圓盤，看速度曲線上自己在哪裡、小角色怎麼走；按測試按鈕，看有沒有按到。
 */
export function TouchSettingsPanel() {
  const s = useTouchSettings();
  const [stick, setStick] = useState<StickReading>(IDLE);

  return (
    <div className="controls-columns touch-columns">
      <div className="touch-test" data-testid="touch-test">
        <h3>{t('測試區')}</h3>
        <p className="panel-note">{t('拖下面的圓盤，看速度曲線上的點與小角色；按右邊的按鈕，看有沒有按到。改了右邊的設定，這裡馬上跟著變。')}</p>
        <div className="touch-test-row">
          <SpeedCurve s={s} stick={stick} />
          <PracticeField stick={stick} />
        </div>
        <p className="touch-readout" data-testid="touch-readout" data-push={stick.push.toFixed(2)} data-speed={stick.speed.toFixed(2)}>
          {t('推出')} <b>{pct(stick.push)}</b>{t('・速度')} <b>{pct(stick.speed)}</b>
          {stick.push > 0 && stick.speed === 0 && <span className="touch-tag">{t('還在起步距離內，不會動')}</span>}
          {stick.speed >= 1 && <span className="touch-tag full">{t('全速')}</span>}
        </p>
        <div className="touch-pads">
          <VirtualJoystick test onOutput={setStick} />
          <TestButtons />
        </div>
      </div>
      <div>
        <h3>{t('手機・平板')}</h3>
        {SLIDERS.map((sl) => (
          <label key={sl.key} className="touch-slider">
            <span className="touch-slider-head">
              <b>{sl.label}</b>
              <span data-testid={`touch-value-${sl.key}`}>{sl.show(s)}</span>
            </span>
            <input
              type="range"
              data-touch={sl.key}
              min={TOUCH_LIMITS[sl.key].min}
              max={TOUCH_LIMITS[sl.key].max}
              step={TOUCH_LIMITS[sl.key].step}
              value={s[sl.key]}
              onChange={(e) => setTouchSetting(sl.key, Number(e.target.value))}
            />
            <span className="touch-slider-ends">
              <small>{sl.low}</small>
              {sl.hint && <small className="touch-slider-hint">{sl.hint}</small>}
              <small>{sl.high}</small>
            </span>
          </label>
        ))}
        <p className="panel-note">{t('設定會記在這台裝置的瀏覽器裡，遊戲中的圓盤與按鈕立刻套用。')}</p>
        <LayoutOptions />
      </div>
    </div>
  );
}

/** 速度曲線：橫軸是推出多遠，縱軸是走多快。灰色是起步距離，綠線是全速的位置，橘點是手指現在的位置 */
function SpeedCurve({ s, stick }: { s: TouchSettings; stick: StickReading }) {
  const W = 150;
  const H = 104;
  const pad = 14;
  const X = (push: number) => pad + push * (W - pad * 2);
  const Y = (speed: number) => H - pad - speed * (H - pad * 2);
  const pts: string[] = [];
  for (let i = 0; i <= 60; i++) {
    const m = i / 60;
    pts.push(`${X(m).toFixed(1)},${Y(stickOutput(m * 100, 0, 100, s).speed).toFixed(1)}`);
  }
  const full = Math.max(s.deadZone + 0.05, fullSpeedAt(s));
  return (
    <svg className="speed-curve" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('速度曲線')} data-testid="speed-curve">
      <rect x={X(0)} y={Y(1)} width={X(s.deadZone) - X(0)} height={Y(0) - Y(1)} className="sc-dead" />
      <line x1={X(full)} x2={X(full)} y1={Y(0)} y2={Y(1)} className="sc-full" />
      <line x1={X(0)} x2={X(1)} y1={Y(0)} y2={Y(0)} className="sc-axis" />
      <line x1={X(0)} x2={X(0)} y1={Y(0)} y2={Y(1)} className="sc-axis" />
      <polyline points={pts.join(' ')} className="sc-line" />
      <circle cx={X(stick.push)} cy={Y(stick.speed)} r={4.5} className="sc-dot" />
      <text x={X(0.5)} y={H - 2} textAnchor="middle">{t('推出多遠 →')}</text>
      <text x={3} y={Y(1) + 3}>{t('快')}</text>
      <text x={X(full) + 2} y={Y(1) + 8} className="sc-full-label">{t('全速')}</text>
    </svg>
  );
}

/** 小練習場：一個小角色照著測試圓盤走（速度和遊戲裡一樣比例），走出邊界會從另一邊出來 */
function PracticeField({ stick }: { stick: StickReading }) {
  const ref = useRef(stick);
  ref.current = stick;
  const [pos, setPos] = useState({ x: 75, y: 52 });
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { x, y } = ref.current;
      if (x || y) {
        setPos((p) => ({ x: (p.x + x * 90 * dt + 150) % 150, y: (p.y + y * 90 * dt + 104) % 104 }));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <svg className="practice-field" viewBox="0 0 150 104" role="img" aria-label={t('練習場')} data-testid="practice-field" data-x={pos.x.toFixed(1)} data-y={pos.y.toFixed(1)}>
      <rect x={0} y={0} width={150} height={104} rx={8} className="pf-ground" />
      {[20, 60, 100, 130].map((x, i) => (
        <path key={i} d={`M${x},${20 + (i % 2) * 50} l3,-6 l3,6`} className="pf-grass" />
      ))}
      <ellipse cx={pos.x} cy={pos.y + 6} rx={7} ry={3} className="pf-shadow" />
      <circle cx={pos.x} cy={pos.y} r={6} className="pf-me" />
    </svg>
  );
}

/** 測試按鈕：和遊戲裡的大小相同。按住「燈」顯示按住多久；「技能二」「技能三」每按一次計一次 */
function TestButtons() {
  const [holding, setHolding] = useState(false);
  const [held, setHeld] = useState(0);
  const [taps, setTaps] = useState({ move: 0, burst: 0 });
  const [flash, setFlash] = useState<'' | 'move' | 'burst'>('');
  const since = useRef(0);
  useEffect(() => {
    if (!holding) return;
    const t = setInterval(() => setHeld(performance.now() - since.current), 50);
    return () => clearInterval(t);
  }, [holding]);
  const tap = (k: 'move' | 'burst') => (e: PointerEvent) => {
    e.preventDefault();
    setTaps((t) => ({ ...t, [k]: t[k] + 1 }));
    setFlash(k);
    setTimeout(() => setFlash(''), 160);
  };
  return (
    <div className="test-buttons" data-testid="test-buttons">
      <div className="test-buttons-small">
        <button className={`act act-dash ${flash === 'move' ? 'hit' : ''}`} data-test-button="move" onPointerDown={tap('move')}>
          {t('技能二')}
          <small data-testid="tap-move">{taps.move}</small>
        </button>
        <button className={`act act-burst ${flash === 'burst' ? 'hit' : ''}`} data-test-button="burst" onPointerDown={tap('burst')}>
          {t('技能三')}
          <small data-testid="tap-burst">{taps.burst}</small>
        </button>
      </div>
      <div
        className={`aimpad ${holding ? 'held' : ''}`}
        data-test-button="lantern"
        role="button"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          since.current = performance.now();
          setHeld(0);
          setHolding(true);
        }}
        onPointerUp={() => setHolding(false)}
        onPointerCancel={() => setHolding(false)}
      >
        <div className="aimpad-knob">
          {holding ? t('按住中') : t('技能一')}
          <small data-testid="held">{(held / 1000).toFixed(1)} {t('秒')}</small>
        </div>
      </div>
    </div>
  );
}

/** 畫面上要不要一直顯示方向圓盤與大絕招按鈕。預設都隱藏，畫面比較乾淨 */
function LayoutOptions() {
  const l = useTouchLayout();
  const opt = <K extends 'stick' | 'burst'>(key: K, value: string, label: string, hint: string) => (
    <button key={value} className={`layout-pick ${l[key] === value ? 'on' : ''}`} data-layout-opt={`${key}-${value}`} onClick={() => setTouchLayout({ [key]: value } as never)}>
      {label}
      <small>{hint}</small>
    </button>
  );
  return (
    <div className="layout-options" data-testid="layout-options">
      <h3>{t('畫面上的圓盤與按鈕')}</h3>
      <p className="layout-label">{t('方向圓盤')}</p>
      <div className="layout-row">
        {opt('stick', 'float', t('隱藏（預設）'), t('手指按在左半邊才出現'))}
        {opt('stick', 'fixed', t('固定顯示'), t('一直在左下角'))}
      </div>
      <p className="layout-label">{t('大絕招（技能三）')}</p>
      <div className="layout-row">
        {opt('burst', 'tap', t('點任意處（預設）'), t('頭上出現「!」時點畫面'))}
        {opt('burst', 'button', t('固定按鈕'), t('一直在右下角'))}
      </div>
    </div>
  );
}
