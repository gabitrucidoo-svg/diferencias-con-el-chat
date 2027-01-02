import { describe, expect, it } from 'vitest'
import { emptyDB, type Company, type DB, type Settings, type Week } from '../src/lib/types'
import { amount, companyInfo, missingClose, monthIn, monthly, payments, readDue, readMail, readMonths, readWeeks, weeksOf } from '../src/lib/weeks'

// Todos los valores son inventados.
const S = { id: 'main', currency: 'UYU' } as unknown as Settings, c = { id: 'a', name: 'Empresa A', status: 'activa', order: 0 } as Company
const db = (x: Partial<DB> = {}): DB => ({ ...emptyDB(), settings: [S], companies: [c], ...x }), T = '2027-03-04' // jueves; lunes 01/03
const w = (week: string, revenue: number | undefined, x: Partial<Week> = {}): Week => ({ id: `${x.src ?? 'mail'}-a-${week}`, companyId: 'a', week, src: 'mail', revenue, ...x })

describe('lectura', () => {
  it('montos y meses a la uruguaya', () => {
    expect(amount('$2.140.000')).toBe(2140000); expect(amount('$48.300,50')).toBe(48300.5); expect(amount('-')).toBeUndefined(); expect(amount('')).toBeUndefined(); expect(amount('41,5%')).toBe(41.5); expect(amount(0)).toBe(0)
    expect(monthIn('set. 2026')).toBe('2026-09'); expect(monthIn('sep. 2026')).toBe('2026-09'); expect(monthIn('ene. 2027')).toBe('2027-01'); expect(monthIn('x')).toBeUndefined()
  })
  it('tablas por encabezado, aunque cambien de lugar', () => {
    const v = [['Título'], [], ['Mes', 'Facturación', 'Materiales y motores', 'Total gastos'], ['nov. 2026', '$100.000', '$20.000', '$70.000'], ['dic. 2026', '-', '-', '-'], [], ['Nota']]
    expect(readMonths(v)).toEqual([{ month: '2026-11', revenue: 100000, direct: 20000, opex: 50000 }]); expect(() => readMonths([['Otra']])).toThrow(/Mes/)
    expect(readWeeks([['Semana del', 'Ana', 'Beto', 'Total', 'Meta', 'Cumplimiento', 'Pedidos'], ['01/02/2027', '$10.000', '$5.000', '$15.000', '$20.000', '75%', '4'], ['08/02/2027', '', '', '', '$20.000']])).toEqual([{ week: '2027-02-01', revenue: 15000, goal: 20000, orders: 4, sellers: { Ana: 10000, Beto: 5000 } }, { week: '2027-02-08', revenue: undefined, goal: 20000, orders: undefined, sellers: undefined }])
    const due = readDue([['Pago', 'Monto', 'Día que vence', 'Próximo vencimiento', 'Estado'], ['Luz', '$1.000', '1', '01/03/2027', 'Ya venció: ¿pagado?'], ['Agua', '$500', '', '', 'PONER DÍA'], ['Local', '$900', '9', '09/03/2027', 'Faltan 5 días']])
    const p = payments({ id: 'main', due }, T); expect([p.late.length, p.lateSum, p.soon.length, p.soonSum]).toEqual([1, 1000, 1, 900])
  })
  it('mails semanal y diario', () => {
    const m = '| # Resumen Ejecutivo Semanal Semana del 01/02/2027 al 07/02/2027 |\n\nPedidos registrados\n12\nMonto registrado\n$48.300,00\n\nPedidos procesados\n10\nMonto procesado\n$45.000,00\n\nRecaudado\n$30.200,00\nÍndice de cobranza\n67,1%\n| 🥇 | beto | ($25.000,00) |\n| 🥈 | ana | ($20.000,00) |'
    expect(readMail(m)).toEqual({ from: '2027-02-01', weekly: true, revenue: 45000, orders: 12, registered: 48300, collected: 30200, sellers: { Beto: 25000, Ana: 20000 } })
    expect(readMail('# Resumen Operativo Diario 02/02/2027 Hola\nPedidos registrados\n7\nMonto registrado\n$9.400,00\nMonto procesado\n$8.200,00\nRecaudado (Pedidos)\n3\nMonto recaudado\n$8.200,00')).toMatchObject({ from: '2027-02-02', weekly: false, revenue: 8200, orders: 7, collected: 8200 })
    expect(readMail('Promoción $ 500')).toBeNull()
  })
})
describe('semanas', () => {
  const pl = (week: string, revenue: number | undefined, goal = 100) => w(week, revenue, { src: 'planilla', goal })
  it('manual gana a mail y mail a planilla; la meta se conserva', () => {
    expect(weeksOf(db({ weeks: [pl('2027-02-22', 10), w('2027-02-22', 20)] }), 'a', T)[0]).toMatchObject({ revenue: 20, goal: 100, src: 'mail' })
    expect(weeksOf(db({ weeks: [pl('2027-02-22', 10), w('2027-02-22', 20), w('2027-02-22', 30, { src: 'manual' })] }), 'a', T)[0]).toMatchObject({ revenue: 30, goal: 100 })
  })
  it('la semana en curso suma los días y no entra en los promedios', () => {
    const i = companyInfo(db({ weeks: [w('2027-02-22', 80), pl('2027-03-01', undefined), pl('2027-03-08', undefined), w('2027-03-01', undefined, { days: { '2027-03-01': { revenue: 10, orders: 1 }, '2027-03-02': { revenue: 15, orders: 2 } } })] }), c, T)
    expect(i.cur).toMatchObject({ revenue: 25, orders: 3, partial: true, upTo: '2027-03-02' }); expect(i.last!.revenue).toBe(80); expect(i.avg4).toBe(80); expect(i.goal).toBe(100); expect(i.health).toBe('atención')
  })
  it('sin datos no es cero', () => { const i = companyInfo(db({ weeks: [pl('2027-02-22', undefined)] }), c, T); expect([i.health, i.avg4, i.last, i.step]).toEqual(['sin datos', null, null, null]) })
  it('detecta qué palanca cayó', () => {
    const l = ['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25', '2027-02-01', '2027-02-08', '2027-02-15', '2027-02-22'], mk = (f: (i: number) => [number, number]) => db({ weeks: l.map((d, i) => { const [r, o] = f(i); return w(d, r, { orders: o, goal: 1000 }) }), companies: [{ ...c, weekTarget: 1000 }] })
    const t = companyInfo(mk(i => i < 4 ? [1000, 10] : [500, 10]), c2, T); expect(t.health).toBe('bajo'); expect(t.trend).toBe(-50); expect(t.step!.text).toMatch(/promedio por pedido/); expect(t.step!.why).toMatch(/10 pedidos/)
    expect(companyInfo(mk(i => i < 4 ? [1000, 10] : [500, 5]), c2, T).step!.text).toMatch(/más pedidos/)
    expect(companyInfo(mk(() => [1000, 10]), c2, T).health).toBe('bien')
  })
  const c2 = { ...c, weekTarget: 1000 }
  it('gastos del mes: suma todo, y si falta algo no inventa', () => { const m = { id: 'm', companyId: 'a', month: '2027-01', revenue: 1000, direct: 200, opex: 400, taxes: 50 }; expect(monthly(db({ cmonths: [m, { ...m, id: 'n', month: '2027-02', opex: undefined }] }), 'a').map(x => [x.spend, x.net])).toEqual([[650, 350], [null, null]]) })
  it('equilibrio, datos viejos y cierre que falta', () => {
    const m = { id: 'm', companyId: 'a', month: '2027-01', revenue: 1000, direct: 200, opex: 400 }
    const i = companyInfo(db({ cmonths: [m], weeks: [w('2027-01-04', 50)] }), c, T); expect(i.even).toBeCloseTo(400 / .8 * 7 / 30.44); expect(i.health).toBe('viejo')
    expect(missingClose(db({ cmonths: [m] }), 'a', T)).toBe('2027-02'); expect(missingClose(db(), 'a', T)).toBeNull()
  })
})
