// Monthly underwriting calculation. Mirrors backend/app/uw/engine.py; tests/parity compares them.
import type { Model } from "./deal";

const HMAX = 120, NM = HMAX + 12;
const rnd = (x: number) => Math.floor(x + 0.5 + 1e-9);
const zeros = () => new Array<number>(NM + 1).fill(0);
const sum = (a: number[], i = 0, j = a.length) => { let t = 0; for (let k = i; k < j; k++) t += a[k]; return t; };

export function irrAnnual(cf: number[]): number | null {
  if (!cf.some((c) => c < 0) || !cf.some((c) => c > 0)) return null;
  const f = (r: number) => { let t = 0; const q = 1 / (1 + r); for (let i = cf.length - 1; i >= 0; i--) t = t * q + cf[i]; return t; };
  let best: [number, number] | null = null, a = f(-0.08);
  for (let i = 0; i < 199; i++) {
    const lo = -0.08 + 0.001 * i, hi = -0.08 + 0.001 * (i + 1), b = f(hi);
    if (a * b < 0 && (!best || Math.abs(lo) < Math.abs(best[0]))) best = [lo, hi];
    a = b;
  }
  if (!best) return null;
  let [lo, hi] = best;
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (f(lo) * f(m) <= 0) hi = m; else lo = m; }
  return (1 + (lo + hi) / 2) ** 12 - 1;
}
export const pmt = (r: number, n: number, pv: number) => n <= 0 ? pv : Math.abs(r) < 1e-12 ? pv / n : (pv * r) / (1 - (1 + r) ** -n);

export interface Shift { price?: number; yield?: number; growth?: number; rate?: number; down?: number }
export interface Summary {
  price: number; uses: number; loan: number; equity: number; ltv_test: number; dscr_test: number; dy_test: number; noi1: number; entry_yield: number; yoc: number;
  exit_noi: number; exit_value: number; net_sale: number; unlev_irr: number | null; lev_irr: number | null; net_irr: number | null; net_em: number | null; promote: number;
  min_dscr: number | null; max_ltv: number; refi_net: number; peak_equity: number; div_avg: number; div_y1: number; div_min: number; div_below: number; exit_yield: number;
}
export interface Run { s: Summary; H: number; divYears: number[]; m: Record<string, number[]> }

