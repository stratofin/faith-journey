// 關卡資料。關卡是「資料」：新增一關就是新增一份 StageDef，模擬與畫面都不用改。

import type { StageDef } from './types';
import { stageGerasa, stageLoaves, stageProdigal, stageStorm, stageTutorial } from './stages2';
import { stageBabel } from './babel';

/**
 * 第一章：被雨水阻隔的村莊（點陣 Survivors 版，約 15 分鐘）。
 * 從營火（聚集點）出發 → 穿過田野 → 救出田裡被困住的三個人 → 越過落石的山坡，找回走散的那一個 →
 * 井邊遇見疲憊的弟兄 → 點亮並守住村子中央的燈臺 → 走進村子救出還困在家門口的人 →
 * 守住村口等大家回家 → 回到營火邊。
 * 地圖由左（聚集點）到右（村口），5200 × 3000。黑影比原本多很多，越往後越密。
 */
export const stageVillage: StageDef = {
  id: 'village',
  title: '第一章：被雨水阻隔的村莊',
  blurb: '穿過雨夜的田野走進村子，陪被黑影困住的人撐過去。',
  mood: { night: 0.68, rain: true },
  width: 5200,
  height: 3000,
  start: { x: 320, y: 1500 },
  obstacles: [
    // 聚集點旁的樹與石頭
    { kind: 'tree', x: 150, y: 1240, w: 46, h: 40 },
    { kind: 'tree', x: 180, y: 1780, w: 46, h: 40 },
    { kind: 'rock', x: 460, y: 1300, w: 70, h: 50 },
    { kind: 'rock', x: 480, y: 1690, w: 60, h: 46 },
    // 田野：一段一段的籬笆、樹、石頭
    { kind: 'fence', x: 760, y: 1180, w: 300, h: 22 },
    { kind: 'fence', x: 760, y: 1800, w: 300, h: 22 },
    { kind: 'fence', x: 1300, y: 900, w: 240, h: 22 },
    { kind: 'fence', x: 1300, y: 2100, w: 240, h: 22 },
    { kind: 'tree', x: 1120, y: 1000, w: 46, h: 40 },
    { kind: 'tree', x: 1180, y: 2000, w: 46, h: 40 },
    { kind: 'tree', x: 900, y: 600, w: 46, h: 40 },
    { kind: 'tree', x: 960, y: 2420, w: 46, h: 40 },
    { kind: 'tree', x: 1700, y: 560, w: 46, h: 40 },
    { kind: 'tree', x: 1760, y: 2560, w: 46, h: 40 },
    { kind: 'rock', x: 1580, y: 1340, w: 80, h: 56 },
    { kind: 'rock', x: 1620, y: 1620, w: 90, h: 60 },
    { kind: 'rock', x: 2180, y: 1200, w: 90, h: 60 },
    { kind: 'rock', x: 2240, y: 1860, w: 80, h: 56 },
    { kind: 'tree', x: 2300, y: 600, w: 46, h: 40 },
    { kind: 'tree', x: 2420, y: 2500, w: 46, h: 40 },
    // 山坡與落石區附近
    { kind: 'rock', x: 2780, y: 540, w: 90, h: 60 },
    { kind: 'rock', x: 3380, y: 900, w: 80, h: 56 },
    { kind: 'tree', x: 3540, y: 300, w: 46, h: 40 },
    { kind: 'fence', x: 2760, y: 1360, w: 22, h: 110 },
    { kind: 'fence', x: 2760, y: 1540, w: 22, h: 110 },
    // 村子：房屋圍著中央的燈臺
    { kind: 'house', x: 3560, y: 1110, w: 170, h: 110 },
    { kind: 'house', x: 4060, y: 1110, w: 170, h: 110 },
    { kind: 'house', x: 3560, y: 1840, w: 170, h: 110 },
    { kind: 'house', x: 4060, y: 1840, w: 170, h: 110 },
    { kind: 'house', x: 3500, y: 680, w: 190, h: 120 },
    { kind: 'house', x: 4200, y: 640, w: 190, h: 120 },
    { kind: 'house', x: 3700, y: 2280, w: 200, h: 120 },
    { kind: 'house', x: 4350, y: 2260, w: 200, h: 120 },
    { kind: 'rock', x: 4500, y: 1250, w: 70, h: 54 },
    { kind: 'rock', x: 4520, y: 1700, w: 70, h: 54 },
    // 村口
    { kind: 'fence', x: 4720, y: 1180, w: 22, h: 150 },
    { kind: 'fence', x: 4720, y: 1670, w: 22, h: 150 },
    { kind: 'tree', x: 4950, y: 1100, w: 46, h: 40 },
    { kind: 'tree', x: 4980, y: 1860, w: 46, h: 40 },
    { kind: 'tree', x: 4800, y: 600, w: 46, h: 40 },
    { kind: 'tree', x: 4860, y: 2460, w: 46, h: 40 },
  ],
  traps: [
    { id: 'thorns-1', kind: 'thorns', x: 820, y: 1380, w: 120, h: 90, period: 3, active: 1.2, offset: 0 },
    { id: 'thorns-2', kind: 'thorns', x: 1020, y: 1560, w: 120, h: 90, period: 3, active: 1.2, offset: 1.5 },
    { id: 'thorns-3', kind: 'thorns', x: 1900, y: 820, w: 120, h: 90, period: 3.2, active: 1.3, offset: 0.4 },
    { id: 'thorns-4', kind: 'thorns', x: 1950, y: 2150, w: 120, h: 90, period: 3.2, active: 1.3, offset: 2 },
    { id: 'thorns-5', kind: 'thorns', x: 3380, y: 1300, w: 110, h: 90, period: 3.4, active: 1.3, offset: 0.6 },
    { id: 'thorns-6', kind: 'thorns', x: 3380, y: 1620, w: 110, h: 90, period: 3.4, active: 1.3, offset: 2.2 },
    { id: 'mud-1', kind: 'mud', x: 1300, y: 1380, w: 180, h: 140 },
    { id: 'mud-2', kind: 'mud', x: 2500, y: 1500, w: 180, h: 150 },
    { id: 'mud-3', kind: 'mud', x: 1400, y: 2300, w: 200, h: 140 },
    { id: 'mud-4', kind: 'mud', x: 4300, y: 1420, w: 160, h: 130 },
    { id: 'rockfall-1', kind: 'rockfall', x: 2900, y: 560, w: 360, h: 420, every: 1.2 },
  ],
  pickups: [
    { x: 700, y: 1500 },
    { x: 1450, y: 1200 },
    { x: 1500, y: 1900 },
    { x: 2300, y: 1500 },
    { x: 2700, y: 900 },
    { x: 3150, y: 1500 },
    { x: 3900, y: 1300 },
    { x: 3900, y: 1700 },
    { x: 4600, y: 1500 },
  ],
  objectives: [
    {
      kind: 'reach',
      jesus: { source: 'scripture', reference: '馬太福音 9:36', text: '他看見許多的人，就憐憫他們。' },
      text: '我們也走向人群：穿過田野，往村子去',
      zone: { x: 1900, y: 1500, r: 100 },
      spawn: { kinds: ['anxiety', 'anxiety', 'rumination'], every: 1.2, max: 14 },
    },
    {
      kind: 'rescue',
      jesus: { source: 'scripture', reference: '路加福音 19:10', text: '人子來，為要尋找、拯救失喪的人。' },
      text: '我們也去尋找：靠近被黑影困在田裡的村民，陪他們撐到黑影散去',
      npcs: [
        { id: 'villager-elder', look: 'elder', name: '田裡的阿公', x: 1500, y: 700 },
        { id: 'villager-traveler', look: 'traveler', name: '趕路的旅人', x: 2100, y: 2350 },
        { id: 'villager-welcome', look: 'welcome', name: '開民宿的阿姨', x: 2500, y: 820 },
      ],
      spawn: { kinds: ['anxiety', 'anxiety', 'rumination', 'loneliness'], every: 0.9, max: 22 },
    },
    {
      kind: 'rescue',
      jesus: { source: 'scripture', reference: '路加福音 15:4', text: '你們中間誰有一百隻羊失去一隻，不把這九十九隻撇在曠野、去找那失去的羊，直到找着呢？' },
      text: '我們也去找那一個：越過落石的山坡，找到走散的年輕人',
      npcs: [{ id: 'villager-youth', look: 'onlooker-youth', name: '走散的年輕人', x: 3320, y: 420 }],
      spawn: { kinds: ['anxiety', 'rumination', 'rumination', 'loneliness'], every: 0.8, max: 26 },
    },
    {
      kind: 'event',
      jesus: { source: 'scripture', reference: '馬太福音 11:28', text: '凡勞苦擔重擔的人可以到我這裡來，我就使你們得安息。' },
      text: '我們也接待疲累的人：井邊的大哥累了，過去坐在他身邊',
      npc: { id: 'villager-weary', look: 'weary', name: '井邊的大哥', x: 3000, y: 1500 },
      eventId: 'faith-event-overtime',
      spawn: { kinds: ['anxiety', 'rumination'], every: 1.2, max: 14 },
    },
    {
      kind: 'hold',
      jesus: { source: 'scripture', reference: '馬太福音 5:15', text: '人點燈，不放在斗底下，是放在燈臺上，就照亮一家的人。' },
      text: '我們也把燈放在燈臺上：點亮村子中央的燈臺，守住它',
      zone: { x: 3900, y: 1500, r: 130 },
      seconds: 75,
      spawn: { kinds: ['anxiety', 'anxiety', 'rumination', 'loneliness', 'fear', 'rumor'], every: 0.5, max: 40 },
    },
    {
      kind: 'rescue',
      jesus: { source: 'scripture', reference: '馬太福音 14:14', text: '耶穌出來，見有許多的人，就憐憫他們，治好了他們的病人。' },
      text: '我們也走進村子：家門口還有被黑影困住的人，一家一家去',
      npcs: [
        { id: 'villager-host', look: 'host', name: '雜貨店老闆', x: 3860, y: 860 },
        { id: 'villager-mother', look: 'onlooker-mother', name: '抱著孩子的媽媽', x: 4620, y: 2120 },
      ],
      spawn: { kinds: ['anxiety', 'rumination', 'loneliness', 'fear', 'rumor', 'apathy'], every: 0.6, max: 34 },
    },
    {
      kind: 'hold',
      jesus: { source: 'scripture', reference: '約翰福音 8:12', text: '我是世界的光。跟從我的，就不在黑暗裏走，必要得着生命的光。' },
      text: '我們也在黑暗裡舉著光：守住村口，等村民都回到家',
      zone: { x: 4850, y: 1500, r: 130 },
      seconds: 70,
      spawn: { kinds: ['anxiety', 'rumination', 'loneliness', 'fear', 'fear', 'rumor', 'rumor', 'apathy'], every: 0.45, max: 45 },
    },
    {
      kind: 'reach',
      jesus: { source: 'scripture', reference: '約翰福音 13:34', text: '我怎樣愛你們，你們也要怎樣相愛。' },
      text: '我們也彼此相愛：回到營火邊，把村子的消息帶給大家',
      zone: { x: 320, y: 1500, r: 110 },
      spawn: { kinds: ['anxiety', 'loneliness', 'fear', 'rumor', 'apathy'], every: 0.9, max: 30 },
    },
  ],
};



