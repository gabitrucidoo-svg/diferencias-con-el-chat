import type { DB } from './types'
import * as C from './calc'
import { add, fmt, monday, month, today } from './dates'
import { money, num } from './format'
import { companyInfo, payments } from './weeks'

// Recomendaciones por reglas: cada una dice en qué datos se apoya. No usan IA.
export interface Tip { text: string; why: string; go?: string; weight: number; kind: string }
const pct = (n: number) => `${Math.round(n)}%`

export function tips(db: DB, t = today()): Tip[] {
  const s = db.settings[0], out: Tip[] = []; if (!s) return out
  const add1 = (kind: string, weight: number, text: string, why: string, go?: string) => out.push({ kind, weight, text, why, go })
  const gi = db.goals.filter(g => g.state === 'activo').map(g => ({ g, i: C.goalInfo(db, g, t) }))
  for (const { g, i } of gi) {
    const open = db.tasks.filter(x => x.goalId === g.id && x.status !== 'completada')
    const w = g.priority === 'alta' ? 12 : g.priority === 'media' ? 6 : 0
    if (i.state === 'atrasado' || i.state === 'en riesgo') add1('goal', 60 + w - (i.gap ?? -20) / 2, `Avanzá con «${g.name}»${open[0] ? `: empezá por «${open[0].name}»` : '. Definí una primera tarea concreta'}.`, i.gap !== null ? `Está en ${pct(i.pct!)} y a esta fecha se esperaba ${pct(i.expected!)}.` : g.dir === 'keep' ? `El último valor es ${num(i.cur)} ${g.unit ?? ''} y la meta es ${num(g.target ?? null)}.` : `Venció el ${fmt(g.due)}.`, `objetivo-${g.id}`)
    if (i.cur === null && g.start <= t) add1('data', 30 + w, `Cargá una primera medición de «${g.name}».`, `Sin datos no se puede calcular el avance. Se mide con: ${(C.SOURCES[g.source] ?? C.SOURCES.manual).label.toLowerCase()}.`, `objetivo-${g.id}`)
    else if (i.state === 'en camino' && !open.length && g.source === 'tasks') add1('goal', 25, `«${g.name}» no tiene próximas tareas. Agregá una.`, 'Se mide por tareas completadas y no queda ninguna pendiente.', `objetivo-${g.id}`)
  }
  for (const c of db.companies) { const i = companyInfo(db, c, t); if (i.step) add1('company', i.health === 'bajo' ? 90 : i.health === 'atención' ? 65 : 30, i.step.text, `${c.name}. ${i.step.why}`, 'empresa-' + c.id) }
  const late = db.tasks.filter(x => x.status !== 'completada' && x.due && x.due < t)
  if (late.length) add1('task', 58, `Resolvé o reprogramá ${late.length === 1 ? `«${late[0].name}»` : `${late.length} tareas vencidas`}.`, `La más antigua venció el ${fmt(late.map(x => x.due!).sort()[0])}.`, 'tareas')
  const best = db.tasks.filter(x => x.status !== 'completada' && x.status !== 'delegada' && (x.impact ?? 0) >= 4).sort((a, b) => (b.impact! - (b.effort ?? 3)) - (a.impact! - (a.effort ?? 3)))[0]
  if (best) add1('impact', 55, `Hacé «${best.name}».`, `Impacto ${best.impact} de 5 con esfuerzo ${best.effort ?? 'sin definir'}${best.effort ? ' de 5' : ''}.`, 'tareas')
  const deleg = db.tasks.filter(x => x.status !== 'completada' && x.status !== 'delegada' && (x.treat === 'delegar' || (x.urgent && !x.important)))
  if (deleg.length) add1('delegate', 45, `Delegá ${deleg.slice(0, 3).map(x => `«${x.name}»`).join(', ')}.`, deleg.length === 1 ? 'La marcaste para delegar, o es urgente pero no importante.' : `Son ${deleg.length} tareas marcadas para delegar, o urgentes pero no importantes.`, 'tareas')
  const h30 = db.habits.filter(h => !h.paused).map(h => ({ h, r: C.habitRate(h, C.habitLog(db, h.id), add(t, -29), t, t) })).filter(x => x.r.of >= 4)
  const weak = h30.filter(x => x.r.pct! < 60).sort((a, b) => a.r.pct! - b.r.pct!)[0]
  if (weak) add1('habit', 40, `Reforzá «${weak.h.name}»${weak.h.min ? `. En días complicados alcanza con: ${weak.h.min.toLowerCase()}` : ''}.`, `Cumplimiento de ${pct(weak.r.pct!)} en los últimos 30 días, sobre ${weak.r.of} registros.`, 'habitos')
  const w = C.periodStats(db, add(t, -6), t, t)
  if (w.workAvg !== null && w.workAvg > s.maxWork) add1('work', 50, `Bajá el ritmo: venís trabajando ${num(w.workAvg)} h por día.`, `Tu máximo es ${s.maxWork} h. Promedio de los días registrados en la última semana.`, 'analisis')
  for (let d = t, n = 0; n < 7; d = add(d, 1), n++) { const m = C.workMinutes(C.occurrences(db, d, d), s); if (m > s.maxWork * 60) { add1('work', 48, `Aliviá la agenda del ${fmt(d)}.`, `Tenés ${num(m / 60)} h de trabajo programadas y tu máximo es ${s.maxWork} h.`, 'agenda'); break } }
  if (w.operative !== null && w.strategic !== null && w.operative > w.strategic * 3) add1('work', 42, 'Reservá un bloque de trabajo estratégico.', `En la última semana registraste ${num(w.operative)} h operativas y ${num(w.strategic)} h estratégicas.`, 'agenda')
  const wh = [...db.wheels].sort((a, b) => a.id < b.id ? 1 : -1)[0]
  if (wh) { const l = Object.entries(wh.now).sort((a, b) => a[1] - b[1])[0], d = l && db.dreams.find(x => x.id === l[0]); if (d && l[1] <= 6) add1('area', 35, `Dedicale tiempo a «${d.area}» esta semana.`, `Es el área con menor satisfacción: ${l[1]} de 10 en ${wh.id.slice(5)}/${wh.id.slice(0, 4)}.`, 'rueda') }
  return out.sort((a, b) => b.weight - a.weight)
}

