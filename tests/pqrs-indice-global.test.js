/**
 * Radicar PQRSD guarda el índice (personas) aunque falle la lista de actividades libres.
 * Ese fallo no debe mostrar «PQRSD guardada, pero no se actualizó el índice global».
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import { Script, createContext, runInContext } from 'vm'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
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

const src = 'const _actLibresQuitadosIds=new Set();\n' + extraer(per, [
  'actLibreEventTs', 'actLibreEsPorCorregirMerge', 'actLibreTieneArchivoDrive', 'actLibreTieneEntrega',
  'scoreActividadLibreMerge',
  'pickMejorActLibre', 'mergeActLibresConRemotoParaGuardar', 'actLibresRemotoDoc',
  'sanitizeActLibreForFirestore', 'actLibreEsInformeAtendidoArchivable', 'actLibresTopeKb',
  'actLibresTamanoKb', 'aligerarActLibreParaFirestore', 'partirActividadesLibresParaGuardar',
  'mergeActLibresListasPorId', 'escribirActividadesLibresPartidas',
  '_fsStripUndefinedDeep', 'quitarBandejaCompartidaDelPayload',
  'actLibresRemotoPreferido', 'escribirParteSistema', 'personaFirestoreId', 'personaFirmaEstable',
  'personasMarcarFirmas', 'guardarPersonasComoDocs', 'moverCamposAPartes', 'saveGlobalFirestore'
])

function armar(opts) {
  const escritos = []
  const c = createContext({
    console,
    actividadesLibres: opts.locales || [],
    personas: [{ id: 'p1', pn_nombre: 'Ana' }],
    agendaEventos: [],
    encargadosGlobal: {},
    mantenimientoEstado: { activo: false },
    normalizeEncargadosGlobal: v => v || {},
    Object, Array, Date, String, Set, Map, JSON, Math, Number, isFinite, isNaN,
    setTimeout: () => 0,
    window: {
      _db: {},
      _firebaseAuth: { currentUser: { email: 'sec@cda.gov.co' } },
      _fsDoc: (db, col, id) => col + '/' + id,
      _fsGetDoc: opts.getDoc,
      _fsSetDoc: async (ref, payload) => {
        escritos.push({ ref, payload })
        if (opts.failIf && opts.failIf(ref, payload)) {
          const err = new Error('payload')
          err.code = 'invalid-argument'
          throw err
        }
      },
      _fsDeleteField: () => ({ _borrar: true }),
      _lastFsSaveError: null
    }
  })
  runInContext(src, c)
  return { c, escritos }
}

describe('Índice global al radicar', () => {
  it('si no se puede leer actividades libres, igual guarda personas y no toca esa lista', async () => {
    const { c, escritos } = armar({
      getDoc: async () => { throw new Error('timeout') }
    })
    const ok = await c.saveGlobalFirestore()
    expect(ok).toBe(true)
    const global = escritos.find(x => x.ref === 'sistema/global')
    expect(global).toBeTruthy()
    // Personas salen a colección / parte; no se tocan actividadesLibres si no se leyeron.
    expect(escritos.find(x => x.ref === 'personas/p1').payload.pn_nombre).toBe('Ana')
    expect(global.payload.actividadesLibres).toBeUndefined()
  })

  it('si el guardado completo falla, reintenta el índice sin actividades libres', async () => {
    const { c, escritos } = armar({
      locales: [{ id: 'inf1', estado: 'Por verificar', fechaReportada: '2026-10-22' }],
      getDoc: async () => ({
        exists: () => true,
        data: () => ({ actividadesLibres: [{ id: 'inf1', estado: 'Por verificar' }] })
      }),
      // Falla la escritura de la parte caliente (simula documento demasiado grande / invalid-argument)
      failIf: (ref, payload) => ref === 'sistema/actividades_libres'
        && Object.prototype.hasOwnProperty.call(payload, 'actividadesLibres')
    })
    const ok = await c.saveGlobalFirestore()
    expect(ok).toBe(true)
    // Split falló → no se vuelve a meter el arreglo gordo en global; personas sí se guardaron.
    const globals = escritos.filter(x => x.ref === 'sistema/global')
    expect(globals.length).toBeGreaterThanOrEqual(1)
    const last = globals[globals.length - 1].payload
    expect(escritos.find(x => x.ref === 'personas/p1').payload.pn_nombre).toBe('Ana')
    expect(last.actividadesLibres).toBeUndefined()
    expect(c.window._sstLibresPartesOk).toBe(false)
  })
})
