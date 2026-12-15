/**
 * Por firma → ↩ Devolver: PQRSD con proyección «Atendida» no debe bloquearse.
 * Debe seguir el mismo camino que devolver desde Por revisar (RECHAZADA + Por corregir).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const core = readFileSync(resolve(root, 'js/core.js'), 'utf8')

describe('Devolver desde Por firma con tarea Atendida (proyección PQRSD)', () => {
  it('devolverTaskUnificado no bloquea Atendida si puede devolver desde firma', () => {
    const fn = core.match(/function devolverTaskUnificado\([\s\S]*?\n\}/)
    expect(fn).toBeTruthy()
    const src = fn[0]
    expect(src).toMatch(/puedeDevFirma/)
    expect(src).toMatch(/encargadoPuedeDevolverDesdeFirma/)
    expect(src).toMatch(/tramitePuedeDevolverDesdeFirma/)
    // Gate Atendida solo si NO hay devolver desde firma
    expect(src).toMatch(/estadoTask\(t\)==='Atendida'&&!puedeDevFirma/)
    expect(src).not.toMatch(/if\s*\(\s*t&&estadoTask\(t\)==='Atendida'\)\s*\{\s*if\s*\(\s*!encargadoPuedeDevolverAtendida/)
  })

  it('encargadoPuedeDevolverDesdeFirma acepta firma/notif/proyección y usa expId del modal', () => {
    const fn = core.match(/function encargadoPuedeDevolverDesdeFirma\([\s\S]*?\n\}/)
    expect(fn).toBeTruthy()
    const src = fn[0]
    expect(src).toMatch(/function encargadoPuedeDevolverDesdeFirma\(t,\s*expId\)/)
    expect(src).toMatch(/pqrsEnParaFirma/)
    expect(src).toMatch(/pqrsEnPorFirmar/)
    expect(src).toMatch(/_pqrs_proyeccion_atendida/)
    expect(src).toMatch(/pqrsEnFaseNotificacion/)
    expect(src).toMatch(/Oficio de respuesta/)
    expect(src).toMatch(/_taskModalCtx/)
    expect(src).not.toMatch(/estadoTask\(/)
    // Ya no bloquea solo por estar en Por notificar
    expect(src).not.toMatch(/if\s*\([^)]*pqrsEnFaseNotificacion[^)]*\)\s*return false/)
  })

  it('bypass Atendida también con flag de proyección y PQRSD por nombre', () => {
    const src = core.match(/function devolverTaskUnificado\([\s\S]*?\nfunction devolverNotificacionRevisionFinal/)
    expect(src).toBeTruthy()
    expect(src[0]).toMatch(/_pqrs_proyeccion_atendida\s*\|\|\s*t\._firma_proyeccion_atendida/)
    expect(src[0]).toMatch(/esPqrsGate/)
    expect(src[0]).toMatch(/encargadoPuedeDevolverDesdeFirma\(t,\s*expId\)/)
  })

  it('rail de revisión incluye ↩ cuando puede devolver desde firma', () => {
    expect(core).toMatch(/puedeDevFirmaVer[\s\S]{0,280}devolverTaskUnificado/)
    const toolbar = core.indexOf('function taskActividadToolbarReviewRailHtml')
    const devolverInToolbar = core.indexOf("devolverTaskUnificado", toolbar)
    expect(toolbar).toBeGreaterThan(-1)
    expect(devolverInToolbar).toBeGreaterThan(toolbar)
    expect(devolverInToolbar - toolbar).toBeLessThan(5000)
  })
})
