// Deal data model, input list and source-data checks.
// Input names, defaults and rules mirror backend/app/uw/inputs.py; tests/parity keeps them equal.

export type Kind = "pct" | "num" | "int" | "flag" | "text" | "date";
export interface Spec { key: string; group: string; label: string; def: number | string; kind: Kind; critical: boolean; note?: string; unit?: string }

const s = (group: string, key: string, label: string, def: number | string, kind: Kind, critical = false, note?: string, unit?: string): Spec =>
  ({ key, group, label, def, kind, critical, note, unit });

export const SPEC: Spec[] = [
  s("Deal", "deal_name", "Deal name", "Untitled deal", "text"),
  s("Deal", "asset_class", "Asset class", "Office", "text"),
  s("Deal", "currency", "Currency", "OMR", "text", true),
  s("Deal", "close_date", "Closing month", "", "date", true, "Month 1 of the cash flow"),
  s("Deal", "hold_years", "Hold period", 5, "int", false, undefined, "years"),
  s("Deal", "nla", "Net lettable area", 0, "num", true, "Area not on the rent roll is treated as vacant", "sqm"),
  s("Deal", "t_div", "Dividend yield hurdle", 0.08, "pct"),

  s("Purchase", "price", "Purchase price", 0, "num", true),
  s("Purchase", "transfer_tax", "Transfer tax", 0, "pct", true, "Confirm with counsel"),
  s("Purchase", "acq_cost", "Other purchase costs", 0.02, "pct"),
  s("Purchase", "dd_cost", "Due diligence budget", 0, "num"),
  s("Purchase", "capex_initial", "Capex at closing", 0, "num"),

  s("Leasing", "erv_growth", "Market rent growth", 0.02, "pct", true, undefined, "% a year"),
  s("Leasing", "renewal_prob", "Chance of renewal", 0.6, "pct"),
  s("Leasing", "downtime", "Void if a tenant leaves", 9, "num", false, "Weighted by the chance of leaving", "months"),
  s("Leasing", "leaseup", "Lease-up of vacant space", 12, "num", false, undefined, "months"),
  s("Leasing", "rf_new", "Rent-free, new lease", 3, "num", false, undefined, "months"),
  s("Leasing", "rf_renew", "Rent-free, renewal", 1, "num", false, undefined, "months"),
  s("Leasing", "ti_new", "Fit-out, new lease", 0, "num", true, undefined, "per sqm"),
  s("Leasing", "ti_renew", "Fit-out, renewal", 0, "num", false, undefined, "per sqm"),
  s("Leasing", "lc_new", "Letting fee, new lease", 0.1, "pct", false, undefined, "% of year 1 rent"),
  s("Leasing", "lc_renew", "Letting fee, renewal", 0.05, "pct", false, undefined, "% of year 1 rent"),
  s("Leasing", "new_term", "New lease term", 5, "int", false, undefined, "years"),
  s("Leasing", "new_esc", "Annual step in new leases", 0, "pct"),
  s("Leasing", "gen_vac", "General vacancy and credit loss", 0.05, "pct", false, "Only what modelled voids do not already cover"),
  s("Leasing", "other_inc", "Other income", 0, "pct", false, undefined, "% of rent"),

  s("Running costs", "opex_growth", "Cost growth", 0.025, "pct", false, undefined, "% a year"),
  s("Running costs", "mgmt_fee", "Property management fee", 0, "pct", false, "Leave at 0 if it is in the cost list", "% of income"),
  s("Running costs", "capex_reserve", "Capex reserve", 0, "num", true, undefined, "per sqm a year"),

  s("Debt", "debt_on", "Use debt", 1, "flag"),
  s("Debt", "ltv_max", "Maximum loan to value", 0.55, "pct", true),
  s("Debt", "size_dscr", "Minimum DSCR for sizing", 1.3, "num", true, "On amortising payments at the stressed rate", "x"),
  s("Debt", "size_dy", "Minimum debt yield", 0.09, "pct"),
  s("Debt", "base_rate", "Base rate", 0.04, "pct", true),
  s("Debt", "margin", "Margin", 0.02, "pct", true),
  s("Debt", "stress", "Rate stress for sizing", 0.01, "pct"),
  s("Debt", "io_months", "Interest-only period", 24, "int", false, undefined, "months"),
  s("Debt", "amort_years", "Amortisation", 20, "int", false, undefined, "years"),
  s("Debt", "loan_term", "Loan term", 5, "int", false, undefined, "years"),
  s("Debt", "arr_fee", "Arrangement fee", 0.01, "pct"),
  s("Debt", "refi_on", "Refinance at maturity", 1, "flag", false, "Off: equity repays the loan"),
  s("Debt", "refi_rate", "Refinancing rate", 0.065, "pct"),
  s("Debt", "cov_dscr", "DSCR covenant", 1.2, "num", true, undefined, "x"),
  s("Debt", "cov_ltv", "LTV covenant", 0.65, "pct", true),
  s("Debt", "sweep_dscr", "Cash sweep below DSCR", 1.25, "num", false, undefined, "x"),
  s("Debt", "sweep_pct", "Cash swept", 1, "pct"),

  s("Exit", "exit_yield", "Exit yield", 0.08, "pct", true),
  s("Exit", "exit_cost", "Selling costs", 0.015, "pct"),
  s("Exit", "exit_basis", "Exit income basis", 1, "int", false, "1: next 12 months' cash income. 2: normalised for voids"),

  s("Tax and fees", "income_tax", "Income tax", 0, "pct", true, "After interest and depreciation, no loss carry-forward"),
  s("Tax and fees", "depreciation", "Tax depreciation", 0, "pct", false, undefined, "% of price a year"),
  s("Tax and fees", "cgt", "Tax on sale gain", 0, "pct", true),
  s("Tax and fees", "am_fee", "Fund management fee", 0.01, "pct", false, undefined, "% of equity a year"),
  s("Tax and fees", "pref", "Preferred return", 0.08, "pct"),
  s("Tax and fees", "catchup", "Manager catch-up", 0.5, "pct"),
  s("Tax and fees", "promote1", "Promote above preferred return", 0.2, "pct"),
  s("Tax and fees", "hurdle2", "Second hurdle", 0.12, "pct"),
  s("Tax and fees", "promote2", "Promote above second hurdle", 0.3, "pct"),
];
export const GROUPS = [...new Set(SPEC.map((x) => x.group))];
const BY_KEY = new Map(SPEC.map((x) => [x.key, x]));

