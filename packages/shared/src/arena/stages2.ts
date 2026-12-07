// 第二章「風浪中的船」、第三章「格拉森的墳場」、第四章「草地上的五餅二魚」與第五章「回家的路」。
// 經文一律用和合本原文並附出處；其餘對白標為創作內容（見 docs/CONTENT-RULES.md）。

import type { GroupDef, StageDef, Vec } from './types';

const creative = (text: string) => ({ source: 'creative' as const, text });

// ───────── 第四章：草地上的五餅二魚 ─────────

/** 耶穌分餅的地方（山坡上），也是拿餅和魚的地方 */
const SOURCE = { x: 2300, y: 1400, r: 120 };

const firstGroups: GroupDef[] = [
  { id: 'g-fishers', name: '一幫漁夫', size: 9, x: 1700, y: 920 },
  { id: 'g-family', name: '帶著孩子的一家人', size: 7, x: 1580, y: 1560 },
  { id: 'g-town', name: '從城裡來的人', size: 11, x: 1820, y: 2080 },
  { id: 'g-elders', name: '一群老人家', size: 8, x: 2320, y: 720 },
  { id: 'g-youth', name: '年輕人', size: 10, x: 2900, y: 960 },
  { id: 'g-shepherds', name: '牧羊的人', size: 8, x: 2380, y: 2120 },
];

const secondGroups: GroupDef[] = [
  { id: 'g-travelers', name: '遠路來的旅人', size: 10, x: 3380, y: 560 },
  { id: 'g-women', name: '婦女們', size: 12, x: 3560, y: 1420 },
  { id: 'g-workers', name: '做工的人', size: 11, x: 3320, y: 2260 },
  { id: 'g-nets', name: '拿著網的人', size: 9, x: 4150, y: 900 },
  { id: 'g-quiet', name: '坐在最後面不說話的人', size: 6, x: 4250, y: 1900 },
  { id: 'g-late', name: '晚到的一家人', size: 7, x: 1050, y: 2320 },
];

/** 吃飽之後剩下的零碎：散在每一幫人旁邊（約翰福音 6:13 收拾了十二籃） */
const crumbs: Vec[] = [...firstGroups, ...secondGroups].map((g, i) => ({ x: g.x + (i % 2 ? 90 : -90), y: g.y + (i % 3) * 40 - 30 }));

