import { ArrowDown, ArrowUp, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { patch, uid, useDB } from '../lib/store'
import type { Company, CompanyMonth, DB } from '../lib/types'
import * as C from '../lib/calc'
import { add, cap, diff, fmt, month, monthName, today } from '../lib/dates'
import { money, num, pct } from '../lib/format'
import { perfil } from '../lib/seed'
import { cfg, syncNow, useLink } from '../lib/link'
import { companyInfo, costs, improve, missingClose, payments, type CompanyInfo, type Health, type W } from '../lib/weeks'
import { Bar, Btn, Card, Check, Chip, confirm, cx, Empty, go, openEdit, openNew, Row, Stat } from '../ui/kit'
import { Cols, Figure, HBars } from '../ui/charts'

const LABEL: Record<Health, [string, 'good' | 'warn' | 'bad' | undefined]> = { bien: ['Va bien', 'good'], atención: ['Atención', 'warn'], bajo: ['Bajo la meta', 'bad'], 'sin meta': ['Sin meta', undefined], 'sin datos': ['Sin datos', undefined], viejo: ['Desactualizado', 'warn'] }
const dm = (d: string) => `${+d.slice(8)}/${+d.slice(5, 7)}`
export const weekName = (w: string) => `Semana del ${dm(w)} al ${dm(add(w, 6))}`
const Delta = ({ v, than }: { v: C.Num; than: string }) => v === null ? null : <span className={cx('inline-flex items-center gap-0.5 whitespace-nowrap', v <= -3 ? 'text-bad' : v >= 3 ? 'text-pri-ink' : 'text-mute')}>{v < 0 ? <ArrowDown size={15} aria-label="Bajó" /> : <ArrowUp size={15} aria-label="Subió" />}{pct(Math.abs(v))}<span className="ml-1 text-mute">{than}</span></span>
const cur$ = (db: DB) => { const c = db.settings[0]!.currency; return (n: C.Num | undefined) => money(n, c) }
const Chart = ({ l, goal, f, h }: { l: W[]; goal: C.Num; f: (n: number) => string; h?: number }) => <Cols data={l.map(w => ({ x: dm(w.week), v: [w.revenue ?? null] }))} names={['Facturación']} colors={['var(--pri)']} f={f} line={goal ?? undefined} lineName="Meta" faint={l.flatMap((w, i) => w.partial ? [i] : [])} h={h} />
const when = (t?: number) => { if (!t) return 'nunca'; const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'recién' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días` }

/** De dónde salen los números y cuándo se leyeron por última vez. */
export function SourceLine() {
  const db = useDB(), l = useLink(), c = cfg(); if (!c || c.off) return <p className="text-[14px] text-mute">La facturación se carga a mano. Podés vincularla desde <button type="button" className="underline underline-offset-4" onClick={() => go('ajustes')}>Ajustes</button>.</p>
  const at = db.links[0]?.at, err = [l.sheet.err, l.mail.err].filter(Boolean), names = [c.from && (c.mailName ?? 'mails de ventas'), c.sheet && (c.sheetName ?? 'planilla')].filter(Boolean).join(' y ')
  return <div className="text-[14px] text-mute"><div className="flex items-center justify-between gap-3"><span>{l.busy ? `Leyendo ${names}…` : !l.can && l.ready ? 'La lectura automática funciona dentro de Claude. Acá se ve lo último guardado.' : `Datos de ${names}, leídos ${when(at)}`}</span>{l.can && <Btn kind="ghost" icon={RefreshCw} className="-my-2" aria-label="Actualizar facturación" disabled={l.busy} onClick={() => void syncNow()} />}</div>{err.map(e => <p key={e} role="status" className="mt-1 rounded-lg bg-warn/12 px-3 py-2 text-warn">{e}</p>)}</div>
}

export function CompanyCard({ c }: { c: Company }) {
  const db = useDB(), $ = cur$(db), i = companyInfo(db, c), [lab, tn] = LABEL[i.health], mo = C.companyMonths(db, c.id).filter(m => m.revenue !== undefined).at(-1), open = () => go('empresa-' + c.id)
  if (!i.all.some(w => w.revenue !== undefined)) return <section className="card"><div className="flex items-start justify-between gap-3"><button type="button" onClick={open} className="text-left text-[18px] font-semibold tracking-tight">{c.name}</button><Chip tone="warn">Sin datos propios</Chip></div><p className="mt-1.5 text-[15px] text-mute">{perfil.gaps?.[c.id] ?? 'Todavía no hay facturación de esta empresa.'}</p>{mo && <div className="mt-3 border-t pt-3"><MonthLines m={mo} /></div>}<div className="mt-3 flex gap-2"><Btn icon={Plus} onClick={() => openNew('weeks', { companyId: c.id })}>Cargar semana</Btn><Btn kind="ghost" onClick={open}>Abrir</Btn></div></section>
  const l = i.last ?? i.cur!
  return <section className="card"><div className="flex items-start justify-between gap-3"><button type="button" onClick={open} className="text-left text-[18px] leading-snug font-semibold tracking-tight">{c.name}</button><Chip tone={tn}>{lab}</Chip></div>
    <div className="lg:grid lg:grid-cols-2 lg:gap-8"><div>
      <div className="mt-3 text-[14px] text-mute">{weekName(l.week)}{l.partial && ' (en curso)'}</div>
      <div className="text-[34px] leading-tight font-semibold tracking-tight">{$(l.revenue)}</div>
      {i.ofGoal !== null && <div className="my-2.5"><Bar value={i.ofGoal} label="Avance de la meta semanal" /></div>}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[14.5px]">{i.ofGoal !== null && <span>{pct(i.ofGoal)} <span className="text-mute">de la meta de {$(i.goal)}</span></span>}<Delta v={i.vsPrev} than="contra la anterior" /></div>
      {i.cur && i.last && <div className="mt-3 flex items-baseline justify-between gap-3 rounded-xl bg-soft px-3.5 py-2.5 text-[15px]"><span className="text-mute">Esta semana{i.cur.upTo && `, hasta el ${dm(i.cur.upTo)}`}</span><b className="font-semibold">{$(i.cur.revenue)}</b></div>}
      <p className="mt-3 text-[15px]">{i.reason}</p>{i.even !== null && i.last?.revenue !== undefined && i.last.revenue < i.even && <p className="mt-2 rounded-xl bg-bad/10 px-3.5 py-2.5 text-[15px] text-bad">No alcanzó para cubrir los gastos: hacen falta unos {$(i.even)} por semana.</p>}</div>
    <div className="mt-4"><Chart l={i.all.slice(-8)} goal={i.goal} f={n => $(n)} h={170} />
      <dl className="mt-3 grid grid-cols-3 gap-3 border-t pt-3">{([['Pedidos', num(i.last?.orders)], ['Por pedido', $(C0(i.last))], ['Cobrado', pct(i.paid)]] as const).map(([k, v]) => <div key={k}><dt className="text-[13.5px] text-mute">{k}</dt><dd className="text-[17px] font-semibold tracking-tight">{v}</dd></div>)}</dl>
</div></div>{mo && <div className="mt-4 border-t pt-3"><MonthLines m={mo} /></div>}</section>
}
const C0 = (w: W | null): C.Num => w?.orders ? (w.registered ?? w.revenue ?? 0) / w.orders : null

/** Ingresos, gastos fijos, gastos variables y ganancia neta de un mes. */
export function MonthLines({ m }: { m: CompanyMonth }) {
  const db = useDB(), $ = cur$(db), k = costs(m), R = ({ n, sub, v, minus, big }: { n: string; sub?: string; v: C.Num | undefined; minus?: boolean; big?: boolean }) => <div className={cx('flex items-baseline justify-between gap-3 py-1.5', big && 'mt-1 border-t pt-2.5')}><dt className={cx(big ? 'font-semibold' : 'text-[15.5px]')}>{n}{sub && <span className="block text-[13.5px] text-mute">{sub}</span>}</dt><dd className={cx('shrink-0 tabular-nums', big ? 'text-[19px] font-semibold' : 'text-[15.5px]', big && (v ?? 0) < 0 && 'text-bad')}>{v === null || v === undefined ? <span className="text-[14.5px] font-normal text-mute">Sin datos</span> : `${minus ? '− ' : ''}${$(v)}`}</dd></div>
  return <><h3 className="mb-1 text-[14px] text-mute">{cap(monthName(m.month + '-01'))}</h3><dl><R n="Ingresos" v={m.revenue} /><R n="Gastos fijos" v={k.fixed} minus /><R n="Gastos variables" sub={k.parts.length > 1 ? k.parts.map(x => `${x[0]} ${$(x[1])}`).join(', ') : k.parts[0]?.[0]} v={k.variable} minus />{k.rest !== null && <R n="Gastos sin separar" sub="No se sabe cuánto es fijo y cuánto variable" v={k.rest} minus />}{k.taxes !== null && <R n="Impuestos" v={k.taxes} minus />}<R n="Ganancia neta" sub={k.netM !== null ? `Te queda el ${pct(k.netM)} de lo que entra` : undefined} v={k.net} big /></dl></>
}
/** Recuadro para anotar ideas de la empresa y llevarlas a la práctica. */
export function Ideas({ c }: { c: Company }) {
  const [x, setX] = useState(''), l = c.chances ?? [], save = (chances: NonNullable<Company['chances']>) => patch('companies', c.id, { chances }), add1 = () => { const n = x.trim(); if (n) { save([{ id: uid(), name: n }, ...l]); setX('') } }, open = l.filter(i => !i.done), done = l.filter(i => i.done)
  return <Card title="Ideas para implementar"><form onSubmit={e => { e.preventDefault(); add1() }}><textarea className="inp" rows={2} aria-label={`Nueva idea para ${c.name}`} placeholder="Anotá una idea para esta empresa" value={x} onChange={e => setX(e.target.value)} /><Btn type="submit" kind="pri" className="mt-2 w-full sm:w-auto" disabled={!x.trim()}>Guardar idea</Btn></form>
    {l.length > 0 && <div className="mt-3 divide-y border-t">{[...open, ...done].map(i => <div key={i.id} className="py-3"><div className="flex items-start gap-3"><Check on={!!i.done} label={`Implementada: ${i.name}`} onClick={() => save(l.map(y => y.id === i.id ? { ...y, done: y.done ? undefined : today() } : y))} /><p className={cx('flex-1 whitespace-pre-wrap break-words text-[16px]', i.done && 'text-mute line-through')}>{i.name}</p><Btn kind="ghost" icon={Trash2} className="-my-2" aria-label={`Eliminar idea: ${i.name}`} onClick={() => confirm({ title: '¿Eliminar esta idea?', text: i.name, ok: 'Eliminar', danger: true, run: () => save(l.filter(y => y.id !== i.id)) })} /></div>{i.done ? <p className="pl-9 text-[13.5px] text-mute">Implementada el {fmt(i.done)}</p> : <Btn className="mt-1 ml-9" onClick={() => openNew('tasks', { name: i.name.slice(0, 120), companyId: c.id, cat: c.cat, date: today() })}>Pasar a tarea</Btn>}</div>)}</div>}</Card>
}
export function Improvements({ c }: { c: Company }) {
  const db = useDB(), l = improve(db, c, cfg()?.companyId === c.id && !cfg()?.off)
  return <Card title="Posibilidades de mejora">{l.length ? <ul className="divide-y">{l.slice(0, 5).map(x => <li key={x.text} className="py-3 first:pt-0"><p className="font-medium">{x.text}</p><p className="mt-0.5 text-[14.5px] text-mute">{x.why}</p><Btn className="mt-2" onClick={() => openNew('tasks', { name: x.task, companyId: c.id, cat: c.cat, date: today(), important: true })}>Crear tarea</Btn></li>)}</ul> : <Empty text="Con la facturación de algunas semanas o los gastos de un mes, acá aparecen las mejoras que más conviene mirar." />}{l.length > 0 && <p className="mt-2 text-[13.5px] text-mute">Surgen de comparar tus propios números.</p>}</Card>
}

/** Hasta tres decisiones, en orden de importancia. Son reglas sobre los datos, no IA. */
export function Decide() {
  const db = useDB(), $ = cur$(db), t = today(), cs = [...db.companies].sort((a, b) => a.order - b.order), pay = payments(db.links[0]), c = cfg()
  const l: { k: string; text: string; why: string; act: [string, () => void]; more?: [string, () => void] }[] = []
  for (const x of cs) { const i = companyInfo(db, x); if (i.step) { const s = i.step; l.push({ k: x.id, text: s.text, why: s.why, act: ['Crear tarea', () => openNew('tasks', { name: s.task, companyId: x.id, cat: x.cat, date: t, important: true })], more: ['Ver semanas', () => go('empresa-' + x.id)] }) } }
  if (pay.late.length) l.push({ k: 'late', text: `Confirmá ${pay.late.length === 1 ? 'un pago que figura vencido' : `${pay.late.length} pagos que figuran vencidos`}: ${$(pay.lateSum)}.`, why: `${pay.late.slice(0, 3).map(x => x.name).join(', ')}${pay.late.length > 3 ? ` y ${pay.late.length - 3} más` : ''}. Si ya los pagaste, tildalos en la planilla.`, act: ['Ver pagos', () => go('pagos')] })
  for (const x of cs) { const m = missingClose(db, x.id); if (m) l.push({ k: 'm' + x.id, text: `Falta el cierre de ${monthName(m + '-01').split(' ')[0]} de ${x.name}.`, why: 'Sin los gastos del mes no se puede saber la ganancia neta.', act: ['Cargar mes', () => openNew('cmonths', { companyId: x.id, month: m })], more: c?.sheet && c.companyId === x.id ? ['Abrir planilla', openSheet] : undefined }) }
  if (!l.length) return null
  return <Card title="Para decidir"><ol className="divide-y">{l.slice(0, 3).map(x => <li key={x.k} className="py-3 first:pt-0 last:pb-0"><p className="text-[16px] leading-snug font-medium">{x.text}</p><p className="mt-1 text-[14.5px] text-mute">{x.why}</p><div className="mt-2.5 flex gap-2"><Btn onClick={x.act[1]}>{x.act[0]}</Btn>{x.more && <Btn kind="ghost" onClick={x.more[1]}>{x.more[0]}</Btn>}</div></li>)}</ol></Card>
}
export const openSheet = () => { const s = cfg()?.sheet; if (s) window.open(`https://docs.google.com/spreadsheets/d/${encodeURIComponent(s)}/edit`, '_blank', 'noopener') }

export function PaymentsList() {
  const db = useDB(), $ = cur$(db), t = today(), p = payments(db.links[0]), has = !!db.links[0]?.due?.length
  const G = ({ n, l, sum }: { n: string; l: typeof p.late; sum: number }) => l.length ? <Card title={n} action={<b className="font-semibold">{$(sum)}</b>}><div className="divide-y">{l.map((x, i) => <Row key={i} title={x.name} sub={`${fmt(x.date)}, ${x.date < t ? `hace ${diff(x.date, t)} días` : x.date === t ? 'hoy' : `en ${diff(t, x.date)} días`}`} right={<span className="tabular-nums">{x.amount === undefined ? 'Sin monto' : $(x.amount)}</span>} />)}</div></Card> : null
  if (!has) return <Empty text="Todavía no se leyeron los vencimientos de la planilla." action={<Btn onClick={() => go('ajustes')}>Ver vinculación</Btn>} />
  return <div className="space-y-4"><G n="Figuran vencidos" l={p.late} sum={p.lateSum} /><G n="Próximos 7 días" l={p.soon} sum={p.soonSum} />{!p.late.length && !p.soon.length && <Empty text="No hay pagos vencidos ni para los próximos 7 días." />}<p className="text-[14.5px] text-mute">Los pagos se marcan en la planilla. La app solo los lee, y cada uno muestra su próxima fecha.</p>{cfg()?.sheet && <Btn onClick={openSheet}>Abrir planilla</Btn>}</div>
}

/** Pestaña «Semanas» de una empresa: lo justo para decidir. */
export function WeeksTab({ c }: { c: Company }) {
  const db = useDB(), $ = cur$(db), i: CompanyInfo = companyInfo(db, c), linked = cfg()?.companyId === c.id && !cfg()?.off, ad = linked ? [...(db.links[0]?.ads ?? [])].filter(a => a.spend !== undefined && a.month < month(today())).at(-1) : undefined
  if (!i.all.some(w => w.revenue !== undefined)) return <Empty text={perfil.gaps?.[c.id] ?? 'Cargá la facturación de una semana para empezar a ver cómo va.'} action={<Btn kind="pri" onClick={() => openNew('weeks', { companyId: c.id })}>Cargar semana</Btn>} />
  const l = i.all.slice(-12), ch = (a: C.Num, b: C.Num) => a !== null && b ? (a / b - 1) * 100 : null
  return <><Figure title="Facturación por semana" sub={i.reason} head={['Semana', 'Facturación', 'Pedidos', 'Cobrado']} rows={[]}><Chart l={l} goal={i.goal} f={n => $(n)} h={220} />{l.some(w => w.partial) && <p className="text-[13.5px] text-mute">La columna clara es una semana sin cerrar.</p>}</Figure>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label="Promedio semanal" value={$(i.avg4)} sub={<Delta v={i.trend} than="en 4 semanas" />} /><Stat label="Pedidos por semana" value={num(i.orders)} sub={<Delta v={ch(i.orders, i.orders0)} than="en 4 semanas" />} /><Stat label="Promedio por pedido" value={$(i.ticket)} sub={<Delta v={ch(i.ticket, i.ticket0)} than="en 4 semanas" />} /><Stat label="Para no perder" value={$(i.even)} sub={i.even === null ? 'Falta un mes con gastos' : 'por semana, estimado'} /></div>
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {i.sellers.length > 0 && <Card title="Quién factura"><p className="-mt-2 mb-3 text-[14px] text-mute">Promedio por semana, últimas 4</p><HBars f={n => $(n)} rows={i.sellers.map(s => ({ k: s.name, name: s.name, v: s.now, sub: s.before !== null ? `antes ${$(s.before)}` : undefined }))} /></Card>}
      {ad && <Card title="Publicidad"><p className="-mt-2 mb-1 text-[14px] text-mute">{cap(monthName(ad.month + '-01'))}</p><Row title="Inversión" right={$(ad.spend)} /><Row title="Conversaciones" right={num(ad.chats)} /><Row title="Costo por conversación" right={$(ad.chats ? ad.spend! / ad.chats : null)} /></Card>}
      <Card title="Semanas" action={<Btn icon={Plus} onClick={() => openNew('weeks', { companyId: c.id })}>Cargar</Btn>}><div className="divide-y">{[...l].reverse().filter(w => w.revenue !== undefined).map(w => <Row key={w.week} title={weekName(w.week)} sub={[w.orders !== undefined && `${num(w.orders)} pedidos`, w.collected !== undefined && w.revenue ? `cobrado ${pct(w.collected / w.revenue * 100)}` : '', w.partial ? 'sin cerrar' : '', w.src === 'manual' && 'cargada a mano'].filter(Boolean).join(', ')} right={<span className="tabular-nums">{$(w.revenue)}</span>} onClick={() => { const r = db.weeks.find(x => x.id === w.id); if (w.src === 'manual' && r) openEdit('weeks', r); else openNew('weeks', { companyId: c.id, week: w.week, revenue: w.revenue, orders: w.orders, collected: w.collected, note: 'Corrección a mano' }) }} />)}</div><p className="mt-3 text-[13.5px] text-mute">Tocá una semana para corregirla. Lo cargado a mano tiene prioridad sobre lo vinculado.</p></Card>
    </div>{linked && <p className="text-[14px] text-mute">Las semanas salen de los mails del sistema de ventas, que pueden contar menos que el cierre del mes. «Para no perder» usa los gastos y el margen del último mes cerrado.</p>}</>
}
