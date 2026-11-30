// 《信仰的起點》教學步驟（規格 07）。
// 每個步驟都有「可驗證的操作完成條件」：只有遊戲內真的發生對應事件才會過關，
// 不能靠閱讀文字或按「下一步」跳過。

export type TutorialEvent =
  | { type: 'reachedX'; x: number }
  | { type: 'jumpedOver'; obstacleId: string }
  | { type: 'dialogFinished'; npcRef: string }
  | { type: 'investigated'; ref: string }
  | { type: 'pickedUp'; ref: string }
  | { type: 'delivered'; ref: string }
  | { type: 'coopSolved'; gateId: string }
  | { type: 'objectiveViewed' }
  | { type: 'resourceSpent'; resource: string }
  | { type: 'choiceMade'; eventId: string }
  | { type: 'skillPanelUsed' }
  | { type: 'resetRuleConfirmed' }
  | { type: 'ekklesiaIntroFinished' };

export interface TutorialStep {
  id: string;
  /** 教的是什麼 */
  teaches: string;
  /** 顯示給玩家的目標 */
  objective: string;
  /** 完成條件 */
  isDone: (e: TutorialEvent) => boolean;
  /** 目前原型是否已經做出可操作的內容。false 的步驟只有定義，尚未實作。 */
  implemented: boolean;
}

export const TUTORIAL_VERSION = 1;

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'move',
    teaches: '移動',
    objective: '用左側搖桿向右走到路標',
    isDone: (e) => e.type === 'reachedX' && e.x >= 400,
    implemented: true,
  },
  {
    id: 'jump',
    teaches: '跳躍',
    objective: '按「跳」越過石階',
    isDone: (e) => e.type === 'jumpedOver' && e.obstacleId === 'stone-step',
    implemented: true,
  },
  {
    id: 'talk',
    teaches: '對話',
    objective: '靠近「基督徒」，按「互動」聽完他的話',
    isDone: (e) => e.type === 'dialogFinished' && e.npcRef === 'christian-tutorial-01',
    implemented: true,
  },
  {
    id: 'investigate',
    teaches: '調查',
    objective: '調查佈告欄，找出誰需要幫助',
    isDone: (e) => e.type === 'investigated' && e.ref === 'clue-bread',
    implemented: true,
  },
  {
    id: 'pickup',
    teaches: '拾取',
    objective: '拿起井邊的麵包籃',
    isDone: (e) => e.type === 'pickedUp' && e.ref === 'item-bread-basket',
    implemented: true,
  },
  {
    id: 'carry',
    teaches: '搬運與服事',
    objective: '把麵包籃送到需要的人手上',
    isDone: (e) => e.type === 'delivered' && e.ref === 'christian-tutorial-02',
    implemented: true,
  },
  {
    id: 'coop',
    teaches: '合作',
    objective: '站上一塊踏板，和兩位模擬夥伴一起撐住，橋閘才會開',
    isDone: (e) => e.type === 'coopSolved',
    implemented: true,
  },
  {
    id: 'objective',
    teaches: '任務目標',
    objective: '點上方的「任務」，確認這一趟要做什麼',
    isDone: (e) => e.type === 'objectiveViewed',
    implemented: true,
  },
  {
    id: 'resource',
    teaches: '資源消耗',
    objective: '前面有人需要幫助。決定要不要分出一份物資',
    isDone: (e) => e.type === 'resourceSpent' && e.resource === 'bread',
    implemented: true,
  },
  {
    id: 'choice',
    teaches: '信仰事件選擇',
    objective: '有位弟兄看起來很累。過去和他聊聊',
    isDone: (e) => e.type === 'choiceMade',
    implemented: true,
  },
  {
    id: 'growth',
    teaches: '個人成長',
    objective: '點右下的「技能」，看看八項生命特質',
    isDone: (e) => e.type === 'skillPanelUsed',
    implemented: true,
  },
  {
    id: 'reset',
    teaches: '每局重置規則',
    objective: '走到樹下的聚集點，和等你的人說話',
    isDone: (e) => e.type === 'resetRuleConfirmed',
    implemented: true,
  },
  {
    id: 'ekklesia',
    teaches: '認識 Ekklesia',
    objective: '聽他說完：Ekklesia 是什麼',
    isDone: (e) => e.type === 'ekklesiaIntroFinished',
    implemented: true,
  },
];

/** 追蹤教學進度。事件只會讓「目前這一步」過關，不能跳步。 */
export class TutorialTracker {
  private index = 0;

  constructor(private readonly steps: readonly TutorialStep[] = TUTORIAL_STEPS) {}

  get current(): TutorialStep | undefined {
    return this.steps[this.index];
  }

  get stepIndex(): number {
    return this.index;
  }

  get total(): number {
    return this.steps.length;
  }

  get completed(): boolean {
    return this.index >= this.steps.length;
  }

  /** 回傳這個事件是否讓教學前進了一步 */
  feed(e: TutorialEvent): boolean {
    const step = this.current;
    if (!step || !step.isDone(e)) return false;
    this.index += 1;
    return true;
  }
}