export const stageLoaves: StageDef = {
  id: 'loaves',
  title: '第四章：草地上的五餅二魚',
  blurb: '把餅和魚從拉比J那裡，分給一幫一幫坐在草地上的人。',
  mood: { night: 0.32, rain: false },
  width: 4800,
  height: 2800,
  start: { x: 420, y: 1400 },
  props: [
    { look: 'jesus', name: '拉比J', x: SOURCE.x - 30, y: SOURCE.y - 50, facing: 1 },
    { look: 'boy', name: '帶著餅和魚的孩子', x: SOURCE.x + 60, y: SOURCE.y - 30, facing: -1 },
  ],
  obstacles: [
    // 湖邊：上岸的地方
    { kind: 'water', x: 0, y: 0, w: 170, h: 1150 },
    { kind: 'water', x: 0, y: 1650, w: 170, h: 1150 },
    { kind: 'rock', x: 560, y: 1160, w: 70, h: 50 },
    { kind: 'rock', x: 600, y: 1640, w: 60, h: 46 },
    // 山坡上的樹與石頭（避開一幫一幫的人）
    { kind: 'tree', x: 980, y: 820, w: 46, h: 40 },
    { kind: 'tree', x: 1040, y: 1900, w: 46, h: 40 },
    { kind: 'cypress', x: 1300, y: 1300, w: 40, h: 40 },
    { kind: 'rock', x: 2050, y: 1120, w: 80, h: 56 },
    { kind: 'rock', x: 2600, y: 1700, w: 90, h: 60 },
    { kind: 'tree', x: 2700, y: 420, w: 46, h: 40 },
    { kind: 'tree', x: 2900, y: 1500, w: 46, h: 40 },
    { kind: 'tree', x: 2050, y: 2500, w: 46, h: 40 },
    { kind: 'cypress', x: 3800, y: 1150, w: 40, h: 40 },
    { kind: 'rock', x: 3900, y: 2350, w: 90, h: 60 },
    { kind: 'tree', x: 4500, y: 500, w: 46, h: 40 },
    { kind: 'tree', x: 4560, y: 2400, w: 46, h: 40 },
    { kind: 'rock', x: 4520, y: 1400, w: 80, h: 56 },
  ],
  traps: [
    { id: 'mud-1', kind: 'mud', x: 260, y: 1180, w: 160, h: 120 },
    { id: 'thorns-1', kind: 'thorns', x: 3000, y: 1900, w: 110, h: 90, period: 3.2, active: 1.2, offset: 0.5 },
    { id: 'thorns-2', kind: 'thorns', x: 3900, y: 1500, w: 110, h: 90, period: 3.4, active: 1.3, offset: 1.6 },
  ],
  pickups: [
    { x: 900, y: 1400 },
    { x: 2300, y: 1900 },
    { x: 3000, y: 1250 },
    { x: 3900, y: 700 },
    { x: 3800, y: 2000 },
  ],
  objectives: [
    {
      kind: 'reach',
      jesus: { source: 'scripture', reference: '馬可福音 6:34', text: '耶穌出來，見有許多的人，就憐憫他們，因為他們如同羊沒有牧人一般，於是開口教訓他們許多道理。' },
      text: '我們也走向人群：上到山坡，到拉比J身邊',
      zone: SOURCE,
      spawn: { kinds: ['anxiety', 'loneliness', 'loneliness'], every: 1.6, max: 7 },
    },
    {
      kind: 'hold',
      jesus: { source: 'scripture', reference: '馬可福音 6:39', text: '耶穌吩咐他們，叫眾人一幫一幫的坐在青草地上。' },
      text: '我們也陪大家坐下：守在拉比J身邊，等一幫一幫的人在草地上坐好',
      zone: SOURCE,
      seconds: 45,
      spawn: { kinds: ['anxiety', 'loneliness', 'apathy'], every: 1, max: 13 },
    },
    {
      kind: 'deliver',
      jesus: { source: 'scripture', reference: '約翰福音 6:9', text: '在這裡有一個孩童，帶著五個大麥餅、兩條魚，只是分給這許多人還算甚麼呢？' },
      text: '我們也把手上僅有的拿出來：從拉比J那裡接過餅和魚，分給近處坐著的人',
      source: SOURCE,
      groups: firstGroups,
      need: 2,
      spawn: { kinds: ['apathy', 'apathy', 'loneliness', 'anxiety'], every: 1.1, max: 15 },
    },
    {
      kind: 'deliver',
      jesus: { source: 'scripture', reference: '約翰福音 6:11', text: '耶穌拿起餅來，祝謝了，就分給那坐著的人；分魚也是這樣，都隨著他們所要的。' },
      text: '我們也分給每一個人：越走越遠，連坐在最後面的人也要分到',
      source: SOURCE,
      groups: secondGroups,
      need: 3,
      spawn: { kinds: ['apathy', 'apathy', 'rumor', 'loneliness', 'fear'], every: 0.9, max: 19 },
    },
    {
      kind: 'gather',
      jesus: { source: 'scripture', reference: '約翰福音 6:12', text: '他們吃飽了，耶穌對門徒說：把剩下的零碎收拾起來，免得有糟蹋的。' },
      text: '我們也把剩下的收拾起來：一點都不浪費',
      items: crumbs,
      spawn: { kinds: ['apathy', 'rumor', 'fear', 'loneliness'], every: 1, max: 16 },
    },
  ],
};

// ───────── 第五章：回家的路（路加福音 15:11-32，耶穌說的比喻） ─────────

