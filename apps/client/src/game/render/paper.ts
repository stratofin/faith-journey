// 溫暖手繪風的繪製工具。
// 角色與道具是 tools/art/generate.py 產生的 SVG 圖檔（public/art/），這裡負責載入、擺放與動作。
// 山丘與地面是可以左右接續的長條圖；只有橋閘的進度光帶是程式畫的。

import Phaser from 'phaser';
import { BODY_H, BODY_W, PALETTE } from '@faith/shared';

export const OUTLINE = 0x5e483b;
export const OUTLINE_W = 2.2;

/** 鏡頭固定顯示 VIEW_H 高的世界，地面線落在畫面 55% 的高度。角色約佔畫面高度的三成。 */
export const VIEW_H = 340;
export const VIEW_TOP = 600 - VIEW_H * 0.55;

// ── 圖檔尺寸約定（與 tools/art/generate.py 一致）──
const RASTER = 1.5; // 圖檔每個美術單位輸出幾個像素
const ART_H = 289; // 角色身高（美術單位）
/** 一個美術單位等於幾個世界單位 */
export const ART = BODY_H / ART_H;
const IMG = ART / RASTER; // 圖片要縮放多少才會是正確的世界大小
// 角色圖的畫布是 viewBox(-20, -20, 240, 330)，腳底中心在 (100, 289)
const origin = (ax: number, ay: number): [number, number] => [(ax + 20) / 240, (ay + 20) / 330];

export const PLAYER_LOOKS = ['p1', 'p2', 'p3', 'villager', 'teacher', 'pastor', 'evangelist', 'apostle'] as const;
export type PlayerLook = (typeof PLAYER_LOOKS)[number];
export type NpcLook =
  | 'welcome'
  | 'host'
  | 'elder'
  | 'traveler'
  | 'weary'
  // 特別關卡：路旁的人
  | 'mourner-a'
  | 'mourner-b'
  | 'onlooker-merchant'
  | 'onlooker-youth'
  | 'onlooker-mother'
  | 'onlooker-shepherd';
const NPC_LOOKS: NpcLook[] = ['welcome', 'host', 'elder', 'traveler', 'weary', 'mourner-a', 'mourner-b', 'onlooker-merchant', 'onlooker-youth', 'onlooker-mother', 'onlooker-shepherd'];
/** 會走路、手裡扶著十字架的人（特別關卡）：耶穌、古利奈人西門 */
export type WalkerLook = 'jesus' | 'simon';
const WALKERS: WalkerLook[] = ['jesus', 'simon'];
const PROPS = ['tree', 'cushion', 'board', 'well', 'basket', 'signpost', 'stone', 'plate', 'plate-on', 'gate'] as const;
/** 生存關卡（俯視）用的圖 */
const ARENA_ART = [
  'bible',
  'shadow-grasp',
  'cross',
  'pebble',
  'wall-h',
  'wall-v',
  'tower',
  'stall',
  'fountain',
  'palm',
  'cypress',
  'temple',
  'hill',
  'bridge',
  'shadow-fear', 'shadow-rumor', 'shadow-apathy', 'grass', 'rock', 'fence-h', 'fence-v', 'house', 'thorns-off', 'thorns-on', 'mud', 'beacon', 'beacon-on', 'bread'] as const;
const SCENERY = ['hills-far', 'hills-near', 'ground', 'sun', 'cloud'] as const;
/** 大張的場景圖用較低的倍率輸出（與 tools/art/generate.py 的 raster 參數一致） */
const SCENERY_RASTER = { 'hills-far': 0.6, 'hills-near': 0.75, ground: 0.9 } as const;
const sceneScale = (key: keyof typeof SCENERY_RASTER) => ART / SCENERY_RASTER[key];

/** 眼睛（含眉毛）與嘴（含腮紅）是所有角色共用的兩個圖層，可以各自切換 */
export type Eyes = 'smile' | 'calm' | 'gentle' | 'tired' | 'blink';
export type Mouth = 'smile' | 'calm' | 'gentle' | 'tired' | 'open';
const EYES: Eyes[] = ['smile', 'calm', 'gentle', 'tired', 'blink'];
const MOUTHS: Mouth[] = ['smile', 'calm', 'gentle', 'tired', 'open'];

