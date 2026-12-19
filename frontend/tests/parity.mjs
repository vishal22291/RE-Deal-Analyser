// Compares the browser calculation with the Python engine on random deals.
// node tests/parity.mjs [count]   (needs python3; run from frontend/)
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os"; import { join } from "node:path"; import { pathToFileURL } from "node:url";
const dir = mkdtempSync(join(tmpdir(), "uw-"));
await build({ stdin: { contents: 'export * from "./src/lib/deal"; export * from "./src/lib/engine"; export * from "./src/lib/api";', resolveDir: process.cwd() }, bundle: true, format: "esm", outfile: join(dir, "m.mjs"), define: { "process.env.NEXT_PUBLIC_API_URL": '""' } });
const { exampleDeal, compile, run, toPayload, solvePrice } = await import(pathToFileURL(join(dir, "m.mjs")).href);
let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = (a) => a[Math.floor(R() * a.length)], u = (a, b) => a + R() * (b - a), I = (a, b) => Math.floor(u(a, b + 1));
const deals = [exampleDeal()], N = +(process.argv[2] ?? 300);
for (let i = 0; i < N; i++) {
  const d = exampleDeal();
  Object.assign(d.inputs, { hold_years: I(1, 10), nla: pick([0, I(9000, 14000)]), price: u(3e6, 2e7), erv_growth: u(-0.03, 0.06), renewal_prob: R(), downtime: I(0, 24), leaseup: I(0, 30), rf_new: I(0, 8), rf_renew: I(0, 4), ti_new: u(0, 200), new_term: I(1, 8), new_esc: pick([0, 0.03]), gen_vac: u(0, 0.15), other_inc: u(0, 0.1),
    opex_growth: u(0, 0.05), mgmt_fee: u(0, 0.05), debt_on: pick([1, 1, 1, 0]), ltv_max: u(0.2, 0.75), base_rate: u(0, 0.08), io_months: I(0, 60), amort_years: I(3, 30), loan_term: I(1, 10), refi_on: pick([0, 1]), sweep_dscr: pick([0, 1.25, 4]), sweep_pct: R(), exit_yield: u(0.05, 0.12), exit_basis: pick([1, 2]),
    income_tax: u(0, 0.25), cgt: u(0, 0.2), am_fee: u(0, 0.02), catchup: pick([0, 0.5, 1]), promote1: u(0, 0.3), pref: u(0.05, 0.1) });
  for (const t of d.tenants) { t.area_sqm = I(300, 4000); t.annual_rent = I(20000, 600000); t.erv_psm = pick([null, u(60, 200)]); t.lease_start = `${I(2018, 2026)}-${String(I(1, 12)).padStart(2, "0")}`; t.lease_expiry = `${pick(["Jan", "Jun", "Dec"])}-${I(24, 40)}`; t.break_option = pick(["", "Mar-29", "Jun-25"]); t.escalation = pick([0, 0.025]); t.assume_break = pick([0, 1]); t.lease_type = pick(["Net", "Gross"]); }
  if (R() < 0.3) Object.assign(d.tenants[0], { vacant: 1, erv_psm: 100, annual_rent: 0 });
  deals.push(d);
}
const keys = ["uses", "loan", "equity", "noi1", "exit_noi", "exit_value", "unlev_irr", "lev_irr", "net_irr", "net_em", "promote", "min_dscr", "max_ltv", "peak_equity", "div_avg", "div_y1", "div_min", "div_below"];
writeFileSync(join(dir, "d.json"), JSON.stringify(deals.map(toPayload)));
const py = JSON.parse(execFileSync("python3", ["-c", `
import json,sys; sys.path.insert(0,"../backend")
from app.uw.inputs import load; from app.uw.engine import run, solve_price
o=[]
for i,a in enumerate(json.load(open(sys.argv[1]))):
    d=load({},a); o.append([run(d,k).s for k in range(4)]+[solve_price(d,"div_avg",d.v["t_div"]) if i<40 else None])
print(json.dumps(o))`, join(dir, "d.json")], { maxBuffer: 1e9 }).toString());
let n = 0; const bad = [], same = (a, b) => (a == null || b == null) ? (a ?? null) === (b ?? null) : Math.abs(a - b) <= Math.max(1e-6, Math.abs(b) * 1e-6);
deals.forEach((d, i) => {
  const { model, errors } = compile(d); if (!model) { bad.push([i, errors]); return; }
  for (let k = 0; k < 4; k++) { const s = run(model, k).s; for (const q of keys) { n++; if (!same(s[q], py[i][k][q])) bad.push([i, k, q, s[q], py[i][k][q]]); } }
  if (i < 40) { n++; const a = solvePrice(model, "div_avg"), b = py[i][4]; if (!(a === b || Math.abs(a - b) < 5)) bad.push([i, "price", a, b]); }
});
console.log(`${n} comparisons on ${deals.length} deals, ${bad.length} differences`); if (bad.length) { console.log(bad.slice(0, 15)); process.exit(1); }
writeFileSync(join(dir, "example.json"), JSON.stringify(toPayload(exampleDeal()), null, 1)); if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(toPayload(exampleDeal()), null, 1));
