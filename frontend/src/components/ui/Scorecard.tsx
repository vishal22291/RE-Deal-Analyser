"use client";
import { SCENARIOS, type Model } from "@/lib/deal";
import type { Run } from "@/lib/engine";
import { money, pct, signed } from "@/lib/format";

/** Dividend yield for each year against the hurdle. */
function YieldBars({ years, hurdle }: { years: number[]; hurdle: number }) {
  const W = 640, H = 190, top = 24, bot = 24, hi = Math.max(hurdle * 1.15, ...years), lo = Math.min(0, ...years), y = (q: number) => top + ((hi - q) / (hi - lo)) * (H - top - bot), right = 78, w = (W - right) / years.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`Dividend yield by year: ${years.map((q, i) => `year ${i + 1} ${pct(q, 1)}`).join(", ")}. Hurdle ${pct(hurdle, 1)}.`}>
      {years.map((q, i) => { const bw = Math.min(62, w * 0.66), x = i * w + (w - bw) / 2, under = q < hurdle; return (
        <g key={i}><rect x={x} width={bw} y={Math.min(y(q), y(0))} height={Math.max(1.5, Math.abs(y(q) - y(0)))} fill="#fff" fillOpacity={under ? 0.42 : 1} />
          <text x={x + bw / 2} y={q >= 0 ? y(q) - 6 : y(0) - 6} textAnchor="middle" style={{ fontWeight: 650 }}>{pct(q, 1)}</text><text x={x + bw / 2} y={H - 4} textAnchor="middle">{years.length > 7 ? i + 1 : `Year ${i + 1}`}</text></g>); })}
      <line x1={0} x2={W - right} y1={y(0)} y2={y(0)} stroke="#fff" strokeOpacity={0.6} />
      <line x1={0} x2={W - right + 4} y1={y(hurdle)} y2={y(hurdle)} stroke="#fff" strokeWidth={2} strokeDasharray="6 4" /><text x={W - right + 9} y={y(hurdle) + 4} style={{ fontWeight: 650 }}>{pct(hurdle, 1)}<tspan className="wide"> hurdle</tspan></text>
    </svg>
  );
}

export default function Scorecard({ model, run, scen, setScen, errors, priceAvg, priceEvery }: { model: Model | null; run: Run | null; scen: number; setScen: (k: number) => void; errors: string[]; priceAvg: number | null; priceEvery: number | null }) {
  if (!model || !run) return (
    <div className="verdict idle"><p className="lead" style={{ marginTop: 0 }}>Complete these to see the result</p><ul>{errors.slice(0, 8).map((e) => <li key={e}>{e}</li>)}{errors.length > 8 && <li>and {errors.length - 8} more</li>}</ul></div>
  );
  const { s } = run, h = model.v.t_div, meets = s.div_avg >= h, dscrOk = s.min_dscr === null || s.min_dscr >= model.v.cov_dscr, ltvOk = s.max_ltv <= model.v.cov_ltv, bps = Math.round(Math.abs(s.div_avg - h) * 1e4), cov = dscrOk && ltvOk;
  const broken = [!dscrOk && "DSCR", !ltvOk && "LTV"].filter(Boolean).join(" and ");
  const ask = model.v.price, pr = (p: number | null) => p === null ? "No price works" : p >= ask * 2 ? "Over double the price" : `${money(Math.floor(p / 1000) * 1000)} (${signed(p / ask - 1)})`;
  return (
    <div className={`verdict${meets && cov ? " pass" : ""}`} aria-live="polite">
      <div>
        <div className="big">{pct(s.div_avg)}</div>
        <p className="lead">{meets ? (cov ? `Meets the ${pct(h, 1)} dividend yield hurdle, by ${bps} basis points` : `Meets the ${pct(h, 1)} hurdle but breaches the ${broken} covenant`) : `Misses the ${pct(h, 1)} dividend yield hurdle by ${bps} basis points${cov ? "" : `, and breaches the ${broken} covenant`}`}</p>
        <dl>
          <div><dt>Highest price, {model.currency}, to average {pct(h, 1)}</dt><dd>{pr(priceAvg)}</dd></div>
          <div><dt>Highest price to pay {pct(h, 1)} every year</dt><dd>{pr(priceEvery)}</dd></div>
          <div><dt>Years below the hurdle</dt><dd>{s.div_below} of {run.divYears.length}</dd></div>
        </dl>
      </div>
      <div>
        <div className="cases" role="group" aria-label="Scenario">{SCENARIOS.map((n, i) => <button key={n} type="button" aria-pressed={scen === i} onClick={() => setScen(i)}>{n}</button>)}</div>
        <YieldBars years={run.divYears} hurdle={h} />
      </div>
    </div>
  );
}
