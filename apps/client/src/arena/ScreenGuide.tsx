import { keyLabel, type Bindings } from '../game/input/bindings';
import { useControlMode } from '../game/input/controlMode';

/**
 * 遊戲畫面的說明圖：把畫面上每一塊在哪裡、做什麼、電腦上按哪個鍵畫出來。
 * 這是示意圖，不是真的遊戲畫面；圖上的按鍵跟著玩家的設定變，按鈕跟著操作模式（輔助／全自動）變。
 */
export function ScreenGuide({ bindings }: { bindings: Bindings }) {
  const k = (code: string) => keyLabel(code);
  const mode = useControlMode();
  const auto = mode === 'auto';
  return (
    <figure className="guide" data-testid="screen-guide" data-mode={mode}>
      <div className="guide-screen" aria-hidden>
        {/* 最上緣：光點條 */}
        <div className="g-lightbar">
          <i />
          <b>③</b>
        </div>
        {/* 左上：任務與小地圖 */}
        <div className="g-objective">
          <b>①</b> 任務
          <i />
        </div>
        <div className="g-minimap">
          <b>②</b>
          <span />
          <span />
          <span className="now" />
          <span />
        </div>
        {/* 右上：設定與離開 */}
        <div className="g-top">
          <span>⚙</span>
          <span>✕</span>
          <b>④</b>
        </div>
        {/* 中間：角色、自動照向黑影的光、地上的光點 */}
        <svg className="g-field" viewBox="0 0 200 110">
          <path d="M100 58 L162 30 L170 58 L162 86 Z" className="g-cone" />
          <circle cx="160" cy="48" r="5" className="g-shadow" />
          <circle cx="168" cy="62" r="5" className="g-shadow" />
          <circle cx="152" cy="70" r="5" className="g-shadow" />
          <rect x="60" y="40" width="4" height="4" className="g-mote" />
          <rect x="72" y="76" width="4" height="4" className="g-mote" />
          <rect x="52" y="64" width="4" height="4" className="g-mote" />
          <circle cx="100" cy="58" r="8" className="g-me" />
          <text x="120" y="24">⑦ 自動照向黑影</text>
          <text x="30" y="98" className="small">光點：走近就撿</text>
        </svg>
        {/* 左下：方向圓盤 */}
        <div className="g-disc">
          <kbd className="up">{k(bindings.up)}</kbd>
          <kbd className="left">{k(bindings.left)}</kbd>
          <kbd className="down">{k(bindings.down)}</kbd>
          <kbd className="right">{k(bindings.right)}</kbd>
          <i />
          <b>⑤</b>
        </div>
        {/* 右下：技能三 */}
        <div className="g-actions">
          <span className="burst">
            晨光{auto ? <kbd>自動</kbd> : <kbd>{k(bindings.burst)}</kbd>}
            <b>⑥</b>
          </span>
        </div>
      </div>
      <figcaption>
        <ol className="guide-legend">
          <li>
            <b>①</b> 任務：現在要做什麼，下面是體力
          </li>
          <li>
            <b>②</b> 小地圖：會閃的點是現在的任務點
          </li>
          <li>
            <b>③</b> 光點條：黑影散去會留下光點，走近就會被吸過來。集滿升一級，三選一強化這一趟的技能（全隊一起累積；不影響結算的經驗）
          </li>
          <li>
            <b>④</b> ⚙ 操作設定（可以切換輔助／全自動）、✕ 離開
          </li>
          <li>
            <b>⑤</b> 移動：<kbd>{k(bindings.up)}</kbd>
            <kbd>{k(bindings.left)}</kbd>
            <kbd>{k(bindings.down)}</kbd>
            <kbd>{k(bindings.right)}</kbd>，或用手指、滑鼠拖圓盤。這是你主要要做的事
          </li>
          <li>
            <b>⑥</b> 技能三（晨光、敲鑼、安歇……依角色不同）：
            {auto ? '全自動模式下，集滿之後在需要的時候自己放' : <>集滿後按 <kbd>{k(bindings.burst)}</kbd> 或點按鈕放出，方向會自動對準黑影最多的地方</>}
          </li>
          <li>
            <b>⑦</b> 技能一、二是自動的：光照向黑影最多的方向；快被碰到或被暗球打中時，自動衝刺閃開
          </li>
          <li>升級時電腦可以按 1、2、3 選；單人會暫停，連線不會暫停。</li>
        </ol>
      </figcaption>
    </figure>
  );
}
