---
description: 將本專案推送到 GitHub repo，並以 GitHub Actions 部署前端到 GitHub Pages，完成後回報公開網址
argument-hint: "[repo 名稱 | owner/repo | https://github.com/owner/repo.git]  預設為目前資料夾名稱"
---

請把這個專案推送到 GitHub，並部署到 GitHub Pages。全程以繁體中文回報進度。參數：$ARGUMENTS

## 背景（開始前先確認理解）

- 這是 Vite + React 專案，建置輸出目錄是 `build/`（**不是** `dist/`）。
- GitHub Pages 的網址是 `https://<帳號>.github.io/<repo>/`，網站在子路徑底下，所以建置時**必須**加上 `--base=/<repo>/`，否則 JS/CSS/圖片/音效都會 404。**不要**把 `base` 寫進 `vite.config.ts`，因為 Vercel 部署要用根路徑 `/`。base 只在 GitHub Actions workflow 和本機驗證時用 CLI 參數傳入。
- 部署方式：把原始碼推到 `main` 分支，由 `.github/workflows/deploy-pages.yml` 在 GitHub 上建置，再用官方的 `actions/deploy-pages` 發佈。Pages 的來源要設成「GitHub Actions」。
- GitHub Pages **只能放靜態檔案**。`server/`、`api/` 後端在那裡不會執行：登入、註冊、存分數會失敗，只能用訪客模式玩。完整功能的線上版在 Vercel（見 `CLAUDE.md`）。完成時要提醒使用者這件事。
- **GitHub CLI 的陷阱**：這台電腦 PATH 上的 `gh` 可能是 npm 套件「gh」（Node GH，`%APPDATA%\npm\gh`），不是 GitHub CLI。判斷方式：`gh --version` 的輸出第一行要像 `gh version 2.x.x (...)`，而且包含 `github.com/cli/cli`。不符合就改用完整路徑 `"/c/Program Files/GitHub CLI/gh.exe"`（Bash）。下面用 `$GH` 代表最後確定可用的 GitHub CLI 指令。
- 互動式指令（登入、安裝）不能由你代為執行。要停下來，請使用者在提示列用 `! <指令>` 執行，完成後再重新執行 `/deploy_github_page`。
- **`!` 模式不能輸入任何回答**（Y/N、按 Enter 都不行）。所以給使用者的指令必須加上旗標，讓它不需要互動，例如 winget 要加 `--accept-source-agreements --accept-package-agreements`。
- `!` 模式的指令超過 120 秒會被自動移到背景繼續執行，這是正常的。像 `gh auth login` 要等使用者在瀏覽器授權，常常會被移到背景。請事先告訴使用者：看到「moved to the background」不用擔心，在瀏覽器完成授權後它就會結束；結束後再用 `$GH auth status` 確認。

## 步驟

### 1. 解析參數：owner 與 repo 名稱
`$ARGUMENTS` 支援以下格式，從中取出 `<OWNER>`（可能沒有）和 `<repo>`：

| 參數 | `<OWNER>` | `<repo>` |
|---|---|---|
| （空） | 無 | 目前資料夾名稱（`basename "$PWD"`） |
| `my-game` | 無 | `my-game` |
| `alice/my-game` | `alice` | `my-game` |
| `https://github.com/alice/my-game.git`（有沒有 `.git` 或結尾 `/` 都可以） | `alice` | `my-game` |

- repo 名稱只能有英數字、`-`、`_`、`.`。不合法就停下來請使用者重新指定。
- 如果有 `<OWNER>`，要在第 4 步取得登入帳號之後做比對，見第 4 步。

### 2. 檢查 Git
- `git --version` 失敗：停止，請使用者執行 `! winget install --id Git.Git -e --source winget --accept-source-agreements --accept-package-agreements`。
- `git config --global user.name` 或 `user.email` 沒有設定：停止，請使用者執行
  `! git config --global user.name "你的名字"` 與 `! git config --global user.email "你的 email"`。

### 3. 檢查 GitHub CLI
- 依「背景」的判斷方式找出真正的 GitHub CLI，設為 `$GH`。
- 找不到：停止，請使用者執行
  `! winget install --id GitHub.cli -e --source winget --accept-source-agreements --accept-package-agreements`
  - 這些旗標都不能省：少了它們，winget 會詢問要不要同意 msstore 來源的條款，而 `!` 模式無法回答，會出現錯誤 `0x8a150042 : 讀取輸入提示時發生錯誤`。
  - 安裝後目前的終端機 PATH 不會更新，所以之後一律用完整路徑 `"/c/Program Files/GitHub CLI/gh.exe"`。

