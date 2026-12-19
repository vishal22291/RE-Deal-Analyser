"""Input registry, document loading, provenance and data reconciliation.

Every model input is declared once in SPEC. The Python engine and the Excel
workbook both read from it, so they cannot drift apart.
"""
from __future__ import annotations
import calendar, datetime as dt, json, re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

DEFAULT = "DEFAULT - not evidenced"
P, N, I, T, D = "pct", "num", "int", "text", "date"

# key, section, label, default, format, critical (must be evidenced before IC), note
SPEC: list[tuple] = [
 ("deal_name","General","Deal name","Unnamed deal",T,False,""),
 ("asset_class","General","Asset class","n/a",T,False,""),
 ("currency","General","Local currency","LCY",T,True,"ISO code of the rent roll and price"),
 ("close_date","General","Closing date (first of month)",None,D,True,"Month 1 is the closing month"),
 ("hold_years","General","Hold period (years, 1-10)",5,I,False,""),
 ("nla","General","Net lettable area (sqm)",0,N,True,""),

 ("price","Acquisition","Purchase price",0,N,True,""),
 ("transfer_tax","Acquisition","Transfer tax / registration fee (% price)",0.0,P,True,"Jurisdiction specific - confirm with counsel"),
 ("acq_cost","Acquisition","Other acquisition costs (% price)",0.02,P,False,"Legal, agent, valuation"),
 ("dd_cost","Acquisition","Due diligence budget",0,N,False,""),
 ("capex_initial","Acquisition","Capex funded at closing",0,N,False,"From the technical DD report"),

 ("erv_growth","Leasing","Market rent (ERV) growth p.a.",0.02,P,True,""),
 ("renewal_prob","Leasing","Renewal probability",0.60,P,False,""),
 ("downtime","Leasing","Downtime if tenant leaves (months)",9,N,False,"Weighted by (1 - renewal probability)"),
 ("leaseup","Leasing","Lease-up of currently vacant space (months)",12,N,False,"Not probability weighted"),
 ("rf_new","Leasing","Rent-free, new lease (months)",3,N,False,""),
 ("rf_renew","Leasing","Rent-free, renewal (months)",1,N,False,""),
 ("ti_new","Leasing","Fit-out contribution, new lease (per sqm)",0,N,True,""),
 ("ti_renew","Leasing","Fit-out contribution, renewal (per sqm)",0,N,False,""),
 ("lc_new","Leasing","Letting fee, new lease (% first-year rent)",0.10,P,False,""),
 ("lc_renew","Leasing","Letting fee, renewal (% first-year rent)",0.05,P,False,""),
 ("new_term","Leasing","New lease term (years)",5,I,False,""),
 ("new_esc","Leasing","Fixed annual step in new leases",0.0,P,False,""),
 ("gen_vac","Leasing","General vacancy and credit loss (% gross potential rent)",0.05,P,False,"Only the part not already covered by modelled voids is deducted"),
 ("other_inc","Leasing","Other income (% contract rent)",0.0,P,False,""),

 ("opex_growth","Operating","Operating cost growth p.a.",0.025,P,False,""),
 ("mgmt_fee","Operating","Property management fee (% EGI)",0.0,P,False,"Leave at 0% if already in the cost schedule"),
 ("capex_reserve","Operating","Capex reserve (per sqm p.a.)",0,N,True,""),

 ("debt_on","Debt","Use debt (1 = yes, 0 = no)",1,I,False,""),
 ("ltv_max","Debt","Maximum loan to value",0.55,P,True,""),
 ("size_dscr","Debt","Minimum DSCR for sizing",1.30,N,True,"On an amortising payment at the stressed rate"),
 ("size_dy","Debt","Minimum debt yield for sizing",0.09,P,False,""),
 ("base_rate","Debt","Base rate",0.04,P,True,""),
 ("margin","Debt","Margin",0.02,P,True,""),
 ("stress","Debt","Sizing rate stress",0.01,P,False,""),
 ("io_months","Debt","Interest-only period (months)",24,I,False,""),
 ("amort_years","Debt","Amortisation profile (years)",20,I,False,""),
 ("loan_term","Debt","Loan term (years)",5,I,False,""),
 ("arr_fee","Debt","Arrangement fee (% loan)",0.01,P,False,""),
 ("refi_on","Debt","Refinance if loan matures before exit (1/0)",1,I,False,"0 = equity repays the loan"),
 ("refi_rate","Debt","Refinancing all-in rate",0.065,P,False,"Amortises from day one"),
 ("cov_dscr","Debt","DSCR covenant",1.20,N,True,""),
 ("cov_ltv","Debt","LTV covenant",0.65,P,True,""),
 ("sweep_dscr","Debt","Cash sweep trigger (DSCR below)",1.25,N,False,""),
 ("sweep_pct","Debt","Share of surplus cash swept",1.0,P,False,""),

 ("exit_yield","Exit","Exit yield",0.08,P,True,"Applied to forward 12-month NOI"),
 ("exit_cost","Exit","Selling costs (% exit value)",0.015,P,False,""),
 ("exit_basis","Exit","Exit NOI (1 = forward cash NOI, 2 = normalised)",1,I,False,"2 replaces voids and rent-free with general vacancy"),

 ("income_tax","Tax, fees and FX","Income tax on property profit",0.0,P,True,"After interest and depreciation; losses are not carried forward"),
 ("depreciation","Tax, fees and FX","Tax depreciation (% price p.a.)",0.0,P,False,""),
 ("cgt","Tax, fees and FX","Tax on disposal gain",0.0,P,True,""),
 ("am_fee","Tax, fees and FX","Fund management fee (% initial equity p.a.)",0.01,P,False,""),
 ("fund_ccy","Tax, fees and FX","Fund reporting currency","LCY",T,False,""),
 ("fx_spot","Tax, fees and FX","FX at closing (fund currency per 1 local)",1.0,N,False,""),
 ("fx_drift","Tax, fees and FX","Annual FX move, local vs fund currency",0.0,P,False,"Negative = local currency weakens"),

 ("pref","Promote","Preferred return / hurdle 1",0.08,P,False,"Compounded monthly at the annual rate"),
 ("catchup","Promote","GP catch-up share",0.5,P,False,"0% = no catch-up"),
 ("promote1","Promote","Promote above hurdle 1",0.20,P,False,""),
 ("hurdle2","Promote","Hurdle 2",0.12,P,False,""),
 ("promote2","Promote","Promote above hurdle 2",0.30,P,False,""),

 ("t_div","IC hurdles","Minimum dividend yield, average over the hold",0.08,P,True,"Distributable cash after debt service, capex, tax and fund fee, over equity invested"),
]
KEYS = [s[0] for s in SPEC]

