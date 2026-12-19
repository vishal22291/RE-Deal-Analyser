"""Writes the live Excel model. Every calculated cell is a formula.

Values are cached by recalculating once in LibreOffice, so previews show numbers.
Sensitivity grids are native Excel data tables, added to the sheet XML at the end.
"""
from __future__ import annotations
import os, re, shutil, subprocess, tempfile, zipfile
from pathlib import Path
import openpyxl, xlsxwriter
from xlsxwriter.utility import xl_col_to_name as L, xl_rowcol_to_cell as RC
from .inputs import Deal, SPEC, SCEN_SPEC, SCENARIOS, DEFAULT, P, N, I, T, D
from .engine import run, solve_price, HMAX, NM

C0 = 4                                   # month 0 column (E)
NUM, PCT, MULT, DATE = '#,##0;(#,##0);"-"', '0.00%;(0.00%);"-"', '0.00"x"', 'mmm-yy'
NAVY, GREY, PALE, YEL = "#16294D", "#5F6B7A", "#EEF1F5", "#FFF9DB"
SPARE = 5

class Book:
    def __init__(self, path: Path, d: Deal, cache: dict | None):
        self.wb = xlsxwriter.Workbook(str(path)); self.d = d; self.cache = cache or {}
        self._f: dict = {}; self.tables: list[dict] = []; self.sheets: dict = {}
    def f(self, **k):
        key = tuple(sorted(k.items()))
        if key not in self._f: self._f[key] = self.wb.add_format({"font_name": "Arial", "font_size": 9, "valign": "vcenter", **k})
        return self._f[key]
    def sheet(self, name, title, note="", tab=NAVY):
        ws = self.wb.add_worksheet(name); self.sheets[name] = ws
        ws.hide_gridlines(2); ws.set_tab_color(tab); ws.set_default_row(14.5)
        ws.write(0, 0, title, self.f(bold=True, font_size=14, font_color=NAVY)); ws.set_row(0, 22)
        ws.write(1, 0, note, self.f(font_color=GREY, italic=True))
        ws.set_landscape(); ws.set_paper(9); ws.fit_to_pages(1, 0)
        return ws
    def F(self, ws, r, c, formula, **fmt):
        val = self.cache.get((ws.name, RC(r, c)), 0)
        ws.write_formula(r, c, formula, self.f(**fmt), "" if val is None else val)
    def head(self, ws, r, labels, c=0, **k):
        for i, x in enumerate(labels): ws.write(r, c + i, x, self.f(bold=True, font_color="#FFFFFF", bg_color=NAVY, text_wrap=True, align="left" if i == 0 and c == 0 else "center", **k))
    def name(self, n, ws, r, c): self.wb.define_name(n, f"='{ws.name}'!{RC(r, c, True, True)}")

FM = {P: PCT, N: '#,##0.00;(#,##0.00);"-"', I: "0", T: "@", D: "d mmm yyyy"}

def _nf(k, kind): return NUM if k in ("price", "nla", "dd_cost", "capex_initial", "ti_new", "ti_renew", "capex_reserve") else FM[kind]

