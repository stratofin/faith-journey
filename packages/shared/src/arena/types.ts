import type { RoleId } from './roles';
import type { ControlMode } from './autocast';
import type { Loadout, UpgradeId } from './upgrades';
// 生存關卡（俯視 45 度）的資料型別。
// 世界是一張平面地圖，座標 (x, y)；畫面上 y 會被壓扁成斜俯視，那是繪製的事，規則一律用平面座標。

import type { SignalId } from '../constants';
import type { SourcedText } from '../content';
import type { Rect } from '../sim';

export interface Vec {
  x: number;
  y: number;
}

/**
 * 一趟怎麼結束：arrived 特別關卡走到了；timeout 特別關卡時間到；
 * failed 困難模式全隊倒下太多次（要重來）；null 一般關卡走完。
 */
export type ArenaOutcome = 'arrived' | 'timeout' | 'failed' | null;

/** 難度：簡單、困難 */
export type Difficulty = 'easy' | 'hard';

/** 玩家每一次送出的操作 */
export interface ArenaInput {
  /** 移動方向，各 -1～1 */
  moveX: number;
  moveY: number;
  /** 按住：提燈持續照出寬三角形的光。方向不能指定：永遠照向移動方向的反方向（手機與電腦相同） */
  fire: boolean;
  /** 按下一次：舉盾衝刺 */
  dash: boolean;
  /** 按下一次：晨光（需要集滿），朝前進的方向放出弧形的光 */
  burst: boolean;
}

export const EMPTY_INPUT: ArenaInput = { moveX: 0, moveY: 0, fire: false, dash: false, burst: false };

/**
 * 黑影：焦慮、內耗、孤獨、恐懼、謠言、冷漠化成的影子。
 * 前期多半是焦慮、內耗、孤獨（比較弱，現代人很熟悉的那種）；越往後，恐懼、謠言、冷漠也一起出現。它們不是人，也不是任何人的化身；
 * 被光照到會「散去」，不是被殺死。
 * grasp（小黑黑）只出現在特別關卡：不找玩家，一路往耶穌靠過去，攀在十字架上，讓他越走越重。
 */
/** billow（風浪）只出現在第二章：又大又重，要照好幾下；一隻壓在船上，船晃得像兩隻一樣 */
export type ShadowKind = 'fear' | 'rumor' | 'apathy' | 'grasp' | 'anxiety' | 'rumination' | 'loneliness' | 'billow';

/** 黑影在畫面與文件上的名字 */
export const SHADOW_LABELS: Record<ShadowKind, string> = {
  anxiety: '焦慮',
  rumination: '內耗',
  loneliness: '孤獨',
  fear: '恐懼',
  rumor: '謠言',
  apathy: '冷漠',
  grasp: '小黑黑',
  billow: '風浪',
};

export interface Circle extends Vec {
  r: number;
}

/**
 * 障礙物。wall 城牆、tower 城樓、stall 市集攤子、fountain 噴水池、water 溪水、palm 棕櫚、cypress 柏樹。
 * 籬笆與溪水擋人，但擋不住暗球、也不能躲在旁邊。
 */
export type ObstacleKind = 'rock' | 'tree' | 'house' | 'fence' | 'wall' | 'tower' | 'stall' | 'fountain' | 'water' | 'palm' | 'cypress';
export interface Obstacle extends Rect {
  kind: ObstacleKind;
}

export type TrapDef =
  /** 荊棘：週期性冒出來，冒出時碰到會受傷 */
  | ({ id: string; kind: 'thorns'; period: number; active: number; offset: number } & Rect)
  /** 泥地：走在上面會變慢 */
  | ({ id: string; kind: 'mud' } & Rect)
  /** 落石區：不時有石頭落下，落點會先出現警示 */
  | ({ id: string; kind: 'rockfall'; every: number } & Rect);

export interface SpawnDef {
  kinds: ShadowKind[];
  /** 每隔幾秒出現一個 */
  every: number;
  /** 同時最多幾個（會依玩家人數放大） */
  max: number;
}

export interface NpcDef extends Vec {
  id: string;
  /** 對應美術造型 */
  look: string;
  /** 畫面上的稱呼：名字或身分（例如「田裡的阿公」）。沒寫就顯示「村民」 */
  name?: string;
  /** 一幫一幫坐著的人：這一群有幾個人（畫面畫成一圈坐著的人） */
  group?: number;
}

