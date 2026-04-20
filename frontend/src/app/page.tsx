"use client";
import { useState } from "react";
import DealForm from "@/components/forms/DealForm";
import Scorecard from "@/components/ui/Scorecard";
import CashflowTable from "@/components/ui/CashflowTable";
import { DealInput, DealResult, analyseDeal, exportFile } from "@/lib/api";

export default function Home() {
  const [result, setResult] = useState<DealResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastInput, setLastInput] = useState<DealInput | null>(null);

  async function handleSubmit(input: DealInput) {
    setLoading(true);
    setError(null);
    setLastInput(input);
    try { setResult(await analyseDeal(input)); }
    catch (e: unknown) { setError(e instanceof Error ? e.message : "Unknown error"); }
    finally { setLoading(false); }
  }

  async function handleExport(format: "excel" | "pdf") {
    if (!lastInput) return;
    try { await exportFile(lastInput, format); }
    catch { setError("Export failed"); }
  }

  return (
    <div className="flex flex-col h-screen overflow-hidden" style={{ background: "var(--bg-page)" }}>

      {/* ── Top bar ── */}
      <header className="shrink-0 flex items-center justify-between px-8 py-3 border-b"
        style={{ background: "var(--bg-surface)", borderColor: "var(--border-dim)" }}>
        <div className="flex items-center gap-4">
          {/* Gold accent mark */}
          <div className="w-0.5 h-8 rounded-full" style={{ background: "var(--gold)" }} />
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: "var(--gold)" }}>
              Deal Analyser
            </p>
            <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
              Oman / GCC · Residential &amp; Commercial Underwriting
            </p>
          </div>
        </div>

        {result && (
          <div className="flex items-center gap-3">
            <span className="text-xs mr-2" style={{ color: "var(--text-muted)" }}>
              {result.input.name}
            </span>
            <ExportBtn label="Excel" color="var(--green)"  onClick={() => handleExport("excel")} />
            <ExportBtn label="PDF"   color="var(--amber)"  onClick={() => handleExport("pdf")}   />
          </div>
        )}
      </header>

      {/* ── Body ── */}
      <div className="flex flex-1 overflow-hidden">

        {/* Sidebar */}
        <aside className="w-[360px] shrink-0 overflow-y-auto border-r"
          style={{ background: "var(--bg-surface)", borderColor: "var(--border-dim)" }}>
          <div className="p-6">
            <DealForm onSubmit={handleSubmit} loading={loading} />
          </div>
        </aside>

        {/* Results pane */}
        <main className="flex-1 overflow-y-auto" style={{ background: "var(--bg-page)" }}>
          {error && (
            <div className="mx-6 mt-6 rounded-lg px-4 py-3 text-sm border"
              style={{ background: "rgba(241,108,108,0.08)", borderColor: "rgba(241,108,108,0.3)", color: "var(--red)" }}>
              {error}
            </div>
          )}

          {result ? (
            <div className="p-6 space-y-6">
              {/* Deal header */}
              <div className="flex items-end gap-4 pb-4 border-b" style={{ borderColor: "var(--border-dim)" }}>
                <div>
                  <h2 className="text-lg font-semibold" style={{ color: "var(--text-primary)" }}>
                    {result.input.name}
                  </h2>
                  <p className="text-xs mt-1" style={{ color: "var(--text-label)" }}>
                    {cap(result.input.deal_type)} · {cap(result.input.asset_subtype)} ·&nbsp;
                    {result.input.hold_period_years}yr hold ·&nbsp;
                    {result.input.total_gla_sqm.toLocaleString()} sqm GLA
                  </p>
                </div>
              </div>

              <Scorecard metrics={result.metrics} />

              <Panel title="Annual Cash Flows" subtitle="All values in OMR">
                <CashflowTable rows={result.cashflow_table} />
              </Panel>
            </div>
          ) : (
            !loading && (
              <div className="h-full flex flex-col items-center justify-center gap-4 select-none"
                style={{ color: "var(--text-muted)" }}>
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2">
                  <rect x="2" y="3" width="20" height="14" rx="2"/>
                  <path d="M8 21h8M12 17v4"/>
                  <path d="M7 8h10M7 11h6"/>
                </svg>
                <p className="text-sm">Enter deal inputs and click <span style={{ color: "var(--gold)" }}>Analyse Deal</span></p>
              </div>
            )
          )}
        </main>
      </div>
    </div>
  );
}

function cap(s: string) { return s.charAt(0).toUpperCase() + s.slice(1); }

function Panel({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl overflow-hidden border" style={{ borderColor: "var(--border-dim)", background: "var(--bg-card)" }}>
      <div className="flex items-baseline justify-between px-5 py-3 border-b"
        style={{ borderColor: "var(--border-dim)" }}>
        <span className="text-xs font-semibold uppercase tracking-[0.15em]" style={{ color: "var(--gold)" }}>
          {title}
        </span>
        {subtitle && <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>{subtitle}</span>}
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

function ExportBtn({ label, color, onClick }: { label: string; color: string; onClick: () => void }) {
  return (
    <button onClick={onClick}
      className="px-3 py-1.5 rounded text-xs font-semibold transition-all hover:opacity-100 opacity-70 border"
      style={{ borderColor: color, color }}>
      ↓ {label}
    </button>
  );
}
