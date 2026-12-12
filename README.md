# 红旗旗工作台 · HQQ Workbench

红旗旗工作台（英文名 HQQ Workbench）is a personal workbench: diary, study check-ins, monthly plans, monthly reviews and a calendar, plus the finance module **红旗财智**.

Naming: the product is 红旗旗工作台 / HQQ Workbench; packages are `@hqq/core` and `@hqq/web`; the local browser database is `hqq-workbench`. 「红旗财智」 is the name of the finance module only.

This repo currently contains the **PC web version**. Workbench records are local by default. Optional cloud features send selected content to the configured provider.

## Directory layout

```text
packages/core/   Core logic: finance engine, repayment calendar engine, workbench data model and stats (no UI, has tests)
apps/web/        PC web version: Vite + React + TypeScript
design/          Design archive (canvas v1–v3)
preview/         Standalone HTML preview of the designs
```

Do not modify `wealthiq_local_dev_handoff_pack.zip`. It is the read-only spec and starter code, and its source has already been moved into `packages/core`.

## Set up on a new computer

Everything runs on the computer itself. A fresh clone needs three downloads: npm packages, the two local recognition models, and nothing else at runtime.

### Requirements

| Need | Version / size | Why |
| :--- | :--- | :--- |
| Windows 10 or 11 | — | The desktop launcher (`scripts/*.vbs`, `*.ps1`) and `tar` used by the model script. The web app itself also runs on macOS/Linux; only the launcher is Windows-only. |
| Node.js | **22.12 or newer** (22 LTS, 24 LTS or 26) | Vite 8 needs ≥ 20.19 and Vitest 5 needs ≥ 22.12. Tested on Node 26.14. |
| npm | 10 or newer (comes with Node) | Workspaces. |
| Git | any recent | Cloning. |
| Microsoft Edge or Google Chrome | current | Automatic backup to a folder, installing as an app, microphone access. Edge is what the launcher opens. |
| Disk | about 1 GB | `node_modules` plus about 200 MB of models (below). |
| Network, during setup only | — | `registry.npmjs.org`, `cdn.sheetjs.com` (SheetJS is installed from its official tarball, not npm), `www.modelscope.cn` (OCR model) and `github.com` (speech model). |

Python is **not** needed. It is only used to regenerate the icons (`apps/web/scripts/make-icons.py`).

### Steps

Run in PowerShell:

```powershell
git clone https://github.com/jl0530/hqq-workbench.git
```
```powershell
cd hqq-workbench
```
```powershell
npm install
```
```powershell
npm run models
```
```powershell
powershell -ExecutionPolicy Bypass -File scripts\create-shortcut.ps1
```

Then double-click **红旗旗工作台** on the desktop. The launcher starts the local server in the background (no console window) if it isn't already running and opens the app in its own Edge window at http://127.0.0.1:5777. `npm run dev` does the same without the launcher.

`npm run models` downloads the local recognition models into `apps/web/public/ocr/` and `apps/web/public/asr/`. Both folders are git-ignored. Every file is checked against a fixed SHA-256 hash and is rejected if it doesn't match. Running it again skips files that are already there. Each model can also be fetched on its own with `npm run ocr:models` or `npm run asr:models`.

| Model | Used by | Download | On disk | Source and license |
| :--- | :--- | ---: | ---: | :--- |
| PaddleOCR PP-OCRv5 mobile (Chinese detection + recognition, ONNX) | 红旗财智 → 上传导入: reading bill screenshots | ~21 MB | ~21 MB (the browser loads ~36 MB on first use, including the ONNX Runtime engine that ships with the app) | RapidOCR on ModelScope (converted from PaddleOCR), Apache-2.0 |
| sherpa-onnx 2.0.4 WebAssembly + X-ASR zh-en streaming, punctuation built in, int8 | 日记 → 语音输入 | ~128 MB | ~177 MB | k2-fsa/sherpa-onnx release and npm package, Apache-2.0 |

