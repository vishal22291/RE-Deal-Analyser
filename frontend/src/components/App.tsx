"use client";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import DealForm, { type Update } from "@/components/forms/DealForm";
import RentRoll from "@/components/forms/RentRoll";
import Scorecard from "@/components/ui/Scorecard";
import { CashFlow, Debt, Overview, Sensitivity } from "@/components/ui/Results";
import { compile, exampleDeal, newDeal, readDeal, type DealFile } from "@/lib/deal";
import { run, solvePrice } from "@/lib/engine";
import { download, exportExcel, fileName } from "@/lib/api";

const KEY = "deal-analyser-v2", TABS = [["overview", "Result"], ["rent", "Rent roll and costs"], ["cash", "Cash flow"], ["debt", "Debt"], ["sens", "Sensitivity"]] as const;
const PREVIEW = process.env.NEXT_PUBLIC_PREVIEW === "1";
type Tab = (typeof TABS)[number][0] | "inputs";

function firstDeal(): DealFile { try { const s = localStorage.getItem(KEY); if (s) return readDeal(JSON.parse(s)); } catch { /* unreadable or blocked storage: start from the example */ } return exampleDeal(); }

export default function App() {
  const [deal, setDeal] = useState<DealFile>(firstDeal), [past, setPast] = useState<DealFile[]>([]), [tab, setTab] = useState<Tab>("overview"), [scen, setScen] = useState(0), [note, setNote] = useState(""), [busy, setBusy] = useState(false);
  const last = useRef(0), file = useRef<HTMLInputElement>(null);
  const change = useCallback((next: DealFile | ((d: DealFile) => DealFile), step = false) => {
    const now = Date.now(), fresh = step || now - last.current > 800; last.current = now;      // typing in one burst is one undo step
    if (fresh) setPast((p) => [...p.slice(-49), deal]);
    setDeal(next);
  }, [deal]);
  const update: Update = useCallback((f) => change(f), [change]);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(deal)); } catch { /* storage blocked: the deal still works, it just is not remembered */ } }, [deal]);

  const slow = useDeferredValue(deal), { model, errors, flags } = useMemo(() => compile(slow), [slow]);
  const result = useMemo(() => (model ? run(model, scen) : null), [model, scen]);
  const prices = useMemo(() => (model ? [solvePrice(model, "div_avg", scen), solvePrice(model, "div_min", scen)] : [null, null]), [model, scen]);

  async function excel() { setBusy(true); setNote(""); try { await exportExcel(deal); } catch (e) { setNote(e instanceof Error ? e.message : "The Excel file could not be made."); } finally { setBusy(false); } }
  async function open(f: File | undefined) { if (!f) return; try { change(readDeal(JSON.parse(await f.text())), true); setNote(""); } catch (e) { setNote(e instanceof SyntaxError ? "This file is not a saved deal." : e instanceof Error ? e.message : "The file could not be opened."); } if (file.current) file.current.value = ""; }

  return (
    <>
      <header className="top">
        <input className="title" aria-label="Deal name" value={String(deal.inputs.deal_name)} onChange={(e) => update((d) => ({ ...d, inputs: { ...d.inputs, deal_name: e.target.value }, confirmed: d.confirmed.includes("deal_name") ? d.confirmed : [...d.confirmed, "deal_name"] }))} />
        <div className="acts">
          <button type="button" className="btn" disabled={!past.length} onClick={() => { setDeal(past[past.length - 1]); setPast((p) => p.slice(0, -1)); last.current = 0; }}>Undo</button>
          <button type="button" className="btn" onClick={() => { change(newDeal(), true); setTab("rent"); }}>New deal</button>
          <button type="button" className="btn" onClick={() => { change(exampleDeal(), true); setTab("overview"); }}>Example</button>
          <button type="button" className="btn" onClick={() => file.current?.click()}>Open file</button><input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => open(e.target.files?.[0])} />
          {!PREVIEW && <><button type="button" className="btn" onClick={() => download(new Blob([JSON.stringify(deal, null, 1)], { type: "application/json" }), fileName(deal, "json"))}>Save file</button>
            <button type="button" className="btn" disabled={!model} onClick={() => window.print()}>Print or PDF</button>
            <button type="button" className="btn main" disabled={!model || busy} onClick={excel}>{busy ? "Making Excel file" : "Excel model"}</button></>}
        </div>
      </header>
      {note && <p className="notice" role="alert"><span>{note}</span><button type="button" onClick={() => setNote("")}>Dismiss</button></p>}
      <Scorecard model={model} run={result} scen={scen} setScen={setScen} errors={errors} priceAvg={prices[0]} priceEvery={prices[1]} />
      <div className={`work${tab === "inputs" ? " inputs" : ""}`}>
        <aside className="side"><DealForm deal={deal} update={update} /></aside>
        <main className="pane">
          <div className="tabs" role="tablist"><button type="button" role="tab" className="onlysmall" aria-selected={tab === "inputs"} onClick={() => setTab("inputs")}>Assumptions</button>{TABS.map(([k, l]) => <button type="button" role="tab" key={k} aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
          <div className="panel">
            {tab === "rent" ? <RentRoll deal={deal} update={update} /> : !model || !result ? <p>Complete the items listed at the top. Start with the rent roll and costs, then the purchase price.</p>
              : tab === "cash" ? <CashFlow model={model} run={result} /> : tab === "debt" ? <Debt model={model} run={result} /> : tab === "sens" ? <Sensitivity model={model} scen={scen} deal={deal} update={update} /> : <Overview model={model} run={result} flags={flags} />}
          </div>
        </main>
      </div>
    </>
  );
}
