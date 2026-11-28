// 平台移動模擬（純函式）。
// 伺服器用它做權威模擬；前端用同一份邏輯跑單機教學，之後也可做連線預測。
// Phaser 只負責「畫」，不負責決定角色位置。

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 玩家每一幀送出的操作 */
export interface InputFrame {
  /** -1（左）～ 1（右） */
  moveX: number;
  /** 這一幀是否按下跳躍 */
  jump: boolean;
}

export interface BodyState {
  x: number; // 左上角
  y: number;
  vx: number;
  vy: number;
  onGround: boolean;
  /** 面向：-1 左、1 右 */
  facing: -1 | 1;
}

/** 角色碰撞範圍（世界單位）。角色是三頭身，圖稿身高對齊 BODY_H。 */
export const BODY_W = 44;
export const BODY_H = 110;

export const PHYSICS = {
  gravity: 1800,
  moveSpeed: 220,
  /** 起跳速度。跳躍高度約 81，比角色矮一點，剛好能越過 60 高的石階 */
  jumpSpeed: 540,
  maxFall: 900,
  /** 搬運物品時的移動速度倍率 */
  carryFactor: 0.75,
} as const;

export function createBody(x: number, y: number): BodyState {
  return { x, y, vx: 0, vy: 0, onGround: false, facing: 1 };
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function bodyRect(b: BodyState): Rect {
  return { x: b.x, y: b.y, w: BODY_W, h: BODY_H };
}

/** 把不可信的輸入整理成安全範圍（伺服器收到訊息時一定要先過這關） */
export function sanitizeInput(raw: unknown): InputFrame {
  const r = (raw ?? {}) as Partial<InputFrame>;
  const mx = typeof r.moveX === 'number' && Number.isFinite(r.moveX) ? r.moveX : 0;
  return { moveX: Math.max(-1, Math.min(1, mx)), jump: r.jump === true };
}

export interface StepOptions {
  speedFactor?: number;
  worldWidth: number;
}

/**
 * 前進一個時間步。直接修改並回傳 body。
 * solids：不可穿越的矩形（地面、平台、未開啟的閘門）。
 */
export function stepBody(
  body: BodyState,
  input: InputFrame,
  solids: readonly Rect[],
  dt: number,
  opts: StepOptions,
): BodyState {
  const speed = PHYSICS.moveSpeed * (opts.speedFactor ?? 1);
  body.vx = input.moveX * speed;
  if (input.moveX > 0.1) body.facing = 1;
  else if (input.moveX < -0.1) body.facing = -1;

  if (input.jump && body.onGround) {
    body.vy = -PHYSICS.jumpSpeed;
    body.onGround = false;
  }
  body.vy = Math.min(body.vy + PHYSICS.gravity * dt, PHYSICS.maxFall);

  // 水平移動 → 解碰撞
  body.x += body.vx * dt;
  for (const s of solids) {
    if (!overlaps(bodyRect(body), s)) continue;
    if (body.vx > 0) body.x = s.x - BODY_W;
    else if (body.vx < 0) body.x = s.x + s.w;
  }
  body.x = Math.max(0, Math.min(opts.worldWidth - BODY_W, body.x));

  // 垂直移動 → 解碰撞
  body.y += body.vy * dt;
  body.onGround = false;
  for (const s of solids) {
    if (!overlaps(bodyRect(body), s)) continue;
    if (body.vy > 0) {
      body.y = s.y - BODY_H;
      body.onGround = true;
    } else if (body.vy < 0) {
      body.y = s.y + s.h;
    }
    body.vy = 0;
  }
  return body;
}