/** 送食物的目標裡，一幫坐在草地上的人 */
export interface GroupDef extends Vec {
  id: string;
  name: string;
  /** 這一幫有幾個人（只影響畫面與結算） */
  size: number;
}

/** 只是場景、不參與規則的人（例如站在山坡上分餅的耶穌與帶著餅和魚的孩子） */
export interface PropDef extends Vec {
  look: string;
  name: string;
  facing: 1 | -1;
  /** sleep：躺著睡覺（風浪中在船尾睡著的耶穌）；走完時起來 */
  pose?: 'sleep';
}

export type ObjectiveDef =
  | ({ kind: 'reach'; zone: Circle } & ObjectiveText)
  | ({ kind: 'rescue'; npcs: NpcDef[] } & ObjectiveText)
  | ({ kind: 'event'; npc: NpcDef; eventId: string } & ObjectiveText)
  | ({ kind: 'hold'; zone: Circle; seconds: number } & ObjectiveText)
  /**
   * 陪伴：陪耶穌沿著路走到第 until 個路點。
   * stones：每隔幾秒有石頭朝耶穌飛過來；grasp：每隔幾秒有一個小黑黑往耶穌靠過去（都會依人數與難度調整）。
   */
  | ({ kind: 'escort'; until: number; stones: number; grasp: number } & ObjectiveText)
  /**
   * 送食物：走進 source（耶穌分餅的地方）拿到餅和魚（最多 4 份），走到一幫一幫坐著的人旁邊就分給他們。
   * 每一幫要 need 份才吃飽。被黑影碰到會掉一份。
   */
  | ({ kind: 'deliver'; source: Circle; groups: GroupDef[]; need: number } & ObjectiveText)
  /** 收拾：把散在地上的零碎一個一個撿起來 */
  | ({ kind: 'gather'; items: Vec[] } & ObjectiveText)
  /**
   * 照散：黑影從 npc 身上一直湧出來，照散 count 個（困難 ×1.5）。完成之後他換成 healed 的造型。
   */
  | ({ kind: 'purge'; npc: NpcDef; count: number; healed: string } & ObjectiveText)
  /**
   * 穩住船：船上的黑影超過 calmAt 個，船就會一直搖晃、把人推來推去。
   * 船不晃的時間累積到 seconds（困難 ×1.25）就完成；晃起來時會慢慢退回去。
   */
  | ({ kind: 'steady'; seconds: number; calmAt: number } & ObjectiveText)
  /** 撐下去：撐過 seconds 秒就完成（無限巴別） */
  | ({ kind: 'survive'; seconds: number } & ObjectiveText);

/** 路旁的人（只是場景，不參與規則）。說的話在耶穌經過時冒出來 */
export interface CrowdDef extends Vec {
  id: string;
  /** 造型 */
  look: string;
  /** 頭上的名牌：路人、婦女們、古利奈人西門 */
  label: string;
  facing: 1 | -1;
  /** 耶穌經過時說的話；聖經裡的人物附出處，其餘標為創作內容 */
  line?: SourcedText;
  /** 走路的人靠近時，這個人跑過去迎接（浪子回家的父親） */
  greet?: boolean;
}

/** 特別關卡「往各各他的路」：耶穌背著十字架沿著 path 走，玩家陪在他身邊 */
export interface EscortDef {
  /** 走這條路的人。沒寫就是背著十字架的耶穌；寫了就是別人（例如浪子），不背十字架 */
  walker?: { look: string; name: string };
  /** 路兩旁擠滿了人：玩家只能在路上，黑影從人群裡鑽出來 */
  throng?: boolean;
  /** 結尾的畫面。沒寫就用往各各他的結尾 */
  ending?: {
    arrived: { title: string; verse: SourcedText; note: string };
    timeout: { title: string; note: string };
  };
  path: Vec[];
  /** 沒有任何阻礙時，耶穌走完全程要幾秒 */
  walkSeconds: Record<Difficulty, number>;
  /** 限時：簡單 6 分鐘、困難 12 分鐘 */
  timeLimit: Record<Difficulty, number>;
  /** 身上的重擔（攀著的小黑黑＋砸中的石頭）到這麼多，耶穌就停下來 */
  stopAt: Record<Difficulty, number>;
  /** 停下來之後，要清到剩這麼多才會繼續走 */
  resumeAt: number;
  /** 從第幾個目標（從 0 算）開始，古利奈人西門背著十字架跟在耶穌後面（路加福音 23:26） */
  simonFrom: number;
  /** 路旁比較近的人：畫成完整的角色 */
  crowd: CrowdDef[];
  /** 遠處的人群：畫成火柴人 */
  far: Vec[];
  /** 地標（只是畫面）：temple 聖殿、hill 各各他的小山 */
  landmarks: { key: 'temple' | 'hill' | 'bridge'; x: number; y: number }[];
}

