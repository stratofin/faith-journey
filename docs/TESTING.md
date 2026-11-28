# 測試版說明

這份文件有兩部分：前半給你（發佈的人），後半可以直接貼給測試者。

## 一、這個測試版是什麼

- **只有單人**。網頁放在 GitHub Pages，沒有連線伺服器，所以「同行（最多三人）」與投影旁觀在測試版的標題畫面不會出現。
- 內容是第一章「被雨水阻隔的村莊」，簡單與困難兩種難度，一趟大約 2～5 分鐘。
- 遊玩紀錄與成長**不會被保存**。
- 還沒有音效；美術是程式產生的向量圖稿。
- 沒有在真實手機上測過，只在電腦的瀏覽器（含手機尺寸模擬）自動測試過。**第一次請你自己先用手機開一次再發給別人。**

## 二、上傳到 GitHub 並發佈

1. 在 GitHub 建立一個新的 repository（例如 `faith-journey`），不要勾選建立 README。
   - **Public** 的 repository 可以免費使用 GitHub Pages；**Private** 需要付費方案才有 Pages。
2. 在這個資料夾裡執行（第一行把自動發佈的設定檔放到 GitHub 規定的位置；它平常收在 `tools/github/pages.yml`）：

   ```bash
   mkdir -p .github/workflows && cp tools/github/pages.yml .github/workflows/pages.yml
   git init -b main
   git add .
   git commit -m "測試版：第一章生存關卡（單人）"
   git remote add origin https://github.com/<你的帳號>/faith-journey.git
   git push -u origin main
   ```

3. 到 repository 的 **Settings → Pages**，把 **Source** 改成 **GitHub Actions**。
4. 到 **Actions** 頁面，等「發佈測試版到 GitHub Pages」跑完（約 1～2 分鐘；如果第 3 步是在推送之後才設定，按 **Run workflow** 再跑一次）。
5. 網址是 `https://<你的帳號>.github.io/faith-journey/`，把它傳給測試者。

之後每次 `git push` 到 `main` 都會自動重新發佈。發佈前會先跑單元測試，測試沒過就不會發佈。

### 另一種方式：直接上傳建置好的網頁（不用指令、不用 GitHub Actions）

1. 產生網頁檔：`VITE_BASE=./ VITE_TEST_BUILD=solo npm run build`，結果在 `apps/client/dist/`（`index.html`、`favicon.png`、`manifest.webmanifest`、`assets/`、`pixel/`、`art/`）。
2. 在 GitHub 建立一個 **Public** 的 repository，按 **uploading an existing file**，把上面那些檔案與資料夾拖進去，按 **Commit changes**。
3. **Settings → Pages**：Source 選 **Deploy from a branch**，Branch 選 **main**、資料夾選 **/ (root)**，按 **Save**。
4. 等一兩分鐘，網址是 `https://<你的帳號>.github.io/<repository 名稱>/`。

這種方式上傳的是產生出來的網頁，不是原始碼；每次改版都要重新建置、重新上傳。

- 測試版的檔名是固定的（`assets/index.js`、`assets/index.css`、`assets/phaser.js`），改版時把 `index.html`、`assets`、`art` 整個拖上去覆蓋即可，不會出現「新程式上傳了，`index.html` 卻還指向舊程式」的情況。
- 標題畫面最下面有「版本：日期 時間」（台北時間的建置時間）。上傳後用它確認線上已經是新版；GitHub Pages 可能要等幾分鐘，手機上看到舊版時可以重新整理一次。

想在自己電腦上看和測試版一樣的畫面：

```bash
npm install
VITE_BASE=./ VITE_TEST_BUILD=solo npm run build
npm run preview -w @faith/client
```

## 三、同行（連線）怎麼測

測試版網址不含連線。要測同行，目前只能在同一個 Wi-Fi 下：

```bash
npm install
npm run dev
```

然後其他人用手機開 `http://<你電腦的區域網路 IP>:5173`。把伺服器放上外網讓大家各自在家連線，還沒有做。

## 四、給測試者的說明（可以直接貼）

> 這是《信心之旅：直到晨光來臨》的早期測試版，只有一關、只能一個人玩，還沒有聲音。
>
> **怎麼玩**
>
> - 手機請**橫向**拿，用 Safari 或 Chrome 開網址。左邊搖桿移動；右邊按住「燈」放光；「盾」是衝刺；「晨光」集滿之後可以放。
> - 電腦：W A S D 移動，按住 I 提燈，O 盾牌，P 晨光。
> - **提燈的光照向你的背後**：引著黑影跑，光會照到追在後面的黑影。站著不動只照得到一個方向。
> - **晨光朝你前進的方向放出一道弧形的光**，可以打散前方的黑影，也會停一下擋住暗球。腳邊的小箭頭就是它會放出去的方向。
> - 跟著畫面上方的目標走。體力歸零會倒下，然後回到上一個安全點。
>
> **玩完想請你告訴我**
>
> 1. 用什麼裝置和瀏覽器？（例如 iPhone 15 / Safari）
> 2. 有沒有卡住不知道要做什麼的地方？在哪裡？
> 3. 「光照向背後」玩起來順不順？多久才上手？
> 4. 簡單和困難各玩一次的話：哪個太簡單、哪個太難？大概倒下幾次？
> 5. 按鈕好不好按？有沒有按不到、誤觸、畫面被擋住？
> 6. 畫面有沒有卡頓、破圖、字太小？（方便的話截圖）
> 7. 途中遇到的那位弟兄和他說的話，感覺如何？
> 8. 一趟玩了多久？會想再玩一次嗎？
