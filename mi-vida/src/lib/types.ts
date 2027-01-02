// Modelo de datos. Cadena central:
// Sueño → Objetivo → Proyecto → Hito → Tarea → Hábito → Agenda → Medición → Resultado.
export interface Rec { id: string; u?: number }

export interface Cat { id: string; name: string; color: string; work: boolean }
export interface Settings extends Rec {
  name: string; vision: string; phrase: string; photo?: string[]
  currency: 'UYU' | 'USD'; rate: number; tz: string; theme: 'auto' | 'light' | 'dark'
  maxWork: number; workStart: string; workEnd: string; workDays: number[]; minFree: number
  cats: Cat[]; morning: string[]; night: string[]
  method: { name: string }
  link?: LinkCfg; rev?: number; profitGoalId?: string; habitTarget?: number; delegTarget?: number; onboarded?: boolean; reminders?: boolean
}
export interface Dream extends Rec {
  name: string; area: string; icon: string; color: string; why?: string; life?: string
  visual?: string; phrases?: string; due?: string; weight: number; order: number; photos?: string[]; indicators?: string[]
}
export interface Measure { id: string; date: string; value: number; note?: string }
export interface Milestone { id: string; name: string; date?: string; done?: string }
export type Dir = 'up' | 'down' | 'keep'
export interface Goal extends Rec {
  name: string; desc?: string; dreamId?: string; parentId?: string; horizon?: string; why?: string
  start: string; due?: string; v0?: number; target?: number; tol?: number; unit?: string
  dir: Dir; source: string; companyId?: string; habitId?: string
  priority: 'alta' | 'media' | 'baja'; weight: number; state: 'activo' | 'pausado' | 'logrado'
  measures?: Measure[]; milestones?: Milestone[]; evidence?: string; photos?: string[]; closedAt?: string
}
export interface Project extends Rec {
  name: string; desc?: string; dreamId?: string; goalId?: string; companyId?: string; owner?: string
  start?: string; due?: string; budget?: number; status: 'activo' | 'pausado' | 'terminado'; milestones?: Milestone[]
}
export type TaskStatus = 'pendiente' | 'planificada' | 'proceso' | 'delegada' | 'espera' | 'completada'
export interface Task extends Rec {
  name: string; notes?: string; status: TaskStatus; dreamId?: string; goalId?: string; projectId?: string; companyId?: string
  cat?: string; date?: string; time?: string; est?: number; real?: number; due?: string
  urgent?: boolean; important?: boolean; impact?: number; effort?: number
  treat?: 'hacer' | 'delegar' | 'automatizar' | 'eliminar'; owner?: string; deps?: string[]
  focus?: string; doneAt?: string; qty?: number
}
export interface Ev extends Rec {
  name: string; kind: string; cat?: string; date: string; endDate?: string; allDay?: boolean; start?: string; end?: string
  freq?: 'daily' | 'weekly' | 'monthly' | 'yearly'; every?: number; days?: number[]; until?: string; skip?: string[]
  place?: string; notes?: string; remind?: number; protect?: boolean; workKind?: 'estrategico' | 'operativo'
  dreamId?: string; goalId?: string; projectId?: string; habitId?: string; done?: Record<string, number>
}
export type HState = 'done' | 'partial' | 'no' | 'rest' | 'na'
export interface Habit extends Rec {
  name: string; desc?: string; dreamId?: string; goalId?: string; freq: 'daily' | 'days' | 'week' | 'month'
  days?: number[]; times?: number; time?: string; mins?: number; start: string; remind?: boolean
  level?: 'facil' | 'medio' | 'dificil'; min?: string; why?: string; unit?: string; qty?: number
  paused?: boolean; pauses?: { from: string; to?: string }[]; order: number
}
export interface Day extends Rec { // id = YYYY-MM-DD
  habits?: Record<string, { s: HState; q?: number }>
  strategic?: number; operative?: number; free?: number; recovered?: number
  sleep?: number; sleepQ?: number; energy?: number; enjoy?: number
  morning?: string[]; night?: string[]
  j?: Record<string, string>; closed?: boolean
}
export interface Review extends Rec { // id = tipo-período
  type: PeriodType; key: string; a: Record<string, string>; stats?: Record<string, number | null>; closed?: string
}
export type PeriodType = 'cinco' | 'anio' | 'trimestre' | 'mes' | 'semana'
export interface Plan extends Rec { type: PeriodType; key: string; focus?: string; items?: { id: string; name: string; done?: string; goalId?: string }[] }
export interface Company extends Rec {
  name: string; vision?: string; aims?: string; status: 'activa' | 'proyecto' | 'pausada'; cat?: string
  team?: { id: string; name: string; role?: string }[]; problems?: { id: string; name: string; done?: string }[]
  chances?: { id: string; name: string; done?: string }[]; kpis?: { id: string; name: string; value?: number; target?: number; unit?: string }[]
  pilot?: boolean; target?: number; weekTarget?: number; order: number
}
export interface CompanyMonth extends Rec {
  companyId: string; month: string; revenue?: number; direct?: number; opex?: number; taxes?: number
  fixed?: number; variable?: number; ads?: number // detalle de opex: fijos, variables y publicidad
  cashIn?: number; cashOut?: number; equity?: number; delegation?: number; hours?: number; autoDays?: number; note?: string
}
/** Qué se vincula y a qué empresa. Los identificadores viven en el perfil privado o en la base, nunca en el código. */
export interface LinkCfg { companyId: string; sheet?: string; sheetName?: string; from?: string; mailName?: string; tabs?: Partial<Record<'months' | 'goals' | 'ads' | 'weeks' | 'due', string>>; off?: boolean }
export interface DayBill { revenue?: number; orders?: number; registered?: number; collected?: number; sellers?: Record<string, number> }
/** Facturación de una semana. src: manual gana sobre mail, y mail sobre planilla. */
export interface Week extends Rec, DayBill { companyId: string; week: string; goal?: number; src: 'manual' | 'mail' | 'planilla'; days?: Record<string, DayBill>; note?: string }
export interface LinkData extends Rec { // id = main
  at?: number; goals?: { month: string; revenue?: number; net?: number }[]
  ads?: { month: string; spend?: number; chats?: number }[]; due?: { name: string; amount?: number; date: string; asked: boolean }[]
}
export interface Process extends Rec {
  name: string; companyId?: string; stage?: string; owner?: string; steps?: string
  documented?: boolean; automated?: boolean; delegated?: boolean; improvedAt?: string; docAt?: string
}
export interface Stage extends Rec { letter: string; name: string; desc?: string; pct?: number; order: number }
export interface Method extends Rec { // experimentos, problemas, casos, clientes… del método propio
  type: string; name: string; stage?: string; companyId?: string; status?: string; date?: string
  hypothesis?: string; problem?: string; solution?: string; before?: string; after?: string; learn?: string
  amount?: number; cur?: 'UYU' | 'USD'; notes?: string
}
export interface Tx extends Rec { kind: 'ingreso' | 'gasto' | 'ahorro' | 'inversion'; name: string; amount: number; cur: 'UYU' | 'USD'; date: string; group?: string; companyId?: string; passive?: boolean }
export interface Account extends Rec { name: string; type: string; balances?: Measure[]; cur: 'UYU' | 'USD' }
export interface Buy extends Rec { name: string; price?: number; saved?: number; cur: 'UYU' | 'USD'; due?: string; dreamId?: string; photos?: string[]; notes?: string; done?: string }
export interface Lib extends Rec { type: string; name: string; author?: string; status?: string; date?: string; finished?: string; hours?: number; rating?: number; notes?: string; applied?: string; dreamId?: string; companyId?: string }
export interface Exp extends Rec { name: string; type?: string; who?: string; date?: string; budget?: number; cur: 'UYU' | 'USD'; status: 'pendiente' | 'planificada' | 'vivida'; photos?: string[]; memory?: string; rating?: number; dreamId?: string }
export interface Wheel extends Rec { now: Record<string, number>; ideal?: Record<string, number>; note?: string } // id = YYYY-MM
export interface Body extends Rec { date: string; weight?: number; waist?: number; chest?: number; arm?: number; photos?: string[]; note?: string }
export interface Win extends Rec { name: string; date: string; note?: string; dreamId?: string }
export interface Photo extends Rec { data: string }

export interface Tables {
  settings: Settings; dreams: Dream; goals: Goal; projects: Project; tasks: Task; events: Ev; habits: Habit; days: Day
  reviews: Review; plans: Plan; companies: Company; cmonths: CompanyMonth; processes: Process; stages: Stage; method: Method
  txs: Tx; accounts: Account; buys: Buy; library: Lib; experiences: Exp; wheels: Wheel; body: Body; wins: Win; photos: Photo; weeks: Week; links: LinkData
}
export type T = keyof Tables
export const TABLES: T[] = ['settings', 'dreams', 'goals', 'projects', 'tasks', 'events', 'habits', 'days', 'reviews', 'plans', 'companies', 'cmonths', 'processes', 'stages', 'method', 'txs', 'accounts', 'buys', 'library', 'experiences', 'wheels', 'body', 'wins', 'photos', 'weeks', 'links']
export type DB = { [K in T]: Tables[K][] }
export const emptyDB = (): DB => Object.fromEntries(TABLES.map(t => [t, []])) as unknown as DB
