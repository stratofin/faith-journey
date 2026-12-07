// 生存關卡的點陣畫面（正俯視，Survivors 式）。
// 和舊的 ArenaScene 一樣不做任何規則判斷：每一格向 ArenaSource 拿快照，把它畫出來。
// 單人、連線、投影旁觀都是同一個場景。
//
// 點陣的作法：
// - 圖都是 tools/art/pixel/build.py 產生的 PNG，濾鏡用最近鄰（不平滑）。
// - 世界單位 → 像素：一個像素 = TEXEL 個世界單位。精靈一律放大 TEXEL 倍放進世界。
// - 鏡頭的縮放 = 整數倍 × PX，所以畫面上一個像素永遠是整數個螢幕像素，不會糊、不會一格寬一格窄。

import Phaser from 'phaser';
import { ARENA, BOAT, ESCORT, PALETTE, SHADOWS, SIGNALS, kitOf, type ArenaEvent, type ArenaSnapshot, type CrowdDef, type EscortDef, type EscortSnap, type NpcSnap, type Obstacle, type PlayerSnap, type StageDef } from '@faith/shared';
import { ArenaSounds } from '../../audio/arenaSounds';
import { input } from '../../game/input/InputState';
import { label } from '../../game/render/paper';
import { arena, type ArenaSource } from '../source';
import { PIXEL_ART, type PixelKey } from './manifest';
import { t } from '../../i18n';

/** 一個像素是幾個世界單位 */
export const TEXEL = 2;
/** 船身外緣（和 tools/art/pixel/boat.py 的 half() 一樣的形狀，世界單位）：穩住船的任務沿著它描一圈 */
function hullOutline(d: { x: number; y: number; w: number; h: number }, pad = 0): { x: number; y: number }[] {
  const bow = 140 * TEXEL;
  const stern = 80 * TEXEL;
  const base = d.h / 2 + 18 * TEXEL + pad;
  const half = (x: number) => {
    if (x < 0) return base * ((x + bow) / bow) ** 0.65;
    if (x > d.w) return base * Math.sqrt(Math.max(0, 1 - ((x - d.w) / stern) ** 2));
    return base + 30 * TEXEL * Math.sin((Math.PI * x) / d.w) ** 0.8;
  };
  const cy = d.y + d.h / 2;
  const top: { x: number; y: number }[] = [];
  const bottom: { x: number; y: number }[] = [];
  for (let i = 0; i <= 48; i++) {
    const x = -bow + ((d.w + bow + stern) * i) / 48;
    const h = half(x);
    top.push({ x: d.x + x, y: cy - h });
    bottom.push({ x: d.x + x, y: cy + h + 16 * TEXEL });
  }
  return [...top, ...bottom.reverse()];
}

/** 船的圖（tools/art/pixel/boat.py）：甲板左上角在圖裡的位置、桅桿在甲板上的位置（格） */
const BOAT_ART = { left: 150, top: 130, mastX: 640 };
const PX = 1 / TEXEL;
/** 畫面短邊大約要看到幾個像素（實際取整數倍之後會在這附近） */
export const VIEW_TEXELS = 300;
/** 鏡頭每秒靠近角色多少 */
const CAMERA_FOLLOW = 14;
/** 角色腳底在圖裡的位置（32 格高的第 30 格） */
const FEET = 30 / 32;
const OUTLINE = 0x5e483b;
const SHADOW_INK = 0x3d3656;

const CHAR_LOOKS = new Set(Object.keys(PIXEL_ART).filter((k) => k.startsWith('char-')).map((k) => k.slice(5)));
/** 人群避開障礙物時，往上要多空出來的距離（障礙物畫出來的高度） */
const CROWD_CLEAR_ABOVE: Partial<Record<Obstacle['kind'], number>> = { house: 190, tower: 210, wall: 70, stall: 80, fountain: 60, tree: 120, palm: 130, cypress: 140 };
const charKey = (look: string) => `char-${CHAR_LOOKS.has(look) ? look : 'p1'}`;
const moteKey = (v: number) => (v >= 10 ? 'mote-2' : v >= 3 ? 'mote-1' : 'mote-0');

/** 畫布實際像素倍率（和 createGame 相同） */
const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 2);

interface Actor {
  sprite: Phaser.GameObjects.Sprite;
  name: Phaser.GameObjects.Text;
  bubble: Phaser.GameObjects.Text;
  bubbleUntil: number;
  x: number;
  y: number;
}

/** 依 id 對應的物件池：快照裡有的就更新，沒有的收回來，不每格建立與銷毀 */
class Pool<T extends Phaser.GameObjects.Components.Visible> {
  private live = new Map<number | string, T>();
  private spare: T[] = [];
  private seen = new Set<number | string>();
  constructor(private make: () => T) {}
  begin() {
    this.seen.clear();
  }
  get(id: number | string): { obj: T; fresh: boolean } {
    this.seen.add(id);
    let obj = this.live.get(id);
    if (obj) return { obj, fresh: false };
    obj = this.spare.pop() ?? this.make();
    obj.setVisible(true);
    this.live.set(id, obj);
    return { obj, fresh: true };
  }
  /** 這一格沒出現的收回來；onGone 可以在收回前做點事（例如散去的特效） */
  end(onGone?: (obj: T) => void) {
    for (const [id, obj] of this.live) {
      if (this.seen.has(id)) continue;
      onGone?.(obj);
      obj.setVisible(false);
      this.live.delete(id);
      this.spare.push(obj);
    }
  }
  clear() {
    this.live.clear();
    this.spare = [];
  }
}

export class PixelArenaScene extends Phaser.Scene {
  private src!: ArenaSource;
  private stage!: StageDef;
  private players = new Map<string, Actor>();
  private npcs = new Map<string, Actor & { rescued: boolean }>();
  private orbs = new Map<string, Phaser.GameObjects.Image[]>();
  private shadows!: Pool<Phaser.GameObjects.Sprite>;
  private motes!: Pool<Phaser.GameObjects.Sprite>;
  private bolts!: Pool<Phaser.GameObjects.Image>;
  private shots!: Pool<Phaser.GameObjects.Image>;
  private pickups!: Pool<Phaser.GameObjects.Image>;
  /** 收拾目標：地上的零碎 */
  private crumbs!: Pool<Phaser.GameObjects.Image>;
  /** 一幫一幫坐著的人：每一幫的幾個人 */
  private groups = new Map<string, Phaser.GameObjects.Sprite[]>();
  private bibles!: Pool<Phaser.GameObjects.Image>;
  private lamps!: Pool<Phaser.GameObjects.Image>;
  private thorns = new Map<string, Phaser.GameObjects.Image>();
  private beacon: Phaser.GameObjects.Image | null = null;
  private fx!: Phaser.GameObjects.Graphics; // 地上的圈、光（不直接畫在畫面上，先畫進下面的低解析度圖層）
  /** 光與地上的圈：先畫在「一格一個像素」的低解析度圖層，再放大，邊緣才會是像素的鋸齒 */
  private fxLayer: Phaser.GameObjects.RenderTexture | null = null;
  private fxSize = { w: 0, h: 0 };
  // ── 光與暗：雨夜裡，光源把夜色挖開；每完成一個目標夜色淡一些，走完時破曉 ──
  private nightLayer: Phaser.GameObjects.RenderTexture | null = null;
  private nightSize = { w: 0, h: 0 };
  private glow!: Phaser.GameObjects.Image;
  private rainG!: Phaser.GameObjects.Graphics;
  private drops: { x: number; y: number; s: number }[] = [];
  /** 現在的夜色（0～1，慢慢追上目標值） */
  private night = 0;
  /** 一閃即逝的光：照散黑影、晨光、撿到聖經…… */
  private flashes: { x: number; y: number; r: number; life: number; max: number }[] = [];
  /** 營火的位置（夜裡的光源） */
  private campfire: { x: number; y: number } | null = null;
  private top!: Phaser.GameObjects.Graphics; // 體力條、進度
  private focus = new Phaser.Math.Vector2();
  private sounds!: ArenaSounds;
  private labelScale = 1;
  /** 不會動的地名標籤，每格跟著鏡頭調整大小 */
  private staticLabels: Phaser.GameObjects.Text[] = [];
  // ── 特別關卡 ──
  private jesus: Actor | null = null;
  /** 第二章：桅桿與帆（船晃起來會傾斜；只是畫面，不晃鏡頭） */
  private mastG: Phaser.GameObjects.Graphics | null = null;
  private mast: Phaser.GameObjects.Image | null = null;
  /** 無限巴別：往上一層的階梯（撐過時間才出現） */
  private stairs: Phaser.GameObjects.Image | null = null;
  /** 睡著的人（船尾的耶穌）：走完時起來 */
  private sleepers: { sp: Phaser.GameObjects.Sprite; name: Phaser.GameObjects.Text; label: string; look: string; awake: boolean }[] = [];
  /** 山坡上的豬群（馬可福音 5:11-13）：只是畫面 */
  private pigs: { sp: Phaser.GameObjects.Sprite; x: number; y: number; delay: number }[] = [];
  private cross: Phaser.GameObjects.Image | null = null;
  private simon: (Actor & { home: { x: number; y: number }; joined: boolean }) | null = null;
  /** 走路的人的造型：耶穌，或浪子回家的兒子 */
  private walkerLook = 'jesus';
  private crowd: (Actor & { def: CrowdDef; said: boolean })[] = [];
  private pebbles: Phaser.GameObjects.Image[] = [];
  private flying!: Pool<Phaser.GameObjects.Image>;
  private offEvents: () => void = () => {};
  private lastFrameAt = 0;

