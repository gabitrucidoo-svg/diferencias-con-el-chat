import { describe, expect, it } from 'vitest'
import { emptyDB, type Goal, type Habit, type Ev, type Settings, type DB } from '../src/lib/types'
import * as C from '../src/lib/calc'
import { add, addMonths, dow, monday, monthEnd, period } from '../src/lib/dates'
import { toICS } from '../src/lib/ics'

const S = { id: 'main', currency: 'UYU', rate: 40, cats: [{ id: 'mp', name: 'MP', color: '', work: true }, { id: 'fam', name: 'F', color: '', work: false }], maxWork: 7 } as unknown as Settings
const db = (x: Partial<DB> = {}): DB => ({ ...emptyDB(), settings: [S], ...x })
const goal = (x: Partial<Goal>): Goal => ({ id: 'g', name: 'g', start: '2027-01-01', due: '2027-12-31', dir: 'up', source: 'manual', priority: 'media', weight: 1, state: 'activo', ...x })
const m = (date: string, value: number) => ({ id: date, date, value })
const hab = (x: Partial<Habit> = {}): Habit => ({ id: 'h', name: 'h', freq: 'daily', start: '2027-01-04', order: 0, ...x })
const log = (o: Record<string, string>) => new Map(Object.entries(o).map(([d, s]) => [d, { s: s as 'done' }]))

