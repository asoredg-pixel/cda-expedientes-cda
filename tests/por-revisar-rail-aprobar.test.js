/**
 * Por revisar (🔍): el rail debe ofrecer ✅ Aprobar cuando el badge dice
 * «✓ Entregada · X Revisar» (estado Por verificar), aunque taskPendienteVerificacion
 * sea false por flags internos.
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

describe('Rail Por revisar: botón Aprobar', () => {
  it('taskReviewCanShowDecisionRail: Por verificar muestra decisión aunque pendienteVerificacion sea false', () => {
    const c = createContext({
      window: {},
      String,
      esModoResponsable: () => false,
      esJurisdiccional: () => false,
      canDeptVerificarCierre: () => true,
      actividadCuentaComoPorCorregir: () => false,
      getExpById: () => null,
      actividadEsRevisionFinalNotif: () => false,
      pqrsEnRevisionNca: () => false,
      estadoTask: (t) => String(t.estado || ''),
      taskPendienteVerificacion: () => false,
      taskCuentaComoRevisadaEncargado: () => false
    })
    runInContext(extraer(core, ['taskReviewCanShowDecisionRail']), c)
    expect(c.taskReviewCanShowDecisionRail({ estado: 'Por verificar', id: 't1' }, 'SAN-1')).toBe(true)
    expect(c.taskReviewCanShowDecisionRail({ estado: 'En ejecución', id: 't2' }, 'SAN-1')).toBe(false)
  })

  it('visor de actividad no exige !enPorFirmar para pintar el rail de decisión', () => {
    const ver = extraer(core, ['taskReviewActividadVerRailHtml'])
    expect(ver).toMatch(/if\s*\(\s*enPorRevisarRail\s*\)\s*h\s*\+=\s*taskReviewDecisionRailHtml/)
    expect(ver).not.toMatch(/if\s*\(\s*!enPorFirmar\s*&&\s*typeof taskReviewDecisionRailHtml/)
  })
})
