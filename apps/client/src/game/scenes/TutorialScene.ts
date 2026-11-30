// 序章《信仰的起點》—— 可實際操作的教學原型。
// 位置由共用模擬（@faith/shared 的 stepBody）決定，Phaser 只負責畫面與鏡頭。

import Phaser from 'phaser';
import {
  BODY_H,
  BODY_W,
  PALETTE,
  PHYSICS,
  TUTORIAL_GATE_ID,
  TUTORIAL_STARTING_BREAD,
  TUTORIAL_STEPS,
  TUTORIAL_VERSION,
  TutorialTracker,
  bodyRect,
  createBody,
  createGateRuntime,
  stepBody,
  stepCoopGate,
  tutorialChoiceEvents,
  tutorialChristians,
  tutorialClues,
  tutorialLevel,
  type BodyState,
  type ChoiceEvent,
  type CoopGateRuntime,
  type InteractableDef,
  type Rect,
  type SourcedText,
  type TutorialEvent,
} from '@faith/shared';
import { bus, type PanelPayload } from '../../bridge/EventBus';
import { markTutorialCompleted } from '../../profile/localProgress';
import { input } from '../input/InputState';
import {
  VIEW_H,
  VIEW_TOP,
  addProp,
  createGateView,
  createNpc,
  createPlayer,
  drawGround,
  drawMorningBackdrop,
  flashMood,
  label,
  poseCharacter,
  preloadArt,
  setFace,
  setTalking,
  type NpcLook,
} from '../render/paper';
import { t } from '../../i18n';

const FIXED_DT = 1 / 60;
const INTERACT_RANGE = 90;

/** 每個互動物要到第幾個教學步驟才開放（避免跳過前面的步驟） */
const UNLOCK_AT_STEP: Record<string, number> = {
  'npc-welcome': 2,
  board: 3,
  bread: 4,
  'npc-need': 5,
  'npc-traveler': 8,
  'npc-weary': 9,
  'npc-host': 11,
};

const STEP_COOP = 6;
const gateDef = tutorialLevel.coopGates.find((g) => g.id === TUTORIAL_GATE_ID)!;

export class TutorialScene extends Phaser.Scene {
  private body!: BodyState;
  private player!: Phaser.GameObjects.Container;
  private basket!: Phaser.GameObjects.Image;
  private npcs = new Map<string, Phaser.GameObjects.Container>();
  private backdrop!: ReturnType<typeof drawMorningBackdrop>;
  private lastX = 0;
  private prompt!: Phaser.GameObjects.Text;
  private tracker = new TutorialTracker();
  private accumulator = 0;
  /** 已按下但還沒被模擬消耗的跳躍（高更新率螢幕上，一幀不一定會跑到模擬步） */
  private pendingJump = false;
  private carrying: string | null = null;
  private dialogOpen: string | null = null;
  /** 對話或面板關閉後要接著做的事 */
  private afterDialog: ((result?: string) => void) | null = null;
  // 合作段落：兩位模擬夥伴與橋閘
  private partners: { body: BodyState; view: Phaser.GameObjects.Container }[] = [];
  private gate!: CoopGateRuntime;
  private gateView!: ReturnType<typeof createGateView>;
  private bread = TUTORIAL_STARTING_BREAD;
  private supplyShared = false;
  private faithEventDone = false;
  private keys!: Record<'left' | 'right' | 'a' | 'd' | 'up' | 'w' | 'space' | 'e', Phaser.Input.Keyboard.Key>;
  private unsubscribe: Array<() => void> = [];

  constructor() {
    super('tutorial');
  }

  preload() {
    preloadArt(this);
  }

