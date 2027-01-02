import type { Company, CompanyMonth, DB, DayBill, LinkData, Week } from './types'
import { add, diff, monday, month, MONTHS, today } from './dates'
import { avg, companyMonths, pnl, type Num } from './calc'
import { money, num } from './format'

// Facturación semana a semana: lectura de las fuentes vinculadas y cálculos. Lo que falta es null, nunca cero.

// ───────── Lectura ─────────
/** "$2.140.000", "$48.300,50", "41,5%" o un número. Un guion o vacío es "sin dato". */
export function amount(x: unknown): number | undefined {
  if (typeof x === 'number') return Number.isFinite(x) ? x : undefined
  let s = String(x ?? '').replace(/[^\d.,-]/g, ''); if (!/\d/.test(s)) return undefined
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '')
  const n = Number(s); return Number.isFinite(n) ? n : undefined
}
export function dateIn(x: unknown): string | undefined { const m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(x ?? '')); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : undefined }
/** "nov. 2026", "set. 2026" o "01/11/2026" → 2026-11 */
export function monthIn(x: unknown): string | undefined {
  const s = String(x ?? '').toLowerCase(), m = /([a-zé]{3})[a-z]*\.?\s+(\d{4})/.exec(s); if (!m) return dateIn(s)?.slice(0, 7)
  const i = m[1] === 'sep' ? 8 : MONTHS.findIndex(n => n.startsWith(m[1])); return i < 0 ? undefined : `${m[2]}-${String(i + 1).padStart(2, '0')}`
}
type Cells = unknown[][]
/** Busca la tabla por el nombre de su primera columna y devuelve cada fila como {encabezado: valor}. */
export function table(v: Cells, first: string): Record<string, unknown>[] | null {
  const i = v.findIndex(r => String(r[0] ?? '').trim() === first); if (i < 0) return null
  const h = v[i].map(c => String(c ?? '').trim()), out: Record<string, unknown>[] = []
  for (const r of v.slice(i + 1)) { if (!String(r[0] ?? '').trim()) break; out.push(Object.fromEntries(h.map((k, j) => [k, r[j]]))) }
  return out
}
const miss = (n: string) => new Error(`No encontré «${n}» en la planilla. Puede que haya cambiado el nombre de una columna.`)
const need = (v: Cells, first: string, ...cols: string[]) => { const t = table(v, first); if (!t) throw miss(first); for (const c of cols) if (t[0] && !(c in t[0])) throw miss(c); return t }
export const readMonths = (v: Cells) => need(v, 'Mes', 'Facturación', 'Materiales y motores', 'Total gastos').flatMap(r => {
  const m = monthIn(r.Mes), revenue = amount(r['Facturación']), direct = amount(r['Materiales y motores']), tot = amount(r['Total gastos']), fixed = amount(r['Gastos fijos']), variable = amount(r['Gastos variables']), ads = amount(r.Publicidad)
  return m && revenue !== undefined ? [{ month: m, revenue, direct, opex: tot !== undefined && direct !== undefined ? tot - direct : undefined, fixed, variable, ads }] : []
})
export const readGoals = (v: Cells): NonNullable<LinkData['goals']> => need(v, 'Mes', 'Facturación empresa', 'Ganancia neta empresa').flatMap(r => { const m = monthIn(r.Mes); return m ? [{ month: m, revenue: amount(r['Facturación empresa']), net: amount(r['Ganancia neta empresa']) }] : [] })
export const readAds = (v: Cells): NonNullable<LinkData['ads']> => need(v, 'Mes', 'Inversión Meta', 'Conversaciones de WhatsApp').flatMap(r => { const m = monthIn(r.Mes); return m ? [{ month: m, spend: amount(r['Inversión Meta']), chats: amount(r['Conversaciones de WhatsApp']) }] : [] })
export const readDue = (v: Cells): NonNullable<LinkData['due']> => need(v, 'Pago', 'Monto', 'Próximo vencimiento', 'Estado').flatMap(r => { const d = dateIn(r['Próximo vencimiento']); return d ? [{ name: String(r.Pago).slice(0, 80), amount: amount(r.Monto), date: d, asked: /venci/i.test(String(r.Estado)) }] : [] })
export const readWeeks = (v: Cells) => need(v, 'Semana del', 'Total', 'Meta').flatMap(r => {
  const d = dateIn(r['Semana del']); if (!d) return []
  const ks = Object.keys(r), who = ks.slice(1, ks.indexOf('Total')), sellers = Object.fromEntries(who.flatMap(k => { const n = amount(r[k]); return n === undefined ? [] : [[k, n]] }))
  return [{ week: monday(d), revenue: amount(r.Total), goal: amount(r.Meta), orders: amount(r.Pedidos), sellers: Object.keys(sellers).length ? sellers : undefined }]
})
const capName = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase())
/** Resumen diario o semanal que manda el sistema de ventas. Devuelve null si el mail no tiene esa forma. */
export function readMail(text: string): (DayBill & { from: string; weekly: boolean }) | null {
  const t = text.replace(/\u00a0/g, ' '), after = (l: string) => { const m = new RegExp(l + String.raw`[\s|*]*(\$?\s*-?[\d.,]+)`, 'i').exec(t); return m ? amount(m[1]) : undefined }
  const wk = /Semana del\s+(\d{1,2}\/\d{1,2}\/\d{4})/i.exec(t), day = /Resumen Operativo Diario\s+(\d{1,2}\/\d{1,2}\/\d{4})/i.exec(t), from = dateIn((wk ?? day)?.[1])
  const revenue = after('Monto procesado'); if (!from || revenue === undefined) return null
  const sellers: Record<string, number> = {}
  for (const m of t.matchAll(/\|\s*([^|\n]{1,40}?)\s*\|\s*\(\$\s*([\d.,]+)\)/g)) { const n = amount(m[2]); if (n !== undefined) sellers[capName(m[1])] = n }
  return { from, weekly: !!wk, revenue, orders: after('Pedidos registrados'), registered: after('Monto registrado'), collected: wk ? after('Recaudado') : after('Monto recaudado'), ...(Object.keys(sellers).length ? { sellers } : {}) }
}

