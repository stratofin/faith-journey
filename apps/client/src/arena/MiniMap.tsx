import type { ObjectiveDef, StageDef, Vec } from '@faith/shared';
import { t } from '../i18n';

export interface MiniMapData {
  /** 目前進行到第幾個目標（從 0 算；全部完成時等於目標總數） */
  index: number;
  /** 目前這個目標的進度 0～1（救人、守住燈臺才有意義） */
  progress: number;
  players: { id: string; x: number; y: number; down: boolean }[];
  /** 還被困住、等人去救的人 */
  trapped: Vec[];
  /** 特別關卡：耶穌在哪裡 */
  jesus?: Vec | null;
  /** 掉在地上的聖經 */
  bibles?: Vec[];
}

/** 一個目標在地圖上的位置（救人有好幾個點） */
function pointsOf(o: ObjectiveDef, stage: StageDef): Vec[] {
  if (o.kind === 'rescue') return o.npcs;
  if (o.kind === 'event') return [o.npc];
  if (o.kind === 'escort') return [stage.escort?.path[o.until] ?? stage.start];
  if (o.kind === 'deliver') return [o.source];
  if (o.kind === 'purge') return [o.npc];
  if (o.kind === 'steady') return [stage.boat ? { x: stage.boat.deck.x + stage.boat.deck.w / 2, y: stage.boat.deck.y + stage.boat.deck.h / 2 } : stage.start];
  if (o.kind === 'gather') return [o.items[0] ?? stage.start];
  if (o.kind === 'survive') return [stage.start];
  return [o.zone];
}

const KIND_LABEL: Record<ObjectiveDef['kind'], string> = { reach: t('抵達'), rescue: t('救人'), event: t('回應'), hold: t('守住'), escort: t('陪伴'), deliver: t('分餅'), gather: t('收拾'), purge: t('照散'), steady: t('穩住'), survive: t('撐住') };

/**
 * 左上角任務下面的小地圖。半透明，像浮水印一樣疊在畫面上，不擋操作。
 * 顯示：整張地圖的範圍、自己與隊友的位置、每一個任務點（做完的、現在的、還沒到的），以及任務進度。
 * 不顯示黑影與陷阱：那些要自己看畫面。
 */
export function MiniMap({ stage, data, myId }: { stage: StageDef; data: MiniMapData; myId: string }) {
  const { width: W, height: H } = stage;
  const unit = W / 132; // 地圖上 1px 相當於幾個世界單位
  const total = stage.objectives.length;
  const current = stage.objectives[data.index];
  const detail =
    !current
      ? t('全部完成')
      : current.kind === 'rescue'
        ? t('救人 {0} / {1}', { 0: current.npcs.length - data.trapped.length, 1: current.npcs.length })
        : current.kind === 'hold'
          ? t('守住 {0}%', { 0: Math.round(data.progress * 100) })
          : current.kind === 'escort'
            ? t('這一段 {0}%', { 0: Math.round(data.progress * 100) })
            : current.kind === 'deliver' || current.kind === 'gather' || current.kind === 'purge' || current.kind === 'steady'
              ? `${KIND_LABEL[current.kind]} ${Math.round(data.progress * 100)}%`
            : KIND_LABEL[current.kind];
  const escort = stage.escort;

  return (
    <div className="minimap" data-testid="minimap" data-index={data.index} aria-label={t('任務進度 {0} / {1}', { 0: Math.min(data.index + 1, total), 1: total })}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-hidden>
        <rect x={0} y={0} width={W} height={H} rx={unit * 6} className="mm-ground" />
        {/* 任務路線：依順序把任務點連起來（特別關卡：耶穌走的路） */}
        <polyline
          className="mm-route"
          strokeWidth={unit * (escort ? 2 : 1.2)}
          strokeDasharray={escort ? undefined : `${unit * 3} ${unit * 3}`}
          points={(escort ? escort.path : [stage.start, ...stage.objectives.map((o) => pointsOf(o, stage)[0]!)]).map((p) => `${p.x},${p.y}`).join(' ')}
        />
        {stage.objectives.map((o, i) => {
          const state = i < data.index ? 'done' : i === data.index ? 'now' : 'next';
          // 正在救人時，只標出還沒救到的人
          const pts = state === 'now' && o.kind === 'rescue' ? data.trapped : pointsOf(o, stage);
          return pts.map((p, k) => (
            <g key={`${i}-${k}`} className={`mm-point ${state}`} data-state={state}>
              {state === 'now' && <circle cx={p.x} cy={p.y} r={unit * 7} className="mm-pulse" />}
              <circle cx={p.x} cy={p.y} r={unit * (state === 'now' ? 4.2 : 3.2)} strokeWidth={unit * 1.1} />
              {state !== 'now' && k === 0 && (
                <text x={p.x} y={p.y + unit * 2.2} fontSize={unit * 6} textAnchor="middle">
                  {state === 'done' ? '✓' : i + 1}
                </text>
              )}
            </g>
          ));
        })}
        {data.bibles?.map((b, i) => (
          <rect key={`b${i}`} className="mm-bible" x={b.x - unit * 2.4} y={b.y - unit * 3} width={unit * 4.8} height={unit * 6} rx={unit} strokeWidth={unit} />
        ))}
        {data.jesus && (
          <g className="mm-jesus" data-testid="minimap-jesus">
            <circle cx={data.jesus.x} cy={data.jesus.y} r={unit * 5} />
            {/* 十字架只畫給耶穌；浪子回家畫一個小圓點 */}
            {escort?.walker ? (
              <circle cx={data.jesus.x} cy={data.jesus.y} r={unit * 1.8} strokeWidth={unit * 1.3} />
            ) : (
              <path d={`M${data.jesus.x},${data.jesus.y - unit * 3.4} v${unit * 6.8} M${data.jesus.x - unit * 2.4},${data.jesus.y - unit * 1.4} h${unit * 4.8}`} strokeWidth={unit * 1.3} />
            )}
          </g>
        )}
        {data.players.map((p) => (
          <circle
            key={p.id}
            cx={p.x}
            cy={p.y}
            r={unit * (p.id === myId ? 3.6 : 3)}
            strokeWidth={unit * 1.2}
            className={`mm-player ${p.id === myId ? 'me' : ''} ${p.down ? 'down' : ''}`}
          />
        ))}
      </svg>
      <p className="mm-progress">
        <span className="mm-pips">
          {stage.objectives.map((_, i) => (
            <i key={i} className={i < data.index ? 'done' : i === data.index ? 'now' : ''} />
          ))}
        </span>
        <span data-testid="minimap-detail">{detail}</span>
      </p>
    </div>
  );
}
