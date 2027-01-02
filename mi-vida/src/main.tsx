import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BookOpen, Briefcase, Building2, CalendarDays, ChartNoAxesCombined, CheckCheck, Compass, Flag, House, Landmark, LayoutGrid, ListChecks, NotebookPen, Plus, Repeat, Route, Search, Settings2, Sparkles, Star, Sun, Target, Trophy, Wallet, Dumbbell, type LucideIcon } from 'lucide-react'
import '@fontsource-variable/geist'
import './style.css'
import { useDB, useUi } from './lib/store'
import type { DB } from './lib/types'
import { env, init } from './lib/platform'
import { updateProfile } from './lib/update'
import { occurrences } from './lib/calc'
import { hhmm, nowMin, today } from './lib/dates'
import { Btn, cx, go, openEdit, openNew, Overlays, Page, Row, Sheet, toast, useView } from './ui/kit'
import { Editor } from './ui/editor'
import { Home } from './screens/Home'
import { Me } from './screens/Me'
import { PaymentsList } from './screens/Weeks'
import { Dreams, DreamView, Goals, GoalView, Visualize } from './screens/Dreams'
import { Habits, HabitView } from './screens/Habits'
import { Agenda } from './screens/Agenda'
import { DayPlan, Journal } from './screens/Day'
import { Projects, Tasks } from './screens/Work'
import { Analytics, Planning, ReviewView, WheelView, Wins } from './screens/Plan'
import { Companies, CompanyView, MethodView } from './screens/Business'
import { Experiences, Finance, Health, Library } from './screens/Life'
import { Assistant, Login, SettingsView, weeklyDue, Welcome } from './screens/System'

const SCREENS: Record<string, () => React.ReactNode> = { inicio: Home, vida: Me, pagos: () => <Page title="Pagos" back="mas"><PaymentsList /></Page>, agenda: Agenda, habitos: Habits, suenos: Dreams, mas: MoreView, objetivos: Goals, visualizar: Visualize, dia: DayPlan, diario: Journal, tareas: Tasks, proyectos: Projects, planificacion: Planning, rueda: WheelView, analisis: Analytics, logros: Wins, empresas: Companies, metodo: MethodView, finanzas: Finance, biblioteca: Library, experiencias: Experiences, salud: Health, asistente: Assistant, ajustes: SettingsView, bienvenida: Welcome }
const DETAIL: Record<string, (id: string) => React.ReactNode> = { sueno: id => <DreamView key={id} id={id} />, objetivo: id => <GoalView key={id} id={id} />, habito: id => <HabitView key={id} id={id} />, empresa: id => <CompanyView key={id} id={id} />, revision: a => <ReviewView key={a} arg={a} /> }
type Item = [string, string, LucideIcon]
const MAIN: Item[] = [['inicio', 'Empresas', Building2], ['agenda', 'Agenda', CalendarDays], ['vida', 'Mi vida', House], ['mas', 'Más', LayoutGrid]]
const groups = (db: DB): [string, Item[]][] => { const me = db.settings[0]!.method.name; return [
  ['Mis empresas', [...[...db.companies].sort((a, b) => a.order - b.order).map(c => ['empresa-' + c.id, c.name, Building2] as Item), ['metodo', `Etapas de ${me}`, Briefcase], ['empresas', 'Números por mes', ChartNoAxesCombined], ['pagos', 'Pagos', Wallet], ['proyectos', 'Proyectos', Route]]],
  ['Mi vida personal', [['suenos', 'Sueños', Star], ['habitos', 'Hábitos', Repeat], ['objetivos', 'Metas SMART', Target], ['finanzas', 'Finanzas personales', Wallet], ['salud', 'Salud y deporte', Dumbbell], ['experiencias', 'Familia y experiencias', Landmark], ['rueda', 'Rueda de la vida', Compass], ['biblioteca', 'Biblioteca', BookOpen], ['diario', 'Diario', NotebookPen]]],
  ['Mi agenda', [['dia', 'Mi día', Sun], ['tareas', 'Tareas', ListChecks], ['planificacion', 'Planificación', Flag]]],
  ['Medición y decisiones', [['analisis', 'Análisis', ChartNoAxesCombined], ['logros', 'Logros', Trophy], ['asistente', 'Asistente', Sparkles], ['ajustes', 'Ajustes', Settings2]]]] }