If the models are missing, everything else still works. Screenshot reading then says 「本机识别模型还没放到应用里：请在项目目录运行 npm run ocr:models，然后刷新页面」, and voice input says 「本应用里还没有放语音模型。请在项目目录运行 npm run asr:models，然后刷新页面。」

`npm install` may warn that `protobufjs` has an install script that was not run (npm 11 runs install scripts only when allowed). It comes in with `onnxruntime-web`, the script only prints a compatibility notice, and nothing in the app needs it. It is safe to ignore.

### What does not travel with the code

- **Your data.** Diary, plans, finance and so on live in the browser on each computer. Move them with 设置 → 导出备份 on the old computer and 从备份恢复 on the new one.
- **Display preferences and keys.** Theme, pet names and chat history stay in localStorage. Cloud model settings and API keys are scoped to the current tab session. Existing configurations migrate on first launch. These settings are excluded from backups.

## Local recognition and optional cloud models

Three features can read images, audio or text. Two of them work on this computer by default:

- **Bill screenshots (红旗财智 → 上传导入).** Read on this computer by the PaddleOCR model above. Excel and CSV files (`.xlsx`, `.xls`, `.xlsm`, `.xlsb`, `.ods`, `.csv`) are parsed on this computer with SheetJS. Optionally, a multimodal model can read screenshots instead (通义千问, 豆包, 智谱, OpenAI, Claude or any OpenAI-compatible API). That needs your own API key, and the image is sent to that provider.
- **Voice input (日记).** Recognized on this computer by the sherpa-onnx model above. It works offline after the first use. Optionally, a cloud transcription API can be used instead, for example 硅基流动, OpenAI or Groq. That needs your own API key, and the audio is sent to that provider.
- **心情树洞 (bottom of 日记).** A chat with a large language model, so it always needs an API key and sends the conversation to the chosen provider. It reuses the screenshot model setting, or it can have its own. Diary context requires consent on this page. Changing the provider clears the key and requires new consent. Only dates, moods, titles and body excerpts are included. The chat history stays in this browser and is not in backups.

The models are downloaded into the browser's offline cache the first time each feature is used, from this app's own address (`/ocr/`, `/asr/`), never from a third-party CDN. They are not part of the app's precache, so installing or updating the app stays small (about 1.6 MB).

## Common commands

Run these in PowerShell from the project root:

```powershell
npm install          # first run only
npm run models       # first run only: local OCR + speech models (~150 MB download)
npm run dev          # dev server at http://127.0.0.1:5777
npm test             # core and web tests
npm run test:browser # production build and headless Edge regression tests
npm run test:decade  # 120 months, 10 cards, 100,000 charges and browser restore
npm run typecheck    # type check
npm run build        # production build to apps/web/dist
```

> On this machine, the system PATH has a stray quote (`D:\Program Files\Tailscale"`). This stops cmd from finding node inside npm scripts, so npm scripts fail with "'node' is not recognized".
> - Permanent fix: remove that quote in System Properties → Environment Variables.
> - Temporary fix: run `$env:Path = $env:Path -replace '"',''` in the current window first.

## Tech stack

- **Build:** Vite, React 19, TypeScript, React Router
- **State:** Zustand
- **Local storage** uses IndexedDB via Dexie. Database version 3 tracks a shared revision for all three modules and rejects stale writes and restores. Export pending changes in a stale tab before refreshing. A reset or restore replaces the previous rollback snapshot. If a finance page is missing, the recovery view accepts a complete three-module backup and preserves the damaged records in IndexedDB. This version reads the original full finance record and stores ledgers of 1,024 or more transactions in tail-aligned pages when next saved. New writes update only changed pages and metadata in one transaction. JSON backups still contain the full ledger. Before downgrading, export a JSON backup. Older builds cannot reliably read the upgraded database.
- **Styles:** CSS variables plus CSS Modules. The variables in `apps/web/src/styles/global.css` match the design canvas one to one.
- **Tests** use Vitest and an in-memory IndexedDB for storage checks. The browser suite uses Playwright with an installed Edge browser, an isolated temporary profile and a separate loopback port. It checks backup recovery, cross-year finances, cloud settings with a dummy key and task history. For Chrome, run `$env:TEST_BROWSER='chrome'; npm run test:browser` in PowerShell.

