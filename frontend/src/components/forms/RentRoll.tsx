"use client";
import { useState } from "react";
import { blankTenant, monthLabel, parseMonth, pasteTenants, uid, type CostRow, type DealFile, type TenantRow } from "@/lib/deal";
import { NumIn, TextIn } from "@/components/ui/Fields";
import type { Update } from "./DealForm";
import { money, pct } from "@/lib/format";

const bad = (x: string) => Number.isNaN(parseMonth(x));

export default function RentRoll({ deal, update }: { deal: DealFile; update: Update }) {
  const [paste, setPaste] = useState<string | null>(null), [msg, setMsg] = useState("");
  const setT = (id: string, p: Partial<TenantRow>) => update((d) => ({ ...d, tenants: d.tenants.map((t) => (t.id === id ? { ...t, ...p } : t)) }));
  const setC = (id: string, p: Partial<CostRow>) => update((d) => ({ ...d, opex: d.opex.map((t) => (t.id === id ? { ...t, ...p } : t)) }));
  const area = deal.tenants.reduce((a, t) => a + t.area_sqm, 0), rent = deal.tenants.reduce((a, t) => a + (t.vacant ? 0 : t.annual_rent), 0), nla = Number(deal.inputs.nla) || area, cost = deal.opex.reduce((a, o) => a + o.amount, 0);
  const close = parseMonth(String(deal.inputs.close_date));
  const byYear = new Map<number, number>();
  if (close !== null && !Number.isNaN(close)) for (const t of deal.tenants) if (!t.vacant && t.annual_rent) {
    const e = parseMonth(t.lease_expiry), b = parseMonth(t.break_option); let end = e; if (b !== null && !Number.isNaN(b) && t.assume_break && b >= close && (e === null || b < e)) end = b;
    const y = end === null || Number.isNaN(end) || end < close ? 0 : Math.floor(end / 12); byYear.set(y, (byYear.get(y) ?? 0) + t.annual_rent);
  }
  const exp = [...byYear].sort((a, b) => a[0] - b[0]), max = Math.max(1, ...exp.map((e) => e[1]));

  return (
    <>
      <section>
        <h2>Rent roll</h2>
        <div className="scroll"><table className="edit rent">
          <thead><tr><th>Tenant</th><th>Area, sqm</th><th>Rent a year</th><th>Market rent per sqm</th><th>Lease start</th><th>Expiry</th><th>Break</th><th>Break used</th><th>Annual step</th><th>Lease</th><th>Status</th><th><span className="sr-only">Remove</span></th></tr></thead>
          <tbody>{deal.tenants.map((t, i) => { const nm = t.tenant || `row ${i + 1}`; return (
            <tr key={t.id}>
              <td><TextIn label={`Tenant name, ${nm}`} value={t.tenant} onChange={(x) => setT(t.id, { tenant: x })} placeholder="Tenant" /></td>
              <td style={{ minWidth: 70 }}><NumIn label={`Area, ${nm}`} value={t.area_sqm} onChange={(x) => setT(t.id, { area_sqm: x ?? 0 })} /></td>
              <td style={{ minWidth: 82 }}>{t.vacant ? <span className="muted">None</span> : <NumIn label={`Rent, ${nm}`} value={t.annual_rent} onChange={(x) => setT(t.id, { annual_rent: x ?? 0 })} />}</td>
              <td style={{ minWidth: 66 }}><NumIn label={`Market rent, ${nm}`} blank value={t.erv_psm} onChange={(x) => setT(t.id, { erv_psm: x })} /></td>
              {(["lease_start", "lease_expiry", "break_option"] as const).map((k) => <td key={k} style={{ minWidth: 80 }}><TextIn label={`${k.replace("_", " ")}, ${nm}`} value={t[k]} bad={bad(t[k])} onChange={(x) => setT(t.id, { [k]: x })} placeholder={k === "lease_expiry" ? "Dec 2030" : ""} /></td>)}
              <td style={{ minWidth: 62 }}><select className="in" aria-label={`Break used, ${nm}`} value={t.assume_break} onChange={(e) => setT(t.id, { assume_break: +e.target.value })}><option value={1}>Yes</option><option value={0}>No</option></select></td>
              <td style={{ minWidth: 60 }}><NumIn label={`Annual step, ${nm}`} pct value={t.escalation} onChange={(x) => setT(t.id, { escalation: x ?? 0 })} /></td>
              <td style={{ minWidth: 74 }}><select className="in" aria-label={`Lease type, ${nm}`} value={t.lease_type} onChange={(e) => setT(t.id, { lease_type: e.target.value as "Net" | "Gross" })}><option>Gross</option><option>Net</option></select></td>
              <td style={{ minWidth: 80 }}><select className="in" aria-label={`Status, ${nm}`} value={t.vacant} onChange={(e) => setT(t.id, { vacant: +e.target.value })}><option value={0}>Let</option><option value={1}>Vacant</option></select></td>
              <td><button type="button" className="x" aria-label={`Remove ${nm}`} onClick={() => update((d) => ({ ...d, tenants: d.tenants.filter((q) => q.id !== t.id) }))}>×</button></td>
            </tr>); })}</tbody>
        </table></div>
        <p className="small muted" style={{ marginTop: 8 }}>{money(area)} of {money(nla)} sqm listed{nla - area > 0.5 ? `. The other ${money(nla - area)} sqm is modelled as vacant` : ""}. Passing rent {money(rent)} a year.</p>
        <div className="row">
          <button type="button" className="btn" onClick={() => update((d) => ({ ...d, tenants: [...d.tenants, blankTenant()] }))}>Add tenant</button>
          <button type="button" className="btn" onClick={() => setPaste(paste === null ? "" : null)}>Paste from Excel</button>{msg && <span className="small muted" role="status">{msg}</span>}
        </div>
        {paste !== null && <div style={{ marginTop: 12 }}>
          <label htmlFor="paste" className="small">Copy these columns from Excel, in this order: tenant, area, annual rent, market rent per sqm, start, expiry, break. This replaces the rent roll.</label>
          <textarea id="paste" value={paste} onChange={(e) => setPaste(e.target.value)} />
          <div className="row"><button type="button" className="btn main" onClick={() => { const r = pasteTenants(paste); if (!r.length) { setMsg("No rows found. Copy cells straight from Excel, with area in the second column."); return; } update((d) => ({ ...d, tenants: r })); setPaste(null); setMsg(`${r.length} rows added.`); }}>Replace rent roll</button></div>
        </div>}
      </section>
      <div className="two">
        <section>
          <h2>Running costs</h2>
          <table className="edit"><thead><tr><th>Cost</th><th>Amount a year</th><th>Recoverable</th><th><span className="sr-only">Remove</span></th></tr></thead>
            <tbody>{deal.opex.map((o) => <tr key={o.id}><td><TextIn label="Cost name" value={o.name} onChange={(x) => setC(o.id, { name: x })} /></td><td><NumIn label={`Amount, ${o.name}`} value={o.amount} onChange={(x) => setC(o.id, { amount: x ?? 0 })} /></td><td style={{ width: 96 }}><NumIn label={`Recoverable, ${o.name}`} pct value={o.recoverable} onChange={(x) => setC(o.id, { recoverable: x ?? 0 })} /></td><td><button type="button" className="x" aria-label={`Remove ${o.name}`} onClick={() => update((d) => ({ ...d, opex: d.opex.filter((q) => q.id !== o.id) }))}>×</button></td></tr>)}</tbody></table>
          <p className="small muted" style={{ marginTop: 8 }}>Total {money(cost)} a year. Net leases pay their share of the recoverable part.</p>
          <div className="row"><button type="button" className="btn" onClick={() => update((d) => ({ ...d, opex: [...d.opex, { id: uid(), name: "", amount: 0, recoverable: 0 }] }))}>Add cost</button></div>
        </section>
        <section>
          <h2>When rent expires</h2>
          <table><tbody>{exp.map(([y, r]) => <tr key={y}><td style={{ width: 130 }}>{y === 0 ? "Already expired" : y}</td><td style={{ width: "60%" }}><div style={{ background: y === 0 ? "var(--fail)" : "var(--navy)", height: 14, width: `${(r / max) * 100}%` }} /></td><td>{pct(r / rent, 0)}</td></tr>)}</tbody></table>
          <p className="small muted" style={{ marginTop: 8 }}>Share of passing rent, by expiry or assumed break.{exp.length > 0 && exp[exp.length - 1][0] > 0 && close !== null ? ` Last income ends ${monthLabel(Math.max(...deal.tenants.map((t) => { const e = parseMonth(t.lease_expiry); return t.vacant || e === null || Number.isNaN(e) ? 0 : e; })))}.` : ""}</p>
        </section>
      </div>
    </>
  );
}