def write(path: Path, d: Deal, cache: dict | None = None) -> list[dict]:
    b = Book(path, d, cache); v = d.v
    S = b.sheet("Summary", v["deal_name"], "")
    FL = b.sheet("Data flags", "Data flags", "Conflicts and gaps found in the source data when the model was built. Text does not update with the model.", "#B3261E")
    IN = b.sheet("Inputs", "Inputs", "Blue on yellow = editable. Amber source = generic default with no evidence behind it.", "#C9A227")
    RR = b.sheet("Rent roll", "Rent roll", f"Blue on yellow = editable. Use the {SPARE} blank rows to add tenants. Grey columns are calculated.", "#C9A227")
    OP = b.sheet("Opex", "Operating costs", "Annual cost in year 1. Recoverable share is charged to tenants on net leases, pro rata to occupied area.", "#C9A227")
    SC = b.sheet("Scenarios", "Scenarios and sensitivities", "Change the live case in the yellow cell. Grids are Excel data tables and recalculate with the model.", "#C9A227")
    CA = b.sheet("Capital", "Loan sizing, sources and uses", "")
    LE = b.sheet("Leases", "Lease-by-lease schedule (monthly)", "")
    MO = b.sheet("Cash flow", "Property cash flow (monthly)", "Runs 12 months past the longest hold to give forward NOI at exit.")
    DE = b.sheet("Debt", "Debt schedule (monthly)", "")
    WF = b.sheet("Promote", "Fund fee and promote (monthly)", "All equity is treated as one investor class; the GP column is promote only. GP co-investment ranks with investors.")
    AN = b.sheet("Annual", "Annual cash flow", "")
    CK = b.sheet("Checks", "Model integrity checks", "Every line must read OK.", "#2E7D32")
    inp = dict(font_color="#0000FF", bg_color=YEL, border=1, border_color="#D9D9D9")
    calc = dict(bg_color=PALE)
    F, w = b.F, lambda ws, r, c, x, **k: ws.write(r, c, x, b.f(**k))

    # ---------------- Inputs
    IN.set_column(0, 0, 50); IN.set_column(1, 1, 18); IN.set_column(2, 2, 42); IN.set_column(3, 3, 62)
    r, sec = 3, None
    for k, section, label, _, kind, crit, note in SPEC:
        if section != sec:
            r += 1 if sec else 0; b.head(IN, r, [section, "Value", "Source", "Note"]); r += 1; sec = section
        w(IN, r, 0, label + (" *" if crit else ""))
        fm = b.f(num_format=_nf(k, kind), align="right", **inp)
        if kind == D: IN.write_datetime(r, 1, __import__("datetime").datetime.combine(v[k], __import__("datetime").time()), fm)
        else: IN.write(r, 1, v[k], fm)
        dflt = d.src[k] == DEFAULT
        w(IN, r, 2, d.src[k], indent=1, font_color="#8A4B00" if dflt else GREY, bg_color="#FFE8C7" if dflt else "#FFFFFF")
        w(IN, r, 3, note, font_color=GREY)
        if k in ("debt_on", "refi_on"): IN.data_validation(r, 1, r, 1, {"validate": "list", "source": [0, 1]})
        if k == "exit_basis": IN.data_validation(r, 1, r, 1, {"validate": "list", "source": [1, 2]})
        if k == "hold_years": IN.data_validation(r, 1, r, 1, {"validate": "integer", "criteria": "between", "minimum": 1, "maximum": 10})
        b.name("in_" + k, IN, r, 1); r += 1
    w(IN, r + 1, 0, "* Critical: must be evidenced before investment committee.", font_color=GREY, italic=True)
    IN.freeze_panes(3, 1)

    # ---------------- Scenarios
    SC.set_column(0, 0, 44); SC.set_column(1, 12, 12.5)
    w(SC, 3, 0, "Live case (1 Base, 2 Upside, 3 Downside, 4 Severe)", bold=True); SC.write(3, 1, 1, b.f(bold=True, align="center", **inp)); b.name("scen_sel", SC, 3, 1)
    SC.data_validation(3, 1, 3, 1, {"validate": "list", "source": [1, 2, 3, 4]})
    F(SC, 3, 2, '=INDEX(C6:F6,1,scen_sel)', bold=True)
    b.head(SC, 5, ["Scenario drivers", "Live"] + SCENARIOS)
    for i, (k, label, kind, _) in enumerate(SCEN_SPEC):
        r = 6 + i; w(SC, r, 0, label)
        F(SC, r, 1, f"=INDEX(C{r+1}:F{r+1},1,scen_sel)", num_format=FM[kind], bold=True); b.name(k, SC, r, 1)
        for j in range(4): SC.write(r, 2 + j, d.scen[k][j], b.f(num_format=FM[kind], **inp))
    r = 15; b.head(SC, r, ["Sensitivity drivers (leave at zero)", "Value"])
    for i, (k, label, kind) in enumerate([("s_price","Price change",P),("s_yield","Exit yield change",P),("s_growth","ERV growth change",P),("s_rate","Interest rate change",P),("s_down","Added downtime (months)",N)]):
        w(SC, r + 1 + i, 0, label); SC.write(r + 1 + i, 1, 0, b.f(num_format=FM[kind], **inp)); b.name(k, SC, r + 1 + i, 1)
    sens = {k: RC(16 + i, 1) for i, k in enumerate(["s_price","s_yield","s_growth","s_rate","s_down"])}
    b.head(SC, 15, ["", "", "", "Value"], 3); SC.merge_range(15, 3, 15, 5, "Drivers used by the model", b.f(bold=True, font_color="#FFFFFF", bg_color=NAVY))
    live = [("lv_price","Purchase price","=in_price*(1+s_price)",NUM),("lv_g","ERV growth p.a.","=in_erv_growth+d_growth+s_growth",PCT),
        ("lv_renew","Renewal probability","=MIN(1,MAX(0,in_renewal_prob+d_renew))",PCT),("lv_down","Downtime (months)","=MAX(0,in_downtime+d_down+s_down)",FM[N]),
        ("lv_leaseup","Lease-up of vacant space (months)","=MAX(0,in_leaseup+d_down+s_down)",FM[N]),("lv_og","Operating cost growth","=in_opex_growth+d_opex",PCT),
        ("lv_y","Exit yield","=in_exit_yield+d_yield+s_yield",PCT),("lv_rate1","Loan rate","=in_base_rate+in_margin+d_rate+s_rate",PCT),("lv_rate2","Refinancing rate","=in_refi_rate+d_rate+s_rate",PCT)]
    for i, (n, lab, fo, nf) in enumerate(live):
        w(SC, 16 + i, 3, lab); F(SC, 16 + i, 6, fo, num_format=nf); b.name(n, SC, 16 + i, 6)

    # ---------------- Rent roll
    n = len(d.tenants) + SPARE; R0 = 4
    b.head(RR, 3, ["Tenant","Area (sqm)","Passing rent p.a.","Passing rent /sqm","Market rent /sqm","Lease start","Lease expiry","Break date","Assume break used (1/0)","Annual step","Net lease (1/0)","Vacant (1/0)","Source",
        "Months of contracted income","First void","Later voids","First rent-free","Later rent-free","Months since start","Fit-out /sqm, first","Fit-out /sqm, later","Letting fee, first","Letting fee, later","Cycle offset","Cycle length","Reversion"])
    RR.set_row(3, 40); RR.set_column(0, 0, 24); RR.set_column(1, 11, 11); RR.set_column(12, 12, 36); RR.set_column(13, 25, 10.5); RR.freeze_panes(4, 1)
    import datetime as _dt
    for i in range(n):
        t = d.tenants[i] if i < len(d.tenants) else None; r = R0 + i; x = r + 1
        def wi(c, val, nf="@"):
            fm = b.f(num_format=nf, **inp)
            if val is None: RR.write_blank(r, c, None, fm)
            elif isinstance(val, _dt.date): RR.write_datetime(r, c, _dt.datetime.combine(val, _dt.time()), fm)
            else: RR.write(r, c, val, fm)
        vals = [t.name, t.area, t.rent, None, t.erv, t.start, t.end, t.brk, t.use_break, t.esc, t.net, t.vacant, t.source] if t else [None]*13
        fms = ["@", NUM, NUM, None, NUM, DATE, DATE, DATE, "0", PCT, "0", "0", "@"]
        for c in range(13):
            if c != 3: wi(c, vals[c], fms[c])
        G = lambda c, fo, nf="0": F(RR, r, c, fo, num_format=nf, **calc)
        G(3, f"=IF(B{x}=0,0,C{x}/B{x})", NUM)
        end = f"IF(AND(H{x}<>\"\",I{x}=1,H{x}>=in_close_date,OR(G{x}=\"\",H{x}<G{x})),H{x},G{x})"
        G(13, f"=IF(OR(L{x}=1,AND(G{x}=\"\",H{x}=\"\")),0,MAX(0,(YEAR({end})-YEAR(in_close_date))*12+MONTH({end})-MONTH(in_close_date)+1))")
        G(14, f"=IF(L{x}=1,ROUND(lv_leaseup,0),P{x})"); G(15, "=ROUND((1-lv_renew)*lv_down,0)")
        G(16, f"=IF(L{x}=1,ROUND(in_rf_new,0),R{x})"); G(17, "=ROUND(lv_renew*in_rf_renew+(1-lv_renew)*in_rf_new,0)")
        G(18, f"=IF(F{x}=\"\",0,MAX(0,(YEAR(in_close_date)-YEAR(F{x}))*12+MONTH(in_close_date)-MONTH(F{x})))")
        G(19, f"=IF(L{x}=1,in_ti_new,U{x})", NUM); G(20, "=lv_renew*in_ti_renew+(1-lv_renew)*in_ti_new", NUM)
        G(21, f"=IF(L{x}=1,in_lc_new,W{x})", PCT); G(22, "=lv_renew*in_lc_renew+(1-lv_renew)*in_lc_new", PCT)
        G(23, f"=N{x}+O{x}-P{x}"); G(24, f"=in_new_term*12+P{x}"); G(25, f"=IF(C{x}=0,0,E{x}*B{x}/C{x}-1)", PCT)
    a, z = R0 + 1, R0 + n; tr = R0 + n
    tot = dict(bold=True, top=1)
    w(RR, tr, 0, "Total / weighted", **tot)
    F(RR, tr, 1, f"=SUM(B{a}:B{z})", num_format=NUM, **tot); F(RR, tr, 2, f"=SUM(C{a}:C{z})", num_format=NUM, **tot)
    F(RR, tr, 3, f"=IF(SUMPRODUCT(--(C{a}:C{z}>0),B{a}:B{z})=0,0,C{tr+1}/SUMPRODUCT(--(C{a}:C{z}>0),B{a}:B{z}))", num_format=NUM, **tot)
    F(RR, tr, 4, f"=IF(B{tr+1}=0,0,SUMPRODUCT(B{a}:B{z},E{a}:E{z})/B{tr+1})", num_format=NUM, **tot)
    w(RR, tr + 2, 0, "WALT, income weighted (years)", bold=True); F(RR, tr + 2, 1, f"=IF(C{tr+1}=0,0,SUMPRODUCT(C{a}:C{z},N{a}:N{z})/C{tr+1}/12)", num_format="0.0", bold=True); b.name("out_walt", RR, tr + 2, 1)
    w(RR, tr + 3, 0, "Let at closing (% area)", bold=True); F(RR, tr + 3, 1, f"=SUMIF(N{a}:N{z},\">0\",B{a}:B{z})/in_nla", num_format=PCT, bold=True); b.name("out_occ", RR, tr + 3, 1)
    w(RR, tr + 4, 0, "Largest tenant (% rent)", bold=True); F(RR, tr + 4, 1, f"=IF(C{tr+1}=0,0,MAX(C{a}:C{z})/C{tr+1})", num_format=PCT, bold=True); b.name("out_top", RR, tr + 4, 1)
    b.name("rr_area", RR, tr, 1); b.name("rr_rent", RR, tr, 2)

    # ---------------- Opex
    OP.set_column(0, 0, 34); OP.set_column(1, 2, 16); OP.set_column(3, 3, 46)
    b.head(OP, 3, ["Cost line", "Amount p.a.", "Recoverable", "Source"])
    no = len(d.opex) + SPARE
    for i in range(no):
        o = d.opex[i] if i < len(d.opex) else None
        for c, (val, nf) in enumerate([(o.name, "@"), (o.amount, NUM), (o.recoverable, PCT), (o.source, "@")] if o else [(None, "@"), (None, NUM), (None, PCT), (None, "@")]):
            OP.write(4 + i, c, val, b.f(num_format=nf, **inp))
    r = 4 + no
    w(OP, r, 0, "Total", **tot); F(OP, r, 1, f"=SUM(B5:B{r})", num_format=NUM, **tot); b.name("ox_total", OP, r, 1)
    w(OP, r + 1, 0, "Of which recoverable"); F(OP, r + 1, 1, f"=SUMPRODUCT(B5:B{r},C5:C{r})", num_format=NUM); b.name("ox_rec", OP, r + 1, 1)

    # ---------------- monthly sheets: shared header
    def mhead(ws, last):
        ws.set_column(0, 0, 40); ws.set_column(1, 1, 13); ws.set_column(2, 3, 2); ws.set_column(C0, C0 + last, 10.5); ws.freeze_panes(6, C0)
        for r, lab in ((3, "Month"), (4, "Month start"), (5, "Year")): w(ws, r, 0, lab, bold=True, font_color="#FFFFFF", bg_color=NAVY); [w(ws, r, c, "", bg_color=NAVY) for c in (1, 2, 3)]
        h = dict(bold=True, font_color="#FFFFFF", bg_color=NAVY, align="right")
        for m in range(last + 1):
            c = C0 + m; col, pv = L(c), L(c - 1)
            if m == 0: ws.write(3, c, 0, b.f(**h))
            else: F(ws, 3, c, f"={pv}4+1", **h)
            F(ws, 4, c, "=in_close_date" if m == 0 else f"=EDATE(in_close_date,{col}4-1)", num_format=DATE, **h)
            F(ws, 5, c, f"=IF({col}4=0,0,INT(({col}4-1)/12)+1)", **h)
    for ws, last in ((LE, NM), (MO, NM), (DE, HMAX), (WF, HMAX)): mhead(ws, last)

    def line(ws, r, label, fn, m0, m1, nf=NUM, total=False, **k):
        w(ws, r, 0, label, **k)
        for m in range(m0, m1 + 1):
            c = C0 + m; F(ws, r, c, fn(L(c), L(c - 1), L(c + 1), m), num_format=nf, **k)
        if total: F(ws, r, 1, f"=SUM({L(C0)}{r+1}:{L(C0+m1)}{r+1})", num_format=nf, **k)

    # ---------------- Leases
    blocks = ["Position in lease cycle (-1 = in place, -2 = initial void)", "Contract rent", "Rent-free", "Void at market rent", "Fit-out and letting fees", "Occupied area on net leases"]
    start = {}
    r = 7
    for bi, title in enumerate(blocks):
        w(LE, r, 0, title, bold=True, font_color=NAVY, bottom=1); r += 1; start[bi] = r
        for i in range(n):
            q = R0 + i + 1; rr = lambda c: f"'Rent roll'!${c}${q}"; row = r + i; me = row + 1
            po = lambda c: f"{c}{start[0]+i+1}"; re_ = lambda c: f"{c}{start.get(1,0)+i+1}"
            erv = f"{rr('E')}*{rr('B')}*(1+d_erv)/12"
            fn = [
              lambda c, *_: f"=IF({c}$4<={rr('N')},-1,IF({c}$4-{rr('X')}-1<0,-2,MOD({c}$4-{rr('X')}-1,{rr('Y')})))",
              lambda c, *_: f"=IF({po(c)}=-1,{rr('C')}/12*(1+{rr('J')})^(INT(({c}$4-1+{rr('S')})/12)-INT({rr('S')}/12)),IF({po(c)}>={rr('P')},{erv}*(1+lv_g)^(({c}$4-1-({po(c)}-{rr('P')}))/12)*(1+in_new_esc)^INT(({po(c)}-{rr('P')})/12),0))",
              lambda c, *_: f"=IF(AND({po(c)}>={rr('P')},{po(c)}-{rr('P')}<IF({c}$4-{rr('X')}-1<{rr('Y')},{rr('Q')},{rr('R')})),{re_(c)},0)",
              lambda c, *_: f"=IF(OR({po(c)}=-2,AND({po(c)}>=0,{po(c)}<{rr('P')})),{erv}*(1+lv_g)^(({c}$4-1)/12),0)",
              lambda c, *_: f"=IF(AND({po(c)}>=0,{po(c)}={rr('P')}),{rr('B')}*IF({c}$4-{rr('X')}-1<{rr('Y')},{rr('T')},{rr('U')})*(1+lv_og)^(({c}$4-1)/12)+IF({c}$4-{rr('X')}-1<{rr('Y')},{rr('V')},{rr('W')})*{re_(c)}*12,0)",
              lambda c, *_: f"=IF(OR({po(c)}=-1,{po(c)}>={rr('P')}),{rr('B')}*{rr('K')},0)"][bi]
            line(LE, row, "", fn, 1, NM, "0" if bi == 0 else NUM)
            F(LE, row, 0, f"=IF({rr('A')}=\"\",\"(blank)\",{rr('A')})", font_color=GREY)
        r += n
        if bi:
            line(LE, r, "Total", lambda c, *_, s=start[bi]: f"=SUM({c}{s+1}:{c}{s+n})", 1, NM, bold=True, top=1); start[f"t{bi}"] = r + 1; r += 1
        r += 1
    lt = lambda i, c: f"Leases!{c}{start[f't{i}']}"

    # ---------------- Cash flow
    M = {}
    def ml(key, r, label, fn, m0=1, m1=NM, **k): M[key] = r + 1; line(MO, r, label, fn, m0, m1, **k)
    tb = dict(bold=True, top=1)
    infl = "(1+lv_og)^({c}$6-1)/12"
    ml("hold", 6, "In hold period (1/0)", lambda c, *_: f"=IF({c}4<=in_hold_years*12,1,0)", nf="0")
    ml("exit", 7, "Exit month (1/0)", lambda c, *_: f"=IF({c}4=in_hold_years*12,1,0)", nf="0")
    ml("rent", 9, "Contract rent", lambda c, *_: "=" + lt(1, c))
    ml("void", 10, "Memo: void at market rent", lambda c, *_: "=" + lt(3, c), font_color=GREY, italic=True)
    ml("free", 11, "Rent-free", lambda c, *_: "=-" + lt(2, c))
    ml("gv", 12, "General vacancy not covered by voids", lambda c, *_: f"=-MAX(0,in_gen_vac*({c}10+{c}11)-{c}11)")
    ml("oth", 13, "Other income", lambda c, *_: f"=in_other_inc*{c}10")
    ml("rec", 14, "Cost recoveries", lambda c, *_: f"=ox_rec*{infl.format(c=c)}*{lt(5, c)}/in_nla")
    ml("egi", 15, "Effective gross income", lambda c, *_: f"={c}10+SUM({c}12:{c}15)", **tb)
    ml("opx", 16, "Operating costs", lambda c, *_: f"=-ox_total*{infl.format(c=c)}")
    ml("mg", 17, "Management fee", lambda c, *_: f"=-in_mgmt_fee*{c}16")
    ml("noi", 18, "Net operating income", lambda c, *_: f"=SUM({c}16:{c}18)", **tb)
    ml("lc", 19, "Fit-out and letting fees", lambda c, *_: "=-" + lt(4, c))
    ml("cx", 20, "Capex reserve", lambda c, *_: f"=-in_capex_reserve*in_nla*{infl.format(c=c)}")
    ml("ncf", 21, "Cash flow before debt and tax", lambda c, *_: f"=SUM({c}19:{c}21)", **tb)
    ml("fwd", 23, "Forward 12-month NOI", lambda c, p, nx, m: f"=SUM({c}19:{L(C0+m+11)}19)", m1=HMAX + 1)
    ml("norm", 24, "Normalised NOI (for exit basis 2)", lambda c, *_: f"={c}19-{c}12-{c}13+{c}11-in_gen_vac*({c}10+{c}11)")
    rng = lambda row, a=1, z=HMAX: f"{L(C0+a)}{row}:{L(C0+z)}{row}"
    A0 = f"{L(C0)}"
    yx = f"({rng(4,1,NM)}>in_hold_years*12)*({rng(4,1,NM)}<=in_hold_years*12+12)"
    # exit block
    for i, (nme, lab, fo, nf) in enumerate([
        ("x_noi", "NOI capitalised at exit", f"=IF(in_exit_basis=1,SUMPRODUCT({yx},{rng(19,1,NM)}),SUMPRODUCT({yx},{rng(25,1,NM)}))", NUM),
        ("x_val", "Exit value", "=MAX(0,x_noi)/lv_y", NUM), ("x_net", "Net sale proceeds", "=x_val*(1-in_exit_cost)", NUM),
        ("noi_y1", "Year 1 NOI", f"=SUM({rng(19,1,12)})", NUM)]):
        w(MO, 26 + i, 0, lab); F(MO, 26 + i, 1, fo, num_format=nf, bold=True); b.name(nme, MO, 26 + i, 1)
    MO.set_row(25, 14.5)
    ml("unl", 31, "Unlevered cash flow", lambda c, p, nx, m: "=-(c_uses-c_fee)" if m == 0 else f"={c}7*{c}22+{c}8*x_net", 0, HMAX, total=True, **tb)
    ml("tax", 32, "Income and disposal tax", lambda c, *_: f"=-{c}7*in_income_tax*MAX(0,{c}19-Debt!{c}9-in_depreciation*lv_price/12)-{c}8*in_cgt*MAX(0,x_net-c_uses)", 1, HMAX, total=True)
    ml("dbt", 33, "Debt cash flows", lambda c, *_: f"=-Debt!{c}12-Debt!{c}14+Debt!{c}19-Debt!{c}20", 1, HMAX, total=True)
    ml("lev", 34, "Levered cash flow, after tax", lambda c, p, nx, m: "=-c_equity" if m == 0 else f"=SUM({c}32:{c}34)", 0, HMAX, total=True, **tb)

    # ---------------- Capital
    CA.set_column(0, 0, 44); CA.set_column(1, 1, 18); CA.set_column(2, 2, 12); CA.set_column(3, 3, 60)
    b.head(CA, 3, ["Loan sizing", "Amount", "% price", "Basis"])
    sz = [("c_const", "Annual payment per 1 of loan, stressed", "=-PMT((lv_rate1+in_stress)/12,in_amort_years*12,1)*12", PCT, "Amortising, at loan rate plus stress"),
          ("c_t1", "Test 1: loan to value", "=in_ltv_max*lv_price", NUM, "Lesser of cost and value assumed equal to price"),
          ("c_t2", "Test 2: debt service cover", f"=MAX(0,'Cash flow'!{L(C0+1)}24)/(in_size_dscr*c_const)", NUM, "First 12 months of NOI"),
          ("c_t3", "Test 3: debt yield", f"=MAX(0,'Cash flow'!{L(C0+1)}24)/in_size_dy", NUM, "First 12 months of NOI"),
          ("c_loan", "Loan amount (lowest of the three)", "=in_debt_on*MIN(c_t1,c_t2,c_t3)", NUM, None)]
    for i, (nme, lab, fo, nf, note) in enumerate(sz):
        k = tb if nme == "c_loan" else {}
        w(CA, 4 + i, 0, lab, **k); F(CA, 4 + i, 1, fo, num_format=nf, **k); b.name(nme, CA, 4 + i, 1)
        if i: F(CA, 4 + i, 2, f"=B{5+i}/lv_price", num_format=PCT, **k)
        if note: w(CA, 4 + i, 3, note, font_color=GREY)
    F(CA, 8, 3, '=IF(in_debt_on=0,"No debt",IF(c_loan=c_t1,"Constrained by loan to value",IF(c_loan=c_t2,"Constrained by debt service cover","Constrained by debt yield")))', bold=True); b.name("c_bind", CA, 8, 3)
    b.head(CA, 11, ["Uses", "Amount", "% total"])
    us = [("Purchase price", "=lv_price", None), ("Transfer tax", "=lv_price*in_transfer_tax", None), ("Acquisition costs", "=lv_price*in_acq_cost", None), ("Due diligence", "=in_dd_cost", None), ("Capex at closing", "=in_capex_initial", None), ("Loan arrangement fee", "=c_loan*in_arr_fee", "c_fee"), ("Total uses", "=SUM(B13:B18)", "c_uses")]
    so = [("Senior loan", "=c_loan", None), ("Equity", "=c_uses-c_loan", "c_equity"), ("Total sources", "=SUM(B22:B23)", "c_sources")]
    for base, rows in ((12, us), (21, so)):
        if base == 21: b.head(CA, 20, ["Sources", "Amount", "% total"])
        for i, (lab, fo, nme) in enumerate(rows):
            k = tb if lab.startswith("Total") else {}
            w(CA, base + i, 0, lab, **k); F(CA, base + i, 1, fo, num_format=NUM, **k); F(CA, base + i, 2, f"=B{base+i+1}/c_uses", num_format=PCT, **k)
            if nme: b.name(nme, CA, base + i, 1)
    w(CA, 25, 0, "Loan matures before exit (1/0)"); F(CA, 25, 1, "=IF(AND(in_debt_on=1,in_loan_term<in_hold_years),1,0)", num_format="0"); b.name("c_mat", CA, 25, 1)
    w(CA, 26, 0, "Refinancing month"); F(CA, 26, 1, "=in_loan_term*12", num_format="0"); b.name("c_R", CA, 26, 1)
    w(CA, 27, 0, "Annual payment per 1 of refinancing, stressed"); F(CA, 27, 1, "=-PMT((lv_rate2+in_stress)/12,in_amort_years*12,1)*12", num_format=PCT); b.name("c_const2", CA, 27, 1)

    # ---------------- Debt
    dl = lambda r, lab, fn, m0=1, nf=NUM, **k: line(DE, r, lab, fn, m0, HMAX, nf, **k)
    cf = lambda row: (lambda c: f"'Cash flow'!{c}{row}")
    fw, nc = cf(24), cf(22)
    dl(6, "Opening balance", lambda c, p, *_: f"={p}21")
    dl(7, "Interest rate", lambda c, *_: f"=IF(AND(c_mat=1,{c}4>c_R),lv_rate2,lv_rate1)", nf=PCT)
    dl(8, "Interest", lambda c, *_: f"={c}7*{c}8/12")
    dl(9, "Amortisation months left (-1 = interest only)", lambda c, *_: f"=IF(AND(c_mat=1,{c}4>c_R),in_amort_years*12-({c}4-c_R-1),IF({c}4<=in_io_months,-1,in_amort_years*12-({c}4-in_io_months-1)))", nf="0")
    dl(10, "Scheduled principal", lambda c, *_: f"=IF(OR({c}10=-1,{c}7<0.005),0,MIN({c}7,IF({c}10<=0,{c}7,-PMT({c}8/12,{c}10,{c}7))-{c}9))")
    dl(11, "Debt service", lambda c, *_: f"={c}9+{c}11", **tb)
    dl(12, "DSCR (forward NOI)", lambda c, *_: f"=IF({c}12>0.000001,{fw(c)}/(12*{c}12),\"\")", nf=MULT)
    dl(13, "Cash sweep", lambda c, *_: f"=IF({c}13=\"\",0,IF({c}13<in_sweep_dscr,MIN({c}7-{c}11,in_sweep_pct*MAX(0,{nc(c)}-{c}12)),0))")
    dl(14, "LTV (forward NOI at exit yield)", lambda c, *_: f"=IF({c}7<0.005,0,IF({fw(c)}>0,{c}7/({fw(c)}/lv_y),9.99))", nf=PCT)
    dl(15, "Balance before refinancing", lambda c, *_: f"={c}7-{c}11-{c}14")
    dl(16, "Refinancing month (1/0)", lambda c, *_: f"=IF(AND(c_mat=1,{c}4=c_R),1,0)", nf="0")
    dl(17, "New loan", lambda c, p, nx, m: f"={c}17*in_refi_on*MAX(0,MIN(in_ltv_max*MAX(0,{fw(nx)})/lv_y,MAX(0,{fw(nx)})/(in_size_dscr*c_const2),MAX(0,{fw(nx)})/in_size_dy))")
    dl(18, "Net refinancing proceeds (shortfall)", lambda c, *_: f"={c}17*({c}18-{c}16-{c}18*in_arr_fee)")
    dl(19, "Repaid at exit", lambda c, *_: f"='Cash flow'!{c}8*{c}16")
    dl(20, "Closing balance", lambda c, p, nx, m: "=c_loan" if m == 0 else f"=IF('Cash flow'!{c}8=1,0,IF({c}17=1,{c}18,{c}16))", 0, **tb)
    r1 = rng
    w(DE, 22, 0, "Lowest DSCR"); F(DE, 22, 1, f"=IF(COUNT({r1(13)})=0,\"n/a\",MIN({r1(13)}))", num_format=MULT, bold=True); b.name("o_dscr", DE, 22, 1)
    w(DE, 23, 0, "Highest LTV"); F(DE, 23, 1, f"=MAX({r1(15)})", num_format=PCT, bold=True); b.name("o_ltv", DE, 23, 1)
    w(DE, 24, 0, "Months in DSCR breach"); F(DE, 24, 1, f"=COUNTIF({r1(13)},\"<\"&in_cov_dscr)", num_format="0", bold=True); b.name("o_br1", DE, 24, 1)
    w(DE, 25, 0, "Months in LTV breach"); F(DE, 25, 1, f"=COUNTIF({r1(15)},\">\"&in_cov_ltv)", num_format="0", bold=True); b.name("o_br2", DE, 25, 1)
    for row, crit, val in ((12, "<", "=in_cov_dscr"), (14, ">", "=in_cov_ltv")):
        DE.conditional_format(row, C0 + 1, row, C0 + HMAX, {"type": "formula", "criteria": f"=AND(ISNUMBER({L(C0+1)}{row+1}),{L(C0+1)}{row+1}{crit}{val[1:]})", "format": b.wb.add_format({"bg_color": "#F9D6D2", "font_color": "#9C1C12"})})

    # ---------------- Promote
    wl = lambda r, lab, fn, nf=NUM, **k: line(WF, r, lab, fn, 0, HMAX, nf, **k)
    pz = lambda p, m, row: "0" if m == 0 else f"{p}{row}"
    wl(6, "Levered cash flow, after tax", lambda c, *_: f"='Cash flow'!{c}35", total=True)
    wl(7, "Fund management fee", lambda c, p, nx, m: "=0" if m == 0 else f"=-in_am_fee*c_equity/12*'Cash flow'!{c}7", total=True)
    wl(8, "Equity contributed", lambda c, *_: f"=MAX(0,-({c}7+{c}8))", total=True)
    wl(9, "Cash to distribute", lambda c, *_: f"=MAX(0,{c}7+{c}8)", total=True, **tb)
    wl(10, "Hurdle 1 balance before distribution", lambda c, p, nx, m: f"={pz(p,m,13)}*(1+in_pref)^(1/12)+{c}9")
    wl(11, "Tier 1: capital and preferred return", lambda c, *_: f"=MIN({c}10,{c}11)", total=True)
    wl(12, "Hurdle 1 balance after distribution", lambda c, *_: f"={c}11-{c}12")
    wl(13, "Investor profit to date", lambda c, p, nx, m: f"=MAX(0,{pz(p,m,23)}+{c}12-SUM(${A0}9:{c}9))")
    wl(14, "Tier 2: catch-up, total", lambda c, p, nx, m: f"=IF(in_catchup>in_promote1,MIN({c}10-{c}12,MAX(0,(in_promote1*({c}14+{pz(p,m,24)})-{pz(p,m,24)})/(in_catchup-in_promote1))),0)", total=True)
    wl(15, "Hurdle 2 balance before distribution", lambda c, p, nx, m: f"={pz(p,m,22)}*(1+in_hurdle2)^(1/12)+{c}9")
    wl(16, "Tier 3: to hurdle 2, total", lambda c, *_: f"=MIN({c}10-{c}12-{c}15,MAX(0,{c}16-{c}12-{c}15*(1-in_catchup))/(1-in_promote1))", total=True)
    wl(17, "Tier 4: above hurdle 2, total", lambda c, *_: f"={c}10-{c}12-{c}15-{c}17", total=True)
    wl(18, "GP promote", lambda c, *_: f"={c}15*in_catchup+{c}17*in_promote1+{c}18*in_promote2", total=True, **tb)
    wl(19, "Investor distributions", lambda c, *_: f"={c}10-{c}19", total=True, **tb)
    wl(20, "Net investor cash flow", lambda c, *_: f"={c}20-{c}9", total=True, **tb)
    wl(21, "Hurdle 2 balance after distribution", lambda c, *_: f"={c}16-{c}20")
    wl(22, "Investor distributions to date", lambda c, p, nx, m: f"={pz(p,m,23)}+{c}20")
    wl(23, "Promote to date", lambda c, p, nx, m: f"={pz(p,m,24)}+{c}19")
    wl(24, f"FX rate ({v['fund_ccy']} per {v['currency']})", lambda c, *_: f"=in_fx_spot*(1+in_fx_drift)^({c}4/12)", nf="0.0000")
    wl(25, "Net investor cash flow, fund currency", lambda c, *_: f"={c}21*{c}25", total=True, **tb)

    wl(27, "Distributable income (excludes sale and refinancing proceeds)", lambda c, p, nx, m: "=0" if m == 0 else f"='Cash flow'!{c}7*('Cash flow'!{c}22-Debt!{c}12-Debt!{c}14)+'Cash flow'!{c}33+'Cash flow'!{c}8*in_cgt*MAX(0,x_net-c_uses)+{c}8", total=True, **tb)
    wl(28, "Equity invested (initial plus refinancing shortfalls)", lambda c, p, nx, m: "=0" if m == 0 else f"='Cash flow'!{c}7*" + ("c_equity" if m == 1 else f"({p}29+MAX(0,-Debt!{p}19))"), total=True)

    # ---------------- Returns (on Scenarios, fed to the data tables)
    z0 = lambda sh, row: f"{sh}!{A0}{row}:{L(C0+HMAX)}{row}"
    IRR = lambda x: f"=IFERROR((1+IRR({x},0.005))^12-1,IFERROR((1+IRR({x},-0.01))^12-1,\"n.m.\"))"
    EM = lambda x: f"=IF(SUMIF({x},\"<0\")=0,0,SUMIF({x},\">0\")/-SUMIF({x},\"<0\"))"
    U, V_, W_, X_ = z0("'Cash flow'", 32), z0("'Cash flow'", 35), z0("Promote", 21), z0("Promote", 26)
    outs = [("o_div", "Dividend yield, average", "=SUM(Promote!B28)/(Promote!B29/12)", PCT, "div_avg"), ("o_div1", "Dividend yield, year 1", "=a_div1", PCT, "div_y1"), ("o_divm", "Dividend yield, lowest year", "=a_divm", PCT, "div_min"),
            ("o_unl", "Unlevered IRR", IRR(U), PCT, "unlev_irr"), ("o_lev", "Levered IRR, after tax", IRR(V_), PCT, "lev_irr"), ("o_net", "Net IRR to investors", IRR(W_), PCT, "net_irr"),
            ("o_fund", "Net IRR, fund currency", IRR(X_), PCT, "fund_irr"), ("o_em", "Net equity multiple", EM(W_), MULT, "net_em"), ("o_peak", "Total equity called", f"=-SUMIF({V_},\"<0\")", NUM, "peak_equity"),
            ("o_dscr2", "Lowest DSCR", "=o_dscr", MULT, "min_dscr"), ("o_ltv2", "Highest LTV", "=o_ltv", PCT, "max_ltv"), ("o_xv", "Exit value", "=x_val", NUM, "exit_value")]
    r = 28; b.head(SC, r, ["Returns by scenario", "Live case"] + SCENARIOS)
    for j in range(4): SC.write(r + 1, 2 + j, j + 1, b.f(font_color=GREY, align="right"))
    w(SC, r + 1, 0, "Scenario number", font_color=GREY)
    res = [run(d, j).s for j in range(4)]
    for i, (nme, lab, fo, nf, key) in enumerate(outs):
        w(SC, r + 2 + i, 0, lab); F(SC, r + 2 + i, 1, fo, num_format=nf, bold=True, align="right"); b.name(nme, SC, r + 2 + i, 1)
    fmts = [o[3] for o in outs]
    b.tables.append(dict(sheet="Scenarios", r=r + 2, c=2, vals=[[res[j][o[4]] for j in range(4)] for o in outs], fm=fmts, r1="B4", r2=None, none=["-"]*3 + ["n.m."]*4 + ["-", "-", "n/a", "-", "-"]))
    SCR = r + 2

    def grid(r, title, rowk, rowvals, rowlab, colk, colvals, collab, metric, nme, nf=PCT, target=None):
        w(SC, r, 0, title, bold=True, font_color=NAVY, bottom=1); w(SC, r, 1, f"Across: {rowlab}. Down: {collab}.", font_color=GREY, italic=True)
        F(SC, r + 1, 1, f"={nme}", num_format=nf, bold=True, align="right"); w(SC, r + 1, 0, "Live result", font_color=GREY)
        k2 = lambda kk: '+0.00%;-0.00%;0.00%' if kk != "s_down" else '+0;-0;0'
        for j, q in enumerate(rowvals): SC.write(r + 1, 2 + j, q, b.f(num_format=k2(rowk), bold=True, bg_color=PALE))
        for i, q in enumerate(colvals): SC.write(r + 2 + i, 1, q, b.f(num_format=k2(colk), bold=True, bg_color=PALE))
        vals = [[run(d, 0, **{rowk: a_, colk: b_}).s[metric] for a_ in rowvals] for b_ in colvals]
        b.tables.append(dict(sheet="Scenarios", r=r + 2, c=2, vals=vals, fm=[nf] * len(colvals), r1=sens[rowk], r2=sens[colk], none=["n.m."] * len(colvals)))
        if target: SC.conditional_format(r + 2, 2, r + 1 + len(colvals), 1 + len(rowvals), {"type": "formula", "criteria": f"=AND(ISNUMBER(C{r+3}),C{r+3}>={target})", "format": b.wb.add_format({"bg_color": "#DCEFDD", "font_color": "#1E5B24"})})
    ys = [-0.01, -0.005, 0, 0.005, 0.01]
    pr, rt = [-0.2, -0.1, -0.05, 0, 0.05], [-0.01, 0, 0.01, 0.02, 0.03]
    grid(44, "Dividend yield: price and interest rate", "s_price", pr, "price change", "s_rate", rt, "rate change", "div_avg", "o_div", target="in_t_div")
    grid(53, "Dividend yield: ERV growth and downtime", "s_growth", [-0.02, -0.01, 0, 0.01, 0.02], "ERV growth change", "s_down", [0, 3, 6, 9, 12], "added downtime, months", "div_avg", "o_div", target="in_t_div")
    grid(62, "Net IRR: purchase price and exit yield", "s_price", pr, "price change", "s_yield", ys, "exit yield change", "net_irr", "o_net")
    grid(71, "Lowest DSCR: interest rate and downtime", "s_rate", rt, "rate change", "s_down", [0, 3, 6, 9, 12], "added downtime, months", "min_dscr", "o_dscr2", MULT, "in_cov_dscr")
    w(SC, 79, 0, "Green = meets the dividend hurdle or DSCR covenant. n.m. = no meaningful IRR. Loan is re-sized in every cell.", font_color=GREY, italic=True)
    SC.freeze_panes(3, 1)

    # ---------------- Annual
    AN.set_column(0, 0, 40); AN.set_column(1, 12, 13)
    b.head(AN, 3, ["Year", "Closing"] + [f"Year {i}" for i in range(1, 11)] + ["Total"])
    rows = [("Contract rent", 10), ("Rent-free", 12), ("General vacancy", 13), ("Other income", 14), ("Cost recoveries", 15), ("Effective gross income", 16), ("Operating costs", 17), ("Management fee", 18), ("Net operating income", 19), ("Fit-out and letting fees", 20), ("Capex reserve", 21), ("Cash flow before debt and tax", 22)]
    mr = lambda row, sh="'Cash flow'": f"{sh}!${L(C0+1)}${row}:${L(C0+HMAX)}${row}"
    r = 4; ar = {}
    def arow(lab, fo, nf=NUM, c0=None, total=True, **k):
        nonlocal r
        w(AN, r, 0, lab, **k)
        if c0: F(AN, r, 1, c0, num_format=nf, **k)
        for y_ in range(1, 11): F(AN, r, 1 + y_, fo(y_), num_format=nf, **k)
        if total: F(AN, r, 12, f"=SUM(B{r+1}:L{r+1})", num_format=nf, **k)
        ar[lab] = r + 1; r += 1
    for lab, row in rows:
        arow(lab, lambda y_, row=row: f"=SUMPRODUCT(({mr(6)}={y_})*{mr(7)}*{mr(row)})", **(tb if lab in ("Effective gross income", "Net operating income", "Cash flow before debt and tax") else {}))
    r += 1
    S1 = lambda row, sh="'Cash flow'": (lambda y_: f"=SUMIF({mr(6)},{y_},{mr(row, sh)})")
    arow("Debt service", lambda y_: f"=-SUMIF({mr(6)},{y_},{mr(12,'Debt')})"); arow("Cash sweep", lambda y_: f"=-SUMIF({mr(6)},{y_},{mr(14,'Debt')})")
    arow("Tax", S1(33)); arow("Unlevered cash flow", S1(32), c0=f"='Cash flow'!{A0}32", **tb); arow("Levered cash flow, after tax", S1(35), c0=f"='Cash flow'!{A0}35", **tb)
    arow("GP promote", lambda y_: f"=-SUMIF({mr(6)},{y_},{mr(19,'Promote')})"); arow("Net investor cash flow", S1(21, "Promote"), c0=f"=Promote!{A0}21", **tb)
    r += 1
    arow("Distributable income", S1(28, "Promote"), total=False)
    arow("Dividend yield on equity invested", lambda y_: f"=IF({y_}>in_hold_years,\"\",{L(1+y_)}{r}/(SUMIF({mr(6)},{y_},{mr(29,'Promote')})/12))", PCT, total=False, bold=True)
    dq = f"C{r}:L{r}"
    for nme, lab, fo, nf in (("a_div1", "Year 1 dividend yield", f"=C{r}", PCT), ("a_divm", "Lowest annual dividend yield", f"=MIN({dq})", PCT), ("a_divb", "Years below the dividend hurdle", f'=COUNTIF({dq},"<"&in_t_div)', "0")):
        w(AN, r, 0, lab); F(AN, r, 1, fo, num_format=nf); b.name(nme, AN, r, 1); r += 1
    arow("Loan balance, year end", lambda y_: f"=SUMIF({mr(4)},{y_*12},{mr(21,'Debt')})", total=False, c0="=c_loan")
    arow("DSCR, start of year", lambda y_: f"=IF({y_}>in_hold_years,\"\",Debt!{L(C0+1+(y_-1)*12)}13)", MULT, total=False)
    AN.freeze_panes(4, 1)

    # ---------------- Checks
    CK.set_column(0, 0, 66); CK.set_column(1, 1, 16); CK.set_column(2, 2, 10)
    b.head(CK, 3, ["Check", "Difference", "Result"])
    tol = "1"
    cks = [("Sources equal uses", "=c_sources-c_uses"), ("Rent roll area equals net lettable area", "=rr_area-in_nla"),
        ("Annual NOI equals monthly NOI in the hold", f"=Annual!M{ar['Net operating income']}-SUMPRODUCT({mr(7)}*{mr(19)})"),
        ("Annual levered cash flow equals monthly", f"=Annual!M{ar['Levered cash flow, after tax']}-'Cash flow'!B35"),
        ("Loan fully repaid at exit", f"=SUMIF({mr(4)},in_hold_years*12,{mr(21,'Debt')})"),
        ("Loan movements: drawn + refinancing = repaid", f"=c_loan+SUM({mr(18,'Debt')})-SUMPRODUCT({mr(17,'Debt')}*{mr(16,'Debt')})-SUM({mr(11,'Debt')})-SUM({mr(14,'Debt')})-SUM({mr(20,'Debt')})"),
        ("Distributions equal investor share plus promote", "=Promote!B10-Promote!B19-Promote!B20"),
        ("Promote tiers sum to distributions", "=Promote!B10-Promote!B12-Promote!B15-Promote!B17-Promote!B18"),
        ("Promote is never negative", f"=MIN(0,MIN(Promote!{A0}19:{L(C0+HMAX)}19))"),
        ("Levered IRR sets net present value to zero", f"=IF(ISNUMBER(o_lev),'Cash flow'!{A0}35+NPV((1+o_lev)^(1/12)-1,{mr(35)}),0)"),
        ("Occupied area never exceeds NLA", f"=MAX(0,SUM('Rent roll'!K{a}:K{z})*0+MAX(Leases!{L(C0+1)}{start['t5']}:{L(C0+NM)}{start['t5']})-in_nla)"),
        ("Sensitivity drivers are at zero", "=ABS(s_price)+ABS(s_yield)+ABS(s_growth)+ABS(s_rate)+ABS(s_down)")]
    for i, (lab, fo) in enumerate(cks):
        tl = "0.0000001" if "drivers" in lab else tol
        w(CK, 4 + i, 0, lab); F(CK, 4 + i, 1, fo, num_format='#,##0.00;(#,##0.00);"-"'); F(CK, 4 + i, 2, f'=IF(ISNUMBER(B{5+i}),IF(ABS(B{5+i})<{tl},"OK","ERROR"),"ERROR")', bold=True, align="center")
    e = 4 + len(cks); w(CK, e + 1, 0, "Overall", bold=True); F(CK, e + 1, 2, f'=IF(COUNTIF(C5:C{e},"OK")={len(cks)},"OK","ERROR")', bold=True, align="center"); b.name("ck_all", CK, e + 1, 2)
    for ws, rg in ((CK, (4, 2, e + 1, 2)),):
        ws.conditional_format(*rg, {"type": "cell", "criteria": "==", "value": '"ERROR"', "format": b.wb.add_format({"bg_color": "#F9D6D2", "font_color": "#9C1C12"})})
        ws.conditional_format(*rg, {"type": "cell", "criteria": "==", "value": '"OK"', "format": b.wb.add_format({"font_color": "#1E5B24"})})

    # ---------------- Data flags
    FL.set_column(0, 0, 12); FL.set_column(1, 1, 20); FL.set_column(2, 2, 120)
    b.head(FL, 3, ["Severity", "Topic", "Finding"])
    colr = {"Critical": "#9C1C12", "High": "#8A4B00", "Medium": GREY}
    for i, (s_, t_, x_) in enumerate(d.flags):
        w(FL, 4 + i, 0, s_, bold=True, font_color=colr[s_], valign="top"); w(FL, 4 + i, 1, t_, valign="top"); w(FL, 4 + i, 2, x_, text_wrap=True, valign="top"); FL.set_row(4 + i, 27 if len(x_) > 125 else 15)
    if not d.flags: w(FL, 4, 0, "None found")
    ncrit = sum(f_[0] == "Critical" for f_ in d.flags); ndef = len(d.defaults(True))

    # ---------------- Summary
    S.set_column(0, 0, 36); S.set_column(1, 5, 14.5); S.set_column(6, 6, 2); S.set_column(7, 7, 30); S.set_column(8, 8, 15); S.set_column(9, 9, 27)
    F(S, 1, 0, f'="{v["asset_class"]} | {v["currency"]} | closing "&TEXT(in_close_date,"mmm yyyy")&" | "&in_hold_years&"-year hold | live case: "&Scenarios!C4', font_color=GREY)
    b.head(S, 3, ["Screening result", "", "", "", "", ""])
    evid = ncrit == 0 and ndef == 0
    vd = 'IF(ck_all<>"OK","MODEL ERROR: do not use",IF(COUNTIF(E7:E12,"Fail")>0,"DOES NOT MEET HURDLES: "&COUNTIF(E7:E12,"Fail")&" of 3 tests fail","' + ("MEETS ALL HURDLES: ready for IC review" if evid else "MEETS HURDLES, BUT EVIDENCE INCOMPLETE: not IC ready") + '"))'
    S.merge_range(4, 0, 4, 5, "", b.f(bold=True, font_size=13)); F(S, 4, 0, "=" + vd, bold=True, font_size=13, font_color=NAVY, bg_color=PALE); S.set_row(4, 26)
    S.conditional_format(4, 0, 4, 5, {"type": "formula", "criteria": '=OR(LEFT($A$5,4)="DOES",LEFT($A$5,5)="MODEL")', "format": b.wb.add_format({"bg_color": "#F9D6D2", "font_color": "#9C1C12"})})
    for c, x_ in enumerate(["Test", "Result", "Hurdle", "", "Outcome"]): w(S, 5, c, x_, bold=True, bottom=1, align="left" if c == 0 else "right")
    tests = [("Dividend yield, average over hold", "=o_div", "=in_t_div", PCT, ">="), ("Lowest DSCR against covenant", "=o_dscr", "=in_cov_dscr", MULT, ">="), ("Highest LTV against covenant", "=o_ltv", "=in_cov_ltv", PCT, "<=")]
    for i, (lab, fo, h, nf, op) in enumerate(tests):
        q = 7 + i; w(S, 6 + i, 0, lab); F(S, 6 + i, 1, fo, num_format=nf, align="right", bold=True); F(S, 6 + i, 2, h, num_format=nf, align="right")
        na = f'B{q}="n/a"'; F(S, 6 + i, 4, f'=IF({na},"Pass",IF(ISNUMBER(B{q}),IF(B{q}{op}C{q},"Pass","Fail"),"Fail"))', align="right", bold=True)
    for i, (lab, fo, nf) in enumerate([("Year 1 dividend yield (not tested)", "=o_div1", PCT), ("Lowest year (not tested)", "=o_divm", PCT), ("Years below hurdle (not tested)", "=a_divb", "0")]):
        w(S, 9 + i, 0, lab, font_color=GREY); F(S, 9 + i, 1, fo, num_format=nf, align="right")
    S.conditional_format(6, 4, 11, 4, {"type": "cell", "criteria": "==", "value": '"Fail"', "format": b.wb.add_format({"font_color": "#9C1C12"})})
    S.conditional_format(6, 4, 11, 4, {"type": "cell", "criteria": "==", "value": '"Pass"', "format": b.wb.add_format({"font_color": "#1E5B24"})})
    w(S, 12, 0, "This is a screen, not a recommendation. The recommendation belongs to the deal team.", italic=True, font_color=GREY)

    b.head(S, 14, ["Returns by scenario", "Live case"] + SCENARIOS)
    for i, (nme, lab, _, nf, _) in enumerate(outs):
        w(S, 15 + i, 0, lab)
        for c in range(5): F(S, 15 + i, 1 + c, f"=Scenarios!{L(1+c)}{SCR+1+i}", num_format=nf, align="right", **({"bold": True} if c == 0 else {}))
    b.head(S, 29, ["Value bridge, entry to exit", "Amount"])
    br = [("Purchase price", "=lv_price"), ("Change in NOI, at entry yield", "=IF(noi_y1>0,(x_noi-noi_y1)/(noi_y1/lv_price),0)"), ("Change in yield", "=x_val-B31-B32"), ("Exit value", "=x_val")]
    for i, (lab, fo) in enumerate(br): k = tb if i == 3 else {}; w(S, 30 + i, 0, lab, **k); F(S, 30 + i, 1, fo, num_format=NUM, **k)
    w(S, 34, 0, "Added by leverage, fees and tax to net IRR"); F(S, 34, 1, '=IF(AND(ISNUMBER(o_net),ISNUMBER(o_unl)),o_net-o_unl,"n.m.")', num_format=PCT, align="right")

    b.head(S, 3, ["Deal", "", ""], 7)
    kv = [("Purchase price", "=lv_price", NUM), ("Price per sqm", "=lv_price/in_nla", NUM), ("Total cost", "=c_uses", NUM), ("Year 1 NOI", "=noi_y1", NUM), ("Year 1 NOI yield on price", "=noi_y1/lv_price", PCT), ("Year 1 NOI yield on cost", "=noi_y1/c_uses", PCT), ("Exit yield", "=lv_y", PCT),
        ("Loan", "=c_loan", NUM), ("Loan to price", "=c_loan/lv_price", PCT), ("Initial equity", "=c_equity", NUM), ("WALT (years)", "=out_walt", "0.0"), ("Let at closing", "=out_occ", PCT), ("Largest tenant, share of rent", "=out_top", PCT)]
    for i, (lab, fo, nf) in enumerate(kv): w(S, 4 + i, 7, lab); F(S, 4 + i, 8, fo, num_format=nf, align="right")
    F(S, 11, 9, "=c_bind", font_color=GREY, font_size=8)
    b.head(S, 18, ["Price that meets the dividend hurdle", "Price", "vs model price"], 7)
    for i, (lab, met, tg) in enumerate([("Average dividend yield", "div_avg", v["t_div"]), ("Dividend yield, every year", "div_min", v["t_div"])]):
        pz_ = solve_price(d, met, tg); w(S, 19 + i, 7, lab)
        if pz_ is None: w(S, 19 + i, 8, "none found", align="right")
        else: w(S, 19 + i, 8, round(pz_, -3), num_format=NUM, align="right", bold=True); F(S, 19 + i, 9, f"=I{20+i}/lv_price-1", num_format='+0.0%;-0.0%;0.0%', align="right")
    w(S, 22, 7, "Base case, solved at build. Does not update; re-run the tool.", italic=True, font_color=GREY)
    b.head(S, 25, ["Data quality, at build", "Count", ""], 7)
    for i, (lab, x_) in enumerate([("Critical conflicts in source data", ncrit), ("Critical inputs without evidence", ndef)]): w(S, 26 + i, 7, lab); w(S, 26 + i, 8, x_, bold=True, align="right")
    w(S, 28, 7, "Model integrity checks"); F(S, 28, 8, "=ck_all", bold=True, align="right")
    ch = b.wb.add_chart({"type": "column"}); yr = v["hold_years"]
    ch.add_series({"name": "Net operating income", "categories": ["Annual", 3, 2, 3, 1 + yr], "values": ["Annual", ar["Net operating income"] - 1, 2, ar["Net operating income"] - 1, 1 + yr], "fill": {"color": NAVY}, "gap": 60})
    ch.add_series({"name": "Debt service (shown negative)", "categories": ["Annual", 3, 2, 3, 1 + yr], "values": ["Annual", ar["Debt service"] - 1, 2, ar["Debt service"] - 1, 1 + yr], "fill": {"color": "#C9A227"}})
    ch.set_title({"name": f"NOI and debt service ({v['currency']})", "name_font": {"name": "Arial", "size": 10}}); ch.set_legend({"position": "bottom", "font": {"name": "Arial", "size": 8}})
    ch.set_y_axis({"num_format": "#,##0", "major_gridlines": {"visible": True, "line": {"color": "#E3E6EA"}}, "num_font": {"name": "Arial", "size": 8}}); ch.set_x_axis({"num_font": {"name": "Arial", "size": 8}, "label_position": "low"})
    ch.set_size({"width": 1000, "height": 270}); S.insert_chart(36, 0, ch)
    S.print_area(0, 0, 52, 9); S.fit_to_pages(1, 1)

    # data-table cached values
    for t in b.tables:
        ws = b.sheets[t["sheet"]]
        for i, row in enumerate(t["vals"]):
            for j, x_ in enumerate(row): ws.write(t["r"] + i, t["c"] + j, t["none"][i] if x_ is None else x_, b.f(num_format=t["fm"][i], align="right"))
    b.wb.close()
    return b.tables

