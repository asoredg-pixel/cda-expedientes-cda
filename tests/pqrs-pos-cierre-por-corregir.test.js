/**
 * XP260156: PQRSD ya Atendida/cerrada + actividad nueva post-cierre
 * («Atender PQRSD — Resolución…») devuelta a corregir debe contar en
 * la paleta Por corregir (responsable y encargado).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import { Script, createContext, runInContext } from 'vm'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const core = readFileSync(resolve(root, 'js/core.js'), 'utf8')

function extraer(src, nombres) {
  return nombres.map(n => {
    const ini = src.search(new RegExp('^(async )?function ' + n + '\\(', 'm'))
    if (ini < 0) throw new Error('No se encontró ' + n)
    let fin = src.indexOf('\n', ini)
    while (fin > 0) {
      const code = src.slice(ini, fin)
      try { new Script(code); return code } catch (e) { /* incompleta */ }
      fin = src.indexOf('\n', fin + 1)
    }
    throw new Error('No se pudo delimitar ' + n)
  }).join('\n')
}

describe('PQRSD post-cierre en Por corregir', () => {
  it('actividad nueva sobre PQRSD cerrada cuenta en Por corregir', () => {
    const expCerrada = { _exp: 'XP260156', _tramite: 't_pqrs', _estado: 'Atendido' }
    const tPos = {
      id: 't-recurso',
      exp: 'XP260156',
      actividad: 'Atender PQRSD — Resolución resuelve recurso',
      estado: 'Por corregir',
      fechaReportada: '',
      fechaAtendida: '',
      ultimaRevisionDepto: { tipo: 'corregir', por: 'CARLOS ANDRES QUINTERO SANTOS' },
      asignados: [{ nombre: 'MARCELA CHARA', estado: 'por_corregir', fechaReportada: '', fechaAtendida: '' }],
      responsables: ['MARCELA CHARA']
    }
    const tCanon = {
      id: 't-oficio',
      exp: 'XP260156',
      actividad: 'Oficio de respuesta',
      estado: 'Atendida',
      fechaAtendida: '2026-11-17'
    }
    const c = createContext({
      window: {},
      String,
      esModoResponsable: () => false,
      responsableActivo: '',
      getExpById: () => expCerrada,
      actividadCuentaComoPorRevisar: () => false,
      taskPendienteVerificacion: () => false,
      pqrsEstaCerrada: () => true,
      taskPqrsActividadPosCierre: (t) => String(t.id) === 't-recurso',
      estadoTaskParaBandejaUsuario: (t) => String(t.estado || ''),
      estadoTask: (t) => String(t.estado || ''),
      taskUsuarioEsAsignado: () => false,
      getAsignado: () => null,
      estadoTaskRawFromAsignado: () => ''
    })
    runInContext(extraer(core, ['actividadCuentaComoPorCorregir']), c)
    expect(c.actividadCuentaComoPorCorregir(tPos)).toBe(true)
    expect(c.actividadCuentaComoPorCorregir(tCanon)).toBe(false)
  })

  it('responsable asignado ve la post-cierre en Por corregir', () => {
    const tPos = {
      id: 't-recurso',
      exp: 'XP260156',
      actividad: 'Atender PQRSD — Resolución resuelve recurso',
      estado: 'Por corregir',
      asignados: [{ nombre: 'MARCELA CHARA', estado: 'por_corregir', fechaReportada: '', fechaAtendida: '' }]
    }
    const c = createContext({
      window: {},
      String,
      esModoResponsable: () => true,
      responsableActivo: 'MARCELA CHARA',
      getExpById: () => ({ _exp: 'XP260156' }),
      actividadCuentaComoPorRevisar: () => false,
      taskPendienteVerificacion: () => false,
      pqrsEstaCerrada: () => true,
      taskPqrsActividadPosCierre: () => true,
      taskUsuarioEsAsignado: () => true,
      getAsignado: () => tPos.asignados[0],
      estadoTaskRawFromAsignado: () => 'Por corregir',
      estadoTaskParaBandejaUsuario: () => 'Por corregir',
      estadoTask: () => 'Por corregir'
    })
    runInContext(extraer(core, ['actividadCuentaComoPorCorregir']), c)
    expect(c.actividadCuentaComoPorCorregir(tPos)).toBe(true)
  })
})
