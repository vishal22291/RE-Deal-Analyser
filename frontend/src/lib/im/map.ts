// Location: reading a pin, finding nearby places and drawing the memorandum map. Data: OpenStreetMap.
import { uid, type Place, type PlaceKind } from "@/lib/deal";
import { loadImage } from "./photos";

export type Pt = { lat: number; lng: number };
export const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png", CREDIT = "\u00a9 OpenStreetMap contributors";
const inRange = (lat: number, lng: number): Pt | null => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 85 && Math.abs(lng) <= 180 ? { lat, lng } : null;

/** Coordinates from "23.59, 58.43" or a full Google or Apple Maps link. */
export function parsePin(t: string): Pt | null {
  let s = t.trim(); try { s = decodeURIComponent(s); } catch { /* not encoded */ }
  const N = "(-?\\d{1,3}\\.\\d+)";
  for (const re of [new RegExp(`!3d${N}!4d${N}`), new RegExp(`[?&](?:q|query|ll|destination|center)=(?:loc:)?${N},\\s*\\+?${N}`), new RegExp(`@${N},${N}`), new RegExp(`^\\(?${N}\\s*[,; ]\\s*${N}\\)?$`)]) { const m = s.match(re); if (m) return inRange(+m[1], +m[2]); }
  return null;
}
export const isShortLink = (t: string) => /maps\.app\.goo\.gl|goo\.gl\/maps/.test(t);