SCEN_XML = "xl/worksheets/sheet6.xml"      # sixth sheet written

def _inject(path: Path, tables: list[dict]) -> None:
    """Turn the pre-filled grids into native Excel data tables."""
    tmp = path.with_suffix(".tmp"); wb = openpyxl.load_workbook(path, read_only=True); idx = {n: i + 1 for i, n in enumerate(wb.sheetnames)}; wb.close()
    with zipfile.ZipFile(path) as zi, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zo:
        for it in zi.infolist():
            data = zi.read(it.filename)
            for t in tables:
                if it.filename != f"xl/worksheets/sheet{idx[t['sheet']]}.xml": continue
                s = data.decode(); tl = RC(t["r"], t["c"]); ref = f"{tl}:{RC(t['r']+len(t['vals'])-1, t['c']+len(t['vals'][0])-1)}"
                attr = f'dt2D="1" dtr="1" r1="{t["r1"]}" r2="{t["r2"]}"' if t["r2"] else f'dt2D="0" dtr="1" r1="{t["r1"]}"'
                def sub(mm):
                    st = re.search(r's="\d+"', mm[0])[0]; x0 = t["vals"][0][0]
                    val, ty = (t["none"][0], ' t="str"') if x0 is None else (repr(x0), "")
                    return f'<c r="{tl}" {st}{ty}><f t="dataTable" ref="{ref}" {attr}/><v>{val}</v></c>'
                s, k = re.subn(rf'<c r="{tl}"[^>]*>.*?</c>', sub, s, count=1); assert k == 1
                data = s.encode()
            zo.writestr(it, data)
    tmp.replace(path)

