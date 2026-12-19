// Builds the investment memorandum as an editable PowerPoint file, entirely in the browser.
// Order matters: written for a board that has never heard of the deal. What it is, where, who pays, why, on what terms,
// and only then cash, returns, risks and the decision. Technical detail goes in the appendix.
import type PptxGenJS from "pptxgenjs";
import { GROUPS, SCENARIOS, SPEC, monthLabel, parseMonth, type DealFile, type Flag, type Model } from "@/lib/deal";
import { run, type Shift } from "@/lib/engine";
import { money, mult, pct, signed } from "@/lib/format";
import { big, cap, clip, facts, lines, num, yrs as span, type Facts } from "./content";
import { drawMap, kmText, placeBullets } from "./map";
import { crop } from "./photos";

type Slide = PptxGenJS.Slide; type Row = PptxGenJS.TableRow; type Cell = PptxGenJS.TableCell; type TextOpt = PptxGenJS.TextPropsOptions;
const HEX = { dk1: "18232B", lt1: "FFFFFF", dk2: "173A4E", lt2: "EEF2F3", accent1: "173A4E", accent2: "B9822B", accent3: "7C929D", accent4: "17603F", accent5: "962D22", accent6: "C9D3D8", hlink: "173A4E", folHlink: "55636D" };
const HEAD = "Cambria", BODY = "Calibri", X = 0.6, W = 12.13, TOP = 1.5;