function MoreView() {
  const db = useDB(), [q, setQ] = useState('')
  return <Page title="Más"><div className="relative"><Search size={18} className="absolute top-3.5 left-3 text-mute" /><input id="buscar" type="search" className="inp pl-10" placeholder="Buscar en toda la app" aria-label="Buscar en toda la app" value={q} onChange={e => setQ(e.target.value)} /></div>
    {q.trim().length > 1 ? <Results db={db} q={q} /> : <div className="grid grid-cols-2 items-start gap-3">{groups(db).map(([g, l]) => <section key={g} className="card p-3"><h2 className="border-b px-1.5 pt-1 pb-3 font-semibold">{g}</h2><div className="pt-1.5">{l.map(([k, n, I]) => <button key={k} type="button" onClick={() => go(k)} className="flex min-h-12 w-full items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left text-[15.5px] leading-tight hover:bg-soft"><I size={19} className="shrink-0 text-pri" /><span>{n}</span></button>)}{g === 'Mis empresas' && <button type="button" onClick={() => openNew('companies')} className="flex min-h-12 w-full items-center gap-2.5 rounded-lg px-1.5 text-left text-[15.5px] text-mute hover:bg-soft"><Plus size={19} />Nuevo negocio</button>}</div></section>)}</div>}</Page>
}
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
function Results({ db, q }: { db: DB; q: string }) {
  const n = norm(q.trim()), m = (x: { name: string }) => norm(x.name).includes(n), r: [string, string, string, () => void][] = [...db.dreams.filter(m).map(x => [x.id, x.name, 'Sueño', () => go('sueno-' + x.id)] as [string, string, string, () => void]), ...db.goals.filter(m).map(x => [x.id, x.name, 'Objetivo', () => go('objetivo-' + x.id)] as [string, string, string, () => void]), ...db.habits.filter(m).map(x => [x.id, x.name, 'Hábito', () => go('habito-' + x.id)] as [string, string, string, () => void]), ...db.companies.filter(m).map(x => [x.id, x.name, 'Empresa', () => go('empresa-' + x.id)] as [string, string, string, () => void]), ...([['tasks', 'Tarea'], ['events', 'Agenda'], ['projects', 'Proyecto'], ['library', 'Biblioteca'], ['experiences', 'Experiencia'], ['processes', 'Proceso'], ['method', 'Método']] as const).flatMap(([t, l]) => (db[t] as { id: string; name: string }[]).filter(m).map(x => [x.id, x.name, l, () => openEdit(t, x as never)] as [string, string, string, () => void]))]
  return <div className="card divide-y">{r.length ? r.slice(0, 40).map(([id, a, b, f]) => <Row key={id} title={a} sub={b} onClick={f} />) : <p className="py-3 text-mute">No encontré nada con «{q}».</p>}</div>
}
/** Avisos mientras la app está abierta: notificación del sistema si hay permiso, mensaje en pantalla si no. */
function useReminders(db: DB) {
  useEffect(() => {
    const seen = new Set<string>(), f = () => {
      const s = db.settings[0]; if (!s?.onboarded) return; const t = today(), n = nowMin(), ps: [string, string][] = []
      for (const o of occurrences(db, t, t)) if (o.ev?.remind !== undefined && o.ev.remind < 1440 && o.start !== null && !o.done && o.start - o.ev.remind === n) ps.push([o.key, `${o.name}, a las ${hhmm(o.start)}`])
      for (const h of db.habits) if (h.remind && h.time === hhmm(n) && occurrences({ ...db, events: [], tasks: [], habits: [h] }, t, t, true).some(o => !o.done)) ps.push([h.id + t, h.name])
      for (const [k, x] of ps) { const key = 'mv-r-' + k; if (seen.has(k)) continue; seen.add(k); try { if (sessionStorage.getItem(key) === t) continue; sessionStorage.setItem(key, t) } catch { /* */ } toast(x); if (s.reminders && 'Notification' in window && Notification.permission === 'granted') navigator.serviceWorker?.ready.then(r => r.showNotification('MI VIDA', { body: x, icon: 'icon-192.png', tag: k })).catch(() => {}) }
    }; f(); const i = setInterval(f, 20000); return () => clearInterval(i)
  }, [db])
}
function App() {
  const db = useDB(), u = useUi(), { route } = useView(), s = db.settings[0], [add1, setAdd] = useState(false), [, tick] = useState(0)
  useEffect(() => { const q = matchMedia('(prefers-color-scheme: dark)'), f = () => { const host = document.documentElement.dataset.theme, t = s?.theme ?? 'auto'; document.documentElement.dataset.t = t !== 'auto' ? t : host === 'dark' || host === 'light' ? host : q.matches ? 'dark' : 'light' }; f(); q.addEventListener('change', f); const mo = new MutationObserver(f); mo.observe(document.documentElement, { attributeFilter: ['data-theme'] }); return () => { q.removeEventListener('change', f); mo.disconnect() } }, [s?.theme])
  useEffect(() => { let d = today(); const i = setInterval(() => { if (today() !== d) { d = today(); tick(x => x + 1) } }, 30000); return () => clearInterval(i) }, [])
  useReminders(db)
  if (env.needLogin) return <Login />
  if (!u.ready) return <div className="grid min-h-dvh place-items-center p-6 text-center"><div><div className="mx-auto mb-4 size-10 animate-spin rounded-full border-4 border-soft border-t-pri" />{u.sync === 'sin conexión' || u.sync === 'error' ? <><p>Todavía no pude traer tus datos.</p><p className="text-mute">Sigo intentando. Si no aparecen, revisá la conexión y recargá.</p></> : <p className="text-mute">Trayendo tus datos…</p>}</div></div>
  if (!s?.onboarded || route === 'bienvenida') return <><main className="px-4 pt-6"><Welcome /></main><Overlays /></>
  const k = route.indexOf('-'), det = k > 0 ? DETAIL[route.slice(0, k)] : undefined, Sc = SCREENS[route] ?? Home, cur = det ? ({ sueno: 'suenos', objetivo: 'objetivos', habito: 'habitos', empresa: route, revision: 'planificacion' } as Record<string, string>)[route.slice(0, k)] : route, tab = MAIN.some(m => m[0] === cur) ? cur : cur.startsWith('empresa') || cur === 'pagos' ? 'inicio' : ['suenos', 'habitos'].includes(cur) ? 'vida' : 'mas'
  const quick: [string, LucideIcon, () => void][] = [['Semana de una empresa', Building2, () => openNew('weeks')], ['Tarea', ListChecks, () => openNew('tasks')], ['Actividad en la agenda', CalendarDays, () => openNew('events')], ['Registrar hábitos', CheckCheck, () => go('habitos')], ['Actualizar objetivo', Target, () => go('objetivos')], ['Idea', Sparkles, () => openNew('library', { type: 'idea' })], ['Movimiento de dinero', Wallet, () => openNew('txs')], ['Cerrar el día', Sun, () => go('dia')]]
  return <div className="lg:grid lg:grid-cols-[232px_1fr]">
    <nav aria-label="Principal" className="noscroll sticky top-0 hidden h-dvh overflow-y-auto border-r bg-card px-3 py-5 lg:block"><div className="mb-4 px-3 text-lg font-semibold tracking-tight">MI VIDA</div><Btn kind="pri" icon={Plus} className="mb-4 w-full" onClick={() => setAdd(true)}>Agregar</Btn>{[['', MAIN.filter(m => m[0] !== 'mas')] as [string, Item[]], ...groups(db)].map(([g, l], i) => <div key={i} className="mb-3">{g && <div className="px-3 py-1 text-[13px] text-mute">{g}</div>}{l.map(([k, n, I]) => <button key={k} type="button" aria-current={cur === k ? 'page' : undefined} onClick={() => go(k)} className={cx('flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-[15px] leading-tight', cur === k ? 'bg-soft font-medium' : 'text-mute hover:bg-soft/60 hover:text-ink')}><I size={18} className={cx('shrink-0', cur === k && 'text-pri')} />{n}</button>)}</div>)}<button type="button" onClick={() => go('mas')} className="flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-[15px] text-mute hover:bg-soft"><Search size={18} />Buscar</button></nav>
    <main className="mx-auto w-full max-w-6xl px-4 pt-[max(16px,env(safe-area-inset-top))] pb-32 lg:px-8 lg:pt-8 lg:pb-12">
      {!u.persistent && u.where === 'local' && <p className="mb-4 rounded-xl bg-warn/12 p-3 text-[15px]">Este navegador no permite guardar datos. Lo que cargues se pierde al cerrar.</p>}
      {(u.sync === 'sin conexión' || u.sync === 'error') && <p role="status" className="mb-4 rounded-xl bg-warn/12 p-3 text-[15px]">{u.sync === 'error' ? u.error : 'Sin conexión con tus datos. Podés seguir: los cambios se guardan acá y se envían después.'}</p>}
      {route === 'inicio' && weeklyDue() && <button type="button" onClick={() => go('revision-semana-' + today())} className="mb-4 flex min-h-12 w-full items-center gap-3 rounded-xl bg-pri-soft px-4 text-left font-medium text-pri-ink"><Flag size={18} />Es domingo: revisá tu semana y prepará la próxima</button>}
      {det ? det(route.slice(k + 1)) : <Sc key={route} />}</main>
    {route !== 'visualizar' && <><button type="button" aria-label="Agregar" hidden={route === 'asistente'} onClick={() => setAdd(true)} className="[&[hidden]]:hidden fixed right-4 bottom-[calc(80px+env(safe-area-inset-bottom))] z-20 grid size-14 place-items-center rounded-full bg-ink text-bg shadow-xl active:scale-95 lg:hidden"><Plus size={26} /></button>
      <nav aria-label="Secciones" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">{MAIN.map(([k, n, I]) => <button key={k} type="button" aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)} className={cx('flex min-h-16 flex-col items-center justify-center gap-1 text-[13px]', tab === k ? 'font-medium text-ink' : 'text-mute')}><span className={cx('grid h-7 w-12 place-items-center rounded-full', tab === k && 'bg-pri-soft text-pri-ink')}><I size={21} /></span>{n}</button>)}</nav></>}
    {add1 && <Sheet title="Agregar" onClose={() => setAdd(false)}><div className="grid gap-2 sm:grid-cols-2">{quick.map(([n, I, f]) => <button key={n} type="button" onClick={() => { setAdd(false); f() }} className="flex min-h-14 items-center gap-3 rounded-xl bg-soft px-4 text-left hover:bg-line"><I size={20} className="text-pri" />{n}</button>)}</div></Sheet>}
    <Editor /><Overlays /></div>
}
updateProfile()
void init().finally(() => createRoot(document.getElementById('root')!).render(<App />))
if (import.meta.env.PROD && 'serviceWorker' in navigator && !(window as { claude?: unknown }).claude) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}))