def recalc(path: Path, out: Path, cells: dict[str, float] | None = None) -> Path:
    """Full recalculation, optionally with cells on the Scenarios sheet changed first."""
    so = shutil.which("soffice") or shutil.which("libreoffice") or next((p for p in ("/Applications/LibreOffice.app/Contents/MacOS/soffice",) if os.path.exists(p)), None)
    if not so: raise FileNotFoundError("LibreOffice")
    with tempfile.TemporaryDirectory() as prof:
        bare = Path(prof) / path.name          # strip cached values, which forces a full recalculation
        with zipfile.ZipFile(path) as zi, zipfile.ZipFile(bare, "w", zipfile.ZIP_DEFLATED) as zo:
            for it in zi.infolist():
                data = zi.read(it.filename)
                if it.filename.startswith("xl/worksheets/sheet"): data = re.sub(rb"(</f>|<f t=\"dataTable\"[^>]*/>)<v>[^<]*</v>", rb"\1", data)
                for cell, x in (cells or {}).items() if it.filename == SCEN_XML else ():
                    data, k = re.subn(rb'(<c r="%s"[^>]*><v>)[^<]*(</v>)' % cell.encode(), rb"\g<1>%s\g<2>" % repr(x).encode(), data); assert k == 1, cell
                zo.writestr(it, data)
        subprocess.run([so, f"-env:UserInstallation=file://{prof}/lo", "--headless", "--convert-to", "xlsx:Calc MS Excel 2007 XML", "--outdir", str(out), str(bare)], check=True, capture_output=True, timeout=240)
    return out / path.name

