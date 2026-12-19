"use client";
import { useRef, useState } from "react";
import { DECISIONS, uid, type DealFile, type Memo, type PlaceKind } from "@/lib/deal";
import { KINDS, findAddress, isShortLink, km, kmText, nearby, parsePin, placeBullets, type Pt } from "@/lib/im/map";
import { readPhoto } from "@/lib/im/photos";
import { TextIn } from "@/components/ui/Fields";
import PinMap from "@/components/ui/PinMap";
import type { Update } from "./DealForm";

function Area({ id, label, hint, value, onChange, rows = 4 }: { id: string; label: string; hint: string; value: string; onChange: (x: string) => void; rows?: number }) {
  return <div className="memo-area"><label htmlFor={id}>{label}</label><span className="hint">{hint}</span><textarea id={id} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} /></div>;
}

export default function Memorandum({ deal, update, ready, busy, onDownload }: { deal: DealFile; update: Update; ready: boolean; busy: boolean; onDownload: () => void }) {
  const im = deal.im, set = (p: Partial<Memo> | ((m: Memo) => Partial<Memo>)) => update((d) => ({ ...d, im: { ...d.im, ...(typeof p === "function" ? p(d.im) : p) } }));
  const [find, setFind] = useState(""), [hits, setHits] = useState<(Pt & { label: string })[]>([]), [msg, setMsg] = useState(""), [pmsg, setPmsg] = useState(""), [wait, setWait] = useState(""), [add, setAdd] = useState({ name: "", kind: "landmark" as PlaceKind, at: "" });
  const file = useRef<HTMLInputElement>(null);

  async function photos(list: FileList | null) {
    if (!list?.length) return; const room = 24 - im.photos.length, files = [...list].slice(0, room); setWait("photos"); const bad: string[] = [];
    for (const f of files) try { const p = await readPhoto(f); set((m) => ({ photos: [...m.photos, p] })); } catch (e) { bad.push((e as Error).message); }
    setPmsg([...bad, list.length > room ? "The memorandum takes up to 24 photos." : ""].filter(Boolean).join(" ")); setWait(""); if (file.current) file.current.value = "";
  }
  const pinTo = (p: Pt) => { setHits([]); setMsg(""); set((m) => ({ pin: p, places: m.places.map((q) => ({ ...q, km: km(p, q) })).filter((q) => q.km < 60) })); };
  async function locate() {
    const p = parsePin(find); if (p) { pinTo(p); return; }
    if (isShortLink(find)) { setMsg("Short Google links hide the coordinates. In Google Maps, right-click the pin, copy the two numbers at the top, and paste them here."); return; }
    if (/^https?:/i.test(find.trim())) { setMsg("No coordinates found in this link. Paste the two numbers instead, such as 23.5985, 58.4370."); return; }
    if (find.trim().length < 3) { setMsg("Paste coordinates or a map link, or type an address."); return; }
    setWait("find"); setMsg(""); try { const h = await findAddress(find); setHits(h); if (!h.length) setMsg("No match. Try a nearby street or district, then drag the pin."); } catch { setMsg("Address search did not respond. Click the map to place the pin."); } finally { setWait(""); }
  }
  async function places() { if (!im.pin) return; setWait("places"); setMsg(""); try { const r = await nearby(im.pin); set((m) => ({ places: [...r, ...m.places.filter((q) => q.id.startsWith("own"))] })); if (!r.length) setMsg("The map has no named places near this pin. Add them by hand."); } catch (e) { setMsg((e as Error).message); } finally { setWait(""); } }
  function own() { const p = parsePin(add.at); if (!im.pin || !add.name.trim() || !p) { setMsg("Give the place a name and its coordinates, such as 23.5985, 58.4370."); return; } const pin = im.pin; set((m) => ({ places: [...m.places, { id: `own${uid()}`, name: add.name.trim(), kind: add.kind, ...p, km: km(pin, p), on: true }] })); setAdd({ ...add, name: "", at: "" }); setMsg(""); }
  const comp = (id: string, p: Partial<Memo["comps"][number]>) => set((m) => ({ comps: m.comps.map((c) => (c.id === id ? { ...c, ...p } : c)) }));
  const bullets = placeBullets(im.places);

  return (
    <>
      <section className="memo-top">
        <div><h2>Investment memorandum</h2><p>An editable PowerPoint for a board that is new to the deal. It explains the property, location, tenants and proposal first, then the cash flow, returns, risks and decision. Everything on this page is optional. A section you leave empty is left out, not filled with placeholder text.</p></div>
        <button type="button" className="btn main" disabled={!ready || busy} onClick={onDownload}>{busy ? "Building memorandum" : "Download memorandum"}</button>
      </section>

      <section>
        <h2>Property photos</h2><p className="small muted">The first photo goes on the cover. Photos stay in this browser and in files you save; they are not uploaded anywhere.</p>
        <div className="photos" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); photos(e.dataTransfer.files); }}>
          {im.photos.map((p, i) => <figure key={p.id}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {p.data ? <img src={p.data} alt={p.caption || `Photo ${i + 1}`} /> : <div className="nophoto">Loading</div>}
            <TextIn label={`Caption, photo ${i + 1}`} placeholder={i ? "Caption" : "Caption (cover photo)"} value={p.caption} onChange={(x) => set((m) => ({ photos: m.photos.map((q) => (q.id === p.id ? { ...q, caption: x } : q)) }))} />
            <div className="row">{i > 0 && <button type="button" className="btn" onClick={() => set((m) => ({ photos: [p, ...m.photos.filter((q) => q.id !== p.id)] }))}>Use as cover</button>}<button type="button" className="btn" onClick={() => set((m) => ({ photos: m.photos.filter((q) => q.id !== p.id) }))}>Remove</button></div>
          </figure>)}
          <button type="button" className="addphoto" disabled={wait === "photos"} onClick={() => file.current?.click()}>{wait === "photos" ? "Adding photos" : "Add photos, or drop them here"}</button>
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden aria-label="Property photos" onChange={(e) => photos(e.target.files)} />
        </div>
        {pmsg && <p className="small todo" role="status">{pmsg}</p>}
      </section>

      <section>
        <h2>Location</h2>
        <form className="finder" onSubmit={(e) => { e.preventDefault(); locate(); }}><label htmlFor="pinfind" className="sr-only">Coordinates, map link or address</label><input id="pinfind" className="in" value={find} placeholder="Paste a Google Maps link or coordinates, or type an address" onChange={(e) => setFind(e.target.value)} /><button className="btn" disabled={wait === "find"}>{wait === "find" ? "Searching" : "Find"}</button></form>
        {hits.length > 0 && <ul className="hits">{hits.map((h) => <li key={h.label}><button type="button" onClick={() => pinTo(h)}>{h.label}</button></li>)}</ul>}
        {msg && <p className="small todo" role="status">{msg}</p>}
        <div className="loc">
          <div><PinMap pin={im.pin} onPin={pinTo} /><p className="small muted">{im.pin ? `Pinned at ${im.pin.lat.toFixed(5)}, ${im.pin.lng.toFixed(5)}. Drag the pin to adjust it.` : "Click the map to place the pin."} Searches and map views send the location to OpenStreetMap&apos;s public services.</p></div>
          <div>
            <h3>Nearby places</h3>
            {!im.pin ? <p className="small muted">Place the pin first. Ticked places are numbered on the memorandum map.</p> : <>
              <button type="button" className="btn" disabled={wait === "places"} onClick={places}>{wait === "places" ? "Looking up, about 20 seconds" : im.places.length ? "Look up again" : "Look up nearby places"}</button>
              {im.places.length > 0 && <ul className="places">{[...im.places].sort((a, b) => a.km - b.km).map((p) => <li key={p.id}><label><input type="checkbox" checked={p.on} onChange={(e) => set((m) => ({ places: m.places.map((q) => (q.id === p.id ? { ...q, on: e.target.checked } : q)) }))} /><span>{p.name}<small>{KINDS[p.kind]}, {kmText(p.km)}</small></span></label></li>)}</ul>}
              <details className="own"><summary>Add a place by hand</summary><div className="row"><TextIn label="Place name" placeholder="Name" value={add.name} onChange={(x) => setAdd({ ...add, name: x })} /><select className="in" aria-label="Type of place" value={add.kind} onChange={(e) => setAdd({ ...add, kind: e.target.value as PlaceKind })}>{Object.entries(KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><TextIn label="Coordinates" placeholder="23.5985, 58.4370" value={add.at} onChange={(x) => setAdd({ ...add, at: x })} /><button type="button" className="btn" onClick={own}>Add</button></div></details>
            </>}
          </div>
        </div>
        <Area id="im-loc" label="Location strengths" hint="One point per line, such as Corner plot with two street frontages. These come first on the slide." value={im.locationNotes} onChange={(x) => set({ locationNotes: x })} />
        {bullets.length > 0 && <div className="small muted"><p>Added below your points, from the ticked places:</p><ul className="auto">{bullets.map(([a, b]) => <li key={a}><b>{a}:</b> {b}</li>)}</ul></div>}
      </section>

      <section>
        <h2>Deal details</h2>
        <div className="details">{([["preparedBy", "Prepared by", "Fund or team name"], ["address", "Address", "Street and district"], ["city", "City", "Muscat"], ["seller", "Seller", ""], ["tenure", "Tenure", "Freehold, usufruct"], ["yearBuilt", "Year built", ""]] as const).map(([k, l, ph]) => <div key={k}><label htmlFor={`im-${k}`}>{l}</label><TextIn id={`im-${k}`} label={l} placeholder={ph} value={im[k]} onChange={(x) => set({ [k]: x })} /></div>)}</div>
      </section>

      <section>
        <h2>Your commentary</h2><p className="small muted">One point per line. The app writes the numbers; the judgement here is yours.</p>
        <div className="two">
          <Area id="im-desc" label="Property description" hint="Specification, condition, parking, access" value={im.description} onChange={(x) => set({ description: x })} />
          <Area id="im-thesis" label="Investment rationale" hint="Up to 6 points, on their own slide after the property and tenants" value={im.thesis} onChange={(x) => set({ thesis: x })} />
          <Area id="im-market" label="Market overview" hint="Demand, supply, vacancy and rents, with sources" value={im.market} onChange={(x) => set({ market: x })} />
          <Area id="im-next" label="Next steps" hint="Due diligence, financing and closing actions" value={im.nextSteps} onChange={(x) => set({ nextSteps: x })} />
        </div>
        <div className="details"><div><label htmlFor="im-dec">Recommendation</label><select id="im-dec" className="in" value={im.decision} onChange={(e) => set({ decision: e.target.value })}>{DECISIONS.map((x) => <option key={x} value={x}>{x || "Leave out"}</option>)}</select></div></div>
        {im.decision && <Area id="im-cond" label="Conditions or reasons" hint="One per line" rows={3} value={im.conditions} onChange={(x) => set({ conditions: x })} />}
      </section>

      <section>
        <h2>Comparable transactions</h2>
        {im.comps.length > 0 && <div className="scroll"><table className="edit"><thead><tr><th>Property</th><th>Type</th><th>Date</th><th>Price or rent</th><th>Yield or rate</th><th>Source</th><th><span className="sr-only">Remove</span></th></tr></thead>
          <tbody>{im.comps.map((c) => <tr key={c.id}><td><TextIn label="Property" value={c.name} onChange={(x) => comp(c.id, { name: x })} /></td><td style={{ minWidth: 92 }}><select className="in" aria-label="Type" value={c.type} onChange={(e) => comp(c.id, { type: e.target.value as "Sale" | "Letting" })}><option>Sale</option><option>Letting</option></select></td>{(["date", "price", "metric", "source"] as const).map((k) => <td key={k} style={{ minWidth: 104 }}><TextIn label={k} value={c[k]} onChange={(x) => comp(c.id, { [k]: x })} /></td>)}<td><button type="button" className="x" aria-label={`Remove ${c.name || "comparable"}`} onClick={() => set((m) => ({ comps: m.comps.filter((q) => q.id !== c.id) }))}>×</button></td></tr>)}</tbody></table></div>}
        <div className="row"><button type="button" className="btn" disabled={im.comps.length >= 7} onClick={() => set((m) => ({ comps: [...m.comps, { id: uid(), name: "", type: "Sale", date: "", price: "", metric: "", source: "" }] }))}>Add comparable</button></div>
      </section>
    </>
  );
}