// ───────── 特別關卡：往各各他的路 ─────────

const golgothaPath = [
  { x: 430, y: 760 }, // 0 城裡的廣場
  { x: 900, y: 760 },
  { x: 1250, y: 640 },
  { x: 1600, y: 720 },
  { x: 2000, y: 760 }, // 4 城門
  { x: 2400, y: 800 },
  { x: 2750, y: 880 },
  { x: 3170, y: 880 }, // 7 過橋
  { x: 3550, y: 780 },
  { x: 4000, y: 640 },
  { x: 4500, y: 720 },
  { x: 5000, y: 900 },
  { x: 5450, y: 840 }, // 12
  { x: 5900, y: 660 },
  { x: 6400, y: 560 },
  { x: 6880, y: 520 }, // 15 各各他
];

const golgothaObstacles: StageDef['obstacles'] = [
  // 城牆：上下兩道，右邊一道開了城門
  { kind: 'wall', x: 0, y: 110, w: 2010, h: 50 },
  { kind: 'wall', x: 0, y: 1340, w: 2010, h: 50 },
  { kind: 'wall', x: 1960, y: 160, w: 50, h: 530 },
  { kind: 'wall', x: 1960, y: 830, w: 50, h: 510 },
  { kind: 'tower', x: 1945, y: 610, w: 80, h: 80 },
  { kind: 'tower', x: 1945, y: 830, w: 80, h: 80 },
  // 城裡的房子
  { kind: 'house', x: 140, y: 300, w: 200, h: 120 },
  { kind: 'house', x: 520, y: 270, w: 190, h: 120 },
  { kind: 'house', x: 880, y: 240, w: 200, h: 120 },
  { kind: 'house', x: 1300, y: 250, w: 190, h: 120 },
  { kind: 'house', x: 1660, y: 300, w: 200, h: 120 },
  { kind: 'house', x: 150, y: 1030, w: 200, h: 120 },
  { kind: 'house', x: 560, y: 1060, w: 190, h: 120 },
  { kind: 'house', x: 980, y: 1000, w: 200, h: 120 },
  { kind: 'house', x: 1380, y: 1020, w: 190, h: 120 },
  { kind: 'house', x: 1700, y: 1060, w: 180, h: 120 },
  // 廣場的噴水池與市集
  { kind: 'fountain', x: 600, y: 920, w: 110, h: 80 },
  { kind: 'stall', x: 760, y: 540, w: 110, h: 60 },
  { kind: 'stall', x: 1060, y: 470, w: 110, h: 60 },
  { kind: 'stall', x: 1460, y: 870, w: 110, h: 60 },
  { kind: 'palm', x: 300, y: 590, w: 40, h: 40 },
  { kind: 'palm', x: 1180, y: 880, w: 40, h: 40 },
  { kind: 'palm', x: 1800, y: 520, w: 40, h: 40 },
  // 城外：攤子、麥田的籬笆、樹
  { kind: 'stall', x: 2160, y: 560, w: 110, h: 60 },
  { kind: 'fence', x: 2280, y: 1080, w: 300, h: 22 },
  { kind: 'fence', x: 2280, y: 1260, w: 300, h: 22 },
  { kind: 'tree', x: 2620, y: 520, w: 46, h: 40 },
  { kind: 'cypress', x: 2160, y: 1000, w: 40, h: 40 },
  { kind: 'rock', x: 2860, y: 600, w: 80, h: 56 },
  // 溪水：只有橋可以過
  { kind: 'water', x: 3120, y: 0, w: 90, h: 260 },
  { kind: 'water', x: 3100, y: 260, w: 100, h: 250 },
  { kind: 'water', x: 3130, y: 510, w: 90, h: 290 },
  { kind: 'water', x: 3110, y: 960, w: 100, h: 260 },
  { kind: 'water', x: 3140, y: 1220, w: 90, h: 280 },
  // 往各各他的山路
  { kind: 'rock', x: 3500, y: 1050, w: 90, h: 60 },
  { kind: 'tree', x: 3700, y: 500, w: 46, h: 40 },
  { kind: 'cypress', x: 3900, y: 900, w: 40, h: 40 },
  { kind: 'rock', x: 4200, y: 440, w: 90, h: 60 },
  { kind: 'tree', x: 4300, y: 960, w: 46, h: 40 },
  { kind: 'rock', x: 4700, y: 510, w: 90, h: 60 },
  { kind: 'tree', x: 4800, y: 1160, w: 46, h: 40 },
  { kind: 'rock', x: 5250, y: 610, w: 90, h: 60 },
  { kind: 'tree', x: 5300, y: 1100, w: 46, h: 40 },
  { kind: 'cypress', x: 5700, y: 920, w: 40, h: 40 },
  { kind: 'rock', x: 6000, y: 390, w: 80, h: 56 },
  { kind: 'rock', x: 6200, y: 820, w: 90, h: 60 },
  { kind: 'tree', x: 6620, y: 760, w: 46, h: 40 },
];

