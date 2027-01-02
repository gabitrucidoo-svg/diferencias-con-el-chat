import { CalendarPlus, CheckCircle2, Flag, Lightbulb, ListPlus, Moon, Sparkles, Sun } from 'lucide-react'
import { patch, useDB } from '../lib/store'
import * as C from '../lib/calc'
import { add, cap, diff, fmt, hhmm, long, monday, monthName, monthStart, nowMin, today } from '../lib/dates'
import { compact, money, num, pct } from '../lib/format'
import { tips } from '../lib/advice'
import { Bar, Btn, Card, Chip, cx, Empty, go, Img, Link, openEdit, openNew, Ring, Row, Stat, tone } from '../ui/kit'
import { Line } from '../ui/charts'
import { More, OccRow, TaskRow } from './shared'

const BLUE = '#3f9bf5'
export function Me() {
  const db = useDB(), s = db.settings[0]!, t = today(), h = nowMin() / 60
  const all = C.overall(db), day = C.dayHabits(db, t), wk = C.habitsRate(db, monday(t), t), mo = C.habitsRate(db, monthStart(t), t)
  const occ = C.occurrences(db, t, t), dreams = [...db.dreams].sort((a, b) => a.order - b.order), focus = db.tasks.filter(x => x.focus === t)
  const goals = db.goals.filter(g => g.state === 'activo').map(g => ({ g, i: C.goalInfo(db, g) })), bad = goals.filter(x => x.i.state === 'atrasado' || x.i.state === 'en riesgo').sort((a, b) => (a.i.gap ?? -99) - (b.i.gap ?? -99))
  const soon = [...db.tasks.filter(x => x.status !== 'completada' && x.due && x.due <= add(t, 14)).map(x => ({ k: x.id, n: x.name, d: x.due!, w: 'Tarea', to: 'tareas' })), ...db.goals.filter(g => g.state === 'activo' && g.due && g.due >= t && g.due <= add(t, 30)).map(g => ({ k: g.id, n: g.name, d: g.due!, w: 'Objetivo', to: 'objetivo-' + g.id })), ...[...db.goals.map(g => ({ o: g, to: 'objetivo-' + g.id })), ...db.projects.map(p => ({ o: p, to: 'proyectos' }))].flatMap(x => (x.o.milestones ?? []).filter(m => !m.done && m.date && m.date <= add(t, 30)).map(m => ({ k: m.id, n: m.name, d: m.date!, w: `Hito de ${x.o.name}`, to: x.to })))].sort((a, b) => a.d < b.d ? -1 : 1)
  const pg = db.goals.find(g => g.id === s.profitGoalId) ?? db.goals.find(g => g.source === 'profit'), pi = pg && C.goalInfo(db, pg), w7 = C.periodStats(db, add(t, -6), t), today1 = db.days.find(d => d.id === t), wd = today1 ? C.workDay(today1) : null
  const personal = C.occurrences(db, add(t, 1), add(t, 21)).filter(o => o.kind === 'event' && !s.cats.find(c => c.id === o.cat)?.work && !(o.recurring && o.date > add(t, 7))).slice(0, 4), tip = tips(db).find(x => x.kind !== 'company')
  const next = occ.find(o => !o.done && o.start !== null && o.end! > nowMin()), del = C.SOURCES.delegation.series(db, { id: '' } as never, t).at(-1)?.value ?? null, pr = C.profitSeries(db), dark = s.theme === 'dark' || (s.theme === 'auto' && document.documentElement.dataset.t === 'dark'), $ = (n: number) => (n < 0 ? '−' : '') + (s.currency === 'USD' ? 'US$' : '$') + compact(Math.abs(n)), rest = diff(t, t.slice(0, 4) + '-12-31')
  return <div className="in space-y-4">
    <header><h1 className="text-[27px] leading-tight font-semibold tracking-tight">Mi vida</h1><p className="text-[15px] text-mute">{cap(long(t))}. {rest === 0 ? 'Último día del año.' : `Quedan ${rest} días.`}</p></header>
    <section>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-2">
        <Stat label="Sueños personales" value={pct(all.pct)} bar={all.pct} sub={all.withData ? `${all.withData} de ${all.total} con mediciones` : 'Falta la primera medición'} onClick={() => go('suenos')} />
        <Stat label="Hábitos semanales" value={pct(wk.pct)} bar={wk.pct} sub={s.habitTarget ? `Meta: ${pct(s.habitTarget)}` : 'Esta semana'} onClick={() => go('habitos')} />
      </div>
    </section>
    <div className="noscroll -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">{([[CheckCircle2, 'Registrar hábito', () => go('habitos')], [ListPlus, 'Tarea', () => openNew('tasks')], [CalendarPlus, 'Evento', () => openNew('events')], [Flag, 'Actualizar objetivo', () => go('objetivos')], [Lightbulb, 'Idea', () => openNew('library', { type: 'idea' })]] as const).map(([I, l, f]) => <Btn key={l} icon={I} className="shrink-0" onClick={f}>{l}</Btn>)}</div>
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <Card title="Mis tres prioridades" action={<Link to="dia">Mi día</Link>}>{focus.length ? focus.map(x => <TaskRow key={x.id} db={db} t={x} />) : <Empty text="¿Qué tres cosas harían que hoy valga la pena?" action={<Btn kind="pri" onClick={() => go('dia')}>Elegir prioridades</Btn>} />}</Card>
        <Card title="Agenda de hoy" action={<Link to="agenda">Agenda</Link>}>{occ.length ? <>{next && <p className="mb-1 text-[14px] text-pri-ink">{next.start! <= nowMin() ? 'Ahora' : `A las ${hhmm(next.start!)}`}: {next.name}</p>}{occ.slice(0, 7).map(o => <OccRow key={o.key} db={db} o={o} />)}<More to="agenda" n={occ.length - 7} /></> : <Empty text="No hay nada agendado para hoy." action={<Btn onClick={() => openNew('events')}>Agregar actividad</Btn>} />}</Card>
        <Card title="Hábitos" action={<Link to="habitos">Registrar</Link>}><div className="flex items-center gap-5"><Ring value={day.total ? day.pts / day.total * 100 : null} size={84} width={9}><b className="text-lg font-semibold">{day.done}/{day.total}</b></Ring><div className="flex-1 space-y-3">{([['Esta semana', wk], ['Este mes', mo]] as const).map(([l, r]) => <div key={l}><div className="mb-1 flex justify-between text-[14px]"><span className="text-mute">{l}</span><b className="font-semibold">{pct(r.pct)}</b></div><Bar value={r.pct} label={l} /></div>)}</div></div>{wk.missing > 0 && <p className="mt-3 text-[13.5px] text-mute">{wk.missing} {wk.missing === 1 ? 'registro pendiente' : 'registros pendientes'} de esta semana. No cuentan como incumplidos.</p>}</Card>
      </div>
      <div className="space-y-4">
        {tip && <section className="card border-pri/40 bg-pri-soft/50"><div className="mb-1 flex items-center gap-2 text-[14px] font-medium text-pri-ink"><Sparkles size={16} />Acción de alto impacto</div><p className="text-[16.5px] font-medium">{tip.text}</p><p className="mt-1 text-[14px] text-mute">{tip.why}</p><div className="mt-3 flex gap-2">{tip.go && <Btn kind="pri" onClick={() => go(tip.go!)}>Ir</Btn>}<Btn onClick={() => go('asistente')}>Asistente</Btn></div></section>}
        <div>
          <Stat label="Horas de trabajo" value={<span className={cx('text-[22px]', wd !== null && wd > s.maxWork && 'text-bad')}>{wd !== null ? `${num(wd)} h hoy` : w7.workAvg !== null ? `${num(w7.workAvg)} h` : 'Sin datos'}</span>} sub={`${w7.workAvg !== null ? `Promedio 7 días: ${num(w7.workAvg)} h. ` : ''}Máximo: ${s.maxWork} h`} onClick={() => go('dia')} />
        </div>
        <Card title="Mis sueños" action={<Link to="suenos">Ver todos</Link>}><div className="space-y-3">{dreams.map(d => { const p = C.dreamProgress(db, d).pct; return <button key={d.id} type="button" onClick={() => go('sueno-' + d.id)} className="block w-full text-left"><span className="mb-1 flex justify-between gap-3 text-[15px]"><span>{d.area}</span><span className={p === null ? 'text-mute' : 'font-semibold'}>{p === null ? 'Sin datos' : pct(p)}</span></span><Bar value={p} /></button> })}</div></Card>
        <Card title="Objetivos que necesitan atención" action={<Link to="objetivos">Todos</Link>}>{bad.length ? <>{bad.slice(0, 4).map(({ g, i }) => <Row key={g.id} title={g.name} sub={i.gap !== null ? `${pct(i.pct)} de avance, se esperaba ${pct(i.expected)}` : g.due && `Fecha límite: ${fmt(g.due)}`} right={<Chip tone={tone(i.state)}>{i.state}</Chip>} onClick={() => go('objetivo-' + g.id)} />)}<More to="objetivos" n={bad.length - 4} /></> : <Empty text={goals.some(x => x.i.cur !== null) ? 'Ningún objetivo medido está atrasado ni en riesgo.' : 'Cargá la primera medición de tus objetivos para saber si vas al ritmo necesario.'} action={!goals.some(x => x.i.cur !== null) && <Btn onClick={() => go('objetivos')}>Ver objetivos</Btn>} />}</Card>
        <Card title="Próximos vencimientos e hitos">{soon.length ? soon.slice(0, 5).map(x => <Row key={x.k} title={x.n} sub={x.w} right={<span className={cx('text-[14px]', x.d < t ? 'text-bad' : 'text-mute')}>{x.d === t ? 'Hoy' : x.d < t ? `Hace ${diff(x.d, t)} d` : `En ${diff(t, x.d)} d`}</span>} onClick={() => go(x.to)} />) : <Empty text="No hay vencimientos cercanos." />}</Card>
        <Card title="Próximos momentos personales" action={<Link to="experiencias">Mi vida fuera del trabajo</Link>}>{personal.length ? personal.map(o => <Row key={o.key} title={o.name} sub={`${fmt(o.date)}${o.start !== null ? ' ' + hhmm(o.start) : ''}`} right={<span className="text-[14px] text-mute">En {diff(t, o.date)} d</span>} />) : <Empty text="No hay planes personales en las próximas semanas." action={<Btn onClick={() => openNew('events', { kind: 'personal', cat: 'familia' })}>Planear algo</Btn>} />}</Card>
      </div>
    </div>
    <section className="card"><p className="text-[17px] leading-relaxed">{s.vision}</p>{s.phrase && <p className="mt-3 text-mute">{s.phrase}</p>}<div className="mt-4 flex flex-wrap gap-2"><Btn kind="pri" onClick={() => go('visualizar')}>Visualizar mis sueños</Btn><Btn onClick={() => go('ajustes')}>Editar visión y frase</Btn></div></section>
  </div>
}
