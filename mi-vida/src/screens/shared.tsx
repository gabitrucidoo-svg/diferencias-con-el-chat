import { ArrowRight, Star } from 'lucide-react'
import type { DB, Goal, Habit, HState, Task } from '../lib/types'
import * as C from '../lib/calc'
import { del, patch, put } from '../lib/store'
import { add, fmt, hhmm, monday, today } from '../lib/dates'
import { dur, num, pct, val } from '../lib/format'
import { Bar, Btn, Check, Chip, cx, Dot, go, Menu, openEdit, Row, settings, toast, tone } from '../ui/kit'

export const catOf = (db: DB, id?: string) => db.settings[0]?.cats.find(c => c.id === id)
// ───── Acciones ─────
export function toggleTask(db: DB, t: Task) {
  if (t.status === 'completada') { put('tasks', { ...t, status: t.date ? 'planificada' : 'pendiente', doneAt: undefined }); return }
  const wait = t.deps?.map(id => db.tasks.find(x => x.id === id)).filter(x => x && x.status !== 'completada')
  put('tasks', { ...t, status: 'completada', doneAt: today() })
  const g = db.goals.find(g => g.id === t.goalId)
  toast(wait?.length ? `Completada, aunque dependía de «${wait[0]!.name}»` : g?.source === 'tasks' ? `Completada. Suma a «${g.name}»` : 'Completada', { undo: () => put('tasks', t) })
}
export function setHabit(db: DB, d: string, h: Habit, s?: HState, q?: number) {
  const day = db.days.find(x => x.id === d), habits = { ...day?.habits }
  if (s) habits[h.id] = { s, ...(q !== undefined ? { q } : {}) }; else delete habits[h.id]
  patch('days', d, { habits })
}
export const toggleOcc = (db: DB, o: C.Occ) => {
  if (o.kind === 'task') return toggleTask(db, db.tasks.find(t => t.id === o.id)!)
  if (o.kind === 'habit') { const h = db.habits.find(h => h.id === o.id)!; return setHabit(db, o.date, h, o.done ? undefined : 'done', o.done ? undefined : h.qty) }
  const e = db.events.find(e => e.id === o.id)!, done = { ...e.done }
  if (o.done) delete done[o.date]; else done[o.date] = o.start === null ? 0 : o.end! - o.start
  put('events', { ...e, done })
}
export const openOcc = (db: DB, o: C.Occ) => o.kind === 'task' ? openEdit('tasks', db.tasks.find(t => t.id === o.id)!) : o.kind === 'habit' ? openEdit('habits', db.habits.find(h => h.id === o.id)!) : openEdit('events', db.events.find(e => e.id === o.id)!)