export const SCENARIOS = ["Base", "Upside", "Downside", "Severe"] as const;
export interface Driver { key: string; label: string; kind: "pct" | "num"; def: number[] }
export const DRIVERS: Driver[] = [
  { key: "d_erv", label: "Market rent level", kind: "pct", def: [0, 0.05, -0.1, -0.2] },
  { key: "d_growth", label: "Market rent growth", kind: "pct", def: [0, 0.01, -0.01, -0.02] },
  { key: "d_renew", label: "Chance of renewal", kind: "pct", def: [0, 0.1, -0.15, -0.3] },
  { key: "d_down", label: "Voids and lease-up, months", kind: "num", def: [0, -3, 6, 12] },
  { key: "d_opex", label: "Cost growth", kind: "pct", def: [0, 0, 0.01, 0.015] },
  { key: "d_rate", label: "Interest rates", kind: "pct", def: [0, -0.005, 0.01, 0.02] },
  { key: "d_yield", label: "Exit yield", kind: "pct", def: [0, -0.005, 0.0075, 0.015] },
];

export interface TenantRow {
  id: string; tenant: string; area_sqm: number; annual_rent: number; erv_psm: number | null;
  lease_start: string; lease_expiry: string; break_option: string; assume_break: number;
  escalation: number; lease_type: "Net" | "Gross"; vacant: number;
}
export interface CostRow { id: string; name: string; amount: number; recoverable: number }
export interface Photo { id: string; caption: string; data?: string }          // data: JPEG data URL
export interface Place { id: string; name: string; kind: PlaceKind; lat: number; lng: number; km: number; on: boolean }
export type PlaceKind = "road" | "airport" | "port" | "retail" | "business" | "health" | "education" | "hotel" | "transit" | "landmark";
export interface Comp { id: string; name: string; type: "Sale" | "Letting"; date: string; price: string; metric: string; source: string }
/** Everything used only in the investment memorandum. All of it is optional. */
export interface Memo {
  preparedBy: string; address: string; city: string; seller: string; tenure: string; yearBuilt: string;
  description: string; thesis: string; market: string; locationNotes: string; decision: string; conditions: string; nextSteps: string;
  pin: { lat: number; lng: number } | null; places: Place[]; comps: Comp[]; photos: Photo[];
}
export interface DealFile {
  version: 2; im: Memo; inputs: Record<string, number | string>; confirmed: string[];
  tenants: TenantRow[]; opex: CostRow[]; scenarios: Record<string, number[]>;
}

