import { useSyncExternalStore } from 'react'
import { emptyDB, TABLES, type DB, type Rec, type T, type Tables } from './types'
import { setTz } from './dates'

// Almacén local-primero: la memoria manda, IndexedDB persiste y un "remoto" opcional sincroniza.
export interface Row { t: T; id: string; u: number; del?: boolean; d?: Rec }
export interface Remote {
  name: string
  /** onRows aplica cambios; onFull(tabla, ids) informa el conjunto completo confirmado de una tabla. */
  start(onRows: (r: Row[]) => void, onFull: (t: T, ids: Set<string>) => void, onReady: (ok: boolean) => void, onError: (m: string) => void): void
  push(rows: Row[]): Promise<void>
  upload?(b: Blob): Promise<string>
  remove?(ref: string): Promise<void>
}
export type Sync = 'cargando' | 'local' | 'guardando' | 'al día' | 'sin conexión' | 'error'
export const ui = { sync: 'cargando' as Sync, error: '', ready: false, where: 'local', persistent: true }

let mem = Object.fromEntries(TABLES.map(t => [t, new Map()])) as unknown as Record<T, Map<string, Rec>>
let snap: DB = emptyDB()
const dirty = new Map<string, Row>()
let idb: IDBDatabase | null = null, remote: Remote | null = null
const subs = new Set<() => void>()
let ver = 0
const emit = () => { ver++; subs.forEach(f => f()) }
const rebuild = (ts: Iterable<T>) => { snap = { ...snap }; for (const t of ts) (snap as Record<T, Rec[]>)[t] = [...mem[t].values()]; if (snap.settings[0]) setTz(snap.settings[0].tz) }
export const getDB = () => snap
const sub = (f: () => void) => { subs.add(f); return () => void subs.delete(f) }
export const useDB = (): DB => { useSyncExternalStore(sub, () => ver); return snap }
export const useUi = () => { useSyncExternalStore(sub, () => ver); return ui }
export const uid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16)

const openIdb = (name: string) => new Promise<IDBDatabase | null>(res => {
  try {
    const r = indexedDB.open(name, 1)
    r.onupgradeneeded = () => { r.result.createObjectStore('recs'); r.result.createObjectStore('dirty') }
    r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null)
    setTimeout(() => res(null), 4000)
  } catch { res(null) }
})
const all = <X,>(s: string) => new Promise<X[]>(res => { if (!idb) return res([]); const r = idb.transaction(s).objectStore(s).getAll(); r.onsuccess = () => res(r.result as X[]); r.onerror = () => res([]) })
function persist(rows: Row[], clean: string[] = []) {
  if (!idb) return
  const tx = idb.transaction(['recs', 'dirty'], 'readwrite'), a = tx.objectStore('recs'), b = tx.objectStore('dirty')
  for (const r of rows) { const k = `${r.t}/${r.id}`; if (r.del) a.delete(k); else a.put(r, k); if (remote && dirty.has(k)) b.put(r, k) }
  for (const k of clean) b.delete(k)
  tx.onabort = () => { ui.error = 'No se pudo guardar en este dispositivo: puede que no quede espacio.'; ui.sync = 'error'; emit() }
}
const clean = (o: unknown) => JSON.parse(JSON.stringify(o)) as Rec
const ahead = () => Math.max(Date.now(), ++clock); let clock = 0

function commit(rows: Row[]) {
  const ts = new Set<T>()
  for (const r of rows) { ts.add(r.t); if (r.del) mem[r.t].delete(r.id); else mem[r.t].set(r.id, r.d!); if (remote) dirty.set(`${r.t}/${r.id}`, r) }
  rebuild(ts); persist(rows); if (remote) schedule(); emit()
}
/** Guarda uno o varios registros completos. */
export function put<K extends T>(t: K, ...recs: Tables[K][]) { commit(recs.map(r => { const u = ahead(); const d = clean({ ...r, u }); return { t, id: r.id, u, d } })) }
export function patch<K extends T>(t: K, id: string, p: Partial<Tables[K]>) { const c = mem[t].get(id) ?? { id }; put(t, { ...c, ...p } as Tables[K]) }
export function del(t: T, ...ids: string[]) { commit(ids.map(id => ({ t, id, u: ahead(), del: true }))) }
export const putMany = (rows: { t: T; d: Rec }[]) => commit(rows.map(({ t, d }) => { const u = ahead(); return { t, id: d.id, u, d: clean({ ...d, u }) } }))
export const wipe = () => commit(TABLES.flatMap(t => [...mem[t].keys()].map(id => ({ t, id, u: ahead(), del: true }))))

