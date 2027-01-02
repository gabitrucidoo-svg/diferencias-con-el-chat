import type { DB, Goal, Habit, HState, Ev, Dream, Company, CompanyMonth, Settings, Measure } from './types'
import { add, addMonths, diff, dow, mins, monday, month, monthEnd, monthStart, range, today } from './dates'
// Regla general: un dato que falta es `null`, nunca cero.

export type Num = number | null
export const avg = (a: number[]): Num => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
const clamp = (n: number, a = 0, b = 100) => Math.min(b, Math.max(a, n))
const has = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
export const conv = (n: number, from: string, to: string, rate: number) => from === to ? n : from === 'USD' ? n * rate : n / rate

// ───────── Empresas ─────────
export interface PnL { revenue: Num; gross: Num; net: Num; grossM: Num; netM: Num; cash: Num }
export function pnl(m: CompanyMonth): PnL {
  const r = has(m.revenue) ? m.revenue : null
  const gross = r !== null && has(m.direct) ? r - m.direct : null
  // La ganancia neta exige conocer costos directos y gastos; los impuestos vacíos se toman como no informados = 0.
  const net = gross !== null && has(m.opex) ? gross - m.opex - (m.taxes ?? 0) : null
  const p = (x: Num) => x !== null && r ? x / r * 100 : null
  return { revenue: r, gross, net, grossM: p(gross), netM: p(net), cash: has(m.cashIn) && has(m.cashOut) ? m.cashIn - m.cashOut : null }
}
export const companyMonths = (db: DB, id: string) => db.cmonths.filter(m => m.companyId === id).sort((a, b) => a.month < b.month ? -1 : 1)
export const lastOf = (ms: CompanyMonth[], k: keyof CompanyMonth): Num => { for (let i = ms.length - 1; i >= 0; i--) { const v = ms[i][k]; if (has(v)) return v } return null }
/** Ganancia neta por mes sumando las empresas que la informaron. */
export function profitSeries(db: DB, companyId?: string): Measure[] {
  const by = new Map<string, number>()
  for (const m of db.cmonths) { if (companyId && m.companyId !== companyId) continue; const n = pnl(m).net; if (n !== null) by.set(m.month, (by.get(m.month) ?? 0) + n) }
  const t = today()
  return [...by].sort().map(([k, value]) => ({ id: k, date: monthEnd(k + '-01') > t ? (k === month(t) ? t : k + '-01') : monthEnd(k + '-01'), value }))
}

// ───────── Finanzas personales ─────────
export const DEBT = 'deuda'
export function netWorth(db: DB, s: Settings, at = today()): Num {
  const v = db.accounts.map(a => { const b = (a.balances ?? []).filter(x => x.date <= at).sort((x, y) => x.date < y.date ? -1 : 1).at(-1); return b ? conv(b.value, a.cur, s.currency, s.rate) * (a.type === DEBT ? -1 : 1) : null }).filter(has)
  return v.length ? sum(v) : null
}
export function netWorthSeries(db: DB, s: Settings): Measure[] {
  const ds = [...new Set(db.accounts.flatMap(a => (a.balances ?? []).map(b => b.date)))].sort()
  return ds.map(d => ({ id: d, date: d, value: netWorth(db, s, d)! }))
}
export const txSum = (db: DB, s: Settings, kind: string, from: string, to: string, f = (_: DB['txs'][0]) => true): Num => {
  const l = db.txs.filter(t => t.kind === kind && t.date >= from && t.date <= to && f(t)); return l.length ? sum(l.map(t => conv(t.amount, t.cur, s.currency, s.rate))) : null
}

