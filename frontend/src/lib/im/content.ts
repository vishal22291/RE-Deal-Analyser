// What the memorandum says. Every statement is worked out from the deal; opinions come only from the user's own text.
import { SCENARIOS, SPEC, monthLabel, type DealFile, type Flag, type Model } from "@/lib/deal";
import { annual, run, type Run } from "@/lib/engine";
import { money, mult, pct } from "@/lib/format";

export interface Event { tenant: string; what: string; month: number; year: number; rent: number; share: number }
export interface Risk { title: string; shows: string; action: string }
export const lines = (t: string) => t.split(/\n+/).map((x) => x.replace(/^\s*[-\u2022*]\s*/, "").trim()).filter(Boolean);
export const big = (x: number) => Math.abs(x) >= 1e6 ? `${(x / 1e6).toFixed(Math.abs(x) >= 1e8 ? 0 : Math.abs(x) >= 1e7 ? 1 : 2)}m` : money(x);

export const clip = (t: string, n: number) => t.length > n ? `${t.slice(0, n - 1).trimEnd()}\u2026` : t;
const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
export const num = (n: number) => WORDS[n] ?? String(n);
export const cap = (t: string) => t.replace(/^./, (c) => c.toUpperCase());
export const yrs = (n: number) => `${n} year${n === 1 ? "" : "s"}`;

