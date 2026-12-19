"use client";
import { useMemo } from "react";
import { DRIVERS, SCENARIOS, type DealFile, type Flag, type Model } from "@/lib/deal";
import { annual, run as calc, type Run, type Shift, type Summary } from "@/lib/engine";
import { money, mult, pct, signed } from "@/lib/format";
import { NumIn } from "./Fields";
import type { Update } from "@/components/forms/DealForm";

const ROWS: [string, (s: Summary) => string][] = [
  ["Dividend yield, average", (s) => pct(s.div_avg)], ["Dividend yield, year 1", (s) => pct(s.div_y1)], ["Dividend yield, weakest year", (s) => pct(s.div_min)],
  ["Net IRR to investors", (s) => pct(s.net_irr)], ["Levered IRR after tax", (s) => pct(s.lev_irr)], ["Unlevered IRR", (s) => pct(s.unlev_irr)], ["Net equity multiple", (s) => mult(s.net_em)],
  ["Lowest DSCR", (s) => mult(s.min_dscr)], ["Highest LTV", (s) => pct(s.max_ltv, 1)], ["Loan", (s) => money(s.loan)], ["Equity called in total", (s) => money(s.peak_equity)], ["Exit value", (s) => money(s.exit_value)],
];
export const binding = (m: Model, s: Summary) => !m.v.debt_on ? "No debt" : s.loan === s.ltv_test ? "Set by loan to value" : s.loan === s.dscr_test ? "Set by debt service cover" : "Set by debt yield";

function KV({ rows }: { rows: [string, string, string?][] }) {
  return <table><tbody>{rows.map(([a, b, c]) => <tr key={a} className={c}><td>{a}</td><td>{b}</td></tr>)}</tbody></table>;
}

export function Overview({ model: m, run: r, flags }: { model: Model; run: Run; flags: Flag[] }) {
  const s = r.s, v = m.v, all = useMemo(() => SCENARIOS.map((_, k) => calc(m, k).s), [m]), noiEff = s.noi1 > 0 ? (s.exit_noi - s.noi1) / s.entry_yield : 0;
  return (
    <>
      <section><h2>Scenarios</h2><div className="scroll"><table className="sticky"><thead><tr><th>{m.currency}</th>{SCENARIOS.map((n) => <th key={n}>{n}</th>)}</tr></thead>
        <tbody>{ROWS.map(([lab, f], i) => <tr key={lab} className={i === 0 ? "key" : undefined}><td>{lab}</td>{all.map((q, k) => <td key={k} className={i === 0 ? (q.div_avg >= v.t_div ? "good" : "bad") : lab === "Lowest DSCR" && q.min_dscr !== null && q.min_dscr < v.cov_dscr ? "bad" : lab === "Highest LTV" && q.max_ltv > v.cov_ltv ? "bad" : undefined}>{f(q)}</td>)}</tr>)}</tbody></table></div>
        <p className="small muted" style={{ marginTop: 8 }}>Dividend yield is cash after debt service, letting costs, capex reserve, income tax and fund fee, over equity invested. Sale and refinancing proceeds are left out.</p></section>
      {flags.length > 0 && <section><h2>Check before relying on this</h2><ul className="flags">{flags.map((f) => <li key={f.text}><b className={f.level}>{f.level}</b><span>{f.text}</span></li>)}</ul></section>}
      <div className="two">
        <section><h2>Uses and sources</h2><KV rows={[["Purchase price", money(s.price)], ["Transfer tax and purchase costs", money(s.price * (v.transfer_tax + v.acq_cost) + v.dd_cost)], ["Capex at closing", money(v.capex_initial)], ["Arrangement fee", money(s.loan * v.arr_fee)], ["Total cost", money(s.uses), "sum"], ["Loan", `${money(s.loan)} (${pct(s.loan / s.price, 1)} of price)`], ["Equity", money(s.equity), "sum"]]} /></section>
        <section><h2>Entry to exit</h2><KV rows={[["Year 1 income on price", pct(s.entry_yield)], ["Year 1 income on total cost", pct(s.yoc)], ["Exit yield", pct(s.exit_yield)], ["Purchase price", money(s.price)], ["From change in income", money(noiEff)], ["From change in yield", money(s.exit_value - s.price - noiEff)], ["Exit value", money(s.exit_value), "sum"]]} /></section>
      </div>
    </>
  );
}