export interface Answer { text: string; tips: Tip[] }
export const QUESTIONS = ['¿Cómo van mis empresas?', '¿Qué debería hacer hoy para acercarme a mis sueños?', '¿Cuál de mis objetivos está más atrasado?', '¿Estoy trabajando demasiado?', '¿Qué hábito debería mejorar?', '¿Qué tareas puedo delegar?', '¿Cuánto me falta para alcanzar mi libertad económica?', '¿Cómo puedo avanzar con mi método?', '¿Qué área de mi vida estoy descuidando?', '¿Qué debería priorizar esta semana?']
/** Responde con reglas locales. Si faltan datos lo dice. */
export function answer(db: DB, q: string, t = today()): Answer {
  const s = db.settings[0]!, all = tips(db, t), n = q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const of = (k: string[]) => all.filter(x => k.includes(x.kind))
  if (/como va.*empresa|factur|venta/.test(n)) { const l = db.companies.map(c => ({ c, i: companyInfo(db, c, t) })), k = l.filter(x => x.i.last), no = l.filter(x => !x.i.last).map(x => x.c.name); return { text: [...k.map(x => `${x.c.name}: ${x.i.reason}`), no.length ? `Sin facturación cargada: ${no.join(', ')}.` : ''].filter(Boolean).join('\n'), tips: of(['company']) } }
  if (/trabajando demasiado|trabajo mucho|horas/.test(n)) {
    const w = C.periodStats(db, add(t, -6), t, t)
    if (w.workAvg === null) return { text: 'No tengo registros de horas de la última semana, así que no puedo saberlo. Cargalas en el cierre del día.', tips: of(['work']) }
    return { text: `${w.workAvg > s.maxWork ? 'Sí.' : 'No.'} En los últimos 7 días trabajaste en promedio ${num(w.workAvg)} h por día registrado, y tu máximo es ${s.maxWork} h.`, tips: of(['work']) }
  }
  if (/atrasad|peor objetivo/.test(n)) {
    const l = db.goals.filter(g => g.state === 'activo').map(g => ({ g, i: C.goalInfo(db, g, t) })), x = l.filter(x => x.i.gap !== null && !x.i.hit).sort((a, b) => a.i.gap! - b.i.gap!)[0]
    const nd = l.filter(x => x.i.cur === null).length, tail = nd ? ` Hay ${nd} sin mediciones que no pude comparar.` : ''
    if (!x) return { text: 'Todavía no hay objetivos con mediciones y fecha límite para comparar.' + tail, tips: of(['data']) }
    return { text: (x.i.gap! >= 0 ? `Ninguno está atrasado. El más justo es «${x.g.name}»` : `«${x.g.name}»`) + `: ${pct(x.i.pct!)} de avance frente a ${pct(x.i.expected!)} esperado.${x.i.perWeek ? ` Necesitás avanzar ${num(x.i.perWeek)} ${x.g.unit ?? ''} por semana.` : ''}` + tail, tips: of(['goal']).slice(0, 3) }
  }
  if (/habito/.test(n)) { const l = of(['habit']); return { text: l.length ? 'El que más atención necesita es este:' : 'No veo un hábito por debajo del 60%, o todavía no hay registros suficientes (mínimo 4 en 30 días).', tips: l } }
  if (/deleg/.test(n)) { const l = of(['delegate']); return { text: l.length ? 'Estas son candidatas:' : 'No hay tareas marcadas para delegar ni urgentes sin ser importantes. Clasificá tus tareas en la matriz para detectarlas.', tips: l } }
  if (/libertad economica|dinero|ganancia|falta para/.test(n)) {
    const g = db.goals.find(x => x.id === s.profitGoalId) ?? db.goals.find(x => x.source === 'profit'); if (!g) return { text: 'No definiste un objetivo económico. Creá uno medido con la ganancia neta de tus empresas.', tips: [] }
    const i = C.goalInfo(db, g, t); if (i.cur === null) return { text: `Tu meta es ${money(g.target, s.currency)}, pero no hay ningún mes con ingresos, costos y gastos cargados en Empresas. Sin eso no puedo decirte cuánto falta.`, tips: [] }
    return { text: i.hit ? `Alcanzaste la meta: ${money(i.cur, s.currency)} en el último mes cargado.` : `Te faltan ${money(i.left, s.currency)} por mes. Hoy ganás ${money(i.cur, s.currency)}, el ${pct(i.ofTarget ?? 0)} de la meta${i.eta ? `. Con la tendencia actual llegarías el ${fmt(i.eta)}` : ''}.`, tips: [] }
  }
  if (/metodo|etapa/.test(n) || n.includes(s.method.name.toLowerCase())) {
    const st = [...db.stages].sort((a, b) => a.order - b.order), nx = st.find(x => (x.pct ?? 0) < 100), ex = db.method.filter(m => m.type === 'experimento' && m.status !== 'terminado')
    if (!nx) return { text: 'Todas las etapas están completas. Documentá un caso de éxito con resultados de antes y después.', tips: [] }
    return { text: `La próxima etapa a desarrollar es «${nx.name}»${nx.pct === undefined ? ' (sin avance registrado)' : ` (${nx.pct}%)`}. ${ex.length ? `Tenés ${ex.length} ${ex.length === 1 ? 'experimento abierto' : 'experimentos abiertos'}: cerrá «${ex[0].name}» anotando el resultado.` : 'No hay experimentos abiertos: definí una hipótesis y probala en una de tus empresas piloto.'}`, tips: [] }
  }
  if (/area|descuid/.test(n)) {
    const l = of(['area']), w = C.periodStats(db, add(t, -29), t, t), no = s.cats.filter(c => !c.work && !w.time.get(c.id)).map(c => c.name)
    if (!l.length && !w.time.size) return { text: 'No hay una rueda de la vida reciente ni actividades marcadas como hechas, así que no puedo saberlo todavía.', tips: [] }
    return { text: `${w.time.size && no.length ? `En los últimos 30 días no registraste tiempo en: ${no.join(', ')}.` : ''} ${l.length ? 'Según tu rueda de la vida:' : ''}`.trim() || 'No veo un área claramente descuidada en tus registros.', tips: l }
  }
  if (/hoy|semana|prioriz|hacer/.test(n)) {
    const l = all.filter(x => x.kind !== 'data').slice(0, 3)
    return { text: l.length ? `Según tus datos, ${n.includes('semana') ? 'esta semana' : 'hoy'} lo que más mueve la aguja es:` : 'Todavía hay pocos datos para priorizar. Lo más útil ahora es cargar mediciones:', tips: l.length ? l : of(['data']).slice(0, 3) }
  }
  return { text: 'Sin IA solo puedo responder las preguntas sugeridas. Igual, esto es lo más relevante de tus datos:', tips: all.slice(0, 3) }
}

