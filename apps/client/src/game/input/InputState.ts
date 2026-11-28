// 所有操作來源（觸控搖桿、觸控按鈕、鍵盤）都寫進這裡，遊戲只讀這一份。

export type Press = 'jump' | 'interact' | 'dash' | 'burst';

class InputState {
  /** 觸控搖桿 -1～1 */
  stickX = 0;
  stickY = 0;
  /** 鍵盤方向（WASD 或方向鍵） */
  keyX = 0;
  keyY = 0;

  /** 提燈：觸控按鈕正按著／鍵盤正按著 I。方向由模擬決定（永遠照向背後），這裡不記方向 */
  padFiring = false;
  keyFiring = false;

  private pressed = new Set<Press>();

  get moveX(): number {
    return Math.abs(this.stickX) > Math.abs(this.keyX) ? this.stickX : this.keyX;
  }

  get moveY(): number {
    return Math.abs(this.stickY) > Math.abs(this.keyY) ? this.stickY : this.keyY;
  }

  get firing(): boolean {
    return this.padFiring || this.keyFiring;
  }

  /** 按下一次（「按下」事件，會被下一次讀取消耗掉） */
  press(action: Press) {
    this.pressed.add(action);
  }

  /** 讀取並清除「按下」事件 */
  consume(action: Press): boolean {
    return this.pressed.delete(action);
  }

  reset() {
    this.stickX = this.stickY = this.keyX = this.keyY = 0;
    this.padFiring = this.keyFiring = false;
    this.pressed.clear();
  }
}

export const input = new InputState();