  create() {
    const level = tutorialLevel;
    this.npcs.clear();
    this.tracker = new TutorialTracker();
    this.carrying = null;
    this.dialogOpen = null;
    this.afterDialog = null;
    this.bread = TUTORIAL_STARTING_BREAD;
    this.supplyShared = false;
    this.faithEventDone = false;
    this.gate = createGateRuntime(gateDef);
    this.cameras.main.setBackgroundColor(PALETTE.sky);

    this.backdrop = drawMorningBackdrop(this, level.width);
    this.drawWorld();

    const spawn = level.spawns[0]!;
    this.body = createBody(spawn.x, spawn.y);
    this.player = createPlayer(this, 'p1').setDepth(10);
    this.lastX = spawn.x;

    // 兩位模擬夥伴：只在教學出現，並且明確標示（正式遊戲是三位真實玩家）
    this.partners = (['p2', 'p3'] as const).map((look, i) => {
      const s = level.spawns[i + 1]!;
      const view = createPlayer(this, look).setDepth(9);
      view.add(label(this, BODY_W / 2, 4, t('模擬夥伴'), 10));
      return { body: createBody(s.x, s.y), view };
    });
    this.gateView = createGateView(this, gateDef);

    this.prompt = label(this, 0, 0, '', 12).setDepth(20).setVisible(false);
    this.prompt.setBackgroundColor('#f5d58a');

    // 鏡頭：跟隨玩家，固定顯示 VIEW_H 高的世界
    const cam = this.cameras.main;
    cam.setBounds(0, VIEW_TOP, level.width, VIEW_H);
    cam.startFollow(this.player, true, 0.12, 0.12, -BODY_W / 2, 0);
    cam.setRoundPixels(false);
    this.fitCamera();
    this.scale.on('resize', this.fitCamera, this);

    const kb = this.input.keyboard!;
    this.keys = {
      left: kb.addKey('LEFT'),
      right: kb.addKey('RIGHT'),
      a: kb.addKey('A'),
      d: kb.addKey('D'),
      up: kb.addKey('UP'),
      w: kb.addKey('W'),
      space: kb.addKey('SPACE'),
      e: kb.addKey('E'),
    };

    this.unsubscribe.push(
      bus.on('dialog:closed', ({ id }) => this.onModalClosed(id)),
      bus.on('panel:closed', ({ id, result }) => this.onModalClosed(id, result)),
      bus.on('panel:request', ({ kind }) => this.onPanelRequest(kind)),
    );
    this.events.once('shutdown', () => {
      this.unsubscribe.forEach((off) => off());
      this.unsubscribe = [];
      this.scale.off('resize', this.fitCamera, this);
    });

    // 自動化測試用：網址加上 ?debug 才會掛上，只提供唯讀的狀態
    if (new URLSearchParams(location.search).has('debug')) {
      const scene = this;
      (window as unknown as { __faith?: object }).__faith = {
        get x() {
          return scene.body.x;
        },
        get step() {
          return scene.tracker.current?.id ?? 'done';
        },
        get gateOpen() {
          return scene.gate.open;
        },
      };
    }

    this.emitHud();
    bus.emit('hud:supplies', { bread: this.bread });
    bus.emit('hud:carrying', { item: null });
  }

  private fitCamera() {
    this.cameras.main.setZoom(this.scale.height / VIEW_H);
  }

  // ───────── 繪製 ─────────

  private drawWorld() {
    const level = tutorialLevel;
    const gy = level.groundY;
    drawGround(this, level.width, gy);

    // 石階（圖檔大小剛好等於碰撞範圍）
    const step = level.solids[1]!;
    addProp(this, 'stone', step.x + step.w / 2, gy).setDepth(1);

    // 路標（移動步驟的目標）
    addProp(this, 'signpost', 410, gy).setDepth(1);

    for (const it of level.interactables) this.drawInteractable(it);

    // Ekklesia 聚集點：樹下的坐墊與提燈 —— 是人聚集的地方，不是一棟建築
    const ex = 3700;
    addProp(this, 'tree', ex, gy).setDepth(1);
    for (const dx of [-150, -60, 70]) addProp(this, 'cushion', ex + dx, gy).setDepth(2);
    label(this, ex + 128, gy - 26, t('Ekklesia 聚集點'), 12).setDepth(3);
  }

  private drawInteractable(it: InteractableDef) {
    const gy = tutorialLevel.groundY;
    const NPC_LOOK: Partial<Record<string, NpcLook>> = {
      'npc-welcome': 'welcome',
      'npc-need': 'elder',
      'npc-traveler': 'traveler',
      'npc-weary': 'weary',
      'npc-host': 'host',
    };
    const look = NPC_LOOK[it.id];
    if (look) {
      const npc = createNpc(this, look).setPosition(it.x - BODY_W / 2, gy - BODY_H).setDepth(5);
      npc.setData('facing', -1);
      this.npcs.set(it.id, npc);
      label(this, it.x, gy - BODY_H + 2, t('基督徒'), 11).setDepth(6).setBackgroundColor('#c7b5de');
    } else if (it.kind === 'investigate') {
      addProp(this, 'board', it.x, gy).setDepth(1);
    } else if (it.kind === 'pickup') {
      addProp(this, 'well', it.x - 86, gy).setDepth(1);
      // 麵包籃：拿起後由角色捧在身前
      this.basket = addProp(this, 'basket', it.x, gy).setDepth(11);
    }
  }