describe('fechas', () => {
  it('meses, semanas y trimestres', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28'); expect(monthEnd('2028-02-10')).toBe('2028-02-29')
    expect(dow('2027-01-04')).toBe(0); expect(monday('2027-01-10')).toBe('2027-01-04'); expect(add('2027-12-31', 1)).toBe('2028-01-01')
    expect(period('trimestre', '2027-05-20')).toMatchObject({ key: '2027-T2', from: '2027-04-01', to: '2027-06-30' })
  })
})
describe('objetivos', () => {
  it('distingue % respecto a la meta de avance desde el inicio', () => {
    const i = C.goalInfo(db(), goal({ v0: 200, target: 1000, measures: [m('2027-03-01', 300)] }), '2027-03-01')
    expect(i.ofTarget).toBe(30); expect(i.pct).toBe(12.5); expect(i.left).toBe(700)
  })
  it('sin mediciones no inventa cero', () => {
    const i = C.goalInfo(db(), goal({ v0: 0, target: 10 }), '2027-03-01')
    expect(i.cur).toBeNull(); expect(i.pct).toBeNull(); expect(i.state).toBe('pendiente')
  })
  it('reducir: 90 → 80, hoy 85 = 50%', () => {
    const i = C.goalInfo(db(), goal({ dir: 'down', v0: 90, target: 80, measures: [m('2027-02-01', 85)] }), '2027-02-01')
    expect(i.pct).toBe(50); expect(i.left).toBe(5); expect(i.state).toBe('en camino')
  })
  it('reducir sin valor inicial no puede calcular avance', () => expect(C.goalInfo(db(), goal({ dir: 'down', target: 80, measures: [m('2027-02-01', 85)] }), '2027-02-01').pct).toBeNull())
  it('mantener con tolerancia', () => {
    const g = goal({ dir: 'keep', target: 8, tol: .5, measures: [m('2027-02-01', 7.6)] })
    expect(C.goalInfo(db(), g, '2027-02-02').state).toBe('en camino')
    expect(C.goalInfo(db(), { ...g, measures: [m('2027-02-01', 6)] }, '2027-02-02').state).toBe('en riesgo')
  })
  it('ritmo, atraso y fecha estimada', () => {
    const g = goal({ start: '2027-01-01', due: '2027-04-11', v0: 0, target: 100, measures: [m('2027-01-01', 0), m('2027-01-21', 10)] })
    const i = C.goalInfo(db(), g, '2027-01-21')
    expect(i.expected).toBe(20); expect(i.gap).toBe(-10); expect(i.state).toBe('en riesgo')
    expect(i.perWeek).toBeCloseTo(90 / 80 * 7); expect(i.eta).toBe(add('2027-01-21', 180))
    expect(C.goalInfo(db(), g, '2027-05-01').state).toBe('atrasado')
  })
  it('un objetivo de resultado no avanza por completar tareas', () => {
    const d = db({ tasks: [{ id: 't', name: 't', status: 'completada', goalId: 'g', doneAt: '2027-01-02' }] })
    expect(C.goalInfo(d, goal({ target: 10 }), '2027-01-03').cur).toBeNull()
    expect(C.goalInfo(d, goal({ source: 'tasks', target: 10 }), '2027-01-03').pct).toBe(10)
  })
  it('progreso ponderado ignora los que no tienen datos', () => {
    const d = db({ dreams: [{ id: 'd', name: 'd', area: '', icon: '', color: '', weight: 1, order: 0 }], goals: [
      goal({ id: 'a', dreamId: 'd', weight: 3, v0: 0, target: 10, measures: [m('2027-01-02', 10)] }),
      goal({ id: 'b', dreamId: 'd', weight: 1, v0: 0, target: 10, measures: [m('2027-01-02', 0)] }),
      goal({ id: 'c', dreamId: 'd', weight: 9, target: 10 })] })
    expect(C.dreamProgress(d, d.dreams[0], '2027-01-03')).toEqual({ pct: 75, withData: 2, total: 3 })
  })
})
describe('hábitos', () => {
  const t = '2027-01-10'
  it('descanso no penaliza, parcial vale medio y lo no registrado va aparte', () => {
    const r = C.habitRate(hab(), log({ '2027-01-04': 'done', '2027-01-05': 'partial', '2027-01-06': 'rest', '2027-01-07': 'no' }), '2027-01-04', t, t)
    expect(r.pct).toBe(50); expect(r.of).toBe(3); expect(r.missing).toBe(2)
  })
  it('racha: sobrevive al descanso y a hoy pendiente, se corta con un hueco', () => {
    expect(C.streaks(hab(), log({ '2027-01-06': 'done', '2027-01-07': 'done', '2027-01-08': 'rest', '2027-01-09': 'done' }), t).cur).toBe(3)
    expect(C.streaks(hab(), log({ '2027-01-04': 'done', '2027-01-05': 'done', '2027-01-09': 'done' }), t)).toMatchObject({ cur: 1, best: 2 })
  })
  it('N veces por semana: la semana en curso no se da por perdida', () => {
    const h = hab({ freq: 'week', times: 3 })
    expect(C.habitRate(h, log({ '2027-01-04': 'done' }), '2027-01-04', '2027-01-10', '2027-01-05').pct).toBe(100)
    expect(C.habitRate(h, log({ '2027-01-04': 'done' }), '2027-01-04', '2027-01-10', '2027-01-12').pct).toBeCloseTo(100 / 3)
  })
  it('días específicos y pausas', () => {
    const h = hab({ freq: 'days', days: [0, 2, 4], pauses: [{ from: '2027-01-06', to: '2027-01-08' }] })
    expect(C.dueOn(h, '2027-01-05')).toBe(false); expect(C.dueOn(h, '2027-01-06')).toBe(false); expect(C.dueOn(h, '2027-01-08')).toBe(true)
  })
})
describe('agenda', () => {
  const ev = (x: Partial<Ev>): Ev => ({ id: 'e', name: 'e', kind: 'evento', date: '2027-01-04', start: '09:00', end: '10:00', cat: 'mp', ...x })
  it('recurrencias', () => {
    expect(C.occurrences(db({ events: [ev({ freq: 'weekly', days: [0, 2], until: '2027-01-15' })] }), '2027-01-01', '2027-01-31').map(o => o.date)).toEqual(['2027-01-04', '2027-01-06', '2027-01-11', '2027-01-13'])
    expect(C.occursOn(ev({ date: '2027-01-31', freq: 'monthly' }), '2027-02-28')).toBe(true)
    expect(C.occursOn(ev({ freq: 'yearly' }), '2028-01-04')).toBe(true)
    expect(C.occursOn(ev({ freq: 'daily', every: 2 }), '2027-01-05')).toBe(false)
  })
  it('conflictos y horas de trabajo', () => {
    const o = C.occurrences(db({ events: [ev({}), ev({ id: 'b', start: '09:30', end: '11:00', cat: 'fam' }), ev({ id: 'c', start: '11:00', end: '12:00' })] }), '2027-01-04', '2027-01-04')
    expect(C.conflicts(o)).toHaveLength(1); expect(C.workMinutes(o, S)).toBe(120)
  })
  it('ICS con recurrencia, escape y líneas plegadas', () => {
    const t = toICS(db({ events: [ev({ name: 'Asado; papá, mamá', freq: 'weekly', days: [5], remind: 30, notes: 'ñ'.repeat(90) })] }), 'America/Montevideo')
    expect(t).toContain('RRULE:FREQ=WEEKLY;BYDAY=SA'); expect(t).toContain('SUMMARY:Asado\\; papá\\, mamá'); expect(t).toContain('TRIGGER:-PT30M')
    expect(t.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75)).toBe(true)
  })
})
describe('dinero', () => {
  it('ganancia neta exige costos y gastos', () => {
    expect(C.pnl({ id: '', companyId: '', month: '', revenue: 100 })).toMatchObject({ revenue: 100, gross: null, net: null })
    expect(C.pnl({ id: '', companyId: '', month: '', revenue: 100, direct: 40, opex: 20, taxes: 10 })).toMatchObject({ gross: 60, net: 30, netM: 30 })
  })
  it('patrimonio resta deudas y convierte dólares', () => {
    const d = db({ accounts: [{ id: 'a', name: '', type: 'ahorro', cur: 'USD', balances: [m('2027-01-01', 100)] }, { id: 'b', name: '', type: 'deuda', cur: 'UYU', balances: [m('2027-01-01', 1000)] }] })
    expect(C.netWorth(d, S, '2027-02-01')).toBe(3000); expect(C.netWorth(db(), S)).toBeNull()
  })
})
