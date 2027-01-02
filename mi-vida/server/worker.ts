/// <reference types="@cloudflare/workers-types" />
// API de MI VIDA: cuentas, sincronización por registro (gana la última escritura) e IA opcional.
interface Env { DB: D1Database; ASSETS: Fetcher; CODIGO_REGISTRO?: string; ANTHROPIC_API_KEY?: string; ANTHROPIC_MODEL?: string }
interface Row { t: string; id: string; u: number; del?: boolean; d?: unknown }
const TABLES = new Set(['settings', 'dreams', 'goals', 'projects', 'tasks', 'events', 'habits', 'days', 'reviews', 'plans', 'companies', 'cmonths', 'processes', 'stages', 'method', 'txs', 'accounts', 'buys', 'library', 'experiences', 'wheels', 'body', 'wins', 'photos', 'weeks', 'links'])
const DAY = 864e5, PAGE = 300

class Bad extends Error { constructor(public status: number, m: string) { super(m) } }
const json = (b: unknown, status = 200, h: Record<string, string> = {}) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } })
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map(x => x.toString(16).padStart(2, '0')).join('')
const rnd = (n: number) => hex(crypto.getRandomValues(new Uint8Array(n)))
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
async function derive(pass: string, salt: string) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits'])
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100_000 }, k, 256))
}
const same = (a: string, b: string) => { let x = a.length ^ b.length; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0); return x === 0 }
const cookie = (v: string, age: number) => ({ 'set-cookie': `mv=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}` })
const token = (r: Request) => /(?:^|;\s*)mv=([a-f0-9]{64})/.exec(r.headers.get('cookie') ?? '')?.[1]

async function who(r: Request, env: Env) {
  const t = token(r); if (!t) return null
  return env.DB.prepare('SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.user WHERE s.token = ? AND s.exp > ?').bind(await sha(t), Date.now()).first<{ id: string; email: string }>()
}
async function session(env: Env, user: string) {
  const t = rnd(32)
  await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE exp < ?').bind(Date.now()), env.DB.prepare('INSERT INTO sessions VALUES (?, ?, ?)').bind(await sha(t), user, Date.now() + 90 * DAY)])
  return cookie(t, 90 * 86400)
}
async function body<X>(r: Request): Promise<X> {
  // Exigir JSON evita envíos desde formularios de otros sitios.
  if (!r.headers.get('content-type')?.startsWith('application/json')) throw new Bad(415, 'Formato inválido.')
  try { return await r.json() as X } catch { throw new Bad(400, 'Datos inválidos.') }
}
async function throttle(env: Env, k: string) {
  const a = await env.DB.prepare('SELECT n, until FROM attempts WHERE k = ?').bind(k).first<{ n: number; until: number }>()
  if (a && a.until > Date.now() && a.n >= 8) throw new Bad(429, 'Demasiados intentos. Esperá 15 minutos.')
  await env.DB.prepare('INSERT INTO attempts VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN until < ?3 THEN 1 ELSE n + 1 END, until = ?2').bind(k, Date.now() + 15 * 60e3, Date.now()).run()
}
const users = async (env: Env) => (await env.DB.prepare('SELECT COUNT(*) n FROM users').first<{ n: number }>())!.n

