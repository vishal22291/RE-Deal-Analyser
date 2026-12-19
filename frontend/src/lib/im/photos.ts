// Property photos. They stay in this browser: resized on upload, kept in IndexedDB, and never sent to a server.
import { uid, type Photo } from "@/lib/deal";

export const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => no(new Error("Image could not be read")); i.src = src; });

export async function readPhoto(f: File): Promise<Photo> {
  const url = URL.createObjectURL(f);
  try {
    const i = await loadImage(url).catch(() => { throw new Error(`${f.name} could not be read. Use a JPG or PNG.`); });
    const k = Math.min(1, 2000 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
    const g = c.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height);
    return { id: uid(), caption: "", data: c.toDataURL("image/jpeg", 0.86) };
  } finally { URL.revokeObjectURL(url); }
}

/** Centre-crops to the shape of the box it will fill, so nothing is stretched. */
export async function crop(data: string, w: number, h: number): Promise<string> {
  const i = await loadImage(data), r = w / h, sw = Math.min(i.naturalWidth, i.naturalHeight * r), sh = sw / r, c = document.createElement("canvas");
  c.width = Math.round(Math.min(sw, w * 170)); c.height = Math.round(c.width / r);
  c.getContext("2d")!.drawImage(i, (i.naturalWidth - sw) / 2, (i.naturalHeight - sh) / 2, sw, sh, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.88);
}

const open = () => new Promise<IDBDatabase>((ok, no) => { const q = indexedDB.open("deal-analyser", 1); q.onupgradeneeded = () => q.result.createObjectStore("photos"); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
/** Stores the photos of the open deal, dropping any that are no longer used. */
export async function keepPhotos(photos: Photo[], spare: Set<string>) {
  const db = await open(), t = db.transaction("photos", "readwrite").objectStore("photos");
  for (const p of photos) if (p.data) t.put(p.data, p.id);
  const keys = t.getAllKeys(); keys.onsuccess = () => { const on = new Set(photos.map((p) => p.id)); for (const k of keys.result) if (!on.has(String(k)) && !spare.has(String(k))) t.delete(k); };
}
export async function fetchPhotos(ids: string[]): Promise<Map<string, string>> {
  const db = await open(), t = db.transaction("photos").objectStore("photos"), out = new Map<string, string>();
  await Promise.all(ids.map((id) => new Promise<void>((ok) => { const q = t.get(id); q.onsuccess = () => { if (typeof q.result === "string") out.set(id, q.result); ok(); }; q.onerror = () => ok(); })));
  return out;
}
