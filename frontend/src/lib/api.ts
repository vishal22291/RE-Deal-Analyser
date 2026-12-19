import { SPEC, type DealFile } from "./deal";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/** The same deal in the shape the Python engine reads, keeping unconfirmed inputs marked as defaults. */
export function toPayload(d: DealFile) {
  return {
    inputs: Object.fromEntries(SPEC.map((s) => [s.key, { value: d.inputs[s.key], source: d.confirmed.includes(s.key) ? "Deal team" : "DEFAULT - not evidenced" }])),
    tenants: d.tenants.filter((t) => t.tenant.trim() || t.area_sqm || t.annual_rent).map((t) => ({ ...t, id: undefined })),
    opex: d.opex.filter((o) => o.name.trim() || o.amount).map((o) => ({ ...o, id: undefined })),
    scenarios: d.scenarios,
  };
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob), a = document.createElement("a"); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const fileName = (d: DealFile, ext: string) => `${String(d.inputs.deal_name).replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "Deal"}.${ext}`;

export async function exportExcel(d: DealFile) {
  let res: Response;
  try { res = await fetch(`${API_BASE}/api/export/excel`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(toPayload(d)) }); }
  catch { throw new Error("The Excel service did not respond. It can take a minute to wake up; try again."); }
  if (!res.ok) { const e = await res.json().catch(() => null); throw new Error(typeof e?.detail === "string" ? e.detail : "The Excel file could not be made."); }
  download(await res.blob(), fileName(d, "xlsx"));
}
