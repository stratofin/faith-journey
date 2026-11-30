// 三人連線場景。這個場景完全不做模擬：位置、機關、階段都來自伺服器同步的狀態，
// 這裡只負責把狀態畫出來。玩家與投影旁觀用同一個場景，只有鏡頭不同。

import Phaser from 'phaser';
import { BODY_W, LEVELS, PALETTE, SIGNALS, coopSandboxLevel, type LevelData } from '@faith/shared';
import { session, type RoomClient } from '../../net/RoomClient';
import {
  PLAYER_LOOKS,
  VIEW_H,
  VIEW_TOP,
  createGateView,
  createPlayer,
  drawGround,
  drawMorningBackdrop,
  flashMood,
  label,
  poseCharacter,
  preloadArt,
  setTalking,
} from '../render/paper';
import { t } from '../../i18n';

const BUBBLE_MS = 2600;

interface PlayerSprite {
  view: Phaser.GameObjects.Container;
  name: Phaser.GameObjects.Text;
  bubble: Phaser.GameObjects.Text;
  bubbleUntil: number;
}

export class OnlineScene extends Phaser.Scene {
  private net!: RoomClient;
  private level: LevelData = coopSandboxLevel;
  private sprites = new Map<string, PlayerSprite>();
  private gateViews = new Map<string, ReturnType<typeof createGateView>>();
  private celebrated = false;
  private backdrop!: ReturnType<typeof drawMorningBackdrop>;
  private focus = new Phaser.Math.Vector2();

  constructor() {
    super('online');
  }

  preload() {
    preloadArt(this);
  }

  create() {
    this.net = session.current!;
    this.level = LEVELS[this.net.state?.levelId ?? ''] ?? coopSandboxLevel;
    this.sprites.clear();
    this.cameras.main.setBackgroundColor(PALETTE.sky);
    this.backdrop = drawMorningBackdrop(this, this.level.width);

    drawGround(this, this.level.width, this.level.groundY);
    this.gateViews.clear();
    this.celebrated = false;
    for (const gate of this.level.coopGates) this.gateViews.set(gate.id, createGateView(this, gate));

    this.net.listen({ onSignal: ({ sessionId, kind }) => this.showSignal(sessionId, kind) });

    const first = this.level.spawns[0]!;
    this.focus.set(first.x, first.y);
    this.events.once('shutdown', () => this.sprites.clear());
  }

  update(_time: number, deltaMs: number) {
    const state = this.net.state;
    if (!state) return;
    const now = this.time.now;

    // 玩家：依狀態新增、移動、移除
    const seen = new Set<string>();
    let minX = Infinity;
    let maxX = -Infinity;
    state.players.forEach((p, id) => {
      seen.add(id);
      let s = this.sprites.get(id);
      if (!s) {
        const view = createPlayer(this, PLAYER_LOOKS[p.slot % 3]!).setDepth(10).setPosition(p.x, p.y);
        const name = label(this, 0, 0, '', 10).setDepth(12);
        const bubble = label(this, 0, 0, '', 13).setDepth(13).setVisible(false);
        bubble.setBackgroundColor('#f5d58a');
        s = { view, name, bubble, bubbleUntil: 0 };
        this.sprites.set(id, s);
      }
      // 伺服器每秒同步約 20 次，畫面用內插補順
      const moving = Math.abs(p.x - s.view.x) > 0.6;
      s.view.x = Phaser.Math.Linear(s.view.x, p.x, 0.35);
      s.view.y = Phaser.Math.Linear(s.view.y, p.y, 0.35);
      poseCharacter(s.view, { facing: p.facing, moving, onGround: p.onGround }, deltaMs);
      s.view.setAlpha(p.connected ? 1 : 0.4);
      const mine = id === this.net.sessionId;
      s.name.setText(`${p.nickname}${mine ? t('（你）') : ''}${p.connected ? '' : t('・重新連線中')}`);
      s.name.setPosition(s.view.x + BODY_W / 2, s.view.y + 4);
      s.bubble.setPosition(s.view.x + BODY_W / 2, s.view.y - 16).setVisible(now < s.bubbleUntil);
      minX = Math.min(minX, s.view.x);
      maxX = Math.max(maxX, s.view.x);
    });
    for (const [id, s] of this.sprites) {
      if (seen.has(id)) continue;
      s.view.destroy();
      s.name.destroy();
      s.bubble.destroy();
      this.sprites.delete(id);
    }

    this.drawGates(state);
    this.updateCamera(seen.size, minX, maxX);
    this.backdrop.update(this.cameras.main);
  }

  private drawGates(state: NonNullable<RoomClient['state']>) {
    for (const gate of this.level.coopGates) {
      const gs = state.gates.get(gate.id);
      const mask = gs?.occupiedMask ?? 0;
      this.gateViews.get(gate.id)?.update(gs?.open ?? false, (gs?.progress ?? 0) / 100, (i) => (mask & (1 << i)) !== 0);
    }
    // 使命完成：三個人一起笑
    if (state.phase === 'settlement' && !this.celebrated) {
      this.celebrated = true;
      for (const s of this.sprites.values()) flashMood(s.view, 'gentle', 'smile', 60000);
    }
  }

  private updateCamera(count: number, minX: number, maxX: number) {
    const cam = this.cameras.main;
    const fitHeight = this.scale.height / VIEW_H;
    const centerY = VIEW_TOP + VIEW_H / 2; // 鏡頭中心固定在這個高度，不跟著跳躍晃動
    const me = this.sprites.get(this.net.sessionId);

    if (this.net.role === 'player' && me) {
      // 玩家：跟著自己
      cam.setZoom(fitHeight);
      this.focus.x = Phaser.Math.Linear(this.focus.x, me.view.x + BODY_W / 2, 0.12);
    } else {
      // 投影旁觀：把三位玩家都放進畫面，人散開時自動拉遠
      const spread = count > 0 ? maxX - minX : 0;
      cam.setZoom(Math.min(fitHeight, this.scale.width / (spread + 420)));
      const center = count > 0 ? (minX + maxX) / 2 + BODY_W / 2 : this.level.spawns[0]!.x;
      this.focus.x = Phaser.Math.Linear(this.focus.x, center, 0.08);
    }
    cam.centerOn(this.focus.x, centerY);
  }

  private showSignal(sessionId: string, kind: string) {
    const s = this.sprites.get(sessionId);
    const text = SIGNALS.find((sig) => sig.id === kind)?.label;
    if (!s || !text) return;
    s.bubble.setText(text);
    s.bubbleUntil = this.time.now + BUBBLE_MS;
    // 發訊號的人嘴巴動一下
    setTalking(s.view, true);
    this.time.delayedCall(900, () => {
      if (this.sprites.get(sessionId) === s) setTalking(s.view, false); // 這段時間內玩家可能已經離開
    });
  }
}
