const nf = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
export const money = (x: number) => { const r = Math.round(x); return r === 0 ? "0" : r < 0 ? `(${nf.format(-r)})` : nf.format(r); };
export const pct = (x: number | null | undefined, dp = 2) => x == null || !Number.isFinite(x) ? "n.m." : `${x < 0 ? "\u2212" : ""}${(Math.abs(x) * 100).toFixed(dp)}%`;
export const mult = (x: number | null | undefined) => x == null || !Number.isFinite(x) ? "n/a" : `${x < 0 ? "\u2212" : ""}${Math.abs(x).toFixed(2)}x`;
export const signed = (x: number, dp = 1) => `${x > 0 ? "+" : x < 0 ? "\u2212" : ""}${Math.abs(x * 100).toFixed(dp)}%`;