## Install to desktop (PWA)

The app can be installed like a desktop program: own window, desktop and Start-menu icon, and it opens with no network. Installing only works on the built version, not on `npm run dev`.

```powershell
npm run build
```
```powershell
npm run preview      # http://127.0.0.1:5777 (same address as dev; stop the dev server first)
```

To install:

- **Chrome / Edge:** open http://127.0.0.1:5777 and use the sidebar's 「安装到桌面」 or the install icon in the address bar. Right-clicking the installed icon gives the shortcuts 记一笔 / 写日记 / 学习打卡.
- **iPhone Safari:** Share → 添加到主屏幕. The phone must be able to reach the server, so this needs hosting; see below.

How it behaves:

- **Offline:** all code, styles, the Nunito font (self-hosted, Latin subset) and the icons are pre-cached, so the app opens offline. Data was always local (IndexedDB).
- **Updates:** when a new build is served, a toast offers 「刷新」. Nothing reloads on its own, so a half-filled form is never lost.
- **One local address:** dev (`npm run dev`) and the built app (`npm run preview`) both use `127.0.0.1:5777`, so they share the same data and only one can run at a time. If the port is taken the server stops with an error instead of moving to another port. When the dev server starts after the built app was used, the page refreshes itself once to drop the built app's offline cache (data is not touched).
- **Data is per address:** data lives in the browser under the exact address. `localhost:5777` and `127.0.0.1:5777` count as different addresses, and data entered earlier on the old ports (`127.0.0.1:5173` dev, `127.0.0.1:4173` installed app) stays there. Use 备份 / 恢复 to move it.
- **Icons:** generated by `python apps/web/scripts/make-icons.py` (standard library only).
- **Known audit warning:** `npm audit` reports moderate issues in `glob`/`minimatch`, pulled in by `vite-plugin-pwa` → `workbox-build`. These are build-time tools that only scan this project's own files, and they are not shipped in the app.

## Child education (子女教育)

`/kids` covers a primary-school child, designed around grade 3 by default (the grade can be changed in 孩子信息). It has seven tabs:

| Tab | What it does |
| :--- | :--- |
| 今日 | Daily check-in items in 学习 / 生活 / 运动 groups. Each item earns stars, and the items can be edited. Also on this tab: today's homework (child marks it done, then the parent marks it checked), screen time against a daily limit, this week's completion rate, and a rotating parent tip. |
| 作业与错题 | Homework history day by day, plus a mistake notebook with a 「掌握了」 toggle. |
| 阅读 | Reading log with streak and a 14-day chart, a bookshelf with progress, and the grade-3 recommended reading list (统编版「快乐读书吧」 and a few more). |
| 成绩 | Test scores by subject, with average and trend. A score higher than the full mark is rejected. |
| 星星奖励 | Redeem stars for rewards. Rewards can be edited, and a redemption can be undone. |
| 成长记录 | Parent notes tagged 成长 / 老师沟通 / 需关注. |
| 家长指南 | Grade-3 guidance for parents, labelled 仅供参考. |

How the data is handled:

- Stars are recorded at the value an item had when it was checked in, so editing an item later doesn't change stars already earned.
- The data lives in the `education` IndexedDB key and is included in backups. Backups made before this feature preserve the current local education records when restored.
- 设置 → 工作台数据 clears or restores it together with the rest of the workbench.

## Settings and automatic backup (设置)

The 设置 page (`/settings`) has three parts: automatic backup, manual backup and restore, and local storage status.

Automatic backup:

- **On by default.** Until a folder is chosen, every page shows a yellow reminder.
- **Step 1, choose a folder.** Use 「选择文件夹…」; the first backup is written right away. A folder synced to cloud storage (OneDrive, 坚果云) is recommended.
- **Step 2, choose the interval.** 1–7 days, default 每天.
- **When it runs.** While the app is open, it checks every 30 minutes and whenever the window regains focus. If the app was closed when a backup fell due, it backs up the next time the app opens.
- **File names.** Automatic backups are named `hqq-backup-YYYYMMDD.json`; a second backup on the same day overwrites that day's file. Manual 「立即备份一次」 adds the time (`-HHMM`). Old files are never deleted.
- **Verification.** Each write is read back and its size compared. Failures appear under 「上次失败」 with a plain-language reason.
- **Browser support.** Needs Chrome or Edge, including the installed desktop app. Browsers only reveal the folder's name, never its full path. After a browser restart, Chrome may ask once to re-allow access, and the reminder banner offers 「去允许访问」. In other browsers the page explains this and offers manual export.
- **Where settings live.** Settings and the folder handle are stored in IndexedDB (`backupSettings`, `backupDir`).

Local storage: on startup the app asks the browser for persistent storage, so its data isn't evicted when disk space runs low. The status is shown on the page.

## Finance data entry (财智录入)

Open 财智 → 「录入我的数据」, or go to `/wealth/edit` directly. Sections:

- **Basics:** 收入与现金, 日常记账
- **Holdings and debts:** 资产, 黄金, 贷款, 信用卡/花呗
- **Recurring costs:** 保单, 年度开支, 孩子课程
- **Other:** 外币账户, 参数与备份

How it behaves:

- **Clearing demo data:** on an unchanged sample ledger, use 「清空演示，开始录入」 to remove the demo finance data. Workbench data such as the diary and plans is not affected.
- **Credit accounts** group purchases by due month. Purchases through the statement day enter that cycle. A due day at or before the statement day falls in the following month. Short months use their last day. New entries retain their computed due date. Legacy balances become opening bills, with historical expenses already included. A legacy paid flag for the opening month counts as settlement.
- **Repayments** reduce debt without creating another expense or automatically debiting cash. The credit account panel supports partial repayment and reversal of the entire month's payments. Excess after a correction offsets the oldest open bill on that card. No bank synchronization, fees or interest accrual is assumed.
- **CSV regression** runs via `npm run test:import`. Set `IMPORT_ROUNDS` to repeat it. Each fresh browser profile imports 100,000 synthetic credit purchases through the upload page and checks IDs, notes, amounts and balances after reload.
- **Decade test** uses synthetic data from 2017 through 2026, with two additional calendar months for final due dates. It checks every bill, repeats 100 single-record edits, validates the full backup and compares the three modules after a browser restore. Timings are in milliseconds. The test reports full navigation, in-page navigation and IndexedDB payment transaction timings separately. See [the performance report](PERFORMANCE.md) for methodology. Use the same TEST_BROWSER setting as the browser regression suite.
- **Backups:** see 设置 above. Backup files (`hqq-backup-*.json`) contain all workbench and finance data, and `.gitignore` excludes them so personal data never gets committed.
- **Confirmations:** delete and clear actions use an inline "tap again to confirm" button, never browser pop-ups.

## Demo data

On first launch, demo data is generated relative to today's date.

- **Workbench data** (diary, study, plans, reviews, events, child education): clear or restore it with 设置 → 工作台数据. Both actions ask you to click a second time to confirm.
- **Finance data:** clear it separately in 财智录入 → 参数与重置.

Once the workbench is cleared, you can create everything yourself:

- **Study projects and daily check-in items:** 学习打卡 → 「管理项目和打卡项」. Deleting a project also deletes its items, but past check-ins and notes are kept.
- **Habits:** 月度计划 → 习惯追踪 → 「管理」. Deleting a habit also deletes its check-ins.