// ───── Filas ─────
export function TaskRow({ db, t, hide }: { db: DB; t: Task; hide?: 'date' }) {
  const d = today(), late = t.status !== 'completada' && t.due && t.due < d, g = db.goals.find(g => g.id === t.goalId), c = catOf(db, t.cat), focus = t.focus === d
  const star = () => { if (!focus && db.tasks.filter(x => x.focus === d && x.status !== 'completada').length >= 3) return toast('Ya tenés tres prioridades hoy. Quitá una primero.'); put('tasks', { ...t, focus: focus ? undefined : d }) }
  const to = (date?: string) => { put('tasks', { ...t, date, time: undefined, status: date ? 'planificada' : 'pendiente' }); toast(date ? `Pasada al ${fmt(date)}` : 'Quedó sin fecha', { undo: () => put('tasks', t) }) }
  const sub = [hide !== 'date' && t.date && (t.date === d ? 'Hoy' : fmt(t.date)) + (t.time ? ' ' + t.time : ''), late ? `Venció el ${fmt(t.due)}` : t.due && `Vence ${fmt(t.due)}`, t.status === 'delegada' && `Delegada${t.owner ? ' a ' + t.owner : ''}`, t.status === 'espera' && 'En espera', t.status === 'proceso' && 'En proceso', g?.name].filter(Boolean).join(' · ')
  return <Row done={t.status === 'completada'} left={<Check on={t.status === 'completada'} onClick={() => toggleTask(db, t)} label={`Completar ${t.name}`} />} title={t.name} sub={(sub || c) && <span className={cx('inline-flex flex-wrap items-center gap-1.5', late && 'text-bad')}>{c && <Dot color={c.color} />}{sub || c?.name}</span>} onClick={() => openEdit('tasks', t)}
    right={<div className="-mr-2 flex"><button type="button" aria-pressed={focus} aria-label="Prioridad de hoy" onClick={star} className="grid size-11 place-items-center"><Star size={18} className={focus ? 'fill-pri text-pri' : 'text-mute/60'} /></button><Menu items={[['Pasar a hoy', () => to(d)], ['Pasar a mañana', () => to(add(d, 1))], ['Próxima semana', () => to(add(monday(d), 7))], ['Dejar sin fecha', () => to()], ['Editar', () => openEdit('tasks', t)], ['Eliminar', () => { del('tasks', t.id); toast('Eliminada', { undo: () => put('tasks', t) }) }, true]]} /></div>} />
}
export function OccRow({ db, o }: { db: DB; o: C.Occ }) {
  const c = catOf(db, o.cat)
  return <Row done={o.done} left={<Check on={o.done} onClick={() => toggleOcc(db, o)} label={`Marcar ${o.name}`} color={c?.color} />} title={o.name} sub={<span className="inline-flex items-center gap-1.5">{c && <Dot color={c.color} />}{o.start === null ? 'Todo el día' : `${hhmm(o.start)} a ${hhmm(Math.min(1439, o.end!))} · ${dur(o.end! - o.start)}`}{c && ` · ${c.name}`}</span>} onClick={() => openOcc(db, o)} />
}
const S: [HState, string][] = [['done', 'Cumplido'], ['partial', 'Parcial'], ['no', 'No cumplido'], ['rest', 'Descanso'], ['na', 'No aplica']]
export const STATES = Object.fromEntries(S) as Record<HState, string>
export function HabitRow({ db, h, d }: { db: DB; h: Habit; d: string }) {
  const l = db.days.find(x => x.id === d)?.habits?.[h.id], log = C.habitLog(db, h.id), k = C.streaks(h, log), on = l?.s === 'done' || l?.s === 'partial', dream = db.dreams.find(x => x.id === h.dreamId)
  let extra = ''
  if (h.freq === 'week') { let n = 0; for (let x = monday(d), i = 0; i < 7; i++, x = add(x, 1)) if (['done', 'partial'].includes(log.get(x)?.s ?? '')) n++; extra = `${n} de ${h.times} esta semana` }
  const sub = [l && l.s !== 'done' ? STATES[l.s] : '', l?.q !== undefined && h.unit ? `${num(l.q)} ${h.unit}` : '', h.time, extra, k.cur > 1 ? `Racha: ${k.cur} ${k.unit}` : ''].filter(Boolean).join(' · ') || (h.min && `Mínimo: ${h.min}`)
  const q = (n: number) => setHabit(db, d, h, n <= 0 ? undefined : h.qty && n < h.qty ? 'partial' : 'done', n <= 0 ? undefined : n)
  const step = h.qty && h.qty >= 20 ? 5 : h.qty && h.qty % 1 ? .5 : 1
  return <Row left={<Check on={on} color={l?.s === 'partial' ? 'color-mix(in oklab, var(--pri) 55%, var(--soft))' : undefined} onClick={() => setHabit(db, d, h, on ? undefined : 'done', on ? undefined : h.qty)} label={h.name} />} title={<span className={cx(['rest', 'na', 'no'].includes(l?.s ?? '') && 'text-mute')}>{h.name}</span>} sub={<span className="inline-flex items-center gap-1.5">{dream && <Dot color={dream.color} />}{sub}</span>} onClick={() => go('habito-' + h.id)}
    right={<div className="-mr-2 flex items-center">{h.unit && on && <><Btn kind="ghost" className="w-9" aria-label="Restar" onClick={() => q((l?.q ?? 0) - step)}>−</Btn><Btn kind="ghost" className="w-9" aria-label="Sumar" onClick={() => q((l?.q ?? 0) + step)}>+</Btn></>}<Menu items={[...S.map(([s, n]) => [n, () => setHabit(db, d, h, s, l?.q)] as [string, () => void]), ['Borrar registro', () => setHabit(db, d, h)]]} /></div>} />
}
export function GoalCard({ db, g }: { db: DB; g: Goal }) {
  const i = C.goalInfo(db, g), cur = settings().currency, d = db.dreams.find(d => d.id === g.dreamId)
  return <button type="button" onClick={() => go('objetivo-' + g.id)} className="card block w-full text-left transition hover:border-mute/40"><div className="mb-2 flex items-start justify-between gap-3"><div><div className="font-semibold leading-snug">{g.name}</div>{d && <div className="mt-0.5 inline-flex items-center gap-1.5 text-[13.5px] text-mute"><Dot color={d.color} />{d.area}</div>}</div><Chip tone={tone(i.state)}>{i.state}</Chip></div>
    <Bar value={i.pct} mark={i.expected} /><div className="mt-2 flex justify-between gap-3 text-[14px] text-mute"><span><b className="font-semibold text-ink">{i.cur === null ? 'Sin datos' : val(i.cur, g.unit, cur)}</b> de {val(g.source === 'milestones' ? 100 : g.target, g.unit, cur)}</span><span>{pct(i.pct)}</span></div></button>
}
export const More = ({ to, n }: { to: string; n: number }) => n > 0 ? <button type="button" onClick={() => go(to)} className="mt-1 inline-flex min-h-11 items-center gap-1 text-[14.5px] text-mute">Ver {n} más <ArrowRight size={15} /></button> : null
