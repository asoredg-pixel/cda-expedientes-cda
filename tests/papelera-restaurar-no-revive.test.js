/**
 * Restaurar no debe volver a la papelera: merge:true conserva _eliminado_en si se omite.
 * Un expediente en papelera no aparece al entregar; se puede crear de nuevo y conservar Drive.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import { Script, createContext, runInContext } from 'vm'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pap = readFileSync(resolve(root, 'js/papelera.js'), 'utf8')
const er = readFileSync(resolve(root, 'js/entrega-responsable.js'), 'utf8')
const per = readFileSync(resolve(root, 'js/persistence.js'), 'utf8')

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

describe('Papelera: restaurar y entrega', () => {
  it('restaurado con fecha vieja no sigue en papelera', () => {
    const c = createContext({})
    runInContext(extraer(pap, ['expEstaEnPapelera', 'papeleraCamposRestaurados']), c)
    expect(c.expEstaEnPapelera({ _eliminado: true, _eliminado_en: '2026-12-17T22:00:00.000Z' })).toBe(true)
    expect(c.expEstaEnPapelera({ _eliminado: false, _eliminado_en: '2026-12-17T22:00:00.000Z' })).toBe(false)
    const e = { _eliminado: true, _eliminado_en: '2026-12-17', _eliminado_por: 'NCA', _eliminado_motivo: 'x' }
    c.papeleraCamposRestaurados(e)
    expect(e._eliminado).toBe(false)
    expect(e._eliminado_en).toBe('')
    expect(c.expEstaEnPapelera(e)).toBe(false)
  })

  it('guardar un restaurado escribe la fecha vacía', () => {
    const fn = extraer(per, ['saveExpedienteDoc'])
    expect(fn).toContain("exp._eliminado===false")
    expect(fn).toContain("exp._eliminado_en=''")
    expect(extraer(pap, ['restaurarExpedientePapelera'])).toContain('papeleraCamposRestaurados')
  })

  it('entrega del responsable oculta papelera y permite crear de nuevo', () => {
    const c = createContext({
      exps: [
        { _exp: 'PAF-00195-25', _depto: 'guaviare', _eliminado: true, _eliminado_en: '2026-12-17' },
        { _exp: 'PAF-00001-26', _depto: 'guaviare' }
      ],
      deptoActivo: 'guaviare',
      getDeptoOperativo: () => 'guaviare',
      expEstaEnPapelera: e => !!(e && e._eliminado !== false && (e._eliminado || e._eliminado_en)),
      getNom: () => '',
      getTram: () => null,
      esPqrsSecretaria: () => false,
      esTramitePqrs: () => false
    })
    runInContext(extraer(er, ['buscarExpedientesEntregaResp']), c)
    expect(c.buscarExpedientesEntregaResp('PAF-00195-25', 12).map(e => e._exp)).toEqual([])
    expect(c.buscarExpedientesEntregaResp('PAF-00001-26', 12).map(e => e._exp)).toEqual(['PAF-00001-26'])
    const stub = extraer(er, ['crearStubExpedienteEntregaResp'])
    expect(stub).toContain('yaPapelera')
    expect(stub).toContain('papeleraReactivarParaAlta')
    expect(extraer(er, ['submitEntregaResponsable'])).toContain('traerExpedienteSiFalta')
  })

  it('alta sobre papelera conserva carpeta Drive y documentos', () => {
    const ya = {
      _exp: 'PAF-00195-25',
      _eliminado: true,
      _drive_folder_id: 'fold-1',
      _drive_folder_link: 'https://drive/fold-1',
      tasks: [{ id: 't1', eliminada: true, eliminadaMotivo: 'Expediente a papelera: x', soportes: [{ label: 'PR' }] }],
      historial: [{ nota: 'antes' }]
    }
    const data = { _exp: 'PAF-00195-25', tasks: [], historial: [{ nota: 'alta' }] }
    const c = createContext({ console, Promise })
    runInContext(extraer(pap, ['papeleraCamposRestaurados', 'papeleraReactivarParaAlta']), c)
    c.papeleraReactivarParaAlta(data, ya)
    expect(data._drive_folder_id).toBe('fold-1')
    expect(data.tasks).toHaveLength(1)
    expect(data.tasks[0].eliminada).toBe(false)
    expect(data.tasks[0].soportes[0].label).toBe('PR')
    expect(data._eliminado).toBe(false)
    expect(data._eliminado_en).toBe('')
    expect(data.historial.map(h => h.nota)).toEqual(['antes', 'alta'])
  })
})
