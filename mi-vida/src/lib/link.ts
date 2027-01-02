import { useSyncExternalStore } from 'react'
import { getDB, put, ui } from './store'
import { perfil } from './seed'
import { add, monday, month, today } from './dates'
import type { CompanyMonth, DayBill, LinkCfg, LinkData, Rec, T, Tables, Week } from './types'
import { dateIn, readAds, readDue, readGoals, readMail, readMonths, readWeeks } from './weeks'

// Vinculación de facturación. Solo lectura: trae datos de la planilla y de los mails del sistema de ventas
// con los conectores de quien mira la página. Nunca escribe en ellos.
/* eslint-disable @typescript-eslint/no-explicit-any */
type Src = { at?: number; err?: string }
export const link = { ready: false, can: false, busy: false, sheet: {} as Src, mail: {} as Src }
const subs = new Set<() => void>(); let v = 0, mcp: any = null, again = 0
const emit = () => { v++; subs.forEach(f => f()) }
export const useLink = () => { useSyncExternalStore(f => { subs.add(f); return () => void subs.delete(f) }, () => v); return link }
export const cfg = (): LinkCfg | null => getDB().settings[0]?.link ?? perfil.link ?? null
const TABS = { months: 'Resumen', goals: 'Objetivos', ads: 'Marketing', weeks: 'Metas', due: 'Vencimientos' }
const SHEETS = 'Google Sheets', MAIL = 'Gmail'

const explain = (e: any, server: string): string => ({
  needs_reauth: `Hay que volver a conectar ${server} en claude.ai, Ajustes, Conectores.`,
  server_not_connected: `${server} no está conectado. Agregalo en claude.ai, Ajustes, Conectores.`,
  server_not_found: `${server} no está conectado. Agregalo en claude.ai, Ajustes, Conectores.`,
  selection_required: `Tenés más de una cuenta de ${server}. Tocá Actualizar y elegí cuál usar.`,
  not_in_manifest: `No diste permiso para usar ${server} en esta página.`, consent_required: `No diste permiso para usar ${server} en esta página.`, approval_required: `Falta tu permiso para leer ${server}. Tocá Actualizar y aceptalo.`,
  blocked_by_policy: `${server} no está disponible para esta página.`, server_unavailable: `${server} no respondió. Probá en unos minutos.`, rate_limited: `Demasiadas consultas a ${server}. Probá en unos minutos.`,
  tool_error: `${server} no pudo leer los datos. Revisá que el archivo exista y que tengas acceso.`, response_too_large: 'La respuesta es demasiado grande.',
} as Record<string, string>)[e?.code] ?? (e?.code ? e.code === 'held_export' && e.message ? e.message : `No se pudo leer ${server}. Probá de nuevo.` : e?.message ?? 'No se pudieron leer los datos.')

async function call(server: string, tool: string, input: object, retry = true): Promise<any> {
  try {
    const r = await mcp.callTool(server, tool, input, { cache: false }); let p = r.payload
    if (typeof p === 'string') try { p = JSON.parse(p) } catch { /* queda como texto */ }
    return p
  } catch (e: any) { if (!retry || !e?.retryable) throw e; await new Promise(f => setTimeout(f, Math.min(20000, Math.max(e.retryAfterMs ?? 0, 800 + Math.random() * 900)))); return call(server, tool, input, false) }
}
const plain = (o: object) => { const { u: _, ...r } = JSON.parse(JSON.stringify(o)); return JSON.stringify(Object.entries(r).sort()) }
/** Guarda solo lo que cambió, conservando los campos que la persona agregó. */
function save<K extends T>(t: K, l: Tables[K][]) {
  const old = new Map((getDB()[t] as Rec[]).map(r => [r.id, r])), ch = l.map(r => ({ ...old.get(r.id), ...r })).filter(r => { const o = old.get(r.id); return !o || plain(o) !== plain(r) })
  if (ch.length) put(t, ...ch as Tables[K][])
}

