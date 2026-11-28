# 點陣 Survivors 改版（分支 `pixel-survivors`）

2026-11-28 開始。把生存關卡改成類似 Vampire Survivors／Warhammer Survivors 的點陣圖 bullet heaven 玩法，**保留目標制關卡、五個角色、聖經、信仰事件、連線與投影、所有內容守則**。這份文件記錄這個分支改了什麼；與 `ARCHITECTURE.md` 衝突時以這裡為準（合併回 `main` 後再整併）。

## 已確認的決定

| 項目 | 決定 |
| --- | --- |
| 操作 | 設定裡切換：**輔助**（技能一、二自動放，技能三集滿後自己按）／**全自動**（只控制移動） |
| 關卡 | 維持目標制，「耶穌怎麼做」不變 |
| 美術 | 程式產生的像素圖（角色 32×32），暖色票 |
| 升級 | 黑影散去留下光點，全隊共享；每升一級每人三選一。只存在當局，結算的經驗與 Ekklesia 不看它 |

## 已完成並驗證

| 部分 | 程式 | 驗證 |
| --- | --- | --- |
| 自動施放與操作模式 | `shared/arena/autocast.ts`（`planAuto`、`bestDirection`、`threatOf`）；`sim.ts` 的 `autoPlanFor`、`setControlMode` | `test/autocast.test.ts` 11 項：瞄準黑影最多的方向、輔助模式晨光要自己按、全自動自己放、閃躲衝刺、切換模式、可重現、五個角色兩種模式 1 人與 3 人只控制移動走完第一章 |
| 光點與升級 | `shared/arena/upgrades.ts`（13 種升級、欄位上限、`rollOffer`）；`sim.ts` 的 `stepMotes`、`gainLight`、`pickUpgrade`、`stepSharedSkills`、`stepBolts` | `test/upgrades.test.ts` 6 項：掉落與撿取、單人暫停、不合法的選擇被忽略、連線全隊共享不暫停、**結算不受影響**、欄位上限、三個共用技能 |
| 大量黑影 | `sim.ts` 的 `HORDE`（上限簡單 180、困難 300，多人最多 360；時間越久越密；到上限時收回最遠的）、`separateShadows`；`grid.ts` 空間網格 | 300 隻黑影、3 人時每一步約 0.9 ms |
| 精簡快照 | `shared/arena/snapshotCodec.ts`（黑影、光點、暗球、尋路的光改成整數陣列） | `test/codec.test.ts`：來回一致；300 隻黑影時 22 KB → 6.5 KB |
| 伺服器 | `ArenaRoom`：送精簡快照、`mode`、`upgrade` 訊息（都先驗證） | `npm run smoke:arena` 全部通過（含操作模式、升級） |
| 點陣畫面 | `client/arena/pixel/PixelArenaScene.ts`；`createGame` 預設用它，網址加 `?render=paper` 切回舊畫面 | 瀏覽器實測：第一章（電腦 1280×720、1440×900）、特別關卡（手機橫拿 844×390）都畫得出來、沒有錯誤；升級卡出現、按 1 選擇後繼續 |
| 像素美術 | `tools/art/pixel/`（`palette.py`、`canvas.py`、`chars.py`、`world.py`、`build.py`）→ `public/pixel/*.png`、`arena/pixel/manifest.ts`；總覽圖 `tools/art/pixel/preview/overview.png` | 60 張圖 |
| 介面 | `ModeSwitch`（設定面板最上面）、`LevelUpCard`（單人置中、連線放下方；電腦按 1 2 3）、`LoadoutRow`、畫面最上緣的光點條；輔助模式只剩晨光按鈕，全自動只顯示集氣 | 型別檢查、建置通過 |

指令：`python3 tools/art/pixel/build.py` 重新產生像素圖（不要手改輸出的 PNG 與 manifest）。

## 規則上的細節

- 自動瞄準：360 度切成 16 個方向，算光裡有幾隻黑影（近的分數高），平手偏向上一次的方向。取代「提燈照向移動的反方向」。
- 衝刺類技能只在 0.4 秒內會被碰到或被暗球打中時才放，落點在荊棘、落石區、地圖邊緣就不放。
- 手動模式（`manual`）還在模擬裡，只給舊測試與舊的自動玩家用；介面不提供。
- 升級的名稱避開八項生命特質的名稱。角色本身不會升級成別的角色（CONTENT-RULES 第 8 節）。
- 光點掉落只來自被光照散的黑影；恐懼撲到人身上自己散掉不算。

## 還沒做／已知的不足

- **節奏還沒調**：第一章自動玩家 1 分半就走完，同時在場的黑影只有十幾到三十幾隻、升到 4～9 級。要有 Survivors 的感覺，需要把關卡擴大到約 15 分鐘、各目標的 `spawn.max` 提高。黑影上限 300 的效能已經準備好。
- 吸取範圍（70）偏小：連線測試三人驅散了上千個黑影，但只升到第 7 級，很多光點留在地上。
- 光效（三角形、圈）仍是平滑的向量圖形，還沒有做像素化的網點邊緣。
- 標題畫面的「操作說明」圖（`ScreenGuide`）還是舊的手動操作說明。
- 每個角色男、女兩種外型、技能進化：還沒做。
- 沒有在真實手機上試過；瀏覽器實測用的是軟體繪圖，看不出真實的畫面更新率。
- 美術定位從「溫暖手繪」改為「溫暖點陣」，`AUDIENCE.md` 尚未改。