export const DECISIONS = ["", "Approve", "Approve subject to conditions", "Defer", "Decline"];
export const blankMemo = (): Memo => ({ preparedBy: "", address: "", city: "", seller: "", tenure: "", yearBuilt: "", description: "", thesis: "", market: "", locationNotes: "", decision: "", conditions: "", nextSteps: "", pin: null, places: [], comps: [], photos: [] });

let n = 0;
export const uid = () => `r${Date.now().toString(36)}${(n++).toString(36)}`;
export const blankTenant = (): TenantRow => ({ id: uid(), tenant: "", area_sqm: 0, annual_rent: 0, erv_psm: null, lease_start: "", lease_expiry: "", break_option: "", assume_break: 1, escalation: 0, lease_type: "Gross", vacant: 0 });

function nextMonth(): string { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; }
export function newDeal(): DealFile {
  return {
    version: 2, im: blankMemo(), inputs: { ...Object.fromEntries(SPEC.map((x) => [x.key, x.def])), close_date: nextMonth() }, confirmed: ["t_div"],
    tenants: [blankTenant()], opex: [{ id: uid(), name: "Operating costs", amount: 0, recoverable: 0 }],
    scenarios: Object.fromEntries(DRIVERS.map((d) => [d.key, [...d.def]])),
  };
}
export function exampleDeal(): DealFile {
  const d = newDeal();
  const set = {
    deal_name: "Example office", asset_class: "Office", currency: "OMR", close_date: "2027-01", hold_years: 7, nla: 10000,
    price: 9000000, transfer_tax: 0.03, acq_cost: 0.015, dd_cost: 60000, capex_initial: 150000, erv_growth: 0.02, ti_new: 40, ti_renew: 10,
    capex_reserve: 2, ltv_max: 0.55, size_dscr: 1.3, base_rate: 0.04, margin: 0.02, cov_dscr: 1.2, cov_ltv: 0.65, exit_yield: 0.085, exit_basis: 2,
    income_tax: 0.15, depreciation: 0.04, cgt: 0.15, loan_term: 5,
  };
  Object.assign(d.inputs, set); d.confirmed = [...Object.keys(set), "t_div"];
  const t = (tenant: string, area_sqm: number, annual_rent: number, erv_psm: number, lease_start: string, lease_expiry: string, o: Partial<TenantRow> = {}): TenantRow =>
    ({ ...blankTenant(), tenant, area_sqm, annual_rent, erv_psm, lease_start, lease_expiry, ...o });
  d.tenants = [
    t("Ministry tenant", 4000, 440000, 115, "Jan 2024", "Dec 2031", { escalation: 0.02, lease_type: "Net" }),
    t("Bank branch", 1500, 210000, 130, "Jul 2023", "Jun 2028"),
    t("Engineering firm", 2000, 220000, 118, "Apr 2025", "Mar 2030", { break_option: "Mar 2029" }),
    t("Law firm", 1500, 180000, 112, "Oct 2022", "Sep 2029", { lease_type: "Net" }),
  ];
  d.opex = [["Facilities management", 95000, 0.8], ["Utilities", 45000, 0.8], ["Insurance", 15000, 0.5], ["Property management", 25000, 0]]
    .map(([name, amount, recoverable]) => ({ id: uid(), name: name as string, amount: amount as number, recoverable: recoverable as number }));
  return d;
}

