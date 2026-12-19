"use client";
import { useEffect, useRef } from "react";
import type { Map as LMap, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";
import { CREDIT, TILES, type Pt } from "@/lib/im/map";

/** Map for placing the property pin: click, or drag the pin. */
export default function PinMap({ pin, onPin }: { pin: Pt | null; onPin: (p: Pt) => void }) {
  const box = useRef<HTMLDivElement>(null), map = useRef<LMap | null>(null), mark = useRef<Marker | null>(null), set = useRef(onPin), now = useRef(pin);
  useEffect(() => { set.current = onPin; now.current = pin; });
  useEffect(() => {
    let dead = false;
    import("leaflet").then(({ default: L }) => {
      if (dead || !box.current) return;
      const p = now.current, m = L.map(box.current, { scrollWheelZoom: false }).setView(p ? [p.lat, p.lng] : [23.59, 58.4], p ? 15 : 10);
      L.tileLayer(TILES, { maxZoom: 19, attribution: `<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">${CREDIT}</a>` }).addTo(m);
      const k = L.marker(m.getCenter(), { draggable: true, title: "Property", icon: L.divIcon({ className: "pin", iconSize: [26, 36], iconAnchor: [13, 36], html: '<svg viewBox="0 0 26 36" width="26" height="36"><path d="M13 36C13 36 0 21 0 13a13 13 0 1 1 26 0c0 8-13 23-13 23z" fill="#962d22"/><circle cx="13" cy="13" r="5" fill="#fff"/></svg>' }) });
      if (p) k.addTo(m);
      k.on("dragend", () => { const q = k.getLatLng(); set.current({ lat: q.lat, lng: q.lng }); }); m.on("click", (e) => { const q = e.latlng.wrap(); set.current({ lat: q.lat, lng: q.lng }); });
      map.current = m; mark.current = k;
    });
    return () => { dead = true; map.current?.remove(); map.current = null; };
  }, []);
  useEffect(() => {
    const m = map.current, k = mark.current; if (!m || !k) return;
    if (!pin) { k.remove(); return; }
    k.setLatLng([pin.lat, pin.lng]).addTo(m); if (!m.getBounds().contains([pin.lat, pin.lng])) m.setView([pin.lat, pin.lng], Math.max(15, m.getZoom()));
  }, [pin]);
  return <div ref={box} className="pinmap" role="application" aria-label="Map. Click to place the property pin" />;
}
