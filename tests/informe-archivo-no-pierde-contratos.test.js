/**
 * Tras partir informes Atendida a sistema/informes_archivo, la lista caliente/depto
 * no debe borrar esos informes de memoria (si no, el siguiente se trata como Informe 1
 * y un año 0026 crea otra carpeta).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import { Script, createContext, runInContext } from 'vm'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const per = readFileSync(resolve(root, 'js/persistence.js'), 'utf8')
const er = readFileSync(resolve(root, 'js/entrega-responsable.js'), 'utf8')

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

function ctxUpsert(locales) {
  const c = createContext({
    actividadesLibres: locales,
    window: {},
    localStorage: { removeItem() {} },
    console,
    Map, Set, Date, String, Array, Object
  })
  runInContext('var _actLibresQuitadosIds=new Set();\nvar _actLibresRemotoPorDoc={};\n' + extraer(per, [
    'actLibreEventTs', 'actLibreEsPorCorregirMerge', 'scoreActividadLibreMerge',
    'actLibreTieneEntrega', 'actLibreTieneArchivoDrive', 'pickMejorActLibre',
    'actLibreEsAltaReciente', 'actLibreEsEntregaHuerfana', 'actLibreKeepLocalOnly',
    'actLibreEsInformeAtendidoArchivable', 'actLibreConservarSiListaParcial',
    'clearActividadesLibresLocalCache', 'upsertActividadesLibresFromRemote',
    'mergeActividadesLibresFromRemote'
  ]), c)
  return c
}

describe('Informes Atendida no se pierden al llegar solo la lista caliente', () => {
  it('upsert con lista caliente conserva el informe Atendida local', () => {
    const atendida = {
      id: 'inf3', estado: 'Atendida', fechaAtendida: '2026-12-11', fechaReportada: '2026-12-11',
      informeContrato: { numero: '277', n: 3, inicio: '2026-09-14', fin: '2026-12-26' },
      responsable: 'LINA BELTRAN'
    }
    const caliente = { id: 'act1', estado: 'En ejecución', actividad: 'Visita' }
    const c = ctxUpsert([atendida, caliente])
    const out = c.upsertActividadesLibresFromRemote([caliente])
    expect(out.map(t => t.id).sort()).toEqual(['act1', 'inf3'])
  })

  it('merge con lista caliente conserva el informe Atendida local', () => {
    const atendida = {
      id: 'inf3', estado: 'Atendida', fechaAtendida: '2026-12-11', fechaReportada: '2026-12-11',
      informeContrato: { numero: '277', n: 3, inicio: '2026-09-14', fin: '2026-12-26' },
      responsable: 'LINA BELTRAN'
    }
    const caliente = { id: 'act1', estado: 'En ejecución', actividad: 'Visita' }
    const c = ctxUpsert([atendida, caliente])
    const out = c.mergeActividadesLibresFromRemote([caliente])
    expect(out.map(t => t.id).sort()).toEqual(['act1', 'inf3'])
  })

  it('collect normaliza año 0026 → 2026', () => {
    const c = createContext({
      document: {
        getElementById: id => ({
          'entrega-inf-inicio': { value: '0026-09-14' },
          'entrega-inf-fin': { value: '0026-12-26' },
          'entrega-inf-numero': { value: '277' },
          'entrega-inf-n': { value: '4' },
          'entrega-inf-desde': { value: '0026-11-14' },
          'entrega-inf-hasta': { value: '0026-12-13' }
        }[id] || { value: '' })
      },
      responsableActivo: 'LINA BELTRAN'
    })
    runInContext(extraer(er, ['informeIsoAnioOk', 'collectEntregaInforme']), c)
    const inf = c.collectEntregaInforme()
    expect(inf.inicio).toBe('2026-09-14')
    expect(inf.anio).toBe('2026')
    expect(inf.desde).toBe('2026-11-14')
    expect(inf.n).toBe(4)
  })
})