export function km(a: Pt, b: Pt) {
  const r = Math.PI / 180, h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export const kmText = (x: number) => x < 0.95 ? `${Math.max(50, Math.round(x * 20) * 50)}\u00a0m` : `${x < 10 ? x.toFixed(1) : Math.round(x)}\u00a0km`;

export async function findAddress(q: string): Promise<(Pt & { label: string })[]> {
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=en&q=${encodeURIComponent(q)}`); if (!r.ok) throw new Error();
  return ((await r.json()) as { lat: string; lon: string; display_name: string }[]).map((x) => ({ lat: +x.lat, lng: +x.lon, label: x.display_name }));
}

export const KINDS: Record<PlaceKind, string> = { road: "Main road", airport: "Airport", port: "Port", transit: "Public transport", business: "Business and government", retail: "Retail", hotel: "Hotel", health: "Healthcare", education: "Education", landmark: "Landmark" };
const SERVERS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
interface El { type: string; tags?: Record<string, string>; lat?: number; lon?: number; center?: { lat: number; lon: number }; geometry?: { lat: number; lon: number }[] }

function kindOf(t: Record<string, string>): PlaceKind | null {
  if (t.highway) return "road"; if (t.aeroway === "aerodrome") return "airport"; if (t.harbour || t.industrial === "port" || t.landuse === "port") return "port";
  if (t.shop === "mall" || t.shop === "supermarket") return "retail"; if (t.amenity === "hospital") return "health"; if (t.amenity === "university" || t.amenity === "college" || t.amenity === "school") return "education";
  if (t.tourism === "hotel") return "hotel"; if (t.railway === "station" || t.amenity === "bus_station") return "transit"; if (t.office === "government" || t.amenity === "townhall" || t.office === "diplomatic") return "business"; return t.tourism || t.historic ? "landmark" : null;
}
const LIMIT: Record<PlaceKind, [number, number]> = { road: [3, 2], airport: [1, 1], port: [1, 1], transit: [2, 1], business: [3, 1], retail: [4, 2], hotel: [3, 1], health: [2, 1], education: [2, 1], landmark: [3, 1] };   // [listed, ticked]

export async function nearby(p: Pt): Promise<Place[]> {
  const at = (m: number) => `(around:${m},${p.lat.toFixed(6)},${p.lng.toFixed(6)})`;
  const q = `[out:json][timeout:25];(way${at(2500)}[highway~"^(motorway|trunk|primary)$"][name];)->.r;.r out tags geom;(nwr${at(40000)}[aeroway=aerodrome][iata][name];nwr${at(40000)}[industrial=port][name];nwr${at(4000)}[shop=mall][name];nwr${at(1500)}[shop=supermarket][name];nwr${at(5000)}[amenity=hospital][name];nwr${at(5000)}[amenity~"^(university|college)$"][name];nwr${at(2000)}[tourism=hotel][name];nwr${at(3000)}[railway=station][name];nwr${at(3000)}[amenity=bus_station][name];nwr${at(2500)}[office=government][name];nwr${at(4000)}[tourism~"^(attraction|museum)$"][name];);out tags center;`;
  let els: El[] | null = null;
  for (const s of SERVERS) { const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 28000); try { const r = await fetch(s, { method: "POST", body: new URLSearchParams({ data: q }), signal: stop.signal }); if (r.ok) { els = (await r.json()).elements; break; } } catch { /* try the next server */ } finally { clearTimeout(timer); } }
  if (!els) throw new Error("The map service is busy. Try again in a minute, or add places by hand.");
  const all: Place[] = [];
  for (const e of els) {
    const t = e.tags ?? {}, kind = kindOf(t), name = (t["name:en"] || t.name || "").trim(); if (!kind || !name) continue;
    const pts = e.geometry?.map((g) => ({ lat: g.lat, lng: g.lon })) ?? [{ lat: e.lat ?? e.center?.lat ?? NaN, lng: e.lon ?? e.center?.lon ?? NaN }];
    let best = pts[0], d = km(p, best); for (const x of pts) { const y = km(p, x); if (y < d) { d = y; best = x; } }
    if (!Number.isFinite(d)) continue;
    const dup = all.find((a) => a.kind === kind && a.name.toLowerCase() === name.toLowerCase());
    if (dup) { if (d < dup.km) Object.assign(dup, { lat: best.lat, lng: best.lng, km: d }); } else all.push({ id: uid(), name, kind, lat: best.lat, lng: best.lng, km: d, on: false });
  }
  const out: Place[] = [];
  for (const k of Object.keys(KINDS) as PlaceKind[]) all.filter((a) => a.kind === k).sort((a, b) => a.km - b.km).slice(0, LIMIT[k][0]).forEach((a, i) => out.push({ ...a, on: i < LIMIT[k][1] }));
  return out;
}

/** Location bullets stating only what the map data shows. The user's own notes come first on the slide. */
export function placeBullets(places: Place[], no?: Map<string, number>): [string, string][] {
  const on = places.filter((p) => p.on).sort((a, b) => a.km - b.km), list = (ks: PlaceKind[]) => on.filter((p) => ks.includes(p.kind)).map((p) => `${no?.has(p.id) ? `[${no.get(p.id)}] ` : ""}${p.name}, ${kmText(p.km)}`).join("; ");
  return ([["Road access", list(["road"])], ["Air, sea and transit links", list(["airport", "port", "transit"])], ["Business and government", list(["business"])], ["Retail and hotels", list(["retail", "hotel"])], ["Healthcare and education", list(["health", "education"])], ["Landmarks", list(["landmark"])]] as [string, string][]).filter((x) => x[1]);
}

const proj = (p: Pt, z: number) => { const n = 256 * 2 ** z, s = Math.sin((p.lat * Math.PI) / 180); return { x: ((p.lng + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n }; };

async function base(g: CanvasRenderingContext2D, W: number, H: number, c: { x: number; y: number }, z: number, scale: number) {
  const w = W / scale, h = H / scale, x0 = c.x - w / 2, y0 = c.y - h / 2, n = 2 ** z, jobs: Promise<void>[] = []; let failed = 0;
  g.fillStyle = "#e8ecee"; g.fillRect(0, 0, W, H);
  for (let i = Math.floor(x0 / 256); i * 256 < x0 + w; i++) for (let j = Math.floor(y0 / 256); j * 256 < y0 + h; j++) if (j >= 0 && j < n)
    jobs.push(loadImage(TILES.replace("{z}", `${z}`).replace("{x}", `${((i % n) + n) % n}`).replace("{y}", `${j}`)).then((im) => { g.drawImage(im, (i * 256 - x0) * scale, (j * 256 - y0) * scale, 256 * scale + 0.6, 256 * scale + 0.6); }, () => { failed++; }));
  await Promise.all(jobs); if (failed > jobs.length / 4) throw new Error("map tiles unavailable");
  const d = g.getImageData(0, 0, W, H), a = d.data;                                  // mute the colours so the markers carry the slide
  for (let k = 0; k < a.length; k += 4) { const l = 0.3 * a[k] + 0.59 * a[k + 1] + 0.11 * a[k + 2]; a[k] = a[k] * 0.35 + l * 0.65 * 0.98 + 3; a[k + 1] = a[k + 1] * 0.35 + l * 0.65 + 2; a[k + 2] = a[k + 2] * 0.35 + l * 0.65 * 1.01 + 3; }
  g.putImageData(d, 0, 0);
}
function marker(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.save(); g.shadowColor = "rgba(0,0,0,.35)"; g.shadowBlur = r * 0.5; g.shadowOffsetY = r * 0.15; g.fillStyle = "#962d22"; g.beginPath(); g.arc(x, y - r * 1.6, r, Math.PI * 0.82, Math.PI * 2.18); g.lineTo(x, y); g.closePath(); g.fill(); g.restore();
  g.fillStyle = "#fff"; g.beginPath(); g.arc(x, y - r * 1.6, r * 0.42, 0, 7); g.fill();
}

/** Map with the property marked and nearby places numbered, plus a city-scale inset. */
export async function drawMap(pin: Pt, title: string, places: Place[], w: number, h: number): Promise<{ data: string; shown: Place[] }> {
  const W = Math.round(w * 190), H = Math.round(h * 190), c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d", { willReadFrequently: true })!, S = 1.5;
  const near = places.filter((p) => p.on && p.km <= 6).sort((a, b) => a.km - b.km).slice(0, 12); let z = 16;
  const fits = (q: number) => { const o = proj(pin, q); return near.every((p) => { const a = proj(p, q); return Math.abs(a.x - o.x) * S < W / 2 - 60 && Math.abs(a.y - o.y) * S < H / 2 - 60; }); };
  while (z > 12 && !fits(z)) z--;
  const o = proj(pin, z); await base(g, W, H, o, z, S);
  const at = (p: Pt) => { const a = proj(p, z); return { x: (a.x - o.x) * S + W / 2, y: (a.y - o.y) * S + H / 2 }; };
  const shown = near.filter((p) => { const a = at(p); return a.x > 20 && a.x < W - 20 && a.y > 20 && a.y < H - 20; }), used: { x: number; y: number }[] = [];
  g.font = "bold 25px Arial"; const tw = Math.min(W * 0.6, g.measureText(title).width), hidden = (x: number, y: number) => Math.abs(x - W / 2) < tw / 2 + 42 && y > H / 2 - 92 && y < H / 2 + 78;     // keep clear of the pin and its label
  g.textAlign = "center"; g.textBaseline = "middle";
  shown.forEach((p, i) => {
    const a = at(p), b = { ...a }; for (let k = 0; k < 120 && (hidden(b.x, b.y) || used.some((u) => Math.hypot(u.x - b.x, u.y - b.y) < 46)); k++) { const t = k * 0.9; b.x = a.x + Math.cos(t) * (30 + k * 2.5); b.y = a.y + Math.sin(t) * (30 + k * 2.5); } used.push(b);
    if (b.x !== a.x) { g.strokeStyle = "#173a4e"; g.lineWidth = 2; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
    g.fillStyle = "#fff"; g.beginPath(); g.arc(b.x, b.y, 22, 0, 7); g.fill(); g.fillStyle = "#173a4e"; g.beginPath(); g.arc(b.x, b.y, 19, 0, 7); g.fill(); g.fillStyle = "#fff"; g.font = "bold 21px Arial"; g.fillText(`${i + 1}`, b.x, b.y + 1);
  });
  marker(g, W / 2, H / 2, 25);
  g.font = "bold 25px Arial"; g.fillStyle = "#962d22"; g.fillRect(W / 2 - tw / 2 - 14, H / 2 + 10, tw + 28, 40); g.fillStyle = "#fff"; g.fillText(title, W / 2, H / 2 + 31, tw);
  // city-scale inset
  const iw = Math.round(W * 0.25), ih = Math.round(H * 0.28), k = document.createElement("canvas"); k.width = iw; k.height = ih;
  try { const kg = k.getContext("2d", { willReadFrequently: true })!; await base(kg, iw, ih, proj(pin, 10), 10, 1); marker(kg, iw / 2, ih / 2 + 12, 13); g.fillStyle = "#fff"; g.fillRect(W - iw - 26, 14, iw + 12, ih + 12); g.drawImage(k, W - iw - 20, 20); } catch { /* the main map is enough */ }
  // scale bar and the credit that the map licence requires
  const mpp = (40075016.7 * Math.cos((pin.lat * Math.PI) / 180)) / (256 * 2 ** z) / S, len = [100, 200, 500, 1000, 2000, 5000].filter((m) => m / mpp < W * 0.2).pop() ?? 100, px = len / mpp;
  g.fillStyle = "rgba(255,255,255,.88)"; g.fillRect(14, H - 58, px + 28, 46); g.fillStyle = "#18232b"; g.fillRect(28, H - 24, px, 4); g.font = "18px Arial"; g.fillText(len >= 1000 ? `${len / 1000} km` : `${len} m`, 28 + px / 2, H - 40);
  g.textAlign = "right"; g.font = "16px Arial"; const cw = g.measureText(CREDIT).width; g.fillStyle = "rgba(255,255,255,.88)"; g.fillRect(W - cw - 20, H - 28, cw + 20, 28); g.fillStyle = "#18232b"; g.fillText(CREDIT, W - 10, H - 13);
  return { data: c.toDataURL("image/jpeg", 0.9), shown };
}