# Scenario deltas: base, upside, downside, severe
SCENARIOS = ["Base","Upside","Downside","Severe"]
SCEN_SPEC: list[tuple] = [
 ("d_erv","Market rent level (change, %)",P,[0,0.05,-0.10,-0.20]),
 ("d_growth","ERV growth p.a. (change)",P,[0,0.01,-0.01,-0.02]),
 ("d_renew","Renewal probability (change)",P,[0,0.10,-0.15,-0.30]),
 ("d_down","Downtime and lease-up (added months)",N,[0,-3,6,12]),
 ("d_opex","Operating cost growth p.a. (change)",P,[0,0,0.01,0.015]),
 ("d_rate","Interest rates (change)",P,[0,-0.005,0.01,0.02]),
 ("d_yield","Exit yield (change)",P,[0,-0.005,0.0075,0.015]),
]

MONTHS = {m.lower(): i for i, m in enumerate(calendar.month_abbr) if m}

def parse_date(v: Any) -> dt.date | None:
    """Month-end date from 'Dec-27', 'Dec 2027', '2027-12-31', '31/12/2027'.

    A bare year is read as 31 December. Unreadable non-empty text raises, because
    a silently dropped expiry makes a lease perpetual.
    """
    if v is None or str(v).strip().lower() in ("", "none", "n/a", "-", "nan", "null"):
        return None
    if isinstance(v, dt.datetime): v = v.date()
    if isinstance(v, dt.date): y, m = v.year, v.month
    else:
        s = str(v).strip()
        if   (r := re.match(r"^(\d{4})-(\d{1,2})(?:-\d{1,2})?(?:[T ].*)?$", s)): y, m = int(r[1]), int(r[2])
        elif (r := re.match(r"^\d{1,2}[/.](\d{1,2})[/.](\d{4})$", s)): y, m = int(r[2]), int(r[1])   # day first
        elif (r := re.match(r"^(?:\d{1,2}[ \-])?([A-Za-z]{3})[a-z]*[ \-',]*(\d{4}|\d{2})$", s)) and r[1].lower() in MONTHS:
            y, m = int(r[2]), MONTHS[r[1].lower()]
            if y < 100: y += 2000
        elif re.match(r"^\d{4}$", s): y, m = int(s), 12
        else: raise ValueError(f"Cannot read date {v!r}")
    if not 1 <= m <= 12: raise ValueError(f"Cannot read date {v!r}")
    return dt.date(y, m, calendar.monthrange(y, m)[1])

