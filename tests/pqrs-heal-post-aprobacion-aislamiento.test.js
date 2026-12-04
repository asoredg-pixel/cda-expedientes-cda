/**
 * NQ260770: el heal «Aprobada · sistema» no debe cruzar actividades nuevas
 * ni re-cerrar tras Eliminar entrega (Por firmar → Por ejecutar).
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

function loadHeal() {
  const PQRS_WF = {
    SIN_RESPUESTA: 'sin_respuesta',
    PENDIENTE_REVISION: 'pendiente_revision',
    RECHAZADA: 'rechazada',
    PARA_FIRMA: 'para_firma',
    VITAL_GESTION: 'pendiente_gestion_vital',
    POR_FIRMAR: 'por_firmar',
    PENDIENTE_NOTIF: 'pendiente_notificacion',
    LISTA_ENVIO: 'lista_para_envio',
    REVISION_FINAL: 'revision_final',
    CERRADA: 'cerrada_atendida'
  }
  const c = createContext({
    window: {},
    String, Array, Object, Number, Date, Math, isFinite, parseInt,
    PQRS_WF,
    taskEsAtenderPqrs: () => true,
    estadoTask: (t) => String(t.estado || ''),
    pqrsFasePostAprobacionProyeccion: (e) => {
      const f = String((e && e._fase) || '')
      return f === PQRS_WF.POR_FIRMAR || f === PQRS_WF.PARA_FIRMA
    },
    pqrsEstaCerrada: () => false,
    getPqrsWorkflow: (e) => ({ task_id: (e && e._taskId) || '', fase: (e && e._fase) || '' })
  })
  // Inline helpers used by the function body
  runInContext(
    'function pqrsWorkflowFase(e){return String((e&&e._fase)||"sin_respuesta");}\n'
    + extraer(core, ['pqrsTaskPuedeHealPostAprobacion']),
    c
  )
  return c
}

describe('Heal post-aprobación PQRSD: aislamiento por actividad', () => {
  it('no healea una entrega nueva (otro task_id) aunque el workflow siga en Por firmar', () => {
    const c = loadHeal()
    const e = { _fase: 'por_firmar', _taskId: 'tk-old' }
    const tNew = {
      id: 'tk-new',
      estado: 'Por verificar',
      fechaReportada: '2026-12-04',
      fechaAtendida: '',
      historial: [
        { tipo: 'autoasignacion_responsable' },
        { tipo: 'reenvio_verificacion', version: 1 }
      ]
    }
    expect(c.pqrsTaskPuedeHealPostAprobacion(e, tNew)).toBe(false)
  })

  it('no healea tras Eliminar entrega (En ejecución sin reporte)', () => {
    const c = loadHeal()
    const e = { _fase: 'por_firmar', _taskId: 'tk-1' }
    const t = {
      id: 'tk-1',
      estado: 'En ejecución',
      fechaReportada: '',
      fechaAtendida: '',
      historial: [
        { tipo: 'verificacion', nota: 'Aprobada' },
        { tipo: 'eliminar_entrega', nota: 'vuelve a Por ejecutar' }
      ]
    }
    expect(c.pqrsTaskPuedeHealPostAprobacion(e, t)).toBe(false)
  })

  it('sí healea la actividad dueña del workflow atascada en Por verificar', () => {
    const c = loadHeal()
    const e = { _fase: 'por_firmar', _taskId: 'tk-1' }
    const t = {
      id: 'tk-1',
      estado: 'Por verificar',
      fechaReportada: '2026-12-03',
      fechaAtendida: '',
      _pqrs_proyeccion_atendida: false,
      historial: [{ tipo: 'reenvio_verificacion', version: 1 }]
    }
    expect(c.pqrsTaskPuedeHealPostAprobacion(e, t)).toBe(true)
  })

  it('rail Por firmar incluye Devolver para encargado', () => {
    expect(core).toMatch(/taskReviewPorFirmarRailHtml[\s\S]*?devolverTaskUnificado/)
    expect(core).toMatch(/encargadoPuedeDevolverDesdeFirma/)
  })

  it('entrega PQRSD actualiza workflow antes de marcar Por verificar', () => {
    const idxGuardar = core.indexOf('guardarPqrsRespuestaDatos(e,{fechaResp:pq.fechaResp')
    const idxEnviar = core.indexOf('if(!enviarTaskPorVerificar(expId,taskId,adj.links,cmt,requiereLink,driveArchivos||[]))return;')
    expect(idxGuardar).toBeGreaterThan(0)
    expect(idxEnviar).toBeGreaterThan(0)
    expect(idxGuardar).toBeLessThan(idxEnviar)
  })
})
