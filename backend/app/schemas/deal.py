from pydantic import BaseModel, Field
from typing import Literal, Optional
from enum import Enum


class DealType(str, Enum):
    residential = "residential"
    commercial = "commercial"
    land = "land"


class AssetSubtype(str, Enum):
    apartment = "apartment"
    villa = "villa"
    office = "office"
    retail = "retail"
    hospitality = "hospitality"
    land = "land"


class FinancingTerms(BaseModel):
    ltv: float = Field(ge=0, le=1, description="Loan-to-value ratio (0–1)")
    interest_rate: float = Field(ge=0, description="Annual interest rate (0–1)")
    loan_term_years: int = Field(ge=1, le=30)
    io_period_years: int = Field(default=0, ge=0)


class DealInput(BaseModel):
    name: str
    deal_type: DealType
    asset_subtype: AssetSubtype
    purchase_price_omr: float = Field(gt=0)
    acquisition_costs_pct: float = Field(default=0.04, ge=0)
    total_gla_sqm: float = Field(gt=0, description="Total gross leasable area in sqm")
    leased_area_sqm: float = Field(ge=0, description="Currently leased area in sqm")
    inplace_rent_omr_sqm: float = Field(ge=0, description="Contracted passing rent OMR/sqm/year")
    inplace_rent_escalation: float = Field(default=0.03, description="Annual step-up on in-place rent")
    market_rent_omr_sqm: float = Field(ge=0, description="ERV for vacant area OMR/sqm/year")
    absorption_months: float = Field(default=12, ge=0, description="Months to lease up vacant area")
    market_rent_growth: float = Field(default=0.03, description="Annual ERV growth rate")
    opex_pct_of_gri: float = Field(default=0.25, ge=0)
    capex_omr: float = Field(default=0, ge=0)
    hold_period_years: int = Field(ge=1)
    exit_cap_rate: float = Field(gt=0)
    financing: Optional[FinancingTerms] = None
    comparable_cap_rate: Optional[float] = Field(default=None, ge=0)


class YearlyRow(BaseModel):
    year: int
    inplace_gri: float
    vacant_gri: float
    vacancy_loss: float
    gri: float
    opex: float
    noi: float
    capex: float
    debt_service: float
    cash_flow: float
    cumulative_cash_flow: float


class DealMetrics(BaseModel):
    irr: Optional[float]
    equity_multiple: float
    npv: float
    cap_rate: float
    noi_year1: float
    yield_on_cost: float
    cash_on_cash_year1: float
    ltv: Optional[float]
    dscr_year1: Optional[float]
    loan_amount_omr: Optional[float]
    exit_value_omr: float
    equity_invested_omr: float
    total_cash_flow_omr: float


class DealResult(BaseModel):
    input: DealInput
    metrics: DealMetrics
    cashflow_table: list[YearlyRow]