### 4. 檢查 GitHub 登入與權限
- 執行 `$GH auth status`。
- 未登入：停止，請使用者執行
  `! "C:\Program Files\GitHub CLI\gh.exe" auth login --web --git-protocol https --scopes workflow`
  （如果 PATH 上的 `gh` 就是 GitHub CLI，可以寫成 `! gh auth login ...`）
  同時提醒使用者：
  - 終端機會顯示一組 8 碼的一次性代碼，並自動複製到剪貼簿。到 https://github.com/login/device 貼上代碼並授權。
  - 指令可能會被移到背景執行，這是正常的，授權完就會結束。
- 已登入但 `Token scopes` 裡沒有 `workflow`（推送 `.github/workflows/` 需要它）：停止，請使用者執行 `! <gh 路徑> auth refresh --scopes workflow`。
- 通過後執行 `$GH auth setup-git`，讓 `git push` 使用 GitHub CLI 的憑證。
- 用 `$GH api user --jq .login` 取得登入帳號名稱。
- 決定 `<USER>`（repo 的擁有者）：
  - 第 1 步沒有 `<OWNER>`：`<USER>` 就是登入帳號。
  - 有 `<OWNER>`，而且和登入帳號相同（不分大小寫）：`<USER>` = `<OWNER>`。
  - 有 `<OWNER>`，但和登入帳號不同：可能是組織，或使用者登入了錯的帳號。
    - 用 `$GH api repos/<OWNER>/<repo> --jq .permissions.push` 確認登入帳號有推送權限。是 `true` 就沿用 `<USER>` = `<OWNER>`。
    - 否則**停止**，說明目前登入的是哪個帳號，請使用者用 `! <gh 路徑> auth login ...` 換成正確的帳號，或改用自己帳號底下的 repo。

### 5. 本機建置驗證
- 執行 `MSYS_NO_PATHCONV=1 npx vite build --base=/<repo>/`。失敗就停止，回報錯誤並說明原因，不要推送。
  - **一定要加 `MSYS_NO_PATHCONV=1`**：Git Bash 會把 `/<repo>/` 這類參數自動轉成 Windows 路徑，結果變成 `/Program Files/Git/<repo>/`。如果用 PowerShell 執行就不需要。
- 確認 `build/index.html` 裡的資源路徑是以 `/<repo>/assets/` 開頭，**不能**包含 `Program Files`。
- 驗證完執行 `npm run build`，把本機的 `build/` 還原成根路徑版本（`build/` 不會被提交，只是避免之後混淆）。

### 6. 建立 GitHub Actions workflow
如果 `.github/workflows/deploy-pages.yml` 不存在，就建立以下內容：

```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - run: npx vite build --base=/${{ github.event.repository.name }}/
      - uses: actions/upload-pages-artifact@v5
        with:
          path: build

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v5
```

- 檔案**已存在**時，檢查裡面的 action 版本。比上面舊的主版本（例如 `checkout@v4`、`setup-node@v4`、`upload-pages-artifact@v3`、`deploy-pages@v4`，或 `node-version` 低於 24）就更新成上面的版本，其他自訂內容保留。舊版以 Node.js 20 為目標，GitHub 已經淘汰 Node 20，部署時會出現警告。
- 上面的版本是寫這個命令時查到的最新版本。要確認目前最新版本，可以執行 `$GH api repos/actions/<名稱>/releases/latest --jq .tag_name`。
### 7. 準備本機 Git repo 與 commit
- 不是 git repo（`git rev-parse --is-inside-work-tree` 失敗）：執行 `git init -b main`。是 git repo 但目前分支不是 `main`：停下來問使用者要不要切換或改名，不要擅自處理。
- 確認 `.gitignore` 存在，然後執行 `git add -A`。
- **安全檢查（必做）**：用 `git diff --cached --name-only` 列出要提交的檔案。只要出現以下任何一項，就**停止**並執行 `git reset` 取消暫存，再請使用者修正 `.gitignore`：
  - `.env`、`.env.local` 或其他 `.env*`（`.env.example` 除外）
  - `data/`、`*.db`
  - `.vercel/`
  - `node_modules/`
  - `build/`
- **IDE 與個人設定資料夾**也不應上傳：`.idea/`（JetBrains）、`.vscode/`、`.claude/settings.local.json`、`*.iml`、`.DS_Store`、`Thumbs.db`。這些不是機密，所以不用停止，直接處理：
  1. 把缺少的規則加到 `.gitignore`（加一行註解說明用途）
  2. 用 `git rm -r -q --cached <路徑>` 取消暫存
  3. 再執行 `git add .gitignore`
  4. 回報排除了哪些項目
  - 注意：`.claude/commands/` 是專案共用的命令，**要**提交。