  // ───────── 每幀更新 ─────────

  update(_time: number, deltaMs: number) {
    const k = this.keys;
    input.keyX = (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0);
    if (Phaser.Input.Keyboard.JustDown(k.space) || Phaser.Input.Keyboard.JustDown(k.up) || Phaser.Input.Keyboard.JustDown(k.w)) {
      input.press('jump');
    }
    if (Phaser.Input.Keyboard.JustDown(k.e)) input.press('interact');

    const wantInteract = input.consume('interact');
    const pressedJump = input.consume('jump');
    // 這一幀開始時是否在對話中：用來避免「關閉對話的那一下」同時又觸發新的互動
    const wasInDialog = this.dialogOpen !== null;

    if (this.dialogOpen) {
      // 對話中：角色停下，互動鍵用來翻頁
      if (wantInteract || pressedJump) bus.emit('dialog:advance');
      this.pendingJump = false;
    } else if (pressedJump) {
      this.pendingJump = true;
    }

    // 固定時間步，確保和伺服器模擬一致
    this.accumulator = Math.min(this.accumulator + deltaMs / 1000, 0.1);
    while (this.accumulator >= FIXED_DT) {
      const solids = this.solids();
      stepBody(
        this.body,
        { moveX: this.dialogOpen ? 0 : input.moveX, jump: this.pendingJump },
        solids,
        FIXED_DT,
        { worldWidth: tutorialLevel.width, speedFactor: this.carrying ? PHYSICS.carryFactor : 1 },
      );
      this.stepCoop(solids, FIXED_DT);
      this.pendingJump = false;
      this.accumulator -= FIXED_DT;
    }
    for (const p of this.partners) {
      const moving = Math.abs(p.body.x - p.view.x) > 0.05;
      p.view.setPosition(p.body.x, p.body.y);
      poseCharacter(p.view, { facing: p.body.facing, moving, onGround: p.body.onGround }, deltaMs);
    }
    for (const npc of this.npcs.values()) poseCharacter(npc, { facing: npc.getData('facing') as number }, deltaMs);
    this.gateView.update(this.gate.open, this.gate.held / gateDef.holdSeconds, (i) => !!this.gate.occupied[i]);

    this.player.setPosition(this.body.x, this.body.y);
    this.backdrop.update(this.cameras.main);
    const moving = Math.abs(this.body.x - this.lastX) > 0.05;
    this.lastX = this.body.x;
    poseCharacter(this.player, { facing: this.body.facing, moving, onGround: this.body.onGround, carrying: !!this.carrying }, deltaMs);
    // 捧在身前：籃子底部大約在腰的高度
    if (this.carrying) this.basket.setPosition(this.body.x + BODY_W / 2, this.body.y + BODY_H * 0.72);

    // 位置類的教學事件
    const cx = this.body.x + BODY_W / 2;
    this.feed({ type: 'reachedX', x: cx });
    const stoneStep = tutorialLevel.solids[1]!;
    if (this.body.x > stoneStep.x + stoneStep.w && this.body.onGround) {
      this.feed({ type: 'jumpedOver', obstacleId: 'stone-step' });
    }

    const target = this.dialogOpen ? undefined : this.nearestInteractable(cx);
    this.updatePrompt(target);
    if (target && wantInteract && !wasInDialog) this.interact(target);
  }

  // ───────── 合作段落 ─────────

  private solids(): Rect[] {
    return this.gate.open ? tutorialLevel.solids : [...tutorialLevel.solids, gateDef.barrier];
  }