/** 每個角色平常的表情 */
const DEFAULT_FACE: Record<string, [Eyes, Mouth]> = {
  p1: ['smile', 'smile'],
  p2: ['calm', 'calm'],
  p3: ['smile', 'gentle'],
  villager: ['smile', 'smile'],
  teacher: ['calm', 'calm'],
  pastor: ['gentle', 'gentle'],
  evangelist: ['smile', 'smile'],
  apostle: ['calm', 'calm'],
  welcome: ['smile', 'smile'],
  host: ['gentle', 'gentle'],
  elder: ['calm', 'calm'],
  traveler: ['smile', 'smile'],
  weary: ['tired', 'tired'],
  jesus: ['calm', 'calm'],
  simon: ['calm', 'tired'],
  'mourner-a': ['tired', 'tired'],
  'mourner-b': ['tired', 'tired'],
  'onlooker-merchant': ['calm', 'calm'],
  'onlooker-youth': ['calm', 'calm'],
  'onlooker-mother': ['calm', 'calm'],
  'onlooker-shepherd': ['calm', 'calm'],
};
export type PropKey = (typeof PROPS)[number];

/** 在場景的 preload() 裡呼叫，載入所有手繪圖檔 */
export function preloadArt(scene: Phaser.Scene) {
  const load = (key: string) => scene.load.svg(key, `art/${key}.svg`);
  for (const p of PLAYER_LOOKS) for (const part of ['upper', 'carry', 'legL', 'legR', 'armL', 'armR']) load(`${p}-${part}`);
  NPC_LOOKS.forEach(load);
  for (const w of WALKERS) for (const part of ['upper', 'free', 'legL', 'legR']) load(`${w}-${part}`);
  PROPS.forEach(load);
  SCENERY.forEach(load);
  ARENA_ART.forEach(load);
  EYES.forEach((e) => load(`eyes-${e}`));
  MOUTHS.forEach((m) => load(`mouth-${m}`));
}

type G = Phaser.GameObjects.Graphics;

/** 有描邊的圓角紙片（程式畫的部分用） */
export function paperRect(g: G, x: number, y: number, w: number, h: number, color: number, radius = 8) {
  g.fillStyle(color, 1).fillRoundedRect(x, y, w, h, radius);
  g.lineStyle(OUTLINE_W, OUTLINE, 1).strokeRoundedRect(x, y, w, h, radius);
}

// ───────── 角色 ─────────
// 容器原點在碰撞框的左上角，所以把容器座標直接設成模擬的 body.x / body.y 即可。
// 容器裡的 rig 以「腳底中心」為原點，左右翻轉與呼吸縮放都以腳為基準。

interface Rig {
  /** 以腳底中心為原點；左右翻轉在這一層做 */
  rig: Phaser.GameObjects.Container;
  /** 上半身、眼睛、嘴：一起做上下起伏與呼吸 */
  torso: Phaser.GameObjects.Container;
  upper: Phaser.GameObjects.Image;
  eyes: Phaser.GameObjects.Image;
  mouth: Phaser.GameObjects.Image;
  legL?: Phaser.GameObjects.Image;
  legR?: Phaser.GameObjects.Image;
  armL?: Phaser.GameObjects.Image;
  armR?: Phaser.GameObjects.Image;
  look: string;
  carrying: boolean;
  phase: number;
  face: [Eyes, Mouth];
  /** 暫時的表情（例如完成一步時笑一下），到期後回到平常的表情 */
  moodUntil: number;
  mood: [Eyes, Mouth] | null;
  talking: boolean;
  nextBlink: number;
  clock: number;
}

const rigOf = (c: Phaser.GameObjects.Container) => c.getData('rig') as Rig;
const FEET = origin(100, ART_H);

function shadow(scene: Phaser.Scene) {
  return scene.add.ellipse(BODY_W / 2, BODY_H + 1, BODY_W * 1.15, 8, 0x4a3b32, 0.16);
}

