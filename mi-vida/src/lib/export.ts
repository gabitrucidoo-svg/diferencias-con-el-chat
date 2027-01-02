import { TABLES, type DB, type Rec, type T } from './types'
import { getDB, photoSrc, putMany, savePhoto, toBlob, toData, wipe } from './store'
import { fmt, today } from './dates'
import * as C from './calc'
import { money, num, pct, val } from './format'

const isPhoto = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === 'string')
const withPhotos = (db: DB) => TABLES.filter(t => t !== 'photos').flatMap(t => (db[t] as (Rec & { photos?: string[]; photo?: string[] })[]).flatMap(r => [...(isPhoto(r.photos) ? r.photos : []), ...(isPhoto(r.photo) ? r.photo : [])]))
/** Copia completa. Las fotos van incluidas para poder restaurarla en cualquier entorno. */
export async function backup(): Promise<{ blob: Blob; missing: number }> {
  const db = getDB(), photos: Record<string, string> = {}; let missing = 0
  for (const ref of new Set(withPhotos(db))) {
    const s = photoSrc(ref)
    if (s.startsWith('data:')) photos[ref] = s
    else try { const r = await fetch(s); if (!r.ok) throw 0; photos[ref] = await toData(await r.blob()) } catch { missing++ }
  }
  const tables = Object.fromEntries(TABLES.filter(t => t !== 'photos').map(t => [t, db[t]]))
  return { blob: new Blob([JSON.stringify({ app: 'mi-vida', version: 1, date: today(), tables, photos }, null, 1)], { type: 'application/json' }), missing }
}
export interface Backup { date: string; tables: Record<string, Rec[]>; photos: Record<string, string>; count: number }
export async function readBackup(f: File): Promise<Backup> {
  let j: Backup & { app: string }
  try { j = JSON.parse(await f.text()) } catch { throw new Error('El archivo no es una copia válida.') }
  if (j?.app !== 'mi-vida' || typeof j.tables !== 'object') throw new Error('El archivo no es una copia de MI VIDA.')
  const tables: Record<string, Rec[]> = {}
  for (const t of TABLES) if (Array.isArray(j.tables[t])) tables[t] = j.tables[t].filter(r => r && typeof r.id === 'string' && /^[\w-]{1,80}$/.test(r.id))
  return { date: j.date, tables, photos: j.photos ?? {}, count: Object.values(tables).reduce((n, l) => n + l.length, 0) }
}
export async function restore(b: Backup, replace: boolean) {
  const map: Record<string, string> = {}
  for (const [ref, data] of Object.entries(b.photos)) if (/^data:image\/(jpeg|png|webp|gif);base64,/.test(data)) map[ref] = await savePhoto(toBlob(data))
  const fix = (l: unknown) => isPhoto(l) ? l.map(r => map[r] ?? r) : l
  const rows = Object.entries(b.tables).flatMap(([t, l]) => l.map(r => { const x = { ...r } as Rec & { photos?: unknown; photo?: unknown }; if (x.photos) x.photos = fix(x.photos); if (x.photo) x.photo = fix(x.photo); return { t: t as T, d: x as Rec } }))
  if (replace) { const keep = new Set(Object.values(map)); const ph = getDB().photos.filter(p => keep.has(p.id)); wipe(); putMany(ph.map(d => ({ t: 'photos' as T, d }))) }
  putMany(rows)
}
const cell = (v: unknown) => { let s = v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); if (/^[=+@\t\r]|^-(?![\d.]+$)/.test(s)) s = "'" + s; return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
export function csv(t: T): Blob {
  const l = getDB()[t] as unknown as Record<string, unknown>[], k = [...new Set(l.flatMap(r => Object.keys(r)))].filter(x => x !== 'u')
  return new Blob(['\ufeff' + [k.join(','), ...l.map(r => k.map(c => cell(r[c])).join(','))].join('\r\n')], { type: 'text/csv' })
}