const LINES: [string, string, number, string?][] = [
  ["Contract rent", "rent", 1], ["Rent-free", "free", -1], ["General vacancy", "gvac", -1], ["Other income", "other", 1], ["Cost recoveries", "recov", 1], ["Income received", "egi", 1, "sum"], ["Running costs", "opx", -1], ["Net operating income", "noi", 1, "sum"],
  ["Letting fees and fit-out", "lcap", -1], ["Capex reserve", "capex", -1], ["Cash before debt", "ncf", 1, "sum"], ["Interest", "interest", -1], ["Loan repayments", "principal", -1], ["Cash sweep to lender", "sweep", -1], ["Income tax", "tax", -1], ["Fund fee", "fee", -1], ["Cash available for dividends", "div", 1, "sum"],
];
export function CashFlow({ model: m, run: r }: { model: Model; run: Run }) {
  const a = annual(r), W = 900, H = 200, max = Math.max(1, ...a.map((q) => Math.max(q.noi, q.ds + q.sweep))), w = W / a.length, y = (q: number) => 172 - (Math.max(0, q) / max) * 145;
  return (
    <>
      <section><h2>Income against debt service</h2><svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Net operating income and debt service by year">
        {a.map((q, i) => { const bw = Math.min(64, w * 0.36), x = i * w + w / 2; return <g key={i}><rect x={x - bw - 2} y={y(q.noi)} width={bw} height={172 - y(q.noi)} fill="var(--navy)" /><rect x={x + 2} y={y(q.ds + q.sweep)} width={bw} height={172 - y(q.ds + q.sweep)} fill="#c08a2e" /><text x={x - bw / 2 - 2} y={y(q.noi) - 5} textAnchor="middle">{Math.round(q.noi / 1000)}k</text>{q.ds > 0 && <text x={x + bw / 2 + 2} y={y(q.ds + q.sweep) - 5} textAnchor="middle">{Math.round((q.ds + q.sweep) / 1000)}k</text>}<text x={x} y={192} textAnchor="middle">Year {i + 1}</text></g>; })}
        <line x1={0} x2={W} y1={172} y2={172} stroke="var(--ink)" /></svg>
        <p className="small muted"><span style={{ color: "var(--navy)", fontWeight: 650 }}>Net operating income</span> beside <span style={{ color: "#8f6216", fontWeight: 650 }}>debt service, including any cash sweep</span>.</p></section>
      <section><h2>Annual cash flow</h2><div className="scroll"><table className="sticky"><thead><tr><th>{m.currency}</th>{a.map((q) => <th key={q.year}>Year {q.year}</th>)}</tr></thead>
        <tbody>{LINES.map(([lab, k, sg, c]) => <tr key={k} className={c}><td>{lab}</td>{a.map((q) => <td key={q.year} className={q[k] * sg < -0.5 && c ? "neg" : undefined}>{money(q[k] * sg)}</td>)}</tr>)}
          <tr className="key"><td>Dividend yield</td>{a.map((q) => <td key={q.year} className={q.yield >= m.v.t_div ? "good" : "bad"}>{pct(q.yield)}</td>)}</tr>
          <tr><td>Space let, average</td>{a.map((q) => <td key={q.year}>{pct(q.occ / m.v.nla, 0)}</td>)}</tr></tbody></table></div></section>
    </>
  );
}

export function Debt({ model: m, run: r }: { model: Model; run: Run }) {
  const s = r.s, v = m.v, a = annual(r);
  if (!v.debt_on) return <section><h2>No debt</h2><p>This deal is all equity. Turn on debt in the assumptions to size a loan.</p></section>;
  return (
    <>
      <section><h2>Loan size</h2><table><thead><tr><th>Test</th><th>Limit</th><th>Loan allowed</th></tr></thead><tbody>
        {([["Loan to value", pct(v.ltv_max, 1), s.ltv_test], ["Debt service cover", mult(v.size_dscr), s.dscr_test], ["Debt yield", pct(v.size_dy, 1), s.dy_test]] as [string, string, number][]).map(([l, x, n]) => <tr key={l} className={n === s.loan ? "on" : undefined}><td>{l}</td><td>{x}</td><td>{money(n)}</td></tr>)}
        <tr className="sum"><td>Loan</td><td>{binding(m, s)}</td><td>{money(s.loan)}</td></tr></tbody></table></section>
      <section><h2>Covenants and balance</h2><div className="scroll"><table className="sticky"><thead><tr><th>Start of year, except balance</th>{a.map((q) => <th key={q.year}>Year {q.year}</th>)}</tr></thead><tbody>
        <tr><td>DSCR (covenant {mult(v.cov_dscr)})</td>{a.map((q) => <td key={q.year} className={Number.isFinite(q.dscr) && q.dscr < v.cov_dscr ? "bad" : undefined}>{mult(q.dscr)}</td>)}</tr>
        <tr><td>LTV (covenant {pct(v.cov_ltv, 1)})</td>{a.map((q) => <td key={q.year} className={q.ltv > v.cov_ltv ? "bad" : undefined}>{pct(q.ltv, 1)}</td>)}</tr>
        <tr><td>Cash swept to lender</td>{a.map((q) => <td key={q.year}>{money(q.sweep)}</td>)}</tr>
        <tr><td>Refinancing proceeds (shortfall)</td>{a.map((q) => <td key={q.year} className={q.refi < -0.5 ? "neg" : undefined}>{money(q.refi)}</td>)}</tr>
        <tr className="sum"><td>Loan at year end, before exit</td>{a.map((q) => <td key={q.year}>{money(q.balance)}</td>)}</tr></tbody></table></div>
        <p className="small muted" style={{ marginTop: 8 }}>Tested every month: lowest DSCR {mult(s.min_dscr)}, highest LTV {pct(s.max_ltv, 1)}. Value is the next 12 months&apos; income at the exit yield.</p></section>
    </>
  );
}