def read_values(path: Path) -> dict:
    wb = openpyxl.load_workbook(path, data_only=True); c = {}
    for ws in wb:
        for row in ws.iter_rows():
            for x in row:
                if x.value is not None:
                    val = x.value
                    if hasattr(val, "year"): val = (val - __import__("datetime").datetime(1899, 12, 30)).days
                    c[(ws.title, x.coordinate)] = val
    return c

CHECK = {"div_avg": "o_div", "div_y1": "o_div1", "div_min": "o_divm", "div_below": "a_divb", "unlev_irr": "o_unl", "lev_irr": "o_lev", "net_irr": "o_net", "fund_irr": "o_fund", "net_em": "o_em", "peak_equity": "o_peak", "min_dscr": "o_dscr", "max_ltv": "o_ltv",
         "exit_value": "x_val", "noi1": "noi_y1", "loan": "c_loan", "equity": "c_equity", "uses": "c_uses", "exit_noi": "x_noi"}

def names(path: Path) -> dict[str, tuple[str, str]]:
    wb = openpyxl.load_workbook(path); return {k: (x.attr_text.split("!")[0].strip("'"), x.attr_text.split("!")[1].replace("$", "")) for k, x in wb.defined_names.items() if "!" in x.attr_text and not k.startswith("_")}

