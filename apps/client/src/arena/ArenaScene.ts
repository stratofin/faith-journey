// 生存關卡的畫面（俯視 45 度）。
// 這個場景不做任何規則判斷：每一幀向 ArenaSource 拿最新的快照，把它畫出來。
// 單人、連線、投影旁觀都是同一個場景。

import Phaser from 'phaser';
import { ArenaSounds } from '../audio/arenaSounds';
import {
  BODY_H,
  ARENA,
  ESCORT,
  BODY_W,
  PALETTE,
  SHADOWS,
  SIGNALS,
  kitOf,
  type ArenaEvent,
  type ArenaSnapshot,
  type CrowdDef,
  type EscortDef,
  type EscortSnap,
  type Obstacle,
  type PlayerSnap,
  type StageDef,
} from '@faith/shared';
import {
  ART,
  OUTLINE,
  createNpc,
  createPlayer,
  createWalker,
  setCarryingCross,
  flashMood,
  label,
  poseCharacter,
  preloadArt,
  setFace,
  setTalking,
  type NpcLook,
  type PlayerLook,
} from '../game/render/paper';
import { input } from '../game/input/InputState';
import { arena, type ArenaSource } from './source';

/** 鏡頭每秒靠近角色多少。越大跟得越緊；14 大約是落後角色十幾個單位，看得出在動又不會暈 */
const CAMERA_FOLLOW = 14;
/** 舊的手繪畫面沒有新的三種黑影：借用外型相近的 */
const PAPER_SHADOW: Record<string, string> = { fear: 'fear', rumor: 'rumor', apathy: 'apathy', grasp: 'grasp', anxiety: 'fear', rumination: 'rumor', loneliness: 'apathy', billow: 'apathy' };

/** 斜俯視：地面的前後方向在畫面上被壓扁 */
export const ISO = 0.72;
const sy = (y: number) => y * ISO;
/** 畫面固定顯示這麼高的範圍（螢幕空間的世界單位） */
/**
 * 畫面高度要看到多少世界（世界單位）。越大，人物與場景在畫面上越小。
 * 512 ≈ 原本的 410 ÷ 0.8：人物與場景縮小 20%，看得到更多周圍。
 */
const VIEW_H = 512;
/** 地圖上的文字（名字、對話泡泡、地點）要保持原本在螢幕上的大小，所以跟著鏡頭的縮小反向放大 */
const LABEL_SCALE = 512 / 410;
const CHAR = 0.84;
/** 耶穌身邊「站在這裡會幫他搬開石頭」的圈（和規則的 ESCORT.liftRange 相同） */
const ESCORT_RING = ESCORT.liftRange; // 角色在這個視角下的縮放（約佔畫面高度的兩成多）
const IMG = ART / 1.5;
const DEPTH = 1000; // 站在地上的東西：越靠畫面下方越晚畫

/** 特別關卡的配色 */
const SAND = 0xead9b4;
const PAVE = 0xe9dcc2;
const WATER = 0x8fc7de;

interface Actor {
  view: Phaser.GameObjects.Container;
  name: Phaser.GameObjects.Text;
  bubble: Phaser.GameObjects.Text;
  bubbleUntil: number;
  x: number;
  y: number;
}

export class ArenaScene extends Phaser.Scene {
  private src!: ArenaSource;
  private stage!: StageDef;
  private players = new Map<string, Actor>();
  private npcs = new Map<string, Actor & { rescued: boolean }>();
  private shadows = new Map<number, Phaser.GameObjects.Image>();
  private pickups = new Map<number, Phaser.GameObjects.Image>();
  private bibles = new Map<number, Phaser.GameObjects.Image>();
  private thorns = new Map<string, Phaser.GameObjects.Image>();
  private beacon: Phaser.GameObjects.Image | null = null;
  private fx!: Phaser.GameObjects.Graphics; // 地面上的圈、警示
  private top!: Phaser.GameObjects.Graphics; // 光、體力條
  private focus = new Phaser.Math.Vector2();
  private sounds!: ArenaSounds;
  // ── 特別關卡 ──
  private jesus: Actor | null = null;
  private simon: (Actor & { home: { x: number; y: number }; joined: boolean }) | null = null;
  private crowd: (Actor & { def: CrowdDef; said: boolean })[] = [];
  private pebbles: Phaser.GameObjects.Image[] = [];
  private flying = new Map<number, Phaser.GameObjects.Image>();
  private wasStopped = false;
  private offEvents: () => void = () => {};

  constructor() {
    super('arena');
  }

  preload() {
    preloadArt(this);
  }

  create() {
    this.src = arena.current!;
    this.stage = this.src.stage;
    for (const m of [this.players, this.npcs, this.shadows, this.pickups, this.thorns, this.flying, this.bibles]) m.clear();
    this.jesus = null;
    this.simon = null;
    this.crowd = [];
    this.pebbles = [];
    this.cameras.main.setBackgroundColor(PALETTE.sage);

    this.drawGround();
    if (this.stage.escort) this.drawEscortGround(this.stage.escort);
    this.drawStatic();
    if (this.stage.escort) this.createEscort(this.stage.escort);
    this.fx = this.add.graphics().setDepth(50);
    this.top = this.add.graphics().setDepth(DEPTH * 3);

    this.focus.set(this.stage.start.x, sy(this.stage.start.y));
    this.sounds = new ArenaSounds(this.src.myId, undefined, !!this.stage.escort && !this.stage.escort.walker);
    this.offEvents = this.src.onEvents((events) => {
      const snap = this.src.snapshot();
      events.forEach((e) => {
        this.onEvent(e);
        this.sounds.event(e, snap);
      });
    });
    this.events.once('shutdown', () => this.offEvents());
  }

  // ───────── 不會動的東西 ─────────

  private drawGround() {
    const tile = (this.textures.get('grass').getSourceImage() as HTMLImageElement).width;
    const size = 512; // 一塊草地在世界中的邊長
    const scale = size / tile;
    for (let x = -size * 2; x < this.stage.width + size * 2; x += size) {
      for (let y = -size * 2; y < this.stage.height + size * 2; y += size) {
        this.add.image(x, sy(y), 'grass').setOrigin(0, 0).setScale(scale * 1.002, scale * ISO * 1.002).setDepth(0);
      }
    }
    // 地圖邊界：柔和的暗邊，讓人知道走不出去
    const g = this.add.graphics().setDepth(1);
    g.lineStyle(10, OUTLINE, 0.18).strokeRect(0, 0, this.stage.width, sy(this.stage.height));
  }

