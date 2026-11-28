import { keyLabel, type Bindings } from '../game/input/bindings';

/**
 * 遊戲畫面的說明圖：把畫面上每一塊在哪裡、做什麼、電腦上按哪個鍵畫出來。
 * 這是示意圖，不是真的遊戲畫面；圖上的按鍵會跟著玩家的設定變。
 */
export function ScreenGuide({ bindings }: { bindings: Bindings }) {
  const k = (code: string) => keyLabel(code);
  return (
    <figure className="guide" data-testid="screen-guide">
      <div className="guide-screen" aria-hidden>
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
          <b>③</b>
        </div>
        {/* 中間：角色、背後的提燈光、前方的晨光 */}
        <svg className="g-field" viewBox="0 0 200 110">
          <path d="M100 58 L38 30 L30 58 L38 86 Z" className="g-cone" />
          <path d="M150 28 A46 46 0 0 1 150 88" className="g-wave" />
          <path d="M112 58 l14 0 m-5 -5 l5 5 l-5 5" className="g-head" />
          <circle cx="100" cy="58" r="8" className="g-me" />
          <text x="42" y="62">燈</text>
          <text x="166" y="62">晨光</text>
          <text x="100" y="84" className="small">前進 →</text>
        </svg>
        {/* 左下：方向圓盤 */}
        <div className="g-disc">
          <kbd className="up">{k(bindings.up)}</kbd>
          <kbd className="left">{k(bindings.left)}</kbd>
          <kbd className="down">{k(bindings.down)}</kbd>
          <kbd className="right">{k(bindings.right)}</kbd>
          <i />
          <b>④</b>
        </div>
        {/* 右下：盾、晨光、燈 */}
        <div className="g-actions">
          <span className="shield">
            盾<kbd>{k(bindings.shield)}</kbd>
            <b>⑤</b>
          </span>
          <span className="burst">
            晨光<kbd>{k(bindings.burst)}</kbd>
            <b>⑥</b>
          </span>
          <span className="lantern">
            燈<kbd>{k(bindings.lantern)}</kbd>
            <b>⑦</b>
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
            <b>③</b> ⚙ 操作設定、✕ 離開
          </li>
          <li>
            <b>④</b> 移動：<kbd>{k(bindings.up)}</kbd>
            <kbd>{k(bindings.left)}</kbd>
            <kbd>{k(bindings.down)}</kbd>
            <kbd>{k(bindings.right)}</kbd>，或用手指、滑鼠拖圓盤
          </li>
          <li>
            <b>⑤</b> 技能二 <kbd>{k(bindings.shield)}</kbd>：按一下。多半是衝刺（期間不會受傷），依角色不同
          </li>
          <li>
            <b>⑥</b> 技能三 <kbd>{k(bindings.burst)}</kbd>：集滿後才能按的大招；傳道的光朝<u>前進的方向</u>放出
          </li>
          <li>
            <b>⑦</b> 技能一 <kbd>{k(bindings.lantern)}</kbd>：按住。提燈的光照向<u>背後</u>——引著黑影跑，回頭照；村民則是推開四周的「拒絕」
          </li>
          <li>三顆按鈕上的字與效果依角色而不同，選角色的畫面有每個角色的說明。</li>
        </ol>
      </figcaption>
    </figure>
  );
}
