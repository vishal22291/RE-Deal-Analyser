// What the memorandum says. Every statement is worked out from the deal; opinions come only from the user's own text.
import { SCENARIOS, SPEC, monthLabel, type DealFile, type Flag, type Model } from "@/lib/deal";
import { annual, run, solvePrice, type Run } from "@/lib/engine";
import { money, mult, pct } from "@/lib/format";

export interface Event { tenant: string; what: string; month: number; year: number; rent: number; share: number }
export interface Risk { title: string; shows: string; action: string }
export const lines = (t: string) => t.split(/\n+/).map((x) => x.replace(/^\s*[-\u2022*]\s*/, "").trim()).filter(Boolean);
export const big = (x: number) => Math.abs(x) >= 1e6 ? `${(x / 1e6).toFixed(Math.abs(x) >= 1e8 ? 0 : Math.abs(x) >= 1e7 ? 1 : 2)}m` : money(x);

export const clip = (t: string, n: number) => t.length > n ? `${t.slice(0, n - 1).trimEnd()}\u2026` : t;
export const yrs = (n: number) => `${n} year${n === 1 ? "" : "s"}`;

export function facts(d: DealFile, m: Model, flags: Flag[]) {
  const v = m.v, runs = SCENARIOS.map((_, k) => run(m, k)), r: Run = runs[0], s = r.s, cur = m.currency, h = v.t_div, years = annual(r);
  const let_ = m.tenants.filter((t) => !t.vacant), rent = let_.reduce((a, t) => a + t.rent, 0);
  const leaseEnd = (t: (typeof let_)[number]) => { const b = t.brk !== null && t.useBreak && t.brk >= m.close && (t.end === null || t.brk < t.end) ? t.brk : null; return { at: b ?? t.end, isBreak: b !== null }; };
  const left = (t: (typeof let_)[number]) => { const e = leaseEnd(t).at; return e === null ? 0 : Math.max(0, e - m.close + 1); };
  const inPlace = let_.filter((t) => left(t) > 0), walt = rent ? let_.reduce((a, t) => a + t.rent * left(t), 0) / rent / 12 : 0, let_pct = inPlace.reduce((a, t) => a + t.area, 0) / v.nla;
  const ervLet = let_.reduce((a, t) => a + t.erv * t.area, 0), reversion = rent ? ervLet / rent - 1 : 0, top = [...let_].sort((a, b) => b.rent - a.rent), topShare = rent && top[0] ? top[0].rent / rent : 0;
  const events: Event[] = let_.flatMap((t) => { const e = leaseEnd(t), n = left(t); return n > 0 && n < r.H && e.at !== null ? [{ tenant: t.name, what: e.isBreak ? "Break option" : "Lease expiry", month: e.at, year: Math.ceil(n / 12), rent: t.rent, share: t.rent / rent }] : []; }).sort((a, b) => a.month - b.month);
  const byYear = new Map<string, number>(); for (const t of let_) { const e = leaseEnd(t).at, k = left(t) === 0 ? "Expired" : String(Math.floor(e! / 12)); byYear.set(k, (byYear.get(k) ?? 0) + t.rent / rent); }
  const expiry = [...byYear].sort((a, b) => (a[0] === "Expired" ? -1 : b[0] === "Expired" ? 1 : +a[0] - +b[0]));
  const maxPrice = solvePrice(m, "div_avg"), meets = s.div_avg >= h, cov = (x: Run) => (x.s.min_dscr === null || x.s.min_dscr >= v.cov_dscr) && x.s.max_ltv <= v.cov_ltv;
  const worst = r.divYears.indexOf(s.div_min) + 1, at = (x: number | null) => x === null ? "no price tested" : `${cur} ${big(Math.floor(x / 1000) * 1000)}`;
  const place = [d.im.address, d.im.city].filter(Boolean).join(", "), asset = String(d.inputs.asset_class).toLowerCase();

  const summary = `Proposed acquisition of ${v.nla ? `a ${money(v.nla)} sqm ${asset} asset` : `an ${asset} asset`}${place ? ` at ${place}` : ""} for ${cur} ${big(s.price)} (${cur} ${money(s.price / v.nla)} per sqm), funded with ${s.loan > 0 ? `${cur} ${big(s.loan)} of senior debt and ` : ""}${cur} ${big(s.equity)} of equity, and held for ${yrs(v.hold_years)}.`;
  const points = [
    `Year 1 income of ${cur} ${money(s.noi1)} is a ${pct(s.entry_yield, 1)} yield on price and ${pct(s.yoc, 1)} on total cost.`,
    `The space is ${pct(let_pct, 0)} let, with ${walt.toFixed(1)} years of income-weighted lease term${top[0] ? `. ${top[0].name} pays ${pct(topShare, 0)} of rent` : ""}.`,
    meets ? `The average dividend yield of ${pct(s.div_avg)} clears the ${pct(h, 1)} hurdle. The hurdle holds up to a price of ${at(maxPrice)}.` : `The average dividend yield of ${pct(s.div_avg)} misses the ${pct(h, 1)} hurdle. ${maxPrice === null ? "No price within 90% of asking meets it." : `It is met at a price of ${at(maxPrice)}.`}`,
    ...(r.divYears.length === 1 ? [] : [s.div_below ? `${s.div_below} of ${r.divYears.length} years pay less than ${pct(h, 1)}. The weakest is year ${worst}, at ${pct(s.div_min, 1)}.` : `Every year of the hold pays at least ${pct(h, 1)}.`]),
    `In the downside case the yield is ${pct(runs[2].s.div_avg, 1)}${!s.loan ? "" : cov(runs[2]) ? " and loan covenants hold" : " and a loan covenant is breached"}.`,
  ];

  const risks: Risk[] = [], shift = (o: Parameters<typeof run>[2], irr = false) => run(m, 0, o, irr).s;
  const expired = let_.filter((t) => left(t) === 0); if (expired.length) risks.push({ title: "Uncontracted income", shows: `${expired.slice(0, 3).map((t) => clip(t.name, 30)).join(", ")}${expired.length > 3 ? ` and ${expired.length - 3} more` : ""}: no contracted term at closing. ${pct(expired.reduce((a, t) => a + t.rent, 0) / rent, 0)} of passing rent is excluded until re-let.`, action: "Obtain signed renewals or a vendor rent guarantee before closing." });
  if (s.div_below && r.divYears.length > 1) risks.push({ title: "Uneven dividends", shows: `Year ${worst} pays ${pct(s.div_min, 1)} against an average of ${pct(s.div_avg, 1)}.`, action: "Agree a distribution reserve, or pre-let expiring space, before that year." });
  if (events.length) { const sum = new Map<number, number>(); events.forEach((e) => sum.set(e.year, (sum.get(e.year) ?? 0) + e.share)); const [y, q] = [...sum].sort((a, b) => b[1] - a[1])[0], who = events.filter((e) => e.year === y); risks.push({ title: "Lease rollover", shows: `${pct(q, 0)} of passing rent rolls in year ${y} (${who.slice(0, 3).map((e) => `${clip(e.tenant, 30)}, ${monthLabel(e.month)}`).join("; ")}${who.length > 3 ? ` and ${who.length - 3} more` : ""}).`, action: "Open renewal talks at least 12 months ahead of each date." }); }
  if (topShare >= 0.25 && top[0]) risks.push({ title: "Tenant concentration", shows: `${top[0].name} pays ${pct(topShare, 0)} of passing rent.`, action: "Review the tenant's covenant and any guarantee or deposit." });
  if (s.loan > 0) { const a = shift({ rate: 0.01 }); risks.push({ title: "Interest rates", shows: `A 1 point rise cuts the average dividend yield from ${pct(s.div_avg, 1)} to ${pct(a.div_avg, 1)}.`, action: "Price a fix or cap for the loan term." }); }
  if (s.loan > 0 && v.loan_term < v.hold_years) { const x = runs[2].s.refi_net; risks.push({ title: "Refinancing", shows: `The loan matures in year ${v.loan_term}, before exit. Downside refinancing ${x < 0 ? `needs ${cur} ${big(-x)} of new equity` : `releases ${cur} ${big(x)}`}.`, action: "Seek a loan term that matches the hold, or an extension option." }); }
  { const a = shift({ yield: 0.01 }, true); if (s.net_irr !== null) risks.push({ title: "Exit pricing", shows: `An exit yield 1 point higher takes net IRR from ${pct(s.net_irr, 1)} to ${pct(a.net_irr, 1)}.`, action: "Support the exit yield with recent comparable sales." }); }
  if (!runs.every(cov)) risks.push({ title: "Loan covenants", shows: `${SCENARIOS.filter((_, k) => !cov(runs[k])).join(" and ")} breach${runs.filter((x) => !cov(x)).length > 1 ? "" : "es"}: lowest DSCR ${mult(runs[3].s.min_dscr)}, highest LTV ${pct(runs[3].s.max_ltv, 0)} in the severe case.`, action: "Negotiate cure rights and covenant headroom." });

  const unconfirmed = SPEC.filter((x) => x.critical && !d.confirmed.includes(x.key));
  return { d, m, v, runs, r, s, cur, h, years, rent, walt, let_pct, reversion, top, topShare, events, expiry, maxPrice, meets, cov, worst, place, asset, summary, points, risks: risks.slice(0, 8), flags, unconfirmed, left, leaseEnd, at };
}
export type Facts = ReturnType<typeof facts>;