  private drawStatic() {
    for (const t of this.stage.traps) {
      const cx = t.x + t.w / 2;
      const cy = sy(t.y + t.h / 2);
      if (t.kind === 'mud') {
        this.add.image(cx, cy, 'mud').setDisplaySize(t.w * 1.15, t.h * ISO * 1.15).setDepth(5);
      } else if (t.kind === 'thorns') {
        this.thorns.set(t.id, this.add.image(cx, cy, 'thorns-off').setDisplaySize(t.w * 1.2, t.h * ISO * 1.5).setDepth(6));
      } else {
        // 落石區：地上散著碎石，提醒這裡不安全
        const g = this.add.graphics().setDepth(4);
        g.fillStyle(0x8f7860, 0.16).fillRoundedRect(t.x, sy(t.y), t.w, t.h * ISO, 24);
        g.fillStyle(0xd8cdbb, 0.9);
        for (let i = 0; i < 14; i++) g.fillEllipse(t.x + ((i * 97) % t.w), sy(t.y + ((i * 211) % t.h)), 9, 6);
      }
    }
    for (const o of this.stage.obstacles) this.drawObstacle(o);

    // 村子中央的燈臺
    const hold = this.stage.objectives.find((o) => o.kind === 'hold');
    if (hold?.kind === 'hold') {
      this.beacon = this.add.image(hold.zone.x, sy(hold.zone.y) + 6, 'beacon').setOrigin(0.5, 0.95).setScale(IMG * 0.9).setDepth(DEPTH + sy(hold.zone.y));
    }
    if (this.stage.escort) return; // 特別關卡沒有聚集點
    // 聚集點：坐墊，告訴玩家這裡是出發與回來的地方
    const s = this.stage.start;
    for (const [dx, dy] of [[-70, -40], [0, -64], [70, -40]] as const) {
      this.add.image(s.x + dx, sy(s.y + dy), 'cushion').setScale(IMG).setDepth(8);
    }
    label(this, s.x, sy(s.y - 215), '營火', 13).setScale(LABEL_SCALE).setDepth(9);
  }

  private drawObstacle(o: Obstacle) {
    const cx = o.x + o.w / 2;
    const base = sy(o.y + o.h);
    const depth = DEPTH + base;
    if (o.kind === 'rock') {
      const img = this.add.image(cx, base + 4, 'rock').setOrigin(0.5, 0.9).setDepth(depth);
      img.setScale((o.w * 1.3) / img.width);
    } else if (o.kind === 'tree') {
      const img = this.add.image(cx, base + 4, 'tree').setOrigin(0.5, 0.98).setDepth(depth);
      img.setScale(170 / img.width);
    } else if (o.kind === 'house') {
      const img = this.add.image(cx, base + 6, 'house').setOrigin(0.5, 0.95).setDepth(depth);
      img.setScale((o.w * 1.22) / img.width);
    } else if (o.kind === 'water') {
      // 溪水：畫在地上（見 drawEscortGround），這裡不用另外畫
    } else if (o.kind === 'wall') {
      if (o.w >= o.h) {
        // 橫的城牆：一段一段接起來
        const tile = 200;
        for (let x = o.x; x < o.x + o.w; x += tile) {
          const img = this.add.image(x, base + 8, 'wall-h').setOrigin(0, 1).setDepth(depth);
          img.setScale(Math.min(tile, o.x + o.w - x) / img.width, (tile / img.width) * 1.05);
        }
      } else {
        const tile = 120;
        for (let y = o.y; y < o.y + o.h; y += tile) {
          const h = Math.min(tile, o.y + o.h - y);
          const img = this.add.image(cx, sy(y + h) + 6, 'wall-v').setOrigin(0.5, 1).setDepth(DEPTH + sy(y + h));
          img.setDisplaySize(o.w * 1.6, h * ISO + 46);
        }
      }
    } else if (o.kind === 'tower') {
      const img = this.add.image(cx, base + 8, 'tower').setOrigin(0.5, 0.96).setDepth(depth);
      img.setScale((o.w * 1.5) / img.width);
    } else if (o.kind === 'stall' || o.kind === 'fountain') {
      const img = this.add.image(cx, base + 10, o.kind).setOrigin(0.5, 0.94).setDepth(depth);
      img.setScale((o.w * 1.35) / img.width);
    } else if (o.kind === 'palm' || o.kind === 'cypress') {
      const img = this.add.image(cx, base + 4, o.kind).setOrigin(0.5, 0.98).setDepth(depth);
      img.setScale((o.kind === 'palm' ? 190 : 80) / img.width);
    } else if (o.w >= o.h) {
      const img = this.add.image(o.x - 4, base + 4, 'fence-h').setOrigin(0, 1).setDepth(depth);
      img.setScale((o.w + 8) / img.width);
    } else {
      const img = this.add.image(cx, base + 4, 'fence-v').setOrigin(0.5, 1).setDepth(depth);
      img.setScale((o.h * ISO + 34) / img.height);
    }
  }

  // ───────── 每一幀 ─────────

  /** 上一格畫面的時間（真實時間）。不用 Phaser 給的間隔：畫面卡頓時它會把間隔壓小，遊戲就變成慢動作 */
  private lastFrameAt = 0;

  update() {
    const nowMs = performance.now();
    const deltaMs = this.lastFrameAt ? Math.min(250, nowMs - this.lastFrameAt) : 16.7;
    this.lastFrameAt = nowMs;
    // 每一格畫面：先讀這一刻的操作、把狀態推進到現在，再畫出來。
    // 輸入 → 模擬 → 畫面都在同一格完成，中間沒有固定間隔的等待，所以反應最快。
    this.src.frame(
      deltaMs,
      this.src.role === 'player'
        ? {
            moveX: Math.round(input.moveX * 100) / 100,
            moveY: Math.round(input.moveY * 100) / 100,
            fire: input.firing,
            dash: input.consume('dash'),
            burst: input.consume('burst'),
          }
        : null,
    );
    const snap = this.src.snapshot();
    if (!snap) return;
    this.sounds.frame(snap);
    const now = this.time.now;
    this.fx.clear();
    this.top.clear();

    this.syncPlayers(snap, deltaMs, now);
    this.syncNpcs(snap, deltaMs);
    this.syncShadows(snap, now);
    this.syncPickups(snap, now);
    this.syncBibles(snap, now);
    this.drawTrapsAndRocks(snap);
    this.drawObjective(snap, now);
    this.drawZones(snap, now);
    this.drawShots(snap);
    if (snap.escort) this.syncEscort(snap.escort, snap, deltaMs, now);
    this.updateCamera(snap, deltaMs);
  }

