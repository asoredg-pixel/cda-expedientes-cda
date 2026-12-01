/**
 * Desde Asociar → Consultar expediente asociado, el encargado puede añadir actividad.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import { Script, createContext, runInContext } from 'vm'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const consulta = readFileSync(resolve(root, 'js/consulta.js'), 'utf8')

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

describe('Asociar → Consultar: añadir actividad', () => {
  let c

  beforeEach(() => {
    c = createContext({
      window: {},
      esModoResponsable: () => false,
      esJurisdiccional: () => false,
      esModoCiudadano: () => false,
      puedeGestionarActividadesDepto: () => true,
      esVistaActividadesDepto: () => true,
      esAdministrador: () => false
    })
    runInContext(extraer(consulta, ['reviewAsocPuedeAnadirActividad']), c)
  })

  it('encargado NCA puede añadir', () => {
    expect(c.reviewAsocPuedeAnadirActividad()).toBe(true)
  })

  it('responsable no puede añadir', () => {
    c.esModoResponsable = () => true
    expect(c.reviewAsocPuedeAnadirActividad()).toBe(false)
  })

  it('renderPreview incluye botón cuando se permite', () => {
    const src = consulta
    expect(src).toMatch(/puedeAnadirActividad|Añadir actividad/)
    expect(src).toMatch(/openAnadirActividadDesdeAsocConsulta/)
    expect(src).toMatch(/submitAnadirActividadDesdeAsocConsulta/)
    expect(src).toMatch(/Vuelve a la revisión en curso|vuelve a la revisión/)
  })

  it('preview de consulta replica menú Consulta (archivos, registro, trazabilidad)', () => {
    const src = consulta
    expect(src).toMatch(/renderConPanelDocumentosBlock/)
    expect(src).toMatch(/renderConsultaResumenExp/)
    expect(src).toMatch(/renderTaskAsocConsultaItem/)
    expect(src).toMatch(/renderInteresadoView/)
    expect(src).toMatch(/Documentos \/ archivos|con-panel-archivos/)
    // Actividades del expediente: solo renderTaskConsultaItem (sin accordion «Trazabilidad» extra)
    const fnMatch = src.match(/function renderTaskAsocConsultaItem\([\s\S]*?\n\}/)
    expect(fnMatch).toBeTruthy()
    expect(fnMatch[0]).not.toMatch(/Trazabilidad/)
    expect(fnMatch[0]).toMatch(/renderTaskConsultaItem/)
    // Documentos/archivos cerrados al abrir Consultar
    expect(src).toMatch(/renderConPanelDocumentosBlock\(e,null,false\)/)
  })
})
