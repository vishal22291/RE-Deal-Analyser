# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Real estate deal underwriting tool for Oman/GCC assets. Python FastAPI backend performs financial calculations; Next.js 16 frontend renders inputs, scorecard, and cashflow table.

## Commands

### Backend
```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload          # dev server on :8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev      # dev server on :3000
npm run build
npm run lint
```

## Architecture

```
backend/
  app/
    main.py              # FastAPI app, CORS, router registration
    schemas/deal.py      # Pydantic models: DealInput, DealResult, DealMetrics, YearlyRow
    services/
      calculator.py      # All financial math (IRR, NPV, NOI, DSCR, exit value)
      exporter.py        # Excel (openpyxl) and PDF (reportlab) generation
    routers/
      deals.py           # POST /api/deals/analyse
      export.py          # POST /api/export/excel, POST /api/export/pdf

frontend/src/
  app/page.tsx           # Single-page app — form + results side by side
  components/
    forms/DealForm.tsx   # Controlled form for all DealInput fields
    ui/Scorecard.tsx     # 12-tile metric grid
    ui/CashflowTable.tsx # Year-by-year cashflow table
  lib/
    api.ts               # fetch wrappers for backend endpoints + TypeScript types
    format.ts            # fmtOMR, fmtPct, fmtX helpers
```

## Key Design Decisions

**Calculator (`calculator.py`):** All monetary values in OMR. Cashflow array index 0 is the negative equity outlay; subsequent indices are annual levered cash flows; the final year's CF is augmented with exit proceeds minus loan balance. IRR is computed on this array via `numpy_financial.irr`.

**Debt modelling:** Interest-only period is supported. After IO years, remaining amortisation is computed via `npf.pmt`. Loan balance at exit uses `npf.fv`.

**Exit value:** `NOI_last_year × (1 + growth) / exit_cap_rate` — i.e. forward NOI capitalisation.

**NPV discount rate** is hardcoded at 10% in `calculator.py` — change `discount_rate` there to make it a user input.

**Percentage inputs** — the form (`DealForm.tsx`) stores all percentage fields at 0–100 scale (e.g. `7` for 7%). `toApiInput()` divides each by 100 before sending to the API. The backend (`calculator.py`) always receives and uses decimal fractions (e.g. `0.07`).

**Export endpoints** re-run `calculate_deal` rather than accepting a pre-computed result, so they always reflect the latest input.
