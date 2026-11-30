import { useEffect, useRef, useState } from 'react';
import {
  EKKLESIA_DIMENSIONS,
  EKKLESIA_DIMENSION_LABELS,
  EKKLESIA_STAGE_LABELS,
  SIGNALS,
  SIGNAL_COOLDOWN_MS,
  DIFFICULTY,
  ROLES,
  type RoleId,
  TEAM_SIZE,
  type ArenaInput,
  type ArenaSettlement,
  type ArenaSnapshot,
  type SourcedText,
  type StageDef,
  type EkklesiaDimension,
  type EkklesiaStage,
  type ControlMode,
  type Loadout,
  type RunSnap,
  type UpgradeId,
  HARD_FALL_LIMIT,
} from '@faith/shared';
import { createGame } from '../game/createGame';
import { input } from '../game/input/InputState';
import { keyLabel } from '../game/input/bindings';
import { attachKeyboard } from '../game/input/keyboard';
import { useBindings } from '../game/input/useBindings';
import { VirtualJoystick } from '../ui/VirtualJoystick';
import { AimPad } from './AimPad';
import { LevelUpCard, LoadoutRow } from './LevelUpCard';
import { ShareCard } from './ShareCard';
import { useControlMode } from '../game/input/controlMode';
import { isTouchDevice, useTouchLayout } from '../game/input/touchLayout';
import { TouchLayer } from '../ui/TouchLayer';

import { ControlsPanel } from './ControlsPanel';
import { EventOverlay } from './EventOverlay';
import { MiniMap, type MiniMapData } from './MiniMap';
import { RolePicker } from './RolePicker';
import { saveRole } from './roleChoice';
import { arena, type ConnectionStatus, type LobbyInfo } from './source';

/** 介面每秒更新約 10 次，只取自己用得到的資料 */
interface Hud {
  phase: ArenaSnapshot['phase'];
  difficulty: ArenaSnapshot['difficulty'];
  eventId: string | null;
  objective: ArenaSnapshot['objective'];
  me: {
    hp: number;
    down: boolean;
    charge: number;
    dashReady: number;
    dashCount: number;
    role: RoleId | null;
    hidden: boolean;
    blessed: number;
    mode: ControlMode;
    offer: { offerId: number; choices: UpgradeId[] } | null;
    offers: number;
    loadout: Loadout;
  } | null;
  /** 這一趟的光點與等級（全隊共用） */
  run: RunSnap;
  team: { id: string; name: string; hp: number; down: boolean }[];
  /** 目標在畫面上的方向（度）與距離；目標就在附近時為 null */
  arrow: { angle: number; far: number } | null;
  allDown: boolean;
  map: MiniMapData;
  /** 特別關卡：耶穌、時間、重擔 */
  escort: { timeLeft: number; progress: number; load: number; stopAt: number; resumeAt: number; stopped: boolean; stones: number; simon: boolean } | null;
  /** 船搖晃的程度（第二章） */
  sway: number;
  /** 困難：還有幾次全隊倒下的機會 */
  fallsLeft: number | null;
  /** 特別關卡：耶穌經過有經文依據的人物時，在畫面上方顯示經文 */
  caption: SourcedText | null;
}

/** 特別關卡：最後一個經過的、有經文依據的路旁人物 */
function captionAt(stage: StageDef, x: number): SourcedText | null {
  let best: SourcedText | null = null;
  for (const c of stage.escort?.crowd ?? []) {
    if (c.line?.source !== 'scripture') continue;
    if (x > c.x - 260 && x < c.x + 520) best = c.line;
  }
  return best;
}

