/**
 * informes-archivo-split-1mb.test.js —
 * Informes Atendida van a sistema/informes_archivo; la lista caliente no debe
 * hincharse hasta el tope de 1 MB de Firestore (Drive sí / Por revisar no).
 */

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import { Script, createContext, runInContext } from 'vm'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const per = readFileSync(resolve(root, 'js/persistence.js'), 'utf8')
const rules = readFileSync(resolve(root, 'firestore.rules'), 'utf8')
const gmail = readFileSync(resolve(root, 'js/gmail.js'), 'utf8')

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

function ctxPartir() {
  const c = createContext({
    console: { warn() {}, log() {}, error() {} },
    Object, Array, Date, String, Set, Map, JSON, Math, Number, isFinite, isNaN
  })
  runInContext(extraer(per, [
    'sanitizeActLibreForFirestore',
    'actLibreEsInformeAtendidoArchivable',
    'actLibresTopeKb',
    'actLibresTamanoKb',
    'aligerarActLibreParaFirestore',
    'partirActividadesLibresParaGuardar'
  ]), c)
  return c
}

describe('Split informes Atendida / lista caliente', () => {
  it('reglas abren sistema/informes_archivo', () => {
    expect(rules).toContain('match /sistema/informes_archivo {')
  })

  it('Atendida con informe va al archivo; Por verificar queda caliente', () => {
    const c = ctxPartir()
    const lista = [
      {
        id: 'a1', estado: 'Atendida', fechaAtendida: '2026-12-11', fechaReportada: '2026-12-11',
        informeContrato: { numero: '236', n: 3 },
        soportes: [
          { driveFileId: 'viej', version_historial: true, activo: false },
          { driveFileId: 'ok', activo: true, driveEstado: 'aprobado' }
        ]
      },
      {
        id: 'p1', estado: 'Por verificar', fechaReportada: '2026-12-17',
        informeContrato: { numero: '266-2026', n: 3 },
        soportes: [{ driveFileId: 'nuevo', activo: true }]
      },
      { id: 'l1', estado: 'En ejecución', actividad: 'Visita' }
    ]
    const out = c.partirActividadesLibresParaGuardar(lista)
    expect(out.archivoInformes.map(t => t.id)).toEqual(['a1'])
    expect(out.calientes.map(t => t.id).sort()).toEqual(['l1', 'p1'])
    expect(out.archivoInformes[0].soportes.map(s => s.driveFileId)).toEqual(['ok'])
  })

  it('pendiente de sync no se archiva aunque diga Atendida', () => {
    const c = ctxPartir()
    const t = {
      id: 'x', estado: 'Atendida', fechaAtendida: '2026-12-01',
      informeContrato: { numero: '1' }, _pending_fs_sync: true, _pending_fs_at: Date.now()
    }
    expect(c.actLibreEsInformeAtendidoArchivable(t)).toBe(false)
    expect(c.partirActividadesLibresParaGuardar([t]).calientes[0].id).toBe('x')
  })

  it('moverCamposAPartes escribe caliente + archivo', () => {
    expect(extraer(per, ['moverCamposAPartes'])).toContain('escribirActividadesLibresPartidas')
    expect(extraer(per, ['escribirActividadesLibresPartidas'])).toContain('informes_archivo')
    expect(extraer(per, ['actLibresRemotoPreferido'])).toContain('informesArchivo')
    expect(extraer(per, ['saveActividadesLibresDeptoFirestore'])).toContain('actLibreEsInformeAtendidoArchivable')
  })

  it('DELETE Drive 404 se trata como gone sin GET extra', () => {
    const fn = extraer(gmail, ['driveIntentarBorrarSilencioso'])
    expect(fn).toMatch(/res\.status\s*===\s*404/)
    expect(fn).toMatch(/if\s*\(\s*saw404\s*\)\s*return\s*'gone'/)
  })
})