const homePath: Vec[] = [
  { x: 420, y: 880 }, // 0 遠方的豬圈旁
  { x: 900, y: 840 },
  { x: 1400, y: 960 },
  { x: 1900, y: 820 }, // 3 走出荒地
  { x: 2400, y: 760 },
  { x: 2900, y: 880 },
  { x: 3400, y: 960 },
  { x: 3900, y: 820 }, // 7
  { x: 4400, y: 700 },
  { x: 4900, y: 760 },
  { x: 5400, y: 840 },
  { x: 5850, y: 780 },
  { x: 6150, y: 760 }, // 12 家門口
];

export const stageProdigal: StageDef = {
  id: 'prodigal',
  title: '第五章：回家的路',
  blurb: '陪那個想回家的兒子，走完回家的路。（拉比J說的比喻）',
  mood: { night: 0.6, rain: false },
  width: 6600,
  height: 1700,
  start: { x: 330, y: 960 },
  obstacles: [
    // 遠方：豬圈的籬笆、枯樹
    { kind: 'fence', x: 240, y: 560, w: 320, h: 22 },
    { kind: 'fence', x: 240, y: 560, w: 22, h: 200 },
    { kind: 'fence', x: 540, y: 560, w: 22, h: 200 },
    { kind: 'rock', x: 760, y: 1160, w: 90, h: 60 },
    { kind: 'tree', x: 1150, y: 600, w: 46, h: 40 },
    { kind: 'rock', x: 1500, y: 1250, w: 80, h: 56 },
    // 一路上
    { kind: 'cypress', x: 2150, y: 1100, w: 40, h: 40 },
    { kind: 'rock', x: 2650, y: 520, w: 80, h: 56 },
    { kind: 'tree', x: 3150, y: 1250, w: 46, h: 40 },
    { kind: 'tree', x: 3650, y: 520, w: 46, h: 40 },
    { kind: 'rock', x: 4150, y: 1100, w: 90, h: 60 },
    { kind: 'cypress', x: 4650, y: 420, w: 40, h: 40 },
    { kind: 'tree', x: 5150, y: 1150, w: 46, h: 40 },
    // 家：村子裡的房子
    { kind: 'house', x: 5600, y: 380, w: 190, h: 120 },
    { kind: 'house', x: 6260, y: 460, w: 200, h: 120 },
    { kind: 'house', x: 5700, y: 1120, w: 190, h: 120 },
    { kind: 'palm', x: 6000, y: 1000, w: 40, h: 40 },
  ],
  traps: [
    { id: 'mud-1', kind: 'mud', x: 1000, y: 980, w: 200, h: 140 },
    { id: 'mud-2', kind: 'mud', x: 2600, y: 900, w: 180, h: 140 },
    { id: 'thorns-1', kind: 'thorns', x: 3500, y: 1080, w: 110, h: 90, period: 3.2, active: 1.2, offset: 0.4 },
    { id: 'thorns-2', kind: 'thorns', x: 4600, y: 820, w: 110, h: 90, period: 3.4, active: 1.3, offset: 1.8 },
  ],
  pickups: [
    { x: 1700, y: 900 },
    { x: 3000, y: 800 },
    { x: 4200, y: 760 },
    { x: 5300, y: 900 },
  ],
  objectives: [
    {
      kind: 'escort',
      until: 3,
      jesus: { source: 'scripture', reference: '路加福音 15:17', text: '他醒悟過來，就說：我父親有多少的雇工，口糧有餘，我倒在這裡餓死麼？' },
      text: '我們也陪他起身：他醒悟了、想回家，陪他離開這片荒地',
      stones: 9999,
      grasp: 2.6,
      spawn: { kinds: ['anxiety', 'rumination'], every: 3.2, max: 3 },
    },
    {
      kind: 'escort',
      until: 7,
      jesus: { source: 'scripture', reference: '路加福音 15:18', text: '我要起來，到我父親那裡去，向他說：父親！我得罪了天，又得罪了你；' },
      text: '我們也陪他面對：他一路反覆想著要說的話，照散攀在他身上的念頭',
      stones: 9999,
      grasp: 2,
      spawn: { kinds: ['rumination', 'rumination', 'loneliness', 'anxiety'], every: 3, max: 3 },
    },
    {
      kind: 'escort',
      until: 12,
      jesus: { source: 'scripture', reference: '路加福音 15:20', text: '於是起來，往他父親那裡去。相離還遠，他父親看見，就動了慈心，跑去抱著他的頸項，連連與他親嘴。' },
      text: '我們也陪他走到最後：家就在前面了',
      stones: 9999,
      grasp: 1.6,
      spawn: { kinds: ['rumination', 'fear', 'rumor', 'apathy'], every: 2.8, max: 4 },
    },
  ],
  escort: {
    walker: { look: 'prodigal', name: '回家的兒子' },
    path: homePath,
    walkSeconds: { easy: 200, hard: 320 },
    timeLimit: { easy: 300, hard: 340 },
    stopAt: { easy: 7, hard: 4 },
    resumeAt: 2,
    simonFrom: 99,
    crowd: [
      { id: 'c-owner', look: 'onlooker-merchant', label: '雇他放豬的人', x: 640, y: 700, facing: 1, line: creative('那個年輕人好幾天沒吃東西了。') },
      { id: 'c-traveler', look: 'traveler', label: '路人', x: 2150, y: 960, facing: -1, line: creative('天快黑了，你要往哪裡去？') },
      { id: 'c-elder', look: 'elder', label: '路人', x: 3750, y: 640, facing: 1, line: creative('前面那個村子，有個老人家天天站在門口往這邊看。') },
      { id: 'c-neighbor', look: 'welcome', label: '村子裡的人', x: 5500, y: 980, facing: -1, line: creative('那不是……他家的小兒子嗎？') },
      {
        id: 'father',
        look: 'father',
        label: '父親',
        x: 6250,
        y: 680,
        facing: -1,
        greet: true,
        line: { source: 'scripture', reference: '路加福音 15:20', text: '相離還遠，他父親看見，就動了慈心，跑去抱著他的頸項，連連與他親嘴。' },
      },
    ],
    far: [],
    landmarks: [],
    ending: {
      arrived: {
        title: '回到家了',
        verse: { source: 'scripture', reference: '路加福音 15:24', text: '因為我這個兒子是死而復活，失而又得的。他們就快樂起來。' },
        note: '這是拉比J說的比喻（路加福音 15:11-32）。父親一直在等他回家。（陪他走的我們，是遊戲創作內容）',
      },
      timeout: { title: '時間到了', note: '他還在回家的路上，父親仍然在等。再陪他走一次吧。（遊戲創作內容）' },
    },
  },
};

