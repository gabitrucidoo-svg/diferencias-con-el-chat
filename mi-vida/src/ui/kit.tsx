import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import * as I from 'lucide-react'
import { del, getDB, photoSrc, put } from '../lib/store'
import type { Rec, T, Tables } from '../lib/types'

export const ICONS: Record<string, I.LucideIcon> = { briefcase: I.BriefcaseBusiness, building: I.Building2, coins: I.Coins, lightbulb: I.Lightbulb, dumbbell: I.Dumbbell, clock: I.Clock, heart: I.Heart, compass: I.Compass, book: I.BookOpen, star: I.Star, home: I.House, car: I.Car, plane: I.Plane, music: I.Music, leaf: I.Leaf, mountain: I.Mountain }
export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ')

// ───── Estado de la interfaz: ruta, editor abierto, avisos ─────
type Dialog = { title: string; text: string; ok: string; run: () => void; danger?: boolean }
type Toast = { id: number; text: string; undo?: () => void; bad?: boolean }
export const view = { route: location.hash.slice(1) || 'inicio', editor: null as null | { t: T; rec: Partial<Rec>; isNew: boolean; key: number }, dialog: null as Dialog | null, toasts: [] as Toast[] }
const subs = new Set<() => void>(); let v = 0, n = 0
const emit = () => { v++; subs.forEach(f => f()) }
export const useView = () => { useSyncExternalStore(f => { subs.add(f); return () => void subs.delete(f) }, () => v); return view }
export const go = (r: string) => { if (location.hash.slice(1) === r) { view.route = r; emit(); scrollTo(0, 0) } else location.hash = r }
addEventListener('hashchange', () => { view.route = location.hash.slice(1) || 'inicio'; view.editor = null; emit(); scrollTo(0, 0) })
export const openNew = <K extends T>(t: K, rec: Partial<Tables[K]> = {}) => { view.editor = { t, rec, isNew: true, key: ++n }; emit() }
export const openEdit = <K extends T>(t: K, rec: Tables[K]) => { view.editor = { t, rec, isNew: false, key: ++n }; emit() }
export const closeEditor = () => { view.editor = null; emit() }
export const confirm = (d: Dialog) => { view.dialog = d; emit() }
const closeDialog = () => { view.dialog = null; emit() }
export const toast = (text: string, o: { undo?: () => void; bad?: boolean } = {}) => { const id = ++n; view.toasts = [...view.toasts.slice(-1), { id, text, ...o }]; emit(); setTimeout(() => { view.toasts = view.toasts.filter(t => t.id !== id); emit() }, o.undo ? 6000 : 3200) }
/** Pide confirmación, elimina y ofrece deshacer. */
export function remove<K extends T>(t: K, rec: Tables[K], after?: () => void) {
  const name = (rec as { name?: string }).name
  confirm({ title: '¿Eliminar?', text: name ? `Se va a eliminar «${name}».` : 'Se va a eliminar este registro.', ok: 'Eliminar', danger: true, run: () => { del(t, rec.id); after?.(); toast('Eliminado', { undo: () => put(t, rec) }) } })
}

// ───── Piezas ─────
export function Btn({ kind = 'soft', icon: Ic, children, className, ...p }: { kind?: 'pri' | 'soft' | 'ghost' | 'bad' | 'dark'; icon?: I.LucideIcon } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...p} className={cx('inline-flex min-h-11 items-center justify-center gap-2 rounded-xl text-[15px] font-medium transition active:scale-[.98]',
    { pri: 'bg-ink text-bg', soft: 'bg-soft text-ink hover:bg-line', ghost: 'text-mute hover:bg-soft hover:text-ink', bad: 'bg-bad text-white dark:text-black', dark: 'bg-white/12 text-white hover:bg-white/20' }[kind], children ? 'px-4' : 'w-11 shrink-0', className)}>{Ic && <Ic size={18} strokeWidth={2} aria-hidden className="shrink-0" />}{children}</button>
}
export const Page = ({ title, sub, actions, back, children }: { title: string; sub?: ReactNode; actions?: ReactNode; back?: string; children: ReactNode }) => <div className="in space-y-5">
  <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
    {back && <Btn kind="ghost" icon={I.ChevronLeft} aria-label="Volver" className="-ml-3" onClick={() => go(back)} />}
    <div className="mr-auto min-w-0 flex-1 basis-48"><h1 className="text-[26px] leading-tight font-semibold tracking-tight sm:text-3xl">{title}</h1>{sub && <p className="text-[15px] text-mute">{sub}</p>}</div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </header>{children}</div>
