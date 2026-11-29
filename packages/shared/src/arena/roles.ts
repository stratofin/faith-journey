// 角色：五種同行者（原本稱「五種服事的樣式」；2026-11-28 起畫面改用日常的名字：村民、老師、牧羊人、郵差、點燈人）。不是等級，也不是誰比較屬靈——一開始都能選，強度相當，只是玩法不同。
// 每個角色都是原創的、獨立的一個人（不是聖經裡的某一位），外型與三個技能各不相同。
// 三個技能對應畫面上原本的三顆按鈕（預設按鍵 I、O、P），所以操作設定與手機按鈕不用跟著改。

export type RoleId = 'villager' | 'teacher' | 'pastor' | 'evangelist' | 'apostle';

/** 第一顆按鈕（按住）：照出光的方式 */
export type LightKit =
  /** 朝背後照出一片三角形的光 */
  | { type: 'cone'; range: number; half: number; damage: number; cooldown: number }
  /** 以自己為圓心推出一圈光，把黑影推開 */
  | { type: 'refuse'; radius: number; push: number; damage: number; cooldown: number };

/**
 * 技能二。2026-11-29 起五個角色的技能二都是「被動」：不用按、一直有效（跑得快一點、慢慢回血、受的傷少一點）。
 * dash 與 mark 只剩沒有指定角色時（BASE_KIT，測試用）還在用。
 */
export type MoveKit =
  /**
   * 被動：speed 移動速度加成（0.12 = 快 12%）；lowHpSpeed 體力低於三成時再加；regen 每秒恢復的體力；
   * allyRegen 身邊 200 以內的同伴每秒恢復的體力；guard 受到的傷害減少（0.2 = 少 20%）。cooldown 沒有作用，固定填 1。
   */
  | { type: 'passive'; speed?: number; lowHpSpeed?: number; regen?: number; allyRegen?: number; guard?: number; cooldown: number }
  /** 衝刺。charges：可以存幾次；through：穿過的黑影受到多少傷害；seek：朝最近需要幫助的人衝 */
  | { type: 'dash'; time: number; cooldown: number; charges: number; through?: number; seek?: boolean }
  /** 在腳下留一個光圈：圈內的黑影變慢、被光照到多受 1 點 */
  | { type: 'mark'; radius: number; seconds: number; cooldown: number };

/** 第三顆按鈕（集滿才能放） */
export type BurstKit =
  /** 朝前進的方向放出弧形的光 */
  | { type: 'wave'; half: number; speed: number; max: number; linger: number; damage: number }
  /** 敲鑼：全場黑影停住，所有人加速 */
  | { type: 'gong'; seconds: number; haste: number }
  /** 解開：清掉全場暗球，謠言受創並暫時吐不出暗球 */
  | { type: 'unravel'; silence: number; damage: number }
  /** 安歇：留下一個恢復體力的圈，倒下的人在裡面會慢慢起來 */
  | { type: 'rest'; radius: number; seconds: number; healPerSecond: number }
  /** 立燈臺：留下一座小燈臺，定時照亮周圍 */
  | { type: 'lamp'; radius: number; seconds: number; every: number; damage: number };

export interface RoleKit {
  light: LightKit;
  move: MoveKit;
  burst: BurstKit;
  /** 天生特點（規則在模擬裡，這裡只是開關與數值） */
  traits: {
    /** 走泥地不會變慢 */
    sureFooted?: boolean;
    /** 貼著樹、石頭或房屋站著不動，黑影會暫時找不到 */
    canHide?: boolean;
    /** 撿到麵包時，附近的隊友也一起恢復 */
    sharesBread?: boolean;
    /** 暗球造成的傷害倍率 */
    shotDamage?: number;
    /** 扶起隊友的速度倍率 */
    reviveSpeed?: number;
    /** 救出被困住的人時，一個人抵幾個人 */
    rescueWeight?: number;
    /** 連續移動一段時間後，光的傷害 +1 */
    fervent?: boolean;
    /** 守住燈臺時的進度倍率 */
    holdSpeed?: number;
  };
}