// ───────── 第三章：格拉森的墳場（馬可福音 5:1-20） ─────────

/** 住在墳塋裡的人：小黑黑從他身上湧出來（黑影不是他，是困住他的東西） */
const MAN = { id: 'gerasa-man', look: 'possessed', name: '住在墳塋裡的人', x: 2700, y: 1400 };

export const stageGerasa: StageDef = {
  id: 'gerasa',
  title: '第三章：格拉森的墳場',
  blurb: '小黑黑從被困住的人身上不停湧出來。陪在他身邊，一隻一隻照散。',
  mood: { night: 0.55, rain: false },
  width: 5200,
  height: 2800,
  start: { x: 380, y: 1400 },
  props: [{ look: 'jesus', name: '拉比J', x: 640, y: 1320, facing: 1 }],
  herd: {
    x: 3750,
    y: 520,
    count: 22,
    runAt: 2,
    runTo: { x: 4300, y: -260 },
    verse: { source: 'scripture', reference: '馬可福音 5:13', text: '耶穌准了他們，污鬼就出來，進入豬裡去。於是那群豬闖下山崖，投在海裡，淹死了。豬的數目約有二千。' },
  },
  obstacles: [
    // 湖：上岸的地方
    { kind: 'water', x: 0, y: 0, w: 200, h: 1250 },
    { kind: 'water', x: 0, y: 1550, w: 200, h: 1250 },
    { kind: 'rock', x: 460, y: 1120, w: 70, h: 50 },
    { kind: 'rock', x: 480, y: 1650, w: 60, h: 46 },
    // 往墳場的路
    { kind: 'tree', x: 1100, y: 900, w: 46, h: 40 },
    { kind: 'cypress', x: 1300, y: 1900, w: 40, h: 40 },
    { kind: 'rock', x: 1700, y: 1150, w: 80, h: 56 },
    { kind: 'tree', x: 1850, y: 1750, w: 46, h: 40 },
    // 墳場：一圈石頭（墳塋）
    { kind: 'rock', x: 2500, y: 1180, w: 90, h: 60 },
    { kind: 'rock', x: 2820, y: 1170, w: 80, h: 56 },
    { kind: 'rock', x: 2480, y: 1580, w: 80, h: 56 },
    { kind: 'rock', x: 2840, y: 1590, w: 90, h: 60 },
    { kind: 'cypress', x: 2660, y: 1040, w: 40, h: 40 },
    { kind: 'cypress', x: 2980, y: 1380, w: 40, h: 40 },
    // 山坡（豬群在上面吃東西）
    { kind: 'tree', x: 3300, y: 800, w: 46, h: 40 },
    { kind: 'rock', x: 4200, y: 820, w: 90, h: 60 },
    { kind: 'tree', x: 3500, y: 1900, w: 46, h: 40 },
    // 他的家鄉：村子
    { kind: 'house', x: 4500, y: 2000, w: 190, h: 120 },
    { kind: 'house', x: 4850, y: 2250, w: 200, h: 120 },
    { kind: 'house', x: 4420, y: 2480, w: 180, h: 120 },
    { kind: 'palm', x: 4100, y: 2100, w: 40, h: 40 },
  ],
  traps: [
    { id: 'thorns-1', kind: 'thorns', x: 2100, y: 1300, w: 110, h: 90, period: 3.2, active: 1.2, offset: 0.3 },
    { id: 'thorns-2', kind: 'thorns', x: 3300, y: 1500, w: 110, h: 90, period: 3.4, active: 1.3, offset: 1.7 },
    { id: 'rockfall-1', kind: 'rockfall', x: 3600, y: 1100, w: 340, h: 380, every: 1.3 },
  ],
  pickups: [
    { x: 1200, y: 1400 },
    { x: 2300, y: 1800 },
    { x: 3100, y: 1000 },
    { x: 3700, y: 2100 },
  ],
  objectives: [
    {
      kind: 'reach',
      jesus: { source: 'scripture', reference: '馬可福音 5:2', text: '耶穌一下船，就有一個被污鬼附著的人從墳塋裡出來迎著他。' },
      text: '我們也走向墳場：去見那個從墳塋裡出來的人',
      zone: { x: 2300, y: 1400, r: 110 },
      spawn: { kinds: ['anxiety', 'loneliness', 'loneliness'], every: 1.2, max: 14 },
    },
    {
      kind: 'purge',
      jesus: { source: 'scripture', reference: '馬可福音 5:8', text: '是因耶穌曾吩咐他說：污鬼阿，從這人身上出來罷！' },
      text: '我們也站在他身邊：從他身上湧出來的小黑黑，一隻一隻照散',
      npc: MAN,
      count: 320,
      healed: 'healed',
      spawn: { kinds: ['anxiety', 'anxiety', 'rumination', 'loneliness', 'fear'], every: 2.6, max: 40 },
    },
    {
      kind: 'hold',
      jesus: { source: 'scripture', reference: '馬可福音 5:13', text: '耶穌准了他們，污鬼就出來，進入豬裡去。於是那群豬闖下山崖，投在海裡，淹死了。豬的數目約有二千。' },
      text: '我們也守在他身邊：豬群衝下山坡跑走了，等最後的小黑黑散去',
      zone: { x: MAN.x - 90, y: MAN.y, r: 130 },
      seconds: 50,
      spawn: { kinds: ['rumination', 'fear', 'rumor', 'loneliness'], every: 0.6, max: 28 },
    },
    {
      kind: 'reach',
      jesus: { source: 'scripture', reference: '馬可福音 5:15', text: '他們來到耶穌那裡，看見那被鬼附著的人，就是從前被群鬼所附的，坐著，穿上衣服，心裡明白過來，他們就害怕。' },
      text: '我們也回到拉比J那裡：那個人已經穿上衣服、心裡明白過來了',
      zone: { x: 760, y: 1400, r: 120 },
      spawn: { kinds: ['fear', 'rumor', 'apathy', 'loneliness'], every: 0.8, max: 30 },
    },
    {
      kind: 'reach',
      jesus: { source: 'scripture', reference: '馬可福音 5:19', text: '耶穌不許，卻對他說：你回家去，到你的親屬那裡，將主為你所做的是何等大的事，是怎樣憐憫你，都告訴他們。' },
      text: '我們也把好消息帶到他的家鄉：走進村子，告訴他的親屬',
      zone: { x: 4300, y: 2300, r: 110 },
      spawn: { kinds: ['fear', 'rumor', 'apathy', 'rumination'], every: 0.7, max: 34 },
    },
  ],
};