// ───────── Cálculos ─────────
export interface W extends DayBill { week: string; goal?: number; src?: Week['src']; partial: boolean; upTo?: string; id?: string }
const sumDays = (d: Record<string, DayBill>): DayBill => {
  const l = Object.values(d), s = (k: 'revenue' | 'orders' | 'registered' | 'collected') => { const v = l.map(x => x[k]).filter((n): n is number => n !== undefined); return v.length ? v.reduce((a, b) => a + b, 0) : undefined }
  const sellers: Record<string, number> = {}; for (const x of l) for (const [k, n] of Object.entries(x.sellers ?? {})) sellers[k] = (sellers[k] ?? 0) + n
  return { revenue: s('revenue'), orders: s('orders'), registered: s('registered'), collected: s('collected'), sellers }
}
/** Una fila por semana, hasta la actual. Manual > mail > planilla; la meta sale de donde esté. */
export function weeksOf(db: DB, companyId: string, t = today()): W[] {
  const by = new Map<string, Partial<Record<Week['src'], Week>>>(), now = monday(t), c = db.companies.find(x => x.id === companyId)
  for (const w of db.weeks) if (w.companyId === companyId && w.week <= now) by.set(w.week, { ...by.get(w.week), [w.src]: w })
  return [...by].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([week, x]) => {
    const goal = x.manual?.goal ?? x.planilla?.goal ?? c?.weekTarget, closed = [x.manual, x.mail, x.planilla].find(y => y?.revenue !== undefined)
    if (closed) return { week, goal, revenue: closed.revenue, orders: closed.orders, registered: closed.registered, collected: closed.collected, sellers: closed.sellers, src: closed.src, id: closed.id, partial: week === now }
    const d = x.mail?.days; return d && Object.keys(d).length ? { week, goal, ...sumDays(d), src: 'mail' as const, partial: true, upTo: Object.keys(d).sort().at(-1) } : { week, goal, partial: week === now }
  })
}
const mean = (l: W[], f: (w: W) => number | undefined): Num => avg(l.map(f).filter((n): n is number => n !== undefined))
const chg = (a: Num, b: Num) => a === null || !b ? null : (a / b - 1) * 100
/** Promedio por pedido de un grupo de semanas: montos registrados ÷ pedidos registrados. */
export const ticket = (l: W[]): Num => { const k = l.filter(w => w.orders && (w.registered ?? w.revenue) !== undefined), n = k.reduce((a, w) => a + w.orders!, 0); return n ? k.reduce((a, w) => a + (w.registered ?? w.revenue!), 0) / n : null }