def number(v: Any) -> float | None:
    if v is None or isinstance(v, bool): return None
    if isinstance(v, (int, float)): return float(v)
    s = str(v).strip().lower().replace(",", "")
    mult = 1e9 if re.search(r"\d\s*(bn|billion)\b", s) else 1e6 if re.search(r"\d\s*(m|mn|million)\b", s) else 1
    r = re.search(r"-?\d+(?:\.\d+)?", s)
    return float(r[0]) * mult if r else None

@dataclass
class Tenant:
    name: str
    area: float
    rent: float = 0.0               # passing rent p.a.
    start: dt.date | None = None
    end: dt.date | None = None
    brk: dt.date | None = None
    use_break: int = 1              # 1 = assume a future break is exercised
    esc: float = 0.0                # contractual annual step
    erv: float = 0.0                # market rent per sqm p.a.
    net: int = 0                    # 1 = recovers its share of recoverable costs
    vacant: int = 0
    source: str = DEFAULT

@dataclass
class OpexLine:
    name: str
    amount: float
    recoverable: float = 0.0
    source: str = DEFAULT

@dataclass
class Deal:
    v: dict[str, Any]
    src: dict[str, str]
    tenants: list[Tenant]
    opex: list[OpexLine]
    scen: dict[str, list[float]]
    flags: list[tuple[str, str, str]] = field(default_factory=list)   # severity, topic, detail

    def defaults(self, critical_only: bool = False) -> list[str]:
        return [s[2] for s in SPEC if self.src[s[0]] == DEFAULT and (s[5] or not critical_only)]

def _first_of_month(d: dt.date) -> dt.date: return d.replace(day=1)