async function route(r: Request, env: Env, url: URL): Promise<Response> {
  const p = url.pathname.slice(5), post = r.method === 'POST', ip = r.headers.get('cf-connecting-ip') ?? 'local'
  if (p === 'salud') {
    const u = await who(r, env)
    return json({ ok: true, user: u?.email ?? null, id: u?.id ?? '', registro: !!env.CODIGO_REGISTRO || !(await users(env)), codigo: !!env.CODIGO_REGISTRO, ia: !!(env.ANTHROPIC_API_KEY && env.ANTHROPIC_MODEL) })
  }
  if (p === 'registro' && post) {
    const b = await body<{ email?: string; pass?: string; codigo?: string }>(r); await throttle(env, 'r:' + ip)
    // Sin código configurado, solo se puede crear la primera cuenta.
    if (env.CODIGO_REGISTRO ? !same(String(b.codigo ?? ''), env.CODIGO_REGISTRO) : await users(env)) throw new Bad(403, 'El registro está cerrado o el código no es correcto.')
    const email = String(b.email ?? '').trim().toLowerCase(), pass = String(b.pass ?? '')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Bad(400, 'Revisá el correo.')
    if (pass.length < 10 || pass.length > 200) throw new Bad(400, 'La contraseña tiene que tener al menos 10 caracteres.')
    const id = rnd(8), salt = rnd(16)
    try { await env.DB.prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?)').bind(id, email, salt, await derive(pass, salt), Date.now()).run() } catch { throw new Bad(409, 'No se pudo crear la cuenta con ese correo.') }
    return json({ ok: true }, 200, await session(env, id))
  }
  if (p === 'entrar' && post) {
    const b = await body<{ email?: string; pass?: string }>(r), email = String(b.email ?? '').trim().toLowerCase().slice(0, 200)
    await throttle(env, 'e:' + email); await throttle(env, 'i:' + ip)
    const u = await env.DB.prepare('SELECT id, salt, hash FROM users WHERE email = ?').bind(email).first<{ id: string; salt: string; hash: string }>()
    const h = await derive(String(b.pass ?? '').slice(0, 200), u?.salt ?? 'x')
    if (!u || !same(h, u.hash)) throw new Bad(401, 'Correo o contraseña incorrectos.')
    await env.DB.prepare('DELETE FROM attempts WHERE k IN (?, ?)').bind('e:' + email, 'i:' + ip).run()
    return json({ ok: true }, 200, await session(env, u.id))
  }
  const me = await who(r, env); if (!me) throw new Bad(401, 'Necesitás iniciar sesión.')
  if (p === 'salir' && post) { await body(r); await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(await sha(token(r)!)).run(); return json({ ok: true }, 200, cookie('', 0)) }
  if (p === 'cambios' && !post) {
    const since = Number(url.searchParams.get('desde')) || 0
    const q = await env.DB.prepare('SELECT t, id, u, del, d, seq FROM recs WHERE user = ? AND seq > ? ORDER BY seq LIMIT ?').bind(me.id, since, PAGE + 1).all<{ t: string; id: string; u: number; del: number; d: string | null; seq: number }>()
    const more = q.results.length > PAGE, l = q.results.slice(0, PAGE)
    return json({ rows: l.map(x => ({ t: x.t, id: x.id, u: x.u, del: !!x.del, d: x.d ? JSON.parse(x.d) : undefined })), seq: l.at(-1)?.seq ?? since, more })
  }
  if (p === 'cambios' && post) {
    const { rows } = await body<{ rows: Row[] }>(r)
    if (!Array.isArray(rows) || rows.length > 100) throw new Bad(400, 'Lote inválido.')
    for (const x of rows) if (!TABLES.has(x.t) || typeof x.id !== 'string' || !/^[\w-]{1,80}$/.test(x.id) || !Number.isFinite(x.u)) throw new Bad(400, 'Registro inválido.')
    if (rows.length) await env.DB.batch(rows.map(x => env.DB.prepare(
      `INSERT INTO recs (user, t, id, u, del, d, seq) VALUES (?1, ?2, ?3, ?4, ?5, ?6, (SELECT COALESCE(MAX(seq), 0) + 1 FROM recs WHERE user = ?1))
       ON CONFLICT (user, t, id) DO UPDATE SET u = excluded.u, del = excluded.del, d = excluded.d, seq = excluded.seq WHERE excluded.u >= recs.u`)
      .bind(me.id, x.t, x.id, Math.min(x.u, Date.now() + DAY), x.del ? 1 : 0, x.del ? null : JSON.stringify(x.d ?? {}))))
    return json({ ok: true })
  }
  if (p === 'ia' && post) {
    if (!env.ANTHROPIC_API_KEY || !env.ANTHROPIC_MODEL) throw new Bad(503, 'La IA no está configurada en el servidor.')
    const { messages } = await body<{ messages: { role: string; content: string }[] }>(r)
    if (!Array.isArray(messages) || !messages.length || JSON.stringify(messages).length > 200_000) throw new Bad(400, 'Consulta inválida.')
    const q = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: env.ANTHROPIC_MODEL, max_tokens: 4000, messages: messages.map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content) })) }) })
    if (!q.ok) { console.error('IA', q.status); throw new Bad(502, 'El servicio de IA no respondió. Probá de nuevo en un rato.') }
    const a = await q.json<{ content: { type: string; text?: string }[] }>()
    return json({ text: a.content.filter(c => c.type === 'text').map(c => c.text).join('\n') })
  }
  throw new Bad(404, 'No existe.')
}
export default {
  async fetch(r, env) {
    const url = new URL(r.url)
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(r)
    try { return await route(r, env, url) } catch (e) {
      if (e instanceof Bad) return json({ error: e.message }, e.status)
      console.error(e); return json({ error: 'Error del servidor.' }, 500)
    }
  },
} satisfies ExportedHandler<Env>
