// 內容資料的型別與範例（規格 06、14）。
//
// 最重要的區分：每一段會顯示給玩家的文字都必須標明來源。
//   scripture —— 依據經文的內容，必須附經文出處。這是「轉述」，不是逐字引用；
//                若日後要顯示經文原文，需另外確認譯本與授權。
//   creative  —— 遊戲創作內容，不得當作聖經內容呈現

import { CHRISTIAN_NPC_DISPLAY_NAME } from './constants';

export type ContentSource = 'scripture' | 'creative';

export interface SourcedText {
  text: string;
  source: ContentSource;
  /** source 為 scripture 時必填，例如「使徒行傳 18:2」 */
  reference?: string;
}

/** 審核狀態：聖經 NPC 必須經過經文與歷史審核才能上線 */
export type ReviewStatus = 'draft' | 'pendingReview' | 'approved';

// ───────── A. 聖經人物 NPC 資料卡 ─────────

export interface BiblicalNpcCard {
  id: string;
  name: string;
  /** 經文出處 */
  references: string[];
  era: string;
  places: string[];
  /** 已知身分 */
  identity: string[];
  /** 已記載的事蹟（每一條都要有出處） */
  recordedDeeds: SourcedText[];
  /** 已記載的言語；若經文沒有記載此人的話，留空陣列 */
  recordedWords: SourcedText[];
  historicalBackground: string[];
  /** 玩家可以和他做什麼 */
  interactionScope: string[];
  /** 不得改寫的核心事實 */
  immutableFacts: string[];
  reviewStatus: ReviewStatus;
}

/**
 * 範例卡：亞居拉（使徒行傳 18:1–3）。
 * 狀態為 pendingReview —— 上線前仍需經文與歷史審核。
 */
export const aquilaCard: BiblicalNpcCard = {
  id: 'biblical-aquila',
  name: '亞居拉',
  references: ['使徒行傳 18:1–3', '使徒行傳 18:18', '使徒行傳 18:26', '羅馬書 16:3–5', '哥林多前書 16:19'],
  era: '第一世紀，羅馬皇帝革老丟在位期間',
  places: ['本都（出生地）', '義大利／羅馬', '哥林多', '以弗所'],
  identity: ['猶太人，生於本都', '百基拉的丈夫', '以製造帳棚為業'],
  recordedDeeds: [
    {
      text: '因革老丟命令猶太人離開羅馬，與妻子百基拉從義大利來到哥林多。',
      source: 'scripture',
      reference: '使徒行傳 18:2',
    },
    {
      text: '與保羅同業，保羅就和他們同住做工。',
      source: 'scripture',
      reference: '使徒行傳 18:3',
    },
  ],
  recordedWords: [], // 使徒行傳 18:1–11 沒有記載亞居拉說的話，不可自行補上當作經文
  historicalBackground: ['哥林多是羅馬亞該亞省的重要商業城市。'],
  interactionScope: ['觀察帳棚工坊', '閱讀經文背景說明', '協助整理工坊（創作互動，需標示）'],
  immutableFacts: ['亞居拉與百基拉是夫妻', '他們因革老丟的命令離開羅馬', '保羅在哥林多與他們同住做工'],
  reviewStatus: 'pendingReview',
};

// ───────── B. 原創當代 NPC：「基督徒」 ─────────

export interface ChristianNpc {
  /** 內部獨立 ID，不顯示給玩家 */
  id: string;
  /** 畫面上的稱呼一律為「基督徒」 */
  displayName: typeof CHRISTIAN_NPC_DISPLAY_NAME;
  personality: string;
  need: string | null;
  /** 對話全部是創作內容 */
  dialogue: Record<string, SourcedText[]>;
}

const creative = (text: string): SourcedText => ({ text, source: 'creative' });

export const tutorialChristians: Record<string, ChristianNpc> = {
  'christian-tutorial-01': {
    id: 'christian-tutorial-01',
    displayName: CHRISTIAN_NPC_DISPLAY_NAME,
    personality: '溫暖、樂於接待新朋友',
    need: null,
    dialogue: {
      greet: [
        creative('平安！歡迎你來。'),
        creative('前面的佈告欄上，寫著這幾天誰需要幫忙。'),
        creative('你去看看好嗎？我們可以一起想辦法。'),
      ],
    },
  },
  'christian-tutorial-02': {
    id: 'christian-tutorial-02',
    displayName: CHRISTIAN_NPC_DISPLAY_NAME,
    personality: '年長、話不多、懂得感謝',
    need: '這幾天下雨無法出門，家裡的糧食不夠',
    dialogue: {
      waiting: [creative('這幾天雨下個不停，我出不了門……')],
      thanks: [creative('謝謝你特地送來。'), creative('我不是一個人，真好。')],
    },
  },
};