export function run(d: Model, scen = 0, sh: Shift = {}, irr = true): Run {
  const v = d.v, x = (k: string) => d.scen[k][scen];
  const price = v.price * (1 + (sh.price ?? 0)), g = v.erv_growth + x("d_growth") + (sh.growth ?? 0);
  const ren = Math.min(1, Math.max(0, v.renewal_prob + x("d_renew")));
  const down = Math.max(0, v.downtime + x("d_down") + (sh.down ?? 0)), lup = Math.max(0, v.leaseup + x("d_down") + (sh.down ?? 0));
  const og = v.opex_growth + x("d_opex"), y = Math.max(0.001, v.exit_yield + x("d_yield") + (sh.yield ?? 0)), dr = x("d_rate") + (sh.rate ?? 0);
  const rate1 = v.base_rate + v.margin + dr, rate2 = v.refi_rate + dr, H = v.hold_years * 12, T = v.new_term * 12;
  const rent = zeros(), vd = zeros(), free = zeros(), lcap = zeros(), netOcc = zeros(), occ = zeros();

  for (const t of d.tenants) {
    let end = t.end; if (t.brk !== null && t.useBreak && t.brk >= d.close && (end === null || t.brk < end)) end = t.brk;
    const E = t.vacant || end === null ? 0 : Math.max(0, end - d.close + 1);
    const D = rnd((1 - ren) * down), RF = rnd(ren * v.rf_renew + (1 - ren) * v.rf_new), w = t.vacant ? 0 : ren;
    const D0 = t.vacant ? rnd(lup) : D, RF0 = rnd(w * v.rf_renew + (1 - w) * v.rf_new), age = t.start === null ? 0 : Math.max(0, d.close - t.start);
    const erv = t.erv * t.area * (1 + x("d_erv"));
    let m = 1, first = true;
    for (; m <= Math.min(E, NM); m++) { rent[m] += (t.rent / 12) * (1 + t.esc) ** (Math.floor((m - 1 + age) / 12) - Math.floor(age / 12)); netOcc[m] += t.area * t.net; occ[m] += t.area; }
    while (m <= NM) {
      for (let i = 0; i < (first ? D0 : D) && m <= NM; i++, m++) vd[m] += (erv / 12) * (1 + g) ** ((m - 1) / 12);
      if (m > NM) break;
      const ws = first ? w : ren, rf = first ? RF0 : RF, r0 = (erv / 12) * (1 + g) ** ((m - 1) / 12);
      lcap[m] += t.area * (ws * v.ti_renew + (1 - ws) * v.ti_new) * (1 + og) ** ((m - 1) / 12) + (ws * v.lc_renew + (1 - ws) * v.lc_new) * r0 * 12;
      for (let k = 0; k < T && m <= NM; k++, m++) { const r = r0 * (1 + v.new_esc) ** Math.floor(k / 12); rent[m] += r; netOcc[m] += t.area * t.net; occ[m] += t.area; if (k < rf) free[m] += r; }
      first = false;
    }
  }

  const gvac = zeros(), other = zeros(), recov = zeros(), egi = zeros(), opx = zeros(), noi = zeros(), norm = zeros(), capex = zeros(), ncf = zeros(), fwd = zeros();
  for (let m = 1; m <= NM; m++) {
    const inf = (1 + og) ** Math.floor((m - 1) / 12) / 12;
    gvac[m] = Math.max(0, v.gen_vac * (rent[m] + vd[m]) - vd[m]); recov[m] = (d.opexRec * inf * netOcc[m]) / v.nla; other[m] = v.other_inc * rent[m];
    egi[m] = rent[m] - free[m] - gvac[m] + other[m] + recov[m]; opx[m] = d.opexTotal * inf + v.mgmt_fee * egi[m]; noi[m] = egi[m] - opx[m];
    norm[m] = noi[m] + free[m] + gvac[m] + vd[m] - v.gen_vac * (rent[m] + vd[m]); capex[m] = v.capex_reserve * v.nla * inf; ncf[m] = noi[m] - lcap[m] - capex[m];
  }
  for (let m = 1; m <= HMAX + 1; m++) fwd[m] = sum(noi, m, m + 12);
  const val = (m: number) => Math.max(0, fwd[m]) / y;
  const size = (n0: number, value: number, rate: number) => { const k = 12 * pmt((rate + v.stress) / 12, v.amort_years * 12, 1), q = Math.max(0, n0); return [v.ltv_max * value, q / (v.size_dscr * k), q / v.size_dy]; };
  const tests = size(fwd[1], price, rate1), loan = v.debt_on ? Math.min(...tests) : 0, R = v.loan_term * 12, matures = !!v.debt_on && R < H;
  const uses = price * (1 + v.transfer_tax + v.acq_cost) + v.dd_cost + v.capex_initial + loan * v.arr_fee, equity = uses - loan;

  const interest = zeros(), principal = zeros(), ds = zeros(), sweep = zeros(), tax = zeros(), div = zeros(), base = zeros(), balance = zeros(), dscr = zeros(), ltv = zeros(), lev = zeros(), unl = zeros(), fee = zeros(), refi = zeros();
  const covers: number[] = []; let bal = loan, called = equity, refiNet = 0;
  unl[0] = -(uses - loan * v.arr_fee); lev[0] = -equity; balance[0] = loan;
  const exitNoi = sum(v.exit_basis === 1 ? noi : norm, H + 1, H + 13), gross = Math.max(0, exitNoi) / y, netSale = gross * (1 - v.exit_cost), cgt = v.cgt * Math.max(0, netSale - uses);
  for (let m = 1; m <= H; m++) {
    const late = matures && m > R, rate = (late ? rate2 : rate1) / 12, intr = bal * rate;
    const rem = late ? v.amort_years * 12 - (m - R - 1) : m <= v.io_months ? null : v.amort_years * 12 - (m - v.io_months - 1);
    const prin = rem === null ? 0 : Math.min(bal, pmt(rate, rem, bal) - intr), service = intr + prin;
    const cover = service > 1e-6 ? fwd[m] / (12 * service) : null;
    const sw = cover !== null && cover < v.sweep_dscr ? Math.min(bal - prin, v.sweep_pct * Math.max(0, ncf[m] - service)) : 0;
    ltv[m] = val(m) > 0 ? bal / val(m) : bal > 1e-6 ? 9.99 : 0; bal -= prin + sw;
    if (matures && m === R) { const nl = v.refi_on ? Math.min(...size(fwd[m + 1], val(m + 1), rate2)) : 0; refi[m] = nl - bal - nl * v.arr_fee; refiNet = refi[m]; bal = nl; }
    tax[m] = v.income_tax * Math.max(0, noi[m] - intr - (v.depreciation * price) / 12); fee[m] = (v.am_fee * equity) / 12;
    unl[m] = ncf[m]; lev[m] = ncf[m] - service - sw + refi[m] - tax[m];
    div[m] = ncf[m] - service - sw - tax[m] - fee[m]; base[m] = called; called += Math.max(0, -refi[m]);
    interest[m] = intr; principal[m] = prin; ds[m] = service; sweep[m] = sw; if (cover !== null) covers.push(cover); dscr[m] = cover ?? NaN; balance[m] = bal;
    if (m === H) { unl[m] += netSale; lev[m] += netSale - bal - cgt; bal = 0; }
  }

  const inv = zeros(), gp = zeros(); let b1 = 0, b2 = 0, cin = 0, cinv = 0, cgp = 0;
  const h1 = (1 + v.pref) ** (1 / 12), h2 = (1 + v.hurdle2) ** (1 / 12), p1 = v.promote1, p2 = v.promote2, c = v.catchup;
  for (let m = 0; m <= H; m++) {
    const q = lev[m] - fee[m], con = Math.max(0, -q), av = Math.max(0, q);
    b1 = b1 * h1 + con; b2 = b2 * h2 + con; cin += con;
    const a1 = Math.min(av, b1); b1 -= a1; let left = av - a1;
    const prof = Math.max(0, cinv + a1 - cin), cu = c > p1 ? Math.min(left, Math.max(0, (p1 * (prof + cgp) - cgp) / (c - p1))) : 0; left -= cu;
    const a2 = Math.min(left, Math.max(0, b2 - a1 - cu * (1 - c)) / (1 - p1)); left -= a2;
    gp[m] = cu * c + a2 * p1 + left * p2; const i = av - gp[m]; b2 -= i; cinv += i; cgp += gp[m]; inv[m] = i - con;
  }
  const cut = (a: number[]) => a.slice(0, H + 1), neg = (a: number[]) => -a.reduce((t, q) => t + Math.min(0, q), 0);
  const divYears: number[] = []; for (let a = 1; a <= H; a += 12) divYears.push(sum(div, a, a + 12) / (sum(base, a, a + 12) / 12));
  const y1 = sum(noi, 1, 13), out = neg(inv);
  return {
    H, divYears, m: { rent, free, gvac, other, recov, egi, opx, noi, lcap, capex, ncf, interest, principal, ds, sweep, tax, fee, div, refi, unl, lev, gp, inv, balance, dscr, ltv, occ },
    s: {
      price, uses, loan, equity, ltv_test: tests[0], dscr_test: tests[1], dy_test: tests[2], noi1: y1, entry_yield: y1 / price, yoc: y1 / uses, exit_noi: exitNoi, exit_value: gross, net_sale: netSale, exit_yield: y,
      unlev_irr: irr ? irrAnnual(cut(unl)) : null, lev_irr: irr ? irrAnnual(cut(lev)) : null, net_irr: irr ? irrAnnual(cut(inv)) : null, net_em: out > 0 ? inv.reduce((t, q) => t + Math.max(0, q), 0) / out : null,
      promote: sum(gp), min_dscr: covers.length ? Math.min(...covers) : null, max_ltv: Math.max(0, ...ltv.slice(1, H + 1)), refi_net: refiNet, peak_equity: neg(lev),
      div_avg: sum(div) / (sum(base) / 12), div_y1: divYears[0], div_min: Math.min(...divYears), div_below: divYears.filter((q) => q < v.t_div).length,
    },
  };
}

/** Highest price, from 90% below to double the asking price, that still meets the dividend hurdle. */
export function solvePrice(d: Model, metric: "div_avg" | "div_min", scen = 0): number | null {
  const ok = (k: number) => run(d, scen, { price: k }, false).s[metric] >= d.v.t_div;
  let lo = -0.9, hi = 1; if (!ok(lo)) return null; if (ok(hi)) return d.v.price * 2;
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; }
  return d.v.price * (1 + lo);
}

export interface YearRow { year: number; [k: string]: number }
const FLOWS = ["rent", "free", "gvac", "other", "recov", "egi", "opx", "noi", "lcap", "capex", "ncf", "interest", "principal", "ds", "sweep", "tax", "fee", "div", "refi", "lev", "gp", "inv"];
export function annual(r: Run): YearRow[] {
  return r.divYears.map((dy, i) => {
    const a = 1 + i * 12, o: YearRow = { year: i + 1, yield: dy, balance: r.m.balance[a + 11], dscr: r.m.dscr[a], ltv: r.m.ltv[a], occ: sum(r.m.occ, a, a + 12) / 12 };
    for (const k of FLOWS) o[k] = sum(r.m[k], a, a + 12); return o;
  });
}