export type Health = 'bien' | 'atención' | 'bajo' | 'sin meta' | 'sin datos' | 'viejo'
export interface CompanyInfo {
  all: W[]; done: W[]; cur: W | null; last: W | null; prev: W | null; goal: Num; ofGoal: Num; vsPrev: Num
  avg4: Num; ratio4: Num; trend: Num; orders: Num; orders0: Num; ticket: Num; ticket0: Num; paid: Num; even: Num
  sellers: { name: string; now: Num; before: Num }[]; health: Health; reason: string; step: { text: string; why: string; task: string } | null
}
const P = (n: number) => `${Math.round(Math.abs(n))}%`
export function companyInfo(db: DB, c: Company, t = today()): CompanyInfo {
  const cur$ = db.settings[0]?.currency ?? 'UYU', $ = (n: Num) => money(n, cur$), all = weeksOf(db, c.id, t), done = all.filter(w => !w.partial && w.revenue !== undefined), cur = all.find(w => w.week === monday(t) && w.revenue !== undefined) ?? null
  const last = done.at(-1) ?? null, prev = last ? done.find(w => w.week === add(last.week, -7)) ?? null : null, goal = (all.at(-1)?.goal ?? c.weekTarget) ?? null
  const a = last ? done.filter(w => w.week > add(last.week, -28)) : [], b = last ? done.filter(w => w.week <= add(last.week, -28) && w.week > add(last.week, -56)) : []
  const avg4 = mean(a, w => w.revenue), ratio4 = avg4 !== null && goal ? avg4 / goal * 100 : null, trend = b.length >= 2 ? chg(avg4, mean(b, w => w.revenue)) : null
  const orders = mean(a, w => w.orders), orders0 = mean(b, w => w.orders), tk = ticket(a), tk0 = ticket(b)
  const ms = companyMonths(db, c.id).map(m => ({ m, p: pnl(m) })).filter(x => x.p.grossM && x.m.opex !== undefined).at(-1), even = ms ? (ms.m.opex! + (ms.m.taxes ?? 0)) / (ms.p.grossM! / 100) * 7 / 30.44 : null
  const names = [...new Set([...a, ...b].flatMap(w => Object.keys(w.sellers ?? {})))], sellers = names.map(name => ({ name, now: mean(a.filter(w => w.sellers), w => w.sellers![name] ?? 0), before: mean(b.filter(w => w.sellers), w => w.sellers![name] ?? 0) })).sort((x, y) => (y.now ?? 0) - (x.now ?? 0))
  const old = last ? diff(add(last.week, 6), t) > 15 : false
  const health: Health = !last ? 'sin datos' : old ? 'viejo' : ratio4 === null ? 'sin meta' : ratio4 >= 95 ? 'bien' : ratio4 >= 75 ? 'atención' : 'bajo'
  const n = a.length, lead = n === 1 ? 'La última semana facturó' : `Las últimas ${n} semanas promediaron`
  const reason = !last ? '' : old ? 'Hace más de dos semanas que no hay datos nuevos.' : `${lead} ${$(avg4)}${ratio4 !== null ? `, el ${P(ratio4)} de la meta` : ''}.${trend !== null && Math.abs(trend) >= 3 ? ` ${trend < 0 ? 'Bajó' : 'Subió'} ${P(trend)} contra las ${b.length} anteriores.` : ''}`
  let step: CompanyInfo['step'] = null
  if (last && !old && goal) {
    const dO = chg(orders, orders0), dT = chg(tk, tk0), gap = avg4 !== null && tk ? Math.ceil((goal - avg4) / tk) : null, more = gap && gap > 0 ? ` Con ese promedio, a la meta le faltan ${gap} ${gap === 1 ? 'pedido' : 'pedidos'} por semana.` : ''
    if (ratio4! >= 95) step = { text: `${c.name} va al ritmo de la meta: revisá si hay capacidad para crecer.`, why: reason, task: 'Revisar capacidad de técnicos y agenda para crecer' }
    else if (dT !== null && dT < -8 && (dO === null || dT <= dO)) step = { text: 'Subí el promedio por pedido: ofrecé un agregado en cada presupuesto.', why: `Bajó de ${$(tk0)} a ${$(tk)} en las últimas ${n} semanas.${more}`, task: 'Definir qué agregado se ofrece en cada presupuesto' }
    else if (dO !== null && dO < -8) step = { text: 'Conseguí más pedidos: hacé seguimiento de quienes escribieron y no compraron.', why: `Pasaron de ${num(orders0)} a ${num(orders)} por semana.${more}`, task: 'Hacer seguimiento de consultas que no compraron' }
    else step = { text: 'Hace falta más volumen para llegar a la meta.', why: `${reason}${more}`, task: 'Armar un plan para sumar pedidos por semana' }
  }
  return { all, done, cur, last, prev, goal, ofGoal: last?.revenue !== undefined && goal ? last.revenue / goal * 100 : null, vsPrev: chg(last?.revenue ?? null, prev?.revenue ?? null), avg4, ratio4, trend, orders, orders0, ticket: tk, ticket0: tk0, paid: last?.collected !== undefined && last.revenue ? last.collected / last.revenue * 100 : null, even, sellers, health, reason, step }
}
/** Pagos que figuran vencidos sin confirmar y los de los próximos 7 días. */
export function payments(l: LinkData | undefined, t = today()) {
  const due = [...(l?.due ?? [])].sort((a, b) => a.date < b.date ? -1 : 1), late = due.filter(x => x.date < t && x.asked), soon = due.filter(x => x.date >= t && x.date <= add(t, 7)), s = (x: typeof due) => x.reduce((a, y) => a + (y.amount ?? 0), 0)
  return { late, soon, lateSum: s(late), soonSum: s(soon) }
}
/** Mes anterior sin cierre cargado, si la empresa ya venía cargando meses. */
export const missingClose = (db: DB, id: string, t = today()) => { const ms = companyMonths(db, id), p = month(add(t.slice(0, 8) + '01', -1)); return ms.length && !ms.some(m => m.month === p && m.revenue !== undefined) ? p : null }