// ───────── Agenda ─────────
export interface Occ { key: string; kind: 'event' | 'task' | 'habit'; id: string; date: string; start: Num; end: Num; name: string; cat?: string; done: boolean; real?: number; ev?: Ev; recurring?: boolean }
export function occursOn(e: Ev, d: string): boolean {
  if (d < e.date || (e.until && d > e.until) || e.skip?.includes(d)) return false
  const n = e.every || 1
  if (!e.freq) return d === e.date || (!!e.endDate && d <= e.endDate)
  if (e.freq === 'daily') return diff(e.date, d) % n === 0
  if (e.freq === 'weekly') return (e.days?.length ? e.days : [dow(e.date)]).includes(dow(d)) && diff(monday(e.date), monday(d)) / 7 % n === 0
  const md = +e.date.slice(8), last = +monthEnd(d).slice(8)
  if (+d.slice(8) !== Math.min(md, last)) return false
  const ms = (+d.slice(0, 4) - +e.date.slice(0, 4)) * 12 + +d.slice(5, 7) - +e.date.slice(5, 7)
  return e.freq === 'monthly' ? ms % n === 0 : ms % (12 * n) === 0
}
export function occurrences(db: DB, from: string, to: string, withHabits = false): Occ[] {
  const out: Occ[] = [], ds = range(from, to)
  for (const e of db.events) for (const d of ds) if (occursOn(e, d)) {
    const s = e.allDay ? null : mins(e.start)
    const en = s === null ? null : Math.max(s + 5, mins(e.end) ?? s + 60)
    out.push({ key: `${e.id}@${d}`, kind: 'event', id: e.id, date: d, start: s, end: en, name: e.name, cat: e.cat, done: e.done?.[d] !== undefined, real: e.done?.[d], ev: e, recurring: !!e.freq })
  }
  for (const t of db.tasks) if (t.date && t.date >= from && t.date <= to) {
    const s = mins(t.time)
    out.push({ key: t.id, kind: 'task', id: t.id, date: t.date, start: s, end: s === null ? null : s + (t.est || 30), name: t.name, cat: t.cat, done: t.status === 'completada', real: t.real })
  }
  if (withHabits) for (const h of db.habits) for (const d of ds) if (h.time && dueOn(h, d)) {
    const s = mins(h.time)!; const st = db.days.find(x => x.id === d)?.habits?.[h.id]?.s
    out.push({ key: `${h.id}@${d}`, kind: 'habit', id: h.id, date: d, start: s, end: s + (h.mins || 15), name: h.name, done: st === 'done' || st === 'partial' })
  }
  return out.sort((a, b) => a.date === b.date ? (a.start ?? -1) - (b.start ?? -1) : a.date < b.date ? -1 : 1)
}
/** Pares de actividades del mismo día que se pisan. Los hábitos no cuentan: suelen ocurrir dentro de un bloque. */
export function conflicts(occ: Occ[]): [Occ, Occ][] {
  const r: [Occ, Occ][] = [], l = occ.filter(o => o.start !== null && o.kind !== 'habit')
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = l[i], b = l[j]; if (a.date === b.date && a.start! < b.end! && b.start! < a.end!) r.push([a, b]) }
  return r
}
export function timeByCat(occ: Occ[], onlyDone = false): Map<string, number> {
  const m = new Map<string, number>()
  for (const o of occ) { if (o.start === null || o.kind === 'habit' || (onlyDone && !o.done)) continue; const v = onlyDone && o.real ? o.real : o.end! - o.start!; m.set(o.cat ?? '', (m.get(o.cat ?? '') ?? 0) + v) }
  return m
}
export const workMinutes = (occ: Occ[], s: Settings) => { const w = new Set(s.cats.filter(c => c.work).map(c => c.id)); return sum([...timeByCat(occ)].filter(([k]) => w.has(k)).map(([, v]) => v)) }