/** 路上距離 x 最近那一段的 y（產生遠處人群用） */
function pathYAt(x: number): number {
  for (let i = 1; i < golgothaPath.length; i++) {
    const a = golgothaPath[i - 1]!;
    const b = golgothaPath[i]!;
    if (x <= b.x) return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x || 1);
  }
  return golgothaPath[golgothaPath.length - 1]!.y;
}

/** 遠處的人群：沿著路的兩旁，離路三百多步，畫成火柴人。位置是固定的（每次都一樣） */
function farCrowd(): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let x = 520; x < 6900; x += 46) {
    for (const side of [-1, 1]) {
      for (const row of [0, 1]) {
        const y = pathYAt(x) + side * (300 + row * 70 + rnd() * 50);
        const px = x + (rnd() - 0.5) * 30;
        if (y < 190 || y > 1310) continue;
        if (golgothaObstacles.some((o) => px > o.x - 34 && px < o.x + o.w + 34 && y > o.y - 34 && y < o.y + o.h + 40)) continue;
        if (rnd() < 0.18) continue; // 人群有疏有密
        out.push({ x: Math.round(px), y: Math.round(y) });
      }
    }
  }
  return out;
}

const creative = (text: string) => ({ source: 'creative' as const, text });

/**
 * 特別關卡：往各各他的路。
 * 耶穌背著十字架，從城裡的廣場走出城門、過橋、上到各各他。玩家不能操控他，只能陪在他身邊：
 * 照散往他靠過去的小黑黑、替他擋下飛來的石頭、把壓在十字架上的東西清掉。
 * 身上的重擔越多，他走得越慢；太多就停下來，要清掉才會繼續走。
 * 限時：簡單 6 分鐘、困難 12 分鐘（困難的路走得更慢、也更重）。
 *
 * 經文依據：約翰福音 19:17（背著自己的十字架出來）、路加福音 23:26（古利奈人西門）、23:27（婦女們）。
 * 「小黑黑」與「飛來的石頭」是遊戲的比喻（創作內容），經文沒有記載路上有人丟石頭。
 */