/** Resumen compacto para la IA. Solo datos registrados; el diario no se incluye salvo pedido expreso. */
export function context(db: DB, journal = false, t = today()): string {
  const s = db.settings[0]!, r = (n: C.Num) => n === null ? 'sin datos' : Math.round(n * 10) / 10
  const w = C.periodStats(db, add(t, -29), t, t), cat = (id: string) => s.cats.find(c => c.id === id)?.name ?? 'Sin categoría'
  return JSON.stringify({
    hoy: t, moneda: s.currency, vision: s.vision, maximo_horas_trabajo: s.maxWork,
    suenos: db.dreams.map(d => { const p = C.dreamProgress(db, d, t); return { nombre: d.name, area: d.area, avance_pct: r(p.pct), objetivos_con_datos: `${p.withData}/${p.total}` } }),
    objetivos: db.goals.slice(0, 60).map(g => { const i = C.goalInfo(db, g, t); return { nombre: g.name, sueno: db.dreams.find(d => d.id === g.dreamId)?.name, estado: i.state, actual: r(i.cur), meta: g.target, unidad: g.unit, direccion: g.dir, avance_pct: r(i.pct), esperado_pct: r(i.expected), vence: g.due, prioridad: g.priority } }),
    habitos_30_dias: db.habits.map(h => { const x = C.habitRate(h, C.habitLog(db, h.id), add(t, -29), t, t), k = C.streaks(h, C.habitLog(db, h.id), t); return { nombre: h.name, cumplimiento_pct: r(x.pct), sin_registrar: x.missing, racha: k.cur, pausado: !!h.paused } }),
    tareas_abiertas: db.tasks.filter(x => x.status !== 'completada').slice(0, 80).map(x => ({ nombre: x.name, estado: x.status, vence: x.due, fecha: x.date, impacto: x.impact, esfuerzo: x.effort, urgente: x.urgent, importante: x.important, categoria: x.cat && cat(x.cat) })),
    agenda_7_dias: C.occurrences(db, t, add(t, 6)).slice(0, 80).map(o => ({ fecha: o.date, nombre: o.name, minutos: o.start === null ? 'todo el día' : o.end! - o.start, categoria: o.cat && cat(o.cat) })),
    ultimos_30_dias: { horas_trabajo_promedio_dia: r(w.workAvg), horas_estrategicas: r(w.strategic), horas_operativas: r(w.operative), sueno_promedio: r(w.sleep), energia_1_a_5: r(w.energy), disfrute_1_a_5: r(w.enjoy), entrenamientos_en_agenda: w.workouts, minutos_hechos_por_categoria: Object.fromEntries([...w.time].map(([k, v]) => [cat(k), v])) },
    empresas: db.companies.map(c => { const ms = C.companyMonths(db, c.id), l = ms.filter(m => m.month <= month(t)).at(-1); return { nombre: c.name, estado: c.status, ultimo_mes: l?.month, ganancia_neta: l ? r(C.pnl(l).net) : 'sin datos', delegacion_pct: C.lastOf(ms, 'delegation') ?? 'sin datos', horas_mias_por_semana: C.lastOf(ms, 'hours') ?? 'sin datos', problemas: c.problems?.filter(p => !p.done).map(p => p.name), semanas: companyInfo(db, c, t).all.slice(-10).map(w => ({ lunes: w.week, facturacion: w.revenue, pedidos: w.orders, cobrado: w.collected, meta: w.goal, por_vendedor: w.sellers, sin_cerrar: w.partial || undefined })) } }),
    publicidad_por_mes: db.links[0]?.ads, metas_por_mes: db.links[0]?.goals, pagos_vencidos_sin_confirmar: payments(db.links[0], t).late,
    rueda_de_la_vida: [...db.wheels].sort((a, b) => a.id < b.id ? 1 : -1).slice(0, 2).map(x => ({ mes: x.id, notas: Object.fromEntries(Object.entries(x.now).map(([k, v]) => [db.dreams.find(d => d.id === k)?.area ?? k, v])) })),
    prioridades_semana: db.plans.find(p => p.type === 'semana' && p.key === monday(t))?.items?.map(i => i.name),
    ...(journal ? { diario_14_dias: db.days.filter(d => d.id > add(t, -14) && d.j).map(d => ({ fecha: d.id, ...d.j })) } : {}),
  })
}