  constructor() {
    super('arena');
  }

  preload() {
    for (const [key, a] of Object.entries(PIXEL_ART)) {
      if (!this.textures.exists(key)) this.load.spritesheet(key, `pixel/${key}.png`, { frameWidth: a.w, frameHeight: a.h });
    }
  }

  create() {
    this.src = arena.current!;
    this.stage = this.src.stage;
    for (const key of Object.keys(PIXEL_ART)) this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.makeAnims();
    this.players.clear();
    this.npcs.clear();
    this.orbs.clear();
    this.thorns.clear();
    this.jesus = null;
    this.simon = null;
    this.cross = null;
    this.campfire = null;
    this.crowd = [];
    this.pebbles = [];
    this.staticLabels = [];
    this.lastFrameAt = 0;

    const sprite = (key: PixelKey) => () => this.add.sprite(0, 0, key).setScale(TEXEL);
    const image = (key: PixelKey) => () => this.add.image(0, 0, key).setScale(TEXEL);
    this.shadows = new Pool(sprite('shadow-fear'));
    this.motes = new Pool(sprite('mote-0'));
    this.bolts = new Pool(image('bolt'));
    this.shots = new Pool(image('dark-shot'));
    this.pickups = new Pool(image('bread'));
    this.crumbs = new Pool(() => this.add.image(0, 0, 'bread').setScale(TEXEL * 0.6));
    this.pigs = [];
    this.mastG = null;
    this.mast = null;
    this.stairs = null;
    this.sleepers = [];
    const herd = this.stage.herd;
    if (herd) {
      let seed = 51;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < herd.count; i++) {
        const x = herd.x + (rnd() - 0.5) * 520;
        const y = herd.y + (rnd() - 0.5) * 300;
        const sp = this.add.sprite(x, y, 'pig', 0).setOrigin(0.5, 0.9).setScale(TEXEL).setDepth(y).setFlipX(rnd() < 0.5);
        sp.play({ key: 'pig-eat', startFrame: i % 2 });
        sp.anims.msPerFrame = 500 + Math.floor(rnd() * 400);
        this.pigs.push({ sp, x, y, delay: rnd() * 0.8 });
      }
    }
    this.groups = new Map();
    this.bibles = new Pool(image('bible'));
    this.lamps = new Pool(image('lamp'));
    this.flying = new Pool(image('pebble'));

    const cam = this.cameras.main;
    cam.setBackgroundColor(0x9fc292);
    cam.setRoundPixels(true);

    this.drawGround();
    this.drawStatic();
    if (this.stage.escort) this.createEscort(this.stage.escort);
    this.fx = this.make.graphics({}, false);
    this.fxLayer = null;
    this.makeGlowTexture();
    this.glow = new Phaser.GameObjects.Image(this, 0, 0, 'glow').setOrigin(0.5, 0.5);
    this.nightLayer = null;
    this.flashes = [];
    this.night = this.stage.mood?.night ?? 0;
    this.rainG = this.add.graphics().setDepth(9.6e5);
    this.drops = Array.from({ length: 170 }, (_, i) => ({ x: (i * 397) % 1000, y: (i * 613) % 1000, s: 0.7 + ((i * 37) % 10) / 20 }));
    this.top = this.add.graphics().setDepth(1e6);