export async function reportPdf(db: DB, title: string, from: string, to: string, notes: [string, string][] = []): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const d = new jsPDF({ unit: 'mm', format: 'a4' }), s = db.settings[0]!, st = C.periodStats(db, from, to)
  let y = 22
  // Las fuentes estándar del PDF solo cubren Latin-1.
  const safe = (x: string) => x.replace(/[−–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, '...').replace(/→/g, 'a').replace(/[^\x20-\xff\n]/g, '')
  const room = (h: number) => { if (y + h > 282) { d.addPage(); y = 20 } }
  const text = (x: string, size = 10, bold = false, color = 40, ind = 0) => { d.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(color); for (const l of d.splitTextToSize(safe(x), 174 - ind) as string[]) { room(size * .5); d.text(l, 18 + ind, y); y += size * .47 } y += 1.2 }
  const head = (x: string) => { y += 5; room(18); text(x, 13, true, 10); d.setDrawColor(5, 150, 105).setLineWidth(.5).line(18, y - 1.5, 192, y - 1.5); y += 4 }
  const row = (a: string, b: string, p?: number | null) => {
    d.setFont('helvetica', 'normal').setFontSize(10); const ls = d.splitTextToSize(safe(a), 100) as string[]; room(ls.length * 5 + 2)
    d.setTextColor(40).text(ls, 18, y); d.setTextColor(90).text(safe(b), 192, y, { align: 'right' })
    if (p !== undefined && p !== null) { d.setFillColor(228, 228, 231).rect(122, y - 2.4, 34, 2, 'F'); if (p > 0) d.setFillColor(5, 150, 105).rect(122, y - 2.4, 34 * Math.min(100, p) / 100, 2, 'F') }
    y += ls.length * 4.6 + 1.6
  }
  d.setFillColor(10, 10, 10).rect(0, 0, 210, 12, 'F'); d.setFont('helvetica', 'bold').setFontSize(10).setTextColor(255).text('MI VIDA', 18, 7.8)
  text(title, 19, true, 10); text(`${s.name ? s.name + '  ·  ' : ''}${fmt(from)} al ${fmt(to)}  ·  generado el ${fmt(today())}`, 9, false, 110)
  head('Resumen')
  row('Hábitos cumplidos (sobre lo registrado)', pct(st.habits.pct), st.habits.pct); row('Tareas completadas', String(st.tasks)); row('Entrenamientos hechos en la agenda', String(st.workouts))
  row('Promedio de horas trabajadas por día', st.workAvg === null ? 'sin datos' : num(st.workAvg) + ' h'); row('Horas estratégicas / operativas', `${num(st.strategic)} / ${num(st.operative)}`); row('Horas de sueño promedio', st.sleep === null ? 'sin datos' : num(st.sleep) + ' h')
  head('Sueños'); for (const x of [...db.dreams].sort((a, b) => a.order - b.order)) { const p = C.dreamProgress(db, x, to < today() ? to : today()); row(x.name, p.pct === null ? 'sin datos' : pct(p.pct), p.pct) }
  if (db.goals.length) { head('Objetivos'); for (const g of db.goals) { const i = C.goalInfo(db, g, to < today() ? to : today()); row(g.name, `${val(i.cur, g.unit, s.currency)} / ${val(g.target, g.unit, s.currency)} · ${i.state}`.slice(0, 60)) } }
  if (db.habits.length) { head('Hábitos'); for (const h of db.habits) { const r = C.habitRate(h, C.habitLog(db, h.id), from, to); row(h.name, r.pct === null ? 'sin registros' : pct(r.pct), r.pct) } }
  const ms = db.cmonths.filter(m => m.month + '-28' >= from && m.month + '-01' <= to); if (ms.length) { head('Empresas'); for (const m of ms) row(`${db.companies.find(c => c.id === m.companyId)?.name ?? ''} ${m.month.slice(5)}/${m.month.slice(0, 4)}`, `ganancia neta ${C.pnl(m).net === null ? 'sin datos' : money(C.pnl(m).net, s.currency)}`) }
  const ns = notes.filter(n => n[1]?.trim()); if (ns.length) { head('Revisión'); for (const [a, b] of ns) { text(a, 10, true, 20); text(b, 10, false, 60); y += 1 } }
  return d.output('blob')
}
