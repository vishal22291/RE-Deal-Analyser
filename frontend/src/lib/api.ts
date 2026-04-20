const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export interface FinancingTerms {
  ltv: number;
  interest_rate: number;
  loan_term_years: number;
  io_period_years: number;
}

export interface DealInput {
  name: string;
  deal_type: "residential" | "commercial" | "land";
  asset_subtype: "apartment" | "villa" | "office" | "retail" | "hospitality" | "land";
  purchase_price_omr: number;
  acquisition_costs_pct: number;
  total_gla_sqm: number;
  leased_area_sqm: number;
  inplace_rent_omr_sqm: number;
  inplace_rent_escalation: number;
  market_rent_omr_sqm: number;
  absorption_months: number;
  market_rent_growth: number;
  opex_pct_of_gri: number;
  capex_omr: number;
  hold_period_years: number;
  exit_cap_rate: number;
  financing?: FinancingTerms;
}

export interface DealMetrics {
  irr: number | null;
  equity_multiple: number;
  npv: number;
  cap_rate: number;
  noi_year1: number;
  yield_on_cost: number;
  cash_on_cash_year1: number;
  ltv: number | null;
  dscr_year1: number | null;
  loan_amount_omr: number | null;
  exit_value_omr: number;
  equity_invested_omr: number;
  total_cash_flow_omr: number;
}

export interface YearlyRow {
  year: number;
  inplace_gri: number;
  vacant_gri: number;
  vacancy_loss: number;
  gri: number;
  opex: number;
  noi: number;
  capex: number;
  debt_service: number;
  cash_flow: number;
  cumulative_cash_flow: number;
}

export interface DealResult {
  input: DealInput;
  metrics: DealMetrics;
  cashflow_table: YearlyRow[];
}

export async function analyseDeal(input: DealInput): Promise<DealResult> {
  const res = await fetch(`${API_BASE}/api/deals/analyse`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const detail = err.detail;
    const message = Array.isArray(detail)
      ? detail.map((e: { loc?: string[]; msg?: string }) => `${e.loc?.slice(1).join(".")} — ${e.msg}`).join("; ")
      : (typeof detail === "string" ? detail : "Analysis failed");
    throw new Error(message);
  }
  return res.json();
}

export async function exportFile(input: DealInput, format: "excel" | "pdf"): Promise<void> {
  const res = await fetch(`${API_BASE}/api/export/${format}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("Export failed");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${input.name.replace(/\s+/g, "_")}_analysis.${format === "excel" ? "xlsx" : "pdf"}`;
  a.click();
  URL.revokeObjectURL(url);
}
