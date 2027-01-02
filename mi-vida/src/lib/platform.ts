import { TABLES, type T } from './types'
import { boot, ui, type Remote, type Row } from './store'
import { startLink } from './link'

// Tres entornos, un mismo código:
//  · claude   → página privada en Claude: base de datos, fotos, IA y descargas de la plataforma
//  · servidor → Worker propio (server/): cuenta con contraseña, D1 e IA por API
//  · local    → solo este navegador
/* eslint-disable @typescript-eslint/no-explicit-any */
type Claude = { use(n: string): Promise<any> }
const claude = () => (window as unknown as { claude?: Claude }).claude
export const env = { mode: 'local' as 'local' | 'claude' | 'servidor', user: '', needLogin: false, canRegister: false, needCode: false, ai: false }
export type Ask = (msgs: { role: 'user' | 'assistant'; content: string }[], onText: (t: string) => void, signal: AbortSignal) => Promise<string>
let sample: any = null, downloads: any = null

function claudeRemote(db: any, assets: any, id: string): Remote {
  const col = (t: T) => db.collection(`data/users/${id}/lists/${t}`)
  return {
    name: 'claude',
    start(onRows, onFull, onReady, onError) {
      const pend = new Set(TABLES); let told = false
      const timer = setTimeout(() => { if (!told) onReady(false) }, 12000)
      for (const t of TABLES) col(t).onSnapshot((s: any) => {
        onRows(s.docs.filter((d: any) => !d.metadata?.hasPendingWrites).map((d: any) => { const x = d.data(); return { t, id: d.id, u: x.u, d: x.d } }))
        if (s.metadata.fromCache) return
        onFull(t, new Set(s.docs.map((d: any) => d.id)))
        pend.delete(t); if (!pend.size && !told) { told = true; clearTimeout(timer); onReady(true) }
      }, (e: any) => { clearTimeout(timer); onError(e?.code === 'quota_exceeded' ? 'Se llenó el espacio de la base de datos.' : 'Se perdió la conexión con tus datos. Recargá la página.') })
    },
    async push(rows) {
      // Una escritura por documento; en grupos chicos para respetar el límite de la plataforma.
      for (let i = 0; i < rows.length; i += 6) await Promise.all(rows.slice(i, i + 6).map((r: Row) => r.del ? col(r.t).doc(r.id).delete() : col(r.t).doc(r.id).set({ u: r.u, d: r.d })))
    },
    upload: assets ? async b => '/_blob/' + (await assets.upload(b)).id : undefined,
    remove: assets ? async r => { await assets.delete(r.replace('/_blob/', '')) } : undefined,
  }
}

export class ApiError extends Error { constructor(m: string, public status: number) { super(m) } }
export async function api<X = any>(path: string, body?: unknown, signal?: AbortSignal): Promise<X> {
  const r = await fetch('/api/' + path, { method: body === undefined ? 'GET' : 'POST', headers: body === undefined ? {} : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal })
  const j = await r.json().catch(() => null) as any
  if (!r.ok || !j) throw new ApiError(j?.error ?? 'No se pudo conectar con el servidor.', r.status)
  return j
}
function serverRemote(): Remote {
  let since = 0
  return {
    name: 'servidor',
    start(onRows, _f, onReady, onError) {
      let first = true, busy = false
      const pull = async () => {
        if (busy) return; busy = true
        try {
          for (;;) { const r = await api<{ rows: Row[]; seq: number; more: boolean }>('cambios?desde=' + since); onRows(r.rows); since = r.seq; if (!r.more) break }
          first = false; onReady(true)
        } catch (e) { if ((e as ApiError).status === 401) onError('Tu sesión venció. Volvé a entrar desde Ajustes.'); else if (first || navigator.onLine === false) onReady(false) }
        busy = false
      }
      void pull(); setInterval(() => document.visibilityState === 'visible' && pull(), 30000)
      addEventListener('visibilitychange', () => document.visibilityState === 'visible' && pull()); addEventListener('online', pull)
    },
    push: async rows => { await api('cambios', { rows }) },
  }
}

export async function init() {
  const c = claude()
  if (c) {
    env.mode = 'claude'
    const [db, user, assets] = await Promise.all(['db', 'user', 'assets'].map(n => c.use(n).catch(() => null)))
    void c.use('sample').then(s => { sample = s; env.ai = !!s }).catch(() => {})
    void c.use('downloads').then(d => { downloads = d }).catch(() => {})
    const id = db && user ? await user.id() : null
    void c.use('mcp').then(m => startLink(m)).catch(() => startLink(null))
    await boot(id ? 'claude-' + id : 'claude', id ? claudeRemote(db, assets, id) : null)
    return
  }
  try {
    const h = await api<{ ok: boolean; user: string | null; id: string; registro: boolean; codigo: boolean; ia: boolean }>('salud', undefined, AbortSignal.timeout(4000))
    env.mode = 'servidor'; env.ai = h.ia; env.canRegister = h.registro; env.needCode = h.codigo
    if (!h.user) { env.needLogin = true; try { localStorage.removeItem('mv-user') } catch { /* */ }; ui.ready = true; return }
    env.user = h.user; try { localStorage.setItem('mv-user', JSON.stringify({ id: h.id, user: h.user })) } catch { /* */ }
    await boot('srv-' + h.id, serverRemote()); return
  } catch {
    // Sin conexión: si ya hubo una sesión en este dispositivo se abre su copia local.
    let last: { id: string; user: string } | null = null
    try { last = JSON.parse(localStorage.getItem('mv-user') ?? 'null') } catch { /* */ }
    if (last) { env.mode = 'servidor'; env.user = last.user; await boot('srv-' + last.id, serverRemote()); return }
  }
  await boot('local', null)
}

export const ask: Ask = async (msgs, onText, signal) => {
  if (env.mode === 'claude') {
    if (!sample) throw new Error('La IA no está disponible en esta vista.')
    try { return (await sample(msgs, { cache: false, signal, onText: (x: { text: string }) => onText(x.text) })).text } catch (e: any) {
      if (e.code === 'cancelled') throw new DOMException('', 'AbortError')
      if (['not_granted', 'sampling_disabled', 'capability_disabled', 'not_declared'].includes(e.code)) env.ai = false
      throw new Error(({ not_granted: 'No diste permiso para usar la IA. Podés seguir con las recomendaciones por reglas.', rate_limited: 'Llegaste al límite de uso por ahora. Probá más tarde.', prompt_too_large: 'Hay demasiados datos para una sola consulta.' } as Record<string, string>)[e.code] ?? 'La IA no pudo responder. Probá de nuevo.')
    }
  }
  const r = await api<{ text: string }>('ia', { messages: msgs }, signal); onText(r.text); return r.text
}

/** Devuelve true si el archivo se entregó, false si la persona lo rechazó. */
export async function saveFile(name: string, data: Blob): Promise<boolean> {
  if (env.mode === 'claude') {
    if (!downloads) throw new Error('Esta vista no permite descargar archivos. Abrí la página en claude.ai desde el navegador.')
    try { await downloads.save({ filename: name, data }); return true } catch (e: any) { if (e.code === 'declined') return false; throw new Error(e.code === 'host_unavailable' ? 'Esta app no puede guardar archivos. Abrí la página en el navegador.' : 'No se pudo guardar el archivo.') }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true
}