// ───────── 第二章：風浪中的船（馬可福音 4:35-41） ─────────

/** 船的甲板：玩家在上面；四周是湖 */
const DECK = { x: 900, y: 720, w: 2400, h: 560 };
const STERN = { x: 3180, y: 1000 };

export const stageStorm: StageDef = {
  id: 'storm',
  title: '第二章：風浪中的船',
  blurb: '暴風來了，小黑黑一直爬上船。穩住船，再到船尾去找拉比J。',
  mood: { night: 0.75, rain: true },
  width: 4000,
  height: 2000,
  start: { x: 300, y: 1000 },
  boat: { deck: DECK, stern: STERN },
  props: [{ look: 'jesus', name: '拉比J（在船尾睡覺）', x: STERN.x, y: STERN.y, facing: -1, pose: 'sleep' }],
  obstacles: [
    // 湖：船的四周都是水；岸邊到船之間只有一條窄窄的跳板
    { kind: 'water', x: 500, y: 0, w: 3500, h: DECK.y },
    { kind: 'water', x: 500, y: DECK.y + DECK.h, w: 3500, h: 2000 - DECK.y - DECK.h },
    { kind: 'water', x: DECK.x + DECK.w, y: DECK.y, w: 4000 - DECK.x - DECK.w, h: DECK.h },
    { kind: 'water', x: 500, y: DECK.y, w: DECK.x - 500, h: 950 - DECK.y },
    { kind: 'water', x: 500, y: 1050, w: DECK.x - 500, h: DECK.y + DECK.h - 1050 },
    // 岸邊
    { kind: 'tree', x: 120, y: 520, w: 46, h: 40 },
    { kind: 'rock', x: 200, y: 1400, w: 80, h: 56 },
    { kind: 'palm', x: 360, y: 700, w: 40, h: 40 },
  ],
  traps: [],
  pickups: [
    { x: 1500, y: 860 },
    { x: 2300, y: 1140 },
    { x: 2900, y: 860 },
  ],
  objectives: [
    {
      kind: 'reach',
      jesus: { source: 'scripture', reference: '馬可福音 4:35', text: '當那天晚上，耶穌對門徒說：我們渡到那邊去罷。' },
      text: '我們也上船：跟著拉比J渡到湖的那一邊',
      zone: { x: 1250, y: 1000, r: 110 },
      spawn: { kinds: ['anxiety', 'loneliness'], every: 10, max: 3 },
    },
    {
      kind: 'steady',
      jesus: { source: 'scripture', reference: '馬可福音 4:37', text: '忽然起了暴風，波浪打入船內，甚至船要滿了水。' },
      text: '我們也穩住船：照散爬上船的小黑黑，別讓它們把船壓得一直晃',
      seconds: 90,
      calmAt: 46,
      spawn: { kinds: ['anxiety', 'anxiety', 'rumination', 'loneliness', 'rumination', 'billow'], every: 11, max: 4 },
    },
    {
      kind: 'reach',
      jesus: { source: 'scripture', reference: '馬可福音 4:38', text: '耶穌在船尾上，枕著枕頭睡覺。門徒叫醒了他，說：夫子！我們喪命，你不顧麼？' },
      text: '我們也去找拉比J：穿過搖晃的船，到船尾叫醒他',
      zone: { x: STERN.x - 60, y: STERN.y, r: 80 },
      spawn: { kinds: ['fear', 'billow', 'rumor', 'anxiety'], every: 8, max: 4 },
    },
  ],
  ending: {
    title: '大大的平靜了',
    verse: { source: 'scripture', reference: '馬可福音 4:39', text: '耶穌醒了，斥責風，向海說：住了罷！靜了罷！風就止住，大大的平靜了。' },
    note: '耶穌對他們說：為甚麼膽怯？你們還沒有信心麼？（馬可福音 4:40）',
  },
};

