"use client";
import { useState } from "react";

const show = (x: number | null, pct: boolean) => x === null || !Number.isFinite(x) ? "" : pct ? String(+(x * 100).toFixed(4)) : x.toLocaleString("en-GB", { maximumFractionDigits: 4 });

/** Number box. Percentages are typed as 8 and stored as 0.08. Keeps half-typed text until it is a number. */
export function NumIn({ value, onChange, pct = false, label, blank = false, id }: { value: number | null; onChange: (x: number | null) => void; pct?: boolean; label: string; blank?: boolean; id?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? show(value, pct), parsed = Number(text.replace(/[,\s%]/g, "").replace("\u2212", "-")), empty = text.trim() === "";
  const bad = draft !== null && (empty ? !blank : !Number.isFinite(parsed));
  const box = <input id={id} className="in num" inputMode="decimal" aria-label={label} aria-invalid={bad} value={text} onFocus={(e) => e.target.select()}
    onChange={(e) => { const t = e.target.value; setDraft(t); const q = Number(t.replace(/[,\s%]/g, "").replace("\u2212", "-")); if (t.trim() === "") { if (blank) onChange(null); } else if (Number.isFinite(q)) onChange(pct ? q / 100 : q); }}
    onBlur={() => setDraft(null)} />;
  return pct ? <div className="pctbox">{box}</div> : box;
}
export function TextIn({ value, onChange, label, bad = false, placeholder, id }: { value: string; onChange: (x: string) => void; label: string; bad?: boolean; placeholder?: string; id?: string }) {
  return <input id={id} className="in" aria-label={label} aria-invalid={bad} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />;
}
