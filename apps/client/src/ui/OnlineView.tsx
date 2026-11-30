import { useEffect, useRef, useState } from 'react';
import {
  EKKLESIA_DIMENSIONS,
  EKKLESIA_DIMENSION_LABELS,
  EKKLESIA_STAGE_LABELS,
  SIGNALS,
  SIGNAL_COOLDOWN_MS,
  TEAM_SIZE,
  type EkklesiaStage,
  type SettlementPayload,
} from '@faith/shared';
import { createGame } from '../game/createGame';
import { input } from '../game/input/InputState';
import { attachKeyboard } from '../game/input/keyboard';
import { startInputSender } from '../net/InputSender';
import { session, type ConnectionStatus, type MissionStateView } from '../net/RoomClient';
import { VirtualJoystick } from './VirtualJoystick';
import { t } from '../i18n';

/** 介面需要的狀態快照（從伺服器同步狀態整理出來） */
interface Snapshot {
  code: string;
  phase: MissionStateView['phase'];
  players: { id: string; nickname: string; slot: number; connected: boolean }[];
  spectators: number;
  platesHeld: number;
  platesTotal: number;
  gateProgress: number;
  ekklesia: MissionStateView['ekklesia'];
}

function snapshot(s: MissionStateView): Snapshot {
  const players: Snapshot['players'] = [];
  s.players.forEach((p, id) => players.push({ id, nickname: p.nickname, slot: p.slot, connected: p.connected }));
  players.sort((a, b) => a.slot - b.slot);
  let mask = 0;
  let progress = 0;
  s.gates.forEach((g) => {
    mask = g.occupiedMask;
    progress = g.open ? 100 : g.progress;
  });
  const e = s.ekklesia;
  return {
    code: s.roomCode,
    phase: s.phase,
    players,
    spectators: s.spectators,
    platesHeld: [0, 1, 2].filter((i) => mask & (1 << i)).length,
    platesTotal: 3,
    gateProgress: progress,
    ekklesia: { stage: e.stage, teamwork: e.teamwork, truth: e.truth, care: e.care, burden: e.burden, discipleship: e.discipleship, sending: e.sending },
  };
}

const SLOT_COLORS = ['var(--coral)', 'var(--sky)', 'var(--lavender)'];