function build(scene: Phaser.Scene, look: string, upperKey: string, limbs: boolean | 'legs'): Phaser.GameObjects.Container {
  const face = DEFAULT_FACE[look] ?? ['smile', 'smile'];
  const layer = (key: string) => scene.add.image(0, 0, key).setOrigin(...FEET).setScale(IMG);
  // 肢體以關節為軸心旋轉：髖 (86 / 114, 210)、肩 (70 / 130, 138)
  const limb = (key: string, jx: number, jy: number) =>
    scene.add
      .image((jx - 100) * ART, (jy - ART_H) * ART, key)
      .setOrigin(...origin(jx, jy))
      .setScale(IMG);

  const upper = layer(upperKey);
  const eyes = layer(`eyes-${face[0]}`);
  const mouth = layer(`mouth-${face[1]}`);
  const torso = scene.add.container(0, 0, [upper, eyes, mouth]);
  const parts: Partial<Rig> = {};
  const children: Phaser.GameObjects.GameObject[] = [];
  if (limbs) {
    parts.legL = limb(`${look}-legL`, 86, 210);
    parts.legR = limb(`${look}-legR`, 114, 210);
    children.push(parts.legL, parts.legR);
    if (limbs !== 'legs') {
      parts.armL = limb(`${look}-armL`, 70, 138);
      parts.armR = limb(`${look}-armR`, 130, 138);
      children.push(parts.armL, parts.armR);
    }
  }
  const rig = scene.add.container(BODY_W / 2, BODY_H, [...children, torso]);
  const data: Rig = {
    rig, torso, upper, eyes, mouth, ...parts, look, carrying: false,
    phase: Math.random() * 6, face: [...face], mood: null, moodUntil: 0, talking: false,
    nextBlink: 1500 + Math.random() * 3000, clock: 0,
  };
  return scene.add.container(0, 0, [shadow(scene), rig]).setSize(BODY_W, BODY_H).setData('rig', data);
}

/** 玩家角色：上半身、雙腿、雙臂分開，才能做走路、跳躍、擺手的動作 */
export function createPlayer(scene: Phaser.Scene, look: PlayerLook) {
  return build(scene, look, `${look}-upper`, true);
}

/** NPC：身體是一張圖，加上呼吸、眨眼、說話 */
export function createNpc(scene: Phaser.Scene, look: NpcLook) {
  return build(scene, look, look, false);
}

/**
 * 特別關卡：會走路的人（耶穌、古利奈人西門）。雙腿會走，手臂畫在上半身裡（一隻手扶著肩上的十字架）。
 * 十字架是另一張圖，放在上半身後面，跟著身體一起起伏。
 */
export function createWalker(scene: Phaser.Scene, look: WalkerLook) {
  const c = build(scene, look, `${look}-upper`, 'legs');
  const r = rigOf(c);
  // 十字架：橫木扛在肩上（手的位置），直木往身後斜斜地拖下去
  const cross = scene.add
    .image((146 - 100) * ART, (116 - ART_H) * ART, 'cross')
    .setOrigin(0.5, 0.24)
    .setScale(IMG * 0.95)
    .setRotation(0.62);
  r.rig.addAt(cross, 0); // 在整個人的後面（包括雙腿）
  c.setData('cross', cross);
  return c;
}

/** 這個人肩上有沒有扛著十字架（西門接過十字架之後，耶穌就空著手走） */
export function setCarryingCross(c: Phaser.GameObjects.Container, on: boolean) {
  const r = rigOf(c);
  const cross = c.getData('cross') as Phaser.GameObjects.Image | undefined;
  if (!cross || cross.visible === on) return;
  cross.setVisible(on);
  r.upper.setTexture(`${r.look}-${on ? 'upper' : 'free'}`);
}

/** 換成另一種平常的表情（例如被幫助之後，從疲倦變成放鬆） */
export function setFace(c: Phaser.GameObjects.Container, eyes: Eyes, mouth: Mouth) {
  rigOf(c).face = [eyes, mouth];
}

/** 暫時的表情，過一下就恢復 */
export function flashMood(c: Phaser.GameObjects.Container, eyes: Eyes, mouth: Mouth, ms = 1200) {
  const r = rigOf(c);
  r.mood = [eyes, mouth];
  r.moodUntil = r.clock + ms;
}

/** 正在說話：嘴巴會一開一合 */
export function setTalking(c: Phaser.GameObjects.Container, talking: boolean) {
  rigOf(c).talking = talking;
}

export interface Pose {
  facing: number;
  /** 正在水平移動 */
  moving?: boolean;
  onGround?: boolean;
  carrying?: boolean;
}