  private place(view: Phaser.GameObjects.Container, x: number, y: number, squash = 1) {
    view.setScale(CHAR, CHAR * squash);
    view.setPosition(x - (BODY_W / 2) * CHAR, sy(y) - BODY_H * CHAR * squash);
    view.setDepth(DEPTH + sy(y));
  }

  private syncPlayers(snap: ArenaSnapshot, deltaMs: number, now: number) {
    const seen = new Set<string>();
    for (const p of snap.players) {
      seen.add(p.id);
      let a = this.players.get(p.id);
      if (!a) {
        const view = createPlayer(this, (p.look as PlayerLook) ?? 'p1');
        a = { view, name: label(this, 0, 0, '', 12).setScale(LABEL_SCALE), bubble: label(this, 0, 0, '', 15).setScale(LABEL_SCALE).setVisible(false), bubbleUntil: 0, x: p.x, y: p.y };
        a.bubble.setBackgroundColor('#f5d58a');
        this.players.set(p.id, a);
      }
      // 位置已經由來源處理好（單人：這一格算出來的；連線：自己是預測、別人是內插），直接畫，不再另外拖慢
      a.x = p.x;
      a.y = p.y;
      this.place(a.view, a.x, a.y, p.down ? 0.62 : 1); // 倒下：蹲低
      // 躲起來的村民變得半透明
      a.view.setAlpha(!p.connected ? 0.4 : p.down ? 0.7 : p.hidden ? 0.42 : p.hurt && Math.floor(now / 70) % 2 ? 0.45 : 1);
      poseCharacter(a.view, { facing: p.facing, moving: p.moving && !p.down, onGround: !p.dashing }, deltaMs);
      if (p.down) flashMood(a.view, 'blink', 'tired', 200);

      const top = sy(a.y) - BODY_H * CHAR;
      const mine = p.id === this.src.myId;
      a.name.setText(`${p.name}${mine && this.src.online ? '（你）' : ''}${p.connected ? '' : '・重新連線中'}`);
      a.name.setPosition(a.x, top - 8).setDepth(DEPTH * 3);
      a.bubble.setPosition(a.x, top - 26).setDepth(DEPTH * 3).setVisible(now < a.bubbleUntil);
      this.drawPlayerOverlays(p, a, mine, top);
    }
    for (const [id, a] of this.players) {
      if (seen.has(id)) continue;
      a.view.destroy();
      a.name.destroy();
      a.bubble.destroy();
      this.players.delete(id);
    }
  }

  private drawPlayerOverlays(p: PlayerSnap, a: Actor, mine: boolean, top: number) {
    const g = this.top;
    // 體力條
    const w = 44;
    g.fillStyle(OUTLINE, 0.85).fillRoundedRect(a.x - w / 2 - 1.5, top - 6.5, w + 3, 8, 4);
    g.fillStyle(p.hp > 35 ? 0x8fb58a : PALETTE.coral, 1).fillRoundedRect(a.x - w / 2, top - 5, Math.max(0, (w * p.hp) / 100), 5, 2.5);
    // 腳下的圈：自己是杏黃色，方便在人群裡找到
    this.fx.lineStyle(mine ? 3 : 2, mine ? PALETTE.apricot : PALETTE.cream, mine ? 0.95 : 0.6).strokeEllipse(a.x, sy(a.y), 46, 46 * ISO);
    if (p.dashing) this.fx.fillStyle(PALETTE.sky, 0.45).fillEllipse(a.x, sy(a.y) - 30, 70, 84); // 舉盾
    if (p.down) {
      // 被扶起的進度
      this.fx.lineStyle(5, PALETTE.cream, 0.5).strokeEllipse(a.x, sy(a.y), 80, 80 * ISO);
      if (p.revive > 0) {
        g.lineStyle(6, PALETTE.apricot, 1).beginPath();
        g.arc(a.x, top - 22, 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.revive, false).strokePath();
      }
      return;
    }
    const cy = sy(a.y);
    // 撿到聖經：無敵的時候，身邊一圈金色的光
    if (p.blessed > 0) {
      const pulse = 0.5 + Math.sin(this.time.now / 180) * 0.2;
      const fade = p.blessed <= 2 && Math.floor(this.time.now / 150) % 2 ? 0.3 : 1; // 快結束時閃爍
      this.fx.fillStyle(PALETTE.apricot, 0.22 * fade).fillEllipse(a.x, cy - 30, 84, 110);
      this.fx.lineStyle(4, PALETTE.apricot, pulse * fade).strokeEllipse(a.x, cy, 70, 70 * ISO);
    }
    const at = (angle: number, d: number): [number, number] => [a.x + Math.cos(angle) * d, cy + Math.sin(angle) * d * ISO];
    // 敲鑼的加速、傳道的熱切：腳邊亮起來
    if (p.haste) this.fx.lineStyle(4, PALETTE.sky, 0.8).strokeEllipse(a.x, cy, 60, 60 * ISO);
    if (p.fervent) this.fx.fillStyle(PALETTE.apricot, 0.35).fillEllipse(a.x, cy, 58, 58 * ISO);
    // 第一顆按鈕的光。每照一次閃一下；隊友的光也看得到
    const light = kitOf(p.role).light;
    if (p.firing && light.type === 'refuse') {
      // 拒絕：以自己為圓心的一圈（平常只畫出範圍，放出去的那一下由事件畫出一圈光）
      this.fx.lineStyle(2, PALETTE.apricot, mine ? 0.55 : 0.3).strokeEllipse(a.x, cy, light.radius * 2, light.radius * 2 * ISO);
      if (p.flash) this.fx.fillStyle(PALETTE.cream, 0.4).fillEllipse(a.x, cy, light.radius * 2, light.radius * 2 * ISO);
    } else if (p.firing && light.type === 'cone') {
      const aim = Math.atan2(p.aimY, p.aimX);
      // 很寬的光（牧杖）用好幾段來畫，才不會變成一條直線
      const steps = Math.max(2, Math.ceil(light.half / 0.3));
      const pts: [number, number][] = [];
      for (let k = 0; k <= steps; k++) pts.push(at(aim - light.half + (light.half * 2 * k) / steps, light.range));
      this.fx.fillStyle(p.flash ? PALETTE.cream : PALETTE.apricot, p.flash ? 0.5 : mine ? 0.22 : 0.14);
      for (let k = 0; k < steps; k++) this.fx.fillTriangle(a.x, cy, pts[k]![0], pts[k]![1], pts[k + 1]![0], pts[k + 1]![1]);
      const [lx, ly] = pts[0]!;
      const [rx, ry] = pts[steps]!;
      this.fx.lineStyle(2, PALETTE.cream, 0.55).lineBetween(a.x, cy, lx, ly).lineBetween(a.x, cy, rx, ry);
      this.fx.lineStyle(4, PALETTE.apricot, 0.8); // 射程的盡頭
      for (let k = 0; k < steps; k++) this.fx.lineBetween(pts[k]![0], pts[k]![1], pts[k + 1]![0], pts[k + 1]![1]);
    }
    if (mine) {
      // 前進的方向：晨光會朝這裡放。集滿時變成杏黃色
      const head = Math.atan2(p.headY, p.headX);
      const [tx, ty] = at(head, 44);
      const [ux, uy] = at(head - 0.45, 30);
      const [vx, vy] = at(head + 0.45, 30);
      this.fx.fillStyle(p.charge >= 100 ? PALETTE.apricot : PALETTE.cream, p.charge >= 100 ? 0.95 : 0.6).fillTriangle(tx, ty, ux, uy, vx, vy);
    }
  }

