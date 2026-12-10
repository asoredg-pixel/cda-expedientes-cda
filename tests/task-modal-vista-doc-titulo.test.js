/**
 * Título al ver documento de actividad: «EXPEDIENTE · Actividad»
 * (no «Documento y observaciones · expediente»).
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

describe('taskModalVistaDocTitulo', () => {
  it('pone expediente primero y luego la actividad', () => {
    const c = createContext({
      window: {},
      String,
      getExpById: () => ({ _exp: 'PAF-00076-26' })
    })
    runInContext(extraer(core, ['taskModalVistaDocTitulo']), c)
    expect(c.taskModalVistaDocTitulo(
      { actividad: 'Resolución que aprueba', exp: 'PAF-00076-26' },
      'PAF-00076-26',
      { _exp: 'PAF-00076-26' }
    )).toBe('PAF-00076-26 · Resolución que aprueba')
  })

  it('actividad libre: usa código de la actividad', () => {
    const c = createContext({ window: {}, String, getExpById: () => null })
    runInContext(extraer(core, ['taskModalVistaDocTitulo']), c)
    expect(c.taskModalVistaDocTitulo(
      { sinExpediente: true, codigo: 'AL-12', desc: 'Concepto de seguimiento' },
      'AL-12',
      null
    )).toBe('AL-12 · Concepto de seguimiento')
  })

  it('openTaskCommentsModal (revisión) ya no usa «Documento y observaciones»', () => {
    const src = extraer(core, ['openTaskCommentsModal'])
    expect(src).toMatch(/taskModalVistaDocTitulo/)
    expect(src).not.toMatch(/Documento y observaciones/)
  })
})