  /**
   * 模擬夥伴會去站「玩家沒站的那兩塊」踏板，所以玩家一定要自己站上一塊，橋閘才會開。
   * 判定用的是和正式三人連線完全相同的 stepCoopGate()。
   */
  private stepCoop(solids: Rect[], dt: number) {
    const active = this.tracker.stepIndex === STEP_COOP && this.body.x > 2000;
    const me = bodyRect(this.body);
    const center = (r: Rect) => r.x + r.w / 2;
    let mine = 0;
    gateDef.plates.forEach((plate, i) => {
      if (Math.abs(center(plate) - center(me)) < Math.abs(center(gateDef.plates[mine]!) - center(me))) mine = i;
    });
    const others = gateDef.plates.filter((_, i) => i !== mine);

    this.partners.forEach((p, i) => {
      let moveX = 0;
      if (active && !this.gate.open) {
        const dx = center(others[i]!) - (p.body.x + BODY_W / 2);
        if (Math.abs(dx) > 6) moveX = Math.sign(dx);
      }
      stepBody(p.body, { moveX, jump: false }, solids, dt, { worldWidth: tutorialLevel.width });
    });

    if (this.tracker.stepIndex !== STEP_COOP || this.gate.open) return;
    stepCoopGate(gateDef, this.gate, [me, ...this.partners.map((p) => bodyRect(p.body))], dt);
    if (this.gate.open) this.feed({ type: 'coopSolved', gateId: gateDef.id });
  }

  private nearestInteractable(cx: number): InteractableDef | undefined {
    let best: InteractableDef | undefined;
    let bestDist = INTERACT_RANGE;
    for (const it of tutorialLevel.interactables) {
      if (this.tracker.stepIndex < (UNLOCK_AT_STEP[it.id] ?? 0)) continue;
      if (it.kind === 'pickup' && (this.carrying || this.tracker.stepIndex > 4)) continue;
      const d = Math.abs(it.x - cx);
      if (d < bestDist) {
        best = it;
        bestDist = d;
      }
    }
    return best;
  }

  private updatePrompt(target: InteractableDef | undefined) {
    if (!target) {
      this.prompt.setVisible(false);
      return;
    }
    const verbs: Partial<Record<InteractableDef['kind'], string>> = {
      investigate: t('調查'),
      pickup: t('拿起'),
      deliver: this.carrying ? t('送上麵包') : t('對話'),
    };
    const verb = verbs[target.kind] ?? t('對話');
    const y = target.kind === 'pickup' ? tutorialLevel.groundY - 50 : tutorialLevel.groundY - BODY_H - 18;
    this.prompt.setText(t('互動：{0}', { 0: verb })).setPosition(target.x, y).setVisible(true);
  }

  private interact(it: InteractableDef) {
    switch (it.kind) {
      case 'npc': {
        const npc = tutorialChristians[it.ref]!;
        this.openDialog(it.id, npc.displayName, npc.dialogue.greet!, () => this.feed({ type: 'dialogFinished', npcRef: it.ref }));
        break;
      }
      case 'investigate': {
        const clue = tutorialClues[it.ref]!;
        this.openDialog(it.id, t('佈告欄'), clue.lines, () => this.feed({ type: 'investigated', ref: it.ref }));
        break;
      }
      case 'pickup':
        this.carrying = it.ref;
        bus.emit('hud:carrying', { item: t('麵包籃') });
        this.feed({ type: 'pickedUp', ref: it.ref });
        break;
      case 'deliver': {
        const npc = tutorialChristians[it.ref]!;
        if (!this.carrying) {
          this.openDialog(it.id, npc.displayName, npc.dialogue.waiting!);
          break;
        }
        this.carrying = null;
        this.basket.setPosition(it.x + 50, tutorialLevel.groundY);
        bus.emit('hud:carrying', { item: null });
        this.openDialog(it.id, npc.displayName, npc.dialogue.thanks!, () => this.feed({ type: 'delivered', ref: it.ref }));
        break;
      }
      case 'supply': {
        const event = tutorialChoiceEvents[it.ref]!;
        const npc = tutorialChristians[event.npcRef]!;
        if (this.supplyShared) {
          this.openDialog(it.id, npc.displayName, npc.dialogue.shared!);
          break;
        }
        this.runChoiceEvent(it.id, event, (optionId) => {
          if (optionId !== 'share') return; // 選擇先留著：物資不變，這一步也不會完成，可以再回來
          this.supplyShared = true;
          this.bread -= 1;
          bus.emit('hud:supplies', { bread: this.bread });
          this.feed({ type: 'resourceSpent', resource: 'bread' });
        });
        break;
      }
      case 'faithEvent': {
        const event = tutorialChoiceEvents[it.ref]!;
        const npc = tutorialChristians[event.npcRef]!;
        if (this.faithEventDone) {
          this.openDialog(it.id, npc.displayName, npc.dialogue.after!);
          break;
        }
        this.runChoiceEvent(it.id, event, () => {
          this.faithEventDone = true;
          this.feed({ type: 'choiceMade', eventId: event.id });
        });
        break;
      }
      case 'gathering': {
        const npc = tutorialChristians[it.ref]!;
        const intro = () =>
          this.openDialog(it.id, npc.displayName, npc.dialogue.intro!, () => {
            this.feed({ type: 'ekklesiaIntroFinished' });
            if (this.tracker.completed) this.finish();
          });
        if (this.tracker.current?.id === 'reset') {
          this.openPanel({ id: 'reset-rule', kind: 'resetRule' }, () => {
            this.feed({ type: 'resetRuleConfirmed' });
            intro();
          });
        } else {
          intro();
        }
        break;
      }
    }
  }

