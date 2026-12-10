# 红旗工作台 · HQQ Workbench

红旗工作台（英文名 HQQ Workbench）is a personal workbench: diary, study check-ins, monthly plans, monthly reviews and a calendar, plus the finance module **财智 WealthIQ**.

Naming: the product is 红旗工作台 / HQQ Workbench; packages are `@hqq/core` and `@hqq/web`; the local browser database is `hqq-workbench`. 「财智 WealthIQ」 remains the name of the finance module only.

This repo currently contains the **PC web version**. All data is stored in this computer's browser (IndexedDB) and is never uploaded.

## Directory layout

```text
packages/core/   Core logic: finance engine, repayment calendar engine, workbench data model and stats (no UI, has tests)
apps/web/        PC web version: Vite + React + TypeScript
design/          Design archive (canvas v1–v3)
preview/         Standalone HTML preview of the designs
```

Do not modify `wealthiq_local_dev_handoff_pack.zip`. It is the read-only spec and starter code, and its source has already been moved into `packages/core`.

## Common commands

Run these in PowerShell from the project root:

```powershell
npm install          # first run only
npm run dev          # dev server at http://127.0.0.1:5173
npm test             # core logic tests
npm run typecheck    # type check
npm run build        # production build to apps/web/dist
```

> On this machine, the system PATH has a stray quote (`D:\Program Files\Tailscale"`). This stops cmd from finding node inside npm scripts, so npm scripts fail with "'node' is not recognized".
> - Permanent fix: remove that quote in System Properties → Environment Variables.
> - Temporary fix: run `$env:Path = $env:Path -replace '"',''` in the current window first.

## Tech stack

- **Build:** Vite, React 19, TypeScript, React Router
- **State:** Zustand
- **Local storage:** IndexedDB via Dexie
- **Styles:** CSS variables plus CSS Modules. The variables in `apps/web/src/styles/global.css` match the design canvas one to one.
- **Tests:** Vitest. The finance formulas, calendar and workbench stats are all covered.

## Finance data entry (财智录入)

Open 财智 → 「录入我的数据」, or go to `/wealth/edit` directly. Sections:

- **Basics:** 收入与现金, 日常记账
- **Holdings and debts:** 资产, 黄金, 贷款, 信用卡/花呗
- **Recurring costs:** 保单, 年度开支, 孩子课程
- **Other:** 外币账户, 参数与备份

How it behaves:

- **Clearing demo data:** the first time, use 「清空演示，开始录入」 to remove the demo finance data. Workbench data such as the diary and plans is not affected.
- **Expenses on credit accounts:** an expense paid with a credit card or Huabei is added to that account's amount owed. Editing or deleting the expense reverses it. This logic lives in `packages/core/src/engine/financeOps.ts` and has tests.
- **Backups:** 参数与备份 exports a backup file named `hqq-backup-YYYYMMDD.json`, which contains all workbench and finance data. `.gitignore` excludes these files so personal data never gets committed. Restoring a backup overwrites the current data after you confirm.
- **Confirmations:** delete and clear actions use an inline "tap again to confirm" button, never browser pop-ups.

## Demo data

On first launch, demo data is generated relative to today's date. To start over, clear this site's data in the browser and reload.
