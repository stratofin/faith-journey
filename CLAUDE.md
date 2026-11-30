# 《信心之旅：直到晨光來臨》專案憲章

手機優先、俯視 45 度的生存闖關遊戲，一個人或最多三個人同行。規格來源：遊戲開發總規格 v3.0，加上 2026-11-15 的方向調整（`docs/ARCHITECTURE.md` 第 2 節列出和規格不同的地方，衝突時以那裡為準）。

**定位（已確認）：** 25–35 歲，**以還沒信主的朋友為主**（2026-11-29 起，原本是已信主的社青），畫面用日常說法、不用教會術語（對照表在 `docs/AUDIENCE.md`）；在家或現場用手機連線，現場可投影給沒有在玩的朋友看；溫暖點陣（像素圖，2026-11-28 起取代溫暖手繪），不是童趣風。

## 開始工作前

- 架構與現況：`docs/ARCHITECTURE.md`（第 8 節列出已完成、已知不足、未製作）
- **畫面方向**：電腦橫向、手機與平板直向（`client/src/ui/layout.ts` 依 `pointer: coarse` 判斷，寫在 `<html data-layout>`）。改版面時兩種方向都要看。
- **點陣 Survivors 改版**（分支 `pixel-survivors`）：`docs/PIXEL-SURVIVORS.md`。自動施放在 `arena/autocast.ts`，升級在 `arena/upgrades.ts`，點陣畫面在 `client/src/arena/pixel/`；像素圖由 `python3 tools/art/pixel/build.py` 產生，不要手改 `public/pixel/`。
- 寫任何劇情、對話、NPC、黑影、道具之前：`docs/CONTENT-RULES.md` 與 `docs/AUDIENCE.md`

## 指令

```bash
npm install
npm run dev            # 同時啟動伺服器（2567）與前端（5173）
npm run typecheck
npm test               # 單元測試（含自動玩家跑完整關）
npm run smoke:arena    # 生存關卡連線測試（需先啟動伺服器）
npm run smoke          # 舊版橫向合作驗證場的連線測試
npm run build
python3 tools/art/generate.py   # 重新產生美術圖檔（舊的手繪畫面）
python3 tools/art/pixel/build.py   # 重新產生像素圖（點陣畫面）
```

## 架構規則

1. **規則放 `packages/shared`**：生存關卡的模擬是 `arena/sim.ts` 的 `ArenaSim`，純邏輯、可重現。單人在手機上跑，連線在伺服器跑，是同一份。不要在場景或房間裡另外寫規則。
2. **伺服器是權威**：前端只送操作，不送結果。新增訊息先改 `protocol.ts`，伺服器收到後一定先驗證。
3. **畫面只認快照**：`ArenaScene` 與介面透過 `ArenaSource` 取得 `ArenaSnapshot`，不直接碰模擬或連線。觸控介面寫在 React，不寫在 Phaser。
4. **關卡是資料**：新增一關就是在 `arena/stages.ts` 新增一份 `StageDef`。
5. **永久資料只有個人成長**：唯一寫入口是 `GrowthService`。當局狀態（含 Ekklesia 發展）不得寫進資料庫。
6. 調整數值後跑單元測試：自動玩家要能把整關走完，倒下次數不能超過上限。

## 不可違反的內容規則

- 黑影是焦慮、內耗、孤獨、恐懼、謠言、冷漠化成的影子，**不是人**，也不畫成人；是「驅散」不是「殺死」，沒有血腥。
- 玩家是「倒下」與被「扶起」，不是死亡。道具是照亮與保護，不加武器。
- 經驗與成長來自救人、扶持、回應弟兄、完成使命，不來自驅散數。
- 不把贏和信心掛鉤；不做按鈕禱告換效果。
- Ekklesia 是一群人，不是建築；「彼此配搭」只有和別人同行才會成長。
- 原創 NPC 顯示名字或身分（例如「井邊的大哥」），不標示信仰；舊版序章仍是「基督徒」。
- 每句顯示文字都要標示來源（`scripture` 附出處，是轉述不是引文／`creative`）。
- 不得讓玩家改變經文記載的結果；主耶穌不是可操控角色。
- 世界動盪不是末日倒數；不預測主再來；不把任務完成與救恩掛鉤。
- 不使用 AI 隊友；投影旁觀只能看。
- 信仰事件出現時遊戲暫停，選項沒有對錯、不計分。

## 寫給 25–35 歲、還沒信主的玩家

- 語氣平實、口語，像同輩在說話；不說教、不賣萌、不呼召。
- 信仰藏在體驗裡；經文照和合本原文、標出處，不改寫。
- 信仰事件取材自成年人的日常。
- 經文需要時才出現。

## 程式慣例

- TypeScript strict；註解與面向玩家的文字使用繁體中文。
- 色票只用 `PALETTE`（介面）與 `tools/art/pixel/palette.py`（像素圖），描邊統一暖棕色，不用純黑；黑影用深靛紫。
- 像素圖由 `tools/art/pixel/build.py` 產生，不要手改 `public/pixel/`。舊的手繪圖稿（`tools/art/generate.py` → `public/art/*.svg`）只剩舊版序章使用，不要再往上加（`?render=paper` 已移除）。
- 新功能要附測試；回報進度時只說實際驗證過的結果，未完成的功能不得宣稱完成。
- 電腦版按鍵：WASD 移動、I 提燈（朝移動方向的反方向照出寬三角形、可掃射）、O 盾牌、P 晨光（朝前進方向放出弧形的光，可攻可守），預設值與玩家自訂的設定在 `game/input/bindings.ts`（不要在別處寫死按鍵；畫面上的按鍵提示一律用 `keyLabel(bindings.x)`）。新增道具時沿用這一排按鍵的延伸。
- 角色與技能的定義在 `packages/shared/src/arena/roles.ts`；新增或調整技能時改這裡的數值與說明文字，規則寫在 `sim.ts`（由伺服器判定），並在 `packages/shared/test/roles.test.ts` 補測試。角色不是等級，不做升級解鎖（見 CONTENT-RULES 第 8 節）。
- 網址加 `?debug` 會掛上 `window.__arena`（生存關卡）與 `window.__faith`（舊版序章），給自動化測試用。
- 舊版橫向卷軸的程式（`sim.ts`、`coop.ts`、`levels.ts`、`tutorial.ts`、`MissionRoom`、`TutorialScene`、`OnlineScene`、`net/`）仍在，但不要再往上加功能。