  private syncNpcs(snap: ArenaSnapshot, deltaMs: number) {
    for (const n of snap.npcs) {
      let a = this.npcs.get(n.id);
      if (!a) {
        const view = createNpc(this, n.look as NpcLook);
        const name = label(this, n.x, sy(n.y) - BODY_H * CHAR - 6, n.name, 12).setScale(LABEL_SCALE).setDepth(DEPTH * 3);
        name.setBackgroundColor('#c7b5de');
        a = { view, name, bubble: name, bubbleUntil: 0, x: n.x, y: n.y, rescued: false };
        this.place(view, n.x, n.y);
        this.npcs.set(n.id, a);
        if (n.state === 'trapped') setFace(view, 'tired', 'tired');
      }
      poseCharacter(a.view, { facing: -1 }, deltaMs);
      if (n.state === 'rescued' && !a.rescued) {
        a.rescued = true;
        setFace(a.view, 'gentle', 'smile'); // 被救出來：神情放鬆
      }
      if (n.state === 'trapped') {
        // 困住他的黑影：一圈暗霧，被光照著會慢慢散去
        const cx = n.x;
        const cy = sy(n.y);
        this.fx.fillStyle(0x4a4563, 0.3 * (1 - n.progress)).fillEllipse(cx, cy, 150, 150 * ISO);
        this.fx.lineStyle(7, 0x4a4563, 0.75 * (1 - n.progress * 0.7)).strokeEllipse(cx, cy, 150, 150 * ISO);
        if (n.progress > 0) {
          this.top.lineStyle(6, PALETTE.apricot, 1).beginPath();
          this.top.arc(cx, cy - BODY_H * CHAR - 30, 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * n.progress, false).strokePath();
        }
      }
    }
  }

  private syncShadows(snap: ArenaSnapshot, now: number) {
    const seen = new Set<number>();
    for (const s of snap.shadows) {
      seen.add(s.id);
      let img = this.shadows.get(s.id);
      if (!img) {
        img = this.add.image(s.x, sy(s.y), `shadow-${PAPER_SHADOW[s.kind]}`).setOrigin(0.5, 0.92).setAlpha(0);
        img.setScale((SHADOWS[s.kind].radius * 3.1) / img.width);
        this.tweens.add({ targets: img, alpha: 0.94, duration: 350 }); // 從地上浮現
        this.shadows.set(s.id, img);
      }
      img.x = s.x;
      const y = sy(s.y);
      img.setData('gy', y);
      img.y = y - 6 - Math.sin(now / 260 + s.id) * 4; // 飄浮
      img.setDepth(DEPTH + y);
      if (s.cling) {
        // 攀在十字架上：抬到肩膀的高度，畫在耶穌前面
        img.y = y - 62 - Math.sin(now / 200 + s.id) * 2;
        img.setDepth(DEPTH + y + 2);
      }
      img.setTint(s.hit ? 0xfff4df : s.stun ? 0xa9d3ea : 0xffffff); // 被鑼聲震住的黑影偏藍、不再飄動
      if (s.stun) img.y = y - 6;
      if (!s.cling) this.fx.fillStyle(0x4a3b32, 0.16).fillEllipse(img.x, y, SHADOWS[s.kind].radius * 2, SHADOWS[s.kind].radius);
    }
    for (const [id, img] of this.shadows) {
      if (seen.has(id)) continue;
      this.shadows.delete(id);
      this.tweens.add({ targets: img, alpha: 0, scale: img.scale * 1.5, y: img.y - 20, duration: 300, onComplete: () => img.destroy() });
    }
  }

  private syncPickups(snap: ArenaSnapshot, now: number) {
    const seen = new Set<number>();
    for (const b of snap.pickups) {
      seen.add(b.id);
      let img = this.pickups.get(b.id);
      if (!img) {
        img = this.add.image(b.x, sy(b.y), 'bread').setOrigin(0.5, 0.85).setScale(IMG * 0.95).setDepth(DEPTH + sy(b.y));
        this.pickups.set(b.id, img);
      }
      img.y = sy(b.y) - 3 - Math.sin(now / 300 + b.id) * 2.5;
    }
    for (const [id, img] of this.pickups) {
      if (seen.has(id)) continue;
      this.pickups.delete(id);
      this.tweens.add({ targets: img, alpha: 0, y: img.y - 24, duration: 250, onComplete: () => img.destroy() });
    }
  }

