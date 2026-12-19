# CLAUDE.md

Real estate underwriting web app. Headline test: average dividend yield over the hold against an 8% hurdle.

## Layout
- `frontend/` Next.js on Vercel. The whole calculation runs in the browser, so results update while typing.
  - `src/lib/deal.ts` input list (SPEC), defaults, validation, source-data flags
  - `src/lib/engine.ts` monthly cash flow, loan sizing, promote, price solver
  - `src/components/App.tsx` state, undo, save and open; `forms/` inputs; `ui/` results
  - `src/lib/im/` investment memorandum, built in the browser as PowerPoint: `content.ts` (wording and risks, all computed), `deck.ts` (slides), `map.ts` (pin, nearby places, map image), `photos.ts`
  - Photos stay in IndexedDB and saved files. Pin searches, map tiles and nearby places use OpenStreetMap's public services, which must be credited.
  - The memorandum must never state an opinion or market fact the user did not type. Empty sections are left out.
- `backend/` FastAPI on Render. Used only for the Excel export.
  - `app/uw/` Python engine (`engine.py`), input loading (`inputs.py`) and live-formula workbook (`workbook.py`)

## Rule: change both engines together
`engine.ts` and `engine.py` must give the same answer, and `workbook.py` the same again in Excel formulas. After any change run:

    cd frontend && npm test              # 300 random deals, TypeScript against Python
    cd backend && python -m pytest tests # export and API (also needs pytest, httpx)

## Run locally
    cd backend && pip install -r requirements.txt && uvicorn app.main:app --reload   # :8000
    cd frontend && npm install && npm run dev                                         # :3000

`NEXT_PUBLIC_API_URL` (Vercel) points to the backend. `ALLOWED_ORIGINS` (Render) lists the site address.

## Conventions
Monthly; month 1 is the closing month. Percentages are stored as fractions and typed as 8 for 8%.
Dividend = cash after debt service, sweep, letting costs, capex reserve, income tax and fund fee. Sale and refinancing proceeds are excluded. Before promote.

Memorandum wording: standard IM language (short topic titles, WALT, NOI, sources and uses). Never mention the hurdle in the memorandum. Avoid labels such as "The property", "The proposal", "The plan".