let timer = 0, pushing = false, wait = 0
function schedule(ms = 700) { ui.sync = 'guardando'; clearTimeout(timer); timer = window.setTimeout(flush, ms) }
async function flush() {
  if (pushing || !remote || !dirty.size) return
  pushing = true
  const batch = [...dirty.entries()].slice(0, 100)
  try {
    await remote.push(batch.map(b => b[1]))
    const ok = batch.filter(([k, r]) => dirty.get(k) === r).map(b => b[0])
    ok.forEach(k => dirty.delete(k)); persist([], ok); wait = 0
    ui.sync = dirty.size ? 'guardando' : 'al día'; ui.error = ''
  } catch (e) {
    wait = Math.min(60000, (wait || 2000) * 2); ui.sync = 'sin conexión'; ui.error = (e as { message?: string })?.message ?? ''
  }
  pushing = false; emit()
  if (dirty.size) { clearTimeout(timer); timer = window.setTimeout(flush, wait || 50) }
}
export const pendingCount = () => dirty.size

function fromRemote(rows: Row[]) {
  const ts = new Set<T>(), ch: Row[] = []
  for (const r of rows) {
    if (!mem[r.t]) continue
    const k = `${r.t}/${r.id}`, mine = dirty.get(k), cur = mem[r.t].get(r.id)
    if (mine && mine.u >= r.u) continue
    if (!r.del && cur?.u === r.u) continue
    if (r.del && !cur) continue
    if (Number.isFinite(r.u)) clock = Math.max(clock, r.u); if (mine) { dirty.delete(k) }
    ts.add(r.t); ch.push(r); if (r.del) mem[r.t].delete(r.id); else mem[r.t].set(r.id, { ...r.d!, id: r.id, u: r.u })
  }
  if (ch.length) { rebuild(ts); persist(ch); emit() }
}
function full(t: T, ids: Set<string>) {
  const gone = [...mem[t].keys()].filter(id => !ids.has(id) && !dirty.has(`${t}/${id}`))
  if (gone.length) fromRemote(gone.map(id => ({ t, id, u: Infinity, del: true })))
}

export async function boot(name: string, r: Remote | null) {
  remote = r; ui.where = r?.name ?? 'local'
  idb = await openIdb('mi-vida-' + name); ui.persistent = !!idb
  const rows = await all<Row>('recs'); for (const x of rows) mem[x.t]?.set(x.id, x.d!)
  for (const x of await all<Row>('dirty')) dirty.set(`${x.t}/${x.id}`, x)
  rebuild(TABLES)
  if (!r) { ui.ready = true; ui.sync = 'local'; navigator.storage?.persist?.().catch(() => {}); emit(); return }
  // Con copia local se puede empezar a usar ya; sin ella hay que esperar la respuesta del servidor.
  if (snap.settings[0]) ui.ready = true
  emit()
  r.start(fromRemote, full, ok => {
    if (ok) { ui.ready = true; ui.sync = dirty.size ? 'guardando' : 'al día'; ui.error = '' } else ui.sync = 'sin conexión'
    emit(); if (ok && dirty.size) schedule(50)
  }, m => { ui.sync = 'error'; ui.error = m; emit() })
  addEventListener('online', () => dirty.size && schedule(50))
}
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void flush() })

// ───────── Fotos ─────────
async function shrink(f: Blob, max = 1400): Promise<Blob> {
  const url = URL.createObjectURL(f)
  try {
    const img = new Image(); img.src = url; await img.decode()
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('No se pudo leer la imagen.')), 'image/jpeg', .82))
  } finally { URL.revokeObjectURL(url) }
}
export const toData = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = no; r.readAsDataURL(b) })
export const toBlob = (data: string) => { const [h, b] = data.split(','), s = atob(b); return new Blob([Uint8Array.from(s, c => c.charCodeAt(0))], { type: h.slice(5, h.indexOf(';')) }) }
export async function savePhoto(f: Blob): Promise<string> {
  const b = await shrink(f)
  if (remote?.upload) return remote.upload(b)
  const id = uid(); put('photos', { id, data: await toData(b) }); return id
}
export const photoSrc = (ref: string) => ref.startsWith('/_blob/') ? ref : (mem.photos.get(ref) as { data?: string })?.data ?? ''
export const dropPhoto = (ref: string) => { if (ref.startsWith('/_blob/')) void remote?.remove?.(ref).catch(() => {}); else del('photos', ref) }