/**
 * 每一個目標的文字分兩部分：
 * - jesus：耶穌怎麼做——一句經文（和合本原文，必須附出處）。不再寫在任務框裡：
 *   這一關所有目標的經文合起來，成為隨機掉在地上的「聖經」，撿到時跳出來。
 * - text：我們也這樣做——這個目標要玩家做的事（遊戲創作內容），顯示在任務框。
 * 完成任務，就是去做耶穌做的事。
 */
interface ObjectiveText {
  text: string;
  jesus: SourcedText;
  spawn?: SpawnDef;
}

export interface StageDef {
  id: string;
  title: string;
  width: number;
  height: number;
  start: Vec;
  obstacles: Obstacle[];
  traps: TrapDef[];
  /** 一開始就放在地圖上的麵包 */
  pickups: Vec[];
  objectives: ObjectiveDef[];
  /** 特別關卡：陪耶穌走的路 */
  escort?: EscortDef;
  /** 關卡選單上的說明 */
  blurb?: string;
  /** 只是場景的人物（不參與規則） */
  props?: PropDef[];
  /**
   * 山坡上的豬群（只是畫面，馬可福音 5:11-13）：進行到第 runAt 個目標時，自己衝下山坡、跑出畫面，
   * 同時在畫面上顯示 verse。
   */
  herd?: { x: number; y: number; count: number; runAt: number; runTo: Vec; verse: SourcedText };
  /** 船（第二章）：甲板的範圍與船尾。船上的黑影太多，船會搖晃 */
  boat?: { deck: Rect; stern: Vec };
  /** 一般關卡的結尾畫面（特別關卡用 escort.ending） */
  ending?: { title: string; verse: SourcedText; note: string };
  /**
   * 氣氛（只影響畫面）：night 夜色有多暗（0～1）、rain 下不下雨。
   * 每完成一個目標，夜色淡一些；走完時破曉。
   */
  mood?: { night: number; rain: boolean };
  /** 教學關：黑影最多就是 spawn.max 隻，不隨時間、人數變多（第一次玩的人不會被淹沒） */
  tutorial?: boolean;
  /** 無限巴別：最後一個目標完成時不結束，而是換成下一層的新地圖（babelFloor）；倒下一次就結束 */
  endless?: boolean;
}

// ───────── 快照：模擬每一步之後的完整畫面狀態 ─────────
// 單人時由本機模擬產生，連線時由伺服器產生後送給每個人；畫面只認這一種格式。

export interface PlayerSnap {
  id: string;
  name: string;
  /** 造型代號（角色代號，或舊的 p1 / p2 / p3） */
  look: string;
  /** 角色；null 表示沒有選角色（用原本的提燈、盾牌、晨光） */
  role: RoleId | null;
  /** 操作模式：manual 手動、assist 輔助、auto 全自動 */
  mode: ControlMode;
  x: number;
  y: number;
  hp: number;
  down: boolean;
  /** 被扶起的進度 0～1 */
  revive: number;
  facing: number;
  moving: boolean;
  dashing: boolean;
  /** 正在用提燈放光 */
  firing: boolean;
  /** 剛照出一片光的瞬間 */
  flash: boolean;
  /** 前進的方向；晨光朝這裡放 */
  headX: number;
  headY: number;
  /** 剛受傷、暫時不會再受傷 */
  hurt: boolean;
  /** 第二顆按鈕的冷卻 0～1（1 = 可用；可以存兩次的角色，存到一次就是 1） */
  dashReady: number;
  /** 第二顆按鈕現在可以用幾次 */
  dashCount: number;
  /** 村民躲藏中：黑影找不到 */
  hidden: boolean;
  /** 敲鑼的加速中 */
  haste: boolean;
  /** 傳道的「熱切」：連續移動中，光比較強 */
  fervent: boolean;
  /** 晨光集氣 0～100 */
  charge: number;
  /** 撿到聖經後的無敵還剩幾秒（0 = 沒有） */
  blessed: number;
  aimX: number;
  aimY: number;
  connected: boolean;
  /** 這一趟拿到的升級與等級（只存在當局） */
  loadout: Loadout;
  /** 現在要選的升級卡（三選一）；沒有就是 null */
  offer: { offerId: number; choices: UpgradeId[] } | null;
  /** 佇列裡還有幾張升級卡（包含現在這張） */
  offers: number;
  /** 環繞的光：每顆光球的位置 */
  orbs: Vec[];
  /** 送食物：手上拿著幾份餅和魚 */
  carry: number;
  /** 走路速度的倍率（升級的「輕裝」與技能二的被動加速）；連線預測用 */
  speedMul: number;
}