  /** 掉在地上的聖經：微微浮起、底下一圈光；快消失時閃爍 */
  private syncBibles(snap: ArenaSnapshot, now: number) {
    const seen = new Set<number>();
    for (const b of snap.bibles) {
      seen.add(b.id);
      let img = this.bibles.get(b.id);
      if (!img) {
        img = this.add.image(b.x, sy(b.y), 'bible').setOrigin(0.5, 0.85).setAlpha(0);
        img.setScale(64 / img.width);
        this.tweens.add({ targets: img, alpha: 1, duration: 400 });
        this.bibles.set(b.id, img);
        this.puff(b.x, sy(b.y) - 20, PALETTE.apricot, 8, 40); // 掉下來的那一刻亮一下
      }
      const y = sy(b.y);
      img.y = y - 8 - Math.sin(now / 320 + b.id) * 4;
      img.setDepth(DEPTH + y);
      if (b.left < 0.2) img.setAlpha(Math.floor(now / 160) % 2 ? 0.35 : 1);
      const glow = 0.25 + Math.sin(now / 260) * 0.1;
      this.fx.fillStyle(PALETTE.apricot, glow).fillEllipse(b.x, y, 70, 70 * ISO);
      this.fx.lineStyle(2, PALETTE.cream, 0.8).strokeEllipse(b.x, y, 70, 70 * ISO);
    }
    for (const [id, img] of this.bibles) {
      if (seen.has(id)) continue;
      this.bibles.delete(id);
      this.tweens.add({ targets: img, alpha: 0, y: img.y - 30, duration: 300, onComplete: () => img.destroy() });
    }
  }

  private drawTrapsAndRocks(snap: ArenaSnapshot) {
    for (const t of snap.traps) {
      const img = this.thorns.get(t.id);
      if (!img) continue;
      const key = t.active ? 'thorns-on' : 'thorns-off';
      if (img.texture.key !== key) img.setTexture(key);
      // 快要冒出來時抖動提醒
      img.setAngle(t.warn ? Math.sin(this.time.now / 28) * 2.5 : 0);
    }
    for (const r of snap.rocks) {
      // 落點警示：外圈固定，內圈逐漸擴大到外圈時石頭落下
      const R = 40;
      this.fx.lineStyle(3, PALETTE.coral, 0.9).strokeEllipse(r.x, sy(r.y), R * 2, R * 2 * ISO);
      this.fx.fillStyle(PALETTE.coral, 0.2 + 0.3 * r.t).fillEllipse(r.x, sy(r.y), R * 2 * r.t, R * 2 * ISO * r.t);
    }
  }

  private drawObjective(snap: ArenaSnapshot, now: number) {
    const o = this.stage.objectives[snap.objective.index];
    const pulse = 0.5 + Math.sin(now / 300) * 0.25;
    if (o?.kind === 'reach' || o?.kind === 'hold') {
      const z = o.zone;
      this.fx.lineStyle(4, PALETTE.apricot, pulse + 0.2).strokeEllipse(z.x, sy(z.y), z.r * 2, z.r * 2 * ISO);
      this.fx.fillStyle(PALETTE.apricot, 0.12 + (o.kind === 'hold' ? snap.objective.progress * 0.3 : 0)).fillEllipse(z.x, sy(z.y), z.r * 2, z.r * 2 * ISO);
    } else if (o?.kind === 'event') {
      this.fx.lineStyle(4, PALETTE.apricot, pulse + 0.2).strokeEllipse(o.npc.x, sy(o.npc.y), 110, 110 * ISO);
    } else if (o?.kind === 'escort' && snap.escort) {
      // 耶穌身邊的圈：站在圈裡就會幫他搬開石頭
      const e = snap.escort;
      const R = ESCORT_RING;
      this.fx.lineStyle(3, PALETTE.apricot, e.stones > 0 ? pulse + 0.25 : 0.35).strokeEllipse(e.x, sy(e.y), R * 2, R * 2 * ISO);
      this.fx.fillStyle(PALETTE.apricot, e.stones > 0 ? 0.14 : 0.06).fillEllipse(e.x, sy(e.y), R * 2, R * 2 * ISO);
    }
    if (this.beacon) {
      const holdIndex = this.stage.objectives.findIndex((x) => x.kind === 'hold');
      const lit = snap.objective.index > holdIndex || (snap.objective.index === holdIndex && snap.objective.progress > 0.02);
      if (this.beacon.texture.key !== (lit ? 'beacon-on' : 'beacon')) this.beacon.setTexture(lit ? 'beacon-on' : 'beacon');
      // 守的時候，燈光隨進度越來越亮
      this.beacon.setAlpha(snap.objective.index === holdIndex ? 0.75 + 0.25 * snap.objective.progress : 1);
    }
  }

  /** 留在地上的圈：劃重點（藍）、安歇（綠）、燈臺（杏黃，定時亮一下） */
  private drawZones(snap: ArenaSnapshot, now: number) {
    for (const z of snap.zones) {
      const y = sy(z.y);
      const fade = Math.min(1, z.left * 4); // 快消失時淡出
      const color = z.kind === 'mark' ? PALETTE.sky : z.kind === 'rest' ? 0x8fb58a : PALETTE.apricot;
      this.fx.fillStyle(color, (z.kind === 'lamp' ? (z.pulse ? 0.4 : 0.1) : 0.2) * fade).fillEllipse(z.x, y, z.r * 2, z.r * 2 * ISO);
      this.fx.lineStyle(3, color, 0.85 * fade).strokeEllipse(z.x, y, z.r * 2, z.r * 2 * ISO);
      if (z.kind === 'mark') {
        // 劃重點：圈裡再畫幾道線，像畫在課本上的重點
        this.fx.lineStyle(2, PALETTE.sky, 0.6 * fade);
        for (const k of [-0.4, 0, 0.4]) this.fx.lineBetween(z.x - z.r * 0.6, y + k * z.r * ISO, z.x + z.r * 0.6, y + k * z.r * ISO);
      } else if (z.kind === 'rest') {
        // 安歇：緩緩起伏的內圈
        const r = z.r * (0.55 + 0.08 * Math.sin(now / 400));
        this.fx.lineStyle(2, 0xffffff, 0.6 * fade).strokeEllipse(z.x, y, r * 2, r * 2 * ISO);
      } else {
        // 燈臺：中間立著一盞小燈
        this.top.fillStyle(OUTLINE, fade).fillRect(z.x - 3, y - 34, 6, 34);
        this.top.fillStyle(PALETTE.apricot, fade).fillCircle(z.x, y - 40, z.pulse ? 13 : 9);
        this.top.lineStyle(2.5, OUTLINE, fade).strokeCircle(z.x, y - 40, z.pulse ? 13 : 9);
      }
    }
  }

