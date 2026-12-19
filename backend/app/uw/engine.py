"""Plain-Python calculation of the deal, written separately from the Excel formulas.

Used to verify the workbook, fill the sensitivity grids and solve for price.
"""
from __future__ import annotations
import math
from dataclasses import dataclass, field
from .inputs import Deal

HMAX = 120            # longest hold, months
NM = HMAX + 12        # plus the forward year used at exit

def rnd(x: float) -> int: return int(math.floor(x + 0.5 + 1e-9))

def irr_annual(cf: list[float]) -> float | None:
    """Monthly cash flows -> effective annual IRR. None when there is no solution."""
    if not (any(c < 0 for c in cf) and any(c > 0 for c in cf)): return None
    f = lambda r: sum(c / (1 + r) ** i for i, c in enumerate(cf))
    grid = [-0.08 + 0.001 * i for i in range(200)]
    hits = []
    for lo, hi in zip(grid, grid[1:]):
        a, b = f(lo), f(hi)
        if a == 0: return (1 + lo) ** 12 - 1
        if a * b < 0: hits.append((lo, hi))
    if not hits: return None
    lo, hi = min(hits, key=lambda h: abs(h[0]))
    for _ in range(80):
        m = (lo + hi) / 2
        if f(lo) * f(m) <= 0: hi = m
        else: lo = m
    return (1 + (lo + hi) / 2) ** 12 - 1

def pmt(rate: float, n: float, pv: float) -> float:
    if n <= 0: return pv
    return pv / n if abs(rate) < 1e-12 else pv * rate / (1 - (1 + rate) ** -n)

def months_to(close, end) -> int:
    return 0 if end is None else max(0, (end.year - close.year) * 12 + end.month - close.month + 1)

@dataclass
class Result:
    s: dict[str, float | None]
    m: dict[str, list[float]] = field(default_factory=dict)