/** Largest size, down to 10.5pt, at which the text fits its box. Uses a cautious average letter width. */
function fitSize(items: (string | [string, string])[], w: number, h: number, max: number) {
  for (let z = max; z > 10.5; z -= 0.5) { const per = ((w - 0.2) * 72) / (z * 0.5), need = items.reduce((a, t) => a + (Math.ceil((typeof t === "string" ? t : `${t[0]}: ${t[1]}`).length / per) * z * 1.22 + 7) / 72, 0); if (need <= h) return z; }
  return 10.5;
}
async function applyTheme(buf: ArrayBuffer) {
  const { default: JSZip } = await import("jszip"), z = await JSZip.loadAsync(buf);
  for (const f of Object.keys(z.files).filter((n) => /^ppt\/theme\/theme\d+\.xml$/.test(n))) {
    const x = (await z.file(f)!.async("string")).replace(/<a:clrScheme[\s\S]*?<\/a:clrScheme>/, `<a:clrScheme name="Deal memorandum">${Object.entries(HEX).map(([k, c]) => `<a:${k}><a:srgbClr val="${c}"/></a:${k}>`).join("")}</a:clrScheme>`);
    z.file(f, x);
  }
  const out = new JSZip(); for (const f of Object.values(z.files)) if (!f.dir) out.file(f.name, await f.async("uint8array"), { createFolders: false });      // folder entries can stop some cloud viewers opening the file
  return out.generateAsync({ type: "blob", compression: "DEFLATE", mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
}

export async function buildMemo(d: DealFile, m: Model, flags: Flag[]): Promise<{ file: Blob; slides: number; warnings: string[] }> {
  const { default: Pptx } = await import("pptxgenjs"), p = new Pptx(), C = p.SchemeColor, F: Facts = facts(d, m, flags), { s, v, cur, r, runs, years } = F, im = d.im, warnings: string[] = [];
  const name = String(d.inputs.deal_name), draft = F.unconfirmed.length > 0 || flags.some((f) => f.level === "Critical"), esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const INK = C.text1, NAVY = C.text2, WHITE = C.background1, PALE = C.background2, GREY = "55636D", GOLD = C.accent2, BAD = C.accent5, RULE = "C9D3D8";
  p.layout = "LAYOUT_WIDE"; p.theme = { headFontFace: HEAD, bodyFontFace: BODY }; p.title = `${name} - Investment memorandum`; p.subject = "Investment memorandum"; p.author = im.preparedBy || "Deal analyser"; p.company = esc(im.preparedBy || "");
  let count = 0, section = "";
  const foot = `${name}  |  Investment memorandum${draft ? " (draft)" : ""}  |  Strictly private and confidential`;
  p.defineSlideMaster({ title: "COVER", background: { color: NAVY }, objects: [{ placeholder: { options: { name: "title", type: "title", x: X, y: 2.35, w: 5.3, h: 1.9, fontSize: 38, bold: true, color: WHITE, align: "left", valign: "bottom", margin: 0 }, text: "" } }] });
  p.defineSlideMaster({ title: "CONTENT", background: { color: WHITE }, slideNumber: { x: 12.23, y: 7.0, w: 0.5, h: 0.25, fontSize: 10, color: GREY, align: "right" },
    objects: [{ placeholder: { options: { name: "title", type: "title", x: X, y: 0.38, w: W, h: 0.55, fontSize: 28, bold: true, color: NAVY, align: "left", valign: "middle", margin: 0 }, text: "" } }, { text: { text: foot, options: { x: X, y: 7.0, w: 10, h: 0.25, fontSize: 10, color: GREY, margin: 0 } } }] });
  const add = (sec: string, title: string, lead = ""): Slide => { if (sec !== section) { p.addSection({ title: sec }); section = sec; } const sl = p.addSlide({ masterName: "CONTENT", sectionTitle: sec }); sl.addText(title, { placeholder: "title" }); if (lead) sl.addText(lead, { isTextBox: true, x: X, y: 0.95, w: W, h: 0.34, fontSize: 15, color: GREY, margin: 0, valign: "middle", fit: "shrink" }); count++; return sl; };
  const txt = (sl: Slide, t: string | PptxGenJS.TextProps[], x: number, y: number, w: number, hh: number, o: TextOpt = {}) => sl.addText(t as string, { isTextBox: true, x, y, w, h: hh, fontSize: 14, color: INK, margin: 0, valign: "top", fit: "shrink", ...o });
  const sub = (sl: Slide, t: string, x: number, y: number, w: number) => txt(sl, t, x, y, w, 0.32, { fontSize: 15, bold: true, color: NAVY, valign: "middle" });
  const note = (sl: Slide, t: string, y = 6.62) => txt(sl, t, X, y, W, 0.3, { fontSize: 10.5, color: GREY, valign: "bottom" });
  const list = (sl: Slide, items: (string | [string, string])[], x: number, y: number, w: number, hh: number, max = 14) => { const size = fitSize(items, w, hh, max), plain = items.some((t) => typeof t !== "string"); txt(sl, items.flatMap((t, i): PptxGenJS.TextProps[] => { const last = i === items.length - 1; return typeof t === "string" ? [{ text: t, options: { ...(plain ? {} : { bullet: { indent: 14 } }), breakLine: !last, paraSpaceAfter: 7 } }] : [{ text: `${t[0]}: `, options: { bold: true, color: NAVY } }, { text: t[1], options: { breakLine: !last, paraSpaceAfter: 7 } }]; }), x, y, w, hh, { fontSize: size }); };
  const none = { type: "none" as const }, line = (c = RULE, pt = 0.75) => ({ type: "solid" as const, color: c, pt });
  type C2 = string | { t: string; o?: PptxGenJS.TableCellProps };
  /** Plain ruled table: first column left, the rest right unless told otherwise. */
  const table = (sl: Slide, head: string[] | null, body: C2[][], x: number, y: number, w: number, colW: number[], o: { size?: number; row?: number; bold?: number[]; left?: number[] } = {}) => {
    const size = o.size ?? 12, tot = colW.reduce((a, b) => a + b, 0), left = new Set([0, ...(o.left ?? [])]);
    const mk = (c: C2, j: number, hd: boolean, i: number): Cell => { const q = typeof c === "string" ? { t: c, o: {} } : { o: {}, ...c }, b = o.bold?.includes(i); return { text: q.t, options: { align: left.has(j) ? "left" : "right", valign: "middle", fontSize: size, color: hd ? GREY : INK, bold: hd || b, margin: [0.02, 0.06, 0.02, j ? 0.06 : 0], border: [b && !hd ? line("18232B") : none, none, hd ? line("18232B", 1) : line(), none], ...q.o } }; };
    const rows: Row[] = []; if (head) rows.push(head.map((c, j) => mk(c, j, true, -1))); body.forEach((b, i) => rows.push(b.map((c, j) => mk(c, j, false, i))));
    sl.addTable(rows, { x, y, w, colW: colW.map((c) => (c / tot) * w), rowH: o.row ?? 0.32 });
  };
  const font = { catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt", dataLabelFontFace: "+mn-lt", legendFontFace: "+mn-lt", catAxisLabelFontSize: 11, valAxisLabelFontSize: 11, dataLabelFontSize: 11, catAxisLabelColor: GREY, valAxisLabelColor: GREY, dataLabelColor: "18232B", legendFontSize: 11, legendColor: GREY };
  const quiet = { valAxisHidden: true, valGridLine: { style: "none" as const }, catGridLine: { style: "none" as const }, valAxisLineShow: false };
  const kpis = (sl: Slide, items: [string, string, boolean?][], y: number, x = X, w = W) => { const n = items.length, g = 0.2, bw = (w - g * (n - 1)) / n; items.forEach(([a, b, bad], i) => { const bx = x + i * (bw + g); sl.addShape(p.ShapeType.rect, { x: bx, y, w: bw, h: 1.05, fill: { color: bad ? BAD : PALE }, objectName: `Figure: ${b}` }); txt(sl, a, bx + 0.14, y + 0.12, bw - 0.24, 0.48, { fontSize: 23, bold: true, color: bad ? WHITE : NAVY, valign: "middle", fontFace: HEAD }); txt(sl, b, bx + 0.14, y + 0.63, bw - 0.24, 0.32, { fontSize: 11.5, color: bad ? WHITE : GREY, valign: "middle" }); }); };
  const yieldChart = (sl: Slide, labels: string[], values: number[], x: number, y: number, w: number, hh: number, altText: string) => sl.addChart(p.ChartType.bar, [{ name: "Dividend yield", labels, values }], { x, y, w, h: hh, ...font, ...quiet, chartColors: [HEX.dk2], invertedColors: [HEX.accent5], barGapWidthPct: 55, showValue: true, dataLabelFormatCode: "0.0%", dataLabelPosition: "outEnd", valAxisMaxVal: Math.max(0.01, ...values) * 1.18, valAxisMinVal: Math.min(0, ...values) * 1.25, catAxisLabelPos: "low", showLegend: false, altText } as never);
  if (/hurdle/i.test([im.description, im.thesis, im.market, im.locationNotes, im.conditions, im.nextSteps].join(" "))) warnings.push("Your own text mentions the hurdle, and it appears in the memorandum as you wrote it.");
  const photos = im.photos.filter((q) => q.data);

  // ---------------- cover
  p.addSection({ title: "Overview" }); section = "Overview";
  { const sl = p.addSlide({ masterName: "COVER", sectionTitle: "Overview" }); count++;
    sl.addText(name, { placeholder: "title" });
    txt(sl, "Investment memorandum", X, 4.45, 5.3, 0.4, { fontSize: 20, color: WHITE });
    txt(sl, [F.place, `${d.inputs.asset_class}, ${money(v.nla)} sqm`].filter(Boolean).join("\n"), X, 4.95, 5.3, 0.7, { fontSize: 15, color: C.accent6 });
    txt(sl, [im.preparedBy, new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }), draft ? "Draft, subject to confirmation of inputs" : ""].filter(Boolean).join("\n"), X, 5.95, 5.3, 0.75, { fontSize: 13, color: C.accent6 });
    txt(sl, "Strictly private and confidential", X, 7.0, 5.3, 0.25, { fontSize: 10.5, color: C.accent6 });
    if (photos[0]) sl.addImage({ data: await crop(photos[0].data!, 6.83, 7.5), x: 6.5, y: 0, w: 6.83, h: 7.5, altText: photos[0].caption || `${name}, exterior` });
    else ([[`${money(v.nla)} sqm`, `${d.inputs.asset_class}`], [pct(F.let_pct, 0), "Occupancy at closing"], [`${F.tenants}`, F.tenants === 1 ? "Tenant" : "Tenants"], [`${cur} ${big(F.rent)}`, "Passing rent a year"]] as const).forEach(([a, b], i) => { txt(sl, a, 7.6, 1.35 + i * 1.3, 5, 0.65, { fontSize: 34, bold: true, color: WHITE, fontFace: HEAD, valign: "bottom" }); txt(sl, b, 7.6, 2.02 + i * 1.3, 5, 0.3, { fontSize: 13, color: C.accent6 }); });
  }

  // ---------------- 1. the opportunity
  // What it is, who pays, what is proposed. No return figures here: the reader has not met the deal yet.
  { const sl = add("Overview", "Transaction overview"), vac = v.nla * (1 - F.let_pct), pic = photos[1] ?? photos[0], w = pic ? 7.1 : 7.9, n = F.events.length, expired = m.tenants.some((t) => !t.vacant && F.left(t) === 0);
    const todo = [vac > 1 ? `lease up ${money(vac)} sqm of ${expired ? "vacant and expired" : "vacant"} space` : "", n ? `renew or re-let ${num(n)} lease${n > 1 ? "s" : ""} expiring during the hold` : ""].filter(Boolean).join(", and ");
    const rows = ([
      ["Asset", [`${d.inputs.asset_class}, ${money(v.nla)} sqm`, im.tenure.toLowerCase(), im.yearBuilt ? `built in ${im.yearBuilt}` : ""].filter(Boolean).join(", ")],
      ["Location", F.place],
      ["Tenancy", `${pct(F.let_pct, 0)} let. ${cap(num(F.tenants))} tenant${F.tenants === 1 ? "" : "s"} paying ${cur} ${money(F.rent)} a year${F.tenants > 1 && F.top[0] ? `, led by ${clip(F.top[0].name, 40)} at ${pct(F.topShare, 0)}` : ""}`],
      ["Seller", im.seller],
      ["Purchase price", `${cur} ${big(s.price)} (${cur} ${money(s.price / v.nla)} per sqm)`],
      ["Financing", s.loan ? `${cur} ${big(s.equity)} equity and ${cur} ${big(s.loan)} senior debt, including purchase costs` : `${cur} ${big(s.equity)} equity, including purchase costs. No debt`],
      ["Timing", `Closing in ${monthLabel(m.close)}, exit in ${monthLabel(m.close + r.H - 1)}`],
      ["Strategy", todo ? cap(todo) : "Hold for contracted income"]] as [string, string][]).filter((q) => q[1]);
    table(sl, null, rows.map(([a, b]): C2[] => [{ t: a, o: { bold: true, color: NAVY } }, b]), X, TOP, w, [1.6, 5.5], { size: 15, row: 4.8 / rows.length, left: [1] });
    if (pic) sl.addImage({ data: await crop(pic.data!, 4.6, 4.8), x: 8.13, y: TOP, w: 4.6, h: 4.8, altText: pic.caption || name });
    else ([[`${money(v.nla)} sqm`, "Net lettable area"], [pct(F.let_pct, 0), "Occupancy at closing"], [`${cur} ${big(F.rent)}`, "Passing rent a year"], [`${cur} ${big(s.price)}`, "Purchase price"]] as const).forEach(([a, b], i) => kpis(sl, [[a, b]], TOP + i * 1.25, 8.9, 3.83)); }

  // ---------------- 2. the property
  if (photos.length || lines(im.description).length) {
    const sl = add("Property", "Property overview"), ds = lines(im.description), f: [string, string][] = [["Net lettable area", `${money(v.nla)} sqm`], ["Tenants", `${m.tenants.filter((t) => !t.vacant).length}`], ["Passing rent", `${cur} ${money(F.rent)} a year`], ["Year built", im.yearBuilt], ["Tenure", im.tenure]], rows = f.filter((t) => t[1]).map(([a, b]) => [a, b]);
    if (photos[0]) { sl.addImage({ data: await crop(photos[0].data!, 7.2, 4.95), x: X, y: TOP, w: 7.2, h: 4.95, altText: photos[0].caption || `${name}` }); if (photos[0].caption) txt(sl, photos[0].caption, X, 6.5, 7.2, 0.28, { fontSize: 11, color: GREY }); if (ds.length) list(sl, ds.slice(0, 6), 8.15, TOP, 4.58, 2.9); table(sl, null, rows, 8.15, ds.length ? 4.55 : TOP, 4.58, [1.7, 2.4], { size: 13, row: 0.38 }); }
    else { list(sl, ds, X, TOP, 7, 4.9, 16); table(sl, null, rows, 8.15, TOP, 4.58, [1.7, 2.4], { size: 13, row: 0.4 }); }
    const rest = photos.slice(1), capt = new Map<string, string>();
    for (let i = 0; i < rest.length; i += 4) { const g = rest.slice(i, i + 4), n = g.length, sl2 = add("Property", rest.length > 4 ? `Property photographs (${i / 4 + 1} of ${Math.ceil(rest.length / 4)})` : "Property photographs");
      const box: [number, number, number, number][] = n === 1 ? [[X, TOP, W, 4.95]] : n === 2 ? [[X, TOP, 5.97, 4.95], [6.76, TOP, 5.97, 4.95]] : n === 3 ? [[X, TOP, 7.2, 4.95], [8.0, TOP, 4.73, 2.2], [8.0, 4.25, 4.73, 2.2]] : [[X, TOP, 5.97, 2.2], [6.76, TOP, 5.97, 2.2], [X, 4.25, 5.97, 2.2], [6.76, 4.25, 5.97, 2.2]];
      for (let k = 0; k < n; k++) { const [x, y, w, hh] = box[k]; capt.set(g[k].id, g[k].caption); sl2.addImage({ data: await crop(g[k].data!, w, hh), x, y, w, h: hh, altText: g[k].caption || `${name}, photograph ${i + k + 2}` }); if (g[k].caption) txt(sl2, g[k].caption, x, y + hh + 0.05, w, 0.28, { fontSize: 11, color: GREY }); } }
  }

  // ---------------- location
  if (im.pin || lines(im.locationNotes).length || im.places.some((q) => q.on)) {
    const on = im.places.filter((q) => q.on).sort((a, b) => a.km - b.km), road = on.find((q) => q.kind === "road"), air = on.find((q) => q.kind === "airport");
    const lead = road && air ? `${kmText(road.km)} from ${road.name} and ${kmText(air.km)} from ${air.name}` : road ? `${kmText(road.km)} from ${road.name}` : F.place;
    const sl = add("Property", "Location", lead); let map: Awaited<ReturnType<typeof drawMap>> | null = null;
    if (im.pin) try { map = await drawMap(im.pin, name, im.places, 7.5, 4.95); } catch { warnings.push("The map could not be loaded, so the location page has no map. Check the connection and download again."); }
    const x = map ? 8.35 : X, w = map ? 4.38 : W, no = new Map(map?.shown.map((q, i) => [q.id, i + 1])), locBullets = [...lines(im.locationNotes).slice(0, 6), ...placeBullets(im.places, no)];
    if (map) sl.addImage({ data: map.data, x: X, y: TOP, w: 7.5, h: 4.95, altText: `Map of ${name}${im.city ? ` in ${im.city}` : ""} with ${map.shown.length} nearby places marked` });
    if (locBullets.length) list(sl, locBullets.slice(0, 12), x, TOP, w, 4.95, map ? 14.5 : 16);
    if (map || on.length) note(sl, `${no.size ? "Numbers in brackets match the map. " : ""}Distances are straight lines, not drive times. Map data \u00a9 OpenStreetMap contributors.`);
  }

  // ---------------- 3. the market, only from what the team has written
  if (lines(im.market).length || im.comps.some((c) => c.name)) { const mk = lines(im.market), cs = im.comps.filter((c) => c.name), sl = add("Market", mk.length ? "Market overview" : "Comparable transactions"), y = mk.length ? (cs.length ? 4.05 : 0) : TOP;
    if (mk.length) list(sl, mk.slice(0, 8), X, TOP, W, cs.length ? 2.4 : 5, cs.length ? 14 : 17);
    if (cs.length) table(sl, ["Comparable", "Type", "Date", "Price or rent", "Yield or rate", "Source"], cs.slice(0, 7).map((c) => [c.name, c.type, c.date || "-", c.price || "-", c.metric || "-", c.source || { t: "Not stated", o: { color: BAD } }]), X, y, W, [3, 0.9, 1.1, 1.8, 1.8, 2.6], { size: 12, row: 0.35, left: [1, 5] }); }

  // ---------------- 4. who pays the rent
  { const rows = m.tenants.map((t): C2[] => { const e = F.leaseEnd(t), yrs = F.left(t) / 12; const nm = clip(t.name, 31); return t.vacant ? [nm, money(t.area), "-", "-", money(t.erv), "-", "-", "-", "-"] : [nm, money(t.area), money(t.rent), money(t.area ? t.rent / t.area : 0), money(t.erv), t.end === null ? "None" : monthLabel(t.end), t.brk === null ? "-" : monthLabel(t.brk), e.at === null || yrs === 0 ? { t: "Expired", o: { color: BAD, bold: true } } : yrs.toFixed(1), pct(t.rent / F.rent, 0)]; });
    const per = 12; for (let i = 0; i < rows.length; i += per) { const last = i + per >= rows.length, part = rows.slice(i, i + per), sl = add("Tenancy", i ? "Tenancy schedule, continued" : "Tenancy schedule", i || !F.top[0] ? "" : `${cap(num(F.tenants))} tenant${F.tenants === 1 ? "" : "s"} paying ${cur} ${money(F.rent)} a year`);
      if (last) part.push(["Total", money(v.nla), money(F.rent), "", "", "", "", F.walt.toFixed(1), "100%"]);
      table(sl, ["Tenant", "Area, sqm", `Rent a year, ${cur}`, "Rent per sqm", "Market rent per sqm", "Expiry", "Break", "Years left", "Share of rent"], part, X, TOP, W, [2.6, 1, 1.35, 1, 1.3, 1.05, 1.05, 0.9, 1], { size: 12, row: 0.35, bold: last ? [part.length - 1] : [] });
      note(sl, "Years left is to the earlier of expiry and any break assumed to be exercised. Total is weighted by rent (WALT)."); } }
  { const sl = add("Tenancy", "Lease profile", `WALT of ${F.walt.toFixed(1)} years, with passing rent ${Math.abs(F.reversion) < 0.015 ? "in line with" : `${pct(Math.abs(F.reversion), 0)} ${F.reversion > 0 ? "below" : "above"}`} market`);
    kpis(sl, [[`${F.walt.toFixed(1)} years`, "WALT, by rent"], [pct(F.let_pct, 0), "Occupancy at closing"], [pct(F.topShare, 0), "Largest tenant, share of rent"], [signed(F.reversion, 1), "Reversion to market rent"]], TOP);
    sub(sl, "Lease expiry, share of rent", X, 2.85, 6); sl.addChart(p.ChartType.bar, [{ name: "Share of rent", labels: F.expiry.map((e) => e[0]), values: F.expiry.map((e) => e[1]) }], { x: X - 0.1, y: 3.2, w: 6, h: 3.4, ...font, ...quiet, chartColors: [HEX.dk2], barGapWidthPct: 60, showValue: true, dataLabelFormatCode: "0%", dataLabelPosition: "outEnd", valAxisMinVal: 0, altText: "Share of passing rent expiring by year" } as never);
    const ten = F.top.slice(0, 8).reverse(); sub(sl, "Rent by tenant", 7, 2.85, 5.7); sl.addChart(p.ChartType.bar, [{ name: "Share of rent", labels: ten.map((t) => clip(t.name, 26)), values: ten.map((t) => t.rent / F.rent) }], { x: 6.9, y: 3.2, w: 5.8, h: 3.4, barDir: "bar", ...font, ...quiet, chartColors: [HEX.accent3], barGapWidthPct: 45, showValue: true, dataLabelFormatCode: "0%", dataLabelPosition: "outEnd", valAxisMinVal: 0, altText: "Share of passing rent by tenant" } as never);
    note(sl, "Expiry is the earlier of lease end and any break assumed to be exercised."); }

  // ---------------- 5. the case, in the team's own words
  { const own = lines(im.thesis).slice(0, 6), pic = photos[2]; if (own.length) { const sl = add("Rationale", "Investment rationale"); list(sl, own, X, TOP, pic ? 7 : W, 5, 20); if (pic) sl.addImage({ data: await crop(pic.data!, 4.6, 4.8), x: 8.13, y: TOP, w: 4.6, h: 4.8, altText: pic.caption || name }); } }

  // ---------------- 6. the transaction and plan
  { const sl = add("Transaction", "Sources and uses", s.loan ? `Total cost of ${cur} ${big(s.uses)}, funded by ${cur} ${big(s.equity)} of equity and ${cur} ${big(s.loan)} of senior debt` : `Total cost of ${cur} ${big(s.uses)}, funded by equity`), q = (x: number) => [money(x), pct(x / s.uses, 1)];
    const uses: C2[][] = [["Purchase price", ...q(s.price)], ["Transfer tax", ...q(s.price * v.transfer_tax)], ["Other purchase costs and due diligence", ...q(s.price * v.acq_cost + v.dd_cost)], ["Capex at closing", ...q(v.capex_initial)], ...(s.loan ? [["Loan arrangement fee", ...q(s.loan * v.arr_fee)]] : []), ["Total uses", ...q(s.uses)]];
    sub(sl, "Uses and sources of funds", X, TOP, 6); table(sl, [cur, "Amount", "Share"], uses, X, 1.9, 6.1, [3.4, 1.5, 1], { size: 13, row: 0.36, bold: [uses.length - 1] });
    table(sl, null, [["Senior loan", ...q(s.loan)], ["Equity", ...q(s.equity)], ["Total sources", ...q(s.uses)]], X, 4.65, 6.1, [3.4, 1.5, 1], { size: 13, row: 0.36, bold: [2] });
    const terms: [string, string][] = [["Asset", `${d.inputs.asset_class}, ${money(v.nla)} sqm`], ["Location", F.place], ["Seller", im.seller], ["Tenure", im.tenure], ["Price per sqm", `${cur} ${money(s.price / v.nla)}`], ["Year 1 NOI yield", `${pct(s.entry_yield, 1)} on price`], ["Expected closing", monthLabel(m.close)], ["Hold period", `${span(v.hold_years)}, exit ${monthLabel(m.close + r.H - 1)}`], ["Exit yield", pct(s.exit_yield)], ["Fund fee", `${pct(v.am_fee)} of equity a year`]];
    sub(sl, "Key terms", 7.3, TOP, 5.4); table(sl, null, terms.filter((t) => t[1]).map(([a, b]) => [a, b]), 7.3, 1.9, 5.43, [1.6, 3], { size: 13, row: 0.38, left: [1] });
  }

  { const roll = F.events.reduce((a, e) => a + e.share, 0), sl = add("Business plan", "Business plan", F.events.length ? `${cap(num(F.events.length))} lease${F.events.length > 1 ? "s" : ""} covering ${pct(roll, 0)} of rent expire${F.events.length > 1 ? "" : "s"} during the ${span(v.hold_years).replace(/ years?/, "-year")} hold` : `No lease expires during the ${span(v.hold_years).replace(/ years?/, "-year")} hold`);
    sub(sl, "Lease events", X, TOP, 6.4); if (F.events.length) table(sl, ["Tenant", "Event", "Date", "Hold year", `Rent, ${cur}`, "Share"], F.events.slice(0, 12).map((e) => [clip(e.tenant, 25), e.what, monthLabel(e.month), `${e.year}`, money(e.rent), pct(e.share, 0)]), X, 1.9, 6.7, [2.2, 1.2, 1, 0.8, 1, 0.7], { size: 12, row: 0.34, left: [1] }); else txt(sl, "All leases run past the exit date.", X, 1.95, 6.5, 0.4);
    const as: [string, string][] = [["Renewal probability", pct(v.renewal_prob, 0)], ["Void on tenant departure", `${v.downtime} months`], ["Lease-up of vacant space", `${v.leaseup} months`], ["Rent-free, new lease and renewal", `${v.rf_new} and ${v.rf_renew} months`], ["Fit-out per sqm, new lease and renewal", `${money(v.ti_new)} and ${money(v.ti_renew)}`], ["Letting fee, new lease and renewal", `${pct(v.lc_new, 0)} and ${pct(v.lc_renew, 0)}`], ["Market rent growth", `${pct(v.erv_growth, 1)} a year`], ["General vacancy", pct(v.gen_vac, 1)], ["Cost growth", `${pct(v.opex_growth, 1)} a year`], ["Capex reserve per sqm", money(v.capex_reserve)]];
    sub(sl, "Leasing and cost assumptions", 7.75, TOP, 5); table(sl, null, as, 7.75, 1.9, 4.98, [3, 1.6], { size: 12, row: 0.36 }); note(sl, `${F.events.length > 12 ? `${F.events.length - 12} later lease events are not listed. ` : ""}Renewal probability, voids, rent-free periods and letting costs are applied lease by lease.`); }

  // ---------------- 7. the numbers: cash, loan, then returns
  { const L: [string, string, number, boolean?][] = [["Contract rent", "rent", 1], ["Rent-free", "free", -1], ["General vacancy", "gvac", -1], ["Other income and recoveries", "oi", 1], ["Running costs", "opx", -1], ["Net operating income", "noi", 1, true], ["Letting fees and fit-out", "lcap", -1], ["Capex reserve", "capex", -1], ["Debt service", "ds", -1], ["Cash sweep to lender", "sweep", -1], ["Income tax", "tax", -1], ["Fund fee", "fee", -1], ["Distributable cash", "div", 1, true]];
    const ys = years.map((q) => ({ ...q, oi: q.other + q.recov })) as Record<string, number>[], rows: C2[][] = L.filter(([, k, , b]) => b || ys.some((q) => Math.abs(q[k]) > 0.5)).map(([a, k, g]) => [a, ...ys.map((q) => money(q[k] * g))]), bold = rows.flatMap((q, i) => (["Net operating income", "Distributable cash"].includes(q[0] as string) ? [i] : []));
    const n1 = years[0].noi, n2 = years[years.length - 1].noi, unit = (q: number) => Math.max(n1, n2) >= 1e6 ? `${(q / 1e6).toFixed(2)}m` : money(q), sl = add("Financials", "Cash flow projections", years.length > 1 ? `NOI of ${cur} ${unit(n1)} in year 1 and ${cur} ${unit(n2)} in year ${years.length}` : `NOI of ${cur} ${big(n1)}`);
    table(sl, [cur, ...years.map((q) => `Year ${q.year}`)], rows, X, TOP, W, [2.5, ...years.map(() => 1.05)], { size: years.length > 7 ? 11 : 12, row: 0.335, bold }); note(sl, "Excludes sale and refinancing proceeds."); }
  if (s.loan > 0) { const lim = s.loan === s.ltv_test ? "loan to value" : s.loan === s.dscr_test ? "debt service cover" : "debt yield", sl = add("Financials", "Debt financing", `${cur} ${big(s.loan)} senior loan at ${pct(s.loan / s.price, 0)} of purchase price, with interest at ${pct(v.base_rate + v.margin)}`);
    sub(sl, "Loan sizing", X, TOP, 5.5); table(sl, ["Test", "Limit", `Loan allowed, ${cur}`], [["Loan to value", pct(v.ltv_max, 0), money(s.ltv_test)], ["Debt service cover, stressed", mult(v.size_dscr), money(s.dscr_test)], ["Debt yield", pct(v.size_dy, 1), money(s.dy_test)], ["Loan amount", "Lowest", money(s.loan)]], X, 1.85, 5.7, [2.6, 1, 1.8], { size: 13, row: 0.36, bold: [3] });
    sub(sl, "Terms", X, 3.95, 5.5); table(sl, null, [["Interest rate", pct(v.base_rate + v.margin)], ["Term and interest-only period", `${v.loan_term} years, ${v.io_months} months`], ["Amortisation", `${v.amort_years} years`], ["Covenants", `DSCR ${mult(v.cov_dscr)}, LTV ${pct(v.cov_ltv, 0)}`], ...(v.loan_term < v.hold_years ? [["Refinancing", v.refi_on ? `At ${pct(v.refi_rate)}; net ${s.refi_net >= 0 ? "proceeds" : "shortfall"} ${money(Math.abs(s.refi_net))}` : `Repaid from equity: ${money(Math.abs(s.refi_net))}`]] : [])] as string[][], X, 4.32, 5.7, [2.4, 3], { size: 13, row: 0.36 });
    const cover = years.map((q) => q.dscr).filter((q) => Number.isFinite(q)); if (cover.length) { const labs = years.filter((q) => Number.isFinite(q.dscr)).map((q) => `Year ${q.year}`); sub(sl, "Debt service cover ratio (DSCR)", 6.9, TOP, 5.8); sl.addChart([{ type: p.ChartType.bar, data: [{ name: "DSCR", labels: labs, values: cover }], options: { chartColors: [HEX.dk2], barGapWidthPct: 55, showValue: true, dataLabelFormatCode: '0.00"x"', dataLabelPosition: "outEnd" } }, { type: p.ChartType.line, data: [{ name: `${mult(v.cov_dscr)} covenant`, labels: labs, values: labs.map(() => v.cov_dscr) }], options: { chartColors: [HEX.accent5], lineSize: 2.25, lineDataSymbol: "none" } }] as never, { x: 6.8, y: 1.85, w: 5.9, h: 4.6, ...font, ...quiet, valAxisMinVal: 0, valAxisMaxVal: Math.max(...cover) * 1.15, showLegend: true, legendPos: "b", altText: "Debt service cover by year against the covenant" } as never); }
    note(sl, `Loan sized on ${lim}. Lowest DSCR ${mult(s.min_dscr)} and highest LTV ${pct(s.max_ltv, 1)} over the hold, tested monthly on forward 12-month NOI.`); }

  { const sl = add("Financials", "Dividend yield", years.length > 1 ? `Average of ${pct(s.div_avg, 1)} a year over the ${v.hold_years}-year hold` : pct(s.div_avg, 1));
    list(sl, F.points, X, TOP, 5.1, 3.5, 16); txt(sl, "Dividend yield is annual cash distributions divided by equity invested, after debt service, letting costs, capex, tax and fund fee.", X, 5.45, 5.1, 0.9, { fontSize: 12.5, color: GREY });
    sub(sl, "Dividend yield by year", 6.2, TOP, 6.5); yieldChart(sl, r.divYears.map((_, i) => `Year ${i + 1}`), r.divYears, 6.1, 1.85, 6.65, 4.75, "Dividend yield by year"); }
  { const sl = add("Financials", "Returns summary", `${s.net_irr === null ? "" : `Net IRR of ${pct(s.net_irr, 1)} and `}${s.net_irr === null ? "Net" : "net"} equity multiple of ${mult(s.net_em)}, including sale proceeds`), eff = s.noi1 > 0 ? (s.exit_noi - s.noi1) / s.entry_yield : 0;
    sub(sl, "Returns", X, TOP, 5.5); table(sl, ["", "Base case"], [["Dividend yield, average", pct(s.div_avg)], ["Dividend yield, year 1", pct(s.div_y1)], ["Dividend yield, lowest year", pct(s.div_min)], ["Net IRR to investors", pct(s.net_irr)], ["Levered IRR after tax", pct(s.lev_irr)], ["Unlevered IRR", pct(s.unlev_irr)], ["Net equity multiple", mult(s.net_em)], ["Total equity called", `${cur} ${money(s.peak_equity)}`]], X, 1.85, 5.6, [3.2, 1.8], { size: 13, row: 0.37 });
    const up = [0, eff, s.exit_value - s.price - eff, 0]; sub(sl, `Value bridge, ${cur} million`, 6.8, TOP, 5.9);
    const lab = ["Purchase price", "NOI growth", "Yield movement", "Exit value"], after1 = s.price + up[1], base = [0, Math.min(s.price, after1), Math.min(after1, s.exit_value), 0], bar = [s.price, Math.abs(up[1]), Math.abs(up[2]), s.exit_value];
    sl.addChart(p.ChartType.bar, [{ name: "Base", labels: lab, values: base.map((q) => q / 1e6) }, { name: "Value", labels: lab, values: bar.map((q) => q / 1e6) }], { x: 6.7, y: 1.85, w: 6.0, h: 3.6, barGrouping: "stacked", ...font, ...quiet, chartColors: ["FFFFFF", HEX.dk2], chartColorsOpacity: 100, barGapWidthPct: 40, showValue: false, valAxisMinVal: 0, altText: "Value bridge from purchase price to exit value" } as never);
    table(sl, lab, [[money(s.price), ...up.slice(1, 3).map((q) => ({ t: `${q >= 0 ? "+" : ""}${money(q)}` })), money(s.exit_value)]], 6.8, 5.5, 5.8, [1, 1, 1, 1], { size: 12, row: 0.36 });
    note(sl, `Exit yield of ${pct(s.exit_yield)} on ${v.exit_basis === 1 ? "forward 12-month cash NOI" : "normalised NOI"} of ${cur} ${money(s.exit_noi)}, before ${pct(v.exit_cost, 1)} selling costs.`); }

  // ---------------- 8. the risks
  { const sl = add("Risk", "Key risks and mitigation"), n = F.risks.length; table(sl, ["Risk", "Exposure", "Mitigation"], F.risks.map((q) => [{ t: q.title, o: { bold: true, color: NAVY } }, q.shows, q.action]), X, TOP, W, [1.9, 5.6, 4.6], { size: n > 6 ? 12 : 13, row: n > 6 ? 0.55 : 0.62, left: [1, 2] }); }

  { const va = runs.map((q) => q.s.div_avg), lo = va.indexOf(Math.min(...va)), hi = va.indexOf(Math.max(...va)), sl = add("Risk", "Scenario analysis", `Average dividend yield of ${pct(va[lo], 1)} in the ${SCENARIOS[lo].toLowerCase()} case to ${pct(va[hi], 1)} in the ${SCENARIOS[hi].toLowerCase()} case`), mark = (t: string, bad: boolean): C2 => ({ t, o: { color: bad ? BAD : INK, bold: bad } });
    table(sl, ["", ...SCENARIOS], [["Dividend yield, average", ...runs.map((q) => pct(q.s.div_avg))], ["Dividend yield, lowest year", ...runs.map((q) => pct(q.s.div_min))], ["Net IRR to investors", ...runs.map((q) => pct(q.s.net_irr))], ["Net equity multiple", ...runs.map((q) => mult(q.s.net_em))], ...(s.loan ? [["Lowest DSCR", ...runs.map((q) => mark(mult(q.s.min_dscr), q.s.min_dscr !== null && q.s.min_dscr < v.cov_dscr))], ["Highest LTV", ...runs.map((q) => mark(pct(q.s.max_ltv, 1), q.s.max_ltv > v.cov_ltv))]] : []), ["Equity called", ...runs.map((q) => money(q.s.peak_equity))], ["Exit value", ...runs.map((q) => money(q.s.exit_value))]], X, TOP, 7.3, [2.3, 1.2, 1.2, 1.2, 1.2], { size: 13, row: 0.37 });
    sub(sl, "Average dividend yield", 8.35, TOP, 4.3); yieldChart(sl, [...SCENARIOS], va, 8.25, 1.85, 4.5, 2.95, "Average dividend yield by scenario");
    const sc = d.scenarios, g = (k: string, i: number) => signed(sc[k][i], 1), say = (i: number) => `market rent ${g("d_erv", i)}, rent growth ${g("d_growth", i)}, renewals ${g("d_renew", i)}, voids ${sc.d_down[i] < 0 ? `\u2212${-sc.d_down[i]}` : `+${sc.d_down[i]}`} months, rates ${g("d_rate", i)}, exit yield ${signed(sc.d_yield[i], 2)}`;
    sub(sl, "Changes from the base case", X, 4.98, W); list(sl, [["Upside", say(1)], ["Downside", say(2)], ["Severe", say(3)]], X, 5.35, W, 1.2, 12.5); note(sl, `Percentage point changes, except market rent (percentage of level).${s.loan ? " Red marks a covenant breach." : ""}`); }

  // ---------------- 9. the recommendation
  { const next = lines(im.nextSteps), cond = lines(im.conditions), isNo = im.decision === "Decline" || im.decision === "Defer", sl = add("Recommendation", im.decision ? "Recommendation" : "Investment summary", im.decision), top = F.recommendation ? 3.05 : TOP;
    if (F.recommendation) txt(sl, F.recommendation, X, TOP, W, 1.35, { fontSize: 16.5 });
    const cols: [string, string[]][] = [...(cond.length ? [[isNo ? "Reasons" : "Conditions", cond]] : []), ...(next.length ? [["Next steps", next]] : [])] as [string, string[]][]; if (!cols.length) cols.push(["Key figures", F.points]);
    cols.forEach(([t, q], i) => { const x = i ? 6.93 : X, w = cols.length > 1 ? 5.8 : W; sub(sl, t, x, top, w); list(sl, q.slice(0, 8), x, top + 0.4, w, 5.3 - top - 0.4, 15); });
    kpis(sl, [[`${cur} ${big(s.equity)}`, "Equity investment"], [pct(s.div_avg, 1), "Average dividend yield"], [pct(s.net_irr, 1), "Net IRR"], [mult(s.net_em), "Net equity multiple"], [pct(runs[2].s.div_avg, 1), "Dividend yield, downside"]], 5.45); }

  // ---------------- appendix: detail for reference
  { const sl = add("Appendix", "Sensitivity analysis");
    const heat = (title: string, across: keyof Shift, al: string, cols: number[], down: keyof Shift, dl: string, rows: number[], get: "div_avg" | "net_irr", x: number, y: number) => { const f = (k: keyof Shift, q: number) => (q === 0 ? "Base" : k === "down" ? `+${q} mths` : signed(q, 1)); sub(sl, title, x, y, 5.9); txt(sl, `Across: ${al}. Down: ${dl}.`, x, y + 0.31, 5.9, 0.24, { fontSize: 11, color: GREY });
      table(sl, ["", ...cols.map((c) => f(across, c))], rows.map((b): C2[] => [{ t: f(down, b), o: { bold: true, color: GREY } }, ...cols.map((a): C2 => { const q = run(m, 0, { [across]: a, [down]: b }, get === "net_irr").s[get], me = a === 0 && b === 0; return { t: pct(q, get === "div_avg" ? 2 : 1), o: { bold: me, ...(me ? { fill: { color: PALE } } : {}) } }; })]), x, y + 0.6, 5.9, [1.1, 1, 1, 1, 1, 1], { size: 12, row: 0.3 }); };
    const PR = [-0.1, -0.05, 0, 0.05, 0.1]; if (s.loan) heat("Dividend yield: price and interest rate", "price", "purchase price", PR, "rate", "interest rate", [-0.01, 0, 0.01, 0.02], "div_avg", X, TOP); else heat("Dividend yield: price and voids", "price", "purchase price", PR, "down", "longer voids", [0, 3, 6, 12], "div_avg", X, TOP); heat("Dividend yield: rent growth and voids", "growth", "rent growth a year", [-0.02, -0.01, 0, 0.01, 0.02], "down", "longer voids", [0, 3, 6, 12], "div_avg", 6.83, TOP); heat("Net IRR: price and exit yield", "price", "purchase price", PR, "yield", "exit yield", [-0.01, -0.005, 0.005, 0.01].concat(0).sort((a, b) => a - b), "net_irr", X, 4.12); if (s.loan) heat("Net IRR: interest rate and voids", "rate", "interest rate", [-0.01, 0, 0.01, 0.02, 0.03], "down", "longer voids", [0, 3, 6, 9, 12], "net_irr", 6.83, 4.12); else heat("Net IRR: rent growth and exit yield", "growth", "rent growth a year", [-0.02, -0.01, 0, 0.01, 0.02], "yield", "exit yield", [-0.01, -0.005, 0, 0.005, 0.01], "net_irr", 6.83, 4.12); note(sl, `Base case shaded.${s.loan ? " Loan re-sized in each case." : ""}`, 6.68); }
  { const show = (x: (typeof SPEC)[number]) => { const q = d.inputs[x.key]; return x.kind === "pct" ? pct(Number(q)) : x.kind === "flag" ? (q ? "Yes" : "No") : x.kind === "date" ? monthLabel(parseMonth(String(q))!) : x.key === "exit_basis" ? (q === 1 ? "Cash" : "Normalised") : x.kind === "text" ? String(q) : `${Number(q).toLocaleString("en-GB")}${x.unit && x.unit !== "x" && !x.unit.startsWith("%") ? ` ${Number(q) === 1 ? x.unit.replace(/^(month|year)s$/, "$1") : x.unit}` : x.unit === "x" ? "x" : ""}`; };
    const rows: C2[][] = GROUPS.flatMap((g): C2[][] => [[{ t: g, o: { bold: true, color: NAVY } }, ""], ...SPEC.filter((x) => x.group === g && x.key !== "deal_name" && x.key !== "t_div").map((x): C2[] => [({ hurdle2: "Second promote tier, return above", promote2: "Promote, second tier", renewal_prob: "Renewal probability", downtime: "Void on tenant departure" } as Record<string, string>)[x.key] ?? x.label, x.critical && !d.confirmed.includes(x.key) ? { t: `${show(x)} (unconfirmed)`, o: { color: BAD } } : show(x)])]), per = 18;
    const pages = Math.ceil(rows.length / (per * 2)); for (let i = 0; i < pages; i++) { const sl = add("Appendix", `Model assumptions${pages > 1 ? ` (${i + 1} of ${pages})` : ""}`); for (const k of [0, 1]) { const part = rows.slice((i * 2 + k) * per, (i * 2 + k + 1) * per); if (part.length) table(sl, null, part, k ? 6.95 : X, TOP, 5.78, [3.3, 2.2], { size: 11, row: 0.275 }); } } }
  { const sl = add("Appendix", "Basis of preparation"); list(sl, ["Figures are projections from a monthly cash flow model using the assumptions in this appendix. Actual results will differ.", "Dividend yield is cash after debt service, letting costs, capex reserve, income tax and fund fee, divided by equity invested. It is before promote and excludes sale and refinancing proceeds.", "Net IRR and net equity multiple are after fund fee, tax and promote.", "Withholding tax, VAT, tax losses carried forward and currency movements are not modelled.", "Scenarios and sensitivities are deal team assumptions, not market forecasts.", "Tenancy, cost and title information is subject to legal, tax, technical and valuation due diligence.", "Confidential. Not an offer or solicitation to invest."], X, TOP, 11.6, 5, 15); }
  if (flags.length) { const sl = add("Appendix", "Outstanding due diligence points"); table(sl, ["Priority", "Point"], flags.slice(0, 11).map((f) => [{ t: f.level, o: { bold: true, color: f.level === "Critical" ? BAD : f.level === "High" ? GOLD : GREY } }, f.text]), X, TOP, W, [1.1, 11], { size: 12.5, row: 0.42, left: [1] }); if (flags.length > 11) { note(sl, `${flags.length - 11} further points not listed.`); } }

  { const sl = add("Appendix", "Glossary"), g: [string, string][] = [["Dividend yield", "Annual cash distributions divided by equity invested."], ["Passing rent", "Rent currently payable under the leases."], ["Market rent", "Estimated rent if let today."], ["Reversion", "Difference between market rent and passing rent."], ["WALT", "Weighted average lease term: average years left on the leases, weighted by rent."], ["NOI", "Net operating income: rent and other income less running costs."], ["Exit yield", "NOI divided by sale price. A higher exit yield means a lower price."], ["Net IRR", "Annualised return to investors including sale proceeds, after fees and tax."], ["Equity multiple", "Total cash returned divided by equity invested."], ["LTV", "Loan to value: loan balance divided by property value."], ["DSCR", "Debt service cover ratio: NOI divided by loan payments. Below 1.00x, NOI does not cover them."], ["Covenant", "Financial limit set by the lender. A breach can trigger lender action."], ["Promote", "Manager's share of profit above agreed return levels."]];
    table(sl, null, g.filter(([t]) => s.loan || !/LTV|DSCR|Covenant/.test(t)).map(([a, b]): C2[] => [{ t: a, o: { bold: true, color: NAVY } }, b]), X, TOP, W, [2.6, 9.5], { size: 13, row: 0.37, left: [1] }); }

  const buf = (await p.write({ outputType: "arraybuffer" })) as ArrayBuffer;
  return { file: await applyTheme(buf), slides: count, warnings };
}
