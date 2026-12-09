---
description: 將本專案的前端建置並部署到 Vercel（正式環境），完成後回報公開網址
argument-hint: "[preview]  加上 preview 則部署為預覽版而非正式版"
---

請將這個專案部署到 Vercel，全程以繁體中文回報進度。參數：$ARGUMENTS

## 背景（部署前先確認理解）

- 這是 Vite + React 專案，建置輸出目錄是 `build/`（**不是** Vite 預設的 `dist/`），Vercel 必須知道這點。
- `server/index.mjs` 是只在本機跑的 Express + SQLite 後端，**Vercel 上不會執行它**。部署後只有前端：訪客模式可以玩，但登入/註冊/存分數會顯示「無法連線到伺服器」。部署完成時要提醒使用者這件事。
- 使用 `npx vercel` 執行 Vercel CLI，不要全域安裝。

## 步驟

1. **確認本機建置成功**：執行 `npm run build`。失敗就停止，回報錯誤並說明原因，不要部署。

2. **確認 Vercel 設定**：專案根目錄要有 `vercel.json`，且至少包含：
   ```json
   {
     "framework": "vite",
     "buildCommand": "npm run build",
     "outputDirectory": "build"
   }
   ```
   若檔案不存在就建立；若已存在但 `outputDirectory` 不是 `build`，修正它並保留其他設定。

3. **確認登入狀態**：執行 `npx --yes vercel whoami`。
   - 若未登入，**停止**並請使用者在提示列輸入 `! npx vercel login` 完成登入（這是互動式指令，不能由你代為執行），登入後再重新執行 `/deploy_vercel`。

4. **部署**：
   - 預設（正式版）：`npx --yes vercel deploy --prod --yes`
   - 若 `$ARGUMENTS` 包含 `preview`：`npx --yes vercel deploy --yes`
   - 第一次部署時 CLI 會自動建立並連結 Vercel 專案（產生 `.vercel/`，已在 `.gitignore` 中）。
   - 這個指令可能需要數分鐘，timeout 請設長一點。

5. **取得網址**：從 CLI 輸出擷取部署網址。正式版部署時，另外找出正式網域（輸出中的 `Aliased` / `Production` 那一行，通常是 `https://<專案名稱>.vercel.app`）。必要時用 `npx vercel inspect <部署網址>` 確認狀態為 `READY`。

6. **驗證**：用 `curl -s -o /dev/null -w "%{http_code}" <網址>` 確認首頁回傳 200。

## 最後回報格式

- ✅ / ❌ 部署結果
- 🌐 **公開網址**（正式網域放最前面，再列出這次部署的專屬網址）
- 部署類型（正式 / 預覽）與耗時
- ⚠️ 提醒：線上版只有前端，SQLite 登入與計分功能在 Vercel 上無法使用，請以訪客模式遊玩

若任何步驟失敗，說明失敗在哪一步、錯誤訊息重點，以及建議的修正方式。
