const nf = (d: number) => new Intl.NumberFormat('es-UY', { maximumFractionDigits: d })
export const num = (n: number | null | undefined, d?: number) => n === null || n === undefined ? '—' : nf(d ?? (Math.abs(n) >= 100 ? 0 : 1)).format(n)
export const money = (n: number | null | undefined, cur: string = 'UYU') => n === null || n === undefined ? '—' : `${n < 0 ? '−' : ''}${cur === 'USD' ? 'US$' : '$'}\u00a0${nf(0).format(Math.abs(n))}`
export const compact = (n: number) => Math.abs(n) >= 1e6 ? `${nf(1).format(n / 1e6)} M` : Math.abs(n) >= 1e4 ? `${nf(0).format(n / 1e3)} mil` : num(n)
export const pct = (n: number | null | undefined) => n === null || n === undefined ? '—' : `${Math.round(n)}%`
/** Valor con su unidad; "$" va adelante. */
export const val = (n: number | null | undefined, unit?: string, cur = 'UYU') => n === null || n === undefined ? '—' : unit === '$' ? money(n, cur) : `${num(n)}${unit ? (unit === '%' ? '%' : ' ' + unit) : ''}`
export const dur = (m: number) => m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h${Math.round(m % 60) ? ` ${Math.round(m % 60)}` : ''}`