// ───────── Hábitos ─────────
export const pausedOn = (h: Habit, d: string) => !!h.pauses?.some(p => d >= p.from && (!p.to || d < p.to))
/** ¿Corresponde mostrarlo ese día? Los de "N veces por semana/mes" se ofrecen todos los días. */
export const dueOn = (h: Habit, d: string) => d >= h.start && !pausedOn(h, d) && (h.freq !== 'days' || !!h.days?.includes(dow(d)))
export type Log = Map<string, { s: HState; q?: number }>
export const habitLog = (db: DB, id: string): Log => new Map(db.days.filter(d => d.habits?.[id]).map(d => [d.id, d.habits![id]]))
const pts = (s?: HState) => s === 'done' ? 1 : s === 'partial' ? .5 : 0
export interface Rate { pct: Num; got: number; of: number; missing: number }
/** Cumplimiento entre dos fechas. Descanso, "no aplica" y pausas no cuentan; lo no registrado se informa aparte. */
export function habitRate(h: Habit, log: Log, from: string, to: string, t = today()): Rate {
  const a = from < h.start ? h.start : from, b = to > t ? t : to
  let got = 0, of = 0, missing = 0
  if (a > b) return { pct: null, got, of, missing }
  if (h.freq === 'daily' || h.freq === 'days') {
    for (const d of range(a, b)) {
      const s = log.get(d)?.s
      if (!dueOn(h, d) && !s) continue
      if (s === 'rest' || s === 'na') continue
      if (!s) { if (d < t) missing++; continue }
      got += pts(s); of++
    }
  } else {
    const week = h.freq === 'week', n = h.times || 1
    for (let p = week ? monday(a) : monthStart(a); p <= b; p = week ? add(p, 7) : addMonths(p, 1)) {
      const end = week ? add(p, 6) : monthEnd(p), ds = range(p, end).filter(d => d >= h.start)
      const reg = ds.filter(d => log.has(d)), c = sum(reg.map(d => pts(log.get(d)!.s)))
      const off = ds.filter(d => pausedOn(h, d) || ['rest', 'na'].includes(log.get(d)?.s ?? '')).length
      let goal = Math.min(n, ds.length - off)
      if (end >= t) goal = Math.min(goal, Math.max(c, goal - (diff(t, end) + 1))) // en curso: solo cuenta lo que ya no se puede alcanzar
      if (!reg.length) { if (end < t && goal > 0) missing++; continue }
      got += Math.min(c, goal); of += goal
    }
  }
  return { pct: of ? got / of * 100 : null, got, of, missing }
}
export function streaks(h: Habit, log: Log, t = today()): { cur: number; best: number; unit: string } {
  const unit = h.freq === 'week' ? 'sem.' : h.freq === 'month' ? 'meses' : 'días'
  let cur = 0, best = 0
  if (h.freq === 'daily' || h.freq === 'days') {
    for (const d of range(h.start, t)) {
      const s = log.get(d)?.s
      if (s === 'done' || s === 'partial') best = Math.max(best, ++cur)
      else if (s === 'rest' || s === 'na' || !dueOn(h, d) || (d === t && !s)) continue
      else cur = 0
    }
  } else {
    const week = h.freq === 'week'
    for (let p = week ? monday(h.start) : monthStart(h.start); p <= t; p = week ? add(p, 7) : addMonths(p, 1)) {
      const end = week ? add(p, 6) : monthEnd(p), ds = range(p, end)
      const c = sum(ds.map(d => pts(log.get(d)?.s)))
      if (c >= (h.times || 1)) best = Math.max(best, ++cur)
      else if (end >= t || ds.every(d => pausedOn(h, d) || d < h.start)) continue
      else cur = 0
    }
  }
  return { cur, best, unit }
}
/** Cumplimiento conjunto: promedio ponderado por lo que se esperaba de cada hábito. */
export function habitsRate(db: DB, from: string, to: string, t = today()): Rate {
  const r = db.habits.map(h => habitRate(h, habitLog(db, h.id), from, to, t))
  const of = sum(r.map(x => x.of)), got = sum(r.map(x => x.got))
  return { pct: of ? got / of * 100 : null, got, of, missing: sum(r.map(x => x.missing)) }
}
export function dayHabits(db: DB, d: string) {
  const log = db.days.find(x => x.id === d)?.habits ?? {}
  const list = db.habits.filter(h => dueOn(h, d) || log[h.id]).sort((a, b) => a.order - b.order)
  const need = list.filter(h => !['rest', 'na'].includes(log[h.id]?.s ?? '') && (h.freq === 'daily' || h.freq === 'days' || !!log[h.id]))
  return { list, log, total: need.length, done: need.filter(h => log[h.id]?.s === 'done').length, pts: sum(need.map(h => pts(log[h.id]?.s))) }
}