    this.focus.set(this.stage.start.x, this.stage.start.y);
    this.sounds = new ArenaSounds(this.src.myId, this.stage.mood, !!this.stage.escort && !this.stage.escort.walker);
    this.offEvents = this.src.onEvents((events) => {
      const snap = this.src.snapshot();
      events.forEach((e) => {
        this.onEvent(e);
        this.sounds.event(e, snap);
      });
    });
    this.events.once('shutdown', () => {
      this.offEvents();
      this.sounds.stop();
    });
  }

  private makeAnims() {
    const add = (key: string, tex: string, frames: number[], rate: number, repeat = -1, yoyo = false) => {
      if (this.anims.exists(key)) return;
      this.anims.create({ key, frames: this.anims.generateFrameNumbers(tex, { frames }), frameRate: rate, repeat, yoyo });
    };
    for (const look of CHAR_LOOKS) {
      add(`char-${look}-idle`, `char-${look}`, [0, 1], 2);
      add(`char-${look}-walk`, `char-${look}`, [2, 3, 4, 5], 9);
    }
    for (const k of ['fear', 'rumor', 'apathy', 'grasp', 'anxiety', 'rumination', 'loneliness', 'billow']) add(`shadow-${k}`, `shadow-${k}`, [0, 1, 2], 6, -1, true);
    for (const k of ['mote-0', 'mote-1', 'mote-2']) add(k, k, [0, 1], 4);
    add('dispel', 'dispel', [0, 1, 2, 3], 16, 0);
    add('campfire', 'campfire', [0, 1], 5);
    add('pig-eat', 'pig', [0, 1], 2);
    add('pig-run', 'pig', [2, 3], 12);
  }

  // ───────── 不會動的東西 ─────────

  /** 地面：一格 32 像素（64 世界單位）。草地有四種隨機變化；特別關卡另有石板地與沙土路 */
  private drawGround() {
    const cell = 32 * TEXEL;
    const pad = 4;
    const cols = Math.ceil(this.stage.width / cell) + pad * 2;
    const rows = Math.ceil(this.stage.height / cell) + pad * 2;
    const rt = this.add.renderTexture(-pad * cell, -pad * cell, cols * 32, rows * 32).setOrigin(0, 0).setScale(TEXEL).setDepth(0);
    const e = this.stage.escort;
    const wall = this.stage.obstacles.filter((o) => o.kind === 'wall');
    const cityRight = e && wall.length ? Math.max(...wall.map((o) => o.x)) + 10 : -1;
    const nearPath = (x: number, y: number) => {
      if (!e) return false;
      for (let i = 1; i < e.path.length; i++) {
        const a = e.path[i - 1]!;
        const b = e.path[i]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
        if (Math.hypot(a.x + dx * t - x, a.y + dy * t - y) < 64) return true;
      }
      return false;
    };
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = (c - pad) * cell + cell / 2;
        const wy = (r - pad) * cell + cell / 2;
        let key: PixelKey = 'tile-grass';
        let frame = ((c * 7 + r * 13) ^ (c * r)) % 9 === 0 ? 1 + ((c + r) % 3) : 0;
        if (e && wx < cityRight && wy > 150 && wy < 1350) {
          key = 'tile-pave';
          frame = 0;
        } else if (nearPath(wx, wy)) {
          key = 'tile-sand';
          frame = 0;
        }
        rt.stamp(key, frame, c * 32, r * 32, { originX: 0, originY: 0 });
      }
    }
    for (const t of this.stage.traps) {
      if (t.kind !== 'mud') continue;
      this.add.tileSprite(t.x, t.y, t.w * PX, t.h * PX, 'tile-mud').setOrigin(0, 0).setScale(TEXEL).setDepth(1);
    }
    for (const o of this.stage.obstacles) {
      if (o.kind !== 'water') continue;
      this.add.tileSprite(o.x - 8, o.y, (o.w + 16) * PX, o.h * PX, 'tile-water').setOrigin(0, 0).setScale(TEXEL).setDepth(1);
    }
    (rt as unknown as { render?: () => void }).render?.();
    // 第二章：船。甲板是木板，四周一圈船身；岸邊到船之間一條跳板
    const boat = this.stage.boat;
    if (boat) {
      const d = boat.deck;
      // 一世紀加利利的漁船（圖在 tools/art/pixel/boat.py）：甲板左上角對齊圖裡的 (BOAT_ART.left, BOAT_ART.top)
      this.add.tileSprite(500, 950, (d.x - 500) * PX, 100 * PX, 'tile-deck').setOrigin(0, 0).setScale(TEXEL).setDepth(1.1);
      this.add.image(d.x - BOAT_ART.left * TEXEL, d.y - BOAT_ART.top * TEXEL, 'boat-hull').setOrigin(0, 0).setScale(TEXEL).setDepth(1.2);
      // 桅桿：腳在船中央，跟著船身傾斜；帆在暴風中捲著，風浪平靜之後張開
      this.mast = this.add.image(d.x + BOAT_ART.mastX * TEXEL, d.y + d.h / 2, 'boat-mast', 0).setOrigin(0.5, 1).setScale(TEXEL).setDepth(d.y + d.h / 2);
      this.mastG = this.add.graphics().setDepth(d.y + d.h / 2);
    }
    // 無限巴別：往上一層的階梯（撐過時間才出現）
    const up = this.stage.endless ? this.stage.objectives[1] : undefined;
    if (up?.kind === 'reach') this.stairs = this.put('stairs', up.zone.x, up.zone.y + 30).setVisible(false);
    // 地圖邊界：一圈深一點的邊，讓人知道走不出去
    this.add.graphics().setDepth(2).lineStyle(8, OUTLINE, 0.25).strokeRect(0, 0, this.stage.width, this.stage.height);
  }

  private put(key: PixelKey, x: number, y: number, originY = 1, frame = 0) {
    return this.add.image(Math.round(x), Math.round(y), key, frame).setOrigin(0.5, originY).setScale(TEXEL).setDepth(y);
  }

  private drawStatic() {
    for (const t of this.stage.traps) {
      if (t.kind === 'thorns') {
        this.thorns.set(t.id, this.put('thorns', t.x + t.w / 2, t.y + t.h / 2, 0.5).setDepth(3));
      } else if (t.kind === 'rockfall') {
        // 落石區：地上散著碎石，提醒這裡不安全
        const g = this.add.graphics().setDepth(2);
        g.fillStyle(0x8f7860, 0.18).fillRect(t.x, t.y, t.w, t.h);
        for (let i = 0; i < 16; i++) this.put('pebble', t.x + ((i * 97) % t.w), t.y + ((i * 211) % t.h), 0.5).setDepth(3);
      }
    }
    for (const o of this.stage.obstacles) this.drawObstacle(o);
    const hold = this.stage.objectives.find((o) => o.kind === 'hold');
    if (hold?.kind === 'hold' && !this.stage.props) this.beacon = this.put('beacon', hold.zone.x, hold.zone.y + 8);
    // 只是場景的人物（例如山坡上分餅的耶穌與帶著餅和魚的孩子）
    for (const pr of this.stage.props ?? []) {
      const a = this.newActor(pr.look, pr.x, pr.y, t(pr.name), pr.look === 'jesus' ? '#f5d58a' : '#e8d9c0');
      a.sprite.setFlipX(pr.facing < 0).setDepth(pr.y);
      if (pr.pose === 'sleep') {
        // 枕著枕頭睡覺（馬可福音 4:38）：躺著的那一格，頭下一個小枕頭
        a.sprite.setFrame(6);
        // 枕頭放在頭那一側（躺著的那一格，面向左時頭在左邊）
        const px = pr.facing < 0 ? pr.x - 40 : pr.x + 14;
        this.add.graphics().setDepth(pr.y - 1).fillStyle(OUTLINE, 1).fillRect(px, pr.y - 14, 26, 14).fillStyle(PALETTE.cream, 1).fillRect(px + 2, pr.y - 12, 22, 10);
        // 醒來之後名牌去掉括號裡的「在船尾睡覺」
        this.sleepers.push({ sp: a.sprite, name: a.name, label: t(pr.name).replace(/\s*[（(].*[）)]/, ''), look: pr.look, awake: false });
      } else {
        a.sprite.play(`${charKey(pr.look)}-idle`);
      }
      this.sizeLabel(a.name).setPosition(pr.x, pr.y - 30 * TEXEL - 6).setDepth(1e6 - 2);
    }
    if (this.stage.escort) {
      for (const m of this.stage.escort.landmarks) {
        if (m.key === 'bridge') this.put('bridge', m.x, m.y, 0.5).setDepth(2);
        else if (m.key === 'temple') this.put('temple', m.x, m.y + 40);
        else this.put('hill', m.x, m.y + 120).setDepth(m.y - 200);
      }
      if (this.stage.escort.throng) this.bakeCrowd(this.stage.escort);
      return;
    }
    // 營火：出發與回來的地方（原本叫「聚集點」）。坐墊圍著火
    const s = this.stage.start;
    for (const [dx, dy] of [[-70, -40], [0, -78], [70, -40]] as const) this.put('cushion', s.x + dx, s.y + dy, 0.5).setDepth(2);
    const fire = this.add.sprite(s.x, s.y - 30, 'campfire').setOrigin(0.5, 0.9).setScale(TEXEL).setDepth(s.y - 30);
    fire.play('campfire');
    this.campfire = { x: s.x, y: s.y - 50 };
    this.staticLabels.push(label(this, s.x, s.y - 130, t('營火'), 13).setDepth(1e6 - 1));
  }

  /**
   * 特別關卡：路兩旁人山人海（路加福音 23:27「有許多百姓跟隨耶穌」）。
   * 為了省資源，幾千個人一次畫進兩張底圖（路的北邊一張畫在所有東西後面，南邊一張畫在路上的人前面），
   * 之後每一格畫面只要畫兩張圖。最靠近路的那一排，挑少數幾個做成會動的角色，看起來人群是活的。
   * 路本身（耶穌走的路線兩側）完全空出來。
   */
  private bakeCrowd(def: EscortDef) {
    const path = def.path;
    const pathY = (x: number) => {
      if (x <= path[0]!.x) return path[0]!.y;
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1]!;
        const b = path[i]!;
        if (x <= b.x) return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x || 1);
      }
      return path[path.length - 1]!.y;
    };
    const W = this.stage.width;
    const H = this.stage.height;
    const endX = path[path.length - 1]!.x - 120; // 各各他的小山上不站人
    const wall = this.stage.obstacles.filter((o) => o.kind === 'wall');
    const cityRight = wall.length ? Math.max(...wall.map((o) => o.x + o.w)) : -1;
    let seed = 20261129;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const blocked = (x: number, y: number) =>
      // 障礙物畫出來比它的範圍高（屋頂、樹冠）：上面也空出來，人不會站到屋頂上
      this.stage.obstacles.some((o) => x > o.x - 28 && x < o.x + o.w + 28 && y > o.y - (CROWD_CLEAR_ABOVE[o.kind] ?? 20) && y < o.y + o.h + 46) ||
      def.crowd.some((c) => Math.abs(c.x - x) < 60 && Math.abs(c.y - y) < 50) ||
      def.landmarks.some((m) => m.key !== 'bridge' && Math.abs(m.x - x) < 260 && y < m.y + 160 && y > m.y - 260);
    const townsfolk = ['onlooker-merchant', 'onlooker-mother', 'onlooker-shepherd', 'onlooker-youth', 'elder', 'mourner-b', 'p1', 'p2', 'p3', 'traveler', 'weary', 'welcome'] as const;
    const mourners = ['mourner-a', 'mourner-b', 'onlooker-mother', 'welcome'] as const;
    const rtW = Math.ceil(W / TEXEL);
    const rtH = Math.ceil(H / TEXEL) + 40;
    const back = this.add.renderTexture(0, -40, rtW, rtH).setOrigin(0, 0).setScale(TEXEL).setDepth(4);
    const front = this.add.renderTexture(0, -40, rtW, rtH).setOrigin(0, 0).setScale(TEXEL).setDepth(2e5);
    const live: { look: string; x: number; y: number; flip: boolean }[] = [];
    const CLEAR_N = 150; // 路中心往北空出來的距離
    const CLEAR_S = 190; // 往南（南邊的人畫在前面，多留一點）
    const ROW = 26;
    let nextSoldier = 260;
    for (const side of [-1, 1] as const) {
      const rt = side < 0 ? back : front;
      // 北邊從遠到近畫、南邊從近到遠畫：後面的人先畫，前面的人蓋在上面
      const rows: number[] = [];
      for (let r = 0; r < 40; r++) rows.push(r);
      if (side < 0) rows.reverse();
      for (const r of rows) {
        for (let x = 30 + (r % 2) * 11; x < Math.min(endX, W - 30); x += 22) {
          const py = pathY(x);
          const y = py + side * ((side < 0 ? CLEAR_N : CLEAR_S) + r * ROW) + (rnd() - 0.5) * 10;
          const inCity = x < cityRight;
          const top = inCity ? 175 : 70;
          const bottom = inCity ? 1330 : H - 12;
          if (y < top || y > bottom) continue;
          // 靠近路的幾排最擠，越往後越稀
          const keep = r < 3 ? 0.93 : r < 8 ? 0.8 : 0.62;
          if (rnd() > keep) continue;
          const px = x + (rnd() - 0.5) * 12;
          if (blocked(px, y)) continue;
          let look: string;
          if (r === 0 && px > nextSoldier && px < cityRight + 900) {
            look = 'soldier'; // 城裡到城門外，路邊每隔一段站著押解的士兵
            nextSoldier = px + 380 + rnd() * 160;
          } else if (px > cityRight && px < cityRight + 900 && rnd() < 0.45) {
            look = mourners[Math.floor(rnd() * mourners.length)]!; // 城門外：跟著哭的婦女們（路加福音 23:27）
          } else {
            look = townsfolk[Math.floor(rnd() * townsfolk.length)]!;
          }
          // 人大多面向路（看著耶穌經過），身體朝左或朝右都有
          const flip = rnd() < 0.5;
          if (r === 0 && rnd() < 0.12 && live.length < 70) {
            live.push({ look, x: px, y, flip });
            continue;
          }
          const shade = r < 4 ? 0xffffff : r < 10 ? 0xe2d8cc : 0xc4b8aa;
          rt.stamp(charKey(look), rnd() < 0.5 ? 0 : 1, px / TEXEL, y / TEXEL + 40 / TEXEL, {
            originX: 0.5,
            originY: FEET,
            scaleX: flip ? -1 : 1,
            tint: shade,
          });
        }
      }
    }
    for (const rt of [back, front]) (rt as unknown as { render?: () => void }).render?.();
    // 最前排少數幾個會動（待機的兩格動畫），人群看起來是活的
    for (const p of live) {
      const sp = this.add.sprite(p.x, p.y, charKey(p.look), 0).setOrigin(0.5, FEET).setScale(TEXEL).setFlipX(p.flip);
      sp.setDepth(p.y < pathY(p.x) ? 4.5 : 2e5 + 1);
      sp.play({ key: `${charKey(p.look)}-idle`, startFrame: Math.floor(rnd() * 2) });
      sp.anims.msPerFrame = 380 + Math.floor(rnd() * 300);
    }
  }

  private drawObstacle(o: Obstacle) {
    const cx = o.x + o.w / 2;
    const base = o.y + o.h;
    switch (o.kind) {
      case 'rock':
      case 'tree':
      case 'house':
      case 'tower':
      case 'stall':
      case 'fountain':
      case 'palm':
      case 'cypress':
        this.put(o.kind, cx, base + (o.kind === 'rock' ? 8 : 4));
        return;
      case 'water':
        return; // 畫在地面上
      case 'wall': {
        const w = PIXEL_ART.wall.w * TEXEL;
        const h = PIXEL_ART.wall.h * TEXEL;
        if (o.w >= o.h) for (let x = o.x; x < o.x + o.w; x += w) this.put('wall', x + w / 2, base + 4).setCrop(0, 0, Math.min(PIXEL_ART.wall.w, Math.ceil((o.x + o.w - x) * PX)), PIXEL_ART.wall.h);
        else for (let y = o.y + h * 0.6; y <= o.y + o.h + 1; y += h * 0.6) this.put('wall', cx, Math.min(y, base) + 4);
        return;
      }
      default: {
        // 籬笆
        if (o.w >= o.h) for (let x = o.x; x < o.x + o.w; x += 16 * TEXEL) this.put('fence-h', x + 8 * TEXEL, base + 4);
        else for (let y = o.y + 16 * TEXEL; y <= o.y + o.h + 1; y += 16 * TEXEL) this.put('fence-v', cx, y);
      }
    }
  }

  // ───────── 每一格 ─────────

  update() {
    const nowMs = performance.now();
    const deltaMs = this.lastFrameAt ? Math.min(250, nowMs - this.lastFrameAt) : 16.7;
    this.lastFrameAt = nowMs;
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
    // 無限巴別：爬上一層，地圖換了，整個畫面依新的地圖重建
    if (this.src.stage !== this.stage) {
      this.scene.restart();
      return;
    }
    const snap = this.src.snapshot();
    if (!snap) return;
    this.sounds.frame(snap);
    const now = this.time.now;
    this.fx.clear();
    this.top.clear();
    this.updateCamera(snap, deltaMs);

    this.drawObjective(snap, now);
    this.drawZones(snap, now);
    this.syncPlayers(snap, now);
    this.syncNpcs(snap);
    this.syncHerd(snap, deltaMs);
    this.syncShadows(snap, now);
    this.syncMotes(snap);
    this.syncItems(snap, now);
    this.drawTrapsAndRocks(snap, now);
    this.drawLights(snap);
    if (snap.escort) this.syncEscort(snap.escort, deltaMs, now);
    this.flushFx();
    this.drawNight(snap, deltaMs);
  }

  /** 光暈的圖：中心亮、往外一圈一圈變淡（分成幾階，放大後是像素的同心圈） */
  private makeGlowTexture() {
    if (this.textures.exists('glow')) return;
    const n = 64;
    const c = document.createElement('canvas');
    c.width = c.height = n;
    const g = c.getContext('2d')!;
    const img = g.createImageData(n, n);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const d = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2);
        const a = d < 0.45 ? 1 : d < 0.65 ? 0.78 : d < 0.82 ? 0.5 : d < 1 ? 0.22 : 0;
        const i = (y * n + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = Math.round(a * 255);
      }
    }
    g.putImageData(img, 0, 0);
    this.textures.addCanvas('glow', c)?.setFilter(Phaser.Textures.FilterMode.NEAREST);
  }

  /**
   * 夜色與雨。夜色是一張「一格一個像素」的暗藍色圖層，蓋在地面與角色上面、文字與體力條下面；
   * 每個光源（角色、燈臺、光點、照散黑影的那一下……）把它挖開一個圓，再疊一點暖黃，
   * 所以在暗暗的雨夜裡，光走到哪裡、哪裡就亮起來。
   */
  private drawNight(snap: ArenaSnapshot, deltaMs: number) {
    const mood = this.stage.mood;
    if (!mood) return;
    const dt = deltaMs / 1000;
    // 走完才破曉；困難失敗（倒下太多次）時維持原本的夜色
    const done = snap.phase === 'complete' && snap.outcome !== 'failed';
    // 每完成一個目標，夜色淡一些；走完時破曉（幾秒內亮起來）
    const target = done ? 0 : mood.night * (1 - (0.55 * snap.objective.index) / Math.max(1, snap.objective.total));
    this.night += (target - this.night) * (1 - Math.exp(-dt * (done ? 0.8 : 1.2)));
    const cam = this.cameras.main;
    const view = cam.worldView;
    const ox = Math.floor(view.x / TEXEL) * TEXEL - TEXEL * 2;
    const oy = Math.floor(view.y / TEXEL) * TEXEL - TEXEL * 2;

    // ── 雨：斜斜落下的短線，夜越淡雨越小 ──
    this.rainG.clear();
    const rain = mood.rain ? Math.min(1, this.night / Math.max(0.01, mood.night)) : 0;
    if (rain > 0.03) {
      const w = view.width + 40;
      const h = view.height + 40;
      this.rainG.fillStyle(0xbfe3f0, 0.55 * rain);
      const count = Math.round(this.drops.length * rain);
      for (let i = 0; i < count; i++) {
        const d = this.drops[i]!;
        d.y += 560 * d.s * dt;
        d.x -= 90 * d.s * dt;
        const px = view.x - 20 + ((((d.x / 1000) * w) % w) + w) % w;
        const py = view.y - 20 + ((((d.y / 1000) * h) % h) + h) % h;
        this.rainG.fillRect(Math.round(px / TEXEL) * TEXEL, Math.round(py / TEXEL) * TEXEL, TEXEL, TEXEL * 4);
      }
    }

    // ── 夜色 ──
    this.flashes = this.flashes.filter((f) => (f.life -= dt) > 0);
    const w = Math.ceil(view.width / TEXEL) + 4;
    const h = Math.ceil(view.height / TEXEL) + 4;
    if (this.night < 0.01) {
      this.nightLayer?.setVisible(false);
      return;
    }
    if (!this.nightLayer || w > this.nightSize.w || h > this.nightSize.h) {
      this.nightLayer?.destroy();
      this.nightSize = { w: w + 32, h: h + 32 };
      this.nightLayer = this.add.renderTexture(0, 0, this.nightSize.w, this.nightSize.h).setOrigin(0, 0).setScale(TEXEL).setDepth(9.5e5);
      this.nightLayer.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    const layer = this.nightLayer.setVisible(true).setPosition(ox, oy);
    layer.clear();
    layer.fill(0x1b2140, this.night);

    // 光源：位置（世界）、半徑（世界單位）、要不要疊暖黃
    const lights: [number, number, number, boolean][] = [];
    for (const p of snap.players) lights.push([p.x, p.y - 16, p.down ? 70 : 150 + (p.firing ? 50 : 0) + (p.flash ? 40 : 0), true]);
    for (const z of snap.zones) if (z.kind !== 'mark') lights.push([z.x, z.y, z.r * (z.kind === 'lamp' ? (z.pulse ? 1.3 : 1.05) : 0.8), z.kind === 'lamp']);
    const o = this.stage.objectives[snap.objective.index];
    const holdIndex = this.stage.objectives.findIndex((x) => x.kind === 'hold');
    if (this.beacon && holdIndex >= 0) {
      const lit = snap.objective.index > holdIndex ? 1 : snap.objective.index === holdIndex ? snap.objective.progress : 0;
      if (lit > 0.02) lights.push([this.beacon.x, this.beacon.y - 70, 120 + 220 * lit, true]);
    }
    if (o?.kind === 'hold' && snap.objective.progress > 0) lights.push([o.zone.x, o.zone.y, o.zone.r * (0.6 + snap.objective.progress), true]);
    for (const b of snap.bibles) lights.push([b.x, b.y, 70, true]);
    if (this.campfire) lights.push([this.campfire.x, this.campfire.y, 190 + Math.sin(this.time.now / 140) * 8, true]);
    for (const n of snap.npcs) if (n.state === 'rescued') lights.push([n.x, n.y - 20, 80, false]);
    for (const w2 of snap.waves) lights.push([w2.x, w2.y, w2.r * (w2.echo ? 1 : 0.8) * (1 - w2.fade * 0.6), false]);
    for (const b of snap.bolts) lights.push([b.x, b.y - 16, 34, false]);
    // 光點：只算離鏡頭中心最近的 40 顆
    const cx = view.centerX;
    const cy = view.centerY;
    const motes = snap.motes.length > 40 ? [...snap.motes].sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy)).slice(0, 40) : snap.motes;
    for (const m of motes) lights.push([m.x, m.y - 6, m.v >= 10 ? 44 : 24, false]);
    for (const f of this.flashes) lights.push([f.x, f.y, f.r * (f.life / f.max), false]);

    const g = this.glow;
    for (const [x, y, r] of lights) {
      g.clearTint().setAlpha(1).setPosition((x - ox) * PX, (y - oy) * PX).setScale((r * 2 * PX) / 64);
      layer.erase(g);
    }
    // 暖黃的光暈：只給人、燈臺、聖經
    g.setTint(0xf5b45a).setAlpha(Math.min(0.35, 0.5 * this.night));
    for (const [x, y, r, warm] of lights) {
      if (!warm) continue;
      g.setPosition((x - ox) * PX, (y - oy) * PX).setScale((r * 1.6 * PX) / 64);
      layer.draw(g);
    }
    (layer as unknown as { render?: () => void }).render?.();
  }

  private flash(x: number, y: number, r: number, seconds: number) {
    if (!this.stage.mood || this.flashes.length > 60) return;
    this.flashes.push({ x, y, r, life: seconds, max: seconds });
  }

  /** 把這一格畫好的光（世界座標）縮小畫進低解析度圖層，圖層再放大 TEXEL 倍蓋在地面上 */
  private flushFx() {
    const cam = this.cameras.main;
    const view = cam.worldView;
    const w = Math.ceil(view.width / TEXEL) + 4;
    const h = Math.ceil(view.height / TEXEL) + 4;
    if (!this.fxLayer || w > this.fxSize.w || h > this.fxSize.h) {
      this.fxLayer?.destroy();
      this.fxSize = { w: w + 32, h: h + 32 };
      this.fxLayer = this.add.renderTexture(0, 0, this.fxSize.w, this.fxSize.h).setOrigin(0, 0).setScale(TEXEL).setDepth(5);
      this.fxLayer.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    // 圖層左上角對齊像素格，光的鋸齒才不會跟著鏡頭抖
    const ox = Math.floor(view.x / TEXEL) * TEXEL - TEXEL * 2;
    const oy = Math.floor(view.y / TEXEL) * TEXEL - TEXEL * 2;
    this.fxLayer.setPosition(ox, oy);
    this.fx.setScale(PX).setPosition(-ox * PX, -oy * PX);
    this.fxLayer.clear();
    this.fxLayer.draw(this.fx);
    (this.fxLayer as unknown as { render?: () => void }).render?.();
  }

  /** 文字標籤保持固定的螢幕大小 */
  private sizeLabel(t: Phaser.GameObjects.Text) {
    t.setScale(this.labelScale);
    return t;
  }

  private setWalk(sprite: Phaser.GameObjects.Sprite, look: string, moving: boolean, down: boolean) {
    const key = charKey(look);
    if (down) {
      if (sprite.anims.isPlaying) sprite.anims.stop();
      sprite.setTexture(key, 6);
      return;
    }
    const anim = `${key}-${moving ? 'walk' : 'idle'}`;
    if (sprite.anims.currentAnim?.key !== anim || !sprite.anims.isPlaying) sprite.play(anim, true);
  }

  private newActor(look: string, x: number, y: number, nameText: string, color = '#fff4df'): Actor {
    const sprite = this.add.sprite(x, y, charKey(look), 0).setOrigin(0.5, FEET).setScale(TEXEL);
    const name = this.sizeLabel(label(this, x, y, nameText, 12));
    name.setBackgroundColor(color);
    const bubble = this.sizeLabel(label(this, x, y, '', 14)).setVisible(false);
    bubble.setBackgroundColor('#f5d58a').setWordWrapWidth(220, true);
    return { sprite, name, bubble, bubbleUntil: 0, x, y };
  }

  private syncPlayers(snap: ArenaSnapshot, now: number) {
    const seen = new Set<string>();
    for (const p of snap.players) {
      seen.add(p.id);
      let a = this.players.get(p.id);
      if (!a) {
        a = this.newActor(p.look, p.x, p.y, '');
        this.players.set(p.id, a);
      }
      a.x = p.x;
      a.y = p.y;
      a.sprite.setPosition(p.x, p.y).setDepth(p.y).setFlipX(p.facing < 0);
      this.setWalk(a.sprite, p.look, p.moving, p.down);
      a.sprite.setAlpha(!p.connected ? 0.4 : p.hidden ? 0.45 : p.hurt && Math.floor(now / 70) % 2 ? 0.4 : 1);
      if (p.dashing) a.sprite.setTint(0xd9f0f8);
      else a.sprite.clearTint();
      const mine = p.id === this.src.myId;
      const head = p.y - 30 * TEXEL;
      a.name.setText(`${p.name}${mine && this.src.online ? t('（你）') : ''}${p.connected ? '' : t('・重新連線中')}`);
      this.sizeLabel(a.name).setPosition(p.x, head - 6).setDepth(1e6 - 2);
      this.sizeLabel(a.bubble).setPosition(p.x, head - 22).setDepth(1e6 - 1).setVisible(now < a.bubbleUntil);
      this.drawPlayerOverlay(p, mine, head, now);
      this.syncOrbs(p);
    }
    for (const [id, a] of this.players) {
      if (seen.has(id)) continue;
      a.sprite.destroy();
      a.name.destroy();
      a.bubble.destroy();
      for (const o of this.orbs.get(id) ?? []) o.destroy();
      this.orbs.delete(id);
      this.players.delete(id);
    }
  }

  /** 環繞的光：每顆光球一張圖 */
  private syncOrbs(p: PlayerSnap) {
    let list = this.orbs.get(p.id);
    if (!list) this.orbs.set(p.id, (list = []));
    while (list.length < p.orbs.length) list.push(this.add.image(0, 0, 'orb').setScale(TEXEL));
    list.forEach((img, i) => {
      const o = p.orbs[i];
      img.setVisible(!!o && !p.down);
      if (o) img.setPosition(o.x, o.y - 16).setDepth(o.y + 1);
    });
  }

  private drawPlayerOverlay(p: PlayerSnap, mine: boolean, head: number, now: number) {
    const g = this.top;
    // 體力條（像素格）
    const w = 40;
    g.fillStyle(OUTLINE, 0.9).fillRect(p.x - w / 2 - 2, head - 4, w + 4, 6);
    g.fillStyle(p.hp > 35 ? 0x88af7e : PALETTE.coral, 1).fillRect(p.x - w / 2, head - 2, Math.max(0, Math.round((w * p.hp) / 100 / 2) * 2), 2);
    // 腳下的圈：自己是杏黃色
    this.fx.lineStyle(2, mine ? PALETTE.apricot : PALETTE.cream, mine ? 0.9 : 0.5).strokeEllipse(p.x, p.y, 40, 20);
    if (p.down) {
      this.fx.lineStyle(4, PALETTE.cream, 0.5).strokeCircle(p.x, p.y, 40);
      if (p.revive > 0) g.fillStyle(PALETTE.apricot, 1).fillRect(p.x - 20, head - 14, Math.round(40 * p.revive), 4);
      return;
    }
    if (p.blessed > 0) {
      const fade = p.blessed <= 2 && Math.floor(now / 150) % 2 ? 0.3 : 1;
      this.fx.fillStyle(PALETTE.apricot, 0.2 * fade).fillCircle(p.x, p.y - 24, 40);
      this.fx.lineStyle(2, PALETTE.apricot, 0.9 * fade).strokeCircle(p.x, p.y - 24, 40);
    }
    if (p.haste) this.fx.lineStyle(3, PALETTE.sky, 0.8).strokeEllipse(p.x, p.y, 56, 28);
    if (p.fervent) this.fx.fillStyle(PALETTE.apricot, 0.35).fillEllipse(p.x, p.y, 50, 24);
    // 送食物：手上拿著幾份餅和魚（頭上一排小麵包）
    for (let i = 0; i < p.carry; i++) {
      const bx = Math.round(p.x / 2) * 2 - p.carry * 6 + i * 12;
      const by = Math.round((head + 16) / 2) * 2;
      g.fillStyle(OUTLINE, 1).fillRect(bx - 1, by - 1, 10, 7);
      g.fillStyle(0xe9b872, 1).fillRect(bx, by, 8, 5);
      g.fillStyle(0xf6d8a4, 1).fillRect(bx + 1, by + 1, 4, 1);
    }
    // 大絕招集滿：自己頭上跳出一格「!」（點畫面或按鍵就放）
    if (mine && p.charge >= 100) {
      const bob = Math.floor(now / 260) % 2 ? 2 : 0;
      const bx = Math.round(p.x / 2) * 2 - 8;
      const by = Math.round((head - 60) / 2) * 2 - bob;
      g.fillStyle(OUTLINE, 1).fillRect(bx - 2, by - 2, 20, 24);
      g.fillStyle(PALETTE.apricot, 1).fillRect(bx, by, 16, 20);
      g.fillStyle(OUTLINE, 1).fillRect(bx + 6, by + 3, 4, 9).fillRect(bx + 6, by + 14, 4, 4);
      g.fillStyle(OUTLINE, 1).fillRect(bx + 6, by + 22, 4, 2);
    }
    // 晨光集滿：腳邊的小箭頭變杏黃（輔助模式要自己按，提醒一下）
    if (mine && p.mode !== 'auto') {
      const a = Math.atan2(p.headY, p.headX);
      const tip = (d: number, off: number): [number, number] => [p.x + Math.cos(a + off) * d, p.y + Math.sin(a + off) * d];
      const [tx, ty] = tip(40, 0);
      const [ux, uy] = tip(28, -0.5);
      const [vx, vy] = tip(28, 0.5);
      this.fx.fillStyle(p.charge >= 100 ? PALETTE.apricot : PALETTE.cream, p.charge >= 100 ? 0.95 : 0.5).fillTriangle(tx, ty, ux, uy, vx, vy);
    }
  }

  /** 光：提燈類的三角形、拒絕的一圈、晨光的弧、回聲的圈、尋路的光 */
  private drawLights(snap: ArenaSnapshot) {
    const g = this.fx;
    for (const p of snap.players) {
      if (!p.firing || p.down) continue;
      const mine = p.id === this.src.myId;
      const light = kitOf(p.role).light;
      if (light.type === 'refuse') {
        if (p.flash) g.fillStyle(PALETTE.cream, 0.35).fillCircle(p.x, p.y, light.radius);
        g.lineStyle(2, PALETTE.apricot, mine ? 0.5 : 0.3).strokeCircle(p.x, p.y, light.radius);
        continue;
      }
      // 升級可能讓範圍變大：用角色的基本範圍乘上「光更亮」的倍率
      const lv = p.loadout.light ?? 0;
      const range = light.range * (1 + 0.12 * ((lv >= 1 ? 1 : 0) + (lv >= 4 ? 1 : 0)));
      const aim = Math.atan2(p.aimY, p.aimX);
      const steps = Math.max(2, Math.ceil(light.half / 0.25));
      const pts: [number, number][] = [];
      for (let k = 0; k <= steps; k++) {
        const t = aim - light.half + (light.half * 2 * k) / steps;
        pts.push([p.x + Math.cos(t) * range, p.y - 16 + Math.sin(t) * range]);
      }
      g.fillStyle(p.flash ? PALETTE.cream : PALETTE.apricot, p.flash ? 0.45 : mine ? 0.2 : 0.12);
      for (let k = 0; k < steps; k++) g.fillTriangle(p.x, p.y - 16, pts[k]![0], pts[k]![1], pts[k + 1]![0], pts[k + 1]![1]);
      g.lineStyle(2, PALETTE.apricot, 0.75);
      for (let k = 0; k < steps; k++) g.lineBetween(pts[k]![0], pts[k]![1], pts[k + 1]![0], pts[k + 1]![1]);
    }
    for (const w of snap.waves) {
      const alpha = 1 - w.fade * 0.75;
      if (w.echo) {
        g.lineStyle(6, PALETTE.apricot, 0.45 * alpha).strokeCircle(w.x, w.y, w.r);
        g.lineStyle(2, PALETTE.cream, 0.9 * alpha).strokeCircle(w.x, w.y, w.r);
        continue;
      }
      const pts: Phaser.Math.Vector2[] = [];
      for (let i = 0; i <= 18; i++) {
        const t = w.angle - w.half + (w.half * 2 * i) / 18;
        pts.push(new Phaser.Math.Vector2(w.x + Math.cos(t) * w.r, w.y - 12 + Math.sin(t) * w.r));
      }
      g.lineStyle(ARENA.waveThickness * 0.9, PALETTE.apricot, 0.3 * alpha).strokePoints(pts);
      g.lineStyle(ARENA.waveThickness * 0.4, PALETTE.cream, 0.9 * alpha).strokePoints(pts);
    }
  }

  private syncNpcs(snap: ArenaSnapshot) {
    for (const n of snap.npcs) {
      if (n.group) {
        this.syncGroup(n);
        continue;
      }
      let a = this.npcs.get(n.id);
      if (!a) {
        a = { ...this.newActor(n.look, n.x, n.y, t(n.name), '#c7b5de'), rescued: false };
        a.sprite.setFlipX(true).setDepth(n.y);
        this.npcs.set(n.id, a);
      }
      this.setWalk(a.sprite, n.look, false, false);
      this.sizeLabel(a.name).setPosition(n.x, n.y - 30 * TEXEL - 6).setDepth(1e6 - 2);
      if (n.state === 'rescued' && !a.rescued) a.rescued = true;
      if (n.state === 'trapped') {
        // 困住他的黑影：一圈暗霧，被光照著慢慢散去
        this.fx.fillStyle(SHADOW_INK, 0.28 * (1 - n.progress)).fillCircle(n.x, n.y, 72);
        this.fx.lineStyle(6, SHADOW_INK, 0.7 * (1 - n.progress * 0.7)).strokeCircle(n.x, n.y, 72);
        if (n.progress > 0) this.top.fillStyle(PALETTE.apricot, 1).fillRect(n.x - 20, n.y - 30 * TEXEL - 20, Math.round(40 * n.progress), 4);
      }
    }
  }

  /**
   * 一幫坐在草地上的人（馬可福音 6:39）：幾個人圍成一圈。
   * 還沒吃飽的顏色暗一些，頭上有幾格表示分到了多少；吃飽了亮起來，手上有餅。
   */
  private syncGroup(n: NpcSnap) {
    let list = this.groups.get(n.id);
    if (!list) {
      const looks = ['onlooker-merchant', 'onlooker-mother', 'onlooker-shepherd', 'onlooker-youth', 'elder', 'mourner-b', 'p2', 'p3', 'traveler', 'welcome', 'weary', 'host'];
      const count = Math.min(9, Math.max(4, Math.round((n.group ?? 6) * 0.7)));
      list = [];
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + (n.id.length % 3) * 0.3;
        const x = n.x + Math.cos(a) * 52;
        const y = n.y + Math.sin(a) * 30;
        const look = looks[(i + n.id.length) % looks.length]!;
        const sp = this.add.sprite(x, y, charKey(look), 0).setOrigin(0.5, FEET).setScale(TEXEL).setDepth(y).setFlipX(Math.cos(a) > 0);
        sp.play({ key: `${charKey(look)}-idle`, startFrame: i % 2 });
        list.push(sp);
      }
      this.groups.set(n.id, list);
      this.staticLabels.push(label(this, n.x, n.y - 30 * TEXEL - 14, t(n.name), 12).setDepth(1e6 - 2));
    }
    const fed = n.state === 'fed';
    for (const sp of list) sp.setTint(fed ? 0xffffff : 0xb8b0c4);
    if (fed) {
      this.fx.fillStyle(PALETTE.apricot, 0.16).fillEllipse(n.x, n.y, 150, 90);
      return;
    }
    // 頭上的進度
    const w = 44;
    this.top.fillStyle(OUTLINE, 0.9).fillRect(n.x - w / 2 - 2, n.y - 30 * TEXEL - 6, w + 4, 6);
    this.top.fillStyle(PALETTE.apricot, 1).fillRect(n.x - w / 2, n.y - 30 * TEXEL - 4, Math.round((w * n.progress) / 2) * 2, 2);
  }

  /** 豬群：進行到 runAt 那個目標時，自己衝下山坡、跑出畫面（馬可福音 5:13） */
  private syncHerd(snap: ArenaSnapshot, deltaMs: number) {
    const herd = this.stage.herd;
    if (!herd || !this.pigs.length) return;
    if (snap.objective.index < herd.runAt) return;
    const dt = deltaMs / 1000;
    for (const p of this.pigs) {
      if (!p.sp.visible) continue;
      if (p.delay > 0) {
        p.delay -= dt;
        continue;
      }
      if (p.sp.anims.currentAnim?.key !== 'pig-run') p.sp.play('pig-run');
      const tx = herd.runTo.x + (p.x - herd.x) * 0.4;
      const ty = herd.runTo.y;
      const d = Math.hypot(tx - p.sp.x, ty - p.sp.y);
      if (d < 20 || p.sp.y < -120) {
        p.sp.setVisible(false);
        continue;
      }
      const step = Math.min(d, 420 * dt);
      p.sp.setPosition(p.sp.x + ((tx - p.sp.x) / d) * step, p.sp.y + ((ty - p.sp.y) / d) * step).setFlipX(tx < p.sp.x).setDepth(p.sp.y);
    }
  }

  private syncShadows(snap: ArenaSnapshot, now: number) {
    this.shadows.begin();
    for (const s of snap.shadows) {
      const { obj, fresh } = this.shadows.get(s.id);
      const key = `shadow-${s.kind}`;
      if (fresh) {
        obj.setTexture(key, 0).setAlpha(0);
        obj.play({ key, startFrame: s.id % 3 });
        this.tweens.add({ targets: obj, alpha: 0.95, duration: 300 });
      }
      const bob = s.stun ? 0 : Math.round(Math.sin(now / 260 + s.id)) * TEXEL;
      const y = s.cling ? s.y - 56 : s.y - 4 + bob;
      obj.setPosition(Math.round(s.x), y).setOrigin(0.5, 0.7).setDepth(s.cling ? s.y + 2 : s.y);
      if (s.hit) {
        obj.tintMode = Phaser.TintModes.FILL;
        obj.setTint(0xfff4df);
      } else if (s.stun) {
        obj.tintMode = Phaser.TintModes.MULTIPLY;
        obj.setTint(0xa9d3ea);
      } else obj.clearTint();
      if (!s.cling) this.fx.fillStyle(SHADOW_INK, 0.18).fillEllipse(s.x, s.y + 4, SHADOWS[s.kind].radius * 2, SHADOWS[s.kind].radius);
    }
    this.shadows.end();
  }

  /** 光點：微微閃爍；被吸過去時快速飛向玩家（位置由模擬決定） */
  private syncMotes(snap: ArenaSnapshot) {
    this.motes.begin();
    for (const m of snap.motes) {
      const { obj, fresh } = this.motes.get(m.id);
      const key = moteKey(m.v);
      if (fresh || obj.texture.key !== key) obj.play({ key, startFrame: m.id % 2 });
      obj.setPosition(Math.round(m.x), Math.round(m.y) - 6).setDepth(m.y - 1);
    }
    this.motes.end();
    this.bolts.begin();
    for (const b of snap.bolts) {
      const { obj } = this.bolts.get(b.id);
      obj.setPosition(b.x, b.y - 16).setRotation(b.angle).setDepth(1e5);
    }
    this.bolts.end();
    this.shots.begin();
    for (const s of snap.shots) this.shots.get(s.id).obj.setPosition(s.x, s.y - 24).setDepth(1e5);
    this.shots.end();
  }

  private syncItems(snap: ArenaSnapshot, now: number) {
    this.crumbs.begin();
    snap.items.forEach((it, i) => {
      this.crumbs.get(i).obj.setPosition(it.x, it.y - 2 - (Math.floor(now / 500 + i) % 2) * TEXEL).setDepth(it.y);
      this.fx.lineStyle(2, PALETTE.apricot, 0.5).strokeCircle(it.x, it.y, 26);
    });
    this.crumbs.end();
    this.pickups.begin();
    for (const b of snap.pickups) this.pickups.get(b.id).obj.setPosition(b.x, b.y - 4 - (Math.floor(now / 400 + b.id) % 2) * TEXEL).setDepth(b.y);
    this.pickups.end();
    this.bibles.begin();
    for (const b of snap.bibles) {
      const { obj, fresh } = this.bibles.get(b.id);
      if (fresh) this.burst(b.x, b.y - 16, 0xf5d58a, 8, 40);
      obj.setPosition(b.x, b.y - 10 - (Math.floor(now / 350 + b.id) % 2) * TEXEL).setDepth(b.y);
      obj.setAlpha(b.left < 0.2 && Math.floor(now / 160) % 2 ? 0.35 : 1);
      this.fx.fillStyle(PALETTE.apricot, 0.28).fillCircle(b.x, b.y, 30);
      this.fx.lineStyle(2, PALETTE.cream, 0.8).strokeCircle(b.x, b.y, 30);
    }
    this.bibles.end();
  }

  private drawTrapsAndRocks(snap: ArenaSnapshot, now: number) {
    for (const t of snap.traps) {
      const img = this.thorns.get(t.id);
      if (!img) continue;
      img.setFrame(t.active ? 1 : 0);
      img.x = Math.round(img.x / TEXEL) * TEXEL + (t.warn ? (Math.floor(now / 50) % 2) * TEXEL : 0);
    }
    for (const r of snap.rocks) {
      this.fx.lineStyle(2, PALETTE.coral, 0.9).strokeCircle(r.x, r.y, 40);
      this.fx.fillStyle(PALETTE.coral, 0.2 + 0.3 * r.t).fillCircle(r.x, r.y, 40 * r.t);
    }
  }

  private drawObjective(snap: ArenaSnapshot, now: number) {
    const o = this.stage.objectives[snap.objective.index];
    const pulse = 0.5 + Math.sin(now / 300) * 0.25;
    if (o?.kind === 'reach' || o?.kind === 'hold') {
      const z = o.zone;
      this.fx.lineStyle(3, PALETTE.apricot, pulse + 0.2).strokeCircle(z.x, z.y, z.r);
      this.fx.fillStyle(PALETTE.apricot, 0.12 + (o.kind === 'hold' ? snap.objective.progress * 0.3 : 0)).fillCircle(z.x, z.y, z.r);
    } else if (o?.kind === 'event') {
      this.fx.lineStyle(3, PALETTE.apricot, pulse + 0.2).strokeCircle(o.npc.x, o.npc.y, 55);
    } else if (o?.kind === 'steady' && this.stage.boat) {
      // 穩住船：甲板的外框；晃起來時變成珊瑚紅
      const d = this.stage.boat.deck;
      const rocking = snap.sway >= BOAT.calmSway;
      this.fx.lineStyle(4, rocking ? PALETTE.coral : PALETTE.apricot, rocking ? pulse + 0.3 : 0.5).strokePoints(hullOutline(d, 10) as Phaser.Math.Vector2[], true);
    } else if (o?.kind === 'deliver') {
      // 拿餅和魚的地方：耶穌身邊一圈光
      const z = o.source;
      this.fx.lineStyle(3, PALETTE.apricot, pulse + 0.2).strokeCircle(z.x, z.y, z.r);
      this.fx.fillStyle(PALETTE.apricot, 0.14).fillCircle(z.x, z.y, z.r);
    } else if (o?.kind === 'escort' && snap.escort) {
      const e = snap.escort;
      this.fx.lineStyle(2, PALETTE.apricot, e.stones > 0 ? pulse + 0.25 : 0.35).strokeCircle(e.x, e.y, ESCORT.liftRange);
      this.fx.fillStyle(PALETTE.apricot, e.stones > 0 ? 0.14 : 0.05).fillCircle(e.x, e.y, ESCORT.liftRange);
    }
    this.drawBoat(snap, now);
    // 無限巴別：撐過時間，階梯才出現
    this.stairs?.setVisible(snap.objective.index >= 1);
    if (this.beacon) {
      const holdIndex = this.stage.objectives.findIndex((x) => x.kind === 'hold');
      const lit = snap.objective.index > holdIndex || (snap.objective.index === holdIndex && snap.objective.progress > 0.02);
      this.beacon.setFrame(lit ? 1 : 0);
    }
  }

  /** 船：桅桿與帆跟著船身傾斜；晃得厲害時，船邊打上浪花。走完時耶穌起來 */
  private drawBoat(snap: ArenaSnapshot, now: number) {
    const boat = this.stage.boat;
    if (!boat || !this.mastG) return;
    const d = boat.deck;
    const sway = Math.min(1.2, snap.sway);
    const tilt = Math.sin(now / 380) * sway * 0.22;
    this.mastG.clear();
    this.mast?.setRotation(tilt).setFrame(snap.phase === 'complete' ? 1 : 0);
    // 浪花：船晃得越厲害越多
    if (snap.sway >= BOAT.calmSway) {
      const n = Math.round(10 + 30 * Math.min(1, snap.sway));
      for (let i = 0; i < n; i++) {
        const t = ((i * 0.618 + now / 1700) % 1);
        const top = i % 2 === 0;
        const x = d.x + t * d.w;
        // 打在船舷外的浪花（船身中間比甲板寬一些）
        const y = top ? d.y - 70 - ((i * 7 + Math.floor(now / 90)) % 18) : d.y + d.h + 100 + ((i * 11 + Math.floor(now / 90)) % 18);
        this.fx.fillStyle(0xeaf6fb, 0.85).fillRect(Math.round(x / TEXEL) * TEXEL, Math.round(y / TEXEL) * TEXEL, TEXEL * 2, TEXEL * 2);
      }
    }
    if (snap.phase === 'complete') {
      for (const s of this.sleepers) {
        if (s.awake) continue;
        s.awake = true;
        s.sp.play(`${charKey(s.look)}-idle`);
        this.sizeLabel(s.name.setText(s.label));
      }
    }
  }

  private drawZones(snap: ArenaSnapshot, now: number) {
    this.lamps.begin();
    for (const z of snap.zones) {
      const fade = Math.min(1, z.left * 4);
      const color = z.kind === 'mark' ? PALETTE.sky : z.kind === 'rest' ? 0x88af7e : PALETTE.apricot;
      this.fx.fillStyle(color, (z.kind === 'lamp' ? (z.pulse ? 0.4 : 0.1) : 0.2) * fade).fillCircle(z.x, z.y, z.r);
      this.fx.lineStyle(2, color, 0.85 * fade).strokeCircle(z.x, z.y, z.r);
      if (z.kind === 'mark') {
        this.fx.lineStyle(2, PALETTE.sky, 0.6 * fade);
        for (const k of [-0.4, 0, 0.4]) this.fx.lineBetween(z.x - z.r * 0.6, z.y + k * z.r, z.x + z.r * 0.6, z.y + k * z.r);
      } else if (z.kind === 'rest') {
        this.fx.lineStyle(2, 0xffffff, 0.6 * fade).strokeCircle(z.x, z.y, z.r * (0.55 + 0.08 * Math.sin(now / 400)));
      } else {
        this.lamps.get(z.id).obj.setPosition(z.x, z.y + 4).setOrigin(0.5, 1).setDepth(z.y).setAlpha(fade);
      }
    }
    this.lamps.end();
  }

  // ───────── 特別關卡：往各各他的路 ─────────

  private createEscort(def: EscortDef) {
    const start = def.path[0]!;
    const w = def.walker;
    this.walkerLook = w?.look ?? 'jesus';
    this.jesus = this.newActor(this.walkerLook, start.x, start.y, w?.name ? t(w.name) : t('拉比J'), '#f5d58a');
    // 背著十字架的只有耶穌；浪子回家不背東西
    this.cross = w ? null : this.add.image(start.x, start.y, 'cross').setOrigin(0.5, 1).setScale(TEXEL);
    for (const c of def.crowd) {
      const color = c.line?.source === 'scripture' || c.label !== t('路人') ? '#e8d9c0' : '#fff4df';
      if (c.id === 'simon') {
        this.simon = { ...this.newActor('simon', c.x, c.y, c.label, color), home: { x: c.x, y: c.y }, joined: false };
        continue;
      }
      const a = { ...this.newActor(c.look, c.x, c.y, c.label, color), def: c, said: false };
      a.sprite.setFlipX(c.facing < 0).setDepth(c.y);
      this.sizeLabel(a.name).setPosition(c.x, c.y - 30 * TEXEL - 6).setDepth(1e6 - 2);
      this.crowd.push(a);
    }
  }

  private syncEscort(e: EscortSnap, deltaMs: number, now: number) {
    const j = this.jesus;
    if (!j) return;
    j.x = e.x;
    j.y = e.y;
    j.sprite.setPosition(e.x, e.y).setDepth(e.y).setFlipX(e.facing < 0);
    this.setWalk(j.sprite, this.walkerLook, e.moving, false);
    const head = e.y - 30 * TEXEL;
    this.sizeLabel(j.name).setPosition(e.x, head - 22).setDepth(1e6 - 2);
    // 身上的重擔：一排格子
    const n = e.stopAt;
    const cell = 8;
    const bx = e.x - (n * cell) / 2;
    this.top.fillStyle(OUTLINE, 0.9).fillRect(bx - 2, head - 12, n * cell + 2, 8);
    for (let i = 0; i < n; i++) {
      const on = i < e.load;
      this.top.fillStyle(on ? (e.load >= n ? PALETTE.coral : 0x8f7f99) : PALETTE.cream, on ? 1 : 0.5).fillRect(bx + i * cell, head - 10, cell - 2, 4);
    }
    if (e.lift > 0 && e.stones > 0) this.top.fillStyle(PALETTE.apricot, 1).fillRect(e.x + 24, head + 8, 4, -Math.round(20 * e.lift));

    // 十字架：耶穌扛著，西門接過之後換他扛
    const s = this.simon;
    const carrier = e.simon && s ? s : j;
    this.cross?.setPosition(carrier.x - (e.facing < 0 ? -6 : 6), carrier.y - 6).setFlipX(e.facing < 0).setDepth(carrier.y + 1);
    // 壓在身上的石頭
    while (this.pebbles.length < e.stones) this.pebbles.push(this.add.image(0, 0, 'pebble').setScale(TEXEL));
    this.pebbles.forEach((p, i) => {
      p.setVisible(i < e.stones);
      if (i >= e.stones) return;
      const side = e.facing < 0 ? 1 : -1;
      p.setPosition(carrier.x + side * (8 + (i % 5) * 8), carrier.y - 40 - Math.floor(i / 5) * 8).setDepth(carrier.y + 3);
    });
    // 古利奈人西門（路加福音 23:26）
    if (s) {
      if (e.simon && !s.joined) s.joined = true;
      let moving = false;
      if (s.joined) {
        const tx = e.x - e.facing * 60;
        const ty = e.y + 24;
        const d = Math.hypot(tx - s.x, ty - s.y);
        const step = Math.min(d, (d > 120 ? 170 : 60) * (deltaMs / 1000));
        if (d > 2) {
          s.x += ((tx - s.x) / d) * step;
          s.y += ((ty - s.y) / d) * step;
          moving = true;
        }
      }
      s.sprite.setPosition(s.x, s.y).setDepth(s.y).setFlipX((s.joined ? e.facing : -1) < 0);
      this.setWalk(s.sprite, 'simon', moving || (s.joined && e.moving), false);
      this.sizeLabel(s.name).setPosition(s.x, s.y - 30 * TEXEL - 6).setDepth(1e6 - 2);
    }
    // 路旁的人：耶穌走近時說一句話（創作內容）；經文由介面另外顯示
    for (const c of this.crowd) {
      // 父親遠遠看見他，就跑去迎接（路加福音 15:20）
      let running = false;
      if (c.def.greet && Math.hypot(e.x - c.x, e.y - c.y) < 620) {
        const tx = e.x + 46;
        const ty = e.y;
        const d = Math.hypot(tx - c.x, ty - c.y);
        if (d > 6) {
          const step = Math.min(d, 190 * (deltaMs / 1000));
          c.x += ((tx - c.x) / d) * step;
          c.y += ((ty - c.y) / d) * step;
          running = true;
          c.sprite.setFlipX(tx < c.x);
        }
        c.sprite.setPosition(c.x, c.y).setDepth(c.y);
        this.sizeLabel(c.name).setPosition(c.x, c.y - 30 * TEXEL - 6);
      }
      this.setWalk(c.sprite, c.def.look, running, false);
      if (!c.said && c.def.line?.source === 'creative' && Math.abs(c.def.x - e.x) < 240) {
        c.said = true;
        c.bubble.setText(t(c.def.line.text));
        c.bubbleUntil = now + 4200;
      }
      this.sizeLabel(c.bubble).setPosition(c.x, c.y - 30 * TEXEL - 24).setDepth(1e6 - 1).setVisible(now < c.bubbleUntil);
      this.sizeLabel(c.name);
    }
    // 飛來的石頭：地上標出瞄準的位置
    this.flying.begin();
    for (const st of e.flying) {
      this.flying.get(st.id).obj.setPosition(st.x, st.y - 40).setDepth(1e5).setRotation(Math.floor(now / 120 + st.id) * (Math.PI / 2));
      this.fx.lineStyle(2, PALETTE.coral, 0.35).lineBetween(st.x, st.y, st.tx, st.ty);
      this.fx.lineStyle(2, PALETTE.coral, 0.8).strokeCircle(st.tx, st.ty, 22);
    }
    this.flying.end();
  }

  // ───────── 鏡頭 ─────────

  private updateCamera(snap: ArenaSnapshot, deltaMs: number) {
    const cam = this.cameras.main;
    // 整數倍：一個像素永遠是整數個螢幕像素
    // 以畫面的短邊決定倍數：橫向（電腦）看的是高、直向（手機、平板）看的是寬
    const k = Math.max(1, Math.round(Math.min(this.scale.width, this.scale.height) / VIEW_TEXELS));
    const zoom = k * PX;
    const follow = 1 - Math.exp((-deltaMs / 1000) * CAMERA_FOLLOW);
    const wide = 1 - Math.exp((-deltaMs / 1000) * 5);
    const me = snap.players.find((p) => p.id === this.src.myId);
    if (this.src.role === 'player' && me) {
      cam.setZoom(zoom);
      this.focus.x = Phaser.Math.Linear(this.focus.x, me.x, follow);
      this.focus.y = Phaser.Math.Linear(this.focus.y, me.y - 24, follow);
    } else if (snap.players.length > 0) {
      // 投影旁觀：把所有玩家放進畫面，人散開時拉遠（拉遠時以整數倍為優先）
      const xs = snap.players.map((p) => p.x);
      const ys = snap.players.map((p) => p.y);
      const want = Math.min(this.scale.width / (Math.max(...xs) - Math.min(...xs) + 520), this.scale.height / (Math.max(...ys) - Math.min(...ys) + 380));
      const kk = Math.floor(want / PX);
      cam.setZoom(Math.min(zoom, kk >= 1 ? kk * PX : want));
      this.focus.x = Phaser.Math.Linear(this.focus.x, (Math.max(...xs) + Math.min(...xs)) / 2, wide);
      this.focus.y = Phaser.Math.Linear(this.focus.y, (Math.max(...ys) + Math.min(...ys)) / 2 - 20, wide);
    }
    cam.centerOn(Math.round(this.focus.x), Math.round(this.focus.y));
    // 文字固定在螢幕上大約同樣的大小（13 CSS 像素左右）
    this.labelScale = pixelRatio() / cam.zoom;
    for (const t of this.staticLabels) t.setScale(this.labelScale);
  }

  // ───────── 一次性的特效 ─────────

  /** 一圈往外飛的像素方塊 */
  private burst(x: number, y: number, color: number, count: number, spread: number) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const dot = this.add.rectangle(Math.round(x), Math.round(y), TEXEL * 2, TEXEL * 2, color).setDepth(1e5);
      this.tweens.add({ targets: dot, x: x + Math.cos(a) * spread, y: y + Math.sin(a) * spread - 12, alpha: 0, duration: 380 + Math.random() * 160, onComplete: () => dot.destroy() });
    }
  }

  private ring(x: number, y: number, radius: number, color: number) {
    const c = this.add.circle(x, y, 10).setStrokeStyle(TEXEL * 2, color, 0.9).setDepth(6);
    this.tweens.add({ targets: c, radius, alpha: 0, duration: 480, ease: 'Sine.easeOut', onComplete: () => c.destroy() });
  }

  private onEvent(e: ArenaEvent) {
    switch (e.type) {
      case 'complete':
        // 破曉：畫面由冷轉暖
        this.cameras.main.flash(1600, 255, 226, 160);
        break;
      case 'dispel': {
        this.flash(e.x, e.y, 70, 0.35);
        const fx = this.add.sprite(Math.round(e.x), Math.round(e.y) - 8, 'dispel').setScale(TEXEL).setDepth(1e5);
        fx.play('dispel');
        fx.once('animationcomplete', () => fx.destroy());
        break;
      }
      case 'burst':
        this.flash(e.x, e.y, 260, 0.7);
        this.ring(e.x, e.y, 90, PALETTE.cream);
        this.cameras.main.flash(120, 255, 244, 223);
        break;
      case 'refuse':
        this.flash(e.x, e.y, e.r * 1.1, 0.35);
        this.ring(e.x, e.y, e.r, PALETTE.cream);
        break;
      case 'gong':
        this.ring(e.x, e.y, 520, PALETTE.sky);
        this.cameras.main.flash(160, 169, 211, 234); // 畫面不晃動，只用光線的變化
        break;
      case 'unravel':
        this.ring(e.x, e.y, 460, PALETTE.sky);
        this.cameras.main.flash(120, 220, 236, 250);
        break;
      case 'impact':
        this.burst(e.x, e.y, 0xd8cdbb, 8, 50);
        break;
      case 'revive': {
        const a = this.players.get(e.id);
        if (a) this.burst(a.x, a.y - 40, PALETTE.apricot, 8, 40);
        break;
      }
      case 'rescued': {
        const a = this.npcs.get(e.npcId);
        if (a) {
          this.ring(a.x, a.y, 120, PALETTE.cream);
          this.burst(a.x, a.y - 30, PALETTE.apricot, 10, 60);
        }
        break;
      }
      case 'scripture':
        this.flash(e.x, e.y, 240, 1.2);
        this.ring(e.x, e.y, 110, PALETTE.apricot);
        this.burst(e.x, e.y - 30, PALETTE.cream, 12, 70);
        break;
      case 'levelup': {
        for (const a of this.players.values()) {
          this.flash(a.x, a.y - 20, 200, 0.8);
          this.ring(a.x, a.y, 90, PALETTE.apricot);
          this.burst(a.x, a.y - 40, PALETTE.cream, 10, 50);
        }
        break;
      }
      case 'stone-hit':
        this.burst(e.x, e.y - 50, 0xb8ad9c, 6, 34);
        break;
      case 'block':
        this.burst(e.x, e.y - 30, 0xd8cdbb, 7, 40);
        this.ring(e.x, e.y, 46, PALETTE.cream);
        break;
      case 'lift':
        this.burst(e.x + 26, e.y - 40, PALETTE.apricot, 6, 34);
        break;
      case 'signal': {
        const a = this.players.get(e.id);
        const label = SIGNALS.find((s) => s.id === e.kind)?.label;
        const text = label && t(label);
        if (!a || !text) break;
        a.bubble.setText(text);
        a.bubbleUntil = this.time.now + 2600;
        break;
      }
    }
  }
}
