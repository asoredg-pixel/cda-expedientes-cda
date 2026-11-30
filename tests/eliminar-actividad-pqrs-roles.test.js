/**
 * Eliminar actividad PQRSD:
 * - Creada por responsable → encargado NCA y ese responsable.
 * - Creada por Secretaría → Secretaría y administrador.
 */
import { describe, it, expect, beforeEach } from 'vitest'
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

describe('Eliminar actividad PQRSD por rol', () => {
  let c
  const exp = { _exp: 'WZ260574', _tramite: 'PQRSD', _secretaria: true }
  const taskSec = {
    id: 't-sec',
    actividad: 'Oficio de respuesta — original',
    responsable: 'MARCELA CHARA',
    origen: '',
    autoAsignadaPorResponsable: false
  }
  const taskResp = {
    id: 't-resp',
    actividad: 'Atender PQRSD — Oficio de requerimiento',
    responsable: 'MARCELA CHARA',
    origen: 'responsable',
    autoAsignadaPorResponsable: true
  }

  beforeEach(() => {
    c = createContext({
      window: {},
      responsableActivo: 'MARCELA CHARA',
      agendaNorm: s => String(s || '').trim().toLowerCase(),
      getExpById: id => String(id) === 'WZ260574' ? exp : null,
      getTaskAny: (eid, tid) => {
        if (String(tid) === 't-sec') return taskSec
        if (String(tid) === 't-resp') return taskResp
        return null
      },
      esPqrsSecretaria: e => !!(e && e._secretaria),
      taskEsAtenderPqrs: (t, e) => {
        if (!t || !e || !e._secretaria) return false
        const act = String(t.actividad || '')
        return act.startsWith('Atender PQRSD') || /^Oficio de respuesta\b/i.test(act)
      },
      esAutoentregaResponsable: t => !!(t && (t.autoAsignadaPorResponsable || t.origen === 'responsable')),
      taskUsuarioEsAsignado: (t, u) => c.agendaNorm(t.responsable) === c.agendaNorm(u),
      esSecretaria: () => false,
      esAdministrador: () => false,
      puedeGestionarActividadesDepto: () => false,
      esModoResponsable: () => false,
      esJurisdiccional: () => false,
      esModoCiudadano: () => false
    })
    runInContext(extraer(core, ['puedeEliminarTaskPqrs', 'puedeEliminarActividadRevision']), c)
  })

  it('encargado NCA elimina la creada por el responsable', () => {
    c.puedeGestionarActividadesDepto = () => true
    c.esModoResponsable = () => false
    expect(c.puedeEliminarTaskPqrs('WZ260574', 't-resp')).toBe(true)
    expect(c.puedeEliminarActividadRevision('WZ260574', 't-resp')).toBe(true)
  })

  it('encargado NCA no elimina la creada por Secretaría', () => {
    c.puedeGestionarActividadesDepto = () => true
    c.esModoResponsable = () => false
    expect(c.puedeEliminarTaskPqrs('WZ260574', 't-sec')).toBe(false)
    expect(c.puedeEliminarActividadRevision('WZ260574', 't-sec')).toBe(false)
  })

  it('responsable elimina la que él creó', () => {
    c.esModoResponsable = () => true
    c.responsableActivo = 'MARCELA CHARA'
    expect(c.puedeEliminarTaskPqrs('WZ260574', 't-resp')).toBe(true)
    expect(c.puedeEliminarActividadRevision('WZ260574', 't-resp')).toBe(true)
  })

  it('administrador elimina la creada por Secretaría', () => {
    c.esAdministrador = () => true
    expect(c.puedeEliminarTaskPqrs('WZ260574', 't-sec')).toBe(true)
    expect(c.puedeEliminarActividadRevision('WZ260574', 't-sec')).toBe(true)
  })

  it('Secretaría elimina cualquiera', () => {
    c.esSecretaria = () => true
    expect(c.puedeEliminarTaskPqrs('WZ260574', 't-sec')).toBe(true)
    expect(c.puedeEliminarTaskPqrs('WZ260574', 't-resp')).toBe(true)
  })
})