// ───────── Fuentes de medición de objetivos ─────────
const byWeek = (db: DB, f: (d: DB['days'][0]) => Num, how: 'sum' | 'avg', t: string): Measure[] => {
  const m = new Map<string, number[]>()
  for (const d of db.days) { const v = f(d); if (v !== null && d.id <= t) { const k = monday(d.id); m.set(k, [...(m.get(k) ?? []), v]) } }
  return [...m].sort().map(([k, v]) => ({ id: k, date: add(k, 6) > t ? t : add(k, 6), value: how === 'sum' ? sum(v) : avg(v)! }))
}
const cumul = (dates: { date: string; v: number }[], start: string, t: string): Measure[] => {
  let c = 0; const by = new Map<string, number>()
  for (const x of dates.filter(x => x.date >= start && x.date <= t).sort((a, b) => a.date < b.date ? -1 : 1)) { c += x.v; by.set(x.date, c) }
  const r = [...by].map(([date, value]) => ({ id: date, date, value }))
  return start <= t && r[0]?.date !== start ? [{ id: start, date: start, value: 0 }, ...r] : r
}
export const workDay = (d: DB['days'][0]): Num => has(d.strategic) || has(d.operative) ? (d.strategic ?? 0) + (d.operative ?? 0) : null
type Src = { label: string; unit?: string; help: string; counts?: boolean; series: (db: DB, g: Goal, t: string) => Measure[] }
const comp = (k: 'delegation' | 'autoDays' | 'hours'): Src['series'] => (db, g) => {
  const ids = g.companyId ? [g.companyId] : db.companies.filter(c => c.status === 'activa').map(c => c.id)
  const ms = [...new Set(db.cmonths.filter(m => ids.includes(m.companyId) && has(m[k])).map(m => m.month))].sort()
  return ms.map(mo => ({ id: mo, date: mo + '-01', value: avg(ids.map(i => lastOf(companyMonths(db, i).filter(m => m.month <= mo), k)).filter(has))! }))
}
export const SOURCES: Record<string, Src> = {
  manual: { label: 'La cargo yo', help: 'Registrás el valor cada vez que lo medís.', series: (_, g) => [...(g.measures ?? [])].sort((a, b) => a.date < b.date ? -1 : 1) },
  tasks: { label: 'Tareas completadas', unit: 'tareas', counts: true, help: 'Suma las tareas vinculadas que completes (o su cantidad).', series: (db, g, t) => cumul(db.tasks.filter(x => x.goalId === g.id && x.status === 'completada' && x.doneAt).map(x => ({ date: x.doneAt!, v: x.qty ?? 1 })), g.start, t) },
  habit: { label: 'Un hábito', unit: 'veces', counts: true, help: 'Suma las veces (o la cantidad) del hábito vinculado.', series: (db, g, t) => { const h = db.habits.find(x => x.id === g.habitId); return h ? cumul([...habitLog(db, h.id)].map(([date, l]) => ({ date, v: h.unit ? l.q ?? 0 : pts(l.s) })), g.start, t) : [] } },
  milestones: { label: 'Hitos cumplidos', unit: '%', counts: true, help: 'Porcentaje de hitos del objetivo ya cumplidos.', series: (_, g, t) => { const n = g.milestones?.length; return n ? cumul(g.milestones!.filter(m => m.done).map(m => ({ date: m.done! < g.start ? g.start : m.done!, v: 100 / n })), g.start, t) : [] } },
  profit: { label: 'Ganancia neta mensual de empresas', help: 'Último mes cargado en Empresas.', series: (db, g) => profitSeries(db, g.companyId) },
  passive: { label: 'Ingresos que no dependen de mi trabajo', help: 'Ingresos marcados así en Finanzas, por mes.', series: (db, _, t) => monthly(db, t, x => x.kind === 'ingreso' && !!x.passive) },
  income: { label: 'Ingresos personales del mes', help: 'Ingresos cargados en Finanzas, por mes.', series: (db, _, t) => monthly(db, t, x => x.kind === 'ingreso') },
  networth: { label: 'Patrimonio', help: 'Cuentas menos deudas.', series: db => db.settings[0] ? netWorthSeries(db, db.settings[0]) : [] },
  delegation: { label: 'Nivel de delegación', unit: '%', help: 'Promedio de las empresas activas (o de la elegida).', series: comp('delegation') },
  autonomy: { label: 'Días que funciona sin mí', unit: 'días', help: 'Promedio de las empresas activas (o de la elegida).', series: comp('autoDays') },
  processes: { label: 'Procesos documentados', unit: 'procesos', counts: true, help: 'Procesos marcados como documentados.', series: (db, g, t) => { const l = db.processes.filter(p => p.documented && (!g.companyId || p.companyId === g.companyId)); return db.processes.length ? cumul(l.map(p => ({ date: !p.docAt || p.docAt < g.start ? g.start : p.docAt, v: 1 })), g.start, t) : [] } },
  strategic: { label: 'Horas estratégicas por semana', unit: 'h', help: 'Del registro diario de horas.', series: (db, _, t) => byWeek(db, d => has(d.strategic) ? d.strategic : null, 'sum', t) },
  operative: { label: 'Horas operativas por semana', unit: 'h', help: 'Del registro diario de horas.', series: (db, _, t) => byWeek(db, d => has(d.operative) ? d.operative : null, 'sum', t) },
  workday: { label: 'Horas de trabajo por día', unit: 'h', help: 'Promedio semanal de los días registrados con trabajo.', series: (db, _, t) => byWeek(db, d => workDay(d) || null, 'avg', t) },
  sleep: { label: 'Horas de sueño por noche', unit: 'h', help: 'Promedio semanal del registro diario.', series: (db, _, t) => byWeek(db, d => has(d.sleep) ? d.sleep : null, 'avg', t) },
  weight: { label: 'Peso corporal', unit: 'kg', help: 'Última medición en Cuerpo.', series: db => db.body.filter(b => has(b.weight)).map(b => ({ id: b.id, date: b.date, value: b.weight! })).sort((a, b) => a.date < b.date ? -1 : 1) },
  books: { label: 'Libros terminados', unit: 'libros', counts: true, help: 'Libros con fecha de fin en la Biblioteca.', series: (db, g, t) => cumul(db.library.filter(l => l.type === 'libro' && l.finished).map(l => ({ date: l.finished!, v: 1 })), g.start, t) },
  lived: { label: 'Experiencias vividas', unit: 'experiencias', counts: true, help: 'Experiencias marcadas como vividas.', series: (db, g, t) => cumul(db.experiences.filter(e => e.status === 'vivida' && e.date).map(e => ({ date: e.date!, v: 1 })), g.start, t) },
}
function monthly(db: DB, t: string, f: (x: DB['txs'][0]) => boolean): Measure[] {
  const s = db.settings[0]; if (!s) return []
  const by = new Map<string, number>()
  for (const x of db.txs) if (x.date <= t && f(x)) by.set(month(x.date), (by.get(month(x.date)) ?? 0) + conv(x.amount, x.cur, s.currency, s.rate))
  return [...by].sort().map(([k, value]) => ({ id: k, date: monthEnd(k + '-01') > t ? t : monthEnd(k + '-01'), value }))
}

