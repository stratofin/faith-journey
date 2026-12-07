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
import { t, tv } from '../i18n';
import { readRecords, saveRecord } from '../records/records';
import { TutorialCoach } from './TutorialCoach';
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
  /** 無限巴別：第幾層 */
  floor: number | null;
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
    team: s.players.map((p) => ({ id: p.id, name: p.role ? `${p.name}・${t(ROLES[p.role].label)}` : p.name, hp: p.hp, down: p.down })),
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
    floor: s.floor ?? null,
    caption: s.escort ? captionAt(stage, s.escort.x) : stage.herd && s.objective.index === stage.herd.runAt ? stage.herd.verse : null,
  };
}

/** 往各各他的結尾經文 */
const ISAIAH_53_5: SourcedText = { source: 'scripture', reference: '以賽亞書 53:5', text: '因他受的刑罰，我們得平安；因他受的鞭傷，我們得醫治。' };

/** 新玩法第一次出現時的說明（每台裝置只出現一次；完整說明在 ⚙ 第一頁） */
const HOW_TO: Record<string, string> = {
  survive: t('撐下去：小黑黑會越來越多。時間到了，地圖上會出現往上的階梯，跟著箭頭走上去就到下一層，每一層都是新的地圖。倒下一次就結束。'),
  steady: t('小黑黑會從海裡爬上船。船上太多，船就會一直搖晃、把人推來推去。在甲板上來回跑，把它們照散，讓船穩下來。'),
  purge: t('小黑黑會從他身上一直湧出來。站在他身邊把它們照散，數量夠了就完成。小黑黑不是他，是困住他的東西。'),
  deliver: t('走進拉比J身邊的光圈拿餅和魚（最多 4 份），走到坐著的人旁邊就會分出去。被黑影碰到會掉一份。'),
  gather: t('走過地上的零碎就會撿起來，全部撿完就完成。'),
  walker: t('陪在他身邊。念頭（小黑黑）攀到他身上會讓他越走越慢，太多就停下來，要用光照散。'),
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

const fmtTime = (sec: number) => t('{m} 分 {s} 秒', { m: Math.floor(sec / 60), s: String(sec % 60).padStart(2, '0') });
const fmtClock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/** 生存關卡的畫面。單人、連線、投影旁觀共用。 */
/** 教學關：跳過、做完之後去哪裡（App 決定） */
export interface TutorialFlow {
  /** 做完或跳過之後要出發的關卡名稱；null 表示從標題畫面進來的（之後回標題） */
  nextTitle: string | null;
  onSkip: () => void;
  onDone: () => void;
}

export function ArenaView({ onExit, onRetry, tutorial }: { onExit: () => void; onRetry?: () => void; tutorial?: TutorialFlow }) {
  const src = arena.current!;
  const spectator = src.role === 'spectator';
  const host = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [lobby, setLobby] = useState<LobbyInfo | null>(src.lobby());
  const [status, setStatus] = useState<ConnectionStatus>('connected');
  const [settlement, setSettlement] = useState<ArenaSettlement | null>(null);
  /** 無限巴別：剛爬上一層 */
  const [floorUp, setFloorUp] = useState<{ key: number; floor: number } | null>(null);
  useEffect(() => {
    if (!floorUp) return;
    const id = setTimeout(() => setFloorUp(null), 3200);
    return () => clearTimeout(id);
  }, [floorUp]);
  /** 無限巴別：這一趟之前的最高紀錄（結算時拿來比） */
  const [babelBest] = useState(() => bestBabel());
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
      src.onSettlement((s) => {
        setSettlement(s);
        // 成績紀錄：自己這一趟存在這台裝置（投影旁觀不記）
        if (src.role !== 'spectator' && src.stage.id !== 'tutorial') saveRecord(s, src.myId, src.online);
      }),
      // 自己受傷：畫面四周泛起一圈暗紅的光，很快淡掉（取代畫面晃動）
      src.onEvents((events) => {
        if (events.some((e) => e.type === 'hurt' && e.id === src.myId)) setHurtPulse((n) => n + 1);
        const up = events.find((e) => e.type === 'floor');
        if (up?.type === 'floor') setFloorUp({ key: Date.now(), floor: up.floor });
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
  /** 教學：跳過或做完，先停掉這一局再交給 App */
  const leaveTutorial = (go: () => void) => () => {
    arena.current = null;
    src.stop();
    go();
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
            {hud.floor !== null && (
              <div className="babel-hud" data-testid="babel-floor">
                <b>{t('第 {n} 層', { n: hud.floor })}</b>
                {hud.objective.kind === 'survive' ? (
                  <span>{t('撐住 {time}', { time: fmtClock(surviveLeft(src.stage, hud.objective.index, hud.objective.progress)) })}</span>
                ) : (
                  <span className="babel-up">{t('階梯出現了！')}</span>
                )}
              </div>
            )}
            {hud.escort && (
              <div className="escort-hud" data-testid="escort-hud">
                <span className={`escort-time ${hud.escort.timeLeft <= 60 ? 'low' : ''}`} data-testid="escort-time">
                  ⏳ {fmtClock(hud.escort.timeLeft)}
                </span>
                <span className={`escort-load ${hud.escort.stopped ? 'stopped' : ''}`} data-testid="escort-load">
                  {t('重擔 {a} / {b}', { a: hud.escort.load, b: hud.escort.stopAt })}
                </span>
              </div>
            )}
            {hud.fallsLeft !== null && (
              <div className={`falls-hud ${hud.fallsLeft <= 1 ? 'last' : ''}`} data-testid="falls-left" title={t('困難：全隊倒下的次數用完，這一趟就要重來')}>
                <span>{t('機會')}</span>
                {Array.from({ length: HARD_FALL_LIMIT }, (_, i) => (
                  <i key={i} className={i < hud.fallsLeft! ? 'on' : ''} />
                ))}
              </div>
            )}
            {src.stage.boat && (
              <div className={`sway-hud ${hud.sway >= 0.5 ? 'rocking' : ''}`} data-testid="sway">
                <span>{hud.sway >= 0.5 ? t('船在搖晃') : t('船很穩')}</span>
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
                  {p.down && <b>{t('倒下')}</b>}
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
          <div className="light-bar" data-testid="light-bar" aria-label={t('第 {lv} 級，光點 {a} / {b}', { lv: hud.run.level, a: hud.run.light, b: hud.run.nextAt })}>
            <i style={{ width: `${Math.min(100, (hud.run.light / hud.run.nextAt) * 100)}%` }} />
            <b>Lv {hud.run.level}</b>
          </div>
        )}

        <div className="hud-top-right">
          {spectator && <span className="hud-chip">{t('投影旁觀')}</span>}
          {!spectator && (
            <button className="hud-exit hud-gear" data-action="controls" onClick={() => setControlsOpen(true)} aria-label={t('暫停與設定')} title={t('暫停與設定（任務說明、操作設定、離開）')}>
              ⚙
            </button>
          )}
          {spectator && (
            <button className="hud-exit" onClick={exit} aria-label={t('離開')}>
              ✕
            </button>
          )}
        </div>

        {/* 目標不在畫面附近時，指出方向 */}
        {playing && hud.arrow && hud.phase === 'playing' && (
          <div className="target-arrow" aria-hidden>
            <i style={{ transform: `rotate(${hud.arrow.angle}deg)` }}>➤</i>
            <span>{t('{n} 步', { n: hud.arrow.far })}</span>
          </div>
        )}

        {playing && !spectator && hud.me?.hidden && <div className="toast hide-toast" data-testid="hidden">{t('躲起來了，黑影找不到你')}</div>}
        {playing && !spectator && hud.me && hud.me.blessed > 0 && (
          <div className="blessed-chip" data-testid="blessed">
            📖 {t('無敵 {n} 秒', { n: hud.me.blessed })}
          </div>
        )}
        {playing && verse && <VerseCard key={verse.key} verse={verse.verse} onClose={() => setVerse(null)} />}
        {playing && teamBible && <TeamBibleToast key={teamBible.key} name={teamBible.name} onDone={() => setTeamBible(null)} />}
        {playing && hud.caption && (
          <div className="scripture-caption" data-testid="scripture-caption">
            <span>{t('依據經文')} · {tv(hud.caption).reference}</span>
            {tv(hud.caption).text}
          </div>
        )}
        {playing && hud.escort?.stopped && (
          <div className="toast stop-toast" data-testid="jesus-stopped">
            {src.stage.escort?.walker
              ? t('{name}停下來了：到他身邊照散攀在他身上的念頭，清到 {n} 以下就會繼續走', { name: t(src.stage.escort.walker.name), n: hud.escort.resumeAt })
              : t('拉比J停下來了：到他身邊搬開石頭、照散小黑黑，重擔清到 {n} 以下就會繼續走', { n: hud.escort.resumeAt })}
          </div>
        )}
        {playing && tutorial && !controlsOpen && (
          <TutorialCoach src={src} hud={hud} mode={mode} touch={touch} burstTap={layout.burst === 'tap'} burstKey={keyLabel(bindings.burst)} onSkip={leaveTutorial(tutorial.onSkip)} />
        )}
        {playing && floorUp && (
          <div key={floorUp.key} className="toast floor-toast" data-testid="floor-toast">
            {t('第 {n} 層', { n: floorUp.floor })}
            <small>{t('新的地圖，小黑黑更多了')}</small>
          </div>
        )}
        {playing && !tutorial && howTo && !controlsOpen && (
          <div key={howTo.key} className="toast howto-toast" data-testid="howto-toast" role="status">
            <b>{t('怎麼玩')}</b>
            {t(howTo.text)}
          </div>
        )}
        {playing && !tutorial && newGoal && !controlsOpen && (
          <div key={newGoal.key} className="toast goal-toast" data-testid="goal-toast" onPointerDown={() => setNewGoal(null)}>
            {t(newGoal.text)}
          </div>
        )}
        {playing && !spectator && hud.me?.down && (
          <div className="toast down-toast" data-testid="down">
            {hud.allDown
              ? hud.fallsLeft !== null
                ? hud.fallsLeft <= 1
                  ? t('大家都倒下了。機會用完，這一趟要重來')
                  : t('大家都倒下了，回到安全的地方重新出發（還剩 {n} 次機會）', { n: hud.fallsLeft - 1 })
                : t('大家都倒下了，馬上回到安全的地方重新出發')
              : t('你倒下了。等隊友走到你身邊，把你扶起來')}
          </div>
        )}

        {!spectator && (
          <>
            {(!touch || layout.stick === 'fixed' || mode === 'manual') && <VirtualJoystick showKeys />}
            {mode === 'manual' && <AimPad keyName={keyLabel(bindings.lantern)} label={t(skills?.light.short ?? t('燈'))} title={t(skills?.light.name ?? t('提燈'))} />}
            <div className={`arena-actions mode-${mode}`} data-mode={mode}>
              {src.online && (
                <button className="act act-small act-signal" disabled={cooling} onClick={() => setSignalsOpen((v) => !v)}>
                  {t('訊號')}
                </button>
              )}
              {mode === 'manual' && <button
                className="act act-dash"
                disabled={!hud?.me || hud.me.down || hud.me.dashCount < 1}
                onPointerDown={() => input.press('dash')}
                aria-label={t(skills?.move.name ?? t('盾牌衝刺'))}
                title={skills?.move.text}
                data-testid="skill-move"
                style={{ ['--charge' as string]: `${Math.round((hud?.me?.dashReady ?? 1) * 100)}%` }}
              >
                {t(skills?.move.short ?? t('盾'))}
                {(hud?.me?.dashCount ?? 0) > 1 && <i className="act-count">×{hud?.me?.dashCount}</i>}
                <kbd>{keyLabel(bindings.shield)}</kbd>
              </button>}
              {touch && layout.burst === 'tap' && mode !== 'manual' ? null : mode === 'auto' ? (
                <span className={`act act-burst act-auto ${hud?.me && hud.me.charge >= 100 ? 'ready' : ''}`} style={{ ['--charge' as string]: `${hud?.me?.charge ?? 0}%` }} data-testid="burst-auto" title={t('全自動：集滿會自己放')}>
                  {t(skills?.burst.short ?? t('晨光'))}
                  <small>{t('自動')}</small>
                </span>
              ) : <button
                className={`act act-burst ${hud?.me && hud.me.charge >= 100 ? 'ready' : ''}`}
                disabled={!hud?.me || hud.me.down || hud.me.charge < 100}
                onPointerDown={() => input.press('burst')}
                aria-label={t(skills?.burst.name ?? t('晨光'))}
                title={skills?.burst.text}
                style={{ ['--charge' as string]: `${hud?.me?.charge ?? 0}%` }}
                data-testid="burst"
              >
                {t(skills?.burst.short ?? t('晨光'))}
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
              doneLabel={t('繼續遊戲')}
              onExit={exit}
              game={hud && <GamePage hud={hud} stage={src.stage} online={src.online} roomCode={lobby?.code ?? null} mode={mode} touch={touch} burstTap={layout.burst === 'tap'} />}
            />
          </>
        )}

        {waiting && lobby && (
          <div className="panel-backdrop">
            <div className="panel" data-testid="waiting">
              <h2>{t(src.stage.title)}</h2>
              <p className="room-code">
                {t('房間代碼')} <b data-testid="room-code">{lobby.code}</b>
                {!spectator && (
                  <button className="copy-btn" onClick={copyCode}>
                    {copied ? t('已複製') : t('複製代碼')}
                  </button>
                )}
              </p>
              <ul className="roster big">
                {lobby.players.map((p) => (
                  <li key={p.id}>
                    {p.nickname}・{t(ROLES[p.character].label)}
                    {p.id === src.myId && t('（你）')}
                    {p.id === lobby.hostId && t('・房主')}
                  </li>
                ))}
              </ul>
              <p className="panel-note">
                {t('一到三個人都可以出發。人越多，黑影也越多。')}{lobby.spectators > 0 && t('目前有 {n} 個投影畫面在看。', { n: lobby.spectators })}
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
                    {t(DIFFICULTY[d].label)}
                    <small>{t(DIFFICULTY[d].hint)}</small>
                  </button>
                ))}
              </div>
              {!isHost && !spectator && <p className="panel-note">{t('難度由房主決定。')}</p>}
              {isHost ? (
                <button className="panel-confirm" data-action="start" onClick={() => src.start()}>
                  {t('出發（{a} / {b} 人）', { a: lobby.players.length, b: TEAM_SIZE })}
                </button>
              ) : (
                <p className="panel-prompt">{t('等房主按下出發…')}</p>
              )}
            </div>
          </div>
        )}

        {status !== 'connected' && (
          <div className="panel-backdrop">
            <div className="panel" role="alert">
              <h2>{status === 'reconnecting' ? t('連線中斷，正在重新連線…') : t('已離開房間')}</h2>
              <p className="panel-note">{status === 'reconnecting' ? t('你的位置會保留一分鐘。') : t('連線已經結束，這一局的狀態不會保留。')}</p>
              <button className="panel-confirm" onClick={exit}>
                {t('回到標題')}
              </button>
            </div>
          </div>
        )}

        {status === 'connected' && settlement && tutorial && (
          <div className="panel-backdrop">
            <div className="panel tutorial-done" data-testid="tutorial-done">
              <h2>{t('教學完成！')}</h2>
              <p>{t('你已經會移動、照散小黑黑、撿光點升級、放大絕招，也會跟著箭頭找目標了。')}</p>
              <p className="panel-note">{t('每一關的任務都不一樣：第一次遇到新玩法時，畫面上會再說明；忘記的話，按右上角的 ⚙ 就看得到。')}</p>
              <div className="panel-actions">
                <button className="btn-primary" data-action="tutorial-go" onClick={leaveTutorial(tutorial.onDone)}>
                  {tutorial.nextTitle ? t('出發：{stage}', { stage: t(tutorial.nextTitle) }) : t('回到標題')}
                </button>
              </div>
            </div>
          </div>
        )}
        {status === 'connected' && settlement && !tutorial && (
          <div className="panel-backdrop">
            <div className="panel" data-testid="settlement" data-outcome={settlement.outcome ?? ''}>
              {src.stage.endless ? (
                <BabelEnding settlement={settlement} best={babelBest} stage={src.stage} />
              ) : settlement.outcome === 'failed' ? (
                <>
                  <h2 data-testid="ending-title">{t('這一趟沒能走完')}</h2>
                  <p className="panel-note">{t('困難模式全隊倒下了 {n} 次。休息一下，再出發一次吧。（遊戲創作內容）', { n: settlement.stats.falls })}</p>
                </>
              ) : settlement.outcome ? (
                <EscortEnding outcome={settlement.outcome} stage={src.stage} />
              ) : src.stage.ending ? (
                <>
                  <h2 data-testid="ending-title">{t(src.stage.ending.title)}</h2>
                  <p className="ending-scripture">
                    「{tv(src.stage.ending.verse).text}」<cite>{tv(src.stage.ending.verse).reference}</cite>
                  </p>
                  <p className="panel-note">{t(src.stage.ending.note)}</p>
                </>
              ) : (
                <h2>{t('走完這一趟')}</h2>
              )}
              {src.stage.escort ? (
                <div className="stats">
                  {!src.stage.escort?.walker && (
                    <span>
                      {t('替他擋下石頭')} <b>{settlement.stats.blocked ?? 0}</b>
                    </span>
                  )}
                  <span>
                    {t('清掉的重擔')} <b>{settlement.stats.lifted ?? 0}</b>
                  </span>
                  <span>
                    {t('扶起隊友')} <b>{settlement.stats.revives}</b> {t('次')}
                  </span>
                  <span>{fmtTime(settlement.stats.seconds)}</span>
                </div>
              ) : (
              <div className="stats">
                {settlement.stats.fed ? (
                  <>
                    <span>
                      {t('分到餅和魚')} <b>{settlement.stats.fed}</b> {t('人')}
                    </span>
                    <span>
                      {t('收拾零碎')} <b>{settlement.stats.gathered ?? 0}</b> {t('份')}
                    </span>
                  </>
                ) : settlement.stats.rescued > 0 || src.stage.objectives.some((o) => o.kind === 'rescue') ? (
                  <span>
                    {t('帶回')} <b>{settlement.stats.rescued}</b> {t('人')}
                  </span>
                ) : null}
                <span>
                  {t('扶起隊友')} <b>{settlement.stats.revives}</b> {t('次')}
                </span>
                <span>
                  {t('驅散黑影')} <b>{settlement.stats.dispelled}</b>
                </span>
                <span>
                  {t('全隊倒下')} <b>{settlement.stats.falls}</b> {t('次')}
                </span>
                <span>{fmtTime(settlement.stats.seconds)}</span>
              </div>
              )}
              <h3>{t('這一趟，我們這群人一起長出了')} · {t(EKKLESIA_STAGE_LABELS[settlement.ekklesiaStage as EkklesiaStage])}</h3>
              <ul className="skill-grid">
                {EKKLESIA_DIMENSIONS.map((d: EkklesiaDimension) => (
                  <li key={d}>
                    <span>{t(EKKLESIA_DIMENSION_LABELS[d])}</span>
                    <span className="pips">
                      {[0, 1, 2].map((i) => (
                        <i key={i} className={i < (settlement.ekklesia[d] ?? 0) ? 'on' : ''} />
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="panel-note records-saved" data-testid="record-saved">{t('這一趟已記在標題畫面的「成績紀錄」。')}</p>
              <p className="panel-note" data-testid="settled-difficulty">{t('難度：{d}。經驗與成長不因難度而不同。', { d: t(DIFFICULTY[settlement.difficulty].label) })}</p>
              {settlement.playerCount === 1 && <p className="panel-note">{t('「一起合作」只有和別人一起走才會長出來。')}</p>}
              {!spectator && (
                <p className="panel-prompt" data-testid="xp">
                  {t('個人成長：經驗 +{n}', { n: settlement.xpGranted })}
                  {settlement.totalXp !== null && t('（累積 {a}，可用技能點 {b}）', { a: settlement.totalXp, b: settlement.skillPoints ?? 0 })}
                </p>
              )}
              <p className="panel-note">
                {src.stage.endless ? t('經驗來自撐過的時間與扶起的同伴，不來自驅散了多少黑影。') : settlement.outcome === 'failed' ? t('這一趟沒走完，經驗少一些；扶起的隊友、陪過的人仍然算數。') : src.stage.escort ? t('經驗來自一路的陪伴：替他擋下的石頭、清掉的重擔、扶起的隊友。') : t('經驗來自走完這一趟、把人帶回來、扶起同伴，不來自驅散了多少黑影。')}{t('這一趟一起長出來的，下一趟重新開始。')}
                {!spectator &&
                  (settlement.totalXp === null
                    ? t('單人離線遊玩，個人成長目前不會被保存。')
                    : t('目前尚未接上帳號，個人成長只存在伺服器記憶體。'))}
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
                    {src.stage.endless ? t('再爬一次') : settlement.outcome === 'failed' ? t('再試一次') : t('再陪他走一次')}
                  </button>
                )}
                {!spectator && settlement.players && (
                  <button className="panel-confirm share-open" data-action="share-card" onClick={() => setShareOpen(true)}>
                    {t('看我的旅人圖卡')}
                  </button>
                )}
                <button className="panel-confirm" data-action="settle-exit" onClick={exit}>
                  {t('回到標題')}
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
        <h2 data-testid="ending-title">{t(own.arrived.title)}</h2>
        <p className="ending-scripture">
          「{tv(own.arrived.verse).text}」<cite>{tv(own.arrived.verse).reference}</cite>
        </p>
        <p className="panel-note">{t(own.arrived.note)}</p>
      </>
    ) : (
      <>
        <h2 data-testid="ending-title">{t(own.timeout.title)}</h2>
        <p className="panel-note">{t(own.timeout.note)}</p>
      </>
    );
  }
  const isaiah = tv(ISAIAH_53_5);
  return outcome === 'arrived' ? (
    <>
      <h2 data-testid="ending-title">{t('走到了各各他')}</h2>
      <p className="ending-scripture">
        「{isaiah.text}」<cite>{isaiah.reference}</cite>
      </p>
      <p className="panel-note">{t('是他自己背起了十字架，走完這條路。我們能做的，是一路陪著他。（遊戲創作內容）')}</p>
    </>
  ) : (
    <>
      <h2 data-testid="ending-title">{t('時間到了')}</h2>
      <p className="panel-note">
        {t('拉比J仍然走完了這條路，到了各各他。這一次，我們沒能陪他走到最後。（遊戲創作內容）')}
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
      <span className="verse-head">{t('📖 聖經 · 無敵 10 秒')}</span>
      <p>「{tv(verse).text}」</p>
      <cite>{tv(verse).reference}</cite>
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
      {t('{name} 撿到了聖經，無敵 10 秒', { name })}
    </div>
  );
}

/**
 * ⚙ 的第一頁「遊戲」：現在的任務（含經文）、這一關的操作須知、暫停狀態。
 * 這些原本放在畫面左上與中間，現在收進來，讓遊戲畫面乾淨、寬一點。
 */
function GamePage({ hud, stage, online, roomCode, mode, touch, burstTap }: { hud: Hud; stage: StageDef; online: boolean; roomCode: string | null; mode: ControlMode; touch: boolean; burstTap: boolean }) {
  const o = hud.objective;
  // 新玩法的「怎麼玩」：第一次遇到時跳出來過；忘記了可以在這裡再看
  const howTo = HOW_TO[stage.escort?.walker && o.kind === 'escort' ? 'walker' : o.kind] ?? null;
  const tips: string[] = [];
  const walker = stage.escort?.walker;
  if (hud.escort && walker) {
    tips.push(t('陪在{name}身邊：一路上的念頭（小黑黑）會攀到他身上，讓他越走越慢；攀太多他就會停下來，要用光照散。', { name: t(walker.name) }));
    if (hud.escort.stopped) tips.push(t('{name}停下來了：照散攀在他身上的念頭，清到 {n} 以下就會繼續走。', { name: t(walker.name), n: hud.escort.resumeAt }));
  } else if (hud.escort) {
    tips.push(t('陪在拉比J身邊：站在他身邊的圈裡會搬開壓在身上的石頭、拉下攀著的小黑黑；站到石頭飛來的路上，可以替他擋下。'));
    if (hud.escort.stopped) tips.push(t('拉比J停下來了：到他身邊搬開石頭、照散小黑黑，重擔清到 {n} 以下就會繼續走。', { n: hud.escort.resumeAt }));
  }

  tips.push(touch ? t('移動：手指按在畫面偏左的任何地方，會出現圓盤，拖著走。') : t('移動：W A S D 或方向鍵。'));
  tips.push(t('技能一：遇到黑影自動施放。技能二：被動，一直有效（依角色：回血、跑得快或少受傷）。'));
  if (mode === 'auto') tips.push(t('技能三：全自動模式，集滿會自己放出來。'));
  else tips.push(touch && burstTap ? t('技能三（大絕招）：角色頭上出現「!」時，點畫面任何地方就放出去。') : t('技能三（大絕招）：角色頭上出現「!」時，按右下的按鈕放出去。'));
  tips.push(t('黑影散去會留下光點，集滿升一級，三選一強化這一趟的技能。'));
  return (
    <div className="game-page" data-testid="game-page">
      <p className="game-pause" data-testid="pause-state">{online ? t('連線中不會暫停，隊友還在場上。') : t('⏸ 遊戲已暫停')}</p>
      <p className="hud-chapter">
        {t(stage.title)} · {Math.min(o.index + 1, o.total)} / {o.total} · {t(DIFFICULTY[hud.difficulty].label)}
        {roomCode && ` · ${t('房間')} ${roomCode}`}
      </p>
      <h3>{t('現在的任務')}</h3>
      <p className="game-objective" data-testid="objective">
        {t(o.text)}
      </p>
      {(o.kind === 'hold' || o.kind === 'rescue') && (
        <div className="bar" aria-label={t('目標進度')}>
          <i style={{ width: `${o.progress * 100}%` }} />
        </div>
      )}
      {hud.escort && (
        <p className="panel-note">
          {t('剩下 {time}・路程 {p}%・重擔 {a} / {b}', { time: fmtClock(hud.escort.timeLeft), p: Math.round(hud.escort.progress * 100), a: hud.escort.load, b: hud.escort.stopAt })}
        </p>
      )}
      {howTo && (
        <div className="game-howto" data-testid="game-howto">
          <b>{t('怎麼玩')}</b>
          {t(howTo)}
        </div>
      )}
      <h3>{t('操作須知')}</h3>
      <ul className="game-tips" data-testid="game-tips">
        {tips.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </div>
  );
}

/** 無限巴別：撐住的目標還剩幾秒 */
function surviveLeft(stage: StageDef, index: number, progress: number): number {
  const o = stage.objectives[index];
  return o?.kind === 'survive' ? Math.max(0, Math.ceil(o.seconds * (1 - progress))) : 0;
}

/** 無限巴別：這台裝置上之前的最高紀錄（層數高的贏；同層撐得久的贏） */
function bestBabel(): { floor: number; seconds: number } | null {
  let best: { floor: number; seconds: number } | null = null;
  for (const r of readRecords()) {
    if (r.stageId !== 'babel' || !r.floor) continue;
    if (!best || r.floor > best.floor || (r.floor === best.floor && r.seconds > best.seconds)) best = { floor: r.floor, seconds: r.seconds };
  }
  return best;
}

/** 無限巴別的結算：爬到第幾層、撐了多久，和自己之前比（不和別人比） */
function BabelEnding({ settlement, best, stage }: { settlement: ArenaSettlement; best: { floor: number; seconds: number } | null; stage: StageDef }) {
  const floor = settlement.floor ?? 1;
  const sec = settlement.stats.seconds;
  const better = !best || floor > best.floor || (floor === best.floor && sec > best.seconds);
  const verse = stage.ending ? tv(stage.ending.verse) : null;
  return (
    <>
      <h2 data-testid="ending-title">{t('爬到第 {n} 層', { n: floor })}</h2>
      <p className="babel-result" data-testid="babel-result">
        {t('撐了 {time}', { time: fmtTime(sec) })}
        {better ? <b className="babel-best">{t('🎉 你自己的新紀錄！')}</b> : <span>{t('你的最高紀錄：第 {n} 層・{time}', { n: best!.floor, time: fmtTime(best!.seconds) })}</span>}
      </p>
      {verse && (
        <p className="ending-scripture">
          「{verse.text}」<cite>{verse.reference}</cite>
        </p>
      )}
      {stage.ending && <p className="panel-note">{t(stage.ending.note)}</p>}
    </>
  );
}