function toHud(s: ArenaSnapshot, myId: string, stage: StageDef): Hud {
  const me = s.players.find((p) => p.id === myId) ?? null;
  let arrow: Hud['arrow'] = null;
  const from = me ?? s.players[0];
  if (from && s.objective.target) {
    const dx = s.objective.target.x - from.x;
    const dy = s.objective.target.y - from.y;
    const far = Math.hypot(dx, dy);
    if (far > 190) arrow = { angle: (Math.atan2(dy, dx) * 180) / Math.PI, far: Math.round(far / 10) };
  }
  return {
    phase: s.phase,
    difficulty: s.difficulty,
    eventId: s.eventId,
    objective: s.objective,
    me: me && {
      hp: me.hp,
      down: me.down,
      charge: me.charge,
      dashReady: me.dashReady,
      dashCount: me.dashCount,
      role: me.role,
      hidden: me.hidden,
      blessed: me.blessed,
      mode: me.mode,
      offer: me.offer,
      offers: me.offers,
      loadout: me.loadout,
    },
    run: s.run,
    team: s.players.map((p) => ({ id: p.id, name: p.role ? `${p.name}・${ROLES[p.role].label}` : p.name, hp: p.hp, down: p.down })),
    arrow,
    allDown: s.players.length > 0 && s.players.every((p) => p.down),
    // 小地圖用：位置取整到 20，避免每一小步都重畫介面
    map: {
      index: s.objective.index,
      progress: Math.round(s.objective.progress * 20) / 20,
      players: s.players.map((p) => ({ id: p.id, x: Math.round(p.x / 20) * 20, y: Math.round(p.y / 20) * 20, down: p.down })),
      trapped: s.npcs.filter((n) => n.state === 'trapped').map((n) => ({ x: n.x, y: n.y })),
      jesus: s.escort ? { x: Math.round(s.escort.x / 20) * 20, y: Math.round(s.escort.y / 20) * 20 } : null,
      bibles: s.bibles.map((b) => ({ x: b.x, y: b.y })),
    },
    escort: s.escort && {
      timeLeft: s.escort.timeLeft,
      progress: Math.round(s.escort.progress * 100) / 100,
      load: s.escort.load,
      stopAt: s.escort.stopAt,
      resumeAt: s.escort.resumeAt,
      stopped: s.escort.stopped,
      stones: s.escort.stones,
      simon: s.escort.simon,
    },
    // 豬群衝下山坡時（馬可福音 5:13），經文用文字顯示在畫面下方
    sway: Math.round(s.sway * 10) / 10,
    fallsLeft: s.fallsLeft,
    caption: s.escort ? captionAt(stage, s.escort.x) : stage.herd && s.objective.index === stage.herd.runAt ? stage.herd.verse : null,
  };
}

/** 新玩法第一次出現時的說明（每台裝置只出現一次；完整說明在 ⚙ 第一頁） */
const HOW_TO: Record<string, string> = {
  steady: '小黑黑會從海裡爬上船。船上太多，船就會一直搖晃、把人推來推去。在甲板上來回跑，把它們照散，讓船穩下來。',
  purge: '小黑黑會從他身上一直湧出來。站在他身邊把它們照散，數量夠了就完成。小黑黑不是他，是困住他的東西。',
  deliver: '走進耶穌身邊的光圈拿餅和魚（最多 4 份），走到坐著的人旁邊就會分出去。被黑影碰到會掉一份。',
  gather: '走過地上的零碎就會撿起來，全部撿完就完成。',
  walker: '陪在他身邊。念頭（小黑黑）攀到他身上會讓他越走越慢，太多就停下來，要用光照散。',
};
const HOW_TO_KEY = 'faith-journey.howto.v1';
function seenHowTo(kind: string): boolean {
  try {
    return (JSON.parse(localStorage.getItem(HOW_TO_KEY) ?? '[]') as string[]).includes(kind);
  } catch {
    return false;
  }
}
function markHowTo(kind: string) {
  try {
    const seen = JSON.parse(localStorage.getItem(HOW_TO_KEY) ?? '[]') as string[];
    localStorage.setItem(HOW_TO_KEY, JSON.stringify([...new Set([...seen, kind])]));
  } catch {
    // 存不了也沒關係：下次再提示一次
  }
}