// ───────── Objetivos ─────────
export type GState = 'pendiente' | 'en camino' | 'en riesgo' | 'atrasado' | 'completado' | 'pausado'
export interface GoalInfo {
  series: Measure[]; cur: Num; pct: Num; ofTarget: Num; expected: Num; gap: Num; left: Num
  daysLeft: Num; perWeek: Num; perMonth: Num; eta: string | null; state: GState; hit: boolean
}
/** pct = avance desde el valor inicial; ofTarget = valor actual respecto de la meta. Son cosas distintas. */
export function goalInfo(db: DB, g: Goal, t = today()): GoalInfo {
  const series = (SOURCES[g.source] ?? SOURCES.manual).series(db, g, t).filter(m => m.date <= t)
  const counts = SOURCES[g.source]?.counts
  const cur = series.at(-1)?.value ?? null
  const v0 = counts ? 0 : has(g.v0) ? g.v0 : null
  const target = g.source === 'milestones' ? 100 : g.target ?? null
  let pct: Num = null, hit = false, left: Num = null
  if (cur !== null && target !== null) {
    if (g.dir === 'keep') {
      const off = Math.max(0, Math.abs(cur - target) - (g.tol ?? 0)); hit = off === 0; left = off
      pct = hit ? 100 : clamp(100 - off / (Math.abs(target) || 1) * 100)
    } else {
      hit = g.dir === 'up' ? cur >= target - 1e-9 : cur <= target + 1e-9; left = hit ? 0 : Math.abs(target - cur)
      const base = v0 ?? (g.dir === 'up' ? 0 : null)
      pct = hit ? 100 : base === null || base === target ? null : clamp((cur - base) / (target - base) * 100)
    }
  }
  const ofTarget = cur !== null && target && g.dir === 'up' ? cur / target * 100 : null
  const daysLeft = g.due ? diff(t, g.due) : null
  const total = g.due ? diff(g.start, g.due) : 0
  const expected = g.dir === 'keep' ? null : total > 0 ? clamp(diff(g.start, t) / total * 100) : null
  const gap = pct !== null && expected !== null ? pct - expected : null
  const moving = g.dir !== 'keep' && left !== null && daysLeft !== null && daysLeft > 0
  const perDay = moving ? left! / daysLeft! : null
  // Fecha estimada: tendencia lineal, solo con 2+ mediciones separadas por al menos una semana.
  let eta: string | null = null
  if (g.dir !== 'keep' && !hit && left && series.length >= 2 && diff(series[0].date, series.at(-1)!.date) >= 7) {
    const x = series.map(m => diff(series[0].date, m.date)), mx = avg(x)!, my = avg(series.map(m => m.value))!
    const slope = sum(x.map((v, i) => (v - mx) * (series[i].value - my))) / sum(x.map(v => (v - mx) ** 2))
    const need = (target! - cur!) / slope
    if (need > 0 && need < 365 * 30) eta = add(series.at(-1)!.date, Math.ceil(need))
  }
  const state: GState = g.state === 'pausado' ? 'pausado' : g.state === 'logrado' || (hit && g.dir !== 'keep') ? 'completado'
    : cur === null || g.start > t ? (daysLeft !== null && daysLeft < 0 ? 'atrasado' : 'pendiente')
      : g.dir === 'keep' ? (hit ? 'en camino' : 'en riesgo')
        : daysLeft !== null && daysLeft < 0 ? 'atrasado' : gap === null || gap >= -5 ? 'en camino' : gap >= -20 ? 'en riesgo' : 'atrasado'
  if (g.state === 'logrado') pct = 100
  return { series, cur, pct, ofTarget, expected, gap, left, daysLeft, perWeek: perDay === null ? null : perDay * 7, perMonth: perDay === null ? null : perDay * 30.44, eta, state, hit }
}
export interface Prog { pct: Num; withData: number; total: number }
const weighted = (l: { pct: Num; w: number }[]): Prog => {
  const d = l.filter(x => x.pct !== null && x.w > 0), w = sum(d.map(x => x.w))
  return { pct: w ? sum(d.map(x => x.pct! * x.w)) / w : null, withData: d.length, total: l.length }
}
/** Promedio ponderado de los objetivos principales con datos (los submetas no se cuentan dos veces). */
export const dreamProgress = (db: DB, d: Dream, t = today()) => weighted(db.goals.filter(g => g.dreamId === d.id && g.state !== 'pausado' && !(g.parentId && db.goals.some(p => p.id === g.parentId))).map(g => ({ pct: goalInfo(db, g, t).pct, w: g.weight ?? 1 })))
export const overall = (db: DB, t = today()) => weighted(db.dreams.map(d => ({ pct: dreamProgress(db, d, t).pct, w: d.weight ?? 1 })))