def reconcile(d: Deal, cache: dict, nm: dict, scenario: int = 0, label: str = "", **sens) -> list[tuple[str, float | None, object, bool]]:
    res = run(d, scenario, **sens).s; out = []
    def same(p, x): return (x in (None, "n.m.", "n/a", "-", "")) if p is None else isinstance(x, (int, float)) and abs(p - x) <= max(1e-6, abs(p) * 1e-6)
    for k, nme in CHECK.items(): x = cache.get(nm[nme]); out.append((k, res[k], x, same(res[k], x)))
    out = [(f"{label or SCENARIOS[scenario]}: {a}", *q) for a, *q in out]
    errs = [k for k, x in cache.items() if isinstance(x, str) and re.match(r"#(REF|VALUE|DIV|NAME|N/A|NUM|NULL)", x)]
    out.append((f"{label or SCENARIOS[scenario]}: Excel error cells", 0, len(errs), not errs)); return out

def build(d: Deal, path: str | Path) -> tuple[Path, list, bool]:
    """Write, recalculate, compare with the Python engine, then save with cached values."""
    path = Path(path); path.parent.mkdir(parents=True, exist_ok=True)
    tables = write(path, d); _inject(path, tables)
    try:
        with tempfile.TemporaryDirectory() as t:
            cache = read_values(recalc(path, Path(t))); nm = names(path)
            rec = reconcile(d, cache, nm); oks = [cache.get(nm["ck_all"])]
            for k in (1, 2, 3):
                ck = read_values(recalc(path, Path(t), {"B4": k + 1})); oks.append(ck.get(nm["ck_all"])); rec += reconcile(d, ck, nm, k)
            # the sensitivity grids: drive the same input cells to a corner of each grid
            for sens in ({"s_price": -0.2, "s_rate": 0.02}, {"s_growth": -0.02, "s_down": 12}, {"s_price": -0.2, "s_yield": -0.01}, {"s_rate": 0.03, "s_down": 12}):
                ck = read_values(recalc(path, Path(t), {nm[q][1]: x for q, x in sens.items()}))
                rec += reconcile(d, ck, nm, label="Sensitivity " + ", ".join(f"{q[2:]} {x:+g}" for q, x in sens.items()), **sens)
            rec.append(("Integrity checks OK in all four scenarios", 4, oks.count("OK"), oks.count("OK") == 4))
    except (FileNotFoundError, subprocess.SubprocessError) as e:
        return path, [(f"Not verified: LibreOffice unavailable ({type(e).__name__})", None, None, False)], False
    for i, row in enumerate(tables[0]["vals"]):      # so the Summary caches the scenario table too
        for j, p in enumerate(row): cache[("Scenarios", RC(tables[0]["r"] + i, tables[0]["c"] + j))] = tables[0]["none"][i] if p is None else p
        for j, p in enumerate(row): cache[("Summary", RC(15 + i, 2 + j))] = tables[0]["none"][i] if p is None else p
    tables = write(path, d, cache); _inject(path, tables)
    return path, rec, all(x[3] for x in rec)