  /** 事件流程：NPC 開場 → 玩家選擇 → 顯示結果 → 套用結果 */
  private runChoiceEvent(id: string, event: ChoiceEvent, apply: (optionId: string) => void) {
    const npc = tutorialChristians[event.npcRef]!;
    this.openDialog(id, npc.displayName, event.opening, () => {
      this.openPanel(
        { id: `${id}:choice`, kind: 'choice', speaker: npc.displayName, prompt: event.prompt, options: event.options.map(({ id, label }) => ({ id, label })) },
        (optionId) => {
          const option = event.options.find((o) => o.id === optionId) ?? event.options[0]!;
          const lines = event.reflection ? [...option.outcome, event.reflection] : option.outcome;
          this.openDialog(id, npc.displayName, lines, () => apply(option.id));
        },
      );
    });
  }

  private onPanelRequest(kind: 'objective' | 'skills') {
    if (this.dialogOpen) return;
    if (kind === 'objective') {
      const items = TUTORIAL_STEPS.map((s, i) => ({ text: `${s.teaches}：${s.objective}`, done: i < this.tracker.stepIndex }));
      this.openPanel({ id: 'objective', kind, items }, () => this.feed({ type: 'objectiveViewed' }));
    } else {
      this.openPanel({ id: 'skills', kind }, () => this.feed({ type: 'skillPanelUsed' }));
    }
  }

  private finish() {
    // 目前只記在這台裝置上；Phase 4 接上帳號後改由伺服器記錄（GrowthService）
    markTutorialCompleted(TUTORIAL_VERSION);
    this.openPanel({ id: 'complete', kind: 'complete' });
  }

  private openDialog(id: string, speaker: string, lines: SourcedText[], then?: () => void) {
    const npc = this.npcs.get(id);
    if (npc) setTalking(npc, true); // 說話的人嘴巴會動
    this.dialogOpen = id;
    this.afterDialog = then ?? null;
    bus.emit('dialog:open', { id, speaker, lines });
  }

  private openPanel(payload: PanelPayload, then?: (result?: string) => void) {
    this.dialogOpen = payload.id;
    this.afterDialog = then ?? null;
    bus.emit('panel:open', payload);
  }

  private onModalClosed(id: string, result?: string) {
    if (this.dialogOpen !== id) return;
    const then = this.afterDialog;
    for (const npc of this.npcs.values()) setTalking(npc, false);
    this.dialogOpen = null;
    this.afterDialog = null;
    then?.(result); // 可能會接著開下一個對話或面板
  }

  private feed(e: TutorialEvent) {
    // 只推進已經做出可操作內容的步驟；未實作的步驟不會被假裝完成
    if (!this.tracker.current?.implemented) return;
    if (!this.tracker.feed(e)) return;
    this.emitHud();
    flashMood(this.player, 'gentle', 'smile', 1400); // 完成一步，笑一下
    // 被幫助之後，對方的神情也會不一樣
    if (e.type === 'delivered') setFace(this.npcs.get('npc-need')!, 'gentle', 'smile');
    if (e.type === 'resourceSpent') setFace(this.npcs.get('npc-traveler')!, 'gentle', 'gentle');
    if (e.type === 'choiceMade') setFace(this.npcs.get('npc-weary')!, 'calm', 'calm');
    if (e.type === 'coopSolved') for (const p of this.partners) flashMood(p.view, 'gentle', 'smile', 2500);
  }

  private emitHud() {
    const step = this.tracker.current;
    bus.emit('hud:tutorial', {
      stepIndex: this.tracker.stepIndex,
      total: TUTORIAL_STEPS.length,
      teaches: step?.teaches ?? t('完成'),
      objective: step?.objective ?? '',
      reachedPrototypeEnd: !!step && !step.implemented,
      completed: this.tracker.completed,
    });
  }
}
