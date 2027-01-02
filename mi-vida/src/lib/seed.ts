import perfilJson from '@perfil'
import type { Cat, Company, Dream, Goal, Habit, LinkCfg, Rec, Settings, Stage, T } from './types'
import { today } from './dates'

export const perfil = perfilJson as unknown as {
  name: string; vision: string; phrase: string; method: string
  dreams: (Pick<Dream, 'id' | 'area' | 'name' | 'icon' | 'why' | 'indicators'>)[]; goals: Partial<Goal>[]
  link?: LinkCfg; rev?: number; renamed?: Record<string, string>; gaps?: Record<string, string>; companies: Partial<Company>[]; cats: Omit<Cat, 'work'>[]; stages: { letter: string; name: string }[]
}
export const DREAM_COLORS = ['#338ced', '#00a888', '#0aac23', '#9887ef', '#e76624', '#d28e05', '#e24d8b', '#3aa6c9', '#8a8f98']
export const CATS: Cat[] = [
  ...perfil.cats.map(c => ({ ...c, work: true })),
  { id: 'finanzas', name: 'Finanzas', color: '#0aac23', work: true }, { id: 'deporte', name: 'Gimnasio y deporte', color: '#e76624', work: false },
  { id: 'familia', name: 'Familia', color: '#e24d8b', work: false }, { id: 'vinculos', name: 'Amigos y pareja', color: '#eb6263', work: false },
  { id: 'aprender', name: 'Aprendizaje', color: '#d28e05', work: false }, { id: 'ocio', name: 'Ocio', color: '#3aa6c9', work: false },
  { id: 'descanso', name: 'Descanso', color: '#7c8490', work: false }, { id: 'personal', name: 'Tiempo personal', color: '#a8795b', work: false },
]
export const baseSettings = (): Settings => ({
  id: 'main', name: perfil.name, vision: perfil.vision, phrase: perfil.phrase, currency: 'UYU', rate: 40, tz: 'America/Montevideo', theme: 'auto',
  rev: perfil.rev, maxWork: 7, workStart: '09:00', workEnd: '17:00', workDays: [0, 1, 2, 3, 4], minFree: 3, cats: CATS, method: { name: perfil.method }, ...(perfil as { targets?: { habitTarget?: number; delegTarget?: number } }).targets, profitGoalId: perfil.goals.find(g => g.source === 'profit')?.id,
  morning: ['Tomar agua', 'Visualizar mis sueños (5 minutos)', 'Revisar mis tres prioridades', 'Mirar la agenda del día'],
  night: ['Registrar mis hábitos', 'Escribir el cierre del día', 'Elegir las tres prioridades de mañana', 'Dejar el celular lejos de la cama'],
})
export const baseDreams = (): Dream[] => perfil.dreams.map((d, i) => ({ ...d, color: DREAM_COLORS[i % 9], weight: 1, order: i }))
export const baseGoals = (): Goal[] => perfil.goals.map(g => ({ start: today(), due: `${today().slice(0, 4)}-12-31`, dir: 'up', source: 'manual', priority: 'media', weight: 1, state: 'activo', horizon: 'anio', ...g }) as Goal)
const H = (id: string, name: string, dreamId: string, x: Partial<Habit> = {}): Habit => ({ id, name, dreamId, freq: 'daily', start: today(), level: 'medio', order: 0, ...x })
export const baseHabits = (): Habit[] => [
  H('h1', 'Levantarme temprano', 's5', { time: '07:00', mins: 10, min: 'Levantarme 15 minutos antes de lo habitual' }),
  H('h2', 'Visualizar mis sueños', 's9', { time: '07:15', mins: 5, level: 'facil', min: 'Leer mi visión una vez' }),
  H('h3', 'Hacer ejercicio', 's5', { freq: 'week', times: 4, mins: 60, min: '10 minutos de movimiento' }),
  H('h4', 'Leer', 's9', { mins: 20, unit: 'páginas', qty: 10, level: 'facil', min: 'Una página' }),
  H('h5', 'Planificar mis tres prioridades', 's1', { time: '08:30', mins: 10, level: 'facil', min: 'Elegir una sola prioridad' }),
  H('h6', 'Trabajar en el crecimiento empresarial', 's1', { freq: 'days', days: [0, 1, 2, 3, 4], mins: 60, min: '15 minutos en una sola idea' }),
  H('h7', 'Documentar procesos', 's2', { freq: 'week', times: 2, mins: 30, min: 'Grabar un audio explicando un proceso' }),
  H('h8', 'Delegar tareas', 's2', { freq: 'days', days: [0, 1, 2, 3, 4], mins: 10, min: 'Delegar una tarea chica' }),
  H('h9', 'Aprender algo nuevo', 's9', { freq: 'week', times: 3, mins: 30, min: 'Un artículo o un video corto' }),
  H('h10', `Dedicar tiempo a ${perfil.method}`, 's4', { freq: 'week', times: 3, mins: 60, min: 'Anotar un aprendizaje' }),
  H('h11', 'Compartir tiempo con mi familia', 's7', { freq: 'week', times: 2, min: 'Una llamada' }),
  H('h12', 'Revisar mis objetivos', 's1', { freq: 'week', times: 1, mins: 20, level: 'facil', min: 'Mirar el inicio de la app' }),
  H('h13', 'Preparar el día siguiente', 's6', { time: '21:30', mins: 10, level: 'facil', min: 'Anotar la primera tarea' }),
  H('h14', 'Dormir las horas necesarias', 's5', { unit: 'horas', qty: 7.5, min: 'Acostarme 15 minutos antes' }),
].map((h, i) => ({ ...h, order: i }))
/** Registros que no se eligen en la bienvenida: empresas y etapas del método. */
export const baseRest = (): { t: T; d: Rec }[] => [
  ...perfil.companies.map((c, order) => ({ t: 'companies' as T, d: { status: 'activa', ...c, order } as Company })),
  ...perfil.stages.map((s, order) => ({ t: 'stages' as T, d: { ...s, id: 'etapa' + (order + 1), order } as Stage })),
]
/** Ideas de objetivos por sueño; los valores los pone la persona. */
export const GOAL_IDEAS: Record<string, Partial<Goal>[]> = {
  s1: [{ name: 'Dedicar más horas al trabajo estratégico', source: 'strategic', unit: 'h', dir: 'up' }, { name: 'Reducir mis horas operativas por semana', source: 'operative', unit: 'h', dir: 'down' }],
  s2: [{ name: 'Delegar la operación de mis empresas', source: 'delegation', unit: '%', dir: 'up' }, { name: 'Documentar los procesos clave', source: 'processes', unit: 'procesos', dir: 'up' }, { name: 'Que mis empresas funcionen sin mí', source: 'autonomy', unit: 'días', dir: 'up' }],
  s3: [{ name: 'Aumentar mi patrimonio', source: 'networth', unit: '$', dir: 'up' }, { name: 'Generar ingresos que no dependan de mi trabajo', source: 'passive', unit: '$', dir: 'up' }],
  s4: [{ name: 'Completar las etapas de mi método', source: 'milestones', unit: '%', dir: 'up' }],
  s5: [{ name: 'Entrenar con constancia', source: 'habit', unit: 'veces', dir: 'up', habitId: 'h3' }, { name: 'Alcanzar mi peso ideal', source: 'weight', unit: 'kg', dir: 'down' }, { name: 'Dormir bien', source: 'sleep', unit: 'h', dir: 'keep', tol: .5 }],
  s6: [{ name: 'Limitar mi jornada de trabajo', source: 'workday', unit: 'h', dir: 'keep', tol: .5 }],
  s7: [{ name: 'Dedicar tiempo de calidad a mi familia', source: 'habit', unit: 'veces', dir: 'up', habitId: 'h11' }],
  s8: [{ name: 'Vivir experiencias nuevas', source: 'lived', unit: 'experiencias', dir: 'up' }],
  s9: [{ name: 'Leer libros este año', source: 'books', unit: 'libros', dir: 'up' }],
}