function Grid({ m, scen, title, across, down, cols, rows, metric, good, fmt, fc, fr }: { m: Model; scen: number; title: string; across: [string, keyof Shift]; down: [string, keyof Shift]; cols: number[]; rows: number[]; metric: "div_avg" | "net_irr" | "min_dscr"; good: ((x: number | null) => boolean) | null; fmt: (x: number | null) => string; fc: (x: number) => string; fr: (x: number) => string }) {
  const vals = useMemo(() => rows.map((b) => cols.map((a) => calc(m, scen, { [across[1]]: a, [down[1]]: b }, metric === "net_irr").s[metric])), [m, scen, rows, cols, across, down, metric]);
  return <section><h3>{title}</h3><div className="scroll"><table><thead><tr><th>{down[0]}</th><th colSpan={cols.length} style={{ textAlign: "center" }}>{across[0]}</th></tr><tr><th />{cols.map((c) => <th key={c}>{fc(c)}</th>)}</tr></thead>
    <tbody>{rows.map((b, i) => <tr key={b}><td>{fr(b)}</td>{cols.map((a, j) => <td key={a} className={`${good ? (good(vals[i][j]) ? "good" : "bad") : ""}${a === 0 && b === 0 ? " now" : ""}`}>{fmt(vals[i][j])}</td>)}</tr>)}</tbody></table></div></section>;
}
const PR = [-0.2, -0.1, -0.05, 0, 0.05], RT = [-0.01, 0, 0.01, 0.02, 0.03], GR = [-0.02, -0.01, 0, 0.01, 0.02], DN = [0, 3, 6, 9, 12], YS = [-0.01, -0.005, 0, 0.005, 0.01];
const aPrice: [string, keyof Shift] = ["Price change", "price"], aRate: [string, keyof Shift] = ["Interest rate change", "rate"], aGrow: [string, keyof Shift] = ["Rent growth change", "growth"], aDown: [string, keyof Shift] = ["Longer voids", "down"], aYield: [string, keyof Shift] = ["Exit yield change", "yield"];
const mo = (x: number) => (x ? `+${x} months` : "As entered"), s2 = (x: number) => (x ? signed(x, 1) : "As entered");

export function Sensitivity({ model: m, scen, deal, update }: { model: Model; scen: number; deal: DealFile; update: Update }) {
  const hurdle = (x: number | null) => x !== null && x >= m.v.t_div;
  return (
    <>
      <p className="muted" style={{ marginTop: 0 }}>Starting from the {SCENARIOS[scen].toLowerCase()} case. Green meets the hurdle or covenant. The loan is re-sized in every cell.</p>
      <div className="two">
        <Grid m={m} scen={scen} title="Dividend yield: price and interest rate" across={aPrice} down={aRate} cols={PR} rows={RT} metric="div_avg" good={hurdle} fmt={(x) => pct(x)} fc={s2} fr={s2} />
        <Grid m={m} scen={scen} title="Dividend yield: rent growth and voids" across={aGrow} down={aDown} cols={GR} rows={DN} metric="div_avg" good={hurdle} fmt={(x) => pct(x)} fc={s2} fr={mo} />
        <Grid m={m} scen={scen} title="Net IRR: price and exit yield" across={aPrice} down={aYield} cols={PR} rows={YS} metric="net_irr" good={null} fmt={(x) => pct(x, 1)} fc={s2} fr={s2} />
        <Grid m={m} scen={scen} title="Lowest DSCR: interest rate and voids" across={aRate} down={aDown} cols={RT} rows={DN} metric="min_dscr" good={(x) => x === null || x >= m.v.cov_dscr} fmt={mult} fc={s2} fr={mo} />
      </div>
      <section><h2>What each scenario changes</h2><div className="scroll"><table className="edit"><thead><tr><th>Added to your assumptions</th>{SCENARIOS.map((n) => <th key={n}>{n}</th>)}</tr></thead>
        <tbody>{DRIVERS.map((d) => <tr key={d.key}><td>{d.label}</td>{SCENARIOS.map((n, k) => <td key={n} style={{ minWidth: 92 }}><NumIn label={`${d.label}, ${n}`} pct={d.kind === "pct"} value={deal.scenarios[d.key][k]} onChange={(x) => update((q) => ({ ...q, scenarios: { ...q.scenarios, [d.key]: q.scenarios[d.key].map((o, i) => (i === k ? (x ?? 0) : o)) } }))} /></td>)}</tr>)}</tbody></table></div>
        <p className="small muted" style={{ marginTop: 8 }}>These shifts are starting points, not market forecasts. Set them to your own house view.</p></section>
    </>
  );
}