/** 這一趟的光點與等級（全隊共用） */
export interface RunSnap {
  level: number;
  /** 這一級累積了多少光點 */
  light: number;
  /** 升到下一級需要多少 */
  nextAt: number;
  /** 單人升級時暫停 */
  paused: boolean;
}

/** 黑影散去後留下的光點 */
export interface MoteSnap {
  id: number;
  x: number;
  y: number;
  /** 值多少光點（合併過的會比較大） */
  v: number;
}

/** 尋路的光 */
export interface BoltSnap {
  id: number;
  x: number;
  y: number;
  angle: number;
}

export interface ShadowSnap {
  id: number;
  kind: ShadowKind;
  x: number;
  y: number;
  /** 剛被光照到 */
  hit: boolean;
  /** 被鑼聲震住，暫時不會動 */
  stun: boolean;
  /** 小黑黑：已經攀在十字架上 */
  cling?: boolean;
}

/** 飛向耶穌的石頭 */
export interface StoneSnap {
  id: number;
  x: number;
  y: number;
  /** 瞄準的落點 */
  tx: number;
  ty: number;
}

/** 特別關卡：耶穌與他身上的重擔 */
export interface EscortSnap {
  x: number;
  y: number;
  facing: number;
  moving: boolean;
  /** 重擔太多，停下來了 */
  stopped: boolean;
  /** 重擔＝攀著的小黑黑＋砸中的石頭 */
  load: number;
  stopAt: number;
  resumeAt: number;
  /** 砸中、還壓在身上的石頭 */
  stones: number;
  /** 正在搬開石頭的進度 0～1 */
  lift: number;
  /** 走了全程的多少 0～1 */
  progress: number;
  /** 還剩幾秒 */
  timeLeft: number;
  limit: number;
  /** 古利奈人西門背著十字架跟在後面 */
  simon: boolean;
  flying: StoneSnap[];
}

export interface ShotSnap {
  id: number;
  x: number;
  y: number;
  /** 黑影吐出的暗球 */
  kind: 'dark';
}

/** 晨光放出的弧形光：以 (x, y) 為圓心、朝 angle 方向、半徑 r 的一段弧 */
export interface WaveSnap {
  id: number;
  x: number;
  y: number;
  angle: number;
  r: number;
  /** 0～1：停留到快消失 */
  fade: number;
  /** 弧的半角（弧度）；回聲是整圈（π） */
  half: number;
  /** 回聲（共用技能）擴散的一圈光 */
  echo?: boolean;
}

/** 留在地上的圈：mark 劃重點、rest 安歇、lamp 燈臺 */
export interface ZoneSnap {
  id: number;
  kind: 'mark' | 'rest' | 'lamp';
  x: number;
  y: number;
  r: number;
  /** 剩下多少 0～1 */
  left: number;
  /** 燈臺剛照亮的瞬間 */
  pulse: boolean;
}

export interface TrapSnap {
  id: string;
  /** 荊棘：冒出來了 */
  active: boolean;
  /** 荊棘：快要冒出來 */
  warn: boolean;
}

export interface RockSnap {
  id: number;
  x: number;
  y: number;
  /** 0～1：警示圈逐漸收攏，到 1 的瞬間落下 */
  t: number;
}

export interface NpcSnap {
  id: string;
  look: string;
  /** 畫面上的稱呼 */
  name: string;
  x: number;
  y: number;
  state: 'trapped' | 'rescued' | 'waiting' | 'hungry' | 'fed';
  progress: number;
  /** 一幫坐著的人：有幾個人 */
  group?: number;
}

export interface PickupSnap {
  id: number;
  x: number;
  y: number;
}

/** 掉在地上的聖經：撿到的人看到一句經文，並且無敵 10 秒 */
export interface BibleSnap {
  id: number;
  x: number;
  y: number;
  /** 還會留在地上多久 0～1（快消失時閃爍） */
  left: number;
}

