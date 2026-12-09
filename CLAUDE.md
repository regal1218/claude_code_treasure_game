# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 專案概述

「Interactive Treasure Box Game」：一個以 Vite + React 18 + TypeScript 製作的單頁尋寶小遊戲（原始碼由 Figma 匯出產生）。畫面上有 3 個寶箱，其中一個隨機藏有寶藏：開到寶藏 +$100、開到骷髏 -$50；找到寶藏或全部開完即結束遊戲。

## 常用指令

```bash
npm install      # 安裝相依套件
npm run server   # 啟動 SQLite API 後端（port 3001，node --watch）
npm run dev      # 啟動開發伺服器（port 3000，會自動開啟瀏覽器；/api 代理到 3001）
npm run build    # 正式建置，輸出到 build/（不是 dist/）
```

開發時 `server` 與 `dev` 兩個都要跑；只跑 `dev` 時登入/註冊會顯示「無法連線到伺服器」，但訪客模式仍可玩。

本專案**沒有**設定 lint、測試框架，也沒有 `tsconfig.json`（Vite 以 SWC 轉譯 TS，不做型別檢查）。驗證方式：
- 前端：`npm run build` 能成功，並在瀏覽器實際操作遊戲。
- 後端：可用 `PORT=<其他port> node server/index.mjs` 另起一個實例，以 curl 打 `/api/*` 測試（注意它與正式實例共用同一個 `data/game.db`，測完要清掉測試資料）。
- 查看資料庫內容（唯讀）：
  ```bash
  node -e "const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync('data/game.db',{readOnly:true});console.table(db.prepare('SELECT * FROM scores').all())"
  ```

## 架構重點

- **所有遊戲邏輯都在 `src/App.tsx`**：單一元件，以 `useState` 管理 `boxes`（`{ id, isOpen, hasTreasure }[]`）、`score`、`gameEnded`。`initializeGame()` 隨機決定寶藏位置，`openBox()` 計分並判斷結束條件。入口為 `src/main.tsx`。
- **帳號與分數（前端）**：`App.tsx` 的 `player` state 為 `null`（顯示 `src/components/AuthScreen.tsx` 登入/註冊畫面）、`{ kind: 'guest' }` 或 `{ kind: 'user', username }`。mount 時 `fetchMe()` 用 localStorage 的 token 還原登入。分數儲存寫在監看 `gameEnded` 的 `useEffect` 裡，以 `savedThisGame` ref 確保每局只存一次（`initializeGame()` 會重設它）；訪客完全不呼叫 API。所有 fetch 都經過 `src/api.ts`（token 以 `Authorization: Bearer` 傳送；只有 401 才會清掉 token）。
- **後端**：Express 5 app 在 `server/app.mjs`（export default，不 listen），資料庫用 `@libsql/client`（全部非同步、參數化查詢）。`server/index.mjs` 只負責本機 `listen`；`api/index.mjs` 把同一個 app 當 Vercel Function，`vercel.json` 的 rewrite 把 `/api/*` 都導給它。端點：`POST /api/signup`、`/api/signin`、`/api/signout`，`GET /api/me`，`POST`/`GET /api/scores`。Vite 以 `server.proxy` 把 `/api` 轉到 `localhost:3001`。
  - **資料庫選擇**：有 `TURSO_DATABASE_URL`（+ `TURSO_AUTH_TOKEN`）時連 Turso 雲端 SQLite；沒有時用本機 `data/game.db`（已 gitignore）；在 Vercel 上沒設會直接報錯（Vercel 檔案系統唯讀）。`npm run server` 不會讀 `.env.local`，所以本機預設用本機檔案；要連 Turso 用 `node --env-file=.env.local server/index.mjs`（**注意：Turso 只有一個資料庫，Production/Preview/Development 共用，等同正式資料**）。
  - 啟動時（每個冷啟動）自動 `CREATE TABLE IF NOT EXISTS` 建 `users`/`sessions`/`scores`。密碼以 `scrypt` + salt 雜湊，`played_at` 等時間為 UTC。分數由前端送出、後端只檢查為 -100～100 的整數。
- **部署**：Vercel（`/deploy_vercel`），正式網址 https://claudecodetreasuregame-initial-eight-xi.vercel.app 。Turso 由 Vercel Marketplace 整合佈建（資源名 `database-aquamarine-flower`），環境變數已設在 Vercel 專案，`vercel env pull` 會寫到 `.env.local`（已 gitignore）。GitHub Pages 只能放前端。
- **動畫**：使用 `motion/react`（Framer Motion 的新套件名）處理寶箱翻轉、hover/tap 縮放與結果淡入。
- **靜態資源**：圖片在 `src/assets/`（關閉/寶藏/骷髏寶箱、`key.png` 游標圖示），音效在 `src/audios/`（`chest_open.mp3`、`chest_open_with_evil_laugh.mp3`），皆以 ES import 方式引入由 Vite 處理。`src/results/` 存放的是參考截圖，並非程式使用的資源。素材來源記錄於 `Attributions.md`。
- **UI 元件**：`src/components/ui/` 是 shadcn/ui 風格的 Radix 元件庫（目前用到 `button`、`input`、`label`），`utils.ts` 提供 `cn()`（clsx + tailwind-merge）。這些是產生出來的樣板，除非必要不需修改。
- **Vite alias**：`vite.config.ts` 中有大量 `套件名@版本` → `套件名` 的別名（Figma 匯出產物的 import 寫法），以及 `@` → `./src`。

## 樣式注意事項（重要）

- `src/index.css` 是**預先編譯好的 Tailwind v4 輸出檔**（約 4,700 行），專案**沒有安裝 Tailwind 本身**，也沒有 PostCSS/Tailwind 設定。因此在 JSX 中新增 `index.css` 裡不存在的 Tailwind class **不會產生任何樣式**。新增樣式時請先搜尋 `index.css` 確認該 class 存在，否則改用 inline style 或在 CSS 中手寫規則（例如 `mt-6`、`mt-8`、`mb-3` 就不存在）。含特殊字元的 class 在 CSS 中是跳脫形式，搜尋時要用 `bg-amber-200\/80`、`hover\:bg-amber-700`。
- `src/styles/globals.css` 是設計 token / 主題變數的原始檔，目前**沒有被任何檔案 import**。

## 其他

- `src/guidelines/Guidelines.md` 只是 Figma 的空白範本，沒有實際規範。
- `README.md` 是 Claude Code 課程的操作練習步驟（加入音效、key 游標、勝負結果顯示、SQLite 登入與計分、Vercel / GitHub Pages 部署指令等），可作為接下來可能任務的參考。