  private drawShots(snap: ArenaSnapshot) {
    const g = this.top;
    for (const s of snap.shots) {
      const y = sy(s.y) - 30; // 暗球在胸口的高度飛
      g.fillStyle(0x4a4563, 0.4).fillCircle(s.x, y, 13);
      g.fillStyle(0x3a3650, 1).fillCircle(s.x, y, 7.5);
    }
    // 晨光：一道弧形的光。往前推進時明亮，停留成光牆時慢慢淡去
    for (const w of snap.waves) {
      const alpha = 1 - w.fade * 0.75;
      const points: Phaser.Math.Vector2[] = [];
      for (let i = 0; i <= 18; i++) {
        const t = w.angle - w.half + (w.half * 2 * i) / 18;
        points.push(new Phaser.Math.Vector2(w.x + Math.cos(t) * w.r, sy(w.y + Math.sin(t) * w.r) - 14));
      }
      g.lineStyle(ARENA.waveThickness * 0.9, PALETTE.apricot, 0.3 * alpha).strokePoints(points);
      g.lineStyle(ARENA.waveThickness * 0.45, PALETTE.cream, 0.9 * alpha).strokePoints(points);
      g.lineStyle(3, PALETTE.apricot, alpha).strokePoints(points);
    }
  }

  // ───────── 特別關卡：往各各他的路 ─────────

  /** 地面：城裡的石板地、沙土路、溪水、地標、遠處的人群 */
  private drawEscortGround(def: EscortDef) {
    const g = this.add.graphics().setDepth(2);
    // 城裡鋪著石板
    const wall = this.stage.obstacles.filter((o) => o.kind === 'wall');
    const cityRight = Math.max(...wall.map((o) => o.x)) + 10;
    g.fillStyle(PAVE, 1).fillRect(0, sy(150), cityRight, sy(1350) - sy(150));
    g.lineStyle(2, OUTLINE, 0.07);
    for (let y = 180; y < 1340; y += 60) g.lineBetween(0, sy(y), cityRight, sy(y));
    for (let x = 0; x < cityRight; x += 90) for (let y = 180; y < 1340; y += 120) g.lineBetween(x + ((y / 60) % 2) * 45, sy(y), x + ((y / 60) % 2) * 45, sy(y + 60));
    // 沙土路：沿著耶穌走的路
    const pts = def.path.map((p) => new Phaser.Math.Vector2(p.x, sy(p.y)));
    g.lineStyle(150, 0xd9c49b, 0.55).strokePoints(pts);
    g.lineStyle(118, SAND, 1).strokePoints(pts);
    for (const p of pts) g.fillStyle(SAND, 1).fillCircle(p.x, p.y, 59);
    // 溪水
    const water = this.add.graphics().setDepth(3);
    for (const o of this.stage.obstacles) {
      if (o.kind !== 'water') continue;
      water.fillStyle(WATER, 1).fillRoundedRect(o.x - 10, sy(o.y), o.w + 20, o.h * ISO + 2, 18);
      water.lineStyle(3, 0xffffff, 0.45);
      for (let y = o.y + 30; y < o.y + o.h; y += 70) water.lineBetween(o.x + 18, sy(y), o.x + o.w - 22, sy(y + 10));
    }
    // 地標
    for (const m of def.landmarks) {
      if (m.key === 'bridge') {
        this.add.image(m.x, sy(m.y), 'bridge').setDisplaySize(270, 150).setDepth(4);
      } else if (m.key === 'temple') {
        const img = this.add.image(m.x, sy(m.y) + 40, 'temple').setOrigin(0.5, 1).setDepth(DEPTH + sy(m.y) - 60);
        img.setScale(780 / img.width);
      } else {
        const img = this.add.image(m.x, sy(m.y) + 120, 'hill').setOrigin(0.5, 1).setDepth(30);
        img.setScale(700 / img.width);
      }
    }
    // 遠處的人群：火柴人
    const stick = (key: string, armsUp: boolean) => {
      if (this.textures.exists(key)) return;
      const t = this.make.graphics({ x: 0, y: 0 }, false);
      t.lineStyle(3.2, OUTLINE, 1);
      t.strokeCircle(12, 8, 6);
      t.lineBetween(12, 14, 12, 32);
      t.lineBetween(12, 32, 5, 46).lineBetween(12, 32, 19, 46);
      if (armsUp) t.lineBetween(12, 19, 3, 9).lineBetween(12, 19, 21, 9);
      else t.lineBetween(12, 19, 4, 29).lineBetween(12, 19, 20, 29);
      t.generateTexture(key, 24, 48);
      t.destroy();
    };
    stick('stick-a', false);
    stick('stick-b', true);
    def.far.forEach((p, i) => {
      const img = this.add.image(p.x, sy(p.y), i % 5 === 0 ? 'stick-b' : 'stick-a').setOrigin(0.5, 1);
      img.setScale(0.9 + ((i * 37) % 10) / 30).setAlpha(0.5 + ((i * 13) % 10) / 40).setDepth(DEPTH + sy(p.y));
      if (i % 2) img.setFlipX(true);
      // 人群微微晃動
      this.tweens.add({ targets: img, angle: { from: -3, to: 3 }, duration: 1400 + (i % 7) * 160, yoyo: true, repeat: -1, delay: (i % 11) * 90 });
    });
  }