export const stageGolgotha: StageDef = {
  id: 'golgotha',
  title: '特別關卡：往各各他的路',
  blurb: '陪拉比J背著十字架，從城裡走到各各他。照散攀上來的小黑黑、替他擋下石頭。',
  width: 7400,
  height: 1500,
  start: { x: 330, y: 880 },
  obstacles: golgothaObstacles,
  traps: [],
  pickups: [
    { x: 1100, y: 820 },
    { x: 2300, y: 690 },
    { x: 2950, y: 760 },
    { x: 3800, y: 820 },
    { x: 4600, y: 620 },
    { x: 5200, y: 760 },
    { x: 5800, y: 780 },
    { x: 6300, y: 680 },
  ],
  objectives: [
    {
      kind: 'escort',
      until: 4,
      jesus: { source: 'scripture', reference: '約翰福音 19:17', text: '耶穌背著自己的十字架出來，到了一個地方，名叫「髑髏地」' },
      text: '我們也跟著他走：陪拉比J穿過城裡的街道，走出城門',
      stones: 4.6,
      grasp: 3.2,
      spawn: { kinds: ['fear', 'fear'], every: 3.2, max: 3 },
    },
    {
      kind: 'escort',
      until: 7,
      jesus: { source: 'scripture', reference: '以賽亞書 53:7', text: '他被欺壓，在受苦的時候卻不開口' },
      text: '我們也站在他身邊：站到石頭飛來的路上，替他擋下來',
      stones: 2.7,
      grasp: 3.8,
      spawn: { kinds: ['fear', 'rumor'], every: 3.4, max: 3 },
    },
    {
      kind: 'escort',
      until: 12,
      jesus: { source: 'scripture', reference: '以賽亞書 53:4', text: '他誠然擔當我們的憂患，背負我們的痛苦' },
      text: '我們也分擔他的重擔：照散攀在十字架上的小黑黑，搬開壓在上面的石頭',
      stones: 3.4,
      grasp: 2.5,
      spawn: { kinds: ['fear', 'apathy'], every: 3.6, max: 3 },
    },
    {
      kind: 'escort',
      until: 15,
      jesus: { source: 'scripture', reference: '希伯來書 12:2', text: '他因那擺在前面的喜樂，就輕看羞辱，忍受了十字架的苦難' },
      text: '我們也走到最後：陪他上到各各他',
      stones: 2.6,
      grasp: 2.6,
      spawn: { kinds: ['fear', 'fear', 'rumor', 'apathy'], every: 3, max: 4 },
    },
  ],
  escort: {
    throng: true,
    path: golgothaPath,
    walkSeconds: { easy: 240, hard: 480 },
    timeLimit: { easy: 360, hard: 720 },
    stopAt: { easy: 8, hard: 7 },
    resumeAt: 2,
    simonFrom: 2,
    crowd: [
      // 城裡
      { id: 'c-merchant', look: 'onlooker-merchant', label: '路人', x: 690, y: 620, facing: 1, line: creative('這個人……前幾天不是還有好多人拿著棕樹枝迎接他嗎？') },
      { id: 'c-elder', look: 'elder', label: '路人', x: 1010, y: 900, facing: 1, line: creative('聽說他醫好過很多人。') },
      { id: 'c-youth', look: 'onlooker-youth', label: '路人', x: 1450, y: 560, facing: 1, line: creative('他們要把他帶到哪裡去？') },
      { id: 'c-mother', look: 'onlooker-mother', label: '路人', x: 1760, y: 900, facing: -1 },
      // 城門外：跟著哭的婦女們（路加福音 23:27）
      {
        id: 'w-1',
        look: 'mourner-a',
        label: '婦女們',
        x: 2250,
        y: 650,
        facing: 1,
        line: { source: 'scripture', reference: '路加福音 23:27', text: '有許多百姓跟隨耶穌，內中有好些婦女；婦女們為他號咷痛哭。' },
      },
      { id: 'w-2', look: 'mourner-b', label: '婦女們', x: 2330, y: 640, facing: 1 },
      { id: 'w-3', look: 'mourner-a', label: '婦女們', x: 2420, y: 960, facing: -1 },
      { id: 'c-shepherd', look: 'onlooker-shepherd', label: '路人', x: 2660, y: 1010, facing: -1, line: creative('他看起來好累。') },
      // 從鄉下來的西門（路加福音 23:26）：過了橋之後，他背著十字架跟在耶穌後面
      {
        id: 'simon',
        look: 'simon',
        label: '古利奈人西門',
        x: 3360,
        y: 1010,
        facing: -1,
        line: { source: 'scripture', reference: '路加福音 23:26', text: '有一個古利奈人西門，從鄉下來；他們就抓住他，把十字架擱在他身上，叫他背著跟隨耶穌。' },
      },
      // 山路上
      { id: 'c-farmer', look: 'onlooker-shepherd', label: '路人', x: 3820, y: 560, facing: 1, line: creative('我認得他，他在聖殿裡教過人。') },
      { id: 'c-youth-2', look: 'onlooker-youth', label: '路人', x: 4420, y: 900, facing: -1 },
      { id: 'c-elder-2', look: 'elder', label: '路人', x: 4920, y: 700, facing: 1, line: creative('為甚麼是他？') },
      { id: 'c-merchant-2', look: 'onlooker-merchant', label: '路人', x: 5520, y: 1010, facing: -1 },
      { id: 'c-mother-2', look: 'onlooker-mother', label: '路人', x: 6120, y: 790, facing: -1, line: creative('他到底做了甚麼？') },
      { id: 'c-shepherd-2', look: 'onlooker-shepherd', label: '路人', x: 6520, y: 380, facing: 1 },
    ],
    far: farCrowd(),
    landmarks: [
      { key: 'temple', x: 980, y: 90 },
      { key: 'bridge', x: 3165, y: 880 },
      { key: 'hill', x: 7090, y: 470 },
    ],
  },
};

export const STAGES: Record<string, StageDef> = {
  [stageVillage.id]: stageVillage,
  [stageStorm.id]: stageStorm,
  [stageGerasa.id]: stageGerasa,
  [stageLoaves.id]: stageLoaves,
  [stageProdigal.id]: stageProdigal,
  [stageGolgotha.id]: stageGolgotha,
  // 無限巴別：不在一般關卡的順序（STAGE_ORDER）裡，標題畫面另外列出
  [stageBabel.id]: stageBabel,
  // 教學：不在關卡選單（STAGE_ORDER）裡
  [stageTutorial.id]: stageTutorial,
};

/** 關卡選單的順序 */
export const STAGE_ORDER = [stageVillage.id, stageStorm.id, stageGerasa.id, stageLoaves.id, stageProdigal.id, stageGolgotha.id] as const;