// ───────── 教學：第一次出發前的一張小地圖 ─────────
// 不在關卡選單裡；畫面上的教學卡（client 的 TutorialCoach）一步一步帶玩家做。
// 三個目標：走到圈圈 → 把從一個人身上湧出來的小黑黑照散（順便學光點、升級、大絕招）→ 跟著箭頭走到最後。

const HELPED = { id: 'tutorial-weary', look: 'weary', name: '被困住的大哥', x: 1650, y: 700 };

export const stageTutorial: StageDef = {
  id: 'tutorial',
  title: '教學：第一次出發',
  tutorial: true,
  mood: { night: 0.12, rain: false },
  width: 2800,
  height: 1400,
  start: { x: 320, y: 700 },
  obstacles: [
    { kind: 'tree', x: 600, y: 430, w: 46, h: 40 },
    { kind: 'rock', x: 760, y: 980, w: 70, h: 50 },
    { kind: 'tree', x: 1250, y: 1050, w: 46, h: 40 },
    { kind: 'cypress', x: 1400, y: 360, w: 40, h: 40 },
    { kind: 'rock', x: 2050, y: 420, w: 80, h: 56 },
    { kind: 'tree', x: 2150, y: 1060, w: 46, h: 40 },
    { kind: 'palm', x: 2650, y: 400, w: 40, h: 40 },
  ],
  traps: [],
  pickups: [],
  objectives: [
    {
      kind: 'reach',
      jesus: { source: 'scripture', reference: '馬太福音 5:15', text: '人點燈，不放在斗底下，是放在燈臺上，就照亮一家的人。' },
      text: '走到發光的圈圈',
      zone: { x: 1000, y: 700, r: 90 },
    },
    {
      kind: 'purge',
      jesus: { source: 'scripture', reference: '約翰福音 8:12', text: '我是世界的光。跟從我的，就不在黑暗裏走，必要得着生命的光。' },
      text: '把從他身上湧出來的小黑黑照散，幫他脫困',
      npc: HELPED,
      count: 16,
      healed: 'weary',
      spawn: { kinds: ['loneliness', 'anxiety', 'loneliness'], every: 1.4, max: 6 },
    },
    {
      kind: 'reach',
      jesus: { source: 'scripture', reference: '路加福音 19:10', text: '人子來，為要尋找、拯救失喪的人。' },
      text: '跟著箭頭，走到最後的圈圈',
      zone: { x: 2480, y: 700, r: 110 },
      spawn: { kinds: ['anxiety', 'loneliness'], every: 2.2, max: 4 },
    },
  ],
  ending: {
    title: '教學完成',
    verse: { source: 'scripture', reference: '約翰福音 8:12', text: '我是世界的光。跟從我的，就不在黑暗裏走，必要得着生命的光。' },
    note: '你已經學會怎麼玩了。接下來每一關的玩法都不一樣，第一次遇到時畫面上會再說明。（遊戲創作內容）',
  },
};