// ───────── Resumen de un período ─────────
export function periodStats(db: DB, from: string, to: string, t = today()) {
  const end = to > t ? t : to, inP = (d?: string) => !!d && d >= from && d <= end
  const days = db.days.filter(d => inP(d.id)), nums = (f: (d: DB['days'][0]) => unknown) => days.map(f).filter(has)
  const occ = from <= end ? occurrences(db, from, end) : []
  const gym = db.settings[0]?.cats.find(c => c.id === 'deporte')?.id
  const work = days.map(workDay).filter(has)
  const moved: { g: Goal; from: number; to: number }[] = [], still: Goal[] = []
  for (const g of db.goals.filter(g => g.state === 'activo')) {
    const s = goalInfo(db, g, end).series, a = s.filter(m => m.date < from).at(-1)?.value ?? s[0]?.value, b = s.at(-1)?.value
    if (a !== undefined && b !== undefined && a !== b) moved.push({ g, from: a, to: b }); else still.push(g)
  }
  const or0 = (a: number[]): Num => a.length ? sum(a) : null
  return {
    habits: habitsRate(db, from, end, t), tasks: db.tasks.filter(x => x.status === 'completada' && inP(x.doneAt)).length,
    work: or0(work), strategic: or0(nums(d => d.strategic)), operative: or0(nums(d => d.operative)), free: or0(nums(d => d.free)), recovered: or0(nums(d => d.recovered)),
    workAvg: avg(work.filter(x => x > 0)), sleep: avg(nums(d => d.sleep)), energy: avg(nums(d => d.energy)), enjoy: avg(nums(d => d.enjoy)),
    workouts: occ.filter(o => o.kind === 'event' && (o.cat === gym || o.ev?.kind === 'entrenamiento') && o.done).length, time: timeByCat(occ, true), planned: timeByCat(occ), moved, still,
    lived: db.experiences.filter(e => e.status === 'vivida' && inP(e.date)).length, closed: days.filter(d => d.closed).length,
  }
}
export type Company_ = Company