/** 每一幀呼叫：依狀態擺出站立、走路、跳躍、捧著東西的樣子，並處理眨眼、說話與表情 */
export function poseCharacter(c: Phaser.GameObjects.Container, pose: Pose, deltaMs: number) {
  const r = rigOf(c);
  r.clock += deltaMs;
  r.rig.setScale(pose.facing < 0 ? -1 : 1, 1);

  const carrying = pose.carrying ?? false;
  if (r.legL && carrying !== r.carrying) {
    r.carrying = carrying;
    r.upper.setTexture(`${r.look}-${carrying ? 'carry' : 'upper'}`);
    r.armL?.setVisible(!carrying); // 捧著東西時，手臂畫在上半身那張圖裡
    r.armR?.setVisible(!carrying);
  }

  // ── 身體 ──
  const onGround = pose.onGround ?? true;
  let swing = 0;
  let lift = 0;
  let breathe = 1;
  if (!onGround) {
    lift = -1.5;
  } else if (pose.moving) {
    r.phase += deltaMs * (carrying ? 0.011 : 0.014);
    swing = Math.sin(r.phase) * 0.5;
    lift = -Math.abs(Math.cos(r.phase)) * 1.6; // 走路時的上下起伏
  } else {
    r.phase += deltaMs * 0.0028;
    breathe = 1 + Math.sin(r.phase) * 0.012; // 站著時的呼吸
  }
  r.torso.setY(lift).setScale(1, breathe);
  if (r.legL && r.legR) {
    r.legL.setRotation(onGround ? swing : 0.42);
    r.legR.setRotation(onGround ? -swing : -0.3);
  }
  if (r.armL && r.armR) {
    // 手臂與同側的腿反向擺動；跳起來時雙手張開
    r.armL.setRotation(onGround ? -swing * 0.7 : 0.75).setY((138 - ART_H) * ART + lift);
    r.armR.setRotation(onGround ? swing * 0.7 : -0.75).setY((138 - ART_H) * ART + lift);
  }

  // ── 臉 ──
  if (r.mood && r.clock > r.moodUntil) r.mood = null;
  let [eyes, mouth] = r.mood ?? r.face;
  if (r.clock > r.nextBlink) {
    if (r.clock > r.nextBlink + 130) r.nextBlink = r.clock + 2200 + Math.random() * 3200;
    else if (eyes !== 'gentle') eyes = 'blink';
  }
  if (r.talking && Math.floor(r.clock / 150) % 2 === 0) mouth = 'open';
  if (r.eyes.texture.key !== `eyes-${eyes}`) r.eyes.setTexture(`eyes-${eyes}`);
  if (r.mouth.texture.key !== `mouth-${mouth}`) r.mouth.setTexture(`mouth-${mouth}`);
}

/** 道具：圖的底邊中央對齊 (x, groundY) */
export function addProp(scene: Phaser.Scene, key: PropKey, x: number, groundY: number) {
  return scene.add.image(x, groundY, key).setOrigin(0.5, 1).setScale(IMG);
}

// ───────── 場景 ─────────

/** 把一張可接續的長條圖左右排開，鋪滿整個關卡會看到的範圍 */
function strip(scene: Phaser.Scene, key: 'hills-far' | 'hills-near', baseY: number, levelWidth: number, scrollX: number, depth: number, grow = 1) {
  const scale = sceneScale(key) * grow;
  const w = (scene.textures.get(key).getSourceImage() as HTMLImageElement).width * scale;
  // 視差越小的圖層移動越慢，需要鋪的寬度也越少；兩側多鋪一些給投影畫面拉遠時使用
  for (let x = -2400; x < levelWidth * scrollX + 3200; x += w - 1) {
    scene.add.image(x, baseY, key).setOrigin(0, 1).setScale(scale).setScrollFactor(scrollX, 1).setDepth(depth);
  }
}

/**
 * 晨光背景：天空漸層、太陽、雲、兩層手繪山丘（只做水平視差）。
 * 回傳的 update() 每一幀呼叫：太陽與雲依鏡頭目前看到的範圍定位，任何螢幕尺寸都在同樣的相對位置。
 */
