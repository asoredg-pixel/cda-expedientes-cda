/**
 * Por firma divergente entre PCs: libres (ACT-GV) deben priorizar Firestore
 * y re-subir si el localStorage tiene firma más avanzada.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const per = readFileSync(resolve(root, 'js/persistence.js'), 'utf8')
const firma = readFileSync(resolve(root, 'js/tramite-firma.js'), 'utf8')

describe('Por firma: Firestore predomina sobre localStorage', () => {
  it('upsert no corta por pending local: usa pickMejorActLibre', () => {
    const fn = per.match(/function upsertActividadesLibresFromRemote\([\s\S]*?\nfunction /)
    expect(fn).toBeTruthy()
    expect(fn[0]).toMatch(/pickMejorActLibre\(remT,\s*t\)/)
    expect(fn[0]).not.toMatch(/_pending_fs_sync&&!remT\.eliminada&&scoreActividadLibreMerge/)
  })

  it('si local tiene firma más avanzada que remoto, marca pending para re-subir', () => {
    const fn = per.match(/function upsertActividadesLibresFromRemote\([\s\S]*?\nfunction /)
    expect(fn[0]).toMatch(/faseFlujoFirmaRank/)
    expect(fn[0]).toMatch(/rL>rR/)
    expect(fn[0]).toMatch(/_pending_fs_sync\s*=\s*true/)
  })

  it('aprobar a Por firmar espera persistActividadesLibresFirestore (no solo índice global)', () => {
    const fn = firma.match(/async function tramiteEnviarAFirmaDesdeRevision\([\s\S]*?\n\}/)
    expect(fn).toBeTruthy()
    expect(fn[0]).toMatch(/persistActividadesLibresFirestore/)
    expect(fn[0]).toMatch(/No se pudo guardar en Firebase la actividad en Por firmar/)
  })

  it('VITAL/responsable escucha marca seguimiento (Por firma sin tope 30d)', () => {
    expect(per).toMatch(/esResp&&nombre[\s\S]{0,900}campo:'seguimiento'/)
    expect(per).toMatch(/VITAL imprime\/firma/)
  })
})