const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** Months since year 0. null = blank, NaN = unreadable. */
export function parseMonth(v: string): number | null {
  const t = (v ?? "").trim(); if (!t || t === "-" || /^(n\/a|none)$/i.test(t)) return null;
  let m: RegExpMatchArray | null, y = NaN, mo = NaN;
  if ((m = t.match(/^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/))) { y = +m[1]; mo = +m[2]; }
  else if ((m = t.match(/^\d{1,2}[/.](\d{1,2})[/.](\d{4})$/))) { y = +m[2]; mo = +m[1]; }
  else if ((m = t.match(/^(?:\d{1,2}[ -])?([A-Za-z]{3})[a-z]*[ \-',]*(\d{4}|\d{2})$/)) && MON.includes(m[1].toLowerCase())) { y = +m[2]; if (y < 100) y += 2000; mo = MON.indexOf(m[1].toLowerCase()) + 1; }
  else if (/^\d{4}$/.test(t)) { y = +t; mo = 12; }
  return mo >= 1 && mo <= 12 ? y * 12 + mo - 1 : NaN;
}
export const monthLabel = (k: number) => `${MON[k % 12][0].toUpperCase()}${MON[k % 12].slice(1)} ${Math.floor(k / 12)}`;

export interface Tenant { name: string; area: number; rent: number; start: number | null; end: number | null; brk: number | null; useBreak: boolean; esc: number; erv: number; net: number; vacant: boolean }
export interface Model { v: Record<string, number>; close: number; currency: string; tenants: Tenant[]; opexTotal: number; opexRec: number; scen: Record<string, number[]> }
export interface Flag { level: "Critical" | "High" | "Medium"; text: string }

/** Validates the file. Returns a model, or the list of things to fix first. */
export function compile(d: DealFile): { model: Model | null; errors: string[]; flags: Flag[] } {
  const errors: string[] = [], flags: Flag[] = []; const v: Record<string, number> = {};
  for (const x of SPEC) if (!["text", "date"].includes(x.kind)) {
    const q = Number(d.inputs[x.key]); v[x.key] = q;
    if (!Number.isFinite(q)) errors.push(`${x.label}: enter a number.`);
    else if (x.kind === "pct" && Math.abs(q) > 1) errors.push(`${x.label}: must be 100% or less.`);
  }
  const range = (k: string, lo: number, hi: number) => { if (!(v[k] >= lo && v[k] <= hi)) errors.push(`${BY_KEY.get(k)!.label}: must be between ${lo} and ${hi}.`); };
  range("hold_years", 1, 10); range("new_term", 1, 30); range("amort_years", 1, 40); range("loan_term", 1, 30); range("exit_basis", 1, 2);
  for (const k of ["price", "exit_yield", "size_dscr", "size_dy"]) if (!(v[k] > 0)) errors.push(`${BY_KEY.get(k)!.label}: enter a value above zero.`);
  for (const k of ["downtime", "leaseup", "rf_new", "rf_renew", "ti_new", "ti_renew", "nla", "dd_cost", "capex_initial"]) if (v[k] < 0) errors.push(`${BY_KEY.get(k)!.label}: cannot be negative.`);
  if (v.promote1 >= 1 || v.promote2 >= 1) errors.push("Promote shares: must be below 100%.");
  const close = parseMonth(String(d.inputs.close_date));
  if (close === null || Number.isNaN(close)) errors.push("Closing month: enter a month such as Jan 2027.");

  const rows = d.tenants.filter((t) => t.tenant.trim() || t.area_sqm || t.annual_rent);
  const tenants: Tenant[] = rows.map((t, i) => {
    const name = t.tenant.trim() || `Tenant ${i + 1}`;
    const dt = (x: string, lab: string) => { const k = parseMonth(x); if (Number.isNaN(k)) errors.push(`${name}: cannot read the ${lab} "${x}". Use a month such as Dec 2027.`); return k; };
    if (!(t.area_sqm > 0)) errors.push(`${name}: enter an area.`);
    const erv = t.erv_psm ?? (t.area_sqm ? t.annual_rent / t.area_sqm : 0);
    if (t.erv_psm === null && !t.vacant) flags.push({ level: "High", text: `${name}: no market rent entered, so it is set to the passing rent. Any rental upside is unproven.` });
    if (t.vacant && t.erv_psm === null) errors.push(`${name}: enter a market rent for the vacant space.`);
    return { name, area: t.area_sqm, rent: t.vacant ? 0 : t.annual_rent, start: dt(t.lease_start, "lease start"), end: dt(t.lease_expiry, "lease expiry"), brk: dt(t.break_option, "break date"), useBreak: !!t.assume_break, esc: t.escalation, erv, net: t.lease_type === "Net" ? 1 : 0, vacant: !!t.vacant };
  });
  if (!tenants.length) errors.push("Rent roll: add at least one tenant or vacant unit.");
  const onRoll = tenants.reduce((a, t) => a + t.area, 0);
  if (!(v.nla > 0)) v.nla = onRoll;
  const gap = v.nla - onRoll;
  if (gap > 0.5 && tenants.length) tenants.push({ name: "Vacant space", area: gap, rent: 0, start: null, end: null, brk: null, useBreak: true, esc: 0, erv: tenants.reduce((a, t) => a + t.erv * t.area, 0) / onRoll, net: 0, vacant: true });
  else if (gap < -0.5) flags.push({ level: "Critical", text: `The rent roll adds to ${Math.round(onRoll).toLocaleString("en")} sqm, more than the ${Math.round(v.nla).toLocaleString("en")} sqm net lettable area.` });
  const costs = d.opex.filter((o) => o.name.trim() || o.amount);
  const opexTotal = costs.reduce((a, o) => a + o.amount, 0), opexRec = costs.reduce((a, o) => a + o.amount * o.recoverable, 0);
  if (!(opexTotal > 0)) errors.push("Running costs: enter at least one annual cost.");

  if (close !== null && !Number.isNaN(close)) for (const t of tenants) if (!t.vacant) {
    if (t.end === null) flags.push({ level: "Critical", text: `${t.name}: no lease expiry, so the lease is treated as already expired.` });
    else if (t.end < close) flags.push({ level: "Critical", text: `${t.name}: the lease expired in ${monthLabel(t.end)}, before closing. Its rent is not contracted. Confirm holding over or renewal.` });
    if (t.brk !== null && t.brk < close) flags.push({ level: "Medium", text: `${t.name}: the ${monthLabel(t.brk)} break has passed. Confirm it was not used.` });
    if (t.start !== null && t.start >= close) flags.push({ level: "High", text: `${t.name}: the lease starts at or after closing, but rent is counted from month 1.` });
  }
  if (tenants.some((t) => t.net) && opexRec === 0) flags.push({ level: "High", text: "Some leases are net, but no cost is marked recoverable, so no recoveries are counted." });
  const open = SPEC.filter((x) => x.critical && !d.confirmed.includes(x.key));
  if (open.length) flags.push({ level: "High", text: `${open.length} key assumption${open.length > 1 ? "s are" : " is"} still unconfirmed: ${open.map((x) => x.label.toLowerCase()).join(", ")}.` });
  const ord = { Critical: 0, High: 1, Medium: 2 }; flags.sort((a, b) => ord[a.level] - ord[b.level]);
  if (errors.length) return { model: null, errors, flags };
  return { model: { v, close: close!, currency: String(d.inputs.currency), tenants, opexTotal, opexRec, scen: d.scenarios }, errors, flags };
}

/** Reads a saved file, filling anything missing. Throws with a readable message if it is not a deal. */
export function readDeal(raw: unknown): DealFile {
  const x = raw as Partial<DealFile>;
  if (!x || typeof x !== "object" || !x.inputs || !Array.isArray(x.tenants) || !Array.isArray(x.opex)) throw new Error("This file is not a saved deal.");
  const b = newDeal(); const num = (q: unknown, f = 0) => (Number.isFinite(Number(q)) && q !== null && q !== "" ? Number(q) : f); const str = (q: unknown) => (q == null ? "" : String(q));
  for (const k of SPEC) if (x.inputs[k.key] !== undefined) b.inputs[k.key] = ["text", "date"].includes(k.kind) ? str(x.inputs[k.key]) : num(x.inputs[k.key], k.def as number);
  b.confirmed = Array.isArray(x.confirmed) ? x.confirmed.filter((k) => BY_KEY.has(k)) : [];
  b.tenants = x.tenants.map((t) => ({ id: uid(), tenant: str(t.tenant), area_sqm: num(t.area_sqm), annual_rent: num(t.annual_rent), erv_psm: t.erv_psm == null ? null : num(t.erv_psm), lease_start: str(t.lease_start), lease_expiry: str(t.lease_expiry), break_option: str(t.break_option), assume_break: num(t.assume_break, 1), escalation: num(t.escalation), lease_type: t.lease_type === "Net" ? "Net" : "Gross", vacant: num(t.vacant) }));
  b.opex = x.opex.map((o) => ({ id: uid(), name: str(o.name), amount: num(o.amount), recoverable: num(o.recoverable) }));
  for (const dr of DRIVERS) { const a = x.scenarios?.[dr.key]; if (Array.isArray(a) && a.length === 4) b.scenarios[dr.key] = a.map((q) => num(q)); }
  const m = x.im as Partial<Memo> | undefined;
  if (m && typeof m === "object") {
    for (const k of ["preparedBy", "address", "city", "seller", "tenure", "yearBuilt", "description", "thesis", "market", "locationNotes", "decision", "conditions", "nextSteps"] as const) b.im[k] = str(m[k]);
    if (!DECISIONS.includes(b.im.decision)) b.im.decision = "";
    if (m.pin && Number.isFinite(m.pin.lat) && Number.isFinite(m.pin.lng)) b.im.pin = { lat: m.pin.lat, lng: m.pin.lng };
    if (Array.isArray(m.places)) b.im.places = m.places.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng)).map((p) => ({ id: uid(), name: str(p.name), kind: p.kind, lat: p.lat, lng: p.lng, km: num(p.km), on: !!p.on }));
    if (Array.isArray(m.comps)) b.im.comps = m.comps.map((c) => ({ id: uid(), name: str(c.name), type: c.type === "Letting" ? "Letting" : "Sale", date: str(c.date), price: str(c.price), metric: str(c.metric), source: str(c.source) }));
    // only embedded JPEG data is accepted, never a link
    if (Array.isArray(m.photos)) b.im.photos = m.photos.slice(0, 24).map((p) => ({ id: str(p.id) || uid(), caption: str(p.caption), data: typeof p.data === "string" && p.data.startsWith("data:image/jpeg;base64,") ? p.data : undefined }));
  }
  return b;
}

/** Rows pasted from a spreadsheet: tenant, area, rent, market rent, start, expiry, break. */
export function pasteTenants(text: string): TenantRow[] {
  const num = (q?: string) => { const c = (q ?? "").replace(/[^\d.-]/g, ""); return c && Number.isFinite(+c) ? +c : NaN; };
  return text.split(/\r?\n/).map((l) => l.split("\t")).filter((c) => c.length >= 3 && Number.isFinite(num(c[1]))).map((c) => {
    const erv = num(c[3]), rent = num(c[2]), tenant = c[0].trim(), vac = /^vacant|^void/i.test(tenant);
    return { ...blankTenant(), tenant, area_sqm: num(c[1]), annual_rent: Number.isFinite(rent) ? rent : 0, erv_psm: Number.isFinite(erv) ? erv : null, lease_start: (c[4] ?? "").trim(), lease_expiry: (c[5] ?? "").trim(), break_option: (c[6] ?? "").trim(), vacant: vac ? 1 : 0 };
  });
}