def load(deal_data: dict | None, assumptions: dict | None = None, today: dt.date | None = None) -> Deal:
    """Combine extracted documents with deal-team assumptions (the latter win)."""
    dd, a = deal_data or {}, assumptions or {}
    today = today or dt.date.today()
    v = {s[0]: s[3] for s in SPEC}; src = {k: DEFAULT for k in KEYS}
    src["t_div"] = "Fund hurdle, set by fund manager 19 Dec 2026"
    flags: list[tuple[str, str, str]] = []
    asm = dd.get("asset_summary", {})

    def put(k, val, s):
        if val is not None and val != "": v[k] = val; src[k] = s
    doc = "Document extract (asset_summary)"
    put("deal_name", asm.get("asset_name") or dd.get("deal_name"), doc)
    put("asset_class", asm.get("asset_class"), doc)
    put("nla", number(asm.get("nla_sqm")), doc)
    put("price", number(asm.get("asking_price")), doc + " - asking price")

    given = a.get("inputs", {})
    unknown = sorted(set(given) - set(KEYS))
    if unknown: raise ValueError(f"Unknown inputs in assumptions file: {', '.join(unknown)}")
    for k, x in given.items():
        if isinstance(x, dict): put(k, x.get("value"), x.get("source") or "Deal team")
        else: put(k, x, "Deal team")
    c = v["close_date"]
    v["close_date"] = _first_of_month(parse_date(c)) if c else _first_of_month((today.replace(day=1) + dt.timedelta(days=32)))
    for k, _, label, _, f, _, _ in SPEC:
        if f in (P, N, I):
            v[k] = float(v[k]) if f != I else int(v[k])
            if f == P and abs(v[k]) > 1: raise ValueError(f"{label}: enter percentages as fractions (0.08, not 8)")
    for k, lo, hi in [("hold_years",1,10),("new_term",1,30),("amort_years",1,40),("loan_term",1,30),("exit_basis",1,2)]:
        if not lo <= v[k] <= hi: raise ValueError(f"{k} must be between {lo} and {hi}")
    for k in ("price", "exit_yield", "size_dscr", "size_dy"):
        if v[k] <= 0: raise ValueError(f"{k} must be above zero; it was not found in the documents or assumptions")
    if v["promote1"] >= 1 or v["promote2"] >= 1: raise ValueError("Promote shares must be below 100%")
    if src["fund_ccy"] == DEFAULT: v["fund_ccy"] = v["currency"]

    raw = a.get("tenants") or dd.get("tenancy_schedule") or []
    tsrc = "Deal team" if a.get("tenants") else "Document extract (tenancy_schedule)"
    tenants: list[Tenant] = []
    for t in raw:
        nm = t.get("tenant") or t.get("name") or f"Tenant {len(tenants)+1}"
        ds = {}
        for k in ("lease_start", "lease_expiry", "break_option"):
            try: ds[k] = parse_date(t.get(k))
            except ValueError as e: raise ValueError(f"{nm}, {k}: {e}") from None
        area, rent = number(t.get("area_sqm")) or 0.0, number(t.get("annual_rent")) or 0.0
        erv = number(t.get("erv_psm"))
        if erv is None:
            erv = rent / area if area else 0.0
            flags.append(("High", "Market rent", f"{nm}: no ERV evidence, so market rent is set equal to passing rent ({erv:,.0f}/sqm). Reversion is unproven."))
        tenants.append(Tenant(nm, area, rent, ds["lease_start"], ds["lease_expiry"], ds["break_option"],
            int(t.get("assume_break", 1)), number(t.get("escalation")) or 0.0, erv,
            int(str(t.get("lease_type", "")).lower().startswith(("net", "nnn", "triple"))), int(t.get("vacant", 0)), t.get("source") or tsrc))
    if not tenants: raise ValueError("No rent roll found; the model will not invent tenants")
    leased = sum(t.area for t in tenants)
    if v["nla"] <= 0: v["nla"] = leased; src["nla"] = "Sum of rent roll areas"
    gap = v["nla"] - leased
    if gap > 0.5:
        e = sum(t.erv * t.area for t in tenants) / leased if leased else 0
        tenants.append(Tenant("Vacant space", gap, erv=e, vacant=1, source="NLA less rent roll area"))
    elif gap < -0.5: flags.append(("Critical", "Area", f"Rent roll area {leased:,.0f} sqm exceeds NLA {v['nla']:,.0f} sqm."))

    oraw = a.get("opex") or dd.get("opex_items") or []
    osrc = "Deal team" if a.get("opex") else "Document extract (opex_items)"
    opex: list[OpexLine] = []; stated_total = None
    for o in oraw:
        yrs = sorted((k for k in o if re.match(r"^FY\d{4}$", k)), reverse=True)
        amt = number(o.get("amount")) if "amount" in o else number(o[yrs[0]]) if yrs else None
        if amt is None: continue
        if o.get("is_total"): stated_total = abs(amt); continue
        rec = o.get("recoverable")
        opex.append(OpexLine(o.get("description") or o.get("name") or "Cost", abs(amt),
                             float(rec) if rec is not None else 0.0, osrc + (f", {yrs[0]}" if yrs else "")))
    if not opex: raise ValueError("No operating costs found; the model will not assume a cost ratio")
    if stated_total and abs(stated_total - sum(o.amount for o in opex)) > 1:
        flags.append(("High", "Operating costs", f"Cost lines sum to {sum(o.amount for o in opex):,.0f} but the stated total is {stated_total:,.0f}."))

    scen = {k: list(d) for k, _, _, d in SCEN_SPEC}
    for k, d in a.get("scenarios", {}).items():
        if k not in scen or len(d) != 4: raise ValueError(f"Scenario {k!r} must be a known driver with 4 values")
        scen[k] = [float(x) for x in d]
    deal = Deal(v, src, tenants, opex, scen, flags)
    _reconcile(deal, asm, leased)
    return deal

