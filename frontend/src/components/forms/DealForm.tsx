"use client";
import { useState } from "react";
import { DealInput } from "@/lib/api";

interface FormState {
  name: string;
  deal_type: DealInput["deal_type"];
  asset_subtype: DealInput["asset_subtype"];
  purchase_price_omr: number;
  acquisition_costs_pct: number;   // 0-100
  total_gla_sqm: number;
  leased_area_sqm: number;
  inplace_rent_omr_sqm: number;
  inplace_rent_escalation: number; // 0-100
  market_rent_omr_sqm: number;
  absorption_months: number;
  market_rent_growth: number;      // 0-100
  opex_pct_of_gri: number;         // 0-100
  capex_omr: number;
  hold_period_years: number;
  exit_cap_rate: number;           // 0-100
}

const DEFAULT: FormState = {
  name: "",
  deal_type: "residential",
  asset_subtype: "apartment",
  purchase_price_omr: 100000,
  acquisition_costs_pct: 4,
  total_gla_sqm: 1000,
  leased_area_sqm: 800,
  inplace_rent_omr_sqm: 8,
  inplace_rent_escalation: 3,
  market_rent_omr_sqm: 9,
  absorption_months: 12,
  market_rent_growth: 3,
  opex_pct_of_gri: 25,
  capex_omr: 0,
  hold_period_years: 5,
  exit_cap_rate: 7,
};

const DEFAULT_FINANCING = { ltv: 60, interest_rate: 5.5, loan_term_years: 20, io_period_years: 0 };

function toApiInput(f: FormState, fin: typeof DEFAULT_FINANCING | null): DealInput {
  return {
    name: f.name,
    deal_type: f.deal_type,
    asset_subtype: f.asset_subtype,
    purchase_price_omr: f.purchase_price_omr,
    acquisition_costs_pct: f.acquisition_costs_pct / 100,
    total_gla_sqm: f.total_gla_sqm,
    leased_area_sqm: f.leased_area_sqm,
    inplace_rent_omr_sqm: f.inplace_rent_omr_sqm,
    inplace_rent_escalation: f.inplace_rent_escalation / 100,
    market_rent_omr_sqm: f.market_rent_omr_sqm,
    absorption_months: f.absorption_months,
    market_rent_growth: f.market_rent_growth / 100,
    opex_pct_of_gri: f.opex_pct_of_gri / 100,
    capex_omr: f.capex_omr,
    hold_period_years: f.hold_period_years,
    exit_cap_rate: f.exit_cap_rate / 100,
    financing: fin ? { ltv: fin.ltv / 100, interest_rate: fin.interest_rate / 100, loan_term_years: fin.loan_term_years, io_period_years: fin.io_period_years } : undefined,
  };
}

const LABEL_STYLE: React.CSSProperties = {
  color: "var(--text-label)",
  fontSize: "11px",
  fontWeight: 500,
  textTransform: "uppercase",
  letterSpacing: "0.08em",
  marginBottom: "5px",
  display: "block",
};

const SUFFIX_STYLE: React.CSSProperties = {
  color: "var(--text-muted)",
  fontSize: "10px",
  fontWeight: 400,
  marginLeft: "4px",
  textTransform: "none",
  letterSpacing: 0,
};

const INPUT_STYLE: React.CSSProperties = {
  background: "var(--bg-input)",
  color: "var(--text-primary)",
  border: "1px solid var(--border-dim)",
  borderRadius: "6px",
  padding: "8px 10px",
  fontSize: "13px",
  width: "100%",
  outline: "none",
  transition: "border-color 0.15s",
};

const SECTION_HEAD: React.CSSProperties = {
  color: "var(--gold)",
  fontSize: "10px",
  fontWeight: 600,
  textTransform: "uppercase",
  letterSpacing: "0.2em",
  marginBottom: "10px",
  paddingBottom: "6px",
  borderBottom: "1px solid var(--border-dim)",
};