export const Card = ({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) => <section className={cx('card', className)}>
  {(title || action) && <div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-[17px] font-semibold tracking-tight">{title}</h2>{action}</div>}{children}</section>
export const Link = ({ to, children }: { to: string; children: ReactNode }) => <button type="button" onClick={() => go(to)} className="-my-2 inline-flex min-h-9 shrink-0 items-center gap-0.5 text-[14px] text-mute hover:text-ink">{children}<I.ChevronRight size={15} /></button>
export const Empty = ({ text, action }: { text: string; action?: ReactNode }) => <div className="flex flex-col items-start gap-3 rounded-xl bg-soft/60 p-4 text-[15px] text-mute"><p>{text}</p>{action}</div>
export function Bar({ value, mark, color, label }: { value: number | null; mark?: number | null; color?: string; label?: string }) {
  return <div className="relative h-2 w-full rounded-full bg-soft" role="progressbar" aria-label={label ?? 'Avance'} aria-valuenow={value === null ? undefined : Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
    <div className="bar h-2 rounded-full" style={{ width: `${Math.min(100, value ?? 0)}%`, background: color ?? 'var(--pri)' }} />
    {mark !== null && mark !== undefined && <div title="Avance esperado a hoy" className="absolute -top-1 h-4 w-0.5 rounded bg-ink" style={{ left: `calc(${Math.min(99, mark)}% )` }} />}</div>
}
export function Ring({ value, size = 120, width = 10, children, track = 'var(--soft)', color = 'var(--pri)' }: { value: number | null; size?: number; width?: number; children?: ReactNode; track?: string; color?: string }) {
  const r = (size - width) / 2, c = 2 * Math.PI * r
  return <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
    <svg width={size} height={size} className="absolute -rotate-90" aria-hidden><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={width} />
      {!!value && <circle className="ring" cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, value) / 100)} />}</svg>
    <div className="relative text-center">{children}</div></div>
}
export function Seg<V extends string>({ value, options, onChange, label }: { value: V; options: [V, string][]; onChange: (v: V) => void; label: string }) {
  return <div role="group" aria-label={label} className="noscroll inline-flex max-w-full overflow-x-auto rounded-xl bg-soft p-1">{options.map(([k, l]) => <button key={k} type="button" aria-pressed={k === value} onClick={() => onChange(k)} className={cx('min-h-9 shrink-0 rounded-lg px-3 text-[14px] font-medium whitespace-nowrap transition', k === value ? 'bg-card text-ink shadow-sm' : 'text-mute hover:text-ink')}>{l}</button>)}</div>
}
export const Chip = ({ children, tone, color }: { children: ReactNode; tone?: 'good' | 'warn' | 'bad'; color?: string }) => <span className={cx('inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap', tone === 'good' ? 'bg-pri-soft text-pri-ink' : tone === 'warn' ? 'bg-warn/12 text-warn' : tone === 'bad' ? 'bg-bad/12 text-bad' : 'bg-soft text-mute')}>{color && <i className="size-2 rounded-full" style={{ background: color }} />}{children}</span>
export const Dot = ({ color }: { color?: string }) => <i className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: color ?? 'var(--mute)' }} />
export function Check({ on, onClick, label, color }: { on: boolean; onClick: () => void; label: string; color?: string }) {
  return <button type="button" role="checkbox" aria-checked={on} aria-label={label} onClick={e => { e.stopPropagation(); onClick() }} className="-m-2.5 grid size-11 shrink-0 place-items-center"><span className={cx('grid size-6 place-items-center rounded-full border-2 transition', on ? 'border-transparent text-white dark:text-black' : 'border-mute/50')} style={on ? { background: color ?? 'var(--pri)' } : undefined}>{on && <I.Check size={15} strokeWidth={3} />}</span></button>
}
export const Row = ({ left, title, sub, right, onClick, done }: { left?: ReactNode; title: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void; done?: boolean }) => <div className="flex min-h-12 items-center gap-3 py-2">{left}
  {onClick ? <button type="button" onClick={onClick} className="flex-1 text-left"><RowIn {...{ title, sub, done }} /></button> : <div className="flex-1"><RowIn {...{ title, sub, done }} /></div>}{right}</div>