export function facts(d: DealFile, m: Model, flags: Flag[]) {
  const v = m.v, runs = SCENARIOS.map((_, k) => run(m, k)), r: Run = runs[0], s = r.s, cur = m.currency, years = annual(r);
  const let_ = m.tenants.filter((t) => !t.vacant), rent = let_.reduce((a, t) => a + t.rent, 0);
  const leaseEnd = (t: (typeof let_)[number]) => { const b = t.brk !== null && t.useBreak && t.brk >= m.close && (t.end === null || t.brk < t.end) ? t.brk : null; return { at: b ?? t.end, isBreak: b !== null }; };
  const left = (t: (typeof let_)[number]) => { const e = leaseEnd(t).at; return e === null ? 0 : Math.max(0, e - m.close + 1); };
  const inPlace = let_.filter((t) => left(t) > 0), walt = rent ? let_.reduce((a, t) => a + t.rent * left(t), 0) / rent / 12 : 0, let_pct = inPlace.reduce((a, t) => a + t.area, 0) / v.nla;
  const ervLet = let_.reduce((a, t) => a + t.erv * t.area, 0), reversion = rent ? ervLet / rent - 1 : 0, top = [...let_].sort((a, b) => b.rent - a.rent), topShare = rent && top[0] ? top[0].rent / rent : 0;
  const events: Event[] = let_.flatMap((t) => { const e = leaseEnd(t), n = left(t); return n > 0 && n < r.H && e.at !== null ? [{ tenant: t.name, what: e.isBreak ? "Break option" : "Lease expiry", month: e.at, year: Math.ceil(n / 12), rent: t.rent, share: t.rent / rent }] : []; }).sort((a, b) => a.month - b.month);
  const byYear = new Map<string, number>(); for (const t of let_) { const e = leaseEnd(t).at, k = left(t) === 0 ? "Expired" : String(Math.floor(e! / 12)); byYear.set(k, (byYear.get(k) ?? 0) + t.rent / rent); }
  const expiry = [...byYear].sort((a, b) => (a[0] === "Expired" ? -1 : b[0] === "Expired" ? 1 : +a[0] - +b[0]));
  const cov = (x: Run) => (x.s.min_dscr === null || x.s.min_dscr >= v.cov_dscr) && x.s.max_ltv <= v.cov_ltv;
  const worst = r.divYears.indexOf(s.div_min) + 1, bestYield = Math.max(...r.divYears), best = r.divYears.indexOf(bestYield) + 1;
  const place = [d.im.address, d.im.city].filter(Boolean).join(", "), asset = String(d.inputs.asset_class).toLowerCase();

  const breach = !!s.loan && !cov(runs[2]), downside = `${pct(runs[2].s.div_avg, 1)}${!s.loan ? "" : breach ? ", with a loan covenant breach" : ", with loan covenants met"}`;
  const points = [
    `Year 1 NOI of ${cur} ${money(s.noi1)}, yielding ${pct(s.entry_yield, 1)} on price and ${pct(s.yoc, 1)} on total cost`,
    `${pct(let_pct, 0)} let with a WALT of ${walt.toFixed(1)} years${top[0] && let_.length > 1 ? `. ${top[0].name} accounts for ${pct(topShare, 0)} of rent` : ""}`,
    r.divYears.length === 1 ? `Dividend yield of ${pct(s.div_avg, 1)}` : `Average dividend yield of ${pct(s.div_avg, 1)}, ranging from ${pct(s.div_min, 1)} in year ${worst} to ${pct(bestYield, 1)} in year ${best}`,
    `Downside case dividend yield of ${downside}`,
  ];
  /** The recommendation in full sentences. No return target is named: the wording alone reflects how the yield compares with it. */
  const tone = !d.im.decision.startsWith("Approve") ? "" : s.div_avg >= v.t_div + 0.01 ? "strong" : s.div_avg >= v.t_div - 0.005 ? "healthy" : "";
  const name = String(d.inputs.deal_name), price = `${cur} ${big(s.price)}`, hold = v.hold_years === 1 ? "a one-year hold" : `${v.hold_years === 8 || v.hold_years === 11 || v.hold_years === 18 ? "an" : "a"} ${num(v.hold_years)}-year hold`;
  const ask = d.im.decision === "Decline" ? `We recommend declining the acquisition of ${name} at ${price}.` : d.im.decision === "Defer" ? `We recommend deferring the acquisition of ${name} at ${price}.` : `We recommend acquiring ${name} for ${price}, with an equity investment of ${cur} ${big(s.equity)}${d.im.decision.includes("conditions") ? ", subject to the conditions below" : ""}.`;
  const recommendation = !d.im.decision ? "" : [ask, let_.length ? `It is ${pct(let_pct, 0)} let to ${num(inPlace.length)} tenant${inPlace.length === 1 ? "" : "s"} with a WALT of ${walt.toFixed(1)} years.` : "", `We project ${tone ? `a ${tone} ${pct(s.div_avg, 1)} average dividend yield` : `an average dividend yield of ${pct(s.div_avg, 1)}`} over ${hold}${s.net_irr === null ? "" : `, and a net IRR of ${pct(s.net_irr, 1)}`}.`, `In the downside case the dividend yield is ${downside}.`].filter(Boolean).join(" ");

  const risks: Risk[] = [], shift = (o: Parameters<typeof run>[2], irr = false) => run(m, 0, o, irr).s;
  const expired = let_.filter((t) => left(t) === 0); if (expired.length) risks.push({ title: "Expired leases", shows: `${expired.slice(0, 3).map((t) => clip(t.name, 30)).join(", ")}${expired.length > 3 ? ` and ${expired.length - 3} more` : ""}: no lease in place at closing. ${pct(expired.reduce((a, t) => a + t.rent, 0) / rent, 0)} of passing rent is excluded until re-let.`, action: "Signed renewals or a vendor rent guarantee before closing." });
  if (r.divYears.length > 1 && s.div_min < 0.6 * s.div_avg) risks.push({ title: "Dividend volatility", shows: `Yield drops to ${pct(s.div_min, 1)} in year ${worst}, against an average of ${pct(s.div_avg, 1)}.`, action: "Distribution reserve built up in stronger years, and early pre-letting of expiring space." });
  if (events.length) { const sum = new Map<number, number>(); events.forEach((e) => sum.set(e.year, (sum.get(e.year) ?? 0) + e.share)); const [y, q] = [...sum].sort((a, b) => b[1] - a[1])[0], who = events.filter((e) => e.year === y); risks.push({ title: "Lease rollover", shows: `${pct(q, 0)} of rent rolls in year ${y} (${who.slice(0, 3).map((e) => `${clip(e.tenant, 30)}, ${monthLabel(e.month)}`).join("; ")}${who.length > 3 ? ` and ${who.length - 3} more` : ""}).`, action: "Renewal talks to start 12 months before each date." }); }
  if (topShare >= 0.25 && top[0]) risks.push({ title: "Tenant concentration", shows: `${top[0].name} accounts for ${pct(topShare, 0)} of rent.`, action: "Review of covenant strength, guarantees and deposits." });
  if (s.loan > 0) { const a = shift({ rate: 0.01 }); risks.push({ title: "Interest rates", shows: `A 100 bps increase takes the average dividend yield from ${pct(s.div_avg, 1)} to ${pct(a.div_avg, 1)}.`, action: "Fixed rate or cap for the loan term." }); }
  if (s.loan > 0 && v.loan_term < v.hold_years) { const x = runs[2].s.refi_net; risks.push({ title: "Refinancing", shows: `Loan matures in year ${v.loan_term}, before exit. In the downside case refinancing ${x < 0 ? `requires ${cur} ${big(-x)} of new equity` : `releases ${cur} ${big(x)}`}.`, action: "Loan term matched to the hold, or an extension option." }); }
  { const a = shift({ yield: 0.01 }, true); if (s.net_irr !== null) risks.push({ title: "Exit yield", shows: `A 100 bps higher exit yield takes net IRR from ${pct(s.net_irr, 1)} to ${pct(a.net_irr, 1)}.`, action: "Exit yield benchmarked against recent comparable sales." }); }
  if (!runs.every(cov)) { const bad = SCENARIOS.filter((_, k) => !cov(runs[k])).map((x) => x.toLowerCase()); risks.push({ title: "Loan covenants", shows: `Breached in the ${bad.length > 1 ? `${bad.slice(0, -1).join(", ")} and ${bad[bad.length - 1]} cases` : `${bad[0]} case`}. Severe case: lowest DSCR ${mult(runs[3].s.min_dscr)}, highest LTV ${pct(runs[3].s.max_ltv, 0)}.`, action: "Covenant headroom and cure rights negotiated with the lender." }); }

  const unconfirmed = SPEC.filter((x) => x.critical && !d.confirmed.includes(x.key));
  return { d, m, v, runs, r, s, tenants: let_.length, cur, years, rent, walt, let_pct, reversion, top, topShare, events, expiry, cov, worst, place, asset, points, recommendation, risks: risks.slice(0, 8), flags, unconfirmed, left, leaseEnd };
}
export type Facts = ReturnType<typeof facts>;