def _reconcile(d: Deal, asm: dict, leased: float) -> None:
    v, F = d.v, d.flags
    close = v["close_date"]
    for t in d.tenants:
        if t.vacant: continue
        if t.end is None: F.append(("Critical", "Lease terms", f"{t.name}: no expiry date. It is treated as expired at closing."))
        elif t.end < close: F.append(("Critical", "Lease terms", f"{t.name}: lease expired {t.end:%b %Y}, before closing. Income of {t.rent:,.0f} p.a. is not contracted; confirm holding-over or renewal."))
        if t.brk and t.brk < close: F.append(("Medium", "Lease terms", f"{t.name}: break date {t.brk:%b %Y} has passed. Confirm it was not exercised."))
        elif t.brk and t.use_break: F.append(("Medium", "Lease terms", f"{t.name}: break in {t.brk:%b %Y} is assumed exercised, subject to renewal probability."))
        if t.start and t.start >= close: F.append(("High", "Lease terms", f"{t.name}: lease starts after closing, but rent is modelled from month 1."))
    occ = number(asm.get("occupancy_pct"))
    if occ and v["nla"]:
        calc = leased / v["nla"] * 100
        if abs(calc - occ) > 0.5: F.append(("Medium", "Occupancy", f"Vendor states {occ:.1f}% but the rent roll supports {calc:.1f}%."))
    rent, cost = sum(t.rent for t in d.tenants), sum(o.amount for o in d.opex)
    y = (rent - cost) / v["price"]
    cap = number(asm.get("cap_rate_passing"))
    if cap:
        cap = cap / 100 if cap > 0.5 else cap
        if abs(cap - y) > 0.005:
            F.append(("Critical", "Entry yield", f"Vendor states a {cap:.2%} passing yield. Rent roll less costs gives {y:.2%}. At {cap:.2%} the income supports a price of {(rent-cost)/cap:,.0f}, not {v['price']:,.0f}."))
    if any(t.net for t in d.tenants) and not any(o.recoverable for o in d.opex):
        F.append(("High", "Recoveries", "Some leases are net, but no cost line is marked recoverable. No recovery income is modelled."))
    n = len(d.defaults(True))
    if n: F.append(("High", "Evidence", f"{n} critical inputs still use generic defaults. See the Inputs tab, 'Source' column."))
    order = {"Critical": 0, "High": 1, "Medium": 2}
    F.sort(key=lambda x: order[x[0]])

def load_path(path: str | Path, assumptions: str | Path | None = None) -> Deal:
    """Deal folder (output/deal_data.json, optional uw_assumptions.json) or one JSON file."""
    p = Path(path).expanduser()
    dd = {}
    if p.is_dir():
        f = p / "output" / "deal_data.json"
        if f.exists(): dd = json.loads(f.read_text())
        assumptions = assumptions or (p / "uw_assumptions.json" if (p / "uw_assumptions.json").exists() else None)
        if not dd and not assumptions: raise FileNotFoundError(f"No output/deal_data.json or uw_assumptions.json in {p}")
    else: assumptions = assumptions or p
    a = json.loads(Path(assumptions).expanduser().read_text()) if assumptions else {}
    return load(dd, a)
