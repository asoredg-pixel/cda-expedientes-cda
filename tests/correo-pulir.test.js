/**
 * correo-pulir.test.js — Pulir (Gemini, off) y ABC Revisar (LanguageTool):
 * validación, HTML, aplicación de matches y enganche en formularios.
 */

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import { createContext, runInContext } from 'vm'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pulirSrc = readFileSync(resolve(root, 'js/correo-pulir.js'), 'utf8')
const core = readFileSync(resolve(root, 'js/core.js'), 'utf8')
const tf = readFileSync(resolve(root, 'js/tramite-firma.js'), 'utf8')
const fnSrc = readFileSync(resolve(root, 'functions/index.js'), 'utf8')
const indexHtml = readFileSync(resolve(root, 'index.html'), 'utf8')

function loadPulir() {
  const c = createContext({
    window: {},
    document: {
      getElementById: () => null,
      createElement: () => ({ style: {}, classList: { add() {}, remove() {} }, addEventListener() {}, appendChild() {} }),
      body: { appendChild() {} },
      addEventListener() {},
      readyState: 'complete'
    },
    escAttr: s => String(s == null ? '' : s).replace(/"/g, '&quot;'),
    notif: () => {},
    Event: function () {},
    URLSearchParams: URLSearchParams,
    fetch: async () => ({ ok: true, json: async () => ({ matches: [] }) })
  })
  c.window = c
  runInContext(pulirSrc, c)
  return c
}

describe('correo-pulir / ortografía', () => {
  it('valida vacío y tope de caracteres', () => {
    const c = loadPulir()
    expect(c.correoPulirValidarTexto('').ok).toBe(false)
    expect(c.correoOrtoValidarTexto('').ok).toBe(false)
    expect(c.correoOrtoValidarTexto('Hola mundo').ok).toBe(true)
    expect(c.correoPulirValidarTexto('x'.repeat(c.CORREO_PULIR_MAX + 1)).ok).toBe(false)
  })

  it('Pulir oculto; ABC Revisar visible junto al label', () => {
    const c = loadPulir()
    expect(c.CORREO_PULIR_UI_ACTIVO).toBe(false)
    expect(c.CORREO_ORTO_UI_ACTIVO).toBe(true)
    expect(c.htmlCorreoPulirBtn('task-rev-notif-cuerpo')).toBe('')
    const row = c.htmlCorreoPulirLabelRow('Cuerpo', 'task-rev-notif-cuerpo', 'lbl-x')
    expect(row).toContain('id="lbl-x"')
    expect(row).toContain('ABC Revisar')
    expect(row).toContain('correoOrtoAbrir(')
    expect(row).toContain('task-rev-notif-cuerpo')
    expect(row).not.toContain('🪄 Pulir')
  })

  it('aplica sugerencias LanguageTool de atrás hacia adelante', () => {
    const c = loadPulir()
    const texto = 'Hola mundoo y adios'
    const matches = [
      { offset: 5, length: 6, replacements: [{ value: 'mundo' }] },
      { offset: 14, length: 5, replacements: [{ value: 'adiós' }] }
    ]
    expect(c.correoOrtoAplicarMatches(texto, matches)).toBe('Hola mundo y adiós')
  })

  it('resalta errores en rojo en el HTML de vista previa', () => {
    const c = loadPulir()
    const html = c.correoOrtoResaltarHtml('abc xyz', [
      { offset: 0, length: 3, message: 'Error', replacements: [{ value: 'ABC' }] }
    ])
    expect(html).toContain('correo-orto-mark')
    expect(html).toContain('#fee2e2')
    expect(html).toContain('abc')
    expect(html).toContain('xyz')
  })

  it('cuerpos de correo llevan spellcheck; formularios usan el label row', () => {
    expect(core).toMatch(/<textarea spellcheck="true"[^>]*id="task-rev-notif-cuerpo"/)
    expect(core).toContain("'task-rev-notif-cuerpo'")
    expect(core).toContain("'nca-rev-cuerpo'")
    expect(tf).toContain("'tramite-notif-cuerpo'")
  })

  it('index carga correo-pulir.js y build 20261130a', () => {
    expect(indexHtml).toContain('js/correo-pulir.js?v=20261130a')
    expect(indexHtml).toContain('js/constants.js?v=20261130a')
  })

  it('Cloud Function Gemini sigue disponible para cuando haya crédito', () => {
    expect(fnSrc).toContain("defineSecret('GEMINI_API_KEY')")
    expect(fnSrc).toContain('pulirCorreoTexto')
    expect(fnSrc).toContain('gemini-2.5-flash')
  })

  it('revisar/aplicar no escriben Firestore', () => {
    expect(pulirSrc).not.toMatch(/setDoc|saveExpediente|mutateTask|updateDoc/)
    expect(pulirSrc).toContain('api.languagetool.org')
    expect(pulirSrc).toContain('correoOrtoAplicar')
  })
})
