"use client";
import { GROUPS, SPEC, monthLabel, parseMonth, type DealFile, type Spec } from "@/lib/deal";
import { NumIn, TextIn } from "@/components/ui/Fields";

export type Update = (f: (d: DealFile) => DealFile) => void;
const ASSETS = ["Office", "Retail", "Warehouse", "Residential", "Hospitality", "Education", "Healthcare", "Mixed use"];

function Field({ s, d, update }: { s: Spec; d: DealFile; update: Update }) {
  const v = d.inputs[s.key], open = s.critical && !d.confirmed.includes(s.key), id = `f-${s.key}`;
  const confirm = (c: string[]) => (c.includes(s.key) ? c : [...c, s.key]);
  const set = (x: number | string) => update((q) => ({ ...q, inputs: { ...q.inputs, [s.key]: x }, confirmed: confirm(q.confirmed) }));
  const month = s.kind === "date" ? parseMonth(String(v)) : null;
  return (
    <div className={`field${open ? " open" : ""}`}>
      <label htmlFor={id}>{s.label}{s.unit && <span className="unit">{s.unit}</span>}</label>
      {s.kind === "flag" ? <select id={id} className="in" value={String(v)} onChange={(e) => set(+e.target.value)}><option value="1">Yes</option><option value="0">No</option></select>
        : s.key === "exit_basis" ? <select id={id} className="in" value={String(v)} onChange={(e) => set(+e.target.value)}><option value="1">Cash</option><option value="2">Normalised</option></select>
        : s.key === "asset_class" ? <select id={id} className="in" value={String(v)} onChange={(e) => set(e.target.value)}>{[...new Set([String(v), ...ASSETS])].map((a) => <option key={a}>{a}</option>)}</select>
        : s.kind === "text" || s.kind === "date" ? <TextIn id={id} label={s.label} value={String(v)} bad={s.kind === "date" && (month === null || Number.isNaN(month))} placeholder={s.kind === "date" ? "Jan 2027" : undefined} onChange={set} />
        : <NumIn id={id} label={s.label} pct={s.kind === "pct"} value={Number(v)} onChange={(x) => set(x ?? 0)} />}
      {s.kind === "date" && month !== null && !Number.isNaN(month) ? <span className="hint">{monthLabel(month)}. {s.note}</span> : s.note && <span className="hint">{s.key === "exit_basis" ? "Cash: next 12 months as modelled. Normalised: standard vacancy in place of voids" : s.note}</span>}
      {open && <button type="button" className="ok" onClick={() => update((q) => ({ ...q, confirmed: confirm(q.confirmed) }))}>Generic default. Confirm this value</button>}
    </div>
  );
}

export default function DealForm({ deal, update }: { deal: DealFile; update: Update }) {
  return (
    <form onSubmit={(e) => e.preventDefault()} aria-label="Assumptions">
      {GROUPS.map((g, i) => {
        const rows = SPEC.filter((s) => s.group === g && s.key !== "deal_name"), todo = rows.filter((s) => s.critical && !deal.confirmed.includes(s.key)).length;
        return <details key={g} open={i < 2}><summary><span>{g}</span>{todo > 0 && <span className="todo">{todo} to confirm</span>}</summary><div style={{ paddingBottom: 10 }}>{rows.map((s) => <Field key={s.key} s={s} d={deal} update={update} />)}</div></details>;
      })}
    </form>
  );
}
