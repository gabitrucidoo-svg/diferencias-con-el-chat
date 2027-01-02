import type { PeriodType } from './types'
// Las fechas son textos AAAA-MM-DD; la aritmética se hace en UTC para que no dependa del dispositivo.
let tz = 'America/Montevideo'
export const setTz = (z: string) => { try { new Intl.DateTimeFormat('en', { timeZone: z }); tz = z } catch { /* zona inválida: se mantiene la anterior */ } }
const parts = (d: Date) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(p => [p.type, p.value]))
export const dateOf = (d: Date) => { const p = parts(d); return `${p.year}-${p.month}-${p.day}` }
export const today = () => dateOf(new Date())
export const nowMin = () => { const p = parts(new Date()); return +p.hour * 60 + +p.minute }
const U = (s: string) => new Date(s + 'T00:00:00Z')
const S = (d: Date) => d.toISOString().slice(0, 10)
export const add = (s: string, n: number) => { const d = U(s); d.setUTCDate(d.getUTCDate() + n); return S(d) }
export const addMonths = (s: string, n: number) => {
  const d = U(s), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n)
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); return S(d)
}
export const diff = (a: string, b: string) => Math.round((+U(b) - +U(a)) / 864e5)
/** 0 = lunes … 6 = domingo */
export const dow = (s: string) => (U(s).getUTCDay() + 6) % 7
export const monday = (s: string) => add(s, -dow(s))
export const month = (s: string) => s.slice(0, 7)
export const monthStart = (s: string) => s.slice(0, 7) + '-01'
export const monthEnd = (s: string) => add(addMonths(monthStart(s), 1), -1)
export const range = (a: string, b: string) => { const r: string[] = []; for (let d = a; d <= b; d = add(d, 1)) r.push(d); return r }
export const mins = (t?: string) => { if (!t) return null; const [h, m] = t.split(':'); return +h * 60 + +m }
export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`
export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre']
export const DAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
export const D2 = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do']
export const fmt = (s?: string) => s ? s.slice(0, 10).split('-').reverse().join('/') : ''
export const short = (s: string) => `${+s.slice(8, 10)} ${MONTHS[+s.slice(5, 7) - 1].slice(0, 3)}`
export const long = (s: string) => `${DAYS[dow(s)]} ${+s.slice(8)} de ${MONTHS[+s.slice(5, 7) - 1]} de ${s.slice(0, 4)}`
export const monthName = (s: string) => `${MONTHS[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`
export const quarter = (s: string) => Math.ceil(+s.slice(5, 7) / 3)
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function period(type: PeriodType, d: string): { key: string; from: string; to: string; label: string } {
  const y = +d.slice(0, 4)
  if (type === 'semana') { const f = monday(d), t = add(f, 6); return { key: f, from: f, to: t, label: `Semana del ${fmt(f)} al ${fmt(t)}` } }
  if (type === 'mes') return { key: month(d), from: monthStart(d), to: monthEnd(d), label: cap(monthName(d)) }
  if (type === 'trimestre') { const q = quarter(d), f = `${y}-${String(q * 3 - 2).padStart(2, '0')}-01`; return { key: `${y}-T${q}`, from: f, to: monthEnd(addMonths(f, 2)), label: `Trimestre ${q} de ${y}` } }
  if (type === 'anio') return { key: `${y}`, from: `${y}-01-01`, to: `${y}-12-31`, label: `Año ${y}` }
  return { key: 'cinco', from: `${y}-01-01`, to: `${y + 4}-12-31`, label: `Visión a cinco años` }
}
export const shift = (type: PeriodType, d: string, n: number) =>
  type === 'semana' ? add(d, 7 * n) : type === 'mes' ? addMonths(monthStart(d), n) : type === 'trimestre' ? addMonths(monthStart(d), 3 * n) : type === 'anio' ? addMonths(monthStart(d), 12 * n) : d
