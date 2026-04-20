import io
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, numbers
from openpyxl.utils import get_column_letter
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet
from app.schemas.deal import DealResult

DARK_BLUE = "1F4E79"
MID_BLUE  = "2E75B6"
LIGHT_BLUE = "D6E4F0"
ALT_ROW   = "EAF2FB"

def _pct(v: float) -> str:
    return f"{v * 100:.2f}%"

def _omr(v: float) -> str:
    return f"OMR {v:,.0f}"

def _x(v: float) -> str:
    return f"{v:.2f}x"


# ── Excel ────────────────────────────────────────────────────────────────────

def to_excel(result: DealResult) -> bytes:
    wb = Workbook()

    _write_summary_sheet(wb, result)
    _write_cashflow_sheet(wb, result)
    _write_inputs_sheet(wb, result)

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _hdr_font(size=10):
    return Font(color="FFFFFF", bold=True, size=size)

def _hdr_fill(color=DARK_BLUE):
    return PatternFill("solid", fgColor=color)

def _accent_fill():
    return PatternFill("solid", fgColor=LIGHT_BLUE)

def _alt_fill():
    return PatternFill("solid", fgColor=ALT_ROW)

def _set_col_widths(ws, widths: list[int]):
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w

def _hcell(ws, row, col, val, color=DARK_BLUE, size=10):
    c = ws.cell(row=row, column=col, value=val)
    c.fill = PatternFill("solid", fgColor=color)
    c.font = Font(color="FFFFFF", bold=True, size=size)
    c.alignment = Alignment(horizontal="center", vertical="center")
    return c

def _lcell(ws, row, col, val):
    c = ws.cell(row=row, column=col, value=val)
    c.fill = _accent_fill()
    c.font = Font(bold=True, size=10)
    return c

def _vcell(ws, row, col, val, fmt=None, alt=False):
    c = ws.cell(row=row, column=col, value=val)
    c.fill = _alt_fill() if alt else PatternFill("solid", fgColor="FFFFFF")
    c.alignment = Alignment(horizontal="right")
    if fmt:
        c.number_format = fmt
    return c


def _write_summary_sheet(wb: Workbook, result: DealResult):
    ws = wb.active
    ws.title = "Summary"
    m = result.metrics
    inp = result.input

    ws.row_dimensions[1].height = 24
    ws.cell(row=1, column=1, value=f"Deal Analysis — {inp.name}").font = Font(bold=True, size=14, color=DARK_BLUE)
    ws.cell(row=2, column=1, value=f"{inp.deal_type.value.title()} / {inp.asset_subtype.value.title()}  |  Hold: {inp.hold_period_years} yrs  |  Exit Cap: {_pct(inp.exit_cap_rate)}")

    # Scorecard
    _hcell(ws, 4, 1, "Returns", color=DARK_BLUE, size=10)
    _hcell(ws, 4, 2, "Value",   color=DARK_BLUE, size=10)
    _hcell(ws, 4, 4, "Income",  color=MID_BLUE,  size=10)
    _hcell(ws, 4, 5, "Value",   color=MID_BLUE,  size=10)
    _hcell(ws, 4, 7, "Debt",    color=DARK_BLUE, size=10)
    _hcell(ws, 4, 8, "Value",   color=DARK_BLUE, size=10)

    returns = [
        ("IRR",              _pct(m.irr) if m.irr else "N/A"),
        ("Equity Multiple",  _x(m.equity_multiple)),
        ("NPV (10% disc.)",  _omr(m.npv)),
        ("Equity Invested",  _omr(m.equity_invested_omr)),
        ("Total Cash Flow",  _omr(m.total_cash_flow_omr)),
    ]
    income = [
        ("Cap Rate",         _pct(m.cap_rate)),
        ("Yield on Cost",    _pct(m.yield_on_cost)),
        ("Cash-on-Cash Yr1", _pct(m.cash_on_cash_year1)),
        ("NOI Year 1",       _omr(m.noi_year1)),
        ("Exit Value",       _omr(m.exit_value_omr)),
    ]
    debt = [
        ("LTV",              _pct(m.ltv) if m.ltv else "Unlevered"),
        ("Loan Amount",      _omr(m.loan_amount_omr) if m.loan_amount_omr else "—"),
        ("DSCR Yr1",         _x(m.dscr_year1) if m.dscr_year1 else "N/A"),
    ]

    for i, (label, val) in enumerate(returns, start=5):
        _lcell(ws, i, 1, label)
        ws.cell(row=i, column=2, value=val).alignment = Alignment(horizontal="right")
    for i, (label, val) in enumerate(income, start=5):
        _lcell(ws, i, 4, label)
        ws.cell(row=i, column=5, value=val).alignment = Alignment(horizontal="right")
    for i, (label, val) in enumerate(debt, start=5):
        _lcell(ws, i, 7, label)
        ws.cell(row=i, column=8, value=val).alignment = Alignment(horizontal="right")

    _set_col_widths(ws, [24, 18, 2, 24, 18, 2, 20, 18])