  /** 耶穌、古利奈人西門、路旁的人 */
  private createEscort(def: EscortDef) {
    const start = def.path[0]!;
    const mkActor = (view: Phaser.GameObjects.Container, text: string, color: string, x: number, y: number): Actor => {
      const name = label(this, 0, 0, text, 12).setScale(LABEL_SCALE).setDepth(DEPTH * 3);
      name.setBackgroundColor(color);
      const bubble = label(this, 0, 0, '', 14).setScale(LABEL_SCALE).setDepth(DEPTH * 3).setVisible(false);
      bubble.setWordWrapWidth(230, true);
      return { view, name, bubble, bubbleUntil: 0, x, y };
    };
    this.jesus = mkActor(createWalker(this, 'jesus'), '耶穌', '#f5d58a', start.x, start.y);
    for (const c of def.crowd) {
      if (c.id === 'simon') {
        const view = createWalker(this, 'simon');
        setCarryingCross(view, false);
        this.simon = { ...mkActor(view, c.label, '#e8d9c0', c.x, c.y), home: { x: c.x, y: c.y }, joined: false };
        this.place(view, c.x, c.y);
        continue;
      }
      const view = createNpc(this, c.look as NpcLook);
      const a = { ...mkActor(view, c.label, c.line?.source === 'scripture' || c.label !== '路人' ? '#e8d9c0' : '#fff4df', c.x, c.y), def: c, said: false };
      this.place(view, c.x, c.y);
      a.name.setPosition(c.x, sy(c.y) - BODY_H * CHAR - 6);
      this.crowd.push(a);
    }
  }

  private syncEscort(e: EscortSnap, snap: ArenaSnapshot, deltaMs: number, now: number) {
    const j = this.jesus;
    if (!j) return;
    j.x = e.x;
    j.y = e.y;
    this.place(j.view, e.x, e.y);
    poseCharacter(j.view, { facing: e.facing, moving: e.moving }, deltaMs * (e.moving ? 0.7 : 1));
    setCarryingCross(j.view, !e.simon);
    if (e.stopped !== this.wasStopped) {
      this.wasStopped = e.stopped;
      setFace(j.view, e.stopped ? 'tired' : 'calm', e.stopped ? 'tired' : 'calm');
    }
    const top = sy(e.y) - BODY_H * CHAR;
    j.name.setPosition(e.x, top - 34);

    // 身上的重擔：一排格子，滿了就停下來
    const n = e.stopAt;
    const cell = 9;
    const w = n * cell;
    const g = this.top;
    const bx = e.x - w / 2;
    const by = top - 22;
    g.fillStyle(OUTLINE, 0.85).fillRoundedRect(bx - 2.5, by - 2.5, w + 5, 11, 4);
    for (let i = 0; i < n; i++) {
      const on = i < e.load;
      g.fillStyle(on ? (e.load >= n ? PALETTE.coral : 0x8f7f99) : PALETTE.cream, on ? 1 : 0.5).fillRect(bx + i * cell + 1, by, cell - 2, 6);
    }
    // 正在搬開石頭的進度
    if (e.lift > 0 && e.stones > 0) {
      g.lineStyle(4, PALETTE.apricot, 1).beginPath();
      g.arc(e.x + 34, top + 8, 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * e.lift, false).strokePath();
    }

    // 壓在身上的石頭：疊在十字架上（西門接過十字架之後，壓在西門扛的十字架上）
    const carrier = e.simon && this.simon ? this.simon : j;
    while (this.pebbles.length < e.stones) this.pebbles.push(this.add.image(0, 0, 'pebble').setScale(0.26));
    this.pebbles.forEach((p, i) => {
      p.setVisible(i < e.stones);
      if (i >= e.stones) return;
      const side = e.facing < 0 ? 1 : -1;
      // 沿著扛在肩上的十字架往身後堆
      p.setPosition(carrier.x + side * (10 + (i % 5) * 8), sy(carrier.y) - 30 - (4 - (i % 5)) * 5 - Math.floor(i / 5) * 8);
      p.setDepth(DEPTH + sy(carrier.y) + 3);
    });

    // 古利奈人西門：過了橋之後，背著十字架跟在耶穌後面（路加福音 23:26）
    const s = this.simon;
    if (s) {
      if (e.simon && !s.joined) {
        s.joined = true;
        setCarryingCross(s.view, true);
      }
      let tx = s.home.x;
      let ty = s.home.y;
      let moving = false;
      if (s.joined) {
        tx = e.x - e.facing * 70;
        ty = e.y + 26;
        const d = Math.hypot(tx - s.x, ty - s.y);
        const stepLen = Math.min(d, (d > 120 ? 170 : 60) * (deltaMs / 1000));
        if (d > 2) {
          s.x += ((tx - s.x) / d) * stepLen;
          s.y += ((ty - s.y) / d) * stepLen;
          moving = true;
        }
      }
      this.place(s.view, s.x, s.y);
      poseCharacter(s.view, { facing: s.joined ? e.facing : -1, moving: moving || (s.joined && e.moving) }, deltaMs * 0.75);
      s.name.setPosition(s.x, sy(s.y) - BODY_H * CHAR - 6);
    }

    // 路旁的人：耶穌走近時說一句話（創作內容）。經文的部分不當成他們說的話，由介面在畫面上方另外顯示
    for (const c of this.crowd) {
      poseCharacter(c.view, { facing: c.def.facing }, deltaMs);
      if (!c.said && c.def.line?.source === 'creative' && Math.abs(c.def.x - e.x) < 240) {
        c.said = true;
        c.bubble.setText(c.def.line.text);
        c.bubbleUntil = now + 4200;
        setTalking(c.view, true);
        this.time.delayedCall(1400, () => setTalking(c.view, false));
      }
      c.bubble.setPosition(c.x, sy(c.y) - BODY_H * CHAR - 28).setVisible(now < c.bubbleUntil);
    }

    // 飛來的石頭：從人群後面飛向耶穌。地上標出瞄準的位置，飛行的路線淡淡地畫出來
    const seen = new Set<number>();
    for (const st of e.flying) {
      seen.add(st.id);
      let img = this.flying.get(st.id);
      if (!img) {
        img = this.add.image(st.x, sy(st.y), 'pebble').setScale(0.5);
        this.flying.set(st.id, img);
      }
      img.setPosition(st.x, sy(st.y) - 46).setDepth(DEPTH * 2).setRotation(now / 120 + st.id);
      this.fx.lineStyle(2, PALETTE.coral, 0.35).lineBetween(st.x, sy(st.y), st.tx, sy(st.ty));
      this.fx.lineStyle(3, PALETTE.coral, 0.75).strokeEllipse(st.tx, sy(st.ty), 44, 44 * ISO);
      this.fx.fillStyle(0x4a3b32, 0.18).fillEllipse(st.x, sy(st.y), 16, 8);
    }
    for (const [id, img] of this.flying) {
      if (seen.has(id)) continue;
      this.flying.delete(id);
      img.destroy();
    }
    void snap;
  }