/** 三人連線畫面。玩家與投影旁觀共用，旁觀沒有操作介面、資訊顯示得比較大。 */
export function OnlineView({ onExit }: { onExit: () => void }) {
  const net = session.current!;
  const spectator = net.role === 'spectator';
  const host = useRef<HTMLDivElement>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('connected');
  const [notice, setNotice] = useState('');
  const [settlement, setSettlement] = useState<SettlementPayload | null>(null);
  const [copied, setCopied] = useState(false);
  const [signalsOpen, setSignalsOpen] = useState(false);
  const [cooling, setCooling] = useState(false);

  useEffect(() => {
    let last = '';
    net.listen({
      onState: (s) => {
        const next = snapshot(s);
        const key = JSON.stringify(next);
        if (key === last) return; // 位置每秒變很多次，介面只在自己用到的資料改變時重畫
        last = key;
        setSnap(next);
      },
      onStatus: setStatus,
      onSettlement: setSettlement,
      onNotice: (text) => {
        setNotice(text);
        setTimeout(() => setNotice(''), 3500);
      },
    });
    const game = createGame(host.current!, 'online');
    const offs = spectator ? [] : [attachKeyboard(), startInputSender(net)];
    return () => {
      offs.forEach((off) => off());
      input.reset();
      game.destroy(true);
    };
  }, [net, spectator]);

  // 離開房間只在玩家明確要離開時做。不放在上面的清理函式裡，
  // 因為開發模式（React StrictMode）會把 effect 多跑一次，那樣一進房間就會被自己踢出去。
  const exit = () => {
    session.current = null;
    void net.leave();
    onExit();
  };

  const copyCode = async () => {
    if (!snap) return;
    try {
      await navigator.clipboard.writeText(snap.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // 瀏覽器不允許寫入剪貼簿時，代碼仍然顯示在畫面上可以手動輸入
    }
  };

  const sendSignal = (id: (typeof SIGNALS)[number]['id']) => {
    net.sendSignal(id);
    setSignalsOpen(false);
    setCooling(true);
    setTimeout(() => setCooling(false), SIGNAL_COOLDOWN_MS);
  };

  const stage = EKKLESIA_STAGE_LABELS[(snap?.ekklesia.stage ?? 'gathering') as EkklesiaStage];

  return (
    <div className={`game-root ${spectator ? 'spectator' : ''}`}>
      <div ref={host} className="game-canvas" />
      <div className="overlay">
        {snap && (
          <div className="hud-objective online-card">
            <p className="hud-chapter">{t('合作機關驗證場 · 第一章製作中')}</p>
            <p className="room-code">
              {t('房間')} <b data-testid="room-code">{snap.code}</b>
              {snap.phase === 'gathering' && !spectator && (
                <button className="copy-btn" onClick={copyCode}>
                  {copied ? t('已複製') : t('複製代碼')}
                </button>
              )}
            </p>
            {snap.phase === 'gathering' && (
              <p className="hud-text" data-testid="phase">
                {t('等待隊友')} {snap.players.length} / {TEAM_SIZE}
              </p>
            )}
            {snap.phase === 'mission' && (
              <>
                <p className="hud-text" data-testid="phase">
                  {t('三個人各站上一塊踏板，一起撐住')}
                </p>
                <p className="hud-step">
                  {t('踏板')} {snap.platesHeld} / {snap.platesTotal}
                  {snap.gateProgress > 0 && t(' · 橋閘 {0}%', { 0: snap.gateProgress })}
                </p>
              </>
            )}
            {snap.phase === 'settlement' && (
              <p className="hud-text" data-testid="phase">
                {t('使命完成')}
              </p>
            )}
            <ul className="roster">
              {snap.players.map((p) => (
                <li key={p.id} className={p.connected ? '' : 'away'}>
                  <i style={{ background: SLOT_COLORS[p.slot % 3] }} />
                  {p.nickname}
                  {p.id === net.sessionId && t('（你）')}
                  {!p.connected && t('・重新連線中')}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="hud-top-right">
          {snap && (
            <span className="hud-chip" data-testid="ekklesia-stage">
              Ekklesia · {stage}
            </span>
          )}
          {spectator && <span className="hud-chip">{t('投影旁觀')}</span>}
          <button className="hud-exit" onClick={exit} aria-label={t('離開房間')}>
            ✕
          </button>
        </div>

        {/* 投影畫面多一塊 Ekklesia 六個面向，讓旁邊的人看得到群體怎麼成長 */}
        {spectator && snap && (
          <div className="ekklesia-card">
            <h3>Ekklesia · {stage}</h3>
            <ul>
              {EKKLESIA_DIMENSIONS.map((d) => (
                <li key={d}>
                  <span>{EKKLESIA_DIMENSION_LABELS[d]}</span>
                  <span className="pips">
                    {[0, 1, 2].map((i) => (
                      <i key={i} className={i < snap.ekklesia[d] ? 'on' : ''} />
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {!spectator && (
          <>
            <VirtualJoystick />
            <div className="actions">
              <button
                className="act act-small act-signal"
                disabled={cooling}
                onClick={() => setSignalsOpen((v) => !v)}
                aria-expanded={signalsOpen}
              >
                {t('訊號')}
              </button>
              <button className="act act-jump" onPointerDown={() => input.press('jump')}>
                {t('跳')}
              </button>
            </div>
            {signalsOpen && (
              <div className="signal-row">
                {SIGNALS.map((s) => (
                  <button key={s.id} data-signal={s.id} onClick={() => sendSignal(s.id)}>
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {notice && <div className="toast">{notice}</div>}

        {status !== 'connected' && (
          <div className="panel-backdrop">
            <div className="panel" role="alert">
              <h2>{status === 'reconnecting' ? t('連線中斷，正在重新連線…') : t('已離開房間')}</h2>
              <p className="panel-note">
                {status === 'reconnecting' ? t('你的位置會保留一分鐘。') : t('連線已經結束，這一局的狀態不會保留。')}
              </p>
              <button className="panel-confirm" onClick={exit}>
                {t('回到標題')}
              </button>
            </div>
          </div>
        )}

        {status === 'connected' && snap?.phase === 'settlement' && (
          <div className="panel-backdrop">
            <div className="panel" data-testid="settlement">
              <h2>{t('使命完成')}</h2>
              {settlement ? (
                <p className="panel-prompt">
                  {t('個人成長：經驗 +')}{settlement.xpGranted}{t('（累積')} {settlement.totalXp}{t('，可用技能點')} {settlement.skillPoints}）
                </p>
              ) : (
                <p className="panel-prompt">{t('三個人一起把橋打開了。')}</p>
              )}
              <p className="panel-note">
                {t('這一局的地圖、位置與 Ekklesia 發展不會保留，下一趟使命會重新開始。')}
                {!spectator && t('目前尚未接上帳號，成長紀錄只存在伺服器記憶體，伺服器重啟就會消失。')}
              </p>
              <button className="panel-confirm" onClick={exit}>
                {t('回到標題')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