def _write_cashflow_sheet(wb: Workbook, result: DealResult):
    ws = wb.create_sheet("Cash Flow")
    inp = result.input

    ws.cell(row=1, column=1, value=f"Annual Cash Flow — {inp.name}").font = Font(bold=True, size=12, color=DARK_BLUE)

    headers = ["Year", "In-Place GRI", "Vacant GRI", "Vacancy Loss", "GRI", "OpEx", "CapEx", "NOI", "Debt Service", "Cash Flow", "Cumulative CF"]
    for col, h in enumerate(headers, start=1):
        _hcell(ws, 3, col, h)

    omr_fmt = '#,##0'
    for i, row in enumerate(result.cashflow_table, start=4):
        alt = i % 2 == 0
        ws.cell(row=i, column=1, value=row.year).alignment = Alignment(horizontal="center")
        _vcell(ws, i, 2,  row.inplace_gri,        omr_fmt, alt)
        _vcell(ws, i, 3,  row.vacant_gri,          omr_fmt, alt)
        _vcell(ws, i, 4,  row.vacancy_loss,         omr_fmt, alt)
        _vcell(ws, i, 5,  row.gri,                  omr_fmt, alt)
        _vcell(ws, i, 6,  row.opex,                 omr_fmt, alt)
        _vcell(ws, i, 7,  row.capex,                omr_fmt, alt)
        _vcell(ws, i, 8,  row.noi,                  omr_fmt, alt)
        _vcell(ws, i, 9,  row.debt_service,         omr_fmt, alt)
        c = _vcell(ws, i, 10, row.cash_flow,        omr_fmt, alt)
        if row.cash_flow < 0:
            c.font = Font(color="C00000")
        c2 = _vcell(ws, i, 11, row.cumulative_cash_flow, omr_fmt, alt)
        if row.cumulative_cash_flow < 0:
            c2.font = Font(color="C00000")

    # Totals row
    t = len(result.cashflow_table) + 4
    ws.cell(row=t, column=1, value="Total").font = Font(bold=True)
    for col, attr in [(2, "inplace_gri"), (3, "vacant_gri"), (4, "vacancy_loss"),
                      (5, "gri"), (6, "opex"), (7, "capex"), (8, "noi"),
                      (9, "debt_service"), (10, "cash_flow")]:
        c = ws.cell(row=t, column=col, value=sum(getattr(r, attr) for r in result.cashflow_table))
        c.font = Font(bold=True)
        c.number_format = omr_fmt
        c.fill = _accent_fill()

    _set_col_widths(ws, [6, 14, 13, 14, 13, 12, 10, 13, 13, 12, 14])