/** Resultado del mes en palabras simples. Lo que no está separado se informa aparte, no se reparte. */
export function costs(m: CompanyMonth) {
  const fixed = m.fixed ?? null, parts = [['Materiales', m.direct], ['Publicidad', m.ads], ['Otros', m.variable]].filter((x): x is [string, number] => x[1] !== undefined), variable = parts.length ? parts.reduce((a, x) => a + x[1], 0) : null
  const rest = m.opex === undefined ? null : m.opex - (m.fixed ?? 0) - (m.variable ?? 0) - (m.ads ?? 0)
  return { fixed, variable, parts, rest: rest !== null && rest > 1 ? rest : null, taxes: m.taxes ?? null, net: pnl(m).net, netM: pnl(m).netM }
}
/** Facturación, gastos totales y ganancia neta por mes. Un gasto que falta deja el total en null. */
export const monthly = (db: DB, id: string) => companyMonths(db, id).filter(m => m.revenue !== undefined).map(m => ({ month: m.month, revenue: m.revenue!, spend: m.direct !== undefined && m.opex !== undefined ? m.direct + m.opex + (m.taxes ?? 0) : null, net: pnl(m).net, m }))
export interface Improve { text: string; why: string; task: string }
/** Posibilidades de mejora: reglas sobre los datos de la empresa, de mayor a menor impacto. No es IA. */
export function improve(db: DB, c: Company, linked: boolean, t = today()): Improve[] {
  const $ = (n: Num) => money(n, db.settings[0]?.currency ?? 'UYU'), i = companyInfo(db, c, t), out: Improve[] = i.step ? [i.step] : []
  const fresh = i.last !== null && i.health !== 'viejo', dn = fresh ? i.sellers.filter(s => s.before && s.now !== null && s.now < s.before * .85).sort((a, b) => (b.before! - b.now!) - (a.before! - a.now!))[0] : undefined
  if (dn) out.push({ text: `Revisá con ${dn.name} qué cambió en sus ventas.`, why: `Pasó de ${$(dn.before)} a ${$(dn.now)} por semana.`, task: `Hablar con ${dn.name} sobre la baja de ventas` })
  if (fresh && i.paid !== null && i.paid < 90) out.push({ text: 'Cobrá más rápido lo que ya vendiste.', why: `De la última semana cerrada falta cobrar ${$(i.last!.revenue! - i.last!.collected!)}: se cobró el ${P(i.paid)}.`, task: 'Hacer seguimiento de cobros pendientes' })
  if (linked) {
    const ad = (db.links[0]?.ads ?? []).filter(a => a.spend && a.chats && a.month < month(t)).sort((a, b) => a.month < b.month ? -1 : 1), [x, y] = [ad.at(-2), ad.at(-1)]
    if (x && y) { const a = x.spend! / x.chats!, b = y.spend! / y.chats!; if (b > a * 1.15) out.push({ text: 'Revisá los anuncios: cada conversación sale más cara.', why: `Pasó de ${$(a)} a ${$(b)} por conversación en el último mes cerrado.`, task: 'Revisar anuncios y cortar los que no venden' }) }
  }
  const ms = companyMonths(db, c.id).filter(m => m.revenue), m = ms.at(-1), k = m && costs(m)
  if (m && k) {
    if (k.rest !== null) out.push({ text: 'Separá los gastos fijos de los variables.', why: `En el último mes hay ${$(k.rest)} sin detallar.`, task: 'Detallar gastos fijos y variables del mes' })
    if (k.netM !== null && k.netM < 20) out.push({ text: 'Mejorá el margen: queda poco de cada venta.', why: `La ganancia neta fue el ${P(k.netM)} de lo facturado.`, task: 'Revisar precios y gastos para mejorar el margen' })
    const o = ms.at(-2), f0 = o?.fixed, f1 = m.fixed; if (f0 && f1 && f1 > f0 * 1.1) out.push({ text: 'Revisá los gastos fijos: subieron.', why: `Pasaron de ${$(f0)} a ${$(f1)}.`, task: 'Revisar gastos fijos' })
  }
  return out
}
