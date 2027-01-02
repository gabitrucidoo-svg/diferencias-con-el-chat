import type { DB, Ev } from './types'
import { add, D2, dow, hhmm, mins } from './dates'
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const enc = new TextEncoder()
/** El estándar limita cada línea a 75 bytes. */
const fold = (l: string) => { const out: string[] = []; let cur = '', n = 0; for (const c of l) { const b = enc.encode(c).length; if (n + b > 74) { out.push(cur); cur = ' '; n = 1 } cur += c; n += b } out.push(cur); return out.join('\r\n') }
const D = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']
const d8 = (s: string) => s.replace(/-/g, '')
/** Primera fecha en la que la serie realmente ocurre (DTSTART debe cumplir la regla). */
const firstDate = (e: Ev) => { if (e.freq !== 'weekly' || !e.days?.length) return e.date; let d = e.date; while (!e.days.includes(dow(d))) d = add(d, 1); return d }
export function toICS(db: DB, tz: string): string {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MI VIDA//ES', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:MI VIDA', `X-WR-TIMEZONE:${tz}`]
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '')
  const add1 = (uid: string, name: string, date: string, start: number | null, end: number, x: string[], notes?: string, remind?: number, endDate?: string) => {
    L.push('BEGIN:VEVENT', `UID:${uid}@mi-vida`, `DTSTAMP:${stamp}`, `SUMMARY:${esc(name)}`)
    if (start === null) L.push(`DTSTART;VALUE=DATE:${d8(date)}`, `DTEND;VALUE=DATE:${d8(add(endDate ?? date, 1))}`)
    else L.push(`DTSTART;TZID=${tz}:${d8(date)}T${hhmm(start).replace(':', '')}00`, `DTEND;TZID=${tz}:${end >= 1440 ? d8(add(date, 1)) : d8(date)}T${hhmm(end % 1440).replace(':', '')}00`)
    L.push(...x); if (notes) L.push(`DESCRIPTION:${esc(notes)}`)
    if (remind !== undefined) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(name)}`, `TRIGGER:-PT${remind}M`, 'END:VALARM')
    L.push('END:VEVENT')
  }
  for (const e of db.events) {
    const x: string[] = [], s = e.allDay ? null : mins(e.start)
    if (e.freq) x.push(`RRULE:FREQ=${e.freq.toUpperCase()}${(e.every ?? 1) > 1 ? `;INTERVAL=${e.every}` : ''}${e.freq === 'weekly' && e.days?.length ? `;BYDAY=${e.days.map(d => D[d]).join(',')}` : ''}${e.until ? `;UNTIL=${s === null ? d8(e.until) : d8(add(e.until, 1)) + 'T025959Z'}` : ''}`)
    for (const k of e.skip ?? []) x.push(s === null ? `EXDATE;VALUE=DATE:${d8(k)}` : `EXDATE;TZID=${tz}:${d8(k)}T${hhmm(s).replace(':', '')}00`)
    if (e.place) x.push(`LOCATION:${esc(e.place)}`)
    add1(e.id, e.name, firstDate(e), s, Math.max((s ?? 0) + 5, mins(e.end) ?? (s ?? 0) + 60), x, e.notes, e.remind, e.freq ? undefined : e.endDate)
  }
  for (const t of db.tasks) if (t.date && t.status !== 'completada') { const s = mins(t.time); add1(t.id, t.name, t.date, s, (s ?? 0) + (t.est || 30), [], t.notes) }
  L.push('END:VCALENDAR')
  return L.map(fold).join('\r\n') + '\r\n'
}
/** Enlace público de Google Calendar que abre el evento ya completado. No requiere conectar la cuenta. */
export function googleLink(e: Ev, tz: string) {
  const s = e.allDay ? null : mins(e.start), en = Math.max((s ?? 0) + 5, mins(e.end) ?? (s ?? 0) + 60)
  const f = (d: string, m: number) => `${d8(m >= 1440 ? add(d, 1) : d)}T${hhmm(m % 1440).replace(':', '')}00`
  const q = new URLSearchParams({ action: 'TEMPLATE', text: e.name, ctz: tz, dates: s === null ? `${d8(e.date)}/${d8(add(e.endDate ?? e.date, 1))}` : `${f(e.date, s)}/${f(e.date, en)}`, details: e.notes ?? '', location: e.place ?? '' })
  if (e.freq) q.set('recur', `RRULE:FREQ=${e.freq.toUpperCase()}${(e.every ?? 1) > 1 ? `;INTERVAL=${e.every}` : ''}${e.freq === 'weekly' && e.days?.length ? `;BYDAY=${e.days.map(d => D[d]).join(',')}` : ''}`)
  return 'https://calendar.google.com/calendar/render?' + q
}
export { D2 }