def _write_inputs_sheet(wb: Workbook, result: DealResult):
    ws = wb.create_sheet("Inputs")
    inp = result.input

    ws.cell(row=1, column=1, value="Deal Inputs").font = Font(bold=True, size=12, color=DARK_BLUE)

    rows = [
        ("Deal Name",           inp.name,                          ""),
        ("Deal Type",           inp.deal_type.value.title(),       ""),
        ("Asset Subtype",       inp.asset_subtype.value.title(),   ""),
        ("",                    "",                                ""),
        ("Purchase Price",      inp.purchase_price_omr,            "OMR"),
        ("Acquisition Costs",   inp.acquisition_costs_pct * 100,   "%"),
        ("",                    "",                                ""),
        ("Total GLA",           inp.total_gla_sqm,                 "sqm"),
        ("Leased Area",         inp.leased_area_sqm,               "sqm"),
        ("Vacant Area",         inp.total_gla_sqm - inp.leased_area_sqm, "sqm"),
        ("In-Place Rent",       inp.inplace_rent_omr_sqm,          "OMR/sqm/yr"),
        ("In-Place Escalation", inp.inplace_rent_escalation * 100, "%/yr"),
        ("Market Rent (ERV)",   inp.market_rent_omr_sqm,           "OMR/sqm/yr"),
        ("Absorption Period",   inp.absorption_months,             "months"),
        ("Market Rent Growth",  inp.market_rent_growth * 100,      "%/yr"),
        ("",                    "",                                ""),
        ("OpEx (% of GRI)",     inp.opex_pct_of_gri * 100,        "%"),
        ("Annual CapEx Reserve",inp.capex_omr,                     "OMR/yr"),
        ("Hold Period",         inp.hold_period_years,             "years"),
        ("Exit Cap Rate",       inp.exit_cap_rate * 100,           "%"),
        ("",                    "",                                ""),
        ("Financing",           "Yes" if inp.financing else "No",  ""),
    ]
    if inp.financing:
        rows += [
            ("  LTV",            inp.financing.ltv * 100,          "%"),
            ("  Interest Rate",  inp.financing.interest_rate * 100, "%"),
            ("  Loan Term",      inp.financing.loan_term_years,     "years"),
            ("  IO Period",      inp.financing.io_period_years,     "years"),
        ]

    for i, (label, val, unit) in enumerate(rows, start=3):
        if not label:
            continue
        c = ws.cell(row=i, column=1, value=label)
        c.font = Font(bold=True, size=10)
        c.fill = _accent_fill()
        v = ws.cell(row=i, column=2, value=val)
        v.alignment = Alignment(horizontal="right")
        if isinstance(val, float) and val != int(val):
            v.number_format = "0.00"
        ws.cell(row=i, column=3, value=unit).font = Font(color="808080", size=9)

    _set_col_widths(ws, [26, 16, 14])


# ── PDF ──────────────────────────────────────────────────────────────────────