const fmtTime = (sec: number) => `${Math.floor(sec / 60)} 分 ${String(sec % 60).padStart(2, '0')} 秒`;
const fmtClock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/** 生存關卡的畫面。單人、連線、投影旁觀共用。 */
export function ArenaView({ onExit, onRetry }: { onExit: () => void; onRetry?: () => void }) {
  const src = arena.current!;
  const spectator = src.role === 'spectator';
  const host = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [lobby, setLobby] = useState<LobbyInfo | null>(src.lobby());
  const [status, setStatus] = useState<ConnectionStatus>('connected');
  const [settlement, setSettlement] = useState<ArenaSettlement | null>(null);
  const [copied, setCopied] = useState(false);
  const [signalsOpen, setSignalsOpen] = useState(false);
  const [cooling, setCooling] = useState(false);
  // 一旦偵測到有人按鍵盤，就顯示按鍵提示（有滑鼠的裝置本來就會顯示）
  const [keyboard, setKeyboard] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const layout = useTouchLayout();
  const [touch] = useState(isTouchDevice);
  /** 新玩法第一次出現時（這台裝置），多跳一行怎麼玩的提示 */
  const [howTo, setHowTo] = useState<{ key: number; text: string } | null>(null);
  /** 換到新的任務時，畫面上方短暫出現一行提示（完整說明在 ⚙ 的第一頁） */
  const [newGoal, setNewGoal] = useState<{ key: number; text: string } | null>(null);
  const goalIndex = useRef(-1);
  useEffect(() => {
    if (!hud || hud.objective.kind === 'done') return;
    if (hud.objective.index === goalIndex.current) return;
    goalIndex.current = hud.objective.index;
    setNewGoal({ key: Date.now(), text: hud.objective.text });
    const t = setTimeout(() => setNewGoal(null), 4500);
    // 新玩法：第一次遇到時說明怎麼玩
    const kind = src.stage.escort?.walker && hud.objective.kind === 'escort' ? 'walker' : hud.objective.kind;
    const tip = HOW_TO[kind];
    let t2: ReturnType<typeof setTimeout> | undefined;
    if (tip && !seenHowTo(kind)) {
      markHowTo(kind);
      setHowTo({ key: Date.now(), text: tip });
      t2 = setTimeout(() => setHowTo(null), 9000);
    }
    return () => {
      clearTimeout(t);
      if (t2) clearTimeout(t2);
    };
  }, [hud?.objective.index]); // eslint-disable-line react-hooks/exhaustive-deps
  const [shareOpen, setShareOpen] = useState(false);
  /** 每受傷一次加一：換 key 讓受傷的光重新播放 */
  const [hurtPulse, setHurtPulse] = useState(0);
  /** 撿到聖經時跳出來的經文（自己撿到的；投影畫面每一本都顯示）；別人撿到只顯示一行提示 */
  const [verse, setVerse] = useState<{ key: number; verse: SourcedText } | null>(null);
  const [teamBible, setTeamBible] = useState<{ key: number; name: string } | null>(null);
  const bindings = useBindings();
  const skills = hud?.me?.role ? ROLES[hud.me.role].skills : null;
  // 操作模式：以模擬裡的為準（連線時是伺服器確認過的），還沒有快照時用這台裝置的設定
  const localMode = useControlMode();
  const mode: ControlMode = hud?.me?.mode ?? localMode;
  const pickUpgrade = (offerId: number, choice: UpgradeId) => {
    src.pickUpgrade(offerId, choice);
    input.reset();
  };

  // 開著操作設定時：單人暫停；連線不能暫停（其他人還在玩），畫面上會說明
  useEffect(() => {
    src.setPaused(controlsOpen);
    if (controlsOpen) input.reset();
    return () => src.setPaused(false);
  }, [src, controlsOpen]);

  useEffect(() => {
    const game = createGame(host.current!, 'arena');
    const offs = [
      src.onLobby(setLobby),
      src.onStatus(setStatus),
      src.onSettlement(setSettlement),
      // 自己受傷：畫面四周泛起一圈暗紅的光，很快淡掉（取代畫面晃動）
      src.onEvents((events) => {
        if (events.some((e) => e.type === 'hurt' && e.id === src.myId)) setHurtPulse((n) => n + 1);
        for (const e of events) {
          if (e.type !== 'scripture') continue;
          if (e.id === src.myId || src.role === 'spectator') setVerse({ key: Date.now(), verse: e.verse });
          else setTeamBible({ key: Date.now(), name: e.name });
        }
      }),
    ];
    if (!spectator) {
      offs.push(attachKeyboard());
      const seen = () => setKeyboard(true);
      window.addEventListener('keydown', seen, { once: true });
      offs.push(() => window.removeEventListener('keydown', seen));
    }

    // 介面資料：固定間隔讀取快照
    let lastKey = '';
    const hudTimer = setInterval(() => {
      const snap = src.snapshot();
      if (!snap) return;
      const next = toHud(snap, src.myId, src.stage);
      const key = JSON.stringify(next);
      if (key !== lastKey) {
        lastKey = key;
        setHud(next);
      }
    }, 100);

    // 操作不在這裡送：場景每一格畫面讀一次輸入並交給 src.frame()，按下去的同一格就生效（見 ArenaScene.update）

    return () => {
      offs.forEach((off) => off());
      clearInterval(hudTimer);
      input.reset();
      game.destroy(true);
    };
  }, [src, spectator]);

  // 離開只在玩家明確要離開時做（開發模式會把 effect 多跑一次，不能放在清理函式裡）
  const exit = () => {
    arena.current = null;
    src.stop();
    onExit();
  };

  const copyCode = async () => {
    if (!lobby) return;
    try {
      await navigator.clipboard.writeText(lobby.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // 不能寫入剪貼簿時，代碼仍然顯示在畫面上
    }
  };

  const sendSignal = (id: (typeof SIGNALS)[number]['id']) => {
    src.signal(id);
    setSignalsOpen(false);
    setCooling(true);
    setTimeout(() => setCooling(false), SIGNAL_COOLDOWN_MS);
  };

  const waiting = src.online && lobby?.phase === 'gathering';
  const playing = hud && !waiting && !settlement;
  const isHost = lobby?.hostId === src.myId;
  const myCharacter = lobby?.players.find((p) => p.id === src.myId)?.character;

  return (
    <div className={`game-root arena ${spectator ? 'spectator' : ''} ${keyboard ? 'has-keyboard' : ''}`}>
      {hurtPulse > 0 && <div key={hurtPulse} className="hurt-glow" data-testid="hurt-glow" aria-hidden />}
      <div ref={host} className="game-canvas" />
      <div className="overlay">
        {/* 觸控層放第一個：畫在所有介面按鈕下面 */}
        {!spectator && touch && (
          <TouchLayer layout={layout} canBurst={mode === 'assist' && !!hud?.me && !hud.me.down} burstReady={!!hud?.me && hud.me.charge >= 100} />
        )}
        {playing && (
          <div className="hud-left">
          <div className="hud-mini" data-testid="hud-mini">
            {hud.escort && (
              <div className="escort-hud" data-testid="escort-hud">
                <span className={`escort-time ${hud.escort.timeLeft <= 60 ? 'low' : ''}`} data-testid="escort-time">
                  ⏳ {fmtClock(hud.escort.timeLeft)}
                </span>
                <span className={`escort-load ${hud.escort.stopped ? 'stopped' : ''}`} data-testid="escort-load">
                  重擔 {hud.escort.load} / {hud.escort.stopAt}
                </span>
              </div>
            )}
            {hud.fallsLeft !== null && (
              <div className={`falls-hud ${hud.fallsLeft <= 1 ? 'last' : ''}`} data-testid="falls-left" title="困難：全隊倒下的次數用完，這一趟就要重來">
                <span>機會</span>
                {Array.from({ length: HARD_FALL_LIMIT }, (_, i) => (
                  <i key={i} className={i < hud.fallsLeft! ? 'on' : ''} />
                ))}
              </div>
            )}
            {src.stage.boat && (
              <div className={`sway-hud ${hud.sway >= 0.5 ? 'rocking' : ''}`} data-testid="sway">
                <span>{hud.sway >= 0.5 ? '船在搖晃' : '船很穩'}</span>
                <span className="bar sway-bar">
                  <i style={{ width: `${Math.min(100, (hud.sway / 1.5) * 100)}%` }} />
                </span>
              </div>
            )}
            <ul className="team">
              {hud.team.map((p) => (
                <li key={p.id} className={p.down ? 'down' : ''}>
                  <span>{p.name}</span>
                  <span className="bar hp">
                    <i style={{ width: `${p.hp}%` }} className={p.hp <= 35 ? 'low' : ''} />
                  </span>
                  {p.down && <b>倒下</b>}
                </li>
              ))}
            </ul>
          </div>
          <MiniMap stage={src.stage} data={hud.map} myId={src.myId} />
          {hud.me && <LoadoutRow loadout={hud.me.loadout} />}
          </div>
        )}

        {/* 光點條：畫面最上緣，全隊共用 */}
        {playing && (
          <div className="light-bar" data-testid="light-bar" aria-label={`第 ${hud.run.level} 級，光點 ${hud.run.light} / ${hud.run.nextAt}`}>
            <i style={{ width: `${Math.min(100, (hud.run.light / hud.run.nextAt) * 100)}%` }} />
            <b>Lv {hud.run.level}</b>
          </div>
        )}

        <div className="hud-top-right">
          {spectator && <span className="hud-chip">投影旁觀</span>}
          {!spectator && (
            <button className="hud-exit hud-gear" data-action="controls" onClick={() => setControlsOpen(true)} aria-label="暫停與設定" title="暫停與設定（任務說明、操作設定、離開）">
              ⚙
            </button>
          )}
          {spectator && (
            <button className="hud-exit" onClick={exit} aria-label="離開">
              ✕
            </button>
          )}
        </div>

        {/* 目標不在畫面附近時，指出方向 */}
        {playing && hud.arrow && hud.phase === 'playing' && (
          <div className="target-arrow" aria-hidden>
            <i style={{ transform: `rotate(${hud.arrow.angle}deg)` }}>➤</i>
            <span>{hud.arrow.far} 步</span>
          </div>
        )}

        {playing && !spectator && hud.me?.hidden && <div className="toast hide-toast" data-testid="hidden">躲起來了，黑影找不到你</div>}
        {playing && !spectator && hud.me && hud.me.blessed > 0 && (
          <div className="blessed-chip" data-testid="blessed">
            📖 無敵 <b>{hud.me.blessed}</b> 秒
          </div>
        )}
        {playing && verse && <VerseCard key={verse.key} verse={verse.verse} onClose={() => setVerse(null)} />}
        {playing && teamBible && <TeamBibleToast key={teamBible.key} name={teamBible.name} onDone={() => setTeamBible(null)} />}
        {playing && hud.caption && (
          <div className="scripture-caption" data-testid="scripture-caption">
            <span>依據經文 · {hud.caption.reference}</span>
            {hud.caption.text}
          </div>
        )}
        {playing && hud.escort?.stopped && (
          <div className="toast stop-toast" data-testid="jesus-stopped">
            {src.stage.escort?.walker
              ? `${src.stage.escort.walker.name}停下來了：到他身邊照散攀在他身上的念頭，清到 ${hud.escort.resumeAt} 以下就會繼續走`
              : `耶穌停下來了：到他身邊搬開石頭、照散小黑黑，重擔清到 ${hud.escort.resumeAt} 以下就會繼續走`}
          </div>
        )}
        {playing && howTo && !controlsOpen && (
          <div key={howTo.key} className="toast howto-toast" data-testid="howto-toast" role="status">
            <b>怎麼玩</b>
            {howTo.text}
          </div>
        )}
        {playing && newGoal && !controlsOpen && (
          <div key={newGoal.key} className="toast goal-toast" data-testid="goal-toast" onPointerDown={() => setNewGoal(null)}>
            {newGoal.text}
          </div>
        )}
        {playing && !spectator && hud.me?.down && (
          <div className="toast down-toast" data-testid="down">
            {hud.allDown
              ? hud.fallsLeft !== null
                ? hud.fallsLeft <= 1
                  ? '大家都倒下了。機會用完，這一趟要重來'
                  : `大家都倒下了，回到安全的地方重新出發（還剩 ${hud.fallsLeft - 1} 次機會）`
                : '大家都倒下了，馬上回到安全的地方重新出發'
              : '你倒下了。等隊友走到你身邊，把你扶起來'}
          </div>
        )}

        {!spectator && (
          <>
            {(!touch || layout.stick === 'fixed' || mode === 'manual') && <VirtualJoystick showKeys />}
            {mode === 'manual' && <AimPad keyName={keyLabel(bindings.lantern)} label={skills?.light.short ?? '燈'} title={skills?.light.name ?? '提燈'} />}
            <div className={`arena-actions mode-${mode}`} data-mode={mode}>
              {src.online && (
                <button className="act act-small act-signal" disabled={cooling} onClick={() => setSignalsOpen((v) => !v)}>
                  訊號
                </button>
              )}
              {mode === 'manual' && <button
                className="act act-dash"
                disabled={!hud?.me || hud.me.down || hud.me.dashCount < 1}
                onPointerDown={() => input.press('dash')}
                aria-label={skills?.move.name ?? '盾牌衝刺'}
                title={skills?.move.text}
                data-testid="skill-move"
                style={{ ['--charge' as string]: `${Math.round((hud?.me?.dashReady ?? 1) * 100)}%` }}
              >
                {skills?.move.short ?? '盾'}
                {(hud?.me?.dashCount ?? 0) > 1 && <i className="act-count">×{hud?.me?.dashCount}</i>}
                <kbd>{keyLabel(bindings.shield)}</kbd>
              </button>}
              {touch && layout.burst === 'tap' && mode !== 'manual' ? null : mode === 'auto' ? (
                <span className={`act act-burst act-auto ${hud?.me && hud.me.charge >= 100 ? 'ready' : ''}`} style={{ ['--charge' as string]: `${hud?.me?.charge ?? 0}%` }} data-testid="burst-auto" title="全自動：集滿會自己放">
                  {skills?.burst.short ?? '晨光'}
                  <small>自動</small>
                </span>
              ) : <button
                className={`act act-burst ${hud?.me && hud.me.charge >= 100 ? 'ready' : ''}`}
                disabled={!hud?.me || hud.me.down || hud.me.charge < 100}
                onPointerDown={() => input.press('burst')}
                aria-label={skills?.burst.name ?? '晨光'}
                title={skills?.burst.text}
                style={{ ['--charge' as string]: `${hud?.me?.charge ?? 0}%` }}
                data-testid="burst"
              >
                {skills?.burst.short ?? '晨光'}
                <kbd>{keyLabel(bindings.burst)}</kbd>
              </button>}
            </div>
            {signalsOpen && (
              <div className="signal-row arena-signals">
                {SIGNALS.map((s) => (
                  <button key={s.id} data-signal={s.id} onClick={() => sendSignal(s.id)}>
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {playing && !spectator && !controlsOpen && hud.phase === 'playing' && hud.me?.offer && (
          <LevelUpCard level={hud.run.level - hud.me.offers + 1} offer={hud.me.offer} more={hud.me.offers} loadout={hud.me.loadout} role={hud.me.role} online={src.online} onPick={pickUpgrade} />
        )}

        {playing && hud.phase === 'event' && hud.eventId && (
          <EventOverlay eventId={hud.eventId} readOnly={spectator} onChoose={(id) => src.choose(id)} />
        )}

        {controlsOpen && (
          <>
            <ControlsPanel
              onClose={() => setControlsOpen(false)}
              doneLabel="繼續遊戲"
              onExit={exit}
              game={hud && <GamePage hud={hud} stage={src.stage} online={src.online} roomCode={lobby?.code ?? null} mode={mode} touch={touch} burstTap={layout.burst === 'tap'} />}
            />
          </>
        )}

        {waiting && lobby && (
          <div className="panel-backdrop">
            <div className="panel" data-testid="waiting">
              <h2>{src.stage.title}</h2>
              <p className="room-code">
                房間代碼 <b data-testid="room-code">{lobby.code}</b>
                {!spectator && (
                  <button className="copy-btn" onClick={copyCode}>
                    {copied ? '已複製' : '複製代碼'}
                  </button>
                )}
              </p>
              <ul className="roster big">
                {lobby.players.map((p) => (
                  <li key={p.id}>
                    {p.nickname}・{ROLES[p.character].label}
                    {p.id === src.myId && '（你）'}
                    {p.id === lobby.hostId && '・房主'}
                  </li>
                ))}
              </ul>
              <p className="panel-note">
                一到三個人都可以出發。人越多，黑影也越多。{lobby.spectators > 0 && `目前有 ${lobby.spectators} 個投影畫面在看。`}
              </p>
              {!spectator && myCharacter && (
                <RolePicker
                  compact
                  value={myCharacter}
                  onChange={(r) => {
                    saveRole(r);
                    src.setCharacter(r);
                  }}
                />
              )}
              <div className="difficulty-row" data-testid="difficulty" data-value={lobby.difficulty}>
                {(['easy', 'hard'] as const).map((d) => (
                  <button
                    key={d}
                    className={`difficulty-pick ${lobby.difficulty === d ? 'on' : ''}`}
                    data-difficulty={d}
                    disabled={!isHost}
                    onClick={() => src.setDifficulty(d)}
                  >
                    {DIFFICULTY[d].label}
                    <small>{DIFFICULTY[d].hint}</small>
                  </button>
                ))}
              </div>
              {!isHost && !spectator && <p className="panel-note">難度由房主決定。</p>}
              {isHost ? (
                <button className="panel-confirm" data-action="start" onClick={() => src.start()}>
                  出發（{lobby.players.length} / {TEAM_SIZE} 人）
                </button>
              ) : (
                <p className="panel-prompt">等房主按下出發…</p>
              )}
            </div>
          </div>
        )}

        {status !== 'connected' && (
          <div className="panel-backdrop">
            <div className="panel" role="alert">
              <h2>{status === 'reconnecting' ? '連線中斷，正在重新連線…' : '已離開房間'}</h2>
              <p className="panel-note">{status === 'reconnecting' ? '你的位置會保留一分鐘。' : '連線已經結束，這一局的狀態不會保留。'}</p>
              <button className="panel-confirm" onClick={exit}>
                回到標題
              </button>
            </div>
          </div>
        )}

        {status === 'connected' && settlement && (
          <div className="panel-backdrop">
            <div className="panel" data-testid="settlement" data-outcome={settlement.outcome ?? ''}>
              {settlement.outcome === 'failed' ? (
                <>
                  <h2 data-testid="ending-title">這一趟沒能走完</h2>
                  <p className="panel-note">困難模式全隊倒下了 {settlement.stats.falls} 次。休息一下，再出發一次吧。（遊戲創作內容）</p>
                </>
              ) : settlement.outcome ? (
                <EscortEnding outcome={settlement.outcome} stage={src.stage} />
              ) : src.stage.ending ? (
                <>
                  <h2 data-testid="ending-title">{src.stage.ending.title}</h2>
                  <p className="ending-scripture">
                    「{src.stage.ending.verse.text}」<cite>{src.stage.ending.verse.reference}</cite>
                  </p>
                  <p className="panel-note">{src.stage.ending.note}</p>
                </>
              ) : (
                <h2>走完這一趟</h2>
              )}
              {src.stage.escort ? (
                <div className="stats">
                  {!src.stage.escort?.walker && (
                    <span>
                      替他擋下石頭 <b>{settlement.stats.blocked ?? 0}</b>
                    </span>
                  )}
                  <span>
                    清掉的重擔 <b>{settlement.stats.lifted ?? 0}</b>
                  </span>
                  <span>
                    扶起隊友 <b>{settlement.stats.revives}</b> 次
                  </span>
                  <span>{fmtTime(settlement.stats.seconds)}</span>
                </div>
              ) : (
              <div className="stats">
                {settlement.stats.fed ? (
                  <>
                    <span>
                      分到餅和魚 <b>{settlement.stats.fed}</b> 人
                    </span>
                    <span>
                      收拾零碎 <b>{settlement.stats.gathered ?? 0}</b> 份
                    </span>
                  </>
                ) : settlement.stats.rescued > 0 || src.stage.objectives.some((o) => o.kind === 'rescue') ? (
                  <span>
                    帶回 <b>{settlement.stats.rescued}</b> 人
                  </span>
                ) : null}
                <span>
                  扶起隊友 <b>{settlement.stats.revives}</b> 次
                </span>
                <span>
                  驅散黑影 <b>{settlement.stats.dispelled}</b>
                </span>
                <span>
                  全隊倒下 <b>{settlement.stats.falls}</b> 次
                </span>
                <span>{fmtTime(settlement.stats.seconds)}</span>
              </div>
              )}
              <h3>這一趟，我們這群人一起長出了 · {EKKLESIA_STAGE_LABELS[settlement.ekklesiaStage as EkklesiaStage]}</h3>
              <ul className="skill-grid">
                {EKKLESIA_DIMENSIONS.map((d: EkklesiaDimension) => (
                  <li key={d}>
                    <span>{EKKLESIA_DIMENSION_LABELS[d]}</span>
                    <span className="pips">
                      {[0, 1, 2].map((i) => (
                        <i key={i} className={i < (settlement.ekklesia[d] ?? 0) ? 'on' : ''} />
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="panel-note" data-testid="settled-difficulty">難度：{DIFFICULTY[settlement.difficulty].label}。經驗與成長不因難度而不同。</p>
              {settlement.playerCount === 1 && <p className="panel-note">「一起合作」只有和別人一起走才會長出來。</p>}
              {!spectator && (
                <p className="panel-prompt" data-testid="xp">
                  個人成長：經驗 +{settlement.xpGranted}
                  {settlement.totalXp !== null && `（累積 ${settlement.totalXp}，可用技能點 ${settlement.skillPoints}）`}
                </p>
              )}
              <p className="panel-note">
                {settlement.outcome === 'failed' ? '這一趟沒走完，經驗少一些；扶起的隊友、陪過的人仍然算數。' : src.stage.escort ? '經驗來自一路的陪伴：替他擋下的石頭、清掉的重擔、扶起的隊友。' : '經驗來自走完這一趟、把人帶回來、扶起同伴，不來自驅散了多少黑影。'}這一趟一起長出來的，下一趟重新開始。
                {!spectator &&
                  (settlement.totalXp === null
                    ? '單人離線遊玩，個人成長目前不會被保存。'
                    : '目前尚未接上帳號，個人成長只存在伺服器記憶體。')}
              </p>
              <div className="panel-buttons">
                {(settlement.outcome === 'timeout' || settlement.outcome === 'failed') && onRetry && !src.online && (
                  <button
                    className="panel-confirm"
                    data-action="retry"
                    onClick={() => {
                      arena.current = null;
                      src.stop();
                      onRetry();
                    }}
                  >
                    {settlement.outcome === 'failed' ? '再試一次' : '再陪他走一次'}
                  </button>
                )}
                {!spectator && settlement.players && (
                  <button className="panel-confirm share-open" data-action="share-card" onClick={() => setShareOpen(true)}>
                    看我的旅人圖卡
                  </button>
                )}
                <button className="panel-confirm" data-action="settle-exit" onClick={exit}>
                  回到標題
                </button>
              </div>
            </div>
          </div>
        )}
        {status === 'connected' && settlement && shareOpen && <ShareCard settlement={settlement} myId={src.myId} stage={src.stage} onClose={() => setShareOpen(false)} />}
      </div>
    </div>
  );
}

/**
 * 特別關卡的結尾。完成這一關不是「救恩的進度」：不是玩家把耶穌送上這條路，也不是玩家替他走完——
 * 是他自己背起十字架走完的。時間到了也一樣：他仍然走完了這條路，只是這一次我們沒能陪到最後。
 */
function EscortEnding({ outcome, stage }: { outcome: 'arrived' | 'timeout'; stage: StageDef }) {
  // 別的關卡（例如浪子回家）有自己的結尾
  const own = stage.escort?.ending;
  if (own) {
    return outcome === 'arrived' ? (
      <>
        <h2 data-testid="ending-title">{own.arrived.title}</h2>
        <p className="ending-scripture">
          「{own.arrived.verse.text}」<cite>{own.arrived.verse.reference}</cite>
        </p>
        <p className="panel-note">{own.arrived.note}</p>
      </>
    ) : (
      <>
        <h2 data-testid="ending-title">{own.timeout.title}</h2>
        <p className="panel-note">{own.timeout.note}</p>
      </>
    );
  }
  return outcome === 'arrived' ? (
    <>
      <h2 data-testid="ending-title">走到了各各他</h2>
      <p className="ending-scripture">
        「因他受的刑罰，我們得平安；因他受的鞭傷，我們得醫治。」<cite>以賽亞書 53:5</cite>
      </p>
      <p className="panel-note">是他自己背起了十字架，走完這條路。我們能做的，是一路陪著他。（遊戲創作內容）</p>
    </>
  ) : (
    <>
      <h2 data-testid="ending-title">時間到了</h2>
      <p className="panel-note">
        耶穌仍然走完了這條路，到了各各他。這一次，我們沒能陪他走到最後。（遊戲創作內容）
      </p>
    </>
  );
}

/**
 * 撿到聖經：經文從畫面上方跳出來，約 7 秒後淡出；點一下就收起來。
 * 不擋操作，遊戲不會停（無敵的 10 秒照算）。
 */
function VerseCard({ verse, onClose }: { verse: SourcedText; onClose: () => void }) {
  // 介面每秒更新好幾次，onClose 每次都是新的函式：計時只在出現時開始一次
  const done = useRef(onClose);
  done.current = onClose;
  useEffect(() => {
    const t = setTimeout(() => done.current(), 7000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="verse-card" data-testid="verse-card" onPointerDown={onClose} role="status">
      <span className="verse-head">📖 聖經 · 無敵 10 秒</span>
      <p>「{verse.text}」</p>
      <cite>{verse.reference}</cite>
    </div>
  );
}

function TeamBibleToast({ name, onDone }: { name: string; onDone: () => void }) {
  // 介面每秒更新好幾次，onDone 每次都是新的函式：計時只在出現時開始一次
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const t = setTimeout(() => done.current(), 2600);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="toast team-bible-toast" data-testid="team-bible">
      {name} 撿到了聖經，無敵 10 秒
    </div>
  );
}

/**
 * ⚙ 的第一頁「遊戲」：現在的任務（含經文）、這一關的操作須知、暫停狀態。
 * 這些原本放在畫面左上與中間，現在收進來，讓遊戲畫面乾淨、寬一點。
 */
function GamePage({ hud, stage, online, roomCode, mode, touch, burstTap }: { hud: Hud; stage: StageDef; online: boolean; roomCode: string | null; mode: ControlMode; touch: boolean; burstTap: boolean }) {
  const o = hud.objective;
  const tips: string[] = [];
  const walker = stage.escort?.walker;
  if (hud.escort && walker) {
    tips.push(`陪在${walker.name}身邊：一路上的念頭（小黑黑）會攀到他身上，讓他越走越慢；攀太多他就會停下來，要用光照散。`);
    if (hud.escort.stopped) tips.push(`${walker.name}停下來了：照散攀在他身上的念頭，清到 ${hud.escort.resumeAt} 以下就會繼續走。`);
  } else if (hud.escort) {
    tips.push('陪在耶穌身邊：站在他身邊的圈裡會搬開壓在身上的石頭、拉下攀著的小黑黑；站到石頭飛來的路上，可以替他擋下。');
    if (hud.escort.stopped) tips.push(`耶穌停下來了：到他身邊搬開石頭、照散小黑黑，重擔清到 ${hud.escort.resumeAt} 以下就會繼續走。`);
  }
  if (o.kind === 'deliver') tips.push('分餅和魚：走進耶穌身邊的光圈拿餅和魚（最多 4 份，頭上會顯示），走到坐著的人旁邊就會分出去。被黑影碰到會掉一份。');
  if (o.kind === 'gather') tips.push('收拾零碎：走過地上的零碎就會撿起來，全部撿完就完成。');
  if (o.kind === 'steady') tips.push('穩住船：小黑黑從海裡爬上船，船上太多船就會一直搖晃，把人推來推去（衝刺時站得住）。照散船上的小黑黑，船不晃的時間累積夠了就完成。');
  if (o.kind === 'purge') tips.push('照散：小黑黑會從他身上一直湧出來，站在他身邊把它們照散，數量到了就完成。小黑黑不是他，是困住他的東西。');
  tips.push(touch ? '移動：手指按在畫面偏左的任何地方，會出現圓盤，拖著走。' : '移動：W A S D 或方向鍵。');
  tips.push('技能一：遇到黑影自動施放。技能二：被動，一直有效（依角色：回血、跑得快或少受傷）。');
  if (mode === 'auto') tips.push('技能三：全自動模式，集滿會自己放出來。');
  else tips.push(touch && burstTap ? '技能三（大絕招）：角色頭上出現「!」時，點畫面任何地方就放出去。' : '技能三（大絕招）：角色頭上出現「!」時，按右下的按鈕放出去。');
  tips.push('黑影散去會留下光點，集滿升一級，三選一強化這一趟的技能。');
  return (
    <div className="game-page" data-testid="game-page">
      <p className="game-pause" data-testid="pause-state">{online ? '連線中不會暫停，隊友還在場上。' : '⏸ 遊戲已暫停'}</p>
      <p className="hud-chapter">
        {stage.title} · {Math.min(o.index + 1, o.total)} / {o.total} · {DIFFICULTY[hud.difficulty].label}
        {roomCode && ` · 房間 ${roomCode}`}
      </p>
      <h3>現在的任務</h3>
      <p className="game-objective" data-testid="objective">
        {o.text}
      </p>
      {(o.kind === 'hold' || o.kind === 'rescue') && (
        <div className="bar" aria-label="目標進度">
          <i style={{ width: `${o.progress * 100}%` }} />
        </div>
      )}
      {hud.escort && (
        <p className="panel-note">
          剩下 {fmtClock(hud.escort.timeLeft)}・路程 {Math.round(hud.escort.progress * 100)}%・重擔 {hud.escort.load} / {hud.escort.stopAt}
        </p>
      )}
      <h3>操作須知</h3>
      <ul className="game-tips" data-testid="game-tips">
        {tips.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </div>
  );
}