  private updateCamera(snap: ArenaSnapshot, deltaMs: number) {
    // 鏡頭用「每秒靠近多少」來跟，不同更新率的螢幕（60、120Hz）跟的速度才會一樣
    const follow = 1 - Math.exp((-deltaMs / 1000) * CAMERA_FOLLOW);
    const wide = 1 - Math.exp((-deltaMs / 1000) * 5);
    const cam = this.cameras.main;
    const fit = this.scale.height / VIEW_H;
    const me = this.players.get(this.src.myId);
    if (this.src.role === 'player' && me) {
      cam.setZoom(fit);
      this.focus.x = Phaser.Math.Linear(this.focus.x, me.x, follow);
      this.focus.y = Phaser.Math.Linear(this.focus.y, sy(me.y) - 26, follow);
    } else if (snap.players.length > 0) {
      // 投影旁觀：把所有玩家放進畫面，人散開時自動拉遠
      const xs = snap.players.map((p) => p.x);
      const ys = snap.players.map((p) => sy(p.y));
      const spreadX = Math.max(...xs) - Math.min(...xs);
      const spreadY = Math.max(...ys) - Math.min(...ys);
      cam.setZoom(Math.min(fit, this.scale.width / (spreadX + 520), this.scale.height / (spreadY + 380)));
      this.focus.x = Phaser.Math.Linear(this.focus.x, (Math.max(...xs) + Math.min(...xs)) / 2, wide);
      this.focus.y = Phaser.Math.Linear(this.focus.y, (Math.max(...ys) + Math.min(...ys)) / 2 - 20, wide);
    }
    cam.centerOn(this.focus.x, this.focus.y);
  }

  // ───────── 一次性的特效 ─────────

  private puff(x: number, y: number, color: number, count: number, spread: number) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const dot = this.add.circle(x, y, 5 + Math.random() * 4, color, 0.9).setDepth(DEPTH * 3);
      this.tweens.add({
        targets: dot,
        x: x + Math.cos(a) * spread,
        y: y + Math.sin(a) * spread * ISO - 18,
        alpha: 0,
        scale: 0.3,
        duration: 420 + Math.random() * 200,
        onComplete: () => dot.destroy(),
      });
    }
  }

  private ring(x: number, y: number, radius: number, color: number) {
    const e = this.add.ellipse(x, y, 20, 20 * ISO).setStrokeStyle(8, color, 0.9).setDepth(60);
    this.tweens.add({ targets: e, displayWidth: radius * 2, displayHeight: radius * 2 * ISO, alpha: 0, duration: 520, ease: 'Sine.easeOut', onComplete: () => e.destroy() });
  }

  private onEvent(e: ArenaEvent) {
    switch (e.type) {
      case 'dispel':
        this.puff(e.x, sy(e.y) - 20, PALETTE.cream, 7, 46); // 黑影散成光點
        break;
      case 'burst':
        this.ring(e.x, sy(e.y), 90, PALETTE.cream);
        this.cameras.main.flash(120, 255, 244, 223);
        break;
      case 'refuse':
        this.ring(e.x, sy(e.y), e.r, PALETTE.cream);
        this.ring(e.x, sy(e.y), e.r * 0.7, PALETTE.apricot);
        break;
      case 'gong':
        this.ring(e.x, sy(e.y), 520, PALETTE.sky);
        this.ring(e.x, sy(e.y), 300, PALETTE.cream);
        // 畫面不晃動（電腦上沒有震動回饋，晃動只會讓人不舒服），只用光線的變化
        this.cameras.main.flash(160, 169, 211, 234);
        break;
      case 'unravel':
        this.ring(e.x, sy(e.y), 460, PALETTE.sky);
        this.cameras.main.flash(120, 220, 236, 250);
        break;
      case 'impact':
        this.puff(e.x, sy(e.y), 0xd8cdbb, 8, 50);
        this.ring(e.x, sy(e.y), 70, 0xd8cdbb); // 落石：地上揚起一圈塵土，畫面不晃動
        break;
      case 'hurt': {
        const a = this.players.get(e.id);
        if (a) flashMood(a.view, 'blink', 'open', 500);
        // 自己受傷：畫面四周暗紅一下（由介面層畫，見 ArenaView），畫面不晃動
        break;
      }
      case 'revive': {
        const a = this.players.get(e.id);
        if (a) {
          flashMood(a.view, 'gentle', 'smile', 1800);
          this.puff(a.x, sy(a.y) - 40, PALETTE.apricot, 8, 40);
        }
        break;
      }
      case 'rescued': {
        const a = this.npcs.get(e.npcId);
        if (a) {
          this.ring(a.x, sy(a.y), 120, PALETTE.cream);
          this.puff(a.x, sy(a.y) - 30, PALETTE.apricot, 10, 60);
        }
        for (const p of this.players.values()) flashMood(p.view, 'gentle', 'smile', 1500);
        break;
      }
      case 'scripture': {
        this.ring(e.x, sy(e.y), 110, PALETTE.apricot);
        this.puff(e.x, sy(e.y) - 30, PALETTE.cream, 12, 70);
        const a = this.players.get(e.id);
        if (a) flashMood(a.view, 'gentle', 'smile', 2500);
        break;
      }
      case 'pickup': {
        const a = this.players.get(e.id);
        if (a) flashMood(a.view, 'gentle', 'open', 600);
        break;
      }
      case 'stone-hit':
        this.puff(e.x, sy(e.y) - 60, 0xb8ad9c, 6, 34);
        break;
      case 'block':
        this.puff(e.x, sy(e.y) - 36, 0xd8cdbb, 7, 40);
        this.ring(e.x, sy(e.y), 46, PALETTE.cream);
        break;
      case 'lift':
        this.puff(e.x + 26, sy(e.y) - 50, PALETTE.apricot, 6, 34);
        break;
      case 'complete':
        for (const p of this.players.values()) flashMood(p.view, 'gentle', 'smile', 600000);
        break;
      case 'signal': {
        const a = this.players.get(e.id);
        const text = SIGNALS.find((s) => s.id === e.kind)?.label;
        if (!a || !text) break;
        a.bubble.setText(text);
        a.bubbleUntil = this.time.now + 2600;
        setTalking(a.view, true);
        this.time.delayedCall(900, () => {
          if (this.players.get(e.id) === a) setTalking(a.view, false);
        });
        break;
      }
    }
  }
}
