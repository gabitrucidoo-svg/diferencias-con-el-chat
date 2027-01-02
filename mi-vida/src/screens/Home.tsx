import { Moon, Sun } from 'lucide-react'
import { patch, useDB } from '../lib/store'
import * as C from '../lib/calc'
import { cap, long, month, monthName, nowMin, today } from '../lib/dates'
import { compact, money, pct } from '../lib/format'
import { Bar, Btn, Card, Empty, go, Link, openNew, Row } from '../ui/kit'
import { Line } from '../ui/charts'
import { CompanyCard, Decide, SourceLine } from './Weeks'
import { TaskRow } from './shared'

// Portada: primero las empresas. Lo personal vive en «Mi vida».
export function Home() {
  const db = useDB(), s = db.settings[0]!, t = today(), h = nowMin() / 60, $ = (n: number) => (n < 0 ? '−' : '') + (s.currency === 'USD' ? 'US$' : '$') + compact(Math.abs(n))
  const dark = s.theme === 'dark' || (s.theme === 'auto' && document.documentElement.dataset.t === 'dark'), all = [...db.companies].sort((a, b) => a.order - b.order), cs = all.filter(c => c.status === 'activa'), off = all.filter(c => c.status !== 'activa')
  const pg = db.goals.find(g => g.id === s.profitGoalId) ?? db.goals.find(g => g.source === 'profit'), pr = C.profitSeries(db), last = pr.at(-1), g = db.links[0]?.goals?.find(x => x.month === month(t)), focus = db.tasks.filter(x => x.focus === t), day = C.dayHabits(db, t)
  return <div className="in space-y-4">
    <header className="flex items-center gap-3"><div className="mr-auto"><h1 className="text-[27px] leading-tight font-semibold tracking-tight">{h < 5 || h >= 20 ? 'Buenas noches' : h < 13 ? 'Buenos días' : 'Buenas tardes'}{s.name && `, ${s.name}`}</h1><p className="text-[15px] text-mute">{cap(long(t))}</p></div><Btn kind="ghost" icon={dark ? Moon : Sun} aria-label={dark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'} onClick={() => patch('settings', 'main', { theme: dark ? 'light' : 'dark' })} /></header>
    <SourceLine />
    {cs.length ? <CompanyCard c={cs[0]} /> : <Empty text="Agregá tu primera empresa para ver cómo va cada semana." action={<Btn kind="pri" onClick={() => openNew('companies')}>Agregar empresa</Btn>} />}
    <div className="grid items-start gap-4 lg:grid-cols-2"><div className="space-y-4"><Decide />{cs.slice(1).map(c => <CompanyCard key={c.id} c={c} />)}{off.length > 0 && <Card title="Empresas inactivas"><div className="divide-y">{off.map(c => { const n = c.chances?.filter(x => !x.done).length ?? 0; return <Row key={c.id} title={c.name} sub={n ? `${n} ${n === 1 ? 'idea anotada' : 'ideas anotadas'}` : 'Sin ideas anotadas'} right={<Btn onClick={() => go('empresa-' + c.id)}>Abrir</Btn>} onClick={() => go('empresa-' + c.id)} /> })}</div></Card>}</div>
      <div className="space-y-4">
        <Card title="Camino a mi meta de ganancia" action={<Link to="empresas">Números</Link>}>{last ? <><div className="text-[26px] leading-tight font-semibold tracking-tight">{money(last.value, s.currency)}</div><p className="text-[14.5px] text-mute">Ganancia neta de {monthName(last.date)}</p>{pg?.target && <><div className="my-2.5"><Bar value={last.value / pg.target * 100} /></div><p className="text-[14.5px] text-mute">{pct(last.value / pg.target * 100)} de {money(pg.target, s.currency)}.{g?.net ? ` Meta de ${monthName(t).split(' ')[0]}: ${money(g.net, s.currency)}.` : ''}</p></>}{pr.length > 1 && <div className="mt-3"><Line series={[{ name: 'Ganancia neta', color: 'var(--pri)', pts: pr.slice(-12).map(x => ({ x: x.date, y: x.value })) }]} target={pg?.target} targetLabel={false} zero h={200} axis={$} xf={d => cap(monthName(d)).slice(0, 3)} f={n => money(n, s.currency)} /></div>}</> : <Empty text="Con la facturación y los gastos de un mes vas a ver cuánto te falta para tu meta." action={<Btn onClick={() => openNew('cmonths')}>Cargar un mes</Btn>} />}</Card>
        <Card title="Hoy" action={<Link to="dia">Mi día</Link>}>{focus.length ? focus.map(x => <TaskRow key={x.id} db={db} t={x} />) : <Row title="Elegí tus tres prioridades" onClick={() => go('dia')} right={<Btn onClick={() => go('dia')}>Elegir</Btn>} />}{day.total > 0 && <div className="border-t"><Row title="Hábitos" sub={`${day.done} de ${day.total} hechos hoy`} onClick={() => go('habitos')} right={<Btn onClick={() => go('habitos')}>Registrar</Btn>} /></div>}</Card>
      </div></div>
  </div>
}