async function syncSheet(c: LinkCfg) {
  const tab = (k: keyof typeof TABS) => `'${(c.tabs?.[k] ?? TABS[k]).replace(/'/g, "''")}'`, errs: string[] = []
  const get = async <X,>(k: keyof typeof TABS, cells: string, f: (v: unknown[][]) => X): Promise<X | null> => {
    const r = await call(SHEETS, 'get_values', { spreadsheetId: c.sheet, range: `${tab(k)}!${cells}` })
    try { return f(Array.isArray(r?.values) ? r.values : []) } catch (e) { errs.push((e as Error).message); return null }
  }
  // La primera lectura va sola: si hace falta permiso, se pide una sola vez.
  const months = await get('months', 'A1:P80', readMonths)
  const [goals, ads, weeks, due] = await Promise.all([get('goals', 'A1:G80', readGoals), get('ads', 'A1:M80', readAds), get('weeks', 'A1:J200', readWeeks), get('due', 'A1:F80', readDue)])
  const now = month(today()), id = c.companyId
  // Solo meses terminados, y sin pisar un mes que la persona cargó a mano.
  if (months) save('cmonths', months.filter(m => m.month < now && !getDB().cmonths.some(x => x.companyId === id && x.month === m.month && x.id !== `hoja-${id}-${m.month}`)).map(m => ({ id: `hoja-${id}-${m.month}`, companyId: id, ...m }) as CompanyMonth))
  if (weeks) save('weeks', weeks.map(w => ({ id: `hoja-${id}-${w.week}`, companyId: id, src: 'planilla', ...w }) as Week))
  const d: LinkData = { ...getDB().links[0], id: 'main', at: Date.now() }; if (goals) d.goals = goals; if (ads) d.ads = ads; if (due) d.due = due
  put('links', d); if (errs.length) throw new Error(errs[0])
}

async function syncMail(c: LinkCfg) {
  const t = today(), id = c.companyId, from = c.from!.trim().toLowerCase(), wid = (w: string) => `mail-${id}-${w}`, have = (w: string) => getDB().weeks.find(x => x.id === wid(w))
  const list = async (q: string, n: number) => ((await call(MAIL, 'search_threads', { query: `from:${from} ${q}`, pageSize: n }))?.threads ?? []).flatMap((x: any) => x.messages ?? []) as { id: string; subject?: string }[]
  const wk = await list('subject:"Resumen ejecutivo semanal" newer_than:120d', 18), dy = await list(`subject:"Resumen Operativo" after:${add(monday(t), -6).replace(/-/g, '/')}`, 20)
  // Solo se abren los mails que todavía no se leyeron.
  const todo = [...wk.filter(m => { const d = dateIn(m.subject); return !d || have(monday(d))?.revenue === undefined }), ...dy.filter(m => { const d = dateIn(m.subject); if (!d) return true; const w = have(monday(d)); return w?.revenue === undefined && !w?.days?.[d] })]
  const got: NonNullable<ReturnType<typeof readMail>>[] = []; let bad = 0
  for (let i = 0; i < todo.length; i += 4) await Promise.all(todo.slice(i, i + 4).map(async m => { const r = await call(MAIL, 'get_message', { messageId: m.id }); if (!String(r?.sender ?? '').toLowerCase().includes(from)) return; const x = readMail(String(r.plaintextBody ?? '')); if (x) got.push(x); else bad++ }))
  const by = new Map<string, Week>()
  for (const { from: d, weekly, ...b } of got.sort((a, b) => +a.weekly - +b.weekly)) {
    const w = monday(d), o: Week = by.get(w) ?? have(w) ?? { id: wid(w), companyId: id, week: w, src: 'mail' }
    by.set(w, weekly ? { ...o, ...b } : { ...o, days: { ...o.days, [d]: b as DayBill } })
  }
  save('weeks', [...by.values()])
  if (bad && !got.length) throw new Error('Los mails llegaron con otro formato y no los pude leer.')
}

export async function syncNow() {
  const c = cfg(); if (!mcp || link.busy || !c || c.off || !getDB().settings[0]?.onboarded || !getDB().companies.some(x => x.id === c.companyId)) return
  link.busy = true; again = Date.now(); emit()
  const run = async (k: 'sheet' | 'mail', on: unknown, f: () => Promise<void>, server: string) => { if (!on) { link[k] = {}; return } try { await f(); link[k] = { at: Date.now() } } catch (e) { link[k] = { at: link[k].at, err: explain(e, server) } } emit() }
  await run('sheet', c.sheet, () => syncSheet(c), SHEETS); await run('mail', c.from, () => syncMail(c), MAIL)
  link.busy = false; emit()
}
export function startLink(m: any) {
  mcp = m; link.ready = true; link.can = !!m; emit(); if (!m) return
  // Espera a que los datos propios estén al día para no duplicar lo que ya se leyó en otro dispositivo.
  const go = () => { if (document.visibilityState === 'visible' && ['al día', 'local'].includes(ui.sync) && Date.now() - again > 15 * 6e4) void syncNow() }
  go(); setInterval(go, 3000)
}