export interface ArenaStats {
  /** 驅散的黑影數 */
  dispelled: number;
  /** 救出的人數 */
  rescued: number;
  /** 全隊倒下、回到安全點重來的次數 */
  falls: number;
  /** 扶起隊友的次數 */
  revives: number;
  seconds: number;
  /** 特別關卡：替耶穌擋下的石頭 */
  blocked?: number;
  /** 特別關卡：從十字架上清掉的重擔（搬開的石頭＋照散的小黑黑） */
  lifted?: number;
  /** 送食物：分到食物的人數 */
  fed?: number;
  /** 收拾：撿起來的零碎 */
  gathered?: number;
}

export type ArenaPhase = 'playing' | 'event' | 'complete';

export interface ArenaSnapshot {
  t: number;
  /**
   * 連線用：伺服器已經收到每位玩家的第幾次操作（seq），以及那一次操作在模擬裡已經生效多久（age，毫秒）。
   * 前端由此知道「這份快照相當於我自己時間軸上的哪一刻」，用來校正自己角色的預測。
   */
  acks?: Record<string, { seq: number; age: number }>;
  phase: ArenaPhase;
  difficulty: Difficulty;
  objective: { index: number; total: number; kind: ObjectiveDef['kind'] | 'done'; text: string; jesus: SourcedText | null; progress: number; target: Vec | null };
  /** phase 為 event 時：正在等待玩家回應的信仰事件 */
  eventId: string | null;
  /** 無限巴別：現在在第幾層（其他關卡為 null） */
  floor?: number | null;
  players: PlayerSnap[];
  /** 這一趟的光點與等級 */
  run: RunSnap;
  motes: MoteSnap[];
  bolts: BoltSnap[];
  shadows: ShadowSnap[];
  shots: ShotSnap[];
  waves: WaveSnap[];
  zones: ZoneSnap[];
  traps: TrapSnap[];
  rocks: RockSnap[];
  npcs: NpcSnap[];
  /** 船搖晃的程度（0 不晃，1 以上晃得很厲害）；沒有船的關卡為 0 */
  sway: number;
  /** 收拾目標：地上還沒撿起來的零碎 */
  items: Vec[];
  pickups: PickupSnap[];
  bibles: BibleSnap[];
  stats: ArenaStats;
  /** 特別關卡才有 */
  escort: EscortSnap | null;
  /** 結束的方式：arrived 走到了；timeout 時間到了（只有限時的關卡會有） */
  outcome: ArenaOutcome;
  /** 困難模式：還有幾次全隊倒下的機會（用完就失敗、要重來）；簡單為 null */
  fallsLeft: number | null;
}

/** 一次性的事件（音效、特效、介面提示用） */
export type ArenaEvent =
  | { type: 'dispel'; x: number; y: number; kind: ShadowKind }
  /** 無限巴別：爬上了第 floor 層（地圖換了） */
  | { type: 'floor'; floor: number }
  | { type: 'hurt'; id: string }
  | { type: 'down'; id: string }
  | { type: 'revive'; id: string }
  | { type: 'respawn' }
  | { type: 'burst'; x: number; y: number }
  /** 村民的拒絕：一圈光 */
  | { type: 'refuse'; x: number; y: number; r: number }
  | { type: 'gong'; x: number; y: number }
  | { type: 'unravel'; x: number; y: number }
  | { type: 'rescued'; npcId: string }
  | { type: 'objective'; index: number }
  | { type: 'impact'; x: number; y: number }
  | { type: 'pickup'; id: string }
  /** 撿到聖經：跳出這一句經文 */
  | { type: 'scripture'; id: string; name: string; verse: SourcedText; x: number; y: number }
  | { type: 'event'; eventId: string }
  | { type: 'complete' }
  /** 特別關卡 */
  | { type: 'stone-hit'; x: number; y: number }
  | { type: 'block'; id: string; x: number; y: number }
  | { type: 'lift'; x: number; y: number }
  | { type: 'jesus-stop' }
  | { type: 'jesus-go' }
  | { type: 'signal'; id: string; kind: SignalId }
  /** 撿到光點（全隊共用；音效用） */
  | { type: 'light'; n: number }
  /** 全隊升了一級 */
  | { type: 'levelup'; level: number }
  /** 某人選了一個升級 */
  | { type: 'upgrade'; id: string; choice: UpgradeId };
