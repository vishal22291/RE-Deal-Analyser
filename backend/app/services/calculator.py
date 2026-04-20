import numpy_financial as npf
from app.schemas.deal import DealInput, DealMetrics, YearlyRow, FinancingTerms


def _annual_debt_service(financing: FinancingTerms, loan_amount: float, year: int) -> float:
    if year <= financing.io_period_years:
        return loan_amount * financing.interest_rate
    amort_years = financing.loan_term_years - financing.io_period_years
    if amort_years <= 0:
        return loan_amount * financing.interest_rate
    pmt = -npf.pmt(financing.interest_rate, amort_years, loan_amount)
    return float(pmt)


def calculate_deal(inp: DealInput) -> tuple[DealMetrics, list[YearlyRow]]:
    acquisition_costs = inp.purchase_price_omr * inp.acquisition_costs_pct
    total_cost = inp.purchase_price_omr + acquisition_costs

    loan_amount = 0.0
    equity_invested = total_cost
    if inp.financing:
        loan_amount = inp.purchase_price_omr * inp.financing.ltv
        equity_invested = total_cost - loan_amount

    cashflows: list[float] = [-equity_invested]
    rows: list[YearlyRow] = []
    cumulative = -equity_invested

    for yr in range(1, inp.hold_period_years + 1):
        # In-place income (escalated annually)
        inplace_escalation = (1 + inp.inplace_rent_escalation) ** (yr - 1)
        inplace_gri = inp.leased_area_sqm * inp.inplace_rent_omr_sqm * inplace_escalation

        # Vacant area absorption — partial income in absorption year, full after
        vacant_area = inp.total_gla_sqm - inp.leased_area_sqm
        absorption_year = inp.absorption_months / 12
        market_escalation = (1 + inp.market_rent_growth) ** (yr - 1)
        if absorption_year > 0:
            absorbed_fraction = min(1.0, (yr - 1) / absorption_year)
        else:
            absorbed_fraction = 1.0
        vacant_gri = vacant_area * inp.market_rent_omr_sqm * market_escalation * absorbed_fraction

        gri = inplace_gri + vacant_gri
        vacancy_loss = vacant_area * inp.market_rent_omr_sqm * market_escalation * (1 - absorbed_fraction)
        full_potential_gri = inplace_gri + vacant_area * inp.market_rent_omr_sqm * market_escalation
        opex = full_potential_gri * inp.opex_pct_of_gri
        noi = gri - opex - inp.capex_omr
        debt_service = 0.0
        if inp.financing:
            debt_service = _annual_debt_service(inp.financing, loan_amount, yr)
        cf = noi - debt_service
        cumulative += cf
        rows.append(YearlyRow(
            year=yr,
            inplace_gri=round(inplace_gri, 2),
            vacant_gri=round(vacant_gri, 2),
            vacancy_loss=round(vacancy_loss, 2),
            gri=round(gri, 2),
            opex=round(opex, 2),
            noi=round(noi, 2),
            capex=round(inp.capex_omr, 2),
            debt_service=round(debt_service, 2),
            cash_flow=round(cf, 2),
            cumulative_cash_flow=round(cumulative, 2),
        ))
        cashflows.append(cf)

    noi_year1 = rows[0].noi
    cap_rate = noi_year1 / inp.purchase_price_omr
    yield_on_cost = noi_year1 / total_cost
    cash_on_cash_year1 = rows[0].cash_flow / equity_invested if equity_invested else 0

    exit_noi = rows[-1].noi * (1 + inp.market_rent_growth)
    exit_value = exit_noi / inp.exit_cap_rate
    loan_balance = 0.0
    if inp.financing:
        periods_amortized = max(0, inp.hold_period_years - inp.financing.io_period_years)
        if periods_amortized > 0:
            loan_balance = float(-npf.fv(
                inp.financing.interest_rate, periods_amortized,
                -_annual_debt_service(inp.financing, loan_amount, inp.hold_period_years),
                loan_amount
            ))
        else:
            loan_balance = loan_amount

    exit_proceeds = exit_value - loan_balance
    cashflows[-1] += exit_proceeds

    try:
        irr = float(npf.irr(cashflows))
        if irr != irr:  # NaN check
            irr = None
    except Exception:
        irr = None

    discount_rate = 0.10
    npv = float(npf.npv(discount_rate, cashflows))
    total_distributions = sum(cashflows[1:])
    equity_multiple = total_distributions / equity_invested if equity_invested else 0

    dscr_year1 = None
    if inp.financing and rows[0].debt_service > 0:
        dscr_year1 = round(rows[0].noi / rows[0].debt_service, 2)

    metrics = DealMetrics(
        irr=round(irr, 4) if irr is not None else None,
        equity_multiple=round(equity_multiple, 2),
        npv=round(npv, 2),
        cap_rate=round(cap_rate, 4),
        noi_year1=round(noi_year1, 2),
        yield_on_cost=round(yield_on_cost, 4),
        cash_on_cash_year1=round(cash_on_cash_year1, 4),
        ltv=inp.financing.ltv if inp.financing else None,
        dscr_year1=dscr_year1,
        loan_amount_omr=round(loan_amount, 2) if inp.financing else None,
        exit_value_omr=round(exit_value, 2),
        equity_invested_omr=round(equity_invested, 2),
        total_cash_flow_omr=round(total_distributions, 2),
    )
    return metrics, rows
