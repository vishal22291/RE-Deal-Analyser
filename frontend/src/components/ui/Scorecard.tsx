import { DealMetrics } from "@/lib/api";
import { fmtOMR, fmtPct, fmtX } from "@/lib/format";

type Accent = "gold" | "green" | "red" | "blue" | "amber" | "none";

const ACCENT_COLOR: Record<Accent, string> = {
  gold:  "var(--gold)",
  green: "var(--green)",
  red:   "var(--red)",
  blue:  "var(--blue)",
  amber: "var(--amber)",
  none:  "var(--text-primary)",
};

function HeroTile({ label, value, accent = "none", sub }: {
  label: string; value: string; accent?: Accent; sub?: string;
}) {
  const color = ACCENT_COLOR[accent];
  return (
    <div className="rounded-xl p-5 flex flex-col gap-3 border relative overflow-hidden"
      style={{ background: "var(--bg-card)", borderColor: "var(--border-mid)" }}>
      {/* subtle glow */}
      {accent !== "none" && (
        <div className="absolute inset-0 opacity-5 rounded-xl pointer-events-none"
          style={{ background: color }} />
      )}
      <span className="text-[10px] font-semibold uppercase tracking-[0.18em]"
        style={{ color: "var(--text-label)" }}>
        {label}
      </span>
      <span className="text-3xl font-bold tracking-tight" style={{ color }}>
        {value}
      </span>
      {sub && <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>{sub}</span>}
    </div>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg px-4 py-3 flex flex-col gap-1.5 border"
      style={{ background: "var(--bg-card)", borderColor: "var(--border-dim)" }}>
      <span className="text-[10px] font-medium uppercase tracking-wider"
        style={{ color: "var(--text-label)" }}>
        {label}
      </span>
      <span className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
        {value}
      </span>
    </div>
  );
}

function divider(label: string) {
  return (
    <div className="col-span-full flex items-center gap-3 mt-1">
      <span className="text-[10px] font-semibold uppercase tracking-[0.18em]"
        style={{ color: "var(--text-muted)" }}>
        {label}
      </span>
      <div className="flex-1 h-px" style={{ background: "var(--border-dim)" }} />
    </div>
  );
}

export default function Scorecard({ metrics: m }: { metrics: DealMetrics }) {
  const irr = m.irr ?? 0;
  const irrAccent: Accent = irr >= 0.15 ? "green" : irr >= 0.08 ? "amber" : "red";
  const emAccent:  Accent = m.equity_multiple >= 2 ? "green" : m.equity_multiple >= 1.3 ? "amber" : "red";
  const npvAccent: Accent = m.npv >= 0 ? "green" : "red";

  return (
    <div className="space-y-4">
      {/* Hero row */}
      <div className="grid grid-cols-3 gap-3">
        <HeroTile label="IRR"            value={m.irr != null ? fmtPct(m.irr) : "N/A"}  accent={irrAccent}
          sub="Levered internal rate of return" />
        <HeroTile label="Equity Multiple" value={fmtX(m.equity_multiple)}               accent={emAccent}
          sub="Total distributions / equity in" />
        <HeroTile label="NPV @ 10%"      value={fmtOMR(m.npv)}                          accent={npvAccent}
          sub="Net present value at 10% hurdle" />
      </div>

      {/* Secondary grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2">
        {divider("Income")}
        <StatTile label="NOI Year 1"       value={fmtOMR(m.noi_year1)} />
        <StatTile label="Cap Rate"         value={fmtPct(m.cap_rate)} />
        <StatTile label="Yield on Cost"    value={fmtPct(m.yield_on_cost)} />
        <StatTile label="Cash-on-Cash Yr1" value={fmtPct(m.cash_on_cash_year1)} />
        <StatTile label="Exit Value"       value={fmtOMR(m.exit_value_omr)} />

        {divider("Capital")}
        <StatTile label="Equity Invested"  value={fmtOMR(m.equity_invested_omr)} />
        <StatTile label="LTV"              value={m.ltv != null ? fmtPct(m.ltv) : "Unlevered"} />
        <StatTile label="Loan Amount"      value={m.loan_amount_omr != null ? fmtOMR(m.loan_amount_omr) : "—"} />
        <StatTile label="DSCR Yr1"         value={m.dscr_year1 != null ? fmtX(m.dscr_year1) : "N/A"} />
        <StatTile label="Total Cash Flow"  value={fmtOMR(m.total_cash_flow_omr)} />
      </div>
    </div>
  );
}