tutorialChristians['christian-tutorial-03'] = {
  id: 'christian-tutorial-03',
  displayName: CHRISTIAN_NPC_DISPLAY_NAME,
  personality: '趕路的旅人，直接、不拐彎',
  need: '路斷了，一整天沒吃東西',
  dialogue: {
    ask: [creative('我從隔壁鎮走過來，路斷了，繞了一整天。'), creative('不好意思問一下……你們身上有吃的嗎？')],
    shared: [creative('謝謝。我本來沒抱什麼期待的。')],
    kept: [creative('沒關係，我懂，大家都不容易。')],
  },
};
tutorialChristians['christian-tutorial-04'] = {
  id: 'christian-tutorial-04',
  displayName: CHRISTIAN_NPC_DISPLAY_NAME,
  personality: '三十歲上下，工作很滿，習慣自己撐',
  need: '很久沒有參加聚集，覺得自己已經不在裡面',
  dialogue: { after: [creative('剛才謝謝你停下來。')] },
};
tutorialChristians['christian-tutorial-05'] = {
  id: 'christian-tutorial-05',
  displayName: CHRISTIAN_NPC_DISPLAY_NAME,
  personality: '聚集點的接待者，說話平實',
  need: null,
  dialogue: {
    intro: [
      creative('你到了。先坐一下吧。'),
      creative('這裡只有一棵樹、幾張坐墊和一盞燈。它不是「教會」，在這裡聚集的人才是。'),
      {
        text: '馬太福音記載，耶穌說祂要建造祂的教會；新約用 Ekklesia 這個希臘字來稱呼這群人。',
        source: 'scripture',
        reference: '馬太福音 16:18',
      },
      creative('所以 Ekklesia 不是單純的建築，而是屬基督的人彼此聚集、造就，並共同承擔使命的群體。'),
      creative('它長大的方式，也不是把房子蓋大，而是我們彼此配搭、學習真理、關心人、一起承擔。'),
      creative('接下來的路，你會和另外兩個真實的人一起走。'),
    ],
  },
};

// ───────── 物資事件與信仰事件 ─────────

export interface ChoiceOption {
  id: string;
  label: string;
  /** 選了之後發生的事。信仰事件沒有「正確答案」，所以這裡沒有分數欄位。 */
  outcome: SourcedText[];
}

export interface ChoiceEvent {
  id: string;
  npcRef: string;
  /** NPC 先說的話 */
  opening: SourcedText[];
  /** 選擇面板上的提問 */
  prompt: string;
  options: ChoiceOption[];
  /** 所有選項結束後共同顯示的一句回顧 */
  reflection?: SourcedText;
}

/** 教學：分配物資。選「分出去」才會消耗物資並完成這一步。 */
export const TUTORIAL_STARTING_BREAD = 3;

export const supplyTravelerEvent: ChoiceEvent = {
  id: 'supply-traveler',
  npcRef: 'christian-tutorial-03',
  opening: tutorialChristians['christian-tutorial-03']!.dialogue.ask!,
  prompt: '隊伍共用的麵包還有 3 份，後面的路還很長。',
  options: [
    {
      id: 'share',
      label: '分一份給他（麵包 3 → 2）',
      outcome: [
        ...tutorialChristians['christian-tutorial-03']!.dialogue.shared!,
        creative('物資少了一份。在正式的使命裡，物資是三個人共用的，怎麼分要一起決定。'),
      ],
    },
    {
      id: 'keep',
      label: '先留著，再想想',
      outcome: tutorialChristians['christian-tutorial-03']!.dialogue.kept!,
    },
  ],
};

/**
 * 教學：信仰事件。題材設定給 25–35 歲的玩家——工作、疲憊、與群體的距離。
 * 三個選項都是合理的回應，沒有對錯，也不計分。
 */
export const overtimeFaithEvent: ChoiceEvent = {
  id: 'faith-event-overtime',
  npcRef: 'christian-tutorial-04',
  opening: [
    creative('最近每天加班到十點，已經三個禮拜沒去聚會了。'),
    creative('說真的，我有點不知道自己還算不算在裡面。'),
  ],
  prompt: '你想怎麼回應他？',
  options: [
    {
      id: 'listen',
      label: '先不急著回答，坐下來聽他說完',
      outcome: [creative('他講了很久。你幾乎沒說話。'), creative('最後他說：「謝謝你沒有急著勸我。」')],
    },
    {
      id: 'invite',
      label: '告訴他大家都很想他，這禮拜一起來',
      outcome: [creative('他苦笑了一下：「我知道。」'), creative('他沒有答應，但把聚會的時間記了下來。')],
    },
    {
      id: 'meal',
      label: '問他這禮拜哪天有空，約他吃頓飯',
      outcome: [creative('他愣了一下，然後笑了。'), creative('「禮拜四可以。很久沒有人約我了。」')],
    },
  ],
  reflection: creative('這裡沒有標準答案。不同的回應，會帶來不同的關係。'),
};

export const tutorialChoiceEvents: Record<string, ChoiceEvent> = {
  [supplyTravelerEvent.id]: supplyTravelerEvent,
  [overtimeFaithEvent.id]: overtimeFaithEvent,
};

/** 「每局重置規則」面板的內容（規格 11） */
export const RESET_RULE = {
  kept: ['你的角色與外觀', '八項生命技能與經驗', '已解鎖的能力與里程碑'],
  reset: ['地圖與角色位置', '時間、體力、物資', '任務與事件', '世界動盪', 'Ekklesia 的發展狀態'],
} as const;

export interface Clue {
  id: string;
  lines: SourcedText[];
}

export const tutorialClues: Record<string, Clue> = {
  'clue-bread': {
    id: 'clue-bread',
    lines: [creative('【佈告】村尾的長者這幾天無法出門。'), creative('井邊留了一籃麵包，請順路的人幫忙送去。')],
  },
};

/** 檢查一張聖經 NPC 資料卡是否符合資料規範，回傳問題清單（空陣列表示通過）。 */
export function validateBiblicalCard(card: BiblicalNpcCard): string[] {
  const problems: string[] = [];
  if (card.references.length === 0) problems.push('缺少經文出處');
  for (const t of [...card.recordedDeeds, ...card.recordedWords]) {
    if (t.source !== 'scripture') problems.push(`「${t.text}」不是 scripture 來源，不可列為已記載內容`);
    if (!t.reference) problems.push(`「${t.text}」缺少經文出處`);
  }
  if (card.immutableFacts.length === 0) problems.push('缺少不得改寫的核心事實');
  return problems;
}