/** 原本（選角色之前）的那一套：提燈、盾牌、晨光。測試與沒有指定角色時使用 */
export const BASE_KIT: RoleKit = {
  light: { type: 'cone', range: 300, half: 0.6, damage: 1, cooldown: 0.38 },
  move: { type: 'dash', time: 0.18, cooldown: 2.4, charges: 1 },
  burst: { type: 'wave', half: 0.8, speed: 430, max: 250, linger: 1.6, damage: 3 },
  traits: {},
};

export interface RoleDef {
  id: RoleId;
  label: string;
  /** 一句話的定位 */
  tagline: string;
  /** 這個人是誰（創作內容） */
  about: string;
  /** 三顆按鈕上的字與說明 */
  skills: { light: SkillText; move: SkillText; burst: SkillText };
  /** 天生特點的說明 */
  traits: string[];
  kit: RoleKit;
}
export interface SkillText {
  /** 按鈕上的字（最多兩個字） */
  short: string;
  name: string;
  text: string;
}

/** 躲藏的規則（村民） */
export const HIDE = { near: 46, after: 1, lasts: 4 };
/** 連續移動多久算「熱切」（傳道） */
export const FERVENT_AFTER = 1.5;

export const ROLES: Record<RoleId, RoleDef> = {
  villager: {
    id: 'villager',
    label: '村民',
    tagline: '會躲、會跑、會敲鑼',
    about: '住在這裡一輩子的人。手上沒有像樣的燈，但知道哪條小路最近、哪顆石頭後面最好躲。',
    skills: {
      light: { short: '拒絕', name: '拒絕', text: '黑影一靠近就大喊一聲「不要！」，一圈光把四周的黑影推開。射程短，喊完要喘一下。' },
      move: { short: '腳快', name: '逃命專家', text: '被動：平常就跑得快一點、也慢慢回氣；體力剩不到三成時，跑得更快。' },
      burst: { short: '敲鑼', name: '敲鑼', text: '把鍋子當鑼敲：全場黑影嚇得停住 3 秒，大家趁機快跑。不傷黑影，只是很吵。' },
    },
    traits: ['熟門熟路：走泥地不會變慢', '躲藏：貼著樹、石頭或房屋站著不動 1 秒，黑影就找不到你（最多 4 秒，一動就破功）', '分著吃：撿到麵包時，附近的同伴也一起恢復體力'],
    kit: {
      light: { type: 'refuse', radius: 75, push: 110, damage: 1, cooldown: 0.8 },
      move: { type: 'passive', speed: 0.12, lowHpSpeed: 0.3, regen: 1, cooldown: 1 },
      burst: { type: 'gong', seconds: 3, haste: 1.35 },
      traits: { sureFooted: true, canHide: true, sharesBread: true },
    },
  },
  teacher: {
    id: 'teacher',
    label: '老師',
    tagline: '講重點、控全場',
    about: '習慣把事情講清楚的人。黑影再多，也要先把重點畫好。',
    skills: {
      light: { short: '講解', name: '講解', text: '朝黑影照出又窄又遠的光，一次 2 點。說了三遍的重點，終於有人聽進去了。' },
      move: { short: '穩住', name: '穩住', text: '被動：受到的傷害少 30%。老師不跑，老師站穩。' },
      burst: { short: '解開', name: '解開', text: '把纏成一團的話解開：全場的暗球消失，「謠言」受創，8 秒內講不出話。' },
    },
    traits: ['聽過太多了：暗球對你造成的傷害減半'],
    kit: {
      light: { type: 'cone', range: 220, half: 0.32, damage: 2, cooldown: 0.34 },
      move: { type: 'passive', guard: 0.3, cooldown: 1 },
      burst: { type: 'unravel', silence: 8, damage: 2 },
      traits: { shotDamage: 0.5 },
    },
  },
  pastor: {
    id: 'pastor',
    label: '牧羊人',
    tagline: '顧人、找人、讓人歇一下',
    about: '記得每一隻羊——不對，每一個人的名字。習慣走在最後面，確定沒有人落下。',
    skills: {
      light: { short: '牧杖', name: '牧杖', text: '揮一揮牧羊的杖，照出很寬但很短的光，幾乎護住整個身邊。' },
      move: { short: '回血', name: '照顧', text: '被動：自己慢慢恢復體力，身邊的同伴也一起慢慢恢復。' },
      burst: { short: '安歇', name: '安歇', text: '鋪一塊野餐墊 6 秒：站在上面的人慢慢恢復體力，倒下的人也會慢慢起來。' },
    },
    traits: ['看顧：扶起同伴快 60%', '數過了：救人的時候，一個人抵一個半'],
    kit: {
      light: { type: 'cone', range: 75, half: 1.5, damage: 1, cooldown: 0.38 },
      move: { type: 'passive', regen: 1.2, allyRegen: 0.9, cooldown: 1 },
      burst: { type: 'rest', radius: 140, seconds: 6, healPerSecond: 9 },
      traits: { reviveSpeed: 1.6, rescueWeight: 1.5 },
    },
  },
  evangelist: {
    id: 'evangelist',
    label: '郵差',
    tagline: '跑得快、送得遠',
    about: '坐不住的人。聽說哪裡有好消息還沒送到，鞋帶沒綁好就出門了。',
    skills: {
      light: { short: '提燈', name: '提燈', text: '邊跑邊朝黑影最多的地方，照出一片寬三角形的光。' },
      move: { short: '快腿', name: '快腿', text: '被動：送信的人跑得快，移動速度一直快 20%，也慢慢回氣。' },
      burst: { short: '專送', name: '限時專送', text: '把一道弧形的光送到很遠的地方，沿途的黑影受重創。不停留，送到就走。' },
    },
    traits: ['熱切：連續跑 1.5 秒以上，提燈的光多 1 點（腳邊會亮起來）'],
    kit: {
      light: { type: 'cone', range: 150, half: 0.6, damage: 1, cooldown: 0.38 },
      move: { type: 'passive', speed: 0.2, regen: 1, cooldown: 1 },
      burst: { type: 'wave', half: 0.5, speed: 520, max: 700, linger: 0.15, damage: 3 },
      traits: { fervent: true },
    },
  },
  apostle: {
    id: 'apostle',
    label: '點燈人',
    tagline: '開路、立燈',
    about: '走到沒有燈的地方，把燈立起來，再往下一個地方去。背包裡永遠多帶一盞。',
    skills: {
      light: { short: '提燈', name: '提燈', text: '朝黑影最多的方向，照出一片寬三角形的光。' },
      move: { short: '耐走', name: '耐走', text: '被動：走得再遠也撐得住，體力恢復得比別人快。' },
      burst: { short: '燈臺', name: '立燈臺', text: '在腳下立一盞燈 12 秒，每隔一會兒照亮周圍一圈。人走了，燈還亮著。' },
    },
    traits: ['堅固：你在場守燈臺時，進度快 25%'],
    kit: {
      light: { type: 'cone', range: 150, half: 0.6, damage: 1, cooldown: 0.38 },
      move: { type: 'passive', regen: 3, cooldown: 1 },
      burst: { type: 'lamp', radius: 190, seconds: 12, every: 0.6, damage: 1 },
      traits: { holdSpeed: 1.25 },
    },
  },
};

export const ROLE_IDS = Object.keys(ROLES) as RoleId[];
export const DEFAULT_ROLE: RoleId = 'villager';
export const isRoleId = (v: unknown): v is RoleId => typeof v === 'string' && v in ROLES;
/** 這個角色的技能配置；沒有指定角色時是原本的提燈、盾牌、晨光 */
export const kitOf = (role: RoleId | null | undefined): RoleKit => (role ? ROLES[role].kit : BASE_KIT);