const RowIn = ({ title, sub, done }: { title: ReactNode; sub?: ReactNode; done?: boolean }) => <><div className={cx('text-[15.5px] leading-snug break-words', done && 'text-mute line-through')}>{title}</div>{sub && <div className="text-[13.5px] text-mute">{sub}</div>}</>
export const Stat = ({ label, value, sub, bar, onClick }: { bar?: number | null; label: string; value: ReactNode; sub?: ReactNode; onClick?: () => void }) => { const C = onClick ? 'button' : 'div'; return <C onClick={onClick} className="card block w-full text-left"><div className="text-[14px] text-mute">{label}</div><div className="mt-1 text-2xl font-semibold tracking-tight">{value}</div>{bar !== undefined && <div className="my-2.5"><Bar value={bar} /></div>}{sub && <div className="mt-0.5 text-[13.5px] text-mute">{sub}</div>}</C> }
export function DreamIcon({ icon, color, size = 40 }: { icon: string; color: string; size?: number }) { const Ic = ICONS[icon] ?? I.Star; return <span className="grid shrink-0 place-items-center rounded-xl" style={{ width: size, height: size, background: `color-mix(in oklab, ${color} 20%, transparent)`, color }}><Ic size={size * .5} /></span> }
export const Img = ({ id, className, alt = '' }: { id: string; className?: string; alt?: string }) => { const s = photoSrc(id); return s ? <img src={s} alt={alt} loading="lazy" className={className} /> : <div className={cx(className, 'bg-soft')} /> }
export const Menu = ({ items }: { items: [string, () => void, boolean?][] }) => {
  const [o, set] = useState(false), ref = useRef<HTMLDivElement>(null)
  useEffect(() => { if (!o) return; const f = (e: Event) => { if (!ref.current?.contains(e.target as Node)) set(false) }; addEventListener('pointerdown', f); return () => removeEventListener('pointerdown', f) }, [o])
  return <div ref={ref} className="relative"><Btn kind="ghost" icon={I.Ellipsis} aria-label="Más opciones" aria-expanded={o} onClick={() => set(!o)} />
    {o && <div className="in absolute right-0 z-30 mt-1 w-56 rounded-xl border bg-card p-1 shadow-xl">{items.map(([l, f, bad]) => <button key={l} type="button" onClick={() => { set(false); f() }} className={cx('block min-h-11 w-full rounded-lg px-3 text-left text-[15px] hover:bg-soft', bad && 'text-bad')}>{l}</button>)}</div>}</div>
}