export function drawMorningBackdrop(scene: Phaser.Scene, levelWidth: number) {
  const sky = scene.add.graphics().setScrollFactor(0, 1).setDepth(-40);
  sky.fillGradientStyle(0xbfe0ec, 0xbfe0ec, PALETTE.cream, PALETTE.cream, 1);
  sky.fillRect(-6000, VIEW_TOP - 600, 16000, 600 - VIEW_TOP + 600);

  const sun = scene.add.image(0, VIEW_TOP + 56, 'sun').setScale(IMG).setDepth(-35);
  const clouds = ([[0.16, 30, 1], [0.86, 44, 0.8], [1.5, 26, 1.1], [2.2, 50, 0.85]] as const).map(([at, y, s]) => ({
    at,
    img: scene.add.image(0, VIEW_TOP + y, 'cloud').setScale(IMG * s).setDepth(-34).setAlpha(0.92),
  }));
  strip(scene, 'hills-far', 628, levelWidth, 0.25, -20, 1.15);
  strip(scene, 'hills-near', 612, levelWidth, 0.55, -10);

  return {
    update(cam: Phaser.Cameras.Scene2D.Camera) {
      const view = cam.worldView;
      // 太陽幾乎不動；雲比山慢一點。以畫面寬度的比例定位，再減去隨鏡頭移動的視差量
      sun.x = view.x + view.width * 0.6 - cam.midPoint.x * 0.01;
      for (const c of clouds) c.img.x = view.x + view.width * c.at - cam.midPoint.x * 0.08;
    },
  };
}

/** 地面：手繪的草地長條圖，草地邊緣線對齊 groundY */
export function drawGround(scene: Phaser.Scene, levelWidth: number, groundY: number) {
  const EDGE = 24; // 圖檔裡草地邊緣線的位置（美術單位）
  const scale = sceneScale('ground');
  const tile = scene.textures.get('ground').getSourceImage() as HTMLImageElement;
  const w = tile.width * scale;
  const h = tile.height * scale;
  // 圖檔下方再補一大片同色，投影畫面拉遠時才不會露出底色
  scene.add.rectangle(-6000, groundY + h - EDGE * ART - 2, levelWidth + 12000, 3000, 0x9bbd93).setOrigin(0, 0).setDepth(0);
  for (let x = -2400; x < levelWidth + 2400; x += w - 1) {
    scene.add.image(x, groundY - EDGE * ART, 'ground').setOrigin(0, 0).setScale(scale).setDepth(0);
  }
}

/**
 * 合作機關的畫面：三塊踏板與一道橋閘。
 * 回傳的 update() 每一幀呼叫，依狀態切換踏板亮暗、畫出橋閘的進度光帶、開啟後收起橋閘。
 */
export function createGateView(scene: Phaser.Scene, def: { plates: { x: number; y: number; w: number; h: number }[]; barrier: { x: number; y: number; w: number; h: number } }) {
  const plates = def.plates.map((p) =>
    scene.add.image(p.x + p.w / 2, p.y + p.h, 'plate').setOrigin(0.5, 1).setScale(IMG).setDepth(1),
  );
  const b = def.barrier;
  const gate = scene.add.image(b.x + b.w / 2, b.y + b.h, 'gate').setOrigin(0.5, 1).setScale(IMG).setDepth(1);
  const glow = scene.add.graphics().setDepth(2);
  let opened = false;
  return {
    update(open: boolean, ratio: number, occupied: (i: number) => boolean) {
      plates.forEach((img, i) => {
        const key = open || occupied(i) ? 'plate-on' : 'plate';
        if (img.texture.key !== key) img.setTexture(key);
      });
      glow.clear();
      if (open) {
        if (!opened) {
          opened = true;
          // 橋閘往上收起、淡出
          scene.tweens.add({ targets: gate, y: gate.y - 60, alpha: 0, duration: 500, ease: 'Sine.easeIn' });
        }
        return;
      }
      if (ratio > 0) {
        // 三個人同時站好後，光帶由下往上填滿
        const h = (b.h - 24) * Math.min(1, ratio);
        glow.fillStyle(PALETTE.apricot, 0.9).fillRoundedRect(b.x + b.w / 2 - 5, b.y + b.h - 12 - h, 10, h, 5);
        glow.lineStyle(1.5, OUTLINE, 0.8).strokeRoundedRect(b.x + b.w / 2 - 5, b.y + b.h - 12 - h, 10, h, 5);
      }
    },
  };
}

export function label(scene: Phaser.Scene, x: number, y: number, text: string, size = 12) {
  return scene.add
    .text(x, y, text, {
      fontFamily: '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif',
      fontSize: `${size}px`,
      color: '#3f3029',
      backgroundColor: '#fff4df',
      padding: { x: 5, y: 2 },
      resolution: 3, // 鏡頭會放大文字，預先用較高解析度繪製才不會糊
    })
    .setOrigin(0.5, 1);
}
