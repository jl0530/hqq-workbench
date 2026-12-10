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

## Demo data

On first launch, demo data is generated relative to today's date. To start over, clear this site's data in the browser and reload.