/** Panel modal: hoja inferior en el celular, ventana centrada en pantallas grandes. */
export function Sheet({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), close = useRef(onClose); close.current = onClose
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null, el = ref.current!
    document.body.style.overflow = 'hidden'; el.focus()
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); close.current() }
      if (e.key === 'Tab') { const f = [...el.querySelectorAll<HTMLElement>('button,input,select,textarea,a[href]')].filter(x => !(x as HTMLButtonElement).disabled && x.offsetParent); const a = f[0], z = f.at(-1); if (e.shiftKey && (document.activeElement === a || document.activeElement === el)) { e.preventDefault(); z?.focus() } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a?.focus() } }
    }
    el.addEventListener('keydown', k); return () => { el.removeEventListener('keydown', k); document.body.style.overflow = ''; prev?.focus?.() }
  }, [])
  return <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-6" onPointerDown={e => e.target === e.currentTarget && onClose()}>
    <div ref={ref} role="dialog" aria-modal aria-label={title} tabIndex={-1} className={cx('in flex max-h-[92dvh] w-full flex-col rounded-t-3xl bg-card outline-none sm:rounded-3xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-xl')}>
      <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-2"><h2 className="text-xl font-semibold tracking-tight">{title}</h2><Btn kind="ghost" icon={I.X} aria-label="Cerrar" className="-mr-2" onClick={onClose} /></div>
      <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
      {footer && <div className="flex gap-2 border-t px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))]">{footer}</div>}
    </div></div>
}
export function Overlays() {
  const { dialog: d, toasts } = useView()
  return <>{d && <Sheet title={d.title} onClose={closeDialog} footer={<><Btn className="flex-1" onClick={closeDialog}>Cancelar</Btn><Btn kind={d.danger ? 'bad' : 'pri'} className="flex-1" onClick={() => { closeDialog(); d.run() }}>{d.ok}</Btn></>}><p className="text-mute">{d.text}</p></Sheet>}
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[max(12px,env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2 px-4">{toasts.map(t => <div key={t.id} className={cx('in pointer-events-auto flex min-h-11 max-w-md items-center gap-3 rounded-xl px-4 py-2 text-[15px] shadow-xl', t.bad ? 'bg-bad text-white dark:text-black' : 'bg-ink text-bg')}>{t.text}{t.undo && <button type="button" className="min-h-9 font-semibold underline underline-offset-4" onClick={() => { t.undo!(); view.toasts = view.toasts.filter(x => x !== t); emit() }}>Deshacer</button>}</div>)}</div></>
}
export const tone = (s: string) => s === 'completado' || s === 'en camino' ? 'good' as const : s === 'en riesgo' ? 'warn' as const : s === 'atrasado' ? 'bad' as const : undefined
export const settings = () => getDB().settings[0]!
/** Campo que guarda solo: escribe al hacer una pausa y al salir. */
export function Auto({ value, onSave, area, placeholder, label, className }: { value?: string; onSave: (v: string) => void; area?: boolean; placeholder?: string; label: string; className?: string }) {
  const [x, set] = useState(value ?? ''), last = useRef(value ?? ''), t = useRef(0), cur = useRef(x), save = useRef(onSave); cur.current = x; save.current = onSave
  const flush = useRef(() => { clearTimeout(t.current); if (cur.current !== last.current) { last.current = cur.current; save.current(cur.current) } }).current
  useEffect(() => { if (value !== undefined && value !== last.current && cur.current === last.current) { last.current = value; set(value) } }, [value])
  useEffect(() => { const f = () => document.visibilityState === 'hidden' && flush(); document.addEventListener('visibilitychange', f); return () => { document.removeEventListener('visibilitychange', f); flush() } }, [])
  const p = { value: x, placeholder, 'aria-label': label, className: cx('inp', className), onBlur: flush, onChange: (e: { target: { value: string } }) => { set(e.target.value); cur.current = e.target.value; clearTimeout(t.current); t.current = window.setTimeout(flush, 900) } }
  return area ? <textarea {...p} /> : <input {...p} />
}
/** Lee un número escrito a la uruguaya: 1.000.000 o 7,5. */
export function parseNum(s: string): number | undefined {
  let x = s.trim().replace(/[\s$%]/g, ''); if (!x) return undefined
  if (x.includes(',')) x = x.replace(/\./g, '').replace(',', '.'); else if (/^-?\d{1,3}(\.\d{3})+$/.test(x)) x = x.replace(/\./g, '')
  const n = Number(x); return Number.isFinite(n) ? n : undefined
}
export function NumIn({ value, onChange, label, id, placeholder, suffix }: { value?: number; onChange: (n?: number) => void; label: string; id?: string; placeholder?: string; suffix?: string }) {
  const f = (n?: number) => n === undefined || n === null ? '' : new Intl.NumberFormat('es-UY', { maximumFractionDigits: 4 }).format(n)
  const [s, set] = useState(f(value)), foc = useRef(false)
  useEffect(() => { if (!foc.current) set(f(value)) }, [value])
  const bad = s.trim() !== '' && parseNum(s) === undefined
  return <div className="relative"><input id={id} className="inp" inputMode="decimal" aria-label={label} aria-invalid={bad} style={bad ? { borderColor: 'var(--bad)' } : undefined} placeholder={placeholder} value={s} onFocus={() => { foc.current = true }} onChange={e => { set(e.target.value); const n = parseNum(e.target.value); if (n !== undefined || !e.target.value.trim()) onChange(n) }} onBlur={() => { foc.current = false; if (!bad) set(f(parseNum(s))) }} />{suffix && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[14px] text-mute">{suffix}</span>}</div>
}
