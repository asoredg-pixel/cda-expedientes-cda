/**
 * Mensajes de error Drive en entrega PQRSD (Por corregir):
 * no clasificar «Sin token» como «sin permisos de carpeta».
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import { Script, createContext, runInContext } from 'vm'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const core = readFileSync(resolve(root, 'js/core.js'), 'utf8')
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

describe('Drive PQRSD: permisos vs token', () => {
  it('upload URL incluye supportsAllDrives (Unidad compartida)', () => {
    expect(gmail).toMatch(/DRIVE_UPLOAD_URL\s*=\s*'[^']*supportsAllDrives=true/)
  })

  it('OFI y Secretaría piden alcance /auth/drive (escritura en carpetas compartidas)', () => {
    expect(gmail).toMatch(/GMAIL_DRIVE_SCOPE\s*=\s*'https:\/\/www\.googleapis\.com\/auth\/drive'/)
    expect(gmail).toMatch(/const GMAIL_OFI_SCOPES = \[[\s\S]*?GMAIL_DRIVE_SCOPE/)
    expect(gmail).toMatch(/const GMAIL_SCOPES = \[[\s\S]*?GMAIL_DRIVE_SCOPE/)
    expect(gmail).toContain('drive_write_scope_required')
    expect(gmail).toContain('function gmailReconectarDriveEscritura')
  })

  it('gmailHasDriveWriteScope: /auth/drive sí; drive.file y readonly no', () => {
    const c = createContext({
      window: {},
      sessionStorage: { getItem() { return null }, setItem() {}, removeItem() {} },
      String,
      gmailGetStoredScopes: () => '',
      gmailOfiGetStoredScopes: () => ''
    })
    // Extraer helpers de scopes guardados + hasWrite
    runInContext(
      'var _secScopes="",_ofiScopes="";'
      + 'function gmailGetStoredScopes(){return _secScopes;}'
      + 'function gmailOfiGetStoredScopes(){return _ofiScopes;}'
      + extraer(gmail, ['gmailHasDriveWriteScope']),
      c
    )
    c._secScopes = 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly'
    expect(c.gmailHasDriveWriteScope()).toBe(false)
    c._ofiScopes = 'https://www.googleapis.com/auth/drive'
    expect(c.gmailHasDriveWriteScope()).toBe(true)
    c._ofiScopes = 'https://www.googleapis.com/auth/drive.file'
    c._secScopes = ''
    expect(c.gmailHasDriveWriteScope()).toBe(false)
  })

  it('alertErrorDriveAdjunto ofrece Autorizar si falta escritura Drive', () => {
    let titulo = ''
    let reconectar = 0
    const c = createContext({
      window: {},
      String,
      gmailHasDriveWriteScope: () => false,
      gmailReconectarDriveEscritura: () => { reconectar++ },
      confirmPrecaucion: (opts, onOk) => {
        titulo = opts && opts.title
        if (typeof onOk === 'function') onOk()
      },
      notif: () => {}
    })
    runInContext(extraer(core, ['alertErrorDriveAdjunto']), c)
    c.alertErrorDriveAdjunto({ message: 'drive_write_scope_required' })
    expect(titulo).toBe('Autorizar escritura en Drive')
    expect(reconectar).toBe(1)
  })

  it('_pqrsEsErrorPermisoDrive no marca Sin token como permiso de carpeta', () => {
    const c = createContext({ window: {}, String })
    runInContext(extraer(core, ['_pqrsEsErrorPermisoDrive']), c)
    expect(c._pqrsEsErrorPermisoDrive({ message: 'Sin token Gmail/Drive. Conecte su correo' })).toBe(false)
    expect(c._pqrsEsErrorPermisoDrive({ message: 'Drive upload 403: insufficientFilePermissions' })).toBe(true)
    expect(c._pqrsEsErrorPermisoDrive({ message: 'No se pudo crear carpeta "Respuesta": Forbidden' })).toBe(true)
  })
})