- 有變更才 commit，訊息例如 `Deploy to GitHub Pages`，結尾加上對話中指定的 Co-Authored-By 署名行。沒有變更就跳過 commit。

### 8. 建立或連結 GitHub repo
- 用 `$GH repo view <USER>/<repo> --json name,visibility,isEmpty` 檢查 repo 是否已存在。
- **不存在**：
  1. 告知使用者將建立**公開** repo `<USER>/<repo>`（免費帳號的 GitHub Pages 只支援公開 repo），原始碼會公開。
  2. 執行 `$GH repo create <USER>/<repo> --public --description "Interactive Treasure Box Game"`（先不要 push）。寫成 `<USER>/<repo>` 是為了讓組織底下的 repo 也能正確建立。
- **已存在**：
  - 本機 `origin` 已指向它：直接沿用。
  - 本機 `origin` 指向**別的** repo：**停止**，列出目前的 `origin` 網址，問使用者要不要改成 `<USER>/<repo>`。不要擅自執行 `git remote set-url`。
  - 本機沒有 `origin`，而且遠端 repo 是空的（`isEmpty: true`）：可以直接使用。
  - 本機沒有 `origin`，而且遠端 repo 不是空的：**停止**，說明遠端已有內容，問使用者要換一個 repo 名稱，還是確定要推送上去。**絕不**使用 `--force`。
- 本機沒有 `origin` 就執行 `git remote add origin https://github.com/<USER>/<repo>.git`。

### 9. 啟用 GitHub Pages（來源：GitHub Actions）
- 執行 `$GH api repos/<USER>/<repo>/pages --jq .build_type`：
  - 回傳 404（尚未啟用）：執行 `$GH api -X POST repos/<USER>/<repo>/pages -f build_type=workflow`
  - 回傳值不是 `workflow`：執行 `$GH api -X PUT repos/<USER>/<repo>/pages -f build_type=workflow`
- 如果 POST 因為 repo 還是空的而失敗，就先做第 10 步推送，再回來重做這一步，之後用 `$GH workflow run deploy-pages.yml -R <USER>/<repo>` 手動觸發部署。

### 10. 推送
- 執行 `git push -u origin main`。

### 11. 等待部署完成
- 用 `$GH run list -R <USER>/<repo> --workflow deploy-pages.yml --limit 1 --json databaseId,status` 找到最新一次執行（剛推送時可能還沒出現，稍等幾秒再查）。
- 用 `$GH run watch <id> -R <USER>/<repo> --exit-status --interval 10` 等它完成。這可能需要數分鐘，timeout 請設長一點。
- 失敗時用 `$GH run view <id> -R <USER>/<repo> --log-failed` 讀取錯誤，回報重點與建議的修正方式。
- 成功時也要看 `run watch` 輸出的 `ANNOTATIONS`。如果出現 action 版本過舊或 Node.js 淘汰之類的警告，在最後回報中列出，並建議更新第 6 步的版本。

### 12. 取得網址並驗證
- 公開網址：`$GH api repos/<USER>/<repo>/pages --jq .html_url`，通常是 `https://<USER>.github.io/<repo>/`。
- 用 `curl -s -o /dev/null -w "%{http_code}" <網址>` 確認回傳 200。剛部署完 CDN 可能要一兩分鐘才會生效，非 200 就間隔幾秒重試幾次。
- 再抓首頁 HTML 裡其中一個 `/<repo>/assets/*.js` 檔案，確認也是 200（用來確認 base 路徑正確）。

## 最後回報格式

- ✅ / ❌ 部署結果
- 📦 **GitHub repo**：`https://github.com/<USER>/<repo>`（clone 網址：`https://github.com/<USER>/<repo>.git`）
- 🌐 **公開網址（GitHub Pages）**：`https://<USER>.github.io/<repo>/`
- 這次推送的 commit 與 Actions 執行耗時
- ⚠️ 提醒：GitHub Pages 只有前端，登入、註冊、計分功能無法使用，請用訪客模式遊玩。完整功能請用 Vercel 版。
- 之後更新：只要 `git push` 到 `main`，GitHub Actions 就會自動重新部署；也可以再次執行 `/deploy_github_page`。

如果任何步驟失敗，說明失敗在哪一步、錯誤訊息的重點，以及建議的修正方式。