function Field({ label, fkey, step = "1", unit, value, onChange }: {
  label: string; fkey: keyof FormState; step?: string; unit?: string;
  value: number; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <div>
      <label style={LABEL_STYLE}>
        {label}{unit && <span style={SUFFIX_STYLE}>{unit}</span>}
      </label>
      <input
        type="number" step={step}
        value={value}
        onChange={onChange}
        style={INPUT_STYLE}
        onFocus={e => (e.currentTarget.style.borderColor = "var(--border-focus)")}
        onBlur={e  => (e.currentTarget.style.borderColor = "var(--border-dim)")}
      />
    </div>
  );
}

function SelectField({ label, fkey, options, value, onChange }: {
  label: string; fkey: "deal_type" | "asset_subtype";
  options: { value: string; label: string }[];
  value: string; onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
}) {
  return (
    <div>
      <label style={LABEL_STYLE}>{label}</label>
      <select value={value} onChange={onChange} style={INPUT_STYLE}>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

interface Props { onSubmit: (input: DealInput) => void; loading: boolean; }

export default function DealForm({ onSubmit, loading }: Props) {
  const [form, setForm] = useState<FormState>(DEFAULT);
  const [useDebt, setUseDebt] = useState(false);
  const [financing, setFinancing] = useState(DEFAULT_FINANCING);

  const num = (key: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: parseFloat(e.target.value) || 0 }));

  const fin = (key: keyof typeof DEFAULT_FINANCING) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setFinancing((f) => ({ ...f, [key]: parseFloat(e.target.value) || 0 }));

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onSubmit(toApiInput(form, useDebt ? financing : null));
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>

      {/* Deal Identity */}
      <div>
        <p style={SECTION_HEAD}>Deal</p>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <div>
            <label style={LABEL_STYLE}>Name</label>
            <input
              required
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Al Mouj Office Tower A"
              style={{ ...INPUT_STYLE, color: "var(--text-primary)" }}
              onFocus={e => (e.currentTarget.style.borderColor = "var(--border-focus)")}
              onBlur={e  => (e.currentTarget.style.borderColor = "var(--border-dim)")}
            />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
            <SelectField label="Type" fkey="deal_type" value={form.deal_type}
              onChange={e => setForm(f => ({ ...f, deal_type: e.target.value as FormState["deal_type"] }))}
              options={[
                { value: "residential", label: "Residential" },
                { value: "commercial",  label: "Commercial"  },
                { value: "land",        label: "Land"        },
              ]} />
            <SelectField label="Subtype" fkey="asset_subtype" value={form.asset_subtype}
              onChange={e => setForm(f => ({ ...f, asset_subtype: e.target.value as FormState["asset_subtype"] }))}
              options={[
                { value: "apartment",   label: "Apartment"   },
                { value: "villa",       label: "Villa"       },
                { value: "office",      label: "Office"      },
                { value: "retail",      label: "Retail"      },
                { value: "hospitality", label: "Hospitality" },
                { value: "land",        label: "Land"        },
              ]} />
          </div>
        </div>
      </div>

      {/* Acquisition */}
      <div>
        <p style={SECTION_HEAD}>Acquisition</p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
          <Field label="Purchase Price" fkey="purchase_price_omr" step="1000" unit="OMR" value={form.purchase_price_omr} onChange={num("purchase_price_omr")} />
          <Field label="Acq. Costs"     fkey="acquisition_costs_pct" step="0.1" unit="%" value={form.acquisition_costs_pct} onChange={num("acquisition_costs_pct")} />
        </div>
      </div>

      {/* Income */}
      <div>
        <p style={SECTION_HEAD}>Income</p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
          <Field label="Total GLA"       fkey="total_gla_sqm"          step="10"  unit="sqm"        value={form.total_gla_sqm}          onChange={num("total_gla_sqm")} />
          <Field label="Leased Area"     fkey="leased_area_sqm"         step="10"  unit="sqm"        value={form.leased_area_sqm}         onChange={num("leased_area_sqm")} />
          <Field label="In-Place Rent"   fkey="inplace_rent_omr_sqm"    step="0.5" unit="OMR/sqm/yr" value={form.inplace_rent_omr_sqm}    onChange={num("inplace_rent_omr_sqm")} />
          <Field label="Escalation"      fkey="inplace_rent_escalation" step="0.1" unit="%/yr"       value={form.inplace_rent_escalation} onChange={num("inplace_rent_escalation")} />
          <Field label="Mkt Rent (ERV)"  fkey="market_rent_omr_sqm"     step="0.5" unit="OMR/sqm/yr" value={form.market_rent_omr_sqm}     onChange={num("market_rent_omr_sqm")} />
          <Field label="Absorption"      fkey="absorption_months"       step="1"   unit="months"     value={form.absorption_months}       onChange={num("absorption_months")} />
          <Field label="Rent Growth"     fkey="market_rent_growth"      step="0.1" unit="%/yr"       value={form.market_rent_growth}      onChange={num("market_rent_growth")} />
        </div>
      </div>

      {/* Costs & Hold */}
      <div>
        <p style={SECTION_HEAD}>Costs &amp; Hold</p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
          <Field label="OpEx"     fkey="opex_pct_of_gri"   step="0.5" unit="% GRI"  value={form.opex_pct_of_gri}   onChange={num("opex_pct_of_gri")} />
          <Field label="CapEx"    fkey="capex_omr"         step="500" unit="OMR/yr" value={form.capex_omr}         onChange={num("capex_omr")} />
          <Field label="Hold"     fkey="hold_period_years" step="1"   unit="years"  value={form.hold_period_years} onChange={num("hold_period_years")} />
          <Field label="Exit Cap" fkey="exit_cap_rate"     step="0.1" unit="%"      value={form.exit_cap_rate}     onChange={num("exit_cap_rate")} />
        </div>
      </div>

      {/* Debt */}
      <div>
        <p style={SECTION_HEAD}>Financing</p>
        <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer",
          color: "var(--text-label)", fontSize: "12px", marginBottom: useDebt ? "12px" : 0 }}>
          <input
            type="checkbox" checked={useDebt}
            onChange={e => setUseDebt(e.target.checked)}
            style={{ accentColor: "var(--blue)", width: "14px", height: "14px" }}
          />
          Include debt financing
        </label>

        {useDebt && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
            {(["ltv", "interest_rate", "loan_term_years", "io_period_years"] as const).map(k => {
              const labels: Record<string, string> = {
                ltv: "LTV", interest_rate: "Interest Rate",
                loan_term_years: "Loan Term", io_period_years: "IO Period",
              };
              const units: Record<string, string> = { ltv: "%", interest_rate: "%", loan_term_years: "yrs", io_period_years: "yrs" };
              const isInt = k === "loan_term_years" || k === "io_period_years";
              return (
                <div key={k}>
                  <label style={LABEL_STYLE}>
                    {labels[k]}<span style={SUFFIX_STYLE}>{units[k]}</span>
                  </label>
                  <input
                    type="number" step={isInt ? "1" : "0.1"}
                    value={financing[k]}
                    onChange={fin(k)}
                    style={INPUT_STYLE}
                    onFocus={e => (e.currentTarget.style.borderColor = "var(--border-focus)")}
                    onBlur={e  => (e.currentTarget.style.borderColor = "var(--border-dim)")}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      <button
        type="submit"
        disabled={loading}
        style={{
          background: loading ? "var(--border-mid)" : "var(--blue)",
          color: "#fff",
          border: "none",
          borderRadius: "8px",
          padding: "11px",
          fontSize: "13px",
          fontWeight: 600,
          cursor: loading ? "not-allowed" : "pointer",
          letterSpacing: "0.03em",
          transition: "opacity 0.15s",
        }}>
        {loading ? "Analysing…" : "Analyse Deal"}
      </button>
    </form>
  );
}