def to_pdf(result: DealResult) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(A4),
                            rightMargin=30, leftMargin=30, topMargin=36, bottomMargin=30)
    styles = getSampleStyleSheet()
    story = []

    m = result.metrics
    inp = result.input

    story.append(Paragraph(f"Deal Analysis: {inp.name}", styles["Title"]))
    story.append(Paragraph(
        f"{inp.deal_type.value.title()} / {inp.asset_subtype.value.title()} "
        f"| GLA {inp.total_gla_sqm:,.0f} sqm | Hold: {inp.hold_period_years} yrs | Exit Cap: {_pct(inp.exit_cap_rate)}",
        styles["Normal"]
    ))
    story.append(Spacer(1, 10))

    # Scorecard
    sc_data = [
        ["Metric", "Value", "", "Metric", "Value", "", "Metric", "Value"],
        ["IRR",              _pct(m.irr) if m.irr else "N/A", "",
         "Cap Rate",         _pct(m.cap_rate), "",
         "LTV",              _pct(m.ltv) if m.ltv else "Unlev."],
        ["Equity Multiple",  _x(m.equity_multiple), "",
         "Yield on Cost",    _pct(m.yield_on_cost), "",
         "Loan Amount",      _omr(m.loan_amount_omr) if m.loan_amount_omr else "—"],
        ["NPV (10%)",        _omr(m.npv), "",
         "Cash-on-Cash Yr1", _pct(m.cash_on_cash_year1), "",
         "DSCR Yr1",         _x(m.dscr_year1) if m.dscr_year1 else "N/A"],
        ["NOI Yr1",          _omr(m.noi_year1), "",
         "Exit Value",       _omr(m.exit_value_omr), "",
         "Equity Invested",  _omr(m.equity_invested_omr)],
    ]
    sc_col_widths = [110, 75, 8, 110, 75, 8, 100, 75]
    sc_table = Table(sc_data, colWidths=sc_col_widths)
    sc_table.setStyle(TableStyle([
        ("BACKGROUND",  (0, 0), (-1, 0), colors.HexColor(f"#{DARK_BLUE}")),
        ("TEXTCOLOR",   (0, 0), (-1, 0), colors.white),
        ("FONTNAME",    (0, 0), (-1, 0), "Helvetica-Bold"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.HexColor(f"#{LIGHT_BLUE}"), colors.white]),
        ("GRID",        (0, 0), (-1, -1), 0.4, colors.HexColor("#AAAAAA")),
        ("FONTSIZE",    (0, 0), (-1, -1), 9),
        ("ALIGN",       (1, 0), (1, -1), "RIGHT"),
        ("ALIGN",       (4, 0), (4, -1), "RIGHT"),
        ("ALIGN",       (7, 0), (7, -1), "RIGHT"),
        ("BACKGROUND",  (2, 0), (2, -1), colors.white),
        ("BACKGROUND",  (5, 0), (5, -1), colors.white),
        ("LINEAFTER",   (1, 0), (1, -1), 1, colors.HexColor("#CCCCCC")),
        ("LINEAFTER",   (4, 0), (4, -1), 1, colors.HexColor("#CCCCCC")),
    ]))
    story.append(sc_table)
    story.append(Spacer(1, 16))

    # Cash flow table
    story.append(Paragraph("Annual Cash Flow (OMR)", styles["Heading3"]))
    cf_headers = ["Yr", "In-Place GRI", "Vacant GRI", "Vac. Loss", "GRI", "OpEx", "CapEx", "NOI", "Debt Svc", "Cash Flow", "Cum. CF"]
    cf_data = [cf_headers] + [
        [r.year,
         f"{r.inplace_gri:,.0f}", f"{r.vacant_gri:,.0f}", f"{r.vacancy_loss:,.0f}",
         f"{r.gri:,.0f}", f"{r.opex:,.0f}", f"{r.capex:,.0f}",
         f"{r.noi:,.0f}", f"{r.debt_service:,.0f}",
         f"{r.cash_flow:,.0f}", f"{r.cumulative_cash_flow:,.0f}"]
        for r in result.cashflow_table
    ]
    cf_col_widths = [20, 62, 58, 55, 58, 52, 46, 58, 55, 55, 58]
    cf_table = Table(cf_data, colWidths=cf_col_widths)

    cf_style = [
        ("BACKGROUND",  (0, 0), (-1, 0), colors.HexColor(f"#{DARK_BLUE}")),
        ("TEXTCOLOR",   (0, 0), (-1, 0), colors.white),
        ("FONTNAME",    (0, 0), (-1, 0), "Helvetica-Bold"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.HexColor(f"#{ALT_ROW}"), colors.white]),
        ("GRID",        (0, 0), (-1, -1), 0.4, colors.HexColor("#AAAAAA")),
        ("FONTSIZE",    (0, 0), (-1, -1), 8),
        ("ALIGN",       (1, 0), (-1, -1), "RIGHT"),
        ("ALIGN",       (0, 0), (0, -1), "CENTER"),
    ]
    # Highlight negative cash flows in red
    for i, row in enumerate(result.cashflow_table, start=1):
        if row.cash_flow < 0:
            cf_style.append(("TEXTCOLOR", (9, i), (9, i), colors.HexColor("#C00000")))
        if row.cumulative_cash_flow < 0:
            cf_style.append(("TEXTCOLOR", (10, i), (10, i), colors.HexColor("#C00000")))

    cf_table.setStyle(TableStyle(cf_style))
    story.append(cf_table)

    # Inputs footer
    story.append(Spacer(1, 14))
    story.append(Paragraph("Key Assumptions", styles["Heading3"]))
    assumptions = (
        f"Purchase Price: {_omr(inp.purchase_price_omr)}  |  "
        f"Acq. Costs: {_pct(inp.acquisition_costs_pct)}  |  "
        f"In-Place Rent: OMR {inp.inplace_rent_omr_sqm}/sqm/yr  |  "
        f"ERV: OMR {inp.market_rent_omr_sqm}/sqm/yr  |  "
        f"Absorption: {inp.absorption_months} months  |  "
        f"OpEx: {_pct(inp.opex_pct_of_gri)} of GRI  |  "
        f"CapEx: {_omr(inp.capex_omr)}/yr"
    )
    story.append(Paragraph(assumptions, styles["Normal"]))

    doc.build(story)
    return buf.getvalue()