def run(d: Deal, scenario: int = 0, s_price=0.0, s_yield=0.0, s_growth=0.0, s_rate=0.0, s_down=0.0) -> Result:
    v = d.v; x = {k: a[scenario] for k, a in d.scen.items()}
    price = v["price"] * (1 + s_price)
    g = v["erv_growth"] + x["d_growth"] + s_growth
    ren = min(1.0, max(0.0, v["renewal_prob"] + x["d_renew"]))
    down = max(0.0, v["downtime"] + x["d_down"] + s_down)
    lup = max(0.0, v["leaseup"] + x["d_down"] + s_down)
    og = v["opex_growth"] + x["d_opex"]
    y = v["exit_yield"] + x["d_yield"] + s_yield
    dr = x["d_rate"] + s_rate
    rate1, rate2 = v["base_rate"] + v["margin"] + dr, v["refi_rate"] + dr
    H = v["hold_years"] * 12; T = v["new_term"] * 12
    Z = lambda: [0.0] * (NM + 1)
    rent, void, free, lcap, net_occ = Z(), Z(), Z(), Z(), Z()

    for t in d.tenants:
        if not t.area: continue
        end = t.end
        if t.brk and t.use_break and t.brk >= v["close_date"] and (end is None or t.brk < end): end = t.brk
        E = 0 if t.vacant else months_to(v["close_date"], end)
        D = rnd((1 - ren) * down); RF = rnd(ren * v["rf_renew"] + (1 - ren) * v["rf_new"])
        w = 0.0 if t.vacant else ren
        D0 = rnd(lup) if t.vacant else D
        RF0 = rnd(w * v["rf_renew"] + (1 - w) * v["rf_new"])
        age = 0
        if t.start: age = max(0, (v["close_date"].year - t.start.year) * 12 + v["close_date"].month - t.start.month)
        erv = t.erv * t.area * (1 + x["d_erv"])
        # walk the lease events forward rather than using the workbook's closed-form cycle
        m = 1
        while m <= min(E, NM):
            rent[m] += t.rent / 12 * (1 + t.esc) ** ((m - 1 + age) // 12 - age // 12)
            net_occ[m] += t.area * t.net; m += 1
        first = True
        while m <= NM:
            for _ in range(D0 if first else D):
                if m > NM: break
                void[m] += erv / 12 * (1 + g) ** ((m - 1) / 12); m += 1
            if m > NM: break
            ws = w if first else ren; rf = RF0 if first else RF
            r0 = erv / 12 * (1 + g) ** ((m - 1) / 12)
            lcap[m] += (t.area * (ws * v["ti_renew"] + (1 - ws) * v["ti_new"]) * (1 + og) ** ((m - 1) / 12)
                        + (ws * v["lc_renew"] + (1 - ws) * v["lc_new"]) * r0 * 12)
            for k in range(T):
                if m > NM: break
                r = r0 * (1 + v["new_esc"]) ** (k // 12)
                rent[m] += r; net_occ[m] += t.area * t.net
                if k < rf: free[m] += r
                m += 1
            first = False

    ox, rec = sum(o.amount for o in d.opex), sum(o.amount * o.recoverable for o in d.opex)
    noi, norm, ncf, egi, opx, gv_l, recov, other = (Z() for _ in range(8))
    for m in range(1, NM + 1):
        inf = (1 + og) ** ((m - 1) // 12) / 12
        gv = max(0.0, v["gen_vac"] * (rent[m] + void[m]) - void[m])
        recov[m] = rec * inf * net_occ[m] / v["nla"]; other[m] = v["other_inc"] * rent[m]; gv_l[m] = gv
        egi[m] = rent[m] - free[m] - gv + other[m] + recov[m]
        opx[m] = ox * inf + v["mgmt_fee"] * egi[m]
        noi[m] = egi[m] - opx[m]
        norm[m] = noi[m] + free[m] + gv + void[m] - v["gen_vac"] * (rent[m] + void[m])
        ncf[m] = noi[m] - lcap[m] - v["capex_reserve"] * v["nla"] * inf
    fwd = Z()
    for m in range(1, HMAX + 2): fwd[m] = sum(noi[m:m + 12])
    val = lambda m: max(0.0, fwd[m]) / y

    def size(n0, value, rate):
        k = 12 * pmt((rate + v["stress"]) / 12, v["amort_years"] * 12, 1.0)
        n0 = max(0.0, n0)
        return (v["ltv_max"] * value, n0 / (v["size_dscr"] * k), n0 / v["size_dy"])
    tests = size(fwd[1], price, rate1)
    loan = min(tests) if v["debt_on"] else 0.0
    R = v["loan_term"] * 12
    matures = v["debt_on"] and R < H
    uses = price * (1 + v["transfer_tax"] + v["acq_cost"]) + v["dd_cost"] + v["capex_initial"] + loan * v["arr_fee"]
    equity = uses - loan

    bal, lev, unl, dscr, ltv, balances, ds_l, sweep_l = loan, Z(), Z(), Z(), Z(), Z(), Z(), Z()
    unl[0] = -(uses - loan * v["arr_fee"]); lev[0] = -equity; balances[0] = loan
    ex_noi = sum(noi[H + 1:H + 13]) if v["exit_basis"] == 1 else sum(norm[H + 1:H + 13])
    gross = max(0.0, ex_noi) / y; net_sale = gross * (1 - v["exit_cost"])
    cgt = v["cgt"] * max(0.0, net_sale - uses)
    taxes = Z(); refi_net = 0.0; div, base = Z(), Z(); called = equity
    for m in range(1, H + 1):
        rate = (rate2 if matures and m > R else rate1) / 12
        intr = bal * rate
        if matures and m > R: rem = v["amort_years"] * 12 - (m - R - 1)
        elif m <= v["io_months"]: rem = None
        else: rem = v["amort_years"] * 12 - (m - v["io_months"] - 1)
        prin = 0.0 if rem is None else min(bal, pmt(rate, rem, bal) - intr)
        ds = intr + prin
        cover = fwd[m] / (12 * ds) if ds > 1e-6 else None
        sweep = min(bal - prin, v["sweep_pct"] * max(0.0, ncf[m] - ds)) if cover is not None and cover < v["sweep_dscr"] else 0.0
        lt = bal / val(m) if val(m) > 0 else (9.99 if bal > 1e-6 else 0.0)
        bal = bal - prin - sweep
        rn = 0.0
        if matures and m == R:
            new = min(size(fwd[m + 1], val(m + 1), rate2)) if v["refi_on"] else 0.0
            rn = new - bal - new * v["arr_fee"]; refi_net = rn; bal = new
        taxes[m] = v["income_tax"] * max(0.0, noi[m] - intr - v["depreciation"] * price / 12)
        unl[m] = ncf[m]; lev[m] = ncf[m] - ds - sweep + rn - taxes[m]
        div[m] = ncf[m] - ds - sweep - taxes[m] - v["am_fee"] * equity / 12     # excludes sale and refinancing proceeds
        base[m] = called; called += max(0.0, -rn)
        dscr[m] = cover; ltv[m] = lt; ds_l[m] = ds; sweep_l[m] = sweep
        if m == H:
            unl[m] += net_sale; lev[m] += net_sale - bal - cgt; taxes[m] += cgt; bal = 0.0
        balances[m] = bal

    # fee and promote
    inv, gp = Z(), Z(); b1 = b2 = cin = cinv = cgp = 0.0
    h1, h2 = (1 + v["pref"]) ** (1 / 12), (1 + v["hurdle2"]) ** (1 / 12)
    p1, p2, c = v["promote1"], v["promote2"], v["catchup"]
    for m in range(0, H + 1):
        n = lev[m] - (v["am_fee"] * equity / 12 if m else 0.0)
        con, av = max(0.0, -n), max(0.0, n)
        b1, b2, cin = b1 * h1 + con, b2 * h2 + con, cin + con
        a1 = min(av, b1); b1 -= a1; left = av - a1
        prof = max(0.0, cinv + a1 - cin)
        cu = min(left, max(0.0, (p1 * (prof + cgp) - cgp) / (c - p1))) if c > p1 else 0.0
        left -= cu
        need = max(0.0, b2 - a1 - cu * (1 - c))
        a2 = min(left, need / (1 - p1)); left -= a2
        gp[m] = cu * c + a2 * p1 + left * p2
        i = av - gp[m]; b2 = b2 - i; cinv += i; cgp += gp[m]
        inv[m] = i - con
    fxs = [v["fx_spot"] * (1 + v["fx_drift"]) ** (m / 12) for m in range(NM + 1)]
    em = lambda cf: (sum(q for q in cf if q > 0) / -sum(q for q in cf if q < 0)) if any(q < 0 for q in cf) else None
    cov = [q for q in dscr[1:H + 1] if q is not None]
    y1 = sum(noi[1:13])
    dy = [sum(div[a:a + 12]) / (sum(base[a:a + 12]) / 12) for a in range(1, H + 1, 12)]
    s = dict(price=price, uses=uses, loan=loan, equity=equity, ltv_test=tests[0], dscr_test=tests[1], dy_test=tests[2],
        noi1=y1, entry_yield=y1 / price, yoc=y1 / uses, exit_noi=ex_noi, exit_value=gross, net_sale=net_sale,
        unlev_irr=irr_annual(unl[:H + 1]), lev_irr=irr_annual(lev[:H + 1]), net_irr=irr_annual(inv[:H + 1]),
        fund_irr=irr_annual([a * b for a, b in zip(inv, fxs)][:H + 1]),
        unlev_em=em(unl), lev_em=em(lev), net_em=em(inv), promote=sum(gp),
        div_avg=sum(div) / (sum(base) / 12), div_y1=dy[0], div_min=min(dy), div_below=sum(q < v["t_div"] for q in dy),
        min_dscr=min(cov) if cov else None, max_ltv=max(ltv[1:H + 1]), refi_net=refi_net, peak_equity=-sum(q for q in lev if q < 0))
    return Result(s, dict(rent=rent, void=void, free=free, lcap=lcap, noi=noi, ncf=ncf, fwd=fwd, bal=balances, lev=lev, unl=unl, inv=inv, gp=gp, tax=taxes, ds=ds_l, sweep=sweep_l))

def solve_price(d: Deal, metric: str, target: float, scenario: int = 0) -> float | None:
    """Highest price (within -90% to +100% of the asking price) that meets the target."""
    ok = lambda k: (r := run(d, scenario, s_price=k).s[metric]) is not None and r >= target
    lo, hi = -0.90, 1.0
    if not ok(lo): return None
    if ok(hi): return d.v["price"] * 2
    for _ in range(40):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if ok(mid) else (lo, mid)
    return d.v["price"] * (1 + lo)