def build_unverified(d: Deal, path: Path) -> None:
    """For the web server, which has no LibreOffice. Excel calculates the file when it opens.

    Protected View does not calculate, so the Summary is pre-filled from the Python engine and
    other calculated cells are left blank rather than showing a misleading zero.
    """
    tables = write(path, d, _Blank()); nm = names(path)
    res = [run(d, k).s for k in range(4)]; cache = _Blank()
    for k, n in CHECK.items(): cache[nm[n]] = res[0][k]
    s = res[0]; t = tables[0]
    for i, row in enumerate(t["vals"]):
        shown = [t["none"][i] if x is None else x for x in row]
        cache[("Scenarios", RC(t["r"] + i, 1))] = shown[0]
        for c, x in enumerate([shown[0]] + shown): cache[("Summary", RC(15 + i, 1 + c))] = x
    v = d.v; ok = lambda good: "Pass" if good else "Fail"
    tests = [(s["div_avg"], v["t_div"], s["div_avg"] >= v["t_div"]), (s["min_dscr"], v["cov_dscr"], s["min_dscr"] is None or s["min_dscr"] >= v["cov_dscr"]), (s["max_ltv"], v["cov_ltv"], s["max_ltv"] <= v["cov_ltv"])]
    for i, (x, h, good) in enumerate(tests):
        for col, q in ((1, "n/a" if x is None else x), (2, h), (4, ok(good))): cache[("Summary", RC(6 + i, col))] = q
    for i, x in enumerate((s["div_y1"], s["div_min"], s["div_below"])): cache[("Summary", RC(9 + i, 1))] = x
    fails = sum(not q[2] for q in tests)
    cache[("Summary", "A5")] = f"DOES NOT MEET HURDLES: {fails} of 3 tests fail" if fails else "MEETS HURDLES: click Enable Editing to calculate the full model"
    rent = sum(q.rent for q in d.tenants)
    kv = [s["price"], s["price"] / v["nla"], s["uses"], s["noi1"], s["entry_yield"], s["yoc"], v["exit_yield"] + d.scen["d_yield"][0], s["loan"], s["loan"] / s["price"], s["equity"]]
    for i, x in enumerate(kv): cache[("Summary", RC(4 + i, 8))] = x
    cache[("Summary", "A2")] = f"{v['asset_class']} | {v['currency']} | {v['hold_years']}-year hold | If other sheets look empty, click Enable Editing"
    tables = write(path, d, cache); _inject(path, tables)

class _Blank(dict):
    def get(self, k, default=None): return dict.get(self, k, "")
    def __bool__(self): return True
