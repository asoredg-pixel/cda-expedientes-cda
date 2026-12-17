// ================================================================
// Gmail + Drive API — integración bandeja PQRSD (Secretaría)
// OAuth via Google Identity Services (GIS), independiente de Firebase Auth.
// El access_token se guarda en sessionStorage y caduca en 1h.
//
// REQUISITO (configuración única en Google Cloud Console):
//   1. Habilitar Gmail API, Google Drive API, Google Sheets API y Google Calendar API.
//   2. Pantalla de consentimiento OAuth → agregar scopes:
//      gmail.modify · gmail.send · drive · drive.file · drive.readonly · spreadsheets · calendar.events
//      (drive = escritura en carpetas PQRSD compartidas / Unidad compartida;
//       drive.file solo alcanza archivos creados por la app — no basta para corregir en Respuesta)
//   3. Agregar usuarios de prueba: cdaguaviare1@gmail.com + correo secretaria.
//   4. Credencial OAuth web → Orígenes autorizados:
//      https://asoredg-pixel.github.io
//   5. Copiar el Client ID OAuth y pegarlo en window._gmailClientId
//      (firebase-init.js o constants.js).
// ================================================================

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';
const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
// supportsAllDrives: sin esto, subir a carpetas de Unidad compartida (PQRSD) falla 403
// aunque el usuario tenga editor — p. ej. corrección de respuesta (FB260679 / responsables).
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true';
const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';
const GMAIL_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const GMAIL_DRIVE_READONLY_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
/** Escritura en carpetas compartidas (PQRSD Respuesta). No confundir con drive.file. */
const GMAIL_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive';
const GMAIL_SCOPES = [
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.send',
  GMAIL_DRIVE_SCOPE,
  'https://www.googleapis.com/auth/drive.file',
  GMAIL_DRIVE_READONLY_SCOPE,
  'https://www.googleapis.com/auth/spreadsheets',
  GMAIL_CALENDAR_SCOPE
].join(' ');

const GMAIL_TOKEN_KEY = 'sst_gmail_token';
const GMAIL_TOKEN_EXP_KEY = 'sst_gmail_token_exp';
const GMAIL_SCOPES_KEY = 'sst_gmail_scopes';

function _gmailGetClientId() {
  return String(
    window._gmailClientId ||
    (typeof GMAIL_OAUTH_CLIENT_ID !== 'undefined' ? GMAIL_OAUTH_CLIENT_ID : '') ||
    ''
  ).trim();
}
function _gmailGisReady() {
  return !!(window.google && window.google.accounts && window.google.accounts.oauth2);
}
const GMAIL_GIS_SRC = 'https://accounts.google.com/gsi/client';
let _gmailGisCargando = false;
let _gmailGisAvisar = false;
/** Versión mayor de Chrome/Edge/Firefox; 0 si no se reconoce. -1 = Internet Explorer. */
function _gmailNavegadorVersion() {
  const ua = String(navigator.userAgent || '');
  if (/Trident\/|MSIE /.test(ua)) return { nom: 'Internet Explorer', v: -1 };
  const m = ua.match(/Edg\/(\d+)/) || ua.match(/(?:Chrome|Chromium)\/(\d+)/) || ua.match(/Firefox\/(\d+)/);
  if (!m) return { nom: '', v: 0 };
  const nom = /Edg\//.test(ua) ? 'Edge' : (/Firefox\//.test(ua) ? 'Firefox' : 'Chrome');
  return { nom: nom, v: parseInt(m[1], 10) || 0 };
}
/** La carga de Google falló: explica la causa probable (navegador viejo, reloj desfasado o bloqueo). */
function _gmailGisDiagnostico() {
  const nav = _gmailNavegadorVersion();
  if (nav.v === -1 || (nav.v > 0 && nav.v < 90) || typeof fetch !== 'function') {
    notif('El navegador es muy antiguo' + (nav.nom ? ' (' + nav.nom + (nav.v > 0 ? ' ' + nav.v : '') + ')' : '') +
      ' y Google no permite conectar Drive/Gmail. Actualícelo (Menú → Ayuda → Acerca de) o use Chrome/Edge actualizado.', 'err');
    return;
  }
  const msgBloqueo = 'No se pudo cargar el acceso de Google (accounts.google.com). Revise la conexión a internet y que el antivirus, ' +
    'el bloqueador de anuncios o la prevención de seguimiento «Estricta» de Edge no lo bloqueen. Luego recargue con Ctrl+F5.';
  fetch(location.origin + location.pathname, { method: 'HEAD', cache: 'no-store' }).then(function(r) {
    const srv = Date.parse(r.headers.get('Date') || '');
    if (srv && Math.abs(Date.now() - srv) > 5 * 60000) {
      const f = function(ms) { return new Date(ms).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }); };
      notif('La fecha u hora del equipo está mal (equipo: ' + f(Date.now()) + ' · real: ' + f(srv) + '). ' +
        'Por eso Google no carga. Corríjala en Windows (Configuración → Hora e idioma → Establecer hora automáticamente) y recargue con Ctrl+F5.', 'err');
      return;
    }
    notif(msgBloqueo, 'err');
  }).catch(function() { notif(msgBloqueo, 'err'); });
}
/** La carga inicial de Google falló (no hay reintento propio): vuelve a descargarla. */
function _gmailGisRecargar(silencioso) {
  if (_gmailGisReady()) return;
  if (!silencioso) _gmailGisAvisar = true;
  if (_gmailGisCargando) return;
  _gmailGisCargando = true;
  const fin = function() {
    _gmailGisCargando = false;
    const avisar = _gmailGisAvisar;
    _gmailGisAvisar = false;
    if (!avisar) return;
    if (_gmailGisReady()) notif('Google quedó listo. Pulse Conectar de nuevo.', 'ok');
    else _gmailGisDiagnostico();
  };
  const s = document.createElement('script');
  s.src = GMAIL_GIS_SRC;
  s.async = true;
  s.onload = function() {
    let n = 0;
    const t = setInterval(function() {
      if (!_gmailGisReady() && ++n < 15) return;
      clearInterval(t);
      fin();
    }, 200);
  };
  s.onerror = fin;
  (document.head || document.documentElement).appendChild(s);
}
window.addEventListener('load', function() {
  setTimeout(function() { if (!_gmailGisReady()) _gmailGisRecargar(true); }, 3000);
});
let _gmailConnectingWatchdog = null;
let _gmailSesionProgTimer = null;
const GMAIL_OAUTH_CONNECTING_MS = 90000;
function sstGmailSesionModalOpen() {
  const ov = document.getElementById('gmail-sesion-overlay');
  return !!(ov && ov.classList.contains('on'));
}
function sstGmailSesionUiConnecting(active, hint) {
  const wrap = document.getElementById('gmail-sesion-progress');
  const btn = document.getElementById('gmail-sesion-connect-btn');
  const txt = document.getElementById('gmail-sesion-progress-txt');
  const steps = document.getElementById('gmail-sesion-steps');
  if (_gmailSesionProgTimer) { clearInterval(_gmailSesionProgTimer); _gmailSesionProgTimer = null; }
  if (!wrap || !btn) return;
  if (active) {
    wrap.hidden = false;
    wrap.style.display = 'flex';
    btn.style.display = 'none';
    btn.disabled = true;
    if (steps) steps.style.display = 'none';
    const hints = [
      hint || 'Abriendo la ventana de Google…',
      'Seleccione su correo institucional…',
      'Confirme los permisos de Gmail y Drive…',
      'Finalizando la conexión, un momento…'
    ];
    let i = 0;
    if (txt) txt.textContent = hints[0];
    _gmailSesionProgTimer = setInterval(function() {
      i = (i + 1) % hints.length;
      if (txt) txt.textContent = hints[i];
    }, 4200);
    wrap.setAttribute('aria-busy', 'true');
  } else {
    wrap.hidden = true;
    wrap.style.display = 'none';
    wrap.removeAttribute('aria-busy');
    btn.style.display = '';
    btn.disabled = false;
    btn.textContent = 'Conectar';
    if (steps) steps.style.display = '';
  }
}
window.sstGmailSesionUiConnecting = sstGmailSesionUiConnecting;
function _gmailResetSesionConnectBtn() {
  if (typeof sstGmailSesionUiConnecting === 'function') sstGmailSesionUiConnecting(false);
  else {
    const gBtn = document.getElementById('gmail-sesion-connect-btn');
    if (gBtn) { gBtn.disabled = false; gBtn.textContent = 'Conectar'; }
  }
}
function _gmailArmConnectingWatchdog() {
  if (_gmailConnectingWatchdog) clearTimeout(_gmailConnectingWatchdog);
  _gmailConnectingWatchdog = setTimeout(function() {
    _gmailConnectingWatchdog = null;
    if (!_gmailConnecting) return;
    console.warn('Gmail OAuth: watchdog liberó conexión colgada');
    _gmailConnecting = false;
    window._sstGmailReconnectPendingCb = null;
    updateGmailConnectBtn();
    if (typeof _updateGmailOfiBtn === 'function') _updateGmailOfiBtn();
    _gmailResetSesionConnectBtn();
    if (typeof notif === 'function') {
      notif('La conexión con Google tardó demasiado o se canceló. Intente de nuevo.', 'warn');
    }
  }, GMAIL_OAUTH_CONNECTING_MS);
}
function _gmailOAuthDone() {
  if (_gmailConnectingWatchdog) { clearTimeout(_gmailConnectingWatchdog); _gmailConnectingWatchdog = null; }
  _gmailConnecting = false;
  updateGmailConnectBtn();
  if (typeof _updateGmailOfiBtn === 'function') _updateGmailOfiBtn();
  if (typeof renderSecGmailBloqueoRadicacion === 'function') renderSecGmailBloqueoRadicacion();
  if (typeof renderSstGmailSesionBloqueo === 'function') renderSstGmailSesionBloqueo();
  _gmailResetSesionConnectBtn();
}
function _gmailOAuthFinishToken(onToken, accessToken, expiresIn) {
  let ret;
  try { ret = onToken(accessToken, expiresIn); } catch (err) {
    console.error('Gmail OAuth onToken:', err);
    if (typeof notif === 'function') notif('Error tras conectar: ' + String(err.message || err), 'err');
    _gmailOAuthDone();
    return;
  }
  if (ret && typeof ret.then === 'function') {
    ret.then(function() { _gmailOAuthDone(); }).catch(function(err) {
      console.error('Gmail OAuth onToken async:', err);
      if (typeof notif === 'function') notif('Error tras conectar: ' + String(err.message || err), 'err');
      _gmailOAuthDone();
    });
    return;
  }
  _gmailOAuthDone();
}
/** @returns {boolean} true si se abrió el flujo OAuth */
function _gmailStartOAuth(scope, onToken, promptOpt) {
  if (_gmailConnecting) {
    notif('Ya hay una conexión en curso. Si no aparece Google, espere unos segundos e intente de nuevo.', 'warn');
    return false;
  }
  const clientId = _gmailGetClientId();
  if (!clientId || clientId.includes('TU_CLIENT_ID')) {
    notif('Falta configurar el Client ID OAuth.', 'err');
    return false;
  }
  if (!_gmailGisReady()) {
    const yaCargando = _gmailGisCargando;
    _gmailGisRecargar(false);
    if (_gmailGisCargando) notif(yaCargando
      ? 'Aún se está cargando el acceso de Google. Espere unos segundos: le avisaremos cuando pueda pulsar Conectar.'
      : 'El acceso de Google no había cargado; se está cargando de nuevo. Le avisaremos cuando pueda pulsar Conectar.', 'warn');
    return false;
  }
  _gmailConnecting = true;
  _gmailArmConnectingWatchdog();
  updateGmailConnectBtn();
  if (typeof _updateGmailOfiBtn === 'function') _updateGmailOfiBtn();
  if (typeof sstGmailSesionUiConnecting === 'function' && sstGmailSesionModalOpen()) {
    sstGmailSesionUiConnecting(true);
  }
  const tokenClient = window.google.accounts.oauth2.initTokenClient({
    client_id: clientId,
    scope: scope,
    callback: function(response) {
      if (response.error) {
        console.error('Gmail OAuth error:', response);
        if (window._sstGmailReconnectPendingCb) {
          const failCb = window._sstGmailReconnectPendingCb;
          window._sstGmailReconnectPendingCb = null;
          failCb(false);
        }
        notif('Error al conectar: ' + (response.error_description || response.error), 'err');
        _gmailOAuthDone();
        return;
      }
      if (!response.access_token) {
        if (window._sstGmailReconnectPendingCb) {
          const failCb = window._sstGmailReconnectPendingCb;
          window._sstGmailReconnectPendingCb = null;
          failCb(false);
        }
        notif('Google no devolvió un token. Intente de nuevo.', 'err');
        _gmailOAuthDone();
        return;
      }
      if (window._sstGmailReconnectPendingCb) window._sstGmailReconnectPendingCb = null;
      _gmailOAuthFinishToken(onToken, response.access_token, response.expires_in);
    },
    error_callback: function(err) {
      console.error('Gmail OAuth error_callback:', err);
      if (window._sstGmailReconnectPendingCb) {
        const failCb = window._sstGmailReconnectPendingCb;
        window._sstGmailReconnectPendingCb = null;
        failCb(false);
      }
      notif('No se completó la conexión. Permita ventanas emergentes e intente de nuevo.', 'err');
      _gmailOAuthDone();
    }
  });
  try {
    // promptOpt==='' → renovación silenciosa (sin popup); undefined/null → 'select_account'
    const promptVal = (promptOpt === '' || promptOpt === 'none') ? '' : (promptOpt || 'select_account');
    tokenClient.requestAccessToken({ prompt: promptVal });
    return true;
  } catch (err) {
    console.error('requestAccessToken:', err);
    _gmailOAuthDone();
    notif('No se pudo abrir Google: ' + (err.message || err), 'err');
    return false;
  }
}

let _gmailTokenClient = null;
let _gmailMessages = [];
let _gmailCurrentMsg = null;
let _gmailConnecting = false;
let _gmailNextPageToken = null;
let _gmailFilter = 'all'; // 'all' | 'unread' | 'read'
let _gmailSearchMode = false; // true when showing search results
let _gmailOfiListFetchCache = { key: '', ts: 0, msgs: [], nextPageToken: '' };
let _gmailOfiReadFilterTimer = null;
let _gmailOfiSearchDebounceTimer = null;
const GMAIL_LIST_CACHE_MS = 45000;
const GMAIL_LIST_META_BATCH = 5;
const GMAIL_LIST_BATCH_PAUSE_MS = 150;
let _gmailRadicadoLabelId = ''; // ID of the "RAD APP" custom label, loaded on connect

function _gmailQuotaFriendlyMessage(raw) {
  const t = String(raw || '');
  if (/quota exceeded|Total Query Cost|rateLimitExceeded|userRateLimit|Queries per minute/i.test(t)) {
    return 'Gmail limitó las búsquedas por exceso de consultas en poco tiempo. Espere 1–2 minutos, use términos más concretos (ej. PQRSD #PT260187, from:correo@…) y evite pulsar varias veces seguidas.';
  }
  return '';
}

function _gmailOfiMsgNeedsFullFetch(msg) {
  if (!msg || !msg.payload) return true;
  if (typeof gmailExtractParts !== 'function') return true;
  const parts = gmailExtractParts(msg.payload);
  return !(parts.textHtml || parts.textPlain);
}

async function _gmailOfiFetchMessagesForList(ids) {
  ids = (ids || []).filter(Boolean);
  const results = [];
  const metaSuffix = '?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date';
  for (let i = 0; i < ids.length; i += GMAIL_LIST_META_BATCH) {
    const batch = ids.slice(i, i + GMAIL_LIST_META_BATCH);
    const metas = await Promise.all(batch.map(function(id) {
      return _gmailOfiApi('GET', GMAIL_API_BASE + '/messages/' + id + metaSuffix).catch(function() { return null; });
    }));
    metas.forEach(function(m) { if (m) results.push(m); });
    if (i + GMAIL_LIST_META_BATCH < ids.length) {
      await new Promise(function(r) { setTimeout(r, GMAIL_LIST_BATCH_PAUSE_MS); });
    }
  }
  return results;
}

function _gmailNormalizeSearchQueryForApi(q, opts) {
  q = String(q || '').trim();
  if (!q) return q;
  if (opts && opts.skipInboxScope) return q;
  if (/\b(in:|label:|from:|to:|subject:|is:|has:)/i.test(q)) return q;
  return 'in:inbox ' + q;
}
const GMAIL_RADICADO_LABEL = 'RAD APP'; // Nombre de la etiqueta Gmail para correos radicados en la app

// ----------------------------------------------------------------
// Token helpers
// ----------------------------------------------------------------
function gmailGetToken() {
  try { return sessionStorage.getItem(GMAIL_TOKEN_KEY) || ''; } catch (e) { return ''; }
}
let _gmailTokenWarnTimer = null;
let _gmailTokenRefreshTimer = null;
let _gmailTokenExpiryTimer = null;
let _gmailOfiTokenExpiryTimer = null;
let _sstGmailAutoConnectScheduled = false;
let _sstGmailExpiryWarnShown = false;
let _sstGmailDriveStatusInterval = null;
const SST_GMAIL_DRIVE_WARN_MS = 300000;
const SST_GMAIL_DRIVE_REFRESH_MS = 1200000;
function gmailSetToken(tok, expiresInSec, scopesOpt) {
  try {
    if (tok) {
      sessionStorage.setItem(GMAIL_TOKEN_KEY, tok);
      const expMs = Date.now() + (expiresInSec || 3600) * 1000;
      sessionStorage.setItem(GMAIL_TOKEN_EXP_KEY, String(expMs));
      if (scopesOpt) {
        try { sessionStorage.setItem(GMAIL_SCOPES_KEY, String(scopesOpt)); } catch (eS) {}
      }
      _sstGmailExpiryWarnShown = false;
      _gmailScheduleTokenWarning(expMs);
      _gmailScheduleTokenExpiry(expMs, 'sec');
      if (typeof sstRenderGmailDriveStatusBtn === 'function') sstRenderGmailDriveStatusBtn();
    } else {
      sessionStorage.removeItem(GMAIL_TOKEN_KEY);
      sessionStorage.removeItem(GMAIL_TOKEN_EXP_KEY);
      try { sessionStorage.removeItem(GMAIL_SCOPES_KEY); } catch (eC) {}
      if (_gmailTokenWarnTimer) { clearTimeout(_gmailTokenWarnTimer); _gmailTokenWarnTimer = null; }
      if (_gmailTokenRefreshTimer) { clearTimeout(_gmailTokenRefreshTimer); _gmailTokenRefreshTimer = null; }
      _gmailClearExpiryTimer('sec');
    }
  } catch (e) {}
}
function gmailGetStoredScopes() {
  try { return sessionStorage.getItem(GMAIL_SCOPES_KEY) || ''; } catch (e) { return ''; }
}
function gmailHasCalendarScope() {
  const s = gmailGetStoredScopes();
  return /calendar\.events|\/auth\/calendar(\s|$)/.test(s);
}
function gmailHasDriveReadonlyScope() {
  const s = (gmailGetStoredScopes() + ' ' + (typeof gmailOfiGetStoredScopes === 'function' ? gmailOfiGetStoredScopes() : '')).trim();
  // Sesiones antiguas sin scopes guardados: asumir que falta readonly (solo tenían drive.file)
  if (!s) return false;
  return /drive\.readonly|\/auth\/drive(\s|$)/.test(s);
}
/** ¿Tiene alcance completo /auth/drive (escritura en carpetas PQRSD ajenas)? drive.file no cuenta. */
function gmailHasDriveWriteScope() {
  const s = (gmailGetStoredScopes() + ' ' + (typeof gmailOfiGetStoredScopes === 'function' ? gmailOfiGetStoredScopes() : '')).trim();
  if (!s) return false;
  return /\/auth\/drive(?:\s|$)/.test(s);
}
/** Reconecta OAuth pidiendo drive.readonly (necesario para carpetas compartidas). */
function gmailReconectarDriveReadonly(cb) {
  const useOfi = typeof gmailOfiIsTokenValid === 'function' && gmailOfiIsTokenValid()
    && !(typeof esSecretaria === 'function' && esSecretaria());
  const scope = useOfi
    ? (typeof GMAIL_OFI_SCOPES !== 'undefined' ? GMAIL_OFI_SCOPES : GMAIL_SCOPES)
    : GMAIL_SCOPES;
  const done = function(tok, exp) {
    if (useOfi && typeof gmailOfiSetToken === 'function') {
      gmailOfiSetToken(tok, exp, null, scope);
    } else {
      gmailSetToken(tok, exp, scope);
    }
    notif('Permiso de lectura Drive actualizado. Abriendo carpeta…', 'ok');
    if (typeof cb === 'function') cb(true);
  };
  _gmailStartOAuth(scope, done, 'consent');
}
/**
 * Reconecta pidiendo /auth/drive (escritura en Respuesta PQRSD compartida).
 * Obligatorio para responsables al corregir entregas en carpetas creadas por Secretaría.
 */
function gmailReconectarDriveEscritura(cb) {
  const useOfi = !(typeof esSecretaria === 'function' && esSecretaria());
  const scope = useOfi
    ? (typeof GMAIL_OFI_SCOPES !== 'undefined' ? GMAIL_OFI_SCOPES : GMAIL_SCOPES)
    : GMAIL_SCOPES;
  const done = async function(tok, exp) {
    let ok = false;
    if (useOfi && typeof _gmailOfiValidarYGuardarToken === 'function') {
      ok = await _gmailOfiValidarYGuardarToken(tok, exp);
    } else if (useOfi && typeof gmailOfiSetToken === 'function') {
      gmailOfiSetToken(tok, exp, null, scope);
      ok = true;
    } else {
      gmailSetToken(tok, exp, scope);
      ok = true;
    }
    if (ok && typeof sstFinalizeGmailConnect === 'function') sstFinalizeGmailConnect();
    if (ok && typeof notif === 'function')
      notif('Escritura en Drive autorizada. Vuelva a cargar el archivo o pulse Enviar.','ok');
    if (typeof cb === 'function') cb(!!ok && gmailHasDriveWriteScope());
  };
  _gmailStartOAuth(scope, done, 'consent');
}
window.gmailHasCalendarScope = gmailHasCalendarScope;
window.gmailHasDriveReadonlyScope = gmailHasDriveReadonlyScope;
window.gmailHasDriveWriteScope = gmailHasDriveWriteScope;
window.gmailReconectarDriveReadonly = gmailReconectarDriveReadonly;
window.gmailReconectarDriveEscritura = gmailReconectarDriveEscritura;
window.gmailGetStoredScopes = gmailGetStoredScopes;
function _gmailScheduleTokenWarning(expMs) {
  // Sin renovación automática ni avisos: al vencer solo se marca Drive desconectado.
  if (_gmailTokenWarnTimer) { clearTimeout(_gmailTokenWarnTimer); _gmailTokenWarnTimer = null; }
  if (_gmailTokenRefreshTimer) { clearTimeout(_gmailTokenRefreshTimer); _gmailTokenRefreshTimer = null; }
}
function sstTriggerDriveExpiryWarn() {
  // Desactivado: sin avisos ni reconexión forzada.
}
function sstShowDriveExpiryWarnModal() { /* noop — avisos de reconexión eliminados */ }
function sstShowDriveReconectarFallidoModal() { /* noop */ }
function sstGmailDriveRenovadaOk() {
  const rem = sstGmailDriveExpiryMs() - Date.now();
  return rem > 50 * 60000;
}
function sstGmailTrySilentReconnect(doneCb) {
  if (_gmailConnecting) { if (doneCb) doneCb(false); return; }
  if (_gmailSilentRefreshInFlight) { if (doneCb) doneCb(false); return; }
  if (typeof sstGmailSesionActiva === 'function' && !sstGmailSesionActiva()) {
    if (doneCb) doneCb(false); return;
  }
  const clientId = _gmailGetClientId();
  if (!clientId || !_gmailGisReady()) { if (clientId) _gmailGisRecargar(true); if (doneCb) doneCb(false); return; }
  const useSec = typeof esSecretaria === 'function' && esSecretaria();
  const scope = useSec ? GMAIL_SCOPES : GMAIL_OFI_SCOPES;
  try {
    _gmailSilentRefreshInFlight = true;
    const silentClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: scope,
      callback: function(response) {
        _gmailSilentRefreshInFlight = false;
        if (response && response.access_token) {
          if (useSec) {
            gmailSetToken(response.access_token, response.expires_in || 3600, GMAIL_SCOPES);
            if (typeof sstRenderGmailDriveStatusBtn === 'function') sstRenderGmailDriveStatusBtn();
            if (doneCb) doneCb(sstGmailDriveRenovadaOk());
            return;
          }
          if (typeof _gmailOfiValidarYGuardarToken === 'function') {
            _gmailOfiValidarYGuardarToken(response.access_token, response.expires_in || 3600).then(function(ok) {
              if (typeof sstRenderGmailDriveStatusBtn === 'function') sstRenderGmailDriveStatusBtn();
              if (doneCb) doneCb(!!ok && sstGmailDriveRenovadaOk());
            });
            return;
          }
          if (typeof gmailOfiSetToken === 'function') gmailOfiSetToken(response.access_token, response.expires_in || 3600);
          if (typeof sstRenderGmailDriveStatusBtn === 'function') sstRenderGmailDriveStatusBtn();
          if (doneCb) doneCb(sstGmailDriveRenovadaOk());
          return;
        }
        if (doneCb) doneCb(false);
      },
      error_callback: function() {
        _gmailSilentRefreshInFlight = false;
        if (doneCb) doneCb(false);
      }
    });
    silentClient.requestAccessToken({ prompt: '' });
  } catch (err) {
    _gmailSilentRefreshInFlight = false;
    if (doneCb) doneCb(false);
  }
}
function sstGmailReconectarDriveInteractivo(doneCb) {
  const useSec = typeof esSecretaria === 'function' && esSecretaria();
  const scope = useSec ? GMAIL_SCOPES : GMAIL_OFI_SCOPES;
  window._sstGmailReconnectPendingCb = function(ok) {
    window._sstGmailReconnectPendingCb = null;
    if (doneCb) doneCb(!!ok);
  };
  _gmailStartOAuth(scope, async function(tok, exp) {
    let ok = false;
    if (useSec) {
      gmailSetToken(tok, exp, GMAIL_SCOPES);
      ok = true;
    } else if (typeof _gmailOfiValidarYGuardarToken === 'function') {
      ok = await _gmailOfiValidarYGuardarToken(tok, exp);
    } else if (typeof gmailOfiSetToken === 'function') {
      gmailOfiSetToken(tok, exp);
      ok = true;
    }
    if (ok && typeof sstFinalizeGmailConnect === 'function') sstFinalizeGmailConnect();
    if (typeof sstRenderGmailDriveStatusBtn === 'function') sstRenderGmailDriveStatusBtn();
    if (doneCb) doneCb(!!ok && sstGmailDriveRenovadaOk());
  }, 'select_account');
}
function sstGmailIntentarReconectarDrive(doneCb) {
  // Solo bajo acción explícita del usuario (botón Conectar); sin silent OAuth.
  sstGmailReconectarDriveInteractivo(function(interOk) {
    if (doneCb) doneCb(!!interOk && sstGmailDriveRenovadaOk());
  });
}
let _gmailSilentRefreshInFlight = false;
function _gmailTrySilentTokenRefresh() {
  // Desactivado: prompt:'' abría/cerraba sola la ventana de cuentas Google.
}
function _gmailClearExpiryTimer(which) {
  if (which === 'ofi') {
    if (_gmailOfiTokenExpiryTimer) { clearTimeout(_gmailOfiTokenExpiryTimer); _gmailOfiTokenExpiryTimer = null; }
    return;
  }
  if (_gmailTokenExpiryTimer) { clearTimeout(_gmailTokenExpiryTimer); _gmailTokenExpiryTimer = null; }
}
function _gmailScheduleTokenExpiry(expMs, which) {
  _gmailClearExpiryTimer(which || 'sec');
  const delay = expMs - Date.now();
  const fire = function() {
    if (which === 'ofi') _gmailOfiTokenExpiryTimer = null;
    else _gmailTokenExpiryTimer = null;
    if (typeof sstOnGmailTokenExpiradoCheck === 'function') sstOnGmailTokenExpiradoCheck();
  };
  if (delay <= 0) { fire(); return; }
  const t = setTimeout(fire, delay);
  if (which === 'ofi') _gmailOfiTokenExpiryTimer = t;
  else _gmailTokenExpiryTimer = t;
}
function sstRescheduleGmailExpiryTimers() {
  try {
    const secExp = parseInt(sessionStorage.getItem(GMAIL_TOKEN_EXP_KEY) || '0', 10);
    const ofiExp = parseInt(sessionStorage.getItem(GMAIL_OFI_TOKEN_EXP_KEY) || '0', 10);
    const now = Date.now();
    if (secExp > now) _gmailScheduleTokenExpiry(secExp, 'sec');
    if (ofiExp > now) _gmailScheduleTokenExpiry(ofiExp, 'ofi');
    const best = Math.max(secExp, ofiExp);
    if (best > now) _gmailScheduleTokenWarning(best);
  } catch (e) {}
}
function sstRolRequiereGmailConectado() {
  if (!document.body.classList.contains('sesion-activa')) return false;
  if (typeof esModoCiudadano === 'function' && esModoCiudadano()) return false;
  return true;
}
function sstGmailSesionActiva() {
  if (typeof _driveGetBestToken === 'function') return !!_driveGetBestToken();
  return (typeof gmailIsTokenValid === 'function' && gmailIsTokenValid()) ||
    (typeof gmailOfiIsTokenValid === 'function' && gmailOfiIsTokenValid());
}
function sstGmailDriveExpiryMs() {
  let best = 0;
  try {
    const sec = parseInt(sessionStorage.getItem(GMAIL_TOKEN_EXP_KEY) || '0', 10);
    const ofi = parseInt(sessionStorage.getItem(GMAIL_OFI_TOKEN_EXP_KEY) || '0', 10);
    const now = Date.now();
    if (sec > now) best = Math.max(best, sec);
    if (ofi > now) best = Math.max(best, ofi);
  } catch (e) {}
  return best;
}
function sstFormatDriveCountdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return h + ':' + String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
  return m + ':' + String(sec).padStart(2, '0');
}
function sstRenderGmailDriveStatusBtn() {
  const btn = document.getElementById('sst-drive-status-btn');
  const label = document.getElementById('sst-drive-status-label');
  if (!btn) return;
  const show = typeof sstRolRequiereGmailConectado === 'function' && sstRolRequiereGmailConectado();
  btn.style.display = show ? '' : 'none';
  if (!show) return;
  btn.classList.remove('sst-drive-ok', 'sst-drive-warn', 'sst-drive-expired');
  const connected = sstGmailSesionActiva();
  const expMs = sstGmailDriveExpiryMs();
  const rem = expMs - Date.now();
  if (!connected || rem <= 0) {
    btn.classList.add('sst-drive-expired');
    if (label) label.textContent = 'Drive · Conectar';
    btn.title = 'Drive desconectado — clic para conectar Gmail/Drive';
    return;
  }
  const txt = sstFormatDriveCountdown(rem);
  if (label) label.textContent = 'Drive · ' + txt;
  btn.title = 'Drive conectado · ' + txt + ' restantes';
  if (rem <= 300000) btn.classList.add('sst-drive-warn');
  else btn.classList.add('sst-drive-ok');
}
function sstStartGmailDriveStatusTick() {
  if (_sstGmailDriveStatusInterval) return;
  sstRenderGmailDriveStatusBtn();
  _sstGmailDriveStatusInterval = setInterval(function() {
    if (!document.body.classList.contains('sesion-activa')) return;
    sstRenderGmailDriveStatusBtn();
  }, 1000);
}
function sstToggleDriveConnectPanel(ev) {
  if (ev) ev.stopPropagation();
  if (typeof apoyoDriveRestringido === 'function' && apoyoDriveRestringido()) {
    if (typeof notif === 'function') notif(typeof apoyoMensajeDriveBloqueado === 'function' ? apoyoMensajeDriveBloqueado() : 'Apoyo solidario pendiente: no se puede conectar Drive.', 'warn');
    return;
  }
  if (sstGmailSesionActiva()) {
    const rem = sstGmailDriveExpiryMs() - Date.now();
    if (typeof notif === 'function') {
      notif(rem > 0
        ? 'Conexión Drive activa · ' + sstFormatDriveCountdown(rem) + ' restantes'
        : 'Conexión Drive expirada — puede reconectar desde aquí', rem > 0 ? 'ok' : 'warn');
    }
    return;
  }
  // Manual: conectar sin bloquear el resto de la app
  sstAbrirGmailDriveModal({ force: false });
}
function sstSecretariaDriveActiva() {
  return !!(typeof _driveGetSecretariaToken === 'function' && _driveGetSecretariaToken());
}
function sstAbrirGmailDriveModal(opts) {
  opts = opts || {};
  if (typeof apoyoDriveRestringido === 'function' && apoyoDriveRestringido()) {
    if (typeof notif === 'function') notif(typeof apoyoMensajeDriveBloqueado === 'function' ? apoyoMensajeDriveBloqueado() : 'Apoyo solidario pendiente: no se puede conectar Drive.', 'warn');
    return;
  }
  const ov = document.getElementById('gmail-sesion-overlay');
  if (!ov) return;
  const tit = document.getElementById('gmail-sesion-tit');
  const txt = document.getElementById('gmail-sesion-txt');
  const force = !!opts.force; // true solo cuando una acción requiere Drive (subir/adjuntar)
  if (typeof sstGmailSesionUiConnecting === 'function') sstGmailSesionUiConnecting(false);
  if (tit) tit.textContent = opts.title || (force ? 'Conectar para continuar' : 'Conectar con Google Drive');
  if (txt) {
    txt.innerHTML = opts.message
      || (force
        ? 'Para <strong>cargar o adjuntar este documento</strong> siga los pasos y autorice su correo institucional en Google.'
        : 'Use su <strong>correo institucional</strong> para adjuntar archivos, usar la biblioteca Drive y enviar correos desde el sistema.');
  }
  ov.classList.add('on');
  ov.setAttribute('aria-hidden', 'false');
  // Por revisar eleva confirm-prec a ~100200: el Conectar debe quedar por encima y ser clicable.
  if (force && typeof elevateOverlayAboveModals === 'function') {
    elevateOverlayAboveModals(ov, 100300);
  }
}
function _sstResolverGmailAttachCb(ok) {
  if (!window._sstGmailAttachCb) return;
  const cb = window._sstGmailAttachCb;
  window._sstGmailAttachCb = null;
  try { cb(!!ok); } catch (e) { console.warn('sstGmailAttachCb', e); }
}
function sstCerrarGmailAttachModal(success) {
  // Éxito: liberar OAuth aunque el flag siga en true (si no, el await de «Conectando…» nunca termina).
  if (_gmailConnecting && !success) {
    if (typeof notif === 'function') {
      notif('Conexión en curso. Complete el paso en Google o espere a que termine.', 'warn');
    }
    return;
  }
  if (success) {
    _gmailConnecting = false;
    if (_gmailConnectingWatchdog) {
      clearTimeout(_gmailConnectingWatchdog);
      _gmailConnectingWatchdog = null;
    }
  }
  const ov = document.getElementById('gmail-sesion-overlay');
  if (ov) {
    ov.classList.remove('on');
    ov.setAttribute('aria-hidden', 'true');
    if (typeof sstGmailSesionUiConnecting === 'function') sstGmailSesionUiConnecting(false);
    if (typeof resetOverlayElevation === 'function') resetOverlayElevation(ov);
  }
  document.body.classList.remove('gmail-sesion-bloqueado');
  window._sstGmailAttachForce = false;
  window._sstGmailAttachRequireSecretaria = false;
  const ok = !!success && sstGmailSesionActiva();
  _sstResolverGmailAttachCb(ok);
}
function sstFinalizeGmailConnect() {
  // Liberar antes de cerrar: el OAuth aún puede tener _gmailConnecting=true.
  _gmailConnecting = false;
  if (_gmailConnectingWatchdog) {
    clearTimeout(_gmailConnectingWatchdog);
    _gmailConnectingWatchdog = null;
  }
  renderSstGmailSesionBloqueo();
  if (typeof sstRenderGmailDriveStatusBtn === 'function') sstRenderGmailDriveStatusBtn();
  if (sstGmailSesionActiva()) sstCerrarGmailAttachModal(true);
  else if (window._sstGmailAttachCb && sstGmailSesionActiva()) _sstResolverGmailAttachCb(true);
  if (typeof driveOpsProcesarSilencioso === 'function') {
    setTimeout(function() { driveOpsProcesarSilencioso(); }, 800);
  }
}
function sstSolicitarGmailParaAdjuntar(opts) {
  opts = opts || {};
  if (opts.requireSecretaria) opts = Object.assign({}, opts, { requireSecretaria: false });
  if (typeof sstRolRequiereGmailConectado === 'function' && !sstRolRequiereGmailConectado()) {
    return Promise.resolve(true);
  }
  const active = sstGmailSesionActiva();
  if (active) return Promise.resolve(true);
  // Si ya hay «Notificando…» / progreso, ocultarlo: si no, tapa el botón Conectar.
  let cargaSnap = null;
  if (window._confirmRadicacionLoading) {
    const titEl = document.getElementById('confirm-prec-title');
    const msgEl = document.getElementById('confirm-prec-msg');
    const subEl = document.getElementById('confirm-prec-carga-sub');
    const bar = document.getElementById('confirm-prec-bar-fill');
    let pct = null;
    if (bar) {
      const w = String(bar.style.width || '').replace('%', '');
      const n = parseFloat(w);
      if (isFinite(n)) pct = n;
    }
    cargaSnap = {
      title: (titEl && titEl.textContent) || 'Procesando',
      message: (msgEl && msgEl.textContent) || 'Continuando…',
      sub: (subEl && subEl.textContent) || '',
      pct: pct,
      unico: !!window._sstProgresoUnico,
      tone: 'radicacion'
    };
    if (typeof sstCargaHide === 'function') sstCargaHide();
  }
  return new Promise(function(resolve) {
    let settled = false;
    let poll = null;
    const finish = function(ok) {
      if (settled) return;
      settled = true;
      if (poll) { clearInterval(poll); poll = null; }
      if (window._sstGmailAttachPoll) {
        clearInterval(window._sstGmailAttachPoll);
        window._sstGmailAttachPoll = null;
      }
      if (ok && cargaSnap && typeof sstCargaShow === 'function') {
        try { sstCargaShow(cargaSnap); } catch (e) {}
      }
      resolve(!!ok);
    };
    window._sstGmailAttachCb = finish;
    window._sstGmailAttachForce = true;
    window._sstGmailAttachRequireSecretaria = false;
    sstAbrirGmailDriveModal({
      force: true,
      title: opts.title || 'Conectar para continuar',
      message: opts.message || 'Conecte su correo institucional para continuar con el envío o la carga.'
    });
    // Si el OAuth deja la sesión activa sin pasar por cerrar modal, no dejar el await colgado.
    poll = setInterval(function() {
      if (sstGmailSesionActiva()) {
        sstCerrarGmailAttachModal(true);
      }
    }, 400);
    window._sstGmailAttachPoll = poll;
  });
}
function sstSolicitarDriveParaPqrs(expRef) {
  return sstSolicitarGmailParaAdjuntar({ requireSecretaria: false, force: true });
}
/** Actualiza estado Drive; no bloquea la pantalla si está desconectado. */
function renderSstGmailSesionBloqueo() {
  document.body.classList.remove('gmail-sesion-bloqueado');
  const ov = document.getElementById('gmail-sesion-overlay');
  const connected = sstGmailSesionActiva();
  if (connected) {
    window._sstGmailAttachForce = false;
    _sstGmailAutoConnectPending = false;
    if (ov) {
      ov.classList.remove('on');
      ov.setAttribute('aria-hidden', 'true');
      if (typeof resetOverlayElevation === 'function') resetOverlayElevation(ov);
    }
    // Había un await (p. ej. Aprobar y notificar): liberarlo al detectar sesión activa.
    if (window._sstGmailAttachCb) _sstResolverGmailAttachCb(true);
  } else if (ov && !window._sstGmailAttachCb) {
    // Sin acción pendiente de adjuntar: no dejar modal abierto
    ov.classList.remove('on');
    ov.setAttribute('aria-hidden', 'true');
  }
  sstRenderGmailDriveStatusBtn();
}
function sstOnGmailTokenExpiradoCheck() {
  if (sstGmailSesionActiva()) {
    renderSstGmailSesionBloqueo();
    return;
  }
  sstOnGmailTokenExpiradoForceLogout();
}
function sstOnGmailTokenExpiradoForceLogout() {
  if (typeof gmailDisconnect === 'function') gmailDisconnect();
  if (typeof gmailOfiDisconnect === 'function') gmailOfiDisconnect();
  if (typeof renderSecGmailBloqueoRadicacion === 'function') renderSecGmailBloqueoRadicacion();
  _sstGmailAutoConnectPending = false;
  document.body.classList.remove('gmail-sesion-bloqueado');
  window._sstGmailAttachForce = false;
  // Sin bloqueo ni popup: solo marca Drive desconectado; se pedirá al subir un archivo
  renderSstGmailSesionBloqueo();
}
function sstConectarGmailObligatorio(doneCb) {
  if (!sstRolRequiereGmailConectado()) {
    sstFinalizeGmailConnect();
    if (doneCb) doneCb(true);
    return;
  }
  if (sstGmailSesionActiva()) {
    sstFinalizeGmailConnect();
    if (doneCb) doneCb(true);
    return;
  }
  if (typeof sstGmailSesionUiConnecting === 'function') sstGmailSesionUiConnecting(true);
  const finish = function() {
    _gmailResetSesionConnectBtn();
    sstFinalizeGmailConnect();
    if (doneCb) doneCb(sstGmailSesionActiva());
  };
  let started = false;
  if (typeof esSecretaria === 'function' && esSecretaria()) {
    started = gmailConnect(finish) !== false;
  } else if (typeof gmailOfiConnect === 'function') {
    started = gmailOfiConnect(finish) !== false;
  } else {
    started = gmailConnect(finish) !== false;
  }
  if (!started) finish();
}
let _sstGmailAutoConnectPending = false;
function sstIniciarGmailObligatorio() {
  if (!sstRolRequiereGmailConectado()) {
    renderSstGmailSesionBloqueo();
    return;
  }
  sstRescheduleGmailExpiryTimers();
  sstStartGmailDriveStatusTick();
  renderSstGmailSesionBloqueo();
  // Sin auto-conexión ni popup al entrar o al desconectarse:
  // el usuario conecta desde el menú Drive o al cargar un documento.
}
window.sstConectarGmailObligatorio = sstConectarGmailObligatorio;
window.renderSstGmailSesionBloqueo = renderSstGmailSesionBloqueo;
window.sstIniciarGmailObligatorio = sstIniciarGmailObligatorio;
window.sstSolicitarGmailParaAdjuntar = sstSolicitarGmailParaAdjuntar;
window.sstSolicitarDriveParaPqrs = sstSolicitarDriveParaPqrs;
window._driveGetSecretariaToken = _driveGetSecretariaToken;
window.sstCerrarGmailAttachModal = sstCerrarGmailAttachModal;
window.sstToggleDriveConnectPanel = sstToggleDriveConnectPanel;
window.sstRenderGmailDriveStatusBtn = sstRenderGmailDriveStatusBtn;
function gmailIsTokenValid() {
  const tok = gmailGetToken();
  if (!tok) return false;
  try {
    const exp = parseInt(sessionStorage.getItem(GMAIL_TOKEN_EXP_KEY) || '0', 10);
    return exp > Date.now() + 60000;
  } catch (e) { return !!tok; }
}

// ----------------------------------------------------------------
// OAuth — GIS initTokenClient
// ----------------------------------------------------------------
function gmailConnect(callback) {
  if (typeof apoyoDriveRestringido === 'function' && apoyoDriveRestringido()) {
    if (typeof notif === 'function') notif(typeof apoyoMensajeDriveBloqueado === 'function' ? apoyoMensajeDriveBloqueado() : 'Apoyo solidario pendiente: no se puede conectar Drive.', 'warn');
    if (typeof callback === 'function') callback();
    return false;
  }
  const started = _gmailStartOAuth(GMAIL_SCOPES, function(tok, exp) {
    gmailSetToken(tok, exp, GMAIL_SCOPES);
    _gmailSecSignatureLoaded = false;
    if (typeof sstFinalizeGmailConnect === 'function') sstFinalizeGmailConnect();
    if (typeof callback === 'function') callback();
    else setTimeout(function() { gmailLoadInbox(); }, 0);
    setTimeout(function() { gmailLoadSecSignature(true).catch(function(){}); }, 0);
    notif('Bandeja conectada correctamente.', 'ok');
  });
  if (!started && typeof callback === 'function') callback();
  return started;
}
function gmailReconnectForMatriz(callback) {
  _gmailStartOAuth(GMAIL_SCOPES, function(tok, exp) {
    gmailSetToken(tok, exp, GMAIL_SCOPES);
    notif('Gmail reconectado con permiso de Google Sheets.', 'ok');
    if (typeof callback === 'function') callback();
  }, 'consent');
}
function gmailReconnectForCalendar(callback) {
  _gmailStartOAuth(GMAIL_SCOPES, function(tok, exp) {
    gmailSetToken(tok, exp, GMAIL_SCOPES);
    window._gmailCalendarDenied = false;
    notif('Gmail reconectado con permiso de Google Calendar.', 'ok');
    if (typeof renderAgenda === 'function') renderAgenda();
    if (typeof callback === 'function') callback();
  }, 'consent');
}
window.gmailConnect = gmailConnect;
window.gmailReconnectForMatriz = gmailReconnectForMatriz;
window.gmailReconnectForCalendar = gmailReconnectForCalendar;

function gmailDisconnect() {
  gmailSetToken('');
  _gmailMessages = [];
  _gmailCurrentMsg = null;
  window._gmailPendingMsgId = null;
  window._gmailPendingAttachments = null;
  window._gmailPendingEmailData = null;
  _gmailRadicadoLabelId = '';
  _gmailSecSignatureHtml = '';
  _gmailSecSignatureLoaded = false;
  updateGmailConnectBtn();
  renderGmailInboxList();
  if (typeof renderSecGmailBloqueoRadicacion === 'function') renderSecGmailBloqueoRadicacion();
  if (typeof renderSstGmailSesionBloqueo === 'function') renderSstGmailSesionBloqueo();
  const view = document.getElementById('gmail-msg-view');
  if (view) view.innerHTML = '';
}

// ----------------------------------------------------------------
// Generic API caller
// ----------------------------------------------------------------
async function gmailApiCall(method, url, body, callOpts) {
  callOpts = callOpts || {};
  const token = gmailGetToken();
  if (!token) throw new Error('Sin token Gmail. Conecte la bandeja primero.');
  const opts = {
    method,
    headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' }
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(url, opts);
  if (res.status === 401) {
    if (!callOpts.keepToken) {
      gmailSetToken('');
      updateGmailConnectBtn();
      notif('⚠️ La sesión de Gmail expiró. Haga clic en Reconectar para continuar.', 'err');
    }
    throw new Error('Token expirado. Reconecte la bandeja.');
  }
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    const quotaMsg = _gmailQuotaFriendlyMessage(txt);
    if (quotaMsg) throw new Error(quotaMsg);
    throw new Error('Gmail API ' + res.status + ': ' + txt.slice(0, 200));
  }
  return res.json();
}

// ----------------------------------------------------------------
// Google Calendar (calendario primario de la cuenta Gmail conectada)
// ----------------------------------------------------------------
function _gcalMapEvent(ev) {
  if (!ev || !ev.id) return null;
  const start = ev.start || {};
  const end = ev.end || {};
  let fecha = '';
  let hora = '';
  if (start.date) {
    fecha = String(start.date).slice(0, 10);
  } else if (start.dateTime) {
    const dt = String(start.dateTime);
    fecha = dt.slice(0, 10);
    const m = dt.match(/T(\d{2}:\d{2})/);
    if (m) hora = m[1];
  }
  if (!fecha) return null;
  return {
    id: 'gcal_' + ev.id,
    gcalId: ev.id,
    htmlLink: ev.htmlLink || ('https://calendar.google.com/calendar/event?eid=' + encodeURIComponent(ev.id)),
    titulo: String(ev.summary || '(Sin título)').trim(),
    detalle: String(ev.description || '').trim(),
    fecha: fecha,
    hora: hora,
    tipo: 'gcal',
    allDay: !!start.date,
    endFecha: end.date ? String(end.date).slice(0, 10) : (end.dateTime ? String(end.dateTime).slice(0, 10) : ''),
    leido: true,
    responsable: '',
    depto: '',
    creadoPor: 'Gmail'
  };
}
async function gmailCalendarListEvents(timeMinIso, timeMaxIso) {
  if (!gmailIsTokenValid()) throw new Error('Sin sesión Gmail');
  if (!gmailHasCalendarScope()) {
    const err = new Error('Sin permiso de Google Calendar');
    err.code = 'NO_CALENDAR_SCOPE';
    throw err;
  }
  const params = new URLSearchParams({
    timeMin: timeMinIso,
    timeMax: timeMaxIso,
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '250'
  });
  const url = CALENDAR_API_BASE + '/calendars/primary/events?' + params.toString();
  try {
    const data = await gmailApiCall('GET', url);
    window._gmailCalendarDenied = false;
    const items = Array.isArray(data && data.items) ? data.items : [];
    return items.map(_gcalMapEvent).filter(Boolean);
  } catch (err) {
    const msg = String(err && err.message || err);
    if (/403|insufficient|PERMISSION|calendar/i.test(msg)) {
      window._gmailCalendarDenied = true;
      try {
        const s = gmailGetStoredScopes().replace(GMAIL_CALENDAR_SCOPE, '').replace(/\s+/g, ' ').trim();
        sessionStorage.setItem(GMAIL_SCOPES_KEY, s);
      } catch (eS) {}
    }
    throw err;
  }
}
function _gcalBuildEventBody(data) {
  data = data || {};
  const titulo = String(data.titulo || data.summary || '').trim();
  const detalle = String(data.detalle || data.description || '').trim();
  const fecha = String(data.fecha || '').slice(0, 10);
  const hora = String(data.hora || '').trim();
  if (!titulo || !fecha) throw new Error('Título y fecha requeridos');
  const body = { summary: titulo };
  if (detalle) body.description = detalle;
  if (hora && /^\d{2}:\d{2}/.test(hora)) {
    const startDt = fecha + 'T' + hora.slice(0, 5) + ':00';
    const [hh, mm] = hora.slice(0, 5).split(':').map(Number);
    const endMin = (hh * 60 + mm + 60) % (24 * 60);
    const endH = String(Math.floor(endMin / 60)).padStart(2, '0');
    const endM = String(endMin % 60).padStart(2, '0');
    const endDt = fecha + 'T' + endH + ':' + endM + ':00';
    body.start = { dateTime: startDt, timeZone: 'America/Bogota' };
    body.end = { dateTime: endDt, timeZone: 'America/Bogota' };
  } else {
    body.start = { date: fecha };
    const d = new Date(fecha + 'T12:00:00');
    d.setDate(d.getDate() + 1);
    body.end = { date: d.toISOString().slice(0, 10) };
  }
  return body;
}
async function gmailCalendarCreateEvent(data) {
  if (!gmailIsTokenValid()) throw new Error('Sin sesión Gmail');
  if (!gmailHasCalendarScope()) {
    const err = new Error('Sin permiso de Google Calendar');
    err.code = 'NO_CALENDAR_SCOPE';
    throw err;
  }
  const body = _gcalBuildEventBody(data);
  const url = CALENDAR_API_BASE + '/calendars/primary/events';
  const created = await gmailApiCall('POST', url, body);
  return _gcalMapEvent(created);
}
window.gmailCalendarListEvents = gmailCalendarListEvents;
window.gmailCalendarCreateEvent = gmailCalendarCreateEvent;
window._gcalMapEvent = _gcalMapEvent;

async function _gmailApiBest(method, url, body) {
  if (typeof gmailIsTokenValid === 'function' && gmailIsTokenValid()) {
    return gmailApiCall(method, url, body);
  }
  if (typeof _gmailOfiTokenValid === 'function' && _gmailOfiTokenValid()) {
    return _gmailOfiApi(method, url, body);
  }
  throw new Error('Sin sesión Gmail. Conecte la bandeja.');
}

async function _gmailFetchMessageFull(msgId) {
  if (!msgId) return null;
  const url = GMAIL_API_BASE + '/messages/' + msgId + '?format=full';
  try {
    return await _gmailApiBest('GET', url);
  } catch (e) {
    console.warn('_gmailFetchMessageFull:', e);
    return null;
  }
}

/** Mensaje radicado en bandeja Secretaría: solo token cdaguaviare1 (evita 404 con token de oficina). */
async function _gmailFetchMessageSecretaria(msgId) {
  if (!msgId) return null;
  const url = GMAIL_API_BASE + '/messages/' + msgId + '?format=full';
  if (typeof gmailIsTokenValid === 'function' && gmailIsTokenValid()) {
    try {
      return await gmailApiCall('GET', url);
    } catch (e) {
      console.warn('_gmailFetchMessageSecretaria:', e);
    }
  }
  return typeof _gmailFetchMessageFull === 'function' ? _gmailFetchMessageFull(msgId) : null;
}

async function _gmailApiPqrsReenvio(method, url, body) {
  if (typeof gmailIsTokenValid === 'function' && gmailIsTokenValid()) {
    return gmailApiCall(method, url, body);
  }
  return _gmailApiBest(method, url, body);
}

// ----------------------------------------------------------------
// Gmail API — inbox
// ----------------------------------------------------------------
async function gmailListMessages(maxResults, pageToken) {
  maxResults = maxResults || 50;
  let url = GMAIL_API_BASE + '/messages?labelIds=INBOX&maxResults=' + maxResults;
  if (pageToken) url += '&pageToken=' + encodeURIComponent(pageToken);
  const data = await gmailApiCall('GET', url);
  _gmailNextPageToken = data.nextPageToken || null;
  const ids = (data.messages || []).map(m => m.id);
  if (!ids.length) return [];
  // Fetch metadata in batches of 10
  const results = [];
  for (let i = 0; i < ids.length; i += 10) {
    const batch = ids.slice(i, i + 10);
    const metas = await Promise.all(batch.map(id =>
      gmailApiCall('GET',
        GMAIL_API_BASE + '/messages/' + id +
        '?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date')
    ));
    results.push(...metas);
  }
  return results;
}

async function gmailLoadMore() {
  if (!_gmailNextPageToken) return;
  const listEl = document.getElementById('gmail-inbox-list');
  const moreBtn = document.getElementById('gmail-load-more-btn');
  if (moreBtn) { moreBtn.textContent = 'Cargando…'; moreBtn.disabled = true; }
  try {
    const more = await gmailListMessages(50, _gmailNextPageToken);
    _gmailMessages = _gmailMessages.concat(more);
    renderGmailInboxList();
  } catch (e) {
    notif('Error al cargar más correos: ' + e.message, 'err');
    if (moreBtn) { moreBtn.textContent = 'Cargar más'; moreBtn.disabled = false; }
  }
}

// ----------------------------------------------------------------
// Búsqueda en toda la bandeja (Gmail API q= — busca en TODOS los correos)
// ----------------------------------------------------------------
async function gmailSearch(query) {
  query = (query || '').trim();
  if (!query) { gmailClearSearch(); return; }
  if (!gmailIsTokenValid()) { notif('Reconecte la bandeja antes de buscar.', 'err'); return; }
  const listEl = document.getElementById('gmail-inbox-list');
  if (listEl) listEl.innerHTML = '<div class="gmail-loading">Buscando "' + escAttr(query) + '"…</div>';
  _gmailSearchMode = true;
  updateGmailFilterBtns();
  try {
    const q = _gmailNormalizeSearchQueryForApi(query);
    const url = GMAIL_API_BASE + '/messages?maxResults=25&q=' + encodeURIComponent(q);
    const data = await gmailApiCall('GET', url);
    const ids = (data.messages || []).map(function(m) { return m.id; });
    if (!ids.length) {
      if (listEl) listEl.innerHTML = '<div class="gmail-empty">Sin resultados para "' + escAttr(query) + '".</div>';
      return;
    }
    const results = [];
    const metaSuffix = '?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date';
    for (var i = 0; i < ids.length; i += GMAIL_LIST_META_BATCH) {
      var batch = ids.slice(i, i + GMAIL_LIST_META_BATCH);
      var metas = await Promise.all(batch.map(function(id) {
        return gmailApiCall('GET', GMAIL_API_BASE + '/messages/' + id + metaSuffix);
      }));
      results.push.apply(results, metas);
      if (i + GMAIL_LIST_META_BATCH < ids.length) {
        await new Promise(function(r) { setTimeout(r, GMAIL_LIST_BATCH_PAUSE_MS); });
      }
    }
    renderGmailMessageList(results, true);
  } catch (e) {
    _gmailSearchMode = false;
    updateGmailFilterBtns();
    console.error('gmailSearch:', e);
    if (listEl) listEl.innerHTML = '<div class="gmail-empty err">' + escAttr(e.message || 'Error al buscar') + '</div>';
  }
}

function gmailClearSearch() {
  _gmailSearchMode = false;
  const inp = document.getElementById('gmail-search-input');
  if (inp) inp.value = '';
  updateGmailFilterBtns();
  renderGmailInboxList();
}

function gmailSetFilter(filter) {
  if (_gmailSearchMode) gmailClearSearch();
  _gmailFilter = filter;
  updateGmailFilterBtns();
  renderGmailInboxList();
}

function updateGmailFilterBtns() {
  ['all', 'unread', 'read'].forEach(function(f) {
    const btn = document.getElementById('gmail-filter-' + f);
    if (!btn) return;
    btn.className = (_gmailFilter === f && !_gmailSearchMode) ? 'btn bp bsm' : 'btn bsm';
  });
  const searchBadge = document.getElementById('gmail-search-badge');
  if (searchBadge) searchBadge.style.display = _gmailSearchMode ? 'inline' : 'none';
  const clearBtn = document.getElementById('gmail-clear-search-btn');
  if (clearBtn) clearBtn.style.display = _gmailSearchMode ? 'inline-flex' : 'none';
}

// Obtiene o crea la etiqueta "RAD APP" (o cualquier nombre) en Gmail; cachea el ID en sessionStorage
async function gmailGetOrCreateLabel(labelName) {
  const cacheKey = 'sst_gmail_label_' + labelName.replace(/\s/g, '_');
  try { const c = sessionStorage.getItem(cacheKey); if (c) return c; } catch (e) {}
  const token = gmailGetToken();
  // Listar etiquetas existentes
  const list = await fetch(GMAIL_API_BASE + '/labels', { headers: { 'Authorization': 'Bearer ' + token } });
  const listData = await list.json();
  const existing = (listData.labels || []).find(function(l) { return l.name === labelName; });
  if (existing) {
    try { sessionStorage.setItem(cacheKey, existing.id); } catch (e) {}
    return existing.id;
  }
  // Crear etiqueta nueva
  const createRes = await fetch(GMAIL_API_BASE + '/labels', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: labelName, labelListVisibility: 'labelShow', messageListVisibility: 'show' })
  });
  const label = await createRes.json();
  try { sessionStorage.setItem(cacheKey, label.id); } catch (e) {}
  return label.id;
}

// Apply "RAD APP" label to a message — works with secretary token (primary)
async function _gmailApplyRadLabel(messageId) {
  if (!messageId) return;
  // Try secretary token first, then office token
  const useSec = gmailIsTokenValid();
  const useOfi = !useSec && gmailOfiIsTokenValid && gmailOfiIsTokenValid();
  if (!useSec && !useOfi) return;
  let labelId = _gmailRadicadoLabelId;
  if (!labelId) {
    try { labelId = _gmailRadicadoLabelId = await gmailGetOrCreateLabel(GMAIL_RADICADO_LABEL); } catch(e) { console.warn('Label get:', e); }
  }
  if (!labelId) return;
  const modify = { addLabelIds: [labelId] };
  if (useSec) {
    await gmailApiCall('POST', GMAIL_API_BASE + '/messages/' + messageId + '/modify', modify);
  } else {
    await _gmailOfiApi('POST', GMAIL_API_BASE + '/messages/' + messageId + '/modify', modify);
  }
}

async function gmailMarkAsRead(messageId) {
  if (!messageId || !gmailIsTokenValid()) return;
  try {
    // Use cached label ID or fetch it
    if (!_gmailRadicadoLabelId) {
      try { _gmailRadicadoLabelId = await gmailGetOrCreateLabel(GMAIL_RADICADO_LABEL); } catch(e) { console.warn('Label get:', e.message); }
    }
    var modify = { removeLabelIds: ['UNREAD'] };
    if (_gmailRadicadoLabelId) modify.addLabelIds = [_gmailRadicadoLabelId];
    await gmailApiCall('POST', GMAIL_API_BASE + '/messages/' + messageId + '/modify', modify);
    // Actualizar estado local
    const msg = _gmailMessages.find(function(m) { return m.id === messageId; });
    if (msg) {
      if (!Array.isArray(msg.labelIds)) msg.labelIds = [];
      msg.labelIds = msg.labelIds.filter(function(l) { return l !== 'UNREAD'; });
      if (_gmailRadicadoLabelId && !msg.labelIds.includes(_gmailRadicadoLabelId)) msg.labelIds.push(_gmailRadicadoLabelId);
      renderGmailInboxList();
      updateUnreadCount();
    }
  } catch (e) {
    console.warn('gmailMarkAsRead error:', e.message);
    // Detect scope/permission error and prompt reconnection
    if (e.message && (e.message.includes('403') || e.message.toLowerCase().includes('scope'))) {
      notif('⚠️ Sin permiso para etiquetar en Gmail. Haga clic en Reconectar para actualizar permisos.', 'warn');
      gmailSetToken('');
      updateGmailConnectBtn();
    }
  }
}

async function gmailGetMessage(id) {
  return gmailApiCall('GET', GMAIL_API_BASE + '/messages/' + id + '?format=full');
}

// ----------------------------------------------------------------
// Email parsing helpers
// ----------------------------------------------------------------
function gmailDecodeBase64url(str) {
  if (!str) return '';
  try {
    const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  } catch (e) {
    try { return atob(str.replace(/-/g, '+').replace(/_/g, '/')); }
    catch (e2) { return ''; }
  }
}

function gmailGetHeader(headers, name) {
  if (!Array.isArray(headers)) return '';
  const h = headers.find(x => x.name && x.name.toLowerCase() === name.toLowerCase());
  return h ? (h.value || '') : '';
}

function gmailExtractParts(payload) {
  const result = { textHtml: '', textPlain: '', attachments: [] };
  const htmlParts = [];
  const plainParts = [];
  if (!payload) return result;
  function walk(p) {
    if (!p) return;
    const mime = (p.mimeType || '').toLowerCase();
    if (p.filename && p.filename.length > 0 && p.body) {
      result.attachments.push({
        filename: p.filename,
        mimeType: p.mimeType || 'application/octet-stream',
        attachmentId: (p.body.attachmentId || ''),
        size: (p.body.size || 0)
      });
    } else if (mime === 'text/html' && p.body && p.body.data) {
      htmlParts.push(gmailDecodeBase64url(p.body.data));
    } else if (mime === 'text/plain' && p.body && p.body.data) {
      plainParts.push(gmailDecodeBase64url(p.body.data));
    }
    if (Array.isArray(p.parts)) p.parts.forEach(walk);
  }
  walk(payload);
  if (htmlParts.length) {
    htmlParts.sort(function(a, b) { return b.length - a.length; });
    result.textHtml = htmlParts[0];
  }
  if (plainParts.length) {
    plainParts.sort(function(a, b) { return b.length - a.length; });
    result.textPlain = plainParts[0];
  }
  return result;
}

function gmailParseFrom(fromHeader) {
  if (!fromHeader) return { name: '', email: '' };
  const raw = String(fromHeader).replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
  const angle = raw.match(/^(.*?)\s*<([^<>\s]+@[^<>\s]+)>/);
  if (angle) {
    return {
      name: String(angle[1] || '').trim().replace(/^"|"$/g, ''),
      email: String(angle[2] || '').trim().toLowerCase()
    };
  }
  const bare = raw.match(/[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}/i);
  if (bare) {
    const email = bare[0].toLowerCase();
    const name = raw.replace(bare[0], '').replace(/[<>]/g, '').trim();
    return { name: name, email: email };
  }
  return { name: raw, email: '' };
}
/** Extrae dirección de correo de un header From / Reply-To (soporta pliegues y sin < >). */
function gmailExtractEmailAddress(headerVal) {
  const s = String(headerVal || '').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  const angle = s.match(/<([^<>\s]+@[^<>\s]+)>/);
  if (angle) return String(angle[1] || '').trim().toLowerCase();
  const bare = s.match(/[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}/i);
  return bare ? bare[0].toLowerCase() : '';
}
/** Correo de la bandeja propia (cdaguaviare1) — no es el del solicitante. */
function gmailEsCorreoBandejaPropia(email) {
  const e = String(email || '').trim().toLowerCase();
  if (!e) return false;
  return e === 'cdaguaviare1@gmail.com' || e === 'cdaguaviare@gmail.com';
}
/** Lista de correos únicos en un texto (cuerpo / firma). */
function gmailExtractEmailsFromText(text) {
  const s = String(text || '');
  if (!s) return [];
  const re = /[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}/gi;
  const out = [];
  const seen = {};
  let m;
  while ((m = re.exec(s)) !== null) {
    const e = String(m[0] || '').toLowerCase();
    if (!e || seen[e] || gmailEsCorreoBandejaPropia(e)) continue;
    seen[e] = true;
    out.push(e);
  }
  return out;
}
function gmailExtractPhoneFromText(text) {
  const s = String(text || '').replace(/\u00a0/g, ' ');
  if (!s) return '';
  const m = s.match(/(?:^|[^\d])((?:3\d{2}|60\d|1\d{2})\s*\d{3}\s*\d{4})(?:[^\d]|$)/);
  if (!m) return '';
  return String(m[1] || '').replace(/\s+/g, '').trim();
}
/**
 * Remitente para prediligenciar radicación.
 * Usa el correo con el que llegó el mensaje a la bandeja (From), luego Reply-To / Sender,
 * y si falta (o es la bandeja propia) el primer correo del cuerpo/firma.
 * La secretaría puede ajustarlo después en el formulario.
 */
function gmailRemitenteParaRadicar(msg) {
  const headers = (msg && msg.payload && msg.payload.headers) || [];
  const fromHdr = gmailGetHeader(headers, 'from');
  const replyHdr = gmailGetHeader(headers, 'reply-to');
  const senderHdr = gmailGetHeader(headers, 'sender');
  const returnHdr = gmailGetHeader(headers, 'return-path');
  const parsed = gmailParseFrom(fromHdr);
  const fromEmail = gmailExtractEmailAddress(fromHdr) || parsed.email || '';
  const replyEmail = gmailExtractEmailAddress(replyHdr);
  const senderEmail = gmailExtractEmailAddress(senderHdr);
  const returnEmail = gmailExtractEmailAddress(returnHdr);

  function pickUsable(em) {
    const e = String(em || '').trim().toLowerCase();
    if (!e || e.indexOf('@') < 0) return '';
    if (gmailEsCorreoBandejaPropia(e)) return '';
    return e;
  }

  let email = pickUsable(fromEmail) || pickUsable(replyEmail) || pickUsable(senderEmail) || pickUsable(returnEmail);

  if (!email) {
    const parts = typeof gmailExtractParts === 'function' ? gmailExtractParts(msg.payload) : {};
    const blob = [
      parts.textPlain || '',
      String(parts.textHtml || '').replace(/<[^>]+>/g, ' '),
      msg && msg.snippet ? msg.snippet : ''
    ].join('\n');
    const found = gmailExtractEmailsFromText(blob);
    if (found.length) email = found[0];
  }

  let name = parsed.name || '';
  if (gmailEsCorreoBandejaPropia(fromEmail) || /corporaci[oó]n\s+cda|cda\s*dsgv/i.test(name)) {
    name = '';
  }

  let phone = '';
  try {
    const parts2 = typeof gmailExtractParts === 'function' ? gmailExtractParts(msg.payload) : {};
    const blob2 = (parts2.textPlain || '') + '\n' + String(parts2.textHtml || '').replace(/<[^>]+>/g, ' ');
    phone = gmailExtractPhoneFromText(blob2);
  } catch (ePh) {}

  return { name: name, email: email, phone: phone };
}
/** Escribe el correo en el formulario de radicación (campo editable). */
function gmailSetSecPnCorreo(email) {
  const el = document.getElementById('sec-pn-correo');
  if (!el) return false;
  const v = String(email || '').trim().toLowerCase();
  el.disabled = false;
  el.readOnly = false;
  el.value = v;
  try {
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  } catch (eEv) {}
  return !!v;
}
window.gmailExtractEmailAddress = gmailExtractEmailAddress;
window.gmailEsCorreoBandejaPropia = gmailEsCorreoBandejaPropia;
window.gmailRemitenteParaRadicar = gmailRemitenteParaRadicar;
window.gmailSetSecPnCorreo = gmailSetSecPnCorreo;

function gmailFmtDate(dateStr) {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }) +
      ' ' + d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
  } catch (e) { return dateStr; }
}

function gmailMsgBodyHtmlForView(parts) {
  parts = parts || {};
  if (parts.textHtml) {
    const safe = (typeof DOMPurify !== 'undefined')
      ? DOMPurify.sanitize(parts.textHtml, { USE_PROFILES: { html: true }, ADD_ATTR: ['target', 'style', 'class'] })
      : parts.textHtml;
    return '<div class="gmail-msg-body sec-split-email-body">' + safe + '</div>';
  }
  if (parts.textPlain) {
    return '<pre class="gmail-msg-body gm-msg-plain sec-split-email-body">' + escTextarea(parts.textPlain) + '</pre>';
  }
  return '<div class="gmail-msg-body sec-split-email-body" style="color:var(--tx3)">(Sin contenido visible en el correo)</div>';
}

function gmailSplitAttsHtml(msg, atts, chipPrefix) {
  chipPrefix = chipPrefix || 'split-chip-';
  if (!atts || !atts.length) return '';
  return '<span style="font-weight:600;font-size:12px;flex-shrink:0">Adjuntos (' + atts.length + '):</span> ' +
    atts.map(function(a) {
      var sizeStr = a.size > 1024 ? Math.round(a.size / 1024) + ' KB' : (a.size || '?') + ' B';
      var isImg = (a.mimeType || '').startsWith('image/');
      var ico = isImg ? '🖼️' : ((a.mimeType || '').includes('pdf') ? '📄' : '📎');
      if (a.attachmentId) {
        return '<button id="' + chipPrefix + escAttr(a.attachmentId) + '" class="gmail-att-chip" ' +
          'onclick="openSplitAttViewer(\'' + escAttr(msg.id) + '\',\'' + escAttr(a.attachmentId) + '\',\'' + escAttr(a.filename) + '\',\'' + escAttr(a.mimeType || '') + '\')" ' +
          'title="' + escAttr(a.filename) + ' (' + sizeStr + ')">' +
          '<span class="att-ico">' + ico + '</span>' +
          '<span class="att-name">' + escAttr(a.filename) + '</span>' +
          '<em class="att-size">(' + sizeStr + ')</em>' +
          '</button>';
      }
      return '<span class="gmail-att-chip"><span class="att-ico">' + ico + '</span><span class="att-name">' + escAttr(a.filename) + '</span></span>';
    }).join('');
}

function renderSecEmailPanel(msg) {
  if (!msg) return;
  var headers = (msg.payload && msg.payload.headers) || [];
  var from = gmailParseFrom(gmailGetHeader(headers, 'from'));
  var to = gmailGetHeader(headers, 'to') || '';
  var cc = gmailGetHeader(headers, 'cc') || '';
  var subject = gmailGetHeader(headers, 'subject') || '(Sin asunto)';
  var date = gmailFmtDate(gmailGetHeader(headers, 'date') || '');
  var parts = gmailExtractParts(msg.payload);
  var atts = parts.attachments || [];

  var fromEl = document.getElementById('sec-email-panel-from');
  var dateEl = document.getElementById('sec-email-panel-date');
  var subjectEl = document.getElementById('sec-email-panel-subject');
  var metaEl = document.getElementById('sec-email-panel-meta');
  if (fromEl) {
    fromEl.innerHTML = 'De: <strong>' + escAttr(from.name || from.email || 'Remitente desconocido') + '</strong>' +
      (from.email ? ' <span style="font-weight:400;color:var(--tx2)">&lt;' + escAttr(from.email) + '&gt;</span>' : '');
  }
  if (dateEl) dateEl.textContent = date;
  if (subjectEl) subjectEl.textContent = subject;
  if (metaEl) {
    var meta = [];
    if (to) meta.push('Para: ' + escAttr(to));
    if (cc) meta.push('Cc: ' + escAttr(cc));
    metaEl.innerHTML = meta.length ? meta.join(' · ') : '';
    metaEl.style.display = meta.length ? '' : 'none';
  }

  var attsEl = document.getElementById('sec-email-panel-atts');
  if (attsEl) {
    if (atts.length) {
      attsEl.style.display = '';
      attsEl.innerHTML = gmailSplitAttsHtml(msg, atts, 'split-chip-');
    } else {
      attsEl.style.display = 'none';
      attsEl.innerHTML = '';
    }
  }

  var bodyEl = document.getElementById('sec-email-panel-body');
  if (bodyEl) bodyEl.innerHTML = gmailMsgBodyHtmlForView(parts);

  var emailPanel = document.getElementById('sec-email-panel');
  var split = document.getElementById('sec-radicar-split');
  if (emailPanel) emailPanel.classList.add('active');
  if (split) split.classList.add('split-active');
  closeSplitAttViewer();
}

function activarSplitRadicacionEmail(msg) {
  if (!msg) return;
  renderSecEmailPanel(msg);
  var split = document.getElementById('sec-radicar-split');
  if (split) split.scrollIntoView({ behavior: 'smooth', block: 'start' });
  var bodyEl = document.getElementById('sec-email-panel-body');
  if (bodyEl) bodyEl.scrollTop = 0;
}

function gmailMsgHasAttachments(msg) {
  if (!msg || !msg.payload) return false;
  function check(parts) {
    if (!Array.isArray(parts)) return false;
    return parts.some(p => (p.filename && p.filename.length > 0) || check(p.parts));
  }
  return check(msg.payload.parts);
}

// ----------------------------------------------------------------
// Gmail API — attachments
// ----------------------------------------------------------------
async function gmailGetAttachment(messageId, attachmentId) {
  const data = await gmailApiCall('GET',
    GMAIL_API_BASE + '/messages/' + messageId + '/attachments/' + attachmentId);
  return data.data; // base64url encoded
}

var _gmailAttViewerUrl = ''; // blob URL actual para liberar al cerrar

function gmailCloseAttViewer() {
  var panel = document.getElementById('gmail-att-viewer');
  if (panel) panel.classList.remove('open');
  if (_gmailAttViewerUrl) { URL.revokeObjectURL(_gmailAttViewerUrl); _gmailAttViewerUrl = ''; }
  var body = document.getElementById('gmail-att-viewer-body');
  if (body) body.innerHTML = '';
}

// ----------------------------------------------------------------
// Helpers — detección y visualización de archivos Office
// ----------------------------------------------------------------
function _gmailIsOfficeFile(filename, mime) {
  var ext = (filename || '').toLowerCase().split('.').pop();
  var officeExts = ['doc','docx','xls','xlsx','ppt','pptx','odt','ods','odp'];
  var officeMimes = [
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.oasis.opendocument.text',
    'application/vnd.oasis.opendocument.spreadsheet',
    'application/vnd.oasis.opendocument.presentation'
  ];
  return officeExts.includes(ext) || officeMimes.includes(mime || '');
}
function _gmailOfficeLoadingHtml(filename, dlUrl) {
  return '<div style="padding:24px;text-align:center;color:var(--tx2);display:flex;flex-direction:column;align-items:center;gap:10px;height:100%;justify-content:center">' +
    '<div style="font-size:36px">📄</div>' +
    '<div style="font-weight:600">' + escAttr(filename) + '</div>' +
    '<div style="font-size:12px">Subiendo a Drive para previsualizar…</div>' +
    '<div class="gmail-loading" style="margin-top:4px"></div>' +
    '<a href="' + escAttr(dlUrl) + '" download="' + escAttr(filename) + '" class="btn bsm" style="margin-top:8px">⬇ Descargar mientras espera</a>' +
    '</div>';
}
function _gmailOfficeDownloadHtml(filename, dlUrl) {
  return '<div style="padding:24px;text-align:center;color:var(--tx2);display:flex;flex-direction:column;align-items:center;gap:10px;height:100%;justify-content:center">' +
    '<div style="font-size:36px">📄</div>' +
    '<div style="font-weight:600">' + escAttr(filename) + '</div>' +
    '<div style="font-size:12px">No se pudo generar la previsualización. Descargue el archivo para abrirlo.</div>' +
    '<a href="' + escAttr(dlUrl) + '" download="' + escAttr(filename) + '" class="btn bp bsm" style="margin-top:8px">⬇ Descargar</a>' +
    '</div>';
}

// Abre un adjunto en el panel lateral (PDF en iframe, imágenes inline, resto en nueva pestaña)
async function gmailViewAttachment(msgId, attId, filename, mimeType) {
  if (!gmailIsTokenValid()) { notif('Reconecte la bandeja para ver adjuntos', 'err'); return; }
  var chipEl = document.getElementById('att-chip-' + attId);
  var origContent = chipEl ? chipEl.innerHTML : '';
  if (chipEl) { chipEl.innerHTML = '⏳ Cargando…'; chipEl.style.opacity = '0.6'; }
  try {
    var b64url = await gmailGetAttachment(msgId, attId);
    var b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
    var binary = atob(b64);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    var mime = mimeType || 'application/octet-stream';
    var blob = new Blob([bytes], { type: mime });
    if (_gmailAttViewerUrl) URL.revokeObjectURL(_gmailAttViewerUrl);
    _gmailAttViewerUrl = URL.createObjectURL(blob);

    // Actualizar panel lateral
    var title = document.getElementById('gmail-att-viewer-title');
    if (title) title.textContent = filename;
    var dlLink = document.getElementById('gmail-att-viewer-dl');
    if (dlLink) { dlLink.href = _gmailAttViewerUrl; dlLink.download = filename; dlLink.style.display = 'inline-flex'; }
    var viewBody = document.getElementById('gmail-att-viewer-body');
    if (viewBody) {
      var isImg = mime.startsWith('image/');
      var isPdf = mime === 'application/pdf' || filename.toLowerCase().endsWith('.pdf');
      if (isPdf) {
        viewBody.innerHTML = '<iframe src="' + escAttr(_gmailAttViewerUrl) + '" style="flex:1;width:100%;border:none;height:100%" title="' + escAttr(filename) + '"></iframe>';
      } else if (isImg) {
        viewBody.innerHTML = '<div style="overflow:auto;padding:16px;display:flex;justify-content:center;align-items:flex-start;height:100%"><img src="' + escAttr(_gmailAttViewerUrl) + '" alt="' + escAttr(filename) + '" style="max-width:100%;border-radius:4px;box-shadow:0 2px 8px rgba(0,0,0,.2)"></div>';
      } else if (_gmailIsOfficeFile(filename, mime)) {
        // Office: subir a Drive y mostrar en visor de Google Docs
        viewBody.innerHTML = _gmailOfficeLoadingHtml(filename, _gmailAttViewerUrl);
        var panel = document.getElementById('gmail-att-viewer');
        if (panel) panel.classList.add('open');
        try {
          var driveFileFs = await driveUploadFile(filename, mime, b64url);
          if (driveFileFs && driveFileFs.id) {
            var viewUrlFs = 'https://drive.google.com/file/d/' + driveFileFs.id + '/preview';
            viewBody.innerHTML = '<iframe src="' + escAttr(viewUrlFs) + '" style="flex:1;width:100%;border:none;height:100%" title="' + escAttr(filename) + '" allow="autoplay"></iframe>';
          } else { throw new Error('Sin ID'); }
        } catch (offErrFs) {
          viewBody.innerHTML = _gmailOfficeDownloadHtml(filename, _gmailAttViewerUrl);
        }
        return;
      } else {
        // Tipo no previsualizable: ofrecer descarga
        viewBody.innerHTML = '<div style="padding:24px;text-align:center;color:var(--tx2)"><div style="font-size:40px;margin-bottom:12px">📎</div><div style="font-weight:600;margin-bottom:8px">' + escAttr(filename) + '</div><div style="font-size:12px;margin-bottom:16px">Este tipo de archivo no puede previsualizarse directamente.</div><a href="' + escAttr(_gmailAttViewerUrl) + '" download="' + escAttr(filename) + '" class="btn bp bsm">⬇ Descargar</a></div>';
      }
    }
    var panel = document.getElementById('gmail-att-viewer');
    if (panel) panel.classList.add('open');
  } catch (e) {
    notif('Error al abrir adjunto: ' + e.message, 'err');
  } finally {
    if (chipEl) { chipEl.innerHTML = origContent; chipEl.style.opacity = ''; }
  }
}

// ----------------------------------------------------------------
// Drive API — upload y compartir
// ----------------------------------------------------------------
async function getOrCreateDriveFolder(folderName) {
  // Cache folder ID in sessionStorage to avoid repeated searches
  const cacheKey = 'sst_drive_folder_' + folderName.replace(/\s/g, '_');
  try {
    const cached = sessionStorage.getItem(cacheKey);
    if (cached) return cached;
  } catch (e) {}
  const token = gmailGetToken();
  const searchUrl = DRIVE_API_BASE + '/files?q=' +
    encodeURIComponent('name="' + folderName + '" and mimeType="application/vnd.google-apps.folder" and trashed=false') +
    '&fields=files(id,name)';
  const searchRes = await fetch(searchUrl, { headers: { 'Authorization': 'Bearer ' + token } });
  const searchData = await searchRes.json();
  let folderId;
  if (searchData.files && searchData.files.length > 0) {
    folderId = searchData.files[0].id;
  } else {
    const createRes = await fetch(DRIVE_API_BASE + '/files', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: folderName, mimeType: 'application/vnd.google-apps.folder' })
    });
    const folder = await createRes.json();
    folderId = folder.id;
  }
  try { sessionStorage.setItem(cacheKey, folderId); } catch (e) {}
  return folderId;
}

async function driveUploadFile(filename, mimeType, base64urlData) {
  const token = gmailGetToken();
  if (!token) throw new Error('Sin token Drive');
  // Get or create destination folder
  let folderId = '';
  try { folderId = await getOrCreateDriveFolder('PQRSD - Adjuntos CDA'); } catch (e) { console.warn('Drive folder:', e.message); }
  const b64 = base64urlData.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const blob = new Blob([bytes], { type: mimeType });
  filename = _driveNombreArchivoPlano(filename) || 'archivo';
  const metadata = { name: filename, mimeType: mimeType };
  if (folderId) metadata.parents = [folderId];
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', blob);
  const uploadRes = await fetch(DRIVE_UPLOAD_URL, {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + token },
    body: form
  });
  if (!uploadRes.ok) {
    const txt = await uploadRes.text().catch(function() { return ''; });
    throw new Error('Drive upload ' + uploadRes.status + ': ' + txt.slice(0, 120));
  }
  const file = await uploadRes.json();
  // Make publicly readable (anyone with the link)
  await fetch(DRIVE_API_BASE + '/files/' + file.id + '/permissions', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'reader', type: 'anyone' })
  });
  return {
    fileId: file.id,
    driveLink: 'https://drive.google.com/file/d/' + file.id + '/view',
    nombre: filename
  };
}

// ----------------------------------------------------------------
// Drive institucional — carpeta raíz compartida de cdaguaviare1
// Todas las subidas PQRSD de Guaviare van aquí (oficinas + NCA + secretaría).
// Guainía y Vaupés usan links manuales (su propio Drive).
// La carpeta raíz debe compartirse con EDITOR para cada correo de oficina.
// ----------------------------------------------------------------
// DRIVE_ROOT_PQRSD_ID → constants.js (PDF/anexos; Radicacion/año/mes/medio)
// Carpeta raíz chat interno (cdaguaviare1@gmail.com, retención 30 días):
// https://drive.google.com/drive/folders/1xkB43Cay54_Qxu0EvJYcHiyHqJpF_bSU
const DRIVE_ROOT_CHAT_ID = (typeof CHAT_DRIVE_FOLDER_ID !== 'undefined' && CHAT_DRIVE_FOLDER_ID)
  ? CHAT_DRIVE_FOLDER_ID : '1xkB43Cay54_Qxu0EvJYcHiyHqJpF_bSU';
// Carpeta raíz Expedientes (cdaguaviare1@gmail.com) — actividades de trámites Guaviare:
// https://drive.google.com/drive/folders/1A_UQZ-M22SA8xSKAwU20WtsvGghDYDzQ
const DRIVE_ROOT_EXPEDIENTES_ID = '1A_UQZ-M22SA8xSKAwU20WtsvGghDYDzQ';
// DRIVE_ROOT_RECURSOS_ID → constants.js (no redeclarar: rompe la carga de este script)

/** Carpetas raíz institucionales a compartir como editor con usuarios autorizados. */
function driveInstitutionalRootFolderIds() {
  const ids = [];
  if (typeof DRIVE_ROOT_EXPEDIENTES_ID !== 'undefined' && DRIVE_ROOT_EXPEDIENTES_ID) ids.push(DRIVE_ROOT_EXPEDIENTES_ID);
  if (typeof DRIVE_ROOT_PQRSD_ID !== 'undefined' && DRIVE_ROOT_PQRSD_ID) ids.push(DRIVE_ROOT_PQRSD_ID);
  if (typeof DRIVE_ROOT_CHAT_ID !== 'undefined' && DRIVE_ROOT_CHAT_ID) ids.push(DRIVE_ROOT_CHAT_ID);
  if (typeof DRIVE_ROOT_RECURSOS_ID !== 'undefined' && DRIVE_ROOT_RECURSOS_ID) ids.push(DRIVE_ROOT_RECURSOS_ID);
  return [...new Set(ids.filter(Boolean))];
}

function driveUsuarioNecesitaEditorRaiz(u) {
  if (!u) return false;
  if (u.activo === false) return false;
  const rol = String(u.rol || '').trim();
  if (!rol || rol === 'ciudadano') return false;
  return true;
}

async function driveListFolderPermissions(token, folderId) {
  if (!token || !folderId) return [];
  const url = DRIVE_API_BASE + '/files/' + encodeURIComponent(folderId) +
    '/permissions?supportsAllDrives=true&fields=permissions(id,emailAddress,role,type,displayName)&pageSize=100';
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
  if (!res.ok) {
    const t = await res.text().catch(function() { return ''; });
    throw new Error('Listar permisos Drive ' + res.status + ': ' + t.slice(0, 100));
  }
  const data = await res.json();
  return data.permissions || [];
}

/** Otorga rol writer (editor) a un correo en una carpeta. Idempotente si ya existe. */
async function driveGrantEditorOnFolder(token, folderId, email) {
  email = String(email || '').trim().toLowerCase();
  if (!token || !folderId || !email) return { ok: false, reason: 'params' };
  try {
    const perms = await driveListFolderPermissions(token, folderId);
    const existing = perms.find(function(p) {
      return p && p.type === 'user' && String(p.emailAddress || '').toLowerCase() === email;
    });
    if (existing) {
      if (existing.role === 'writer' || existing.role === 'organizer' || existing.role === 'fileOrganizer' || existing.role === 'owner') {
        return { ok: true, already: true, permissionId: existing.id };
      }
      // Actualizar a writer
      const up = await fetch(DRIVE_API_BASE + '/files/' + encodeURIComponent(folderId) +
        '/permissions/' + encodeURIComponent(existing.id) + '?supportsAllDrives=true', {
        method: 'PATCH',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'writer' })
      });
      if (!up.ok) {
        const t = await up.text().catch(function() { return ''; });
        throw new Error('Actualizar permiso ' + up.status + ': ' + t.slice(0, 80));
      }
      return { ok: true, updated: true, permissionId: existing.id };
    }
    const cr = await fetch(DRIVE_API_BASE + '/files/' + encodeURIComponent(folderId) +
      '/permissions?supportsAllDrives=true&sendNotificationEmail=false', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'user', role: 'writer', emailAddress: email })
    });
    if (!cr.ok) {
      const t = await cr.text().catch(function() { return ''; });
      throw new Error('Crear permiso ' + cr.status + ': ' + t.slice(0, 100));
    }
    const created = await cr.json();
    return { ok: true, created: true, permissionId: created.id };
  } catch (err) {
    console.warn('driveGrantEditorOnFolder:', folderId, email, err);
    return { ok: false, reason: String(err && err.message || err) };
  }
}

async function driveRevokeUserOnFolder(token, folderId, email) {
  email = String(email || '').trim().toLowerCase();
  if (!token || !folderId || !email) return { ok: false, reason: 'params' };
  try {
    const perms = await driveListFolderPermissions(token, folderId);
    const existing = perms.find(function(p) {
      return p && p.type === 'user' && String(p.emailAddress || '').toLowerCase() === email
        && p.role !== 'owner';
    });
    if (!existing) return { ok: true, already: true };
    const del = await fetch(DRIVE_API_BASE + '/files/' + encodeURIComponent(folderId) +
      '/permissions/' + encodeURIComponent(existing.id) + '?supportsAllDrives=true', {
      method: 'DELETE',
      headers: { Authorization: 'Bearer ' + token }
    });
    if (!del.ok && del.status !== 404) {
      const t = await del.text().catch(function() { return ''; });
      throw new Error('Revocar permiso ' + del.status + ': ' + t.slice(0, 80));
    }
    return { ok: true, revoked: true };
  } catch (err) {
    console.warn('driveRevokeUserOnFolder:', folderId, email, err);
    return { ok: false, reason: String(err && err.message || err) };
  }
}

/**
 * Token capaz de gestionar permisos de las carpetas raíz (cuenta dueña / Secretaría).
 */
function _driveGetOwnerManageToken() {
  return _driveGetSecretariaToken() || '';
}

/**
 * Otorga editor en carpetas raíz institucionales al correo autorizado.
 * Requiere Gmail de Secretaría (dueña del Drive) conectado.
 */
async function driveGrantEditorRootsForEmail(email) {
  email = String(email || '').trim().toLowerCase();
  if (!email) return { ok: false, reason: 'sin_email' };
  const token = _driveGetOwnerManageToken();
  if (!token) {
    return {
      ok: false,
      reason: 'sin_token_owner',
      msg: 'Conecte el Gmail de Secretaría (cuenta dueña del Drive) para compartir automáticamente, o hágalo a mano.'
    };
  }
  const roots = driveInstitutionalRootFolderIds();
  const results = [];
  let okAll = true;
  for (let i = 0; i < roots.length; i++) {
    const r = await driveGrantEditorOnFolder(token, roots[i], email);
    results.push({ folderId: roots[i], ...r });
    if (!r.ok) okAll = false;
  }
  return { ok: okAll, results: results, email: email };
}

async function driveRevokeEditorRootsForEmail(email) {
  email = String(email || '').trim().toLowerCase();
  if (!email) return { ok: false, reason: 'sin_email' };
  const token = _driveGetOwnerManageToken();
  if (!token) {
    return {
      ok: false,
      reason: 'sin_token_owner',
      msg: 'Conecte el Gmail de Secretaría para revocar permisos Drive, o revóquelos a mano en la carpeta.'
    };
  }
  const roots = driveInstitutionalRootFolderIds();
  const results = [];
  let okAll = true;
  for (let i = 0; i < roots.length; i++) {
    const r = await driveRevokeUserOnFolder(token, roots[i], email);
    results.push({ folderId: roots[i], ...r });
    if (!r.ok) okAll = false;
  }
  return { ok: okAll, results: results, email: email };
}

/** Comprueba si el token actual puede leer/usar una carpeta raíz (editor o superior). */
async function driveProbeRootFolderAccess(folderId) {
  const token = _driveGetBestToken();
  if (!token || !folderId) return { ok: false, reason: 'sin_token' };
  try {
    const res = await fetch(DRIVE_API_BASE + '/files/' + encodeURIComponent(folderId) +
      '?fields=id,name,capabilities' + _DRIVE_API_QS, {
      headers: { Authorization: 'Bearer ' + token }
    });
    if (res.status === 403 || res.status === 404) {
      return { ok: false, reason: 'sin_acceso', status: res.status };
    }
    if (!res.ok) {
      return { ok: false, reason: 'error_' + res.status, status: res.status };
    }
    const data = await res.json();
    const can = data && data.capabilities;
    // Puede listar; para subir hace falta addChildren o similar
    if (can && can.canAddChildren === false && can.canEdit === false) {
      return { ok: false, reason: 'sin_editor', status: 200 };
    }
    return { ok: true, folderId: folderId };
  } catch (err) {
    return { ok: false, reason: String(err && err.message || err) };
  }
}

async function driveProbeInstitutionalRootAccess() {
  const expId = typeof DRIVE_ROOT_EXPEDIENTES_ID !== 'undefined' ? DRIVE_ROOT_EXPEDIENTES_ID : '';
  if (!expId) return { ok: true, skipped: true };
  return driveProbeRootFolderAccess(expId);
}

/**
 * Aviso al fallar una carga por falta de permisos Drive (solo en el momento de subir).
 * No invocar al conectar Gmail.
 */
function alertSinAccesoCarpetaRaizDrive(detail) {
  if (typeof alertErrorDriveAdjunto === 'function') {
    alertErrorDriveAdjunto(detail || { message: 'sin_acceso_drive' });
    return;
  }
  const msg = 'No se puede cargar el archivo: no tiene permisos de Drive. Contacte con el administrador.';
  if (typeof notif === 'function') notif(msg, 'err');
}

window.driveGrantEditorRootsForEmail = driveGrantEditorRootsForEmail;
window.driveRevokeEditorRootsForEmail = driveRevokeEditorRootsForEmail;
window.driveProbeInstitutionalRootAccess = driveProbeInstitutionalRootAccess;
window.alertSinAccesoCarpetaRaizDrive = alertSinAccesoCarpetaRaizDrive;
window.driveUsuarioNecesitaEditorRaiz = driveUsuarioNecesitaEditorRaiz;

// Nombres de carpeta mensual (índice = getMonth()).
const DRIVE_MESES_ES = ['01-Enero','02-Febrero','03-Marzo','04-Abril','05-Mayo','06-Junio','07-Julio','08-Agosto','09-Septiembre','10-Octubre','11-Noviembre','12-Diciembre'];

// Obtiene el mejor token disponible para subir al Drive institucional.
// Prioridad: secretaria (cdaguaviare1) > token de oficina conectada (NCA, VITAL, etc.).
function _driveGetSecretariaToken() {
  const secTok = typeof gmailGetToken === 'function' ? gmailGetToken() : '';
  if (secTok && typeof gmailIsTokenValid === 'function' && gmailIsTokenValid()) return secTok;
  return '';
}
function _driveGetBestToken() {
  const secTok = _driveGetSecretariaToken();
  if (secTok) return secTok;
  const ofiTok = typeof gmailOfiGetToken === 'function' ? gmailOfiGetToken() : '';
  if (ofiTok && typeof gmailOfiIsTokenValid === 'function' && gmailOfiIsTokenValid()) return ofiTok;
  return '';
}
/**
 * Token para subir a Drive institucional / carpetas compartidas.
 * Cualquier cuenta conectada (Secretaría u oficina) con permiso de editor sirve;
 * no exige que Secretaría esté en línea si NCA/oficina ya tiene token.
 */
function _driveGetPqrsUploadToken(expRef) {
  return _driveGetBestToken();
}
function _drivePqrsExpTieneCarpetas(expRef) {
  return !!(expRef && expRef._pqrs_drive_solicitud_folder_id && expRef._pqrs_drive_respuesta_folder_id);
}

// Devuelve true si el depto activo es Guaviare (usa Drive institucional).
function _driveEsGuaviare() {
  const d = typeof deptoActivo !== 'undefined' ? deptoActivo : '';
  if (d === 'guaviare' || d === 'secretaria' || d === 'oap_deguv' ||
      d === 'rn_deguv' || d === 'admin_deguv' || d === 'ds_deguv') return true;
  // Módulo Responsables: cuenta real O admin eligiendo rol/nombre en el selector.
  // Antes solo rolSesion==='responsables'; admin queda en rolSesion=admin y
  // deptoActivo=responsables → no se mostraba 📎 Seleccionar archivo / Anexos.
  const modoResp = d === 'responsables'
    || (typeof esModoResponsable === 'function' && esModoResponsable())
    || (typeof rolSesion !== 'undefined' && rolSesion === 'responsables');
  if (!modoResp) return false;
  let op = '';
  if (typeof getDeptoOperativo === 'function') op = String(getDeptoOperativo() || '').trim();
  if (!op && typeof deptoCfg !== 'undefined') op = String(deptoCfg || '').trim();
  if (op === 'guainia' || op === 'vaupes') return false;
  return !op || op === 'guaviare';
}

// Expedientes Guaviare (excluye Guainía y Vaupés).
function _driveExpedienteEsGuaviare(e) {
  if (!_driveEsGuaviare()) return false;
  // Informes de contrato van a Recursos, sin importar el departamento
  if (e && e._contrato_informe) return true;
  const d = e && e._depto ? String(e._depto).trim().toLowerCase() : '';
  if (d === 'guainia' || d === 'vaupes') return false;
  return true;
}

function _driveSlug(s, maxLen) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .slice(0, maxLen || 25) || 'doc';
}

function _driveSafeFolderName(s, maxLen) {
  return String(s || '').replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim()
    .slice(0, maxLen || 30) || 'sin-nombre';
}

/**
 * Nombre de archivo Drive sin tildes/ñ ni guiones bajos (_ → espacio); otras plataformas los rechazan.
 * Conserva el guion (-): forma parte del número de expediente (PAF-0009-21).
 * Nombre en MAYÚSCULAS; la extensión queda en minúscula (.pdf).
 */
function _driveNombreArchivoPlano(s) {
  const n = String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/_+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+(\.[a-zA-Z0-9]{1,8})$/, '$1')
    .trim();
  const m = n.match(/^(.*\S)(\.[a-zA-Z0-9]{1,8})$/);
  return m ? (m[1].toUpperCase() + m[2].toLowerCase()) : n.toUpperCase();
}
window._driveNombreArchivoPlano = _driveNombreArchivoPlano;

/** Estado legible para el nombre en Drive (PR, por corregir, AP…); '' si no aplica. */
function _driveEstadoLegible(estado) {
  const est = String(estado || '').toLowerCase();
  if (est === 'guia_correccion' || est === 'guia') return 'guia';
  if (est === 'aprobado' || est === 'ok' || est === 'atendido' || est === 'cerrado' || est === 'notificado') return 'AP';
  if (est === 'corregir' || est === 'acorregir') return 'por corregir';
  if (est === 'por_firmar') return 'por firmar';
  if (est === 'por_firma') return 'por firma';
  if (est === 'por_notificar') return 'por notificar';
  if (est === 'revision') return 'PR';
  return '';
}
window._driveEstadoLegible = _driveEstadoLegible;

/** Nombre de archivo Drive: conserva espacios y guiones; quita caracteres ilegales, tildes y guiones bajos. */
function _driveSafeFileName(s, maxLen) {
  maxLen = maxLen || 180;
  let name = _driveNombreArchivoPlano(String(s || '').replace(/[\\/:*?"<>|]/g, '_'));
  if (!name) name = 'doc';
  const m = name.match(/\.([a-zA-Z0-9]{1,8})$/);
  const ext = m ? m[1] : '';
  const base = ext ? name.slice(0, -(ext.length + 1)).trim() : name;
  const room = Math.max(8, maxLen - (ext ? ext.length + 1 : 0));
  const safeBase = (base || 'doc').slice(0, room);
  return ext ? (safeBase + '.' + ext) : safeBase;
}

function _driveFileExt(origName, fallback) {
  const m = String(origName || '').match(/\.([a-zA-Z0-9]{1,8})$/);
  return m ? m[1].toLowerCase() : (fallback || 'pdf');
}

/** Tipo de documento legible sin palabras de enlace: «Resolución que aprueba» → «Resolucion aprueba». */
function _driveTipoDocCorto(s, maxLen) {
  const stop = { de: 1, del: 1, la: 1, las: 1, el: 1, los: 1, lo: 1, que: 1, y: 1, e: 1, en: 1, a: 1, al: 1 };
  const words = String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\- ]+/g, ' ').split(/\s+/)
    .filter(function(w) { return w && !stop[w.toLowerCase()]; });
  let out = '';
  for (let i = 0; i < words.length; i++) {
    const next = out ? out + ' ' + words[i] : words[i];
    if (next.length > (maxLen || 40)) break;
    out = next;
  }
  return out;
}

/**
 * Tipo del documento para el nombre en Drive: concepto (tipo), acto administrativo (tipo),
 * factura (tipo) o, si no hay registro, el nombre de la actividad.
 */
function _driveTipoDocumentoNombre(e, task) {
  const t = task || {};
  const act = String(t.actividad || t.desc || '').trim();
  const reg = typeof resolveActividadRegistroTipo === 'function' ? resolveActividadRegistroTipo(act) : '';
  const enStaging = String(t.id || '') === '_staging_' && typeof document !== 'undefined';
  const domVal = function(id) {
    if (!enStaging) return '';
    const el = document.getElementById(id);
    return el ? String(el.value || '').trim() : '';
  };
  let acto = String(t.actoTipo || t.tipoActo || '').trim() || domVal('entrega-reg-acto-tipo');
  if (!acto && e && t.actoAdminId && typeof findActoByAdminId === 'function') {
    const hitA = findActoByAdminId(e, t.actoAdminId);
    if (hitA && hitA.item && hitA.item.tipo) acto = String(hitA.item.tipo).trim();
  }
  if (acto) return _driveTipoDocCorto(acto);
  let conc = String(t.conceptoTipo || '').trim() || domVal('entrega-reg-concepto-tipo');
  if (!conc && e && t.conceptoReqId && typeof findConceptoByReqId === 'function') {
    const hitC = findConceptoByReqId(e, t.conceptoReqId);
    if (hitC && hitC.item && hitC.item.tipoConcepto) conc = String(hitC.item.tipoConcepto).trim();
  }
  if (!conc && e && reg === 'concepto' && t.id && typeof conceptosSegData === 'function') {
    const arr = conceptosSegData(e._conceptos_seg) || [];
    for (let i = arr.length - 1; i >= 0; i--) {
      if (arr[i] && String(arr[i].taskId || '') === String(t.id) && arr[i].tipoConcepto) { conc = String(arr[i].tipoConcepto).trim(); break; }
    }
  }
  if (conc) return _driveTipoDocCorto(conc);
  const facRefs = String(t.facturaRefs || t.facturaRef || '').split(',').map(function(x) { return x.trim(); }).filter(Boolean);
  if (e && (reg === 'factura' || facRefs.length) && typeof facturasData === 'function') {
    const facs = facturasData(e._facturas_extra) || [];
    let fTipo = '';
    for (let i = facs.length - 1; i >= 0; i--) {
      const f = facs[i];
      if (!f || !f.tipo) continue;
      if ((t.id && String(f.taskId || '') === String(t.id)) || (f.ref && facRefs.indexOf(String(f.ref).trim()) >= 0)) { fTipo = String(f.tipo).trim(); break; }
    }
    if (fTipo) return _driveTipoDocCorto(/^factura\b/i.test(fTipo) ? fTipo : ('Factura ' + fTipo));
  }
  return _driveTipoDocCorto(act) || 'DOCUMENTO';
}

/**
 * Nombre corto en Drive para soportes de expediente/actividad.
 * Sin fecha ni responsable (ya están en el sistema / se filtran ahí).
 * Formato: [ANEXON] {ESTADO} {EXP} {TIPO DOCUMENTO}.{ext}
 * No usar «proyeccion» en el nombre público (confunde: parece no aprobada).
 * Estado «AP» = aprobado / atendido / cerrado (con o sin notificación). «PR» = por revisar.
 * opts: { esAnexo, anexoN, soporte }
 */
function buildExpedienteDriveFilename(estado, e, task, responsable, origName, opts) {
  opts = opts || {};
  const exp = String(e && e._exp || '').trim().replace(/\s/g, '') || 'EXP';
  const act = _driveTipoDocumentoNombre(e, task);
  const ext = _driveFileExt(origName, 'pdf');
  const pref = _driveEstadoLegible(estado) || 'PR';
  const sop = opts.soporte || null;
  let anexoN = parseInt(opts.anexoN != null ? opts.anexoN : (sop && (sop.anexo_n || sop.anexoN)), 10) || 0;
  const esAnexo = !!(opts.esAnexo || opts.es_anexo || (sop && (sop.es_anexo || sop.esAnexo))
    || anexoN > 0
    || /(?:^|[-_\s])anexo[-_\s]?\d*/i.test(String(origName || ''))
    || /(?:^|[-_\s])A\d{1,3}(?:[-_.\s]|$)/i.test(String(origName || '')));
  if (esAnexo && anexoN < 1) {
    const m = String(origName || '').match(/(?:^|[-_\s])anexo[-_\s]?(\d+)/i)
      || String(origName || '').match(/(?:^|[-_\s])A(\d+)(?:[-_.\s]|$)/i);
    anexoN = m ? (parseInt(m[1], 10) || 1) : 1;
  }
  const rolPref = esAnexo ? ('anexo' + anexoN + ' ') : '';
  const enCorreccion = pref === 'por corregir';
  const entN = sop ? _driveEntregaNExp(task, sop, enCorreccion) : (String(estado || 'revision') === 'revision' ? _driveEntregaNExp(task, null) : 0);
  const verPref = entN ? ('V' + entN + ' ') : '';
  return _driveNombreArchivoPlano(rolPref + pref + ' ' + verPref + exp + ' ' + act + '.' + ext);
}

/**
 * N° de entrega del responsable (lote «lot_…») para distinguir versiones de corrección: V1, V2…
 * 0 si la actividad tiene una sola entrega (salvo siempreV: devolución) o el soporte no es de una entrega.
 * Sin soporte (subida nueva): siguiente número si ya hay entregas previas.
 */
function _driveEntregaNExp(task, soporte, siempreV) {
  const lots = [];
  ((task && task.soportes) || []).forEach(function(s) {
    const l = String((s && s.loteEntrega) || '');
    if (/^lot_/.test(l) && lots.indexOf(l) < 0) lots.push(l);
  });
  if (soporte) {
    const i = lots.indexOf(String(soporte.loteEntrega || ''));
    return (i >= 0 && (lots.length > 1 || siempreV)) ? i + 1 : 0;
  }
  return lots.length ? lots.length + 1 : 0;
}

/** Nombre corto PQRSD: {EXP} SOL.pdf | {EXP} A01.pdf | {EXP} RSP.pdf | {EXP} OFC.pdf | {EXP} FIR.pdf | {EXP} NOT.pdf */
function pqrsBuildDriveFilename(kind, expId, opts) {
  opts = opts || {};
  const exp = _driveNombreArchivoPlano(String(expId || '').trim().replace(/\s/g, '')) || 'PQRSD';
  const ext = _driveFileExt(opts.origName || opts.filename, opts.ext || 'pdf');
  const n = Math.max(1, parseInt(opts.n, 10) || 1);
  const nn = String(n).padStart(2, '0');
  const k = String(kind || 'DOC').toUpperCase();
  if (k === 'SOL' || k === 'SOLICITUD') return exp + ' SOL.' + ext;
  if (k === 'ANX' || k === 'ANEXO') return exp + ' A' + nn + '.' + ext;
  if (k === 'OFC' || k === 'OFICIO') return exp + ' OFC.' + ext;
  if (k === 'FIR' || k === 'FIRMAR') return exp + ' FIR.' + ext;
  if (k === 'RSP' || k === 'RESPUESTA') return exp + ' RSP.' + ext;
  if (k === 'NOT' || k === 'NOTIF') return exp + ' NOT.' + ext;
  if (k === 'SRP') return exp + ' SOPORTE RESPUESTA.' + ext;
  if (k === 'SEN') return exp + ' SOPORTE ENVIO.' + ext;
  const tag = _driveSlug(k, 8).toUpperCase() || 'DOC';
  return exp + ' ' + tag + '.' + ext;
}
window.pqrsBuildDriveFilename = pqrsBuildDriveFilename;
window.buildExpedienteDriveFilename = buildExpedienteDriveFilename;

const _DRIVE_API_QS = '&supportsAllDrives=true&includeItemsFromAllDrives=true';

async function driveEnsureExpedienteFolder(e) {
  // Seguridad: PQRSD nunca debe crear carpetas EXP- en el árbol de expedientes
  if (e && typeof esPqrsSecretaria === 'function' && esPqrsSecretaria(e)) {
    throw new Error('PQRSD usa el árbol Drive de PQRSD, no la carpeta de expedientes (EXP-).');
  }
  const token = _driveGetBestToken();
  if (!token) throw new Error('Sin token Gmail/Drive. Conecte su correo primero.');
  // Informe de contrato: siempre la carpeta de Recursos/Contratos. Un id viejo
  // subía el PDF a una carpeta privada y el encargado veía «Necesitas acceso».
  if (e._contrato_informe) {
    const rInf = await driveEnsureContratoInformeFolder(e._contrato_informe, token);
    e._drive_folder_id = rInf.folderId;
    e._drive_folder_link = rInf.folderLink;
    return rInf;
  }
  if (e._drive_folder_id) {
    return {
      folderId: e._drive_folder_id,
      folderLink: e._drive_folder_link || ('https://drive.google.com/drive/folders/' + e._drive_folder_id)
    };
  }
  let ref = new Date(e._fecha || e._fecha_solicitud || '');
  if (isNaN(ref.getTime())) ref = new Date();
  const anio = ref.getFullYear().toString();
  const expNum = String(e._exp || '').trim();
  const nomSlug = _driveSlug(typeof getNom === 'function' ? getNom(e) : (e._pn_nombre || ''), 30);
  const esActLibre = !!(e._sin_expediente || /^(ACT|INF)[-_]/i.test(expNum));
  const carpNom = (esActLibre ? '' : 'EXP-') + expNum.replace(/\s/g, '') + (nomSlug ? '-' + nomSlug : '');
  let parent = DRIVE_ROOT_EXPEDIENTES_ID;
  // Persistir ID de carpeta año para no recrear "2026 (1)" entre sesiones
  const yearLsKey = 'sst_drive_exp_year_' + anio;
  try {
    const storedYear = localStorage.getItem(yearLsKey) || '';
    if (storedYear && await _driveVerifyFolderId(token, storedYear)) {
      parent = storedYear;
    } else {
      parent = await _driveEnsureFolder(token, anio, DRIVE_ROOT_EXPEDIENTES_ID);
      try { localStorage.setItem(yearLsKey, parent); } catch (eY) {}
    }
  } catch (eY2) {
    parent = await _driveEnsureFolder(token, anio, DRIVE_ROOT_EXPEDIENTES_ID);
  }
  const folderId = await _driveEnsureFolder(token, carpNom, parent);
  const folderLink = 'https://drive.google.com/drive/folders/' + folderId;
  e._drive_folder_id = folderId;
  e._drive_folder_link = folderLink;
  return { folderId: folderId, folderLink: folderLink };
}

/** Año de carpeta Contratos: 0026 / 26 → 2026 (el selector de fecha a veces guarda el año corto). */
function driveContratoAnioCarpeta(v) {
  let s = String(v || '').trim();
  const iso = s.match(/^(\d{4})-/);
  if (iso) s = iso[1];
  if (/^00\d{2}$/.test(s)) s = '20' + s.slice(2);
  else if (/^\d{2}$/.test(s)) s = '20' + s;
  return s;
}
function driveContratoIsoAnioOk(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(iso || '');
  return driveContratoAnioCarpeta(m[1]) + '-' + m[2] + '-' + m[3];
}
/** Recursos/Contratos/<año>/<N° CONTRATISTA>/Informe N (periodo)/Soportes Informe N/Act n - nombre. */
function driveContratoInformeFolderNames(inf, act) {
  inf = inf || {};
  const limpio = function (s) { return String(s || '').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim(); };
  const dmy = function (iso) {
    const n = typeof driveContratoIsoAnioOk === 'function' ? driveContratoIsoAnioOk(iso) : iso;
    const m = String(n || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[3] + '-' + m[2] + '-' + m[1] : limpio(iso);
  };
  const anio = driveContratoAnioCarpeta(inf.anio || String(inf.inicio || '').slice(0, 4) || new Date().getFullYear());
  const per = (inf.desde || inf.hasta) ? ' (' + dmy(inf.desde) + ' a ' + dmy(inf.hasta) + ')' : '';
  const nInf = parseInt(inf.n, 10) || 1;
  const contratista = limpio(inf.contratista).toUpperCase();
  return {
    anio: anio,
    contrato: limpio(inf.numero) + (contratista ? ' ' + contratista : ''),
    informe: 'Informe ' + nInf + per,
    soportes: 'Soportes Informe ' + nInf,
    actividad: act ? limpio('Act ' + (parseInt(act.n, 10) || 1) + ' - ' + String(act.nombre || '')).slice(0, 120) : ''
  };
}
/** «Informe 1 - 234 MARCELA CHARA.pdf» (V2… si es corrección) · «Act1 soporte 2 - 234 MARCELA CHARA.pdf». */
function driveContratoInformeFilename(inf, task, origName, opts) {
  opts = opts || {};
  const n = driveContratoInformeFolderNames(inf);
  const ext = _driveFileExt(origName, 'pdf');
  if (opts.informeAct) {
    const k = parseInt(opts.informeSoporteK, 10) || 1;
    return _driveNombreArchivoPlano('Act' + (parseInt(opts.informeAct.n, 10) || 1) + ' soporte ' + k + ' - ' + n.contrato + '.' + ext);
  }
  const entN = _driveEntregaNExp(task, null);
  return _driveNombreArchivoPlano('Informe ' + (parseInt(inf.n, 10) || 1) + ' - ' + n.contrato + (entN > 1 ? ' V' + entN : '') + '.' + ext);
}
async function driveEnsureContratoInformeActFolder(token, informeFolderId, inf, act) {
  const nombres = driveContratoInformeFolderNames(inf, act);
  const sopId = await _driveEnsureFolder(token, nombres.soportes, informeFolderId);
  return await _driveEnsureFolder(token, nombres.actividad, sopId);
}

async function driveEnsureContratoInformeFolder(inf, token) {
  token = token || _driveGetBestToken();
  if (!token) throw new Error('Sin token Gmail/Drive. Conecte su correo primero.');
  if (!inf || !String(inf.numero || '').trim()) throw new Error('Falta el N° de contrato');
  const nombres = driveContratoInformeFolderNames(inf);
  const rootId = typeof DRIVE_ROOT_RECURSOS_ID !== 'undefined' ? DRIVE_ROOT_RECURSOS_ID : '18oV-qm2J4OX1lIoITcqhIs2WJ-iHFk29';
  const contratosId = await _driveEnsureFolder(token, 'Contratos', rootId);
  const anioId = await _driveEnsureFolder(token, nombres.anio, contratosId);
  const contratoId = await _driveEnsureFolder(token, nombres.contrato, anioId);
  const folderId = await _driveEnsureFolder(token, nombres.informe, contratoId);
  return { folderId: folderId, folderLink: 'https://drive.google.com/drive/folders/' + folderId };
}
window.driveContratoInformeFolderNames = driveContratoInformeFolderNames;
window.driveEnsureContratoInformeFolder = driveEnsureContratoInformeFolder;

/**
 * Al aprobar un informe: deja un solo PDF del informe en la carpeta (el vigente)
 * y borra en Drive las entregas anteriores (V2, V3, duplicados). Los soportes por actividad se conservan.
 * Nunca elige como «vigente» el soporte de envío del correo (se agrega al notificar):
 * si no, borra el PDF real del informe y el enlace del correo queda roto.
 */
async function informePurgarEntregasPreviasAlAprobar(t) {
  if (!t || !t.informeContrato) return false;
  const esAn = function(s) {
    if (!s) return false;
    if (s.informe_act || s.informeAct) return true;
    if (typeof soporteEsAnexoEntrega === 'function' && soporteEsAnexoEntrega(s)) return true;
    return /^Act\s+\d+\s*[—\-–]/i.test(String(s.label || s.driveFilename || ''));
  };
  const esEnvio = function(s) {
    if (!s) return false;
    if (typeof esSoporteEnvioCorreoItem === 'function' && esSoporteEnvioCorreoItem(s)) return true;
    return s.tipo === 'soporte_notificacion' || s.tipo === 'soporte_respuesta'
      || /^(soporte de env[ií]o|soporte env[ií]o)/i.test(String(s.label || s.nombre || '').trim());
  };
  const porCorr = function(s) {
    return typeof soporteEsPorCorregir === 'function' && soporteEsPorCorregir(s);
  };
  const esPdfInforme = function(s) {
    return /^Informe\s+\d+\b/i.test(String((s && (s.driveFilename || s.label || s.nombre)) || ''));
  };
  const mains = (t.soportes || []).filter(function(s) { return s && !esAn(s) && !esEnvio(s); });
  const vivos = mains.filter(function(s) { return !porCorr(s) && s.activo !== false; });
  const pool = vivos.length ? vivos : mains.filter(function(s) { return !porCorr(s); });
  // Preferir el PDF «Informe N …» (no un adjunto ambiguo sin prefijo)
  const prefer = (pool.length ? pool : mains).filter(esPdfInforme);
  const base = prefer.length ? prefer : (pool.length ? pool : mains);
  const keep = base.length ? base[base.length - 1] : null;
  const keepId = keep ? String(keep.driveFileId || keep.fileId || '') : '';
  if (!keepId) return false;
  const nInf = parseInt(t.informeContrato.n, 10) || 1;
  const rx = new RegExp('^Informe\\s+' + nInf + '\\b', 'i');
  const trash = {};
  mains.forEach(function(s) {
    const id = String((s && (s.driveFileId || s.fileId)) || '');
    if (id && id !== keepId) trash[id] = true;
  });
  if (typeof driveEnsureContratoInformeFolder === 'function' && typeof driveListFolderChildren === 'function') {
    try {
      const folder = await driveEnsureContratoInformeFolder(t.informeContrato);
      const kids = folder && folder.folderId ? await driveListFolderChildren(folder.folderId) : [];
      (kids || []).forEach(function(k) {
        if (!k || k.esCarpeta || !k.id) return;
        if (!rx.test(String(k.name || ''))) return;
        if (k.id === keepId) return;
        trash[k.id] = true;
      });
    } catch (err) { console.warn('informePurgarEntregasPreviasAlAprobar folder:', err); }
  }
  const ids = Object.keys(trash);
  for (let i = 0; i < ids.length; i++) {
    if (typeof driveOpEncolarEnTask === 'function') driveOpEncolarEnTask(t, ids[i], 'borrar');
    if (typeof driveDeleteInstitutional === 'function') {
      try { await driveDeleteInstitutional(ids[i]); } catch (errD) { console.warn('informe purge delete:', errD); }
    }
  }
  let okInformeNom = false;
  let nomInforme = '';
  if (typeof driveRenameInstitutional === 'function' && typeof driveContratoInformeFilename === 'function') {
    nomInforme = driveContratoInformeFilename(t.informeContrato, { soportes: [] }, keep.driveFilename || keep.label || 'informe.pdf', {});
    try {
      okInformeNom = await driveRenameInstitutional(keepId, nomInforme);
      if (okInformeNom) keep.driveFilename = nomInforme;
    } catch (errR) { console.warn('informe purge rename:', errR); }
  }
  if (!okInformeNom && nomInforme && typeof driveOpEncolarEnTask === 'function') driveOpEncolarEnTask(t, keepId, 'renombrar', nomInforme);
  t.soportes = (t.soportes || []).filter(function(s) {
    if (!s) return false;
    if (esAn(s) || esEnvio(s)) return true;
    const id = String(s.driveFileId || s.fileId || '');
    if (s === keep || (keepId && id === keepId)) return true;
    return false;
  });
  return ids.length > 0;
}
window.informePurgarEntregasPreviasAlAprobar = informePurgarEntregasPreviasAlAprobar;

/** Localiza la carpeta «Informe N (…)» sin crearla. */
async function informeResolverCarpetaDrive(t) {
  if (!t || !t.informeContrato) return '';
  const directa = String(t._drive_folder_id || '').trim();
  if (directa) return directa;
  if (typeof _driveGetBestToken !== 'function' || typeof driveContratoInformeFolderNames !== 'function' || typeof _driveFindFolderInParent !== 'function') return '';
  const token = _driveGetBestToken();
  if (!token) return '';
  const nombres = driveContratoInformeFolderNames(t.informeContrato);
  const rootId = typeof DRIVE_ROOT_RECURSOS_ID !== 'undefined' ? DRIVE_ROOT_RECURSOS_ID : '18oV-qm2J4OX1lIoITcqhIs2WJ-iHFk29';
  try {
    const contratos = await _driveFindFolderInParent(token, 'Contratos', rootId);
    if (!contratos || !contratos.id) return '';
    const anio = await _driveFindFolderInParent(token, nombres.anio, contratos.id);
    if (!anio || !anio.id) return '';
    const contrato = await _driveFindFolderInParent(token, nombres.contrato, anio.id);
    if (!contrato || !contrato.id) return '';
    const informe = await _driveFindFolderInParent(token, nombres.informe, contrato.id);
    return informe && informe.id ? String(informe.id) : '';
  } catch (err) {
    console.warn('informeResolverCarpetaDrive:', err);
    return '';
  }
}
/** Borra la carpeta del informe y todo lo que haya dentro (PDF, soportes, Act). */
async function informeEliminarCarpetaDrive(t) {
  if (!t || !t.informeContrato || typeof driveDeleteFolderRecursive !== 'function') return false;
  const folderId = await informeResolverCarpetaDrive(t);
  if (!folderId) return false;
  try {
    const ok = await driveDeleteFolderRecursive(folderId);
    if (ok) t._drive_folder_id = '';
    return !!ok;
  } catch (err) {
    console.warn('informeEliminarCarpetaDrive:', err);
    return false;
  }
}
window.informeResolverCarpetaDrive = informeResolverCarpetaDrive;
window.informeEliminarCarpetaDrive = informeEliminarCarpetaDrive;

function _driveTokensParaRenombrar() {
  const out = [];
  const add = function(t) {
    t = String(t || '').trim();
    if (t && out.indexOf(t) < 0) out.push(t);
  };
  if (typeof gmailOfiIsTokenValid === 'function' && gmailOfiIsTokenValid() && typeof gmailOfiGetToken === 'function')
    add(gmailOfiGetToken());
  add(typeof _driveGetSecretariaToken === 'function' ? _driveGetSecretariaToken() : '');
  add(typeof _driveGetBestToken === 'function' ? _driveGetBestToken() : '');
  return out;
}
async function driveRenameInstitutional(fileId, newName) {
  driveRenameInstitutional.lastStatus = 0;
  const tokens = _driveTokensParaRenombrar();
  if (!fileId || !tokens.length) return false;
  for (let i = 0; i < tokens.length; i++) {
    try {
      const res = await fetch(DRIVE_API_BASE + '/files/' + encodeURIComponent(fileId) +
        '?supportsAllDrives=true', {
        method: 'PATCH',
        headers: { 'Authorization': 'Bearer ' + tokens[i], 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName })
      });
      driveRenameInstitutional.lastStatus = res.status;
      if (res.ok) return true;
      console.warn('driveRenameInstitutional:', fileId, res.status);
    } catch (err) {
      driveRenameInstitutional.lastStatus = 0;
      console.warn('driveRenameInstitutional:', err);
    }
  }
  return false;
}

async function driveGetFileMeta(fileId) {
  const token = _driveGetBestToken();
  if (!token || !fileId) return null;
  try {
    const res = await fetch(DRIVE_API_BASE + '/files/' + encodeURIComponent(fileId) +
      '?fields=id,name,mimeType,parents,shortcutDetails,driveId,capabilities' + _DRIVE_API_QS, {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (!res.ok) return null;
    return await res.json();
  } catch (e) {
    console.warn('driveGetFileMeta:', e);
    return null;
  }
}

/** Resuelve ID real de carpeta (incluye accesos directos / shortcuts de Drive). */
async function driveResolveFolderId(folderId) {
  const id = String(folderId || '').trim();
  if (!id) return '';
  const meta = await driveGetFileMeta(id);
  if (!meta) return id;
  if (meta.mimeType === 'application/vnd.google-apps.shortcut' &&
      meta.shortcutDetails && meta.shortcutDetails.targetId) {
    const targetMime = meta.shortcutDetails.targetMimeType || '';
    if (!targetMime || targetMime === 'application/vnd.google-apps.folder') {
      return meta.shortcutDetails.targetId;
    }
  }
  return meta.id || id;
}
window.driveResolveFolderId = driveResolveFolderId;

/** Lista archivos y carpetas (1 nivel) dentro de una carpeta. */
async function driveListFolderChildren(folderId) {
  const token = _driveGetBestToken();
  if (!token || !folderId) return [];
  const q = "'" + folderId + "' in parents and trashed=false";
  let url = DRIVE_API_BASE + '/files?q=' + encodeURIComponent(q) +
    '&fields=files(id,name,mimeType),nextPageToken&pageSize=100' + _DRIVE_API_QS;
  const out = [];
  try {
    while (url) {
      const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
      if (!res.ok) break;
      const data = await res.json();
      (data.files || []).forEach(function(f) {
        if (!f || !f.id) return;
        out.push({
          id: f.id,
          name: f.name || '',
          mimeType: f.mimeType || '',
          esCarpeta: f.mimeType === 'application/vnd.google-apps.folder'
        });
      });
      url = data.nextPageToken
        ? (DRIVE_API_BASE + '/files?q=' + encodeURIComponent(q) +
          '&fields=files(id,name,mimeType),nextPageToken&pageSize=100&pageToken=' +
          encodeURIComponent(data.nextPageToken) + _DRIVE_API_QS)
        : null;
    }
  } catch (e) {
    console.warn('driveListFolderChildren:', e);
  }
  return out;
}

/** Lista recursiva de archivos (no carpetas) bajo folderId. */
async function driveListFolderAllRecursive(folderId, acc, depth) {
  acc = acc || [];
  depth = depth || 0;
  if (!folderId || depth > 12) return acc;
  const kids = await driveListFolderChildren(folderId);
  for (let i = 0; i < kids.length; i++) {
    const k = kids[i];
    if (k.esCarpeta) await driveListFolderAllRecursive(k.id, acc, depth + 1);
    else acc.push(k);
  }
  return acc;
}

/** Borra carpeta y todo su contenido (archivos + subcarpetas). */
async function driveDeleteFolderRecursive(folderId, depth) {
  depth = depth || 0;
  if (!folderId || depth > 12) return false;
  const kids = await driveListFolderChildren(folderId);
  for (let i = 0; i < kids.length; i++) {
    const k = kids[i];
    if (k.esCarpeta) await driveDeleteFolderRecursive(k.id, depth + 1);
    else await driveDeleteInstitutional(k.id).catch(function() {});
  }
  return driveDeleteInstitutional(folderId);
}

window.driveGetFileMeta = driveGetFileMeta;
window.driveListFolderChildren = driveListFolderChildren;
window.driveListFolderAllRecursive = driveListFolderAllRecursive;
window.driveDeleteFolderRecursive = driveDeleteFolderRecursive;

/** Descarga el contenido de un archivo Drive (PDF u exportación a PDF de Docs). */
async function driveFetchFileBlob(fileId) {
  const token = _driveGetBestToken();
  if (!token || !fileId) return null;
  try {
    let mime = '';
    try {
      const meta = await driveGetFileMeta(fileId);
      mime = String((meta && meta.mimeType) || '');
    } catch (eM) {}
    let url = '';
    if (/^application\/vnd\.google-apps\./i.test(mime)) {
      url = DRIVE_API_BASE + '/files/' + encodeURIComponent(fileId) +
        '/export?mimeType=' + encodeURIComponent('application/pdf') + _DRIVE_API_QS;
    } else {
      url = DRIVE_API_BASE + '/files/' + encodeURIComponent(fileId) +
        '?alt=media' + _DRIVE_API_QS;
    }
    const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
    if (!res.ok) {
      console.warn('driveFetchFileBlob:', fileId, res.status);
      return null;
    }
    return await res.blob();
  } catch (e) {
    console.warn('driveFetchFileBlob:', e);
    return null;
  }
}
window.driveFetchFileBlob = driveFetchFileBlob;

async function driveDeleteInstitutional(fileId) {
  if (typeof driveArchivoReferenciado === 'function' && driveArchivoReferenciado(fileId)) return false;
  const tokens = typeof _driveTokensParaRenombrar === 'function' ? _driveTokensParaRenombrar() : [];
  if (!tokens.length) {
    const t = _driveGetBestToken();
    if (t) tokens.push(t);
  }
  if (!fileId || !tokens.length) return false;
  let saw404 = false;
  for (let i = 0; i < tokens.length; i++) {
    try {
      const res = await fetch(DRIVE_API_BASE + '/files/' + encodeURIComponent(fileId) +
        '?supportsAllDrives=true', {
        method: 'DELETE',
        headers: { 'Authorization': 'Bearer ' + tokens[i] }
      });
      if (res.ok) return true;
      if (res.status === 404) saw404 = true;
      else console.warn('driveDeleteInstitutional:', fileId, res.status);
    } catch (err) {
      console.warn('driveDeleteInstitutional:', err);
    }
  }
  return saw404;
}

async function _driveVerArchivoConTokens(fileId) {
  const tokens = typeof _driveTokensParaRenombrar === 'function' ? _driveTokensParaRenombrar() : [];
  for (let i = 0; i < tokens.length; i++) {
    try {
      const res = await fetch(DRIVE_API_BASE + '/files/' + encodeURIComponent(fileId) +
        '?fields=id&supportsAllDrives=true', {
        headers: { Authorization: 'Bearer ' + tokens[i] }
      });
      if (res.ok) return true;
    } catch (err) {}
  }
  return false;
}
/** 'ok' borrado, 'gone' ya no existe, 'pendiente' esta cuenta no puede. Sin avisos. */
async function driveIntentarBorrarSilencioso(fileId) {
  if (typeof driveArchivoReferenciado === 'function' && driveArchivoReferenciado(fileId)) return 'pendiente';
  const tokens = typeof _driveTokensParaRenombrar === 'function' ? _driveTokensParaRenombrar() : [];
  if (!fileId || !tokens.length) return 'pendiente';
  let saw404 = false;
  for (let i = 0; i < tokens.length; i++) {
    try {
      const res = await fetch(DRIVE_API_BASE + '/files/' + encodeURIComponent(fileId) +
        '?supportsAllDrives=true', {
        method: 'DELETE',
        headers: { Authorization: 'Bearer ' + tokens[i] }
      });
      if (res.ok) return 'ok';
      if (res.status === 404) saw404 = true;
    } catch (err) {}
  }
  // Ya no existe: no hacer GET (evita spam 404 en consola / PC del responsable).
  if (saw404) return 'gone';
  const visible = await _driveVerArchivoConTokens(fileId);
  return visible ? 'pendiente' : 'gone';
}
async function driveIntentarRenombrarSilencioso(fileId, newName) {
  const tokens = typeof _driveTokensParaRenombrar === 'function' ? _driveTokensParaRenombrar() : [];
  if (!fileId || !newName || !tokens.length) return 'pendiente';
  for (let i = 0; i < tokens.length; i++) {
    try {
      const res = await fetch(DRIVE_API_BASE + '/files/' + encodeURIComponent(fileId) +
        '?supportsAllDrives=true', {
        method: 'PATCH',
        headers: { Authorization: 'Bearer ' + tokens[i], 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName })
      });
      if (res.ok) return 'ok';
    } catch (err) {}
  }
  const visible = await _driveVerArchivoConTokens(fileId);
  return visible ? 'pendiente' : 'gone';
}
window.driveIntentarBorrarSilencioso = driveIntentarBorrarSilencioso;
window.driveIntentarRenombrarSilencioso = driveIntentarRenombrarSilencioso;

/** Lista ids de archivos (no carpetas) dentro de una carpeta Drive. */
async function driveListFolderFileIds(folderId) {
  const token = _driveGetBestToken();
  if (!token || !folderId) return [];
  const q = "'" + folderId + "' in parents and trashed=false and mimeType!='application/vnd.google-apps.folder'";
  let url = DRIVE_API_BASE + '/files?q=' + encodeURIComponent(q) +
    '&fields=files(id,name),nextPageToken&pageSize=100' + _DRIVE_API_QS;
  const ids = [];
  try {
    while (url) {
      const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
      if (!res.ok) break;
      const data = await res.json();
      (data.files || []).forEach(function(f) { if (f && f.id) ids.push(f.id); });
      url = data.nextPageToken
        ? (DRIVE_API_BASE + '/files?q=' + encodeURIComponent(q) +
          '&fields=files(id,name),nextPageToken&pageSize=100&pageToken=' + encodeURIComponent(data.nextPageToken) + _DRIVE_API_QS)
        : null;
    }
  } catch (e) {
    console.warn('driveListFolderFileIds:', e);
  }
  return ids;
}

/** Mueve un archivo a otra carpeta (addParents / removeParents). */
async function driveMoveFileToFolder(fileId, newParentId, oldParentId) {
  const token = _driveGetBestToken();
  if (!token || !fileId || !newParentId) return false;
  let removeId = oldParentId || '';
  if (!removeId) {
    try {
      const metaRes = await fetch(DRIVE_API_BASE + '/files/' + encodeURIComponent(fileId) +
        '?fields=parents' + _DRIVE_API_QS, {
        headers: { Authorization: 'Bearer ' + token }
      });
      if (metaRes.ok) {
        const meta = await metaRes.json();
        removeId = (meta.parents && meta.parents[0]) || '';
      }
    } catch (e) {}
  }
  let url = DRIVE_API_BASE + '/files/' + encodeURIComponent(fileId) +
    '?addParents=' + encodeURIComponent(newParentId) +
    '&supportsAllDrives=true&fields=id,parents';
  if (removeId && removeId !== newParentId)
    url += '&removeParents=' + encodeURIComponent(removeId);
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: '{}'
  });
  if (!res.ok) {
    console.warn('driveMoveFileToFolder:', fileId, res.status);
    return false;
  }
  return true;
}

/**
 * Resuelve carpeta destino al vincular actividad libre:
 * - Trámite → carpeta EXP-…
 * - PQRSD → subcarpeta Respuesta
 */
async function driveResolveDestFolderActLibreVinculo(e) {
  if (!e) return null;
  const esPqrs = typeof esPqrsSecretaria === 'function' && esPqrsSecretaria(e);
  if (esPqrs) {
    const tipo = typeof pqrsExpDriveTipoRadicacion === 'function' ? pqrsExpDriveTipoRadicacion(e) : 'pqrs';
    const nom = typeof pqrsExpDriveNombreCarpeta === 'function' ? pqrsExpDriveNombreCarpeta(e) : (e._exp || '');
    const fecha = typeof pqrsExpDriveFechaRef === 'function' ? pqrsExpDriveFechaRef(e) : (e._fecha || '');
    const folders = await driveEnsurePqrsExpedienteFolders(tipo, e._exp, nom, fecha, e);
    return {
      folderId: folders.respuestaFolderId || folders.pqrsFolderId,
      folderLink: folders.respuestaFolderLink || folders.pqrsFolderLink || '',
      esPqrs: true
    };
  }
  const folder = await driveEnsureExpedienteFolder(e);
  return { folderId: folder.folderId, folderLink: folder.folderLink || '', esPqrs: false };
}

/**
 * Tras vincular act. libre: mueve soportes de carpeta ACT-… a EXP-/PQRSD y elimina la ACT si queda vacía.
 */
async function driveMigrateActLibreSoportesAlVincular(task, e) {
  if (!task || !e) return { moved: 0, deletedFolder: false, skipped: true };
  const srcFolderId = String(task._drive_folder_id || '').trim();
  const dest = await driveResolveDestFolderActLibreVinculo(e);
  if (!dest || !dest.folderId) return { moved: 0, deletedFolder: false, skipped: true, reason: 'sin_destino' };
  if (srcFolderId && srcFolderId === dest.folderId)
    return { moved: 0, deletedFolder: false, destFolderId: dest.folderId, folderLink: dest.folderLink };

  const idSet = new Set();
  (task.soportes || []).forEach(function(s) {
    const id = s && (s.driveFileId || s.fileId);
    if (id) idSet.add(String(id));
  });
  if (srcFolderId) {
    const listed = await driveListFolderFileIds(srcFolderId);
    listed.forEach(function(id) { idSet.add(String(id)); });
  }
  if (!idSet.size && !srcFolderId)
    return { moved: 0, deletedFolder: false, destFolderId: dest.folderId, folderLink: dest.folderLink };

  let moved = 0;
  const rep = (typeof taskComentarioAutor === 'function' ? taskComentarioAutor() : '') || task.responsable || '';
  for (const fileId of idSet) {
    const ok = await driveMoveFileToFolder(fileId, dest.folderId, srcFolderId || undefined);
    if (!ok) continue;
    moved++;
    const sop = (task.soportes || []).find(function(s) {
      return s && String(s.driveFileId || s.fileId || '') === fileId;
    });
    if (sop && !dest.esPqrs) {
      try {
        await driveRenameExpedienteSoporte(sop, sop.driveEstado || 'revision', e, task, rep || sop.autor);
      } catch (err) {
        console.warn('rename tras migrar act libre:', err);
      }
    }
  }

  let deletedFolder = false;
  if (srcFolderId) {
    const remaining = await driveListFolderFileIds(srcFolderId);
    // También contar subcarpetas: si solo quedan carpetas vacías, intentar borrar igual
    if (!remaining.length) {
      deletedFolder = await driveDeleteInstitutional(srcFolderId);
    }
  }
  if (deletedFolder || moved) {
    delete task._drive_folder_id;
    delete task._drive_folder_link;
  }
  return {
    moved: moved,
    deletedFolder: deletedFolder,
    destFolderId: dest.folderId,
    folderLink: dest.folderLink,
    esPqrs: !!dest.esPqrs
  };
}

window.driveMoveFileToFolder = driveMoveFileToFolder;
window.driveListFolderFileIds = driveListFolderFileIds;
window.driveMigrateActLibreSoportesAlVincular = driveMigrateActLibreSoportesAlVincular;
window.driveResolveDestFolderActLibreVinculo = driveResolveDestFolderActLibreVinculo;

async function driveRenameExpedienteSoporte(soporte, newEstado, e, task, responsable, opts) {
  opts = opts || {};
  if (!soporte || soporte.driveInstitutional === false) return false;
  // Informes de contrato: nombres fijos (no «aprobado…» / «por corregir…»)
  if (task && task.informeContrato) return false;
  if (typeof esSoporteEnvioCorreoItem === 'function' && esSoporteEnvioCorreoItem(soporte)) return false;
  let fid = String(soporte.driveFileId || soporte.fileId || '').trim();
  if (!fid && typeof _soporteResolveDriveFileId === 'function') {
    fid = String(_soporteResolveDriveFileId(soporte) || '').trim();
  }
  if (!fid) {
    const url = String(soporte.driveLink || soporte.url || soporte.preview || soporte.previewLink || '').trim();
    const m = url.match(/\/(?:file|document|spreadsheets|presentation)\/d\/([^/?#]+)/i) || url.match(/[?&]id=([^&]+)/);
    if (m) fid = String(m[1]).trim();
  }
  if (!fid) return false;
  if (!soporte.driveFileId) soporte.driveFileId = fid;
  if (!soporte.fileId) soporte.fileId = fid;
  const origName = soporte.driveFilename || soporte.label || soporte.nombre || '';
  const nameOpts = {
    soporte: soporte,
    esAnexo: !!(soporte.es_anexo || soporte.esAnexo || opts.esAnexo),
    anexoN: soporte.anexo_n || soporte.anexoN || opts.anexoN || null
  };
  let newName = buildExpedienteDriveFilename(newEstado, e, task, responsable || soporte.autor, origName, nameOpts);
  // Evitar colisión si hay varias versiones a renombrar al mismo estado
  const ver = opts.versionSuffix != null ? opts.versionSuffix
    : (opts.uniqueByVersion && soporte.version != null && !_driveEntregaNExp(task, soporte) ? soporte.version : null);
  if (ver != null && ver !== '') {
    newName = String(newName).replace(/(\.[a-zA-Z0-9]{1,8})$/, ' V' + ver + '$1');
  }
  const ok = await driveRenameInstitutional(fid, newName);
  if (ok) {
    const prevLabel = String(soporte.label || '');
    const isDriveName = /^((docprincipal|anexo\d*)[-_ ])?(revision|por revisar|pr|aprobado|ap|ok|acorregir|por corregir|corregir|por[_ ]firmar|por[_ ]firma|por[_ ]notificar|guia|atendido|notificado)[-_ ]/i.test(prevLabel)
      || /^(revision|por revisar|pr|aprobado|ap|ok|acorregir|por corregir|por[_ ]firmar|por[_ ]firma|por[_ ]notificar|guia)[-_ ]/i.test(prevLabel)
      || /^proyecci/i.test(prevLabel)
      || prevLabel === String(soporte.driveFilename || '')
      || prevLabel === String(origName || '');
    soporte.driveFilename = newName;
    // Si el label era nombre Drive / «Proyección…», pasar a etiqueta pública (no «proyección»)
    if (!prevLabel || isDriveName) {
      if (nameOpts.esAnexo) {
        const n = parseInt(nameOpts.anexoN, 10) || 1;
        soporte.label = 'Anexo ' + n;
      } else {
        soporte.label = 'Documento principal';
      }
      if (newEstado === 'corregir' || newEstado === 'acorregir')
        soporte.label = String(soporte.label || 'Documento principal') + ' · por corregir';
    }
    soporte.driveEstado = newEstado;
  }
  return ok;
}

async function driveUploadExpedienteActividad(blob, origName, mimeType, e, task, responsable, estado, opts) {
  opts = opts || {};
  const token = _driveGetBestToken();
  if (!token) throw new Error('Sin token Gmail/Drive. Conecte su correo primero.');
  const folder = await driveEnsureExpedienteFolder(e);
  const infC = e && e._contrato_informe;
  let parentId = folder.folderId;
  if (infC && opts.informeAct) parentId = await driveEnsureContratoInformeActFolder(token, folder.folderId, infC, opts.informeAct);
  let filename;
  if (opts.keepName || opts.keepOrigName) {
    filename = _driveSafeFileName(origName, 180);
    if (!/\.[a-zA-Z0-9]{1,8}$/.test(filename)) filename += '.' + _driveFileExt(origName, 'pdf');
  } else if (infC) {
    filename = driveContratoInformeFilename(infC, task, origName, opts);
  } else {
    filename = buildExpedienteDriveFilename(estado || 'revision', e, task, responsable, origName, {
      esAnexo: !!(opts.esAnexo || opts.es_anexo),
      anexoN: opts.anexoN || opts.anexo_n || null,
      soporte: opts.soporte || null
    });
  }
  const form = new FormData();
  const meta = { name: filename, mimeType: mimeType || 'application/octet-stream', parents: [parentId] };
  form.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
  form.append('file', blob instanceof Blob ? blob : new Blob([blob], { type: mimeType }));
  const up = await fetch(DRIVE_UPLOAD_URL, {
    method: 'POST', headers: { 'Authorization': 'Bearer ' + token }, body: form
  });
  if (!up.ok) {
    const t = await up.text().catch(function() { return ''; });
    throw new Error('Drive upload ' + up.status + ': ' + t.slice(0, 120));
  }
  const file = await up.json();
  await fetch(DRIVE_API_BASE + '/files/' + file.id + '/permissions?supportsAllDrives=true', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'reader', type: 'anyone' })
  }).catch(function() {});
  return {
    fileId: file.id,
    driveFileId: file.id,
    driveLink: 'https://drive.google.com/file/d/' + file.id + '/view',
    previewLink: 'https://drive.google.com/file/d/' + file.id + '/preview',
    nombre: filename,
    driveFilename: filename,
    driveEstado: estado || 'revision',
    driveInstitutional: true
  };
}

async function drivePurgeTaskInstitutionalSoportes(task) {
  if (!task || !Array.isArray(task.soportes)) return;
  const ids = [];
  task.soportes.forEach(function(s) {
    if (s && s.driveFileId && s.driveInstitutional !== false) ids.push(s.driveFileId);
  });
  for (let i = 0; i < ids.length; i++) {
    await driveDeleteInstitutional(ids[i]).catch(function() {});
  }
}

// Obtiene o crea una carpeta dentro de un padre dado usando el token indicado.
function _driveClearFolderCache() {
  try {
    const keys = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && k.indexOf('sst_df_') === 0) keys.push(k);
    }
    keys.forEach(function(k) { sessionStorage.removeItem(k); });
  } catch (e) {}
}

function driveResetPqrsRadicacionCaches() {
  _driveClearFolderCache();
  try { window._drivePqrsUploadFolderCache = {}; } catch (e) {}
}

async function _driveVerifyFolderId(token, folderId) {
  if (!token || !folderId) return false;
  try {
    const res = await fetch(DRIVE_API_BASE + '/files/' + encodeURIComponent(folderId) +
      '?fields=id,trashed,mimeType' + _DRIVE_API_QS, {
      headers: { Authorization: 'Bearer ' + token }
    });
    if (!res.ok) {
      console.warn('_driveVerifyFolderId:', folderId, res.status);
      return false;
    }
    const data = await res.json();
    return !!(data && data.id && !data.trashed && data.mimeType === 'application/vnd.google-apps.folder');
  } catch (e) {
    console.warn('_driveVerifyFolderId:', e);
    return false;
  }
}

/** ¿El nombre de Drive coincide con el deseado o es un duplicado "Nombre (1)"? */
function _driveFolderNameMatchesWanted(candidate, wanted) {
  const c = String(candidate || '').trim();
  const w = String(wanted || '').trim();
  if (!c || !w) return false;
  if (c === w) return true;
  // Drive añade " (N)" cuando se crea otra carpeta con el mismo nombre
  const esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('^' + esc + ' \\(\\d+\\)$').test(c);
}

/** Entre varias carpetas homónimas, preferir el nombre exacto y la más antigua. */
function _drivePickBestFolderMatch(files, wanted) {
  const list = (files || []).filter(function(f) {
    return f && f.id && _driveFolderNameMatchesWanted(f.name, wanted);
  });
  if (!list.length) return null;
  list.sort(function(a, b) {
    const aExact = String(a.name || '') === wanted ? 0 : 1;
    const bExact = String(b.name || '') === wanted ? 0 : 1;
    if (aExact !== bExact) return aExact - bExact;
    return String(a.createdTime || '').localeCompare(String(b.createdTime || ''));
  });
  return list[0];
}

/** Lista carpetas hijas del padre (fallback si la búsqueda q= falla o hay carrera). */
async function _driveListChildFolders(token, parentId) {
  if (!token || !parentId) return [];
  const q = "'" + parentId + "' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false";
  let url = DRIVE_API_BASE + '/files?q=' + encodeURIComponent(q) +
    '&fields=files(id,name,createdTime),nextPageToken&pageSize=200' + _DRIVE_API_QS;
  const out = [];
  try {
    while (url) {
      const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
      if (!res.ok) break;
      const data = await res.json();
      (data.files || []).forEach(function(f) {
        if (f && f.id) out.push(f);
      });
      url = data.nextPageToken
        ? (DRIVE_API_BASE + '/files?q=' + encodeURIComponent(q) +
          '&fields=files(id,name,createdTime),nextPageToken&pageSize=200&pageToken=' +
          encodeURIComponent(data.nextPageToken) + _DRIVE_API_QS)
        : null;
    }
  } catch (e) {
    console.warn('_driveListChildFolders:', e);
  }
  return out;
}

async function _driveFindFolderInParent(token, folderName, parentId) {
  folderName = String(folderName || '').trim();
  if (!folderName || !parentId) return null;
  // 1) Búsqueda por query (rápida)
  const q = 'name="' + folderName.replace(/"/g, '\\"') +
    '" and mimeType="application/vnd.google-apps.folder"' +
    ' and "' + parentId + '" in parents and trashed=false';
  try {
    const res = await fetch(DRIVE_API_BASE + '/files?q=' + encodeURIComponent(q) +
      '&fields=files(id,name,createdTime)&orderBy=createdTime&pageSize=20' + _DRIVE_API_QS, {
      headers: { Authorization: 'Bearer ' + token }
    });
    const data = await res.json().catch(function() { return {}; });
    if (res.ok && data.files && data.files.length) {
      const best = _drivePickBestFolderMatch(data.files, folderName);
      if (best) return best;
    }
  } catch (e) {
    console.warn('_driveFindFolderInParent query:', e);
  }
  // 2) Fallback: listar hijos y emparejar nombre exacto o "Nombre (N)"
  const children = await _driveListChildFolders(token, parentId);
  return _drivePickBestFolderMatch(children, folderName);
}

/**
 * Crea o reutiliza una carpeta bajo parentId.
 * Evita duplicados tipo "2026 (1)" / "Radicacion (1)" / "NCA (1)" con:
 * - candado in-flight (carreras paralelas)
 * - búsqueda + listado de hijos (incl. sufijos " (N)")
 * - re-chequeo justo antes de crear
 */
async function _driveEnsureFolder(token, folderName, parentId) {
  folderName = String(folderName || '').trim();
  if (!folderName) throw new Error('Nombre de carpeta Drive vacío');
  if (!parentId) throw new Error('Carpeta padre Drive no definida');
  const cacheKey = 'sst_df_' + parentId + '_' + folderName.replace(/\s/g, '_');
  const lockKey = parentId + '\0' + folderName.toLowerCase();

  window._driveEnsureLocks = window._driveEnsureLocks || {};
  if (window._driveEnsureLocks[lockKey]) {
    return window._driveEnsureLocks[lockKey];
  }

  const run = (async function() {
    try {
      const c = sessionStorage.getItem(cacheKey);
      if (c && await _driveVerifyFolderId(token, c)) return c;
      if (c) sessionStorage.removeItem(cacheKey);
    } catch (e) {}

    let found = await _driveFindFolderInParent(token, folderName, parentId);
    if (found && found.id) {
      try { sessionStorage.setItem(cacheKey, found.id); } catch (e) {}
      return found.id;
    }

    // Re-chequeo inmediato (otra pestaña/llamada pudo crear mientras buscábamos)
    found = await _driveFindFolderInParent(token, folderName, parentId);
    if (found && found.id) {
      try { sessionStorage.setItem(cacheKey, found.id); } catch (e) {}
      return found.id;
    }

    const body = { name: folderName, mimeType: 'application/vnd.google-apps.folder', parents: [parentId] };
    const cr = await fetch(DRIVE_API_BASE + '/files' + _DRIVE_API_QS.replace('&', '?'), {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const folder = await cr.json().catch(function() { return {}; });
    if (!cr.ok || !folder.id) {
      // Si falló el create, otra carrera pudo ganar: reutilizar
      found = await _driveFindFolderInParent(token, folderName, parentId);
      if (found && found.id) {
        try { sessionStorage.setItem(cacheKey, found.id); } catch (e) {}
        return found.id;
      }
      const msg = folder && folder.error && folder.error.message ? folder.error.message : ('HTTP ' + cr.status);
      throw new Error('No se pudo crear carpeta "' + folderName + '": ' + msg);
    }

    // Tras crear, si ya había homónimas (carrera), preferir la más antigua / nombre exacto
    found = await _driveFindFolderInParent(token, folderName, parentId);
    const useId = (found && found.id) ? found.id : folder.id;
    try { sessionStorage.setItem(cacheKey, useId); } catch (e) {}
    return useId;
  })();

  window._driveEnsureLocks[lockKey] = run;
  try {
    return await run;
  } finally {
    if (window._driveEnsureLocks[lockKey] === run) delete window._driveEnsureLocks[lockKey];
  }
}

function _drivePqrsFechaRefAnioMes(fechaRef) {
  let ref = fechaRef ? new Date(fechaRef) : new Date();
  if (isNaN(ref.getTime())) ref = new Date();
  return { anio: ref.getFullYear().toString(), mes: DRIVE_MESES_ES[ref.getMonth()] };
}

const DRIVE_PQRSD_FOLDER_RADICACION = 'Radicacion';
const _DRIVE_LS_RADICACION_ID = 'sst_pqrs_radicacion_subfolder_id';

function _drivePersistPqrsFoldersOnExp(expRef, folders) {
  if (!expRef || !folders) return;
  if (folders.pqrsFolderId) {
    expRef._pqrs_drive_folder_id = folders.pqrsFolderId;
    expRef._pqrs_drive_folder_link = folders.pqrsFolderLink || expRef._pqrs_drive_folder_link || '';
  }
  if (folders.solicitudFolderId) expRef._pqrs_drive_solicitud_folder_id = folders.solicitudFolderId;
  if (folders.respuestaFolderId) expRef._pqrs_drive_respuesta_folder_id = folders.respuestaFolderId;
  if (folders.pathLabel) expRef._pqrs_drive_path_label = folders.pathLabel;
}

async function _driveGetPqrsRadicacionParent(token, pqrsRoot) {
  try {
    const stored = localStorage.getItem(_DRIVE_LS_RADICACION_ID) || '';
    if (stored && await _driveVerifyFolderId(token, stored)) return stored;
  } catch (e) {}
  // Reutiliza "Radicacion" o "Radicacion (N)" existente bajo la raíz PQRSD
  const id = await _driveEnsureFolder(token, DRIVE_PQRSD_FOLDER_RADICACION, pqrsRoot);
  try { localStorage.setItem(_DRIVE_LS_RADICACION_ID, id); } catch (e) {}
  return id;
}
const DRIVE_PQRSD_SUB_SOLICITUD = 'Solicitud';
const DRIVE_PQRSD_SUB_RESPUESTA = 'Respuesta';

function pqrsMedioCarpetaLabel(tipo) {
  if (tipo === 'radicacion_correo') return 'Correo';
  if (tipo === 'radicacion_ventanilla') return 'Ventanilla';
  if (tipo === 'radicacion_oficio') return 'Oficio';
  return 'Otros';
}

function pqrsBuildExpedienteCarpetaNombre(pqrsNum, nombreCarpeta, tipo) {
  const numS = String(pqrsNum || '').trim();
  const nom = _driveSafeFolderName(nombreCarpeta, 25);
  const med = pqrsMedioCarpetaLabel(tipo);
  return 'PQRSD-' + numS + (nom ? '-' + nom : '') + '-' + med;
}

function _driveUploadTargetFromTipo(tipo) {
  if (tipo && tipo.startsWith('radicacion')) return 'solicitud';
  return 'respuesta';
}

async function driveEnsurePqrsExpedienteFolders(tipo, pqrsNum, nombreCarpeta, fechaRef, expRef) {
  const tipoS = String(tipo || 'radicacion_otro');
  const numS = String(pqrsNum || '').trim();

  const token = _driveGetBestToken();
  if (!token) {
    throw new Error('Sin token Gmail/Drive. Conecte su correo institucional (menú Drive) e intente de nuevo.');
  }

  // Reutilizar carpetas ya guardadas (evita Radicacion (1) al corregir desde el responsable).
  // Verificar con el token actual: si no las ve, no forzar alta bajo la raíz (403 en Unidad compartida).
  if (expRef && expRef._pqrs_drive_solicitud_folder_id && expRef._pqrs_drive_respuesta_folder_id) {
    const solOk = await _driveVerifyFolderId(token, expRef._pqrs_drive_solicitud_folder_id);
    const resOk = await _driveVerifyFolderId(token, expRef._pqrs_drive_respuesta_folder_id);
    if (solOk && resOk) {
      const pqrsId = expRef._pqrs_drive_folder_id || '';
      const result = {
        pqrsFolderId: pqrsId,
        pqrsFolderLink: expRef._pqrs_drive_folder_link || (pqrsId ? 'https://drive.google.com/drive/folders/' + pqrsId : ''),
        solicitudFolderId: expRef._pqrs_drive_solicitud_folder_id,
        solicitudFolderLink: 'https://drive.google.com/drive/folders/' + expRef._pqrs_drive_solicitud_folder_id,
        respuestaFolderId: expRef._pqrs_drive_respuesta_folder_id,
        respuestaFolderLink: 'https://drive.google.com/drive/folders/' + expRef._pqrs_drive_respuesta_folder_id,
        pathLabel: expRef._pqrs_drive_path_label || ''
      };
      _drivePersistPqrsFoldersOnExp(expRef, result);
      return result;
    }
    console.warn('driveEnsurePqrsExpedienteFolders: carpetas guardadas no accesibles con el token actual; se reintentará resolver.', {
      sol: expRef._pqrs_drive_solicitud_folder_id, res: expRef._pqrs_drive_respuesta_folder_id, solOk: solOk, resOk: resOk
    });
  }

  if (expRef && expRef._pqrs_drive_folder_id) {
    const pqrsOk = await _driveVerifyFolderId(token, expRef._pqrs_drive_folder_id);
    if (pqrsOk) {
      let solId = expRef._pqrs_drive_solicitud_folder_id || '';
      let resId = expRef._pqrs_drive_respuesta_folder_id || '';
      if (!solId || !await _driveVerifyFolderId(token, solId)) {
        solId = await _driveEnsureFolder(token, DRIVE_PQRSD_SUB_SOLICITUD, expRef._pqrs_drive_folder_id);
      }
      if (!resId || !await _driveVerifyFolderId(token, resId)) {
        resId = await _driveEnsureFolder(token, DRIVE_PQRSD_SUB_RESPUESTA, expRef._pqrs_drive_folder_id);
      }
      const result = {
        pqrsFolderId: expRef._pqrs_drive_folder_id,
        pqrsFolderLink: expRef._pqrs_drive_folder_link || 'https://drive.google.com/drive/folders/' + expRef._pqrs_drive_folder_id,
        solicitudFolderId: solId,
        solicitudFolderLink: 'https://drive.google.com/drive/folders/' + solId,
        respuestaFolderId: resId,
        respuestaFolderLink: 'https://drive.google.com/drive/folders/' + resId,
        pathLabel: expRef._pqrs_drive_path_label || ''
      };
      _drivePersistPqrsFoldersOnExp(expRef, result);
      return result;
    }
  }

  if (expRef && expRef._pqrs_drive_solicitud_folder_id && expRef._pqrs_drive_respuesta_folder_id) {
    const solOk = await _driveVerifyFolderId(token, expRef._pqrs_drive_solicitud_folder_id);
    const resOk = await _driveVerifyFolderId(token, expRef._pqrs_drive_respuesta_folder_id);
    if (solOk && resOk) {
      const pqrsId = expRef._pqrs_drive_folder_id || '';
      const result = {
        pqrsFolderId: pqrsId,
        pqrsFolderLink: expRef._pqrs_drive_folder_link || (pqrsId ? 'https://drive.google.com/drive/folders/' + pqrsId : ''),
        solicitudFolderId: expRef._pqrs_drive_solicitud_folder_id,
        solicitudFolderLink: 'https://drive.google.com/drive/folders/' + expRef._pqrs_drive_solicitud_folder_id,
        respuestaFolderId: expRef._pqrs_drive_respuesta_folder_id,
        respuestaFolderLink: 'https://drive.google.com/drive/folders/' + expRef._pqrs_drive_respuesta_folder_id,
        pathLabel: expRef._pqrs_drive_path_label || ''
      };
      _drivePersistPqrsFoldersOnExp(expRef, result);
      return result;
    }
  }

  const nomSlug = _driveSafeFolderName(nombreCarpeta, 25);
  const fechaS = String(fechaRef || '').slice(0, 10);
  const cacheKey = 'pqrsf|' + tipoS + '|' + numS + '|' + fechaS + '|' + nomSlug;
  window._drivePqrsUploadFolderCache = window._drivePqrsUploadFolderCache || {};
  if (window._drivePqrsUploadFolderCache[cacheKey]) {
    const cached = window._drivePqrsUploadFolderCache[cacheKey];
    if (await _driveVerifyFolderId(token, cached.solicitudFolderId)) return cached;
    delete window._drivePqrsUploadFolderCache[cacheKey];
  }

  const pqrsRoot = typeof DRIVE_ROOT_PQRSD_ID !== 'undefined' ? DRIVE_ROOT_PQRSD_ID : '16nxEPrSheDDG5NWtWHCdgBbjg0-UL8sS';

  const ym = _drivePqrsFechaRefAnioMes(fechaRef);
  const pathParts = [];
  let parent = await _driveGetPqrsRadicacionParent(token, pqrsRoot);
  pathParts.push(DRIVE_PQRSD_FOLDER_RADICACION);
  const yearLsKey = 'sst_drive_pqrs_year_' + ym.anio;
  try {
    const storedY = localStorage.getItem(yearLsKey) || '';
    if (storedY && await _driveVerifyFolderId(token, storedY)) {
      parent = storedY;
    } else {
      parent = await _driveEnsureFolder(token, ym.anio, parent);
      try { localStorage.setItem(yearLsKey, parent); } catch (eY) {}
    }
  } catch (eY2) {
    parent = await _driveEnsureFolder(token, ym.anio, parent);
  }
  pathParts.push(ym.anio);
  parent = await _driveEnsureFolder(token, ym.mes, parent);
  pathParts.push(ym.mes);

  const carpNom = pqrsBuildExpedienteCarpetaNombre(numS, nombreCarpeta, tipoS);
  const pqrsFolderId = await _driveEnsureFolder(token, carpNom, parent);
  pathParts.push(carpNom);

  const solicitudFolderId = await _driveEnsureFolder(token, DRIVE_PQRSD_SUB_SOLICITUD, pqrsFolderId);
  const respuestaFolderId = await _driveEnsureFolder(token, DRIVE_PQRSD_SUB_RESPUESTA, pqrsFolderId);

  const result = {
    pqrsFolderId: pqrsFolderId,
    pqrsFolderLink: 'https://drive.google.com/drive/folders/' + pqrsFolderId,
    solicitudFolderId: solicitudFolderId,
    solicitudFolderLink: 'https://drive.google.com/drive/folders/' + solicitudFolderId,
    respuestaFolderId: respuestaFolderId,
    respuestaFolderLink: 'https://drive.google.com/drive/folders/' + respuestaFolderId,
    pathLabel: pathParts.join(' / ')
  };
  window._drivePqrsUploadFolderCache[cacheKey] = result;
  _drivePersistPqrsFoldersOnExp(expRef, result);
  return result;
}

async function driveEnsurePqrsUploadFolder(tipo, pqrsNum, nombreCarpeta, fechaRef, expRef) {
  const folders = await driveEnsurePqrsExpedienteFolders(tipo, pqrsNum, nombreCarpeta, fechaRef, expRef);
  const target = _driveUploadTargetFromTipo(tipo);
  const folderId = target === 'solicitud' ? folders.solicitudFolderId : folders.respuestaFolderId;
  const folderLink = target === 'solicitud' ? folders.solicitudFolderLink : folders.respuestaFolderLink;
  return Object.assign({ folderId: folderId, folderLink: folderLink }, folders);
}

// Lista archivos y subcarpetas de una carpeta Drive (biblioteca / enlaces).
// Nota: con solo drive.file NO se listan carpetas ajenas compartidas por enlace;
// hace falta drive.readonly (reconectar Correos).
async function driveListFolderContents(folderId, pageToken) {
  const token = _driveGetBestToken();
  if (!token) throw new Error('Sin token Gmail/Drive. Conecte su correo en la pestaña Correos.');
  let resolvedId = folderId;
  try {
    if (typeof driveResolveFolderId === 'function') {
      resolvedId = (await driveResolveFolderId(folderId)) || folderId;
    }
  } catch (e) { /* usar id original */ }
  const q = "'" + resolvedId + "' in parents and trashed=false";
  const fields = 'nextPageToken,files(id,name,mimeType,modifiedTime,size,parents,webViewLink,iconLink,description,shortcutDetails)';
  const mapFiles = function(data) {
    return (data.files || []).map(function(f) {
      if (!f) return f;
      if (f.mimeType === 'application/vnd.google-apps.shortcut' &&
          f.shortcutDetails && f.shortcutDetails.targetMimeType === 'application/vnd.google-apps.folder' &&
          f.shortcutDetails.targetId) {
        return Object.assign({}, f, {
          id: f.shortcutDetails.targetId,
          mimeType: 'application/vnd.google-apps.folder',
          _shortcutFrom: f.id
        });
      }
      return f;
    });
  };
  const tryList = async function(extraQs, orderBy) {
    let u = DRIVE_API_BASE + '/files?q=' + encodeURIComponent(q) +
      '&fields=' + encodeURIComponent(fields) +
      '&pageSize=100' + (_DRIVE_API_QS || '') + (extraQs || '');
    if (orderBy) u += '&orderBy=' + encodeURIComponent(orderBy);
    if (pageToken) u += '&pageToken=' + encodeURIComponent(pageToken);
    const res = await fetch(u, { headers: { 'Authorization': 'Bearer ' + token } });
    const data = await res.json().catch(function() { return {}; });
    return { res: res, data: data };
  };
  // Default corpora=user + supportsAllDrives (en _DRIVE_API_QS). No usar
  // corpora=allDrives sin driveId (la API lo rechaza o devuelve vacío).
  let attempt = await tryList('', 'name');
  if (!attempt.res.ok && /orderBy|shared drive|invalid/i.test(String(attempt.data.error && attempt.data.error.message || ''))) {
    attempt = await tryList('', '');
  }
  if (!attempt.res.ok) {
    throw new Error(attempt.data.error && attempt.data.error.message || 'Error listando Drive');
  }
  return { nextPageToken: attempt.data.nextPageToken || '', files: mapFiles(attempt.data) };
}

/** Crea o reutiliza carpeta bajo parentId (mismo nombre → no genera "Nombre (1)"). */
async function driveCreateFolder(name, parentId) {
  const token = _driveGetBestToken();
  if (!token) throw new Error('Sin token Gmail/Drive. Conecte su correo en la pestaña Correos.');
  const nom = String(name || '').trim().slice(0, 120);
  if (!nom) throw new Error('Nombre de carpeta vacío');
  if (!parentId) throw new Error('Carpeta padre no definida');
  const before = await _driveFindFolderInParent(token, nom, parentId);
  const folderId = await _driveEnsureFolder(token, nom, parentId);
  const reused = !!(before && before.id && before.id === folderId);
  return {
    folderId: folderId,
    name: (before && before.id === folderId ? before.name : nom) || nom,
    link: 'https://drive.google.com/drive/folders/' + folderId,
    reused: reused
  };
}

/** Acceso directo a una carpeta Drive ya existente, dentro de la carpeta actual. No la mueve. */
async function driveCreateFolderShortcut(name, parentId, targetFolderId) {
  const token = _driveGetBestToken();
  if (!token) throw new Error('Sin token Gmail/Drive. Conecte su correo en la pestaña Correos.');
  const nom = String(name || '').trim().slice(0, 120);
  const parent = String(parentId || '').trim();
  let target = String(targetFolderId || '').trim();
  if (!nom) throw new Error('Nombre de carpeta vacío');
  if (!parent) throw new Error('Carpeta padre no definida');
  if (!target) throw new Error('Carpeta Drive no válida');
  const meta = await driveGetFileMeta(target);
  if (meta && meta.mimeType === 'application/vnd.google-apps.shortcut' &&
      meta.shortcutDetails && meta.shortcutDetails.targetMimeType === 'application/vnd.google-apps.folder' &&
      meta.shortcutDetails.targetId) {
    target = meta.shortcutDetails.targetId;
  } else if (meta && meta.mimeType && meta.mimeType !== 'application/vnd.google-apps.folder') {
    throw new Error('El enlace no es una carpeta de Drive');
  }
  if (target === parent) throw new Error('Esa carpeta ya es la ubicación actual');
  const body = {
    name: nom,
    mimeType: 'application/vnd.google-apps.shortcut',
    parents: [parent],
    shortcutDetails: { targetId: target }
  };
  const cr = await fetch(DRIVE_API_BASE + '/files' + _DRIVE_API_QS.replace('&', '?'), {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const created = await cr.json().catch(function() { return {}; });
  if (!cr.ok || !created.id) {
    const msg = created && created.error && created.error.message ? created.error.message : ('HTTP ' + cr.status);
    throw new Error('No se pudo vincular la carpeta: ' + msg);
  }
  return {
    folderId: target,
    shortcutId: created.id,
    name: nom,
    link: 'https://drive.google.com/drive/folders/' + target
  };
}

/** Elimina archivo o carpeta (carpetas: borrado recursivo del contenido). */
async function driveDeleteBibliotecaItem(fileId, isFolder) {
  if (!fileId) return false;
  if (isFolder) return !!(await driveDeleteFolderRecursive(fileId));
  if (typeof driveDeleteInstitutional === 'function') {
    const ok = await driveDeleteInstitutional(fileId);
    if (ok) return true;
  }
  return !!(await driveDeleteFile(fileId));
}

// Crea o reutiliza carpeta de oficina bajo la raíz de Recursos (Guaviare).
async function driveEnsureBibliotecaOficinaFolder(oficinaId) {
  const token = _driveGetBestToken();
  if (!token) throw new Error('Sin token Gmail/Drive. Conecte su correo en la pestaña Correos.');
  const ofi = (typeof OFICINAS_DEGUV !== 'undefined' ? OFICINAS_DEGUV : []).find(o => o.id === oficinaId);
  const cod = ofi ? (ofi.codigo || ofi.id) : String(oficinaId || 'Oficina');
  const rootId = typeof DRIVE_ROOT_RECURSOS_ID !== 'undefined' ? DRIVE_ROOT_RECURSOS_ID : '18oV-qm2J4OX1lIoITcqhIs2WJ-iHFk29';
  const lsKey = 'sst_drive_rec_ofi_' + String(cod || '').replace(/\s/g, '_');
  try {
    const stored = localStorage.getItem(lsKey) || '';
    if (stored && await _driveVerifyFolderId(token, stored)) {
      return { folderId: stored, link: 'https://drive.google.com/drive/folders/' + stored };
    }
  } catch (e) {}
  const folderId = await _driveEnsureFolder(token, cod, rootId);
  try { localStorage.setItem(lsKey, folderId); } catch (e2) {}
  return { folderId: folderId, link: 'https://drive.google.com/drive/folders/' + folderId };
}

// Crea carpeta de repositorio: Guaviare → subcarpeta de oficina bajo raíz institucional;
// Guainía/Vaupés → carpeta regional configurada por el administrador.
async function driveEnsureBibliotecaRepoFolder(scope, scopeId, repoTitulo) {
  const token = _driveGetBestToken();
  if (!token) throw new Error('Sin token Gmail/Drive. Conecte su correo en la pestaña Correos.');
  const nom = String(repoTitulo || 'Repositorio').trim().slice(0, 80) || 'Repositorio';
  let parentId = '';
  const esRegional = scope === 'departamento' && (scopeId === 'guainia' || scopeId === 'vaupes');
  if (esRegional) {
    const rootId = typeof getBibliotecaDriveRootId === 'function' ? getBibliotecaDriveRootId(scopeId) : '';
    if (!rootId) throw new Error('Configure la carpeta Drive regional en Configuración → Recursos.');
    parentId = rootId;
  } else if (scope === 'sistema') {
    const rootId = typeof DRIVE_ROOT_RECURSOS_ID !== 'undefined' ? DRIVE_ROOT_RECURSOS_ID : '18oV-qm2J4OX1lIoITcqhIs2WJ-iHFk29';
    parentId = await _driveEnsureFolder(token, 'Sistema', rootId);
  } else {
    let ofiId = scopeId;
    if (scope === 'departamento' && scopeId === 'guaviare') ofiId = 'guaviare';
    if (scope === 'oficina') ofiId = scopeId;
    const base = await driveEnsureBibliotecaOficinaFolder(ofiId || 'guaviare');
    parentId = base.folderId;
  }
  const folderId = await _driveEnsureFolder(token, nom, parentId);
  return { folderId: folderId, link: 'https://drive.google.com/drive/folders/' + folderId };
}
if (typeof window !== 'undefined') {
  window.driveEnsureBibliotecaOficinaFolder = driveEnsureBibliotecaOficinaFolder;
  window.driveEnsureBibliotecaRepoFolder = driveEnsureBibliotecaRepoFolder;
  window.driveListFolderContents = driveListFolderContents;
  window.driveUploadBiblioteca = driveUploadBiblioteca;
  window.driveCreateFolder = driveCreateFolder;
  window.driveCreateFolderShortcut = driveCreateFolderShortcut;
  window.driveDeleteBibliotecaItem = driveDeleteBibliotecaItem;
  window.driveRenameInstitutional = driveRenameInstitutional;
  window.driveMoveFileToFolder = driveMoveFileToFolder;
  window.driveDeleteFile = driveDeleteFile;
  window.driveDeleteInstitutional = driveDeleteInstitutional;
  window.driveDeleteFolderRecursive = driveDeleteFolderRecursive;
  window.driveGetFileMeta = driveGetFileMeta;
}

// Sube archivo a carpeta de biblioteca (description opcional = detalle del documento).
async function driveUploadBiblioteca(blob, filename, mimeType, folderId, description) {
  const token = _driveGetBestToken();
  if (!token) throw new Error('Sin token Gmail/Drive. Conecte su correo en la pestaña Correos.');
  if (!folderId) throw new Error('Carpeta de repositorio no definida.');
  filename = _driveNombreArchivoPlano(filename) || 'archivo';
  const form = new FormData();
  const meta = { name: filename, mimeType: mimeType || 'application/octet-stream', parents: [folderId] };
  const det = String(description || '').trim();
  if (det) meta.description = det.slice(0, 1000);
  form.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
  form.append('file', blob, filename);
  const res = await fetch(DRIVE_UPLOAD_URL, {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + token },
    body: form
  });
  const file = await res.json();
  if (!res.ok) throw new Error(file.error && file.error.message || 'Error subiendo archivo');
  await fetch(DRIVE_API_BASE + '/files/' + file.id + '/permissions', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'reader', type: 'anyone' })
  }).catch(function() {});
  return {
    fileId: file.id,
    driveLink: 'https://drive.google.com/file/d/' + file.id + '/view',
    previewLink: 'https://drive.google.com/file/d/' + file.id + '/preview',
    nombre: filename,
    description: det
  };
}

// Sube un archivo al Drive institucional en la ruta correcta según tipo.
// tipo: 'radicacion_correo'|'radicacion_ventanilla'|'radicacion_oficio'|
//       'radicacion_otro'|'respuesta_borrador'|'respuesta_aprobada'|
//       'respuesta_pendiente'|'soporte_notificacion'|'caratula'
// pqrsNum: número del expediente, nombre: apellido o asunto para carpeta.
async function driveUploadInstitutional(blob, filename, mimeType, tipo, pqrsNum, nombreCarpeta, fechaRef, uploadOpts) {
  uploadOpts = uploadOpts || {};
  const expRef = uploadOpts.expediente || null;
  const token = _driveGetBestToken();
  if (!token) {
    throw new Error('Sin token Gmail/Drive. Conecte su correo de oficina (o la bandeja de Secretaría) con acceso a la carpeta en Drive.');
  }

  let folderId = uploadOpts.folderId || '';
  let folderLink = uploadOpts.folderLink || '';
  let pqrsFolders = uploadOpts.pqrsFolders || null;
  if (!folderId) {
    const tipoS = String(tipo || 'radicacion_otro');
    pqrsFolders = await driveEnsurePqrsExpedienteFolders(tipoS, pqrsNum, nombreCarpeta, fechaRef, uploadOpts.expediente || null);
    const target = uploadOpts.uploadTarget || _driveUploadTargetFromTipo(tipoS);
    folderId = target === 'solicitud' ? pqrsFolders.solicitudFolderId : pqrsFolders.respuestaFolderId;
    folderLink = target === 'solicitud' ? pqrsFolders.solicitudFolderLink : pqrsFolders.respuestaFolderLink;
  }

  // Upload multipart
  filename = _driveNombreArchivoPlano(filename) || 'archivo';
  const form = new FormData();
  const meta = { name: filename, mimeType: mimeType, parents: [folderId] };
  form.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
  form.append('file', blob instanceof Blob ? blob : new Blob([blob], { type: mimeType }));
  const up = await fetch(DRIVE_UPLOAD_URL, {
    method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: form
  });
  if (!up.ok) {
    const t = await up.text().catch(function() { return ''; });
    // drive.file ve la carpeta (readonly) pero no escribe en Respuesta creada por Secretaría
    if (up.status === 403 && typeof gmailHasDriveWriteScope === 'function' && !gmailHasDriveWriteScope()) {
      throw new Error('drive_write_scope_required');
    }
    throw new Error('Drive upload ' + up.status + ': ' + t.slice(0, 120));
  }
  const file = await up.json();

  // Compartir como lector público (anyoneWithLink) — consulta ciudadana
  try {
    await fetch(DRIVE_API_BASE + '/files/' + file.id + '/permissions?supportsAllDrives=true', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'reader', type: 'anyone' })
    });
  } catch (permErr) { console.warn('driveUploadInstitutional perm:', permErr); }

  const previewLink = _drivePreviewLinkForFile(file.id, mimeType, filename);
  if (uploadOpts.expediente && pqrsFolders) {
    _drivePersistPqrsFoldersOnExp(uploadOpts.expediente, pqrsFolders);
  }
  return {
    fileId: file.id,
    driveLink: 'https://drive.google.com/file/d/' + file.id + '/view',
    previewLink: previewLink,
    nombre: filename,
    folderId: folderId,
    folderLink: folderLink,
    pqrsFolders: pqrsFolders
  };
}

function _drivePreviewLinkForFile(fileId, mimeType, filename) {
  const id = String(fileId || '').trim();
  if (!id) return '';
  const mime = String(mimeType || '').toLowerCase();
  const name = String(filename || '').toLowerCase();
  const isImg = mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(name);
  if (isImg) return 'https://drive.google.com/uc?export=view&id=' + id;
  return 'https://drive.google.com/file/d/' + id + '/preview';
}

// Metadatos Drive para un expediente PQRSD (misma carpeta PQRSD-{núm}-{nombre} que radicación).
function pqrsExpDriveNombreCarpeta(e) {
  if (!e) return '';
  return String(e._qd_nombre || e._nombre || e._pn_nombre || e._exp || '').trim();
}

function pqrsExpDriveTipoRadicacion(e) {
  if (!e) return 'radicacion_otro';
  let wf = {};
  try { if (e._pqrs_workflow) wf = JSON.parse(e._pqrs_workflow); } catch (err) { wf = {}; }
  if (wf.tipo_radicacion) return wf.tipo_radicacion;
  if (e._gmail_message_id) return 'radicacion_correo';
  return typeof tipoRadicacionDesdeMedioPqrs === 'function'
    ? tipoRadicacionDesdeMedioPqrs(e.f_f2 || '')
    : 'radicacion_otro';
}

function pqrsExpDriveFechaRef(e) {
  if (!e) return '';
  return e._fecha || e._fecha_solicitud || '';
}

async function driveUploadPqrsExpediente(blob, filename, mimeType, e, opts) {
  opts = opts || {};
  if (!e || typeof esPqrsSecretaria !== 'function' || !esPqrsSecretaria(e)) {
    throw new Error('No es un expediente PQRSD');
  }
  const expId = String(e._exp || '').trim();
  const nombreCarpeta = pqrsExpDriveNombreCarpeta(e);
  const tipo = opts.tipo || pqrsExpDriveTipoRadicacion(e);
  const fechaRef = opts.fechaRef || pqrsExpDriveFechaRef(e);
  const safeLabel = String(opts.label || '').replace(/[<>:"/\\|?*]/g, '_').trim();
  const safeFile = String(filename || 'archivo').replace(/[<>:"/\\|?*]/g, '_');
  let driveName = opts.driveName;
  if (!driveName) {
    if (typeof pqrsBuildDriveFilename === 'function') {
      const kind = opts.kind || (opts.uploadTarget === 'solicitud' ? 'SOL' : ((opts.esAnexo || opts.anexoN) ? 'ANX' : 'RSP'));
      driveName = pqrsBuildDriveFilename(kind, expId, { origName: safeFile || safeLabel, n: opts.anexoN || 1 });
    } else {
      driveName = (expId + '_' + (safeLabel || safeFile)).slice(0, 120);
    }
  }
  return driveUploadInstitutional(blob, driveName, mimeType || 'application/octet-stream', tipo, expId, nombreCarpeta, fechaRef, {
    expediente: e,
    uploadTarget: opts.uploadTarget || 'respuesta'
  });
}

// Versión base64url para adjuntos de correo (usa la misma infraestructura).
async function driveUploadInstitutionalB64(filename, mimeType, base64urlData, tipo, pqrsNum, nombreCarpeta, fechaRef, uploadOpts) {
  const b64 = base64urlData.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const blob = new Blob([bytes], { type: mimeType });
  return driveUploadInstitutional(blob, filename, mimeType, tipo, pqrsNum, nombreCarpeta, fechaRef, uploadOpts);
}

async function _gmailGetAttachmentAny(messageId, attachmentId) {
  // Mensajes radicados en Secretaría (cdaguaviare1): priorizar token de bandeja secretaría.
  if (typeof gmailIsTokenValid === 'function' && gmailIsTokenValid()) {
    try {
      return await gmailGetAttachment(messageId, attachmentId);
    } catch (errSec) {
      console.warn('_gmailGetAttachmentAny (secretaría):', errSec);
    }
  }
  if (typeof _gmailOfiTokenValid === 'function' && _gmailOfiTokenValid()) {
    try {
      const data = await _gmailOfiApi('GET', GMAIL_API_BASE + '/messages/' + messageId + '/attachments/' + attachmentId);
      return data.data;
    } catch (errOfi) {
      console.warn('_gmailGetAttachmentAny (oficina):', errOfi);
    }
  }
  return gmailGetAttachment(messageId, attachmentId);
}

async function subirAdjuntosGmailMsgRespuestaADrive(msg, e) {
  if (!msg || !e || !msg.payload) return [];
  const parts = gmailExtractParts(msg.payload);
  const documentos = [];
  const expId = e._exp || '';
  const nombreCarpeta = e._qd_nombre || e._pn_nombre || expId;
  const fechaExp = e._fecha || e._fecha_solicitud || '';
  const uploadOpts = { expediente: e, uploadTarget: 'respuesta' };
  let anxN = 0;
  for (const att of parts.attachments) {
    if (!att.attachmentId) continue;
    try {
      const b64 = await _gmailGetAttachmentAny(msg.id, att.attachmentId);
      const driveName = pqrsBuildDriveFilename('ANX', expId, { origName: att.filename, n: ++anxN });
      const res = await driveUploadInstitutionalB64(driveName, att.mimeType || 'application/octet-stream', b64, 'respuesta_aprobada', expId, nombreCarpeta, fechaExp, uploadOpts);
      documentos.push({ nombre: att.filename, driveFilename: res.nombre, driveLink: res.driveLink, previewLink: res.previewLink, fileId: res.fileId, tipo: 'archivo', mime: att.mimeType || '' });
    } catch (err) {
      console.warn('subirAdjuntosGmailMsgRespuestaADrive:', att.filename, err);
    }
  }
  return documentos;
}

// ----------------------------------------------------------------
// Drive chat interno — carpeta institucional con retención 30 días
// ----------------------------------------------------------------
async function driveUploadChat(blob, filename, mimeType) {
  const token = _driveGetBestToken();
  if (!token) throw new Error('Sin token Gmail/Drive. Conecte su correo desde el chat o la pestaña Correos.');

  const ref = new Date();
  const anio = ref.getFullYear().toString();
  const mes = DRIVE_MESES_ES[ref.getMonth()];
  let folderId = DRIVE_ROOT_CHAT_ID;
  try {
    const yId = await _driveEnsureFolder(token, anio, DRIVE_ROOT_CHAT_ID);
    if (yId) folderId = yId;
    const mId = await _driveEnsureFolder(token, mes, folderId);
    if (mId) folderId = mId;
  } catch (e) { console.warn('driveUploadChat folder:', e.message); }
  if (!folderId) folderId = DRIVE_ROOT_CHAT_ID;

  const safeName = String(filename || 'archivo').replace(/[^\w.\- áéíóúñÁÉÍÓÚÑ]/g, '_').slice(0, 120);
  const uploadName = _driveNombreArchivoPlano(ref.toISOString().slice(0, 10) + ' ' + safeName);
  const retentionDays = (typeof CHAT_DRIVE_RETENTION_DIAS !== 'undefined') ? CHAT_DRIVE_RETENTION_DIAS : 30;
  const expiresAt = new Date(ref.getTime() + retentionDays * 86400000).toISOString();

  const form = new FormData();
  const meta = { name: uploadName, mimeType: mimeType || 'application/octet-stream', parents: [folderId] };
  form.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
  form.append('file', blob instanceof Blob ? blob : new Blob([blob], { type: mimeType || 'application/octet-stream' }));
  const up = await fetch(DRIVE_UPLOAD_URL, {
    method: 'POST', headers: { 'Authorization': 'Bearer ' + token }, body: form
  });
  if (!up.ok) {
    const t = await up.text().catch(function() { return ''; });
    let hint = '';
    if (up.status === 403) {
      hint = ' Verifique que su correo tenga permiso de edición en la carpeta del chat institucional.';
    }
    throw new Error('Drive upload ' + up.status + ': ' + t.slice(0, 120) + hint);
  }
  const file = await up.json();
  if (!file || !file.id) throw new Error('Drive no devolvió el archivo subido.');

  await fetch(DRIVE_API_BASE + '/files/' + file.id + '/permissions', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'reader', type: 'anyone' })
  }).catch(function() {});

  return {
    fileId: file.id,
    driveLink: 'https://drive.google.com/file/d/' + file.id + '/view',
    previewLink: 'https://drive.google.com/file/d/' + file.id + '/preview',
    nombre: uploadName,
    expiresAt: expiresAt
  };
}

async function driveDeleteFile(fileId) {
  const token = _driveGetBestToken();
  if (!token || !fileId) return false;
  const res = await fetch(DRIVE_API_BASE + '/files/' + encodeURIComponent(fileId), {
    method: 'DELETE',
    headers: { 'Authorization': 'Bearer ' + token }
  });
  return res.ok || res.status === 404;
}

async function chatRegisterDrivePurge(fileId, data) {
  const db = window._db;
  if (!db || !window._fsSetDoc || !window._fsDoc || !fileId) return;
  await window._fsSetDoc(window._fsDoc(db, 'chat_drive_purge', fileId), Object.assign({ fileId: fileId }, data), { merge: true });
}

async function chatDeleteDriveForMessage(m) {
  if (!m || !m.file || !m.file.fileId) return;
  const fileId = m.file.fileId;
  try { await driveDeleteFile(fileId); } catch (e) { console.warn('chatDeleteDriveForMessage:', e.message); }
  const db = window._db;
  if (db && window._fsDeleteDoc && window._fsDoc) {
    try { await window._fsDeleteDoc(window._fsDoc(db, 'chat_drive_purge', fileId)); } catch (e) {}
  }
}

async function chatPurgeExpiredDriveFiles() {
  if (!document.body.classList.contains('sesion-activa')) return false;
  if (!_driveGetBestToken()) return false;
  const db = window._db;
  if (!db || !window._fsGetDocs || !window._fsCollection || !window._fsDeleteDoc || !window._fsDoc) return false;

  const now = new Date().toISOString();
  let purged = false;
  try {
    const snap = await window._fsGetDocs(window._fsCollection(db, 'chat_drive_purge'));
    const expired = snap.docs.filter(function(d) {
      const exp = d.data().expiresAt || '';
      return exp && exp < now;
    });
    for (let i = 0; i < expired.length; i++) {
      const docSnap = expired[i];
      const data = docSnap.data();
      const fileId = data.fileId || docSnap.id;
      await driveDeleteFile(fileId);
      if (data.msgId && data.fsConvId && window._fsUpdateDoc && window._fsDeleteField) {
        try {
          await window._fsUpdateDoc(
            window._fsDoc(db, 'chats', data.fsConvId, 'mensajes', data.msgId),
            { 'file.fileId': window._fsDeleteField(), 'file.driveDeleted': true }
          );
        } catch (e) {}
      }
      await window._fsDeleteDoc(window._fsDoc(db, 'chat_drive_purge', docSnap.id));
      if (typeof chatMensajes !== 'undefined' && Array.isArray(chatMensajes)) {
        chatMensajes.forEach(function(m) {
          if (m.id === data.msgId && m.file) {
            delete m.file.fileId;
            m.file.driveDeleted = true;
          }
        });
      }
      purged = true;
    }
  } catch (err) {
    console.error('chatPurgeExpiredDriveFiles:', err);
  }
  return purged;
}

// HTML del correo → texto de impresión (sin *negritas* ni letras sueltas de Outlook).
function _gmailHtmlToPdfText(html) {
  const raw = String(html || '').trim();
  if (!raw) return '';
  let safe = raw;
  if (typeof DOMPurify !== 'undefined') {
    try { safe = DOMPurify.sanitize(raw, { USE_PROFILES: { html: true } }); } catch (eP) { safe = raw; }
  }
  const wrap = document.createElement('div');
  wrap.setAttribute('aria-hidden', 'true');
  wrap.style.cssText = 'position:fixed;left:-9999px;top:0;width:2400px;white-space:normal;font:13px/1.4 sans-serif;';
  wrap.innerHTML = safe;
  const kill = wrap.querySelectorAll('script,style,noscript,svg');
  for (let i = 0; i < kill.length; i++) {
    if (kill[i].parentNode) kill[i].parentNode.removeChild(kill[i]);
  }
  const brs = wrap.querySelectorAll('br');
  for (let i = 0; i < brs.length; i++) {
    if (brs[i].parentNode) brs[i].parentNode.replaceChild(document.createTextNode('\n'), brs[i]);
  }
  let t = '';
  try {
    document.body.appendChild(wrap);
    t = String(wrap.innerText || wrap.textContent || '').replace(/\r/g, '');
  } finally {
    if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
  }
  t = t.replace(/\u00a0/g, ' ');
  t = t.replace(/[ \t]+\n/g, '\n');
  t = t.replace(/\n{3,}/g, '\n\n');
  return t.trim();
}
function _gmailStripPdfEmphasis(s) {
  return typeof sstPdfStripEmphasis === 'function' ? sstPdfStripEmphasis(s) : String(s || '');
}
function _gmailCollapseSpacedLetters(s) {
  return typeof sstPdfCollapseSpacedLetters === 'function' ? sstPdfCollapseSpacedLetters(s) : String(s || '');
}
function _gmailUnwrapPdfLines(txt) {
  return typeof sstPdfUnwrapLines === 'function' ? sstPdfUnwrapLines(txt) : String(txt || '');
}
// Limpia el cuerpo de un correo para el PDF: elimina citas (líneas con >) y bloques "escribió:".
function _gmailCleanBodyForPdf(txt) {
  const raw = String(txt || '').replace(/\r/g, '');
  if (!raw.trim()) return '';
  const lines = raw.split('\n');
  const out = [];
  let inQuote = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!inQuote && (
      /^>{1,}\s*$/.test(trimmed) ||
      /^On .+wrote:$/i.test(trimmed) ||
      /^El .+ escribi[oó]:$/i.test(trimmed) ||
      /^-{3,}\s*(Original Message|Mensaje original)/i.test(trimmed)
    )) {
      inQuote = true;
      continue;
    }
    if (inQuote) {
      if (/^>{0,1}\s*$/.test(trimmed)) continue;
      if (!/^>/.test(trimmed) && trimmed.length > 0 && !/^On .+wrote:$/i.test(trimmed)) {
        inQuote = false;
      } else {
        continue;
      }
    }
    const cleaned = line.replace(/^>+\s?/g, '').trimEnd();
    out.push(cleaned);
  }
  let result = out.join('\n').trim();
  result = result.replace(/\n{3,}/g, '\n\n');
  return result;
}
function _gmailBodyTextForPdf(ed) {
  ed = ed || {};
  let t = _gmailHtmlToPdfText(ed.cuerpoHtml);
  if (!t) t = String(ed.cuerpoTxt || '');
  if (typeof sstPdfPlainForPrint === 'function') t = sstPdfPlainForPrint(t);
  else {
    t = _gmailStripPdfEmphasis(t);
    t = _gmailCollapseSpacedLetters(t);
    t = _gmailUnwrapPdfLines(t);
  }
  t = _gmailCleanBodyForPdf(t);
  t = _gmailUnwrapPdfLines(t);
  return t.trim();
}
function _pdfWriteCuerpoSolicitud(doc, text, x, y, maxW, lineH, margin) {
  const bottom = typeof cdaPdfContentBottomY === 'function'
    ? cdaPdfContentBottomY(doc, margin)
    : (doc.internal.pageSize.getHeight() - margin);
  const rows = String(text || '').split('\n');
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!String(row || '').trim()) {
      y += Math.round(lineH * 0.55);
      continue;
    }
    const lines = doc.splitTextToSize(String(row).trim(), maxW);
    for (let j = 0; j < lines.length; j++) {
      if (y > bottom) { doc.addPage(); y = margin; }
      doc.text(lines[j], x, y);
      y += lineH;
    }
  }
  return y;
}

// Genera un PDF (soporte de solicitud) a partir del contenido del correo.
// Replica la idea de "imprimir el correo en PDF" como soporte de radicación.
// Devuelve un Blob application/pdf, o null si jsPDF no está disponible.
async function generarPdfSolicitudCorreo(emailData, expId) {
  const jsPDFCtor = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF || null;
  if (!jsPDFCtor) return null;
  const ed = emailData || {};
  const doc = new jsPDFCtor({ unit: 'pt', format: 'a4' });
  const margin = 48;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const maxW = pageW - margin * 2;
  let y = typeof cdaPdfDrawHeader === 'function'
    ? await cdaPdfDrawHeader(doc, 'SOPORTE DE SOLICITUD — PQRSD', 'Radicación por correo electrónico' + (expId ? ' · Radicado: ' + expId : ''))
    : margin;

  if (!(typeof cdaPdfDrawHeader === 'function')) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13);
    doc.text('SOPORTE DE SOLICITUD — PQRSD', margin, y); y += 18;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    doc.setTextColor(110);
    doc.text('Corporación CDA — Radicación por correo electrónico', margin, y); y += 16;
    doc.setTextColor(0);
    if (expId) { doc.setFont('helvetica', 'bold'); doc.text('Radicado: PQRSD #' + expId, margin, y); y += 16; }
    doc.setDrawColor(190); doc.line(margin, y, pageW - margin, y); y += 18;
  } else if (expId) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(0);
    doc.text('Radicado: PQRSD #' + expId, margin, y); y += 14;
  }

  const fechaMsg = (typeof fmtFechaHora === 'function' ? fmtFechaHora(ed.fecha) : '') || ed.fecha || '';
  const fechaRad = typeof fmtFechaHora === 'function' ? fmtFechaHora(new Date()) : '';
  const meta = [
    ['Remitente:', ed.remitente || ''],
    ['Fecha del mensaje:', fechaMsg],
    ['Fecha de radicación:', fechaRad],
    ['Asunto:', ed.asunto || '']
  ];
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  let metaLabelW = 0;
  meta.forEach(function(row) {
    const w = doc.getTextWidth(row[0]);
    if (w > metaLabelW) metaLabelW = w;
  });
  const metaValueX = margin + Math.ceil(metaLabelW) + 12;
  const metaValueMaxW = Math.max(80, pageW - margin - metaValueX);
  meta.forEach(function(row) {
    doc.setFont('helvetica', 'bold'); doc.text(row[0], margin, y);
    doc.setFont('helvetica', 'normal');
    const lines = doc.splitTextToSize(String(row[1] || ''), metaValueMaxW);
    y = _pdfWriteLines(doc, lines, metaValueX, y, 14, pageH, margin);
    y += 2;
  });
  y += 6; doc.setDrawColor(190); doc.line(margin, y, pageW - margin, y); y += 18;

  doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
  doc.text('Contenido de la solicitud:', margin, y); y += 16;
  doc.setFont('helvetica', 'normal');
  const cuerpo = _gmailBodyTextForPdf(ed) || String(ed.asunto || '(sin contenido de texto)').trim();
  const lineH = 13;
  const bottomY = typeof cdaPdfContentBottomY === 'function' ? cdaPdfContentBottomY(doc, margin) : (pageH - margin);
  y = _pdfWriteCuerpoSolicitud(doc, cuerpo, margin, y, maxW, lineH, margin);

  // Nota de anexos (no se suben al Drive; llegan al correo de la oficina).
  if (ed.adjuntosInfo && ed.adjuntosInfo.length) {
    y += 10; if (y > bottomY) { doc.addPage(); y = margin; }
    doc.setDrawColor(190); doc.line(margin, y, pageW - margin, y); y += 16;
    doc.setFont('helvetica', 'bold'); doc.text('Anexos del correo original (' + ed.adjuntosInfo.length + '):', margin, y); y += 14;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(90);
    ed.adjuntosInfo.forEach(function(a) {
      if (y > bottomY) { doc.addPage(); y = margin; }
      doc.text('• ' + (a.nombre || 'adjunto'), margin + 6, y); y += 12;
    });
    doc.setTextColor(0);
    if (y > bottomY) { doc.addPage(); y = margin; }
    doc.setFontSize(8); doc.setTextColor(130);
    doc.text('Los anexos no se almacenan en Drive; se conservan en el correo reenviado a la oficina responsable.', margin, y);
    doc.setTextColor(0);
  }

  if (typeof cdaPdfDrawFooterAllPages === 'function') cdaPdfDrawFooterAllPages(doc);
  return doc.output('blob');
}

function tipoRadicacionDesdeMedioPqrs(medio) {
  const m = typeof normMedioRecepcionPqrs === 'function' ? normMedioRecepcionPqrs(medio || '') : String(medio || '');
  if (m === 'Ventanilla') return 'radicacion_ventanilla';
  if (/correo/i.test(m)) return 'radicacion_correo';
  return 'radicacion_otro';
}

function _pdfMedioRadicacionLabel(medio) {
  const m = typeof normMedioRecepcionPqrs === 'function' ? normMedioRecepcionPqrs(medio || '') : String(medio || '');
  if (m === 'Ventanilla') return 'Radicación en ventanilla';
  if (m === 'Teléfono') return 'Radicación por teléfono';
  if (m === 'Web') return 'Radicación por página web';
  return 'Radicación — ' + (m || 'otro medio');
}

function _pdfWriteLines(doc, lines, x, y, lineH, pageH, margin) {
  const bottom = (typeof cdaPdfContentBottomY === 'function')
    ? cdaPdfContentBottomY(doc, margin)
    : (pageH - margin);
  for (let i = 0; i < lines.length; i++) {
    if (y > bottom) { doc.addPage(); y = margin; }
    doc.text(lines[i], x, y);
    y += lineH;
  }
  return y;
}

/** Datos de sedes / contacto (plantilla Comunicación Externa CDA). */
function cdaPdfDatosPieLines() {
  return [
    'Sede Principal: Inírida – Guainía, Calle 26 No 11-131. Tel: (608) 3143717167 – 3115138768 – 3102051477',
    'Seccional Guaviare: San José del Guaviare, Transv. 20 No 12-135. Cel: 311 513 88 04',
    'Seccional Vaupés: Mitú, Av. 15 No. 8-144. Cel.: 310 7869166',
    'Website: www.cda.gov.co  ·  e-mail: contactenos@cda.gov.co'
  ];
}
function cdaPdfContentBottomY(doc, margin) {
  const pageH = doc.internal.pageSize.getHeight();
  return pageH - (margin || 48) - 52;
}
var _cdaLogoPdfDataUrl = null;
async function cdaLoadLogoPdfDataUrl() {
  if (_cdaLogoPdfDataUrl) return _cdaLogoPdfDataUrl;
  const candidates = ['assets/logo-cda-pdf.png?v=20261002', 'assets/logo-cda.png', 'assets/logo-cda-icon.png'];
  for (let i = 0; i < candidates.length; i++) {
    try {
      const url = new URL(candidates[i], window.location.href).href;
      const res = await fetch(url, { cache: 'force-cache' });
      if (!res.ok) continue;
      const blob = await res.blob();
      _cdaLogoPdfDataUrl = await new Promise(function(resolve, reject) {
        const r = new FileReader();
        r.onload = function() { resolve(r.result); };
        r.onerror = reject;
        r.readAsDataURL(blob);
      });
      if (_cdaLogoPdfDataUrl) return _cdaLogoPdfDataUrl;
    } catch (err) { /* try next */ }
  }
  return null;
}
/** Encabezado corporativo con logo CDA. Devuelve Y tras el encabezado. */
async function cdaPdfDrawHeader(doc, titulo, subtitulo) {
  const margin = 48;
  const pageW = doc.internal.pageSize.getWidth();
  let y = 32;
  const logo = await cdaLoadLogoPdfDataUrl();
  const logoW = 78;
  const logoH = 50;
  if (logo) {
    try { doc.addImage(logo, 'PNG', margin, y - 4, logoW, logoH); } catch (err) { console.warn('cdaPdf logo:', err); }
  }
  const textX = logo ? (margin + logoW + 12) : margin;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(25, 55, 35);
  doc.text('Corporación para el Desarrollo Sostenible', textX, y + 10);
  doc.text('del Norte y el Oriente Amazónico — CDA', textX, y + 23);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(90);
  doc.text('Dirección Seccional Guaviare', textX, y + 36);
  y = Math.max(y + logoH + 6, y + 48);
  doc.setDrawColor(0, 110, 60); doc.setLineWidth(1.1);
  doc.line(margin, y, pageW - margin, y); y += 14;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(0);
  if (titulo) { doc.text(String(titulo), margin, y); y += 14; }
  if (subtitulo) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(100);
    doc.text(String(subtitulo), margin, y); y += 12; doc.setTextColor(0);
  }
  doc.setDrawColor(190); doc.setLineWidth(0.5);
  doc.line(margin, y, pageW - margin, y); y += 14;
  return y;
}
/** Pie institucional (sedes y contacto) en la página actual. */
function cdaPdfDrawFooter(doc) {
  const margin = 48;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const lines = cdaPdfDatosPieLines();
  let y = pageH - margin - 44;
  doc.setDrawColor(0, 110, 60); doc.setLineWidth(0.7);
  doc.line(margin, y, pageW - margin, y); y += 9;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(75);
  lines.forEach(function(ln) {
    doc.text(ln, margin, y);
    y += 8;
  });
  doc.setTextColor(0);
}
/** Dibuja el pie en todas las páginas del documento. */
function cdaPdfDrawFooterAllPages(doc) {
  const n = doc.getNumberOfPages ? doc.getNumberOfPages() : 1;
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    cdaPdfDrawFooter(doc);
  }
}
window.cdaPdfDatosPieLines = cdaPdfDatosPieLines;
window.cdaLoadLogoPdfDataUrl = cdaLoadLogoPdfDataUrl;
window.cdaPdfDrawHeader = cdaPdfDrawHeader;
window.cdaPdfDrawFooter = cdaPdfDrawFooter;
window.cdaPdfDrawFooterAllPages = cdaPdfDrawFooterAllPages;
window.cdaPdfContentBottomY = cdaPdfContentBottomY;
window._pdfWriteCuerpoSolicitud = _pdfWriteCuerpoSolicitud;

// PDF soporte para radicación manual (ventanilla, teléfono, web, etc.).
async function generarPdfSolicitudManual(opts) {
  const jsPDFCtor = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF || null;
  if (!jsPDFCtor) return null;
  opts = opts || {};
  const doc = new jsPDFCtor({ unit: 'pt', format: 'a4' });
  const margin = 48;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const maxW = pageW - margin * 2;
  const lineH = 13;
  const expId = opts.expId || '';
  const medio = opts.medio || 'Ventanilla';
  let y = typeof cdaPdfDrawHeader === 'function'
    ? await cdaPdfDrawHeader(doc, 'SOPORTE DE SOLICITUD — PQRSD', _pdfMedioRadicacionLabel(medio) + (expId ? ' · Radicado: ' + expId : ''))
    : margin;

  if (!(typeof cdaPdfDrawHeader === 'function')) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13);
    doc.text('SOPORTE DE SOLICITUD — PQRSD', margin, y); y += 18;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    doc.setTextColor(110);
    doc.text('Corporación CDA — ' + _pdfMedioRadicacionLabel(medio), margin, y); y += 16;
    doc.setTextColor(0);
    if (expId) { doc.setFont('helvetica', 'bold'); doc.text('Radicado: PQRSD #' + expId, margin, y); y += 16; }
    doc.setDrawColor(190); doc.line(margin, y, pageW - margin, y); y += 18;
  }

  const meta = [
    ['Tipo:', opts.tipo || 'Petición'],
    ['Medio recepción:', typeof normMedioRecepcionPqrs === 'function' ? normMedioRecepcionPqrs(medio) : medio],
    ['Fecha solicitud:', typeof fmtF === 'function' ? fmtF(opts.fechaSol || '') : (opts.fechaSol || '')],
    ['Fecha radicación:', typeof fmtFechaHora === 'function' ? fmtFechaHora(opts.fecha || new Date()) : (typeof fmtF === 'function' ? fmtF(opts.fecha || '') : (opts.fecha || ''))]
  ];
  if (opts.fechaTermino) meta.push(['Fecha término:', typeof fmtF === 'function' ? fmtF(opts.fechaTermino) : opts.fechaTermino]);
  if (typeof medioNotificacionLabel === 'function' && opts.medioNotif) {
    meta.push(['Medio notificación:', medioNotificacionLabel(opts.medioNotif)]);
  }
  doc.setFontSize(10);
  meta.forEach(function(row) {
    doc.setFont('helvetica', 'bold'); doc.text(row[0], margin, y);
    doc.setFont('helvetica', 'normal');
    const lines = doc.splitTextToSize(String(row[1] || ''), maxW - 90);
    y = _pdfWriteLines(doc, lines, margin + 90, y, 14, pageH, margin);
    y += 2;
  });
  y += 4; doc.setDrawColor(190); doc.line(margin, y, pageW - margin, y); y += 18;

  doc.setFont('helvetica', 'bold'); doc.text('Interesado', margin, y); y += 16;
  doc.setFont('helvetica', 'normal');
  if (opts.anon) {
    y = _pdfWriteLines(doc, ['Solicitud anónima'], margin, y, lineH, pageH, margin);
    const anonContact = [];
    if (opts.correo) anonContact.push(['Correo (notificación):', opts.correo]);
    if (opts.tel) anonContact.push(['Teléfono (notificación):', opts.tel]);
    anonContact.forEach(function(row) {
      doc.setFont('helvetica', 'bold'); doc.text(row[0], margin, y);
      doc.setFont('helvetica', 'normal');
      const lines = doc.splitTextToSize(String(row[1]), maxW - 150);
      y = _pdfWriteLines(doc, lines, margin + 150, y, 14, pageH, margin);
      y += 2;
    });
  } else {
    const inter = [
      ['Nombre / entidad:', opts.nombre || ''],
      ['Identificación:', opts.ident || ''],
      ['Correo:', opts.correo || ''],
      ['Teléfono:', opts.tel || '']
    ];
    if (opts.tipoPersona === 'juridica' && opts.pjEmpresa) {
      inter.unshift(['Razón social:', opts.pjEmpresa]);
      if (opts.pjNit) inter.splice(1, 0, ['NIT:', opts.pjNit]);
    }
    inter.forEach(function(row) {
      if (!row[1]) return;
      doc.setFont('helvetica', 'bold'); doc.text(row[0], margin, y);
      doc.setFont('helvetica', 'normal');
      const lines = doc.splitTextToSize(String(row[1]), maxW - 100);
      y = _pdfWriteLines(doc, lines, margin + 100, y, 14, pageH, margin);
      y += 2;
    });
  }
  y += 4; doc.setDrawColor(190); doc.line(margin, y, pageW - margin, y); y += 18;

  doc.setFont('helvetica', 'bold'); doc.text('Asunto:', margin, y); y += 14;
  doc.setFont('helvetica', 'normal');
  y = _pdfWriteLines(doc, doc.splitTextToSize(String(opts.asunto || ''), maxW), margin, y, lineH, pageH, margin);
  y += 8;
  doc.setFont('helvetica', 'bold'); doc.text('Detalle de la solicitud:', margin, y); y += 14;
  doc.setFont('helvetica', 'normal');
  const detRaw = String(opts.detalle || '').trim();
  const detalle = ((typeof sstPdfPlainForPrint === 'function' ? sstPdfPlainForPrint(detRaw) : detRaw.replace(/\r/g, '')) || '(sin detalle adicional)');
  y = _pdfWriteLines(doc, doc.splitTextToSize(detalle, maxW), margin, y, lineH, pageH, margin);

  const anexosNombres = opts.anexosNombres || [];
  if (anexosNombres.length) {
    y += 10; if (y > cdaPdfContentBottomY(doc, margin)) { doc.addPage(); y = margin; }
    doc.setDrawColor(190); doc.line(margin, y, pageW - margin, y); y += 16;
    doc.setFont('helvetica', 'bold'); doc.text('Anexos digitales (' + anexosNombres.length + '):', margin, y); y += 14;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(90);
    anexosNombres.forEach(function(n) {
      if (y > cdaPdfContentBottomY(doc, margin)) { doc.addPage(); y = margin; }
      doc.text('• ' + n, margin + 6, y); y += 12;
    });
    doc.setTextColor(0); doc.setFontSize(10);
  }

  if (typeof cdaPdfDrawFooterAllPages === 'function') cdaPdfDrawFooterAllPages(doc);
  return doc.output('blob');
}

// Radicación manual: genera PDF de solicitud + sube anexos al Drive (misma carpeta PQRSD).
// El PDF se genera siempre, también sin anexos (es el documento de solicitud, como en correo).
async function subirSoporteRadicacionManual(opts) {
  opts = opts || {};
  const expId = String(opts.expId || '').trim();
  const tipoRad = opts.tipoRadicacion || tipoRadicacionDesdeMedioPqrs(opts.medio);
  const fechaRef = opts.fecha || '';
  const nombreCarpeta = String(opts.nombreCarpeta || opts.nombre || (opts.anon ? 'Anonimo' : opts.asunto) || '').trim();
  const anexosRaw = Array.isArray(opts.anexosFiles) ? opts.anexosFiles : (Array.isArray(opts.anexos) ? opts.anexos : []);
  const anexosFiles = anexosRaw.filter(Boolean);
  const anexosNombres = anexosFiles.map(function(f) { return f.name || 'anexo'; });

  if (!_driveGetBestToken() && typeof sstSolicitarDriveParaPqrs === 'function') {
    await sstSolicitarDriveParaPqrs(opts.expediente || null);
  }
  if (!_driveGetBestToken()) {
    throw new Error('Sin token Gmail/Drive para subir el PDF de solicitud.');
  }

  const uploaded = [];
  let soporte = null;
  let solicitud = null;
  let pqrsFolder = null;
  const silentNotif = !!opts.silentNotif;
  try {
    driveResetPqrsRadicacionCaches();
    pqrsFolder = await driveEnsurePqrsExpedienteFolders(tipoRad, expId, nombreCarpeta, fechaRef, opts.expediente || null);
    const uploadOpts = {
      folderId: pqrsFolder.solicitudFolderId,
      folderLink: pqrsFolder.solicitudFolderLink,
      pqrsFolders: pqrsFolder,
      uploadTarget: 'solicitud',
      expediente: opts.expediente || null
    };
    if (opts.solicitudFile) {
      const solFile = opts.solicitudFile;
      const solDocName = (typeof pqrsBuildDriveFilename === 'function'
        ? pqrsBuildDriveFilename('SOL', expId, { origName: solFile.name || 'solicitud.pdf' })
        : (expId + ' SOL.pdf')).replace(/ SOL\.([^.]+)$/, ' SOLICITUD.$1');
      solicitud = await driveUploadInstitutional(
        solFile,
        solDocName,
        solFile.type || 'application/octet-stream',
        tipoRad,
        expId,
        nombreCarpeta,
        fechaRef,
        uploadOpts
      );
      if (solicitud && solicitud.driveLink) {
        solicitud.nombre = solDocName;
        solicitud.tipo = 'soporte_radicacion';
        solicitud.es_solicitud = true;
        uploaded.push(solicitud);
      } else {
        solicitud = null;
      }
    }
    if (!opts.sinSoporte) {
      if (!silentNotif) notif('🖨️ Generando soporte PDF y subiendo al Drive institucional…', 'info');
      const pdfBlob = await generarPdfSolicitudManual(Object.assign({}, opts, { anexosNombres: anexosNombres }));
      if (!pdfBlob) {
        throw new Error('No se pudo generar el PDF de solicitud (jsPDF no disponible).');
      }
      const solName = typeof pqrsBuildDriveFilename === 'function'
        ? pqrsBuildDriveFilename('SOL', expId, { ext: 'pdf' })
        : ('Solicitud_PQRSD-' + expId + '.pdf');
      soporte = await driveUploadInstitutional(
        pdfBlob,
        solName,
        'application/pdf',
        tipoRad,
        expId,
        nombreCarpeta,
        fechaRef,
        uploadOpts
      );
      if (!soporte || !soporte.driveLink) {
        throw new Error('No se pudo subir el PDF de solicitud a Drive.');
      }
      soporte.nombre = soporte.nombre || solName;
      soporte.tipo = 'soporte_radicacion';
      uploaded.push(soporte);
    }

    for (let i = 0; i < anexosFiles.length; i++) {
      const file = anexosFiles[i];
      const origName = file.name || ('anexo-' + (i + 1));
      const driveName = typeof pqrsBuildDriveFilename === 'function'
        ? pqrsBuildDriveFilename('ANX', expId, { origName: origName, n: i + 1 })
        : ('ANEXO PQRSD ' + expId + ' ' + origName.replace(/[<>:"/\\|?*]/g, '_'));
      const up = await driveUploadInstitutional(
        file,
        driveName,
        file.type || 'application/octet-stream',
        tipoRad,
        expId,
        nombreCarpeta,
        fechaRef,
        uploadOpts
      );
      up.nombre = driveName;
      up.tipo = up.tipo || 'anexo_radicacion';
      uploaded.push(up);
    }

    if (!silentNotif) {
      if (soporte) {
        const extra = uploaded.length > 1 ? ' y ' + (uploaded.length - 1) + ' anexo(s)' : '';
        const loc = pqrsFolder && pqrsFolder.pathLabel ? ' · ' + pqrsFolder.pathLabel : '';
        notif('✅ Soporte PDF' + extra + ' subido(s) al Drive institucional' + loc + '.', 'ok');
      } else if (uploaded.length) {
        notif('✅ ' + uploaded.length + ' anexo(s) subido(s) al Drive institucional.', 'ok');
      }
    }
  } catch (e) {
    console.warn('subirSoporteRadicacionManual:', e);
    if (!silentNotif && typeof notif === 'function') {
      notif('⚠️ No se pudo subir el soporte al Drive: ' + (e.message || 'revise la conexión Gmail'), 'warn');
    }
    throw e;
  }

  return {
    soporte: soporte,
    solicitud: solicitud,
    anexos: uploaded.filter(function(u) { return u !== soporte && u !== solicitud; }),
    all: uploaded,
    link: solicitud ? solicitud.driveLink : (soporte ? soporte.driveLink : (uploaded[0] ? uploaded[0].driveLink : '')),
    folderLink: pqrsFolder ? pqrsFolder.pqrsFolderLink : '',
    pqrsFolderId: pqrsFolder ? pqrsFolder.pqrsFolderId : '',
    solicitudFolderId: pqrsFolder ? pqrsFolder.solicitudFolderId : '',
    respuestaFolderId: pqrsFolder ? pqrsFolder.respuestaFolderId : '',
    pathLabel: pqrsFolder ? pqrsFolder.pathLabel : ''
  };
}

// Auto-upload del soporte al radicar desde correo si aún no se ha subido.
// Genera un PDF del correo (la solicitud) y lo sube al Drive institucional.
// Los anexos del correo NO se suben a Drive: se reenvían adjuntos al correo de la oficina.
// Llamada desde pqrs.js tras el reenvío a oficina.
async function gmailAutoUploadPendingAttachments(expIdHint, nombreHint) {
  if (!window._gmailPendingMsgId) return;           // no viene de Gmail
  if (window._gmailPendingAttachments && window._gmailPendingAttachments.length) return; // ya subido
  const ed = window._gmailPendingEmailData;
  if (!_gmailCurrentMsg || _gmailCurrentMsg.id !== window._gmailPendingMsgId) return; // sin msg en memoria
  if (!gmailIsTokenValid()) {
    notif('⚠️ La sesión de Gmail expiró. El soporte NO se vinculará a este PQRSD. Reconecte la bandeja y vuelva a radicar.', 'err');
    return;
  }
  try {
    driveResetPqrsRadicacionCaches();
    const fechaRef = typeof hoy === 'function' ? hoy() : '';
    const pqrsFolder = await driveEnsurePqrsExpedienteFolders('radicacion_correo', expIdHint || '', nombreHint || '', fechaRef);
    window._gmailPendingPqrsFolders = pqrsFolder;
    const uploadOpts = {
      folderId: pqrsFolder.solicitudFolderId,
      folderLink: pqrsFolder.solicitudFolderLink,
      pqrsFolders: pqrsFolder,
      uploadTarget: 'solicitud'
    };
    notif('🖨️ Generando PDF de la solicitud y subiéndolo al Drive…', 'info');
    let soporte = null;

    // 1) Intentar PDF (soporte preferido).
    const pdfBlob = await generarPdfSolicitudCorreo(ed || {}, expIdHint);
    if (pdfBlob) {
      const solName = typeof pqrsBuildDriveFilename === 'function'
        ? pqrsBuildDriveFilename('SOL', expIdHint || '', { ext: 'pdf' })
        : ('Solicitud_PQRSD-' + (expIdHint || '') + '.pdf');
      soporte = await driveUploadInstitutional(
        pdfBlob, solName,
        'application/pdf', 'radicacion_correo', expIdHint || '', nombreHint || '', typeof hoy === 'function' ? hoy() : '', uploadOpts
      );
    } else if (ed && ed.cuerpoHtml) {
      // 2) Respaldo: subir el cuerpo como HTML si jsPDF no está disponible.
      const htmlBlob = new Blob([ed.cuerpoHtml], { type: 'text/html' });
      const htmlName = typeof pqrsBuildDriveFilename === 'function'
        ? pqrsBuildDriveFilename('SOL', expIdHint || '', { ext: 'html' })
        : ('Solicitud_PQRSD-' + (expIdHint || '') + '.html');
      soporte = await driveUploadInstitutional(
        htmlBlob, htmlName,
        'text/html', 'radicacion_correo', expIdHint || '', nombreHint || '', typeof hoy === 'function' ? hoy() : '', uploadOpts
      );
    }

    if (soporte) {
      window._gmailPendingAttachments = [soporte];
    }
    if (window._gmailPendingAttachments && window._gmailPendingAttachments.length) {
      if (typeof sstCargaHide === 'function' && window._confirmRadicacionLoading) sstCargaHide();
    } else {
      notif('⚠️ No se pudo generar el soporte PDF en Drive. La oficina recibe los anexos en el correo reenviado.', 'warn');
    }
  } catch (e) {
    if (typeof sstCargaHide === 'function' && window._confirmRadicacionLoading) sstCargaHide();
    console.warn('gmailAutoUploadPendingAttachments:', e.message);
  }
}

async function subirAdjuntosEmailADrive(msg, expIdHint, nombreHint) {
  const parts = gmailExtractParts(msg.payload);
  const results = [];
  const pqrsNum = expIdHint || '';
  const nombreCarpeta = nombreHint || '';
  for (const att of parts.attachments) {
    if (!att.attachmentId) continue;
    try {
      const data = typeof _gmailGetAttachmentAny === 'function'
        ? await _gmailGetAttachmentAny(msg.id, att.attachmentId)
        : await gmailGetAttachment(msg.id, att.attachmentId);
      let file;
      if (_driveEsGuaviare()) {
        // Use institutional Drive with correct folder type
        const driveName = (typeof pqrsBuildDriveFilename === 'function' && pqrsNum)
          ? pqrsBuildDriveFilename('ANX', pqrsNum, { origName: att.filename, n: results.length + 1 })
          : att.filename;
        file = await driveUploadInstitutionalB64(driveName, att.mimeType || 'application/octet-stream', data, 'radicacion_correo', pqrsNum, nombreCarpeta);
      } else {
        file = await driveUploadFile(att.filename, att.mimeType, data);
      }
      results.push(file);
    } catch (e) {
      console.error('Error subiendo adjunto:', att.filename, e);
      notif('Error al subir "' + att.filename + '": ' + e.message, 'err');
    }
  }
  return results;
}

// ----------------------------------------------------------------
// Gmail API — enviar correos (RFC 2822 en base64url)
// ----------------------------------------------------------------
function _buildMimeEmail(to, subject, htmlBody) {
  const subjectPlain = typeof _normalizeEmailSubjectText === 'function'
    ? _normalizeEmailSubjectText(subject) : subject;
  const subjectEncoded = typeof _encodeEmailSubject === 'function'
    ? _encodeEmailSubject(subjectPlain)
    : ('=?UTF-8?B?' + btoa(unescape(encodeURIComponent(subjectPlain))) + '?=');
  const bodyB64 = btoa(unescape(encodeURIComponent(htmlBody)));
  const boundary = 'sst_' + Date.now();
  const lines = [
    'MIME-Version: 1.0',
    'To: ' + to,
    'Subject: ' + subjectEncoded,
    'Content-Type: multipart/alternative; boundary="' + boundary + '"',
    '',
    '--' + boundary,
    'Content-Type: text/plain; charset=UTF-8',
    '',
    htmlBody.replace(/<[^>]+>/g, '').slice(0, 500),
    '',
    '--' + boundary,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    bodyB64,
    '',
    '--' + boundary + '--'
  ].join('\r\n');
  const raw = btoa(unescape(encodeURIComponent(lines)));
  return raw.replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

// Firma HTML de la cuenta Secretaría (sendAs primario de Gmail)
let _gmailSecSignatureHtml = '';
let _gmailSecSignatureLoaded = false;
async function gmailLoadSecSignature(force) {
  if (_gmailSecSignatureLoaded && !force) return _gmailSecSignatureHtml;
  try {
    if (!gmailIsTokenValid()) { _gmailSecSignatureHtml = ''; return ''; }
    const data = await gmailApiCall('GET', GMAIL_API_BASE + '/settings/sendAs', null, { keepToken: true });
    const primary = (data.sendAs || []).find(function(s){ return s.isPrimary; }) || (data.sendAs || [])[0];
    _gmailSecSignatureHtml = (primary && primary.signature) ? String(primary.signature) : '';
    _gmailSecSignatureLoaded = true;
  } catch (e) {
    _gmailSecSignatureHtml = '';
    _gmailSecSignatureLoaded = false;
  }
  return _gmailSecSignatureHtml;
}
function gmailAppendSecSignatureHtml(htmlBody) {
  const sig = String(_gmailSecSignatureHtml || '').trim();
  if (!sig) return htmlBody || '';
  // Evitar duplicar si el cuerpo ya incluye la firma
  if (htmlBody && sig.length > 40 && htmlBody.indexOf(sig.slice(0, Math.min(80, sig.length))) >= 0) return htmlBody;
  return (htmlBody || '') +
    '<div><br><div style="border-top:1px solid #e0e0e0;padding-top:8px">' + sig + '</div></div>';
}
async function gmailSend(to, subject, htmlBody, threadId) {
  try { await gmailLoadSecSignature(false); } catch (e) {}
  const raw = _buildMimeEmail(to, subject, gmailAppendSecSignatureHtml(htmlBody));
  const body = { raw };
  if (threadId) body.threadId = threadId;
  return gmailApiCall('POST', GMAIL_API_BASE + '/messages/send', body);
}
// Alias used by core.js workflow (sends via secretary token)
async function gmailSendMessage(to, subject, htmlBody) {
  return gmailSend(to, subject, htmlBody);
}

// Repara texto UTF-8 leído erróneamente como Latin-1 (ej. "PETICIÃ"N" → "PETICIÓN").
function _repairUtf8Mojibake(str) {
  if (!str || typeof str !== 'string') return str;
  var s = str;
  var badCount = function(t) { return (String(t || '').match(/Ã|Â|ƒ|\uFFFD/g) || []).length; };
  try {
    if (/[\u0080-\u00ff]/.test(s)) {
      var viaEscape = decodeURIComponent(escape(s));
      if (viaEscape && viaEscape !== s && badCount(viaEscape) <= badCount(s)) s = viaEscape;
    }
  } catch (e1) {}
  for (var pass = 0; pass < 3; pass++) {
    if (!/[\u0080-\u00ff]/.test(s)) break;
    try {
      var bytes = new Uint8Array(s.length);
      for (var i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i) & 0xff;
      var decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      if (!decoded || decoded === s) break;
      var badBefore = badCount(s);
      var badAfter = badCount(decoded);
      if (badAfter < badBefore || (badBefore > 0 && badAfter === 0)) s = decoded;
      else if (badBefore > 0 && !/Ãƒ/.test(decoded)) s = decoded;
      else break;
    } catch (e2) { break; }
  }
  return s;
}

// Asunto legible: RFC 2047 + corrección de mojibake (una o varias capas).
function _normalizeEmailSubjectText(str) {
  var s = String(str || '').trim();
  if (!s) return s;
  for (var pass = 0; pass < 4; pass++) {
    var next = _decodeEmailHeaderRfc2047(s);
    next = _repairUtf8Mojibake(next);
    if (next === s) break;
    s = next;
  }
  return s.trim();
}

/** Asunto de cabecera Gmail/API → texto UTF-8 legible (RFC 2047 + mojibake). */
function gmailGetSubjectHeader(headers) {
  var raw = gmailGetHeader(headers, 'subject') || '';
  return _normalizeEmailSubjectText(raw);
}

/** Asunto para guardar en PQRSD (radicación): normalizado y sin Fwd/Re. */
function pqrsAsuntoFromEmailSubject(subj) {
  var s = _normalizeEmailSubjectText(subj);
  s = s.replace(/^(\s*(Fwd?|Re|RV|AW|RES):\s*)+/gi, '').trim();
  return s;
}

/** Quita Fwd/Re y el PQRSD # de este radicado, las veces que haga falta, antes de volver a anteponerlo. */
function pqrsSubjectSinPrefijoRadicado(subj, expId) {
  var s = _normalizeEmailSubjectText(subj);
  var id = String(expId || '').trim();
  var idRe = null;
  if (id) {
    var esc = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    idRe = new RegExp('^\\s*\\[?\\s*PQRSD\\s*#\\s*' + esc + '\\s*\\]?\\s*:?\\s*', 'i');
  }
  var guard = 0;
  var prev;
  do {
    prev = s;
    s = s.replace(/^(\s*(Fwd?|Re|RV|AW|RES):\s*)+/gi, '').trim();
    if (idRe) s = s.replace(idRe, '').trim();
  } while (s !== prev && ++guard < 6);
  return s;
}

window._normalizeEmailSubjectText = _normalizeEmailSubjectText;
window.gmailGetSubjectHeader = gmailGetSubjectHeader;
window.pqrsAsuntoFromEmailSubject = pqrsAsuntoFromEmailSubject;
window.pqrsSubjectSinPrefijoRadicado = pqrsSubjectSinPrefijoRadicado;

// Decodifica encoded-words RFC 2047 (=?charset?B/Q?text?=) en cabeceras de correo.
// Necesario para limpiar asuntos como "=?UTF-8?B?[base64 de 'Fwd: PQRSD #... asunto']?="
// antes de aplicar el regex que elimina prefijos duplicados.
function _decodeEmailHeaderRfc2047(str) {
  if (!str || str.indexOf('=?') < 0) return str;
  var prev;
  var s = str;
  var guard = 0;
  do {
    prev = s;
    s = s.replace(/=\?([A-Za-z0-9\-]+)\?(B|Q)\?([^?]*)\?=/gi, function(match, charset, enc, text) {
      try {
        var bytes;
        if (enc.toUpperCase() === 'B') {
          var bin = atob(text.replace(/\s/g, ''));
          bytes = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        } else {
          var qp = text.replace(/_/g, ' ');
          var out = [];
          for (var qi = 0; qi < qp.length; qi++) {
            if (qp.charAt(qi) === '=' && qi + 2 < qp.length) {
              out.push(parseInt(qp.substr(qi + 1, 2), 16));
              qi += 2;
            } else {
              out.push(qp.charCodeAt(qi) & 0xff);
            }
          }
          bytes = new Uint8Array(out);
        }
        return new TextDecoder(charset || 'utf-8').decode(bytes);
      } catch (e) { return match; }
    });
  } while (s !== prev && s.indexOf('=?') >= 0 && ++guard < 20);
  return s.replace(/\s+/g, ' ').trim();
}
// Codifica un subject con caracteres no-ASCII como encoded-word UTF-8 base64.
function _encodeEmailSubject(subj) {
  if (!/[^\x00-\x7F]/.test(subj)) return subj;
  try {
    var bytes = new TextEncoder().encode(subj);
    var bin = '';
    bytes.forEach(function(b) { bin += String.fromCharCode(b); });
    return '=?UTF-8?B?' + btoa(bin) + '?=';
  } catch (e) { return subj; }
}

function _b64urlToStdB64(data) {
  if (!data) return '';
  var b = String(data).replace(/-/g, '+').replace(/_/g, '/');
  return b + '='.repeat((4 - b.length % 4) % 4);
}

/** Base64 estándar UTF-8 por bloques (evita URIError con HTML largo de reenvíos). */
function _gmailUtf8StringToBase64(str) {
  str = String(str || '');
  try {
    if (typeof TextEncoder !== 'undefined') {
      var bytes = new TextEncoder().encode(str);
      var CHUNK = 0x6000;
      var b64 = '';
      for (var i = 0; i < bytes.length; i += CHUNK) {
        var slice = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
        var bin = '';
        for (var k = 0; k < slice.length; k++) bin += String.fromCharCode(slice[k]);
        b64 += btoa(bin);
      }
      return b64;
    }
  } catch (eUtf) { console.warn('_gmailUtf8StringToBase64:', eUtf); }
  return btoa(unescape(encodeURIComponent(str)));
}

/** RFC 2045: líneas base64 en MIME ≤ 76 caracteres (Gmail API rechaza raw si no). */
function _gmailMimeFoldBase64(b64) {
  b64 = String(b64 || '').replace(/\s/g, '');
  if (!b64) return '';
  var lineLen = 76;
  var out = [];
  for (var i = 0; i < b64.length; i += lineLen) out.push(b64.slice(i, i + lineLen));
  return out.join('\r\n');
}

function _gmailHtmlToPlainSnippet(html, maxLen) {
  var s = String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n');
  s = s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (maxLen && s.length > maxLen) s = s.slice(0, maxLen) + '…';
  return s;
}

function gmailForwardHistorialBlockHtml(block) {
  block = block || {};
  var esc = typeof escAttr === 'function' ? escAttr : function(s) { return String(s || ''); };
  var tit = block.titulo || 'Mensaje reenviado';
  var h = '<div style="margin:16px 0;padding:12px;border:1px solid #d0d0d0;border-left:4px solid #0d5c2e;background:#fafafa;font-family:Arial,sans-serif">';
  h += '<div style="font-size:12px;font-weight:700;margin-bottom:8px;color:#0d5c2e">' + esc(tit) + '</div>';
  h += '<table style="font-size:12px;border-collapse:collapse;width:100%">';
  if (block.from) h += '<tr><td style="padding:2px 8px;font-weight:600;vertical-align:top;width:72px">De:</td><td style="padding:2px 8px">' + esc(block.from) + '</td></tr>';
  if (block.date) h += '<tr><td style="padding:2px 8px;font-weight:600;vertical-align:top">Fecha:</td><td style="padding:2px 8px">' + esc(block.date) + '</td></tr>';
  if (block.to) h += '<tr><td style="padding:2px 8px;font-weight:600;vertical-align:top">Para:</td><td style="padding:2px 8px">' + esc(block.to) + '</td></tr>';
  if (block.cc) h += '<tr><td style="padding:2px 8px;font-weight:600;vertical-align:top">Cc:</td><td style="padding:2px 8px">' + esc(block.cc) + '</td></tr>';
  if (block.subject) h += '<tr><td style="padding:2px 8px;font-weight:600;vertical-align:top">Asunto:</td><td style="padding:2px 8px">' + esc(block.subject) + '</td></tr>';
  h += '</table>';
  if (block.soloEncabezados) return h + '</div>';
  var body = '';
  if (block.preferPlain && (block.bodyTxt || block.bodyHtml)) {
    var plain = block.bodyTxt || _gmailHtmlToPlainSnippet(block.bodyHtml, 24000);
    body = '<pre style="white-space:pre-wrap;font-size:12px;margin:8px 0 0;font-family:Consolas,monospace">' + esc(plain) + '</pre>';
  } else if (block.bodyHtml) {
    body = block.bodyHtml;
  } else if (block.bodyTxt) {
    body = '<pre style="white-space:pre-wrap;font-size:12px;margin:8px 0 0;font-family:Consolas,monospace">' + esc(block.bodyTxt) + '</pre>';
  }
  h += '<div style="margin-top:10px;font-size:12px;color:#222">' + (body || '<em style="color:#666">Sin cuerpo visible en el mensaje.</em>') + '</div></div>';
  return h;
}

/** HTML de reenvío PQRSD: correo original en Secretaría (Para/Cc) + cadena si aplica. */
function gmailBuildPqrsReenvioHtml(fullMsg, exp, opts) {
  opts = opts || {};
  var html = opts.introHtml || '<p style="font-family:Arial,sans-serif;font-size:13px">Se reenvía la solicitud PQRSD para su atención. A continuación el historial del correo recibido.</p>';
  var blocks = [];
  var origMsgId = exp && String(exp._gmail_message_id || '').trim();
  if (fullMsg && fullMsg.payload && origMsgId && fullMsg.id === origMsgId) {
    var h0 = (fullMsg.payload.headers) || [];
    var d0 = (exp && exp._gmail_email_data) || {};
    blocks.push({
      titulo: 'Correo original recibido en Secretaría DEGUV',
      from: d0.remitente || gmailGetHeader(h0, 'from'),
      date: d0.fecha || gmailGetHeader(h0, 'date'),
      to: d0.para || d0.to || gmailGetHeader(h0, 'to'),
      cc: d0.cc || gmailGetHeader(h0, 'cc'),
      subject: d0.asunto || gmailGetHeader(h0, 'subject'),
      bodyHtml: d0.cuerpoHtml || '',
      bodyTxt: d0.cuerpoTxt || ''
    });
    if (!blocks[0].bodyHtml && !blocks[0].bodyTxt) {
      var p0 = gmailExtractParts(fullMsg.payload);
      blocks[0].bodyHtml = p0.textHtml || '';
      blocks[0].bodyTxt = p0.textPlain || '';
    }
  } else if (exp && exp._gmail_email_data && typeof exp._gmail_email_data === 'object') {
    var d = exp._gmail_email_data;
    blocks.push({
      titulo: 'Correo original recibido en Secretaría DEGUV',
      from: d.remitente || '',
      date: d.fecha || '',
      to: d.para || d.to || '',
      cc: d.cc || '',
      subject: d.asunto || '',
      bodyHtml: d.cuerpoHtml || '',
      bodyTxt: d.cuerpoTxt || ''
    });
  }
  if (fullMsg && fullMsg.payload) {
    var headers = fullMsg.payload.headers || [];
    var isOrig = origMsgId && String(fullMsg.id || '') === origMsgId;
    if (!isOrig) {
      var parts = gmailExtractParts(fullMsg.payload);
      blocks.push({
        titulo: 'Último reenvío en la cadena',
        from: gmailGetHeader(headers, 'from'),
        date: gmailGetHeader(headers, 'date'),
        to: gmailGetHeader(headers, 'to'),
        cc: gmailGetHeader(headers, 'cc'),
        subject: gmailGetHeader(headers, 'subject'),
        bodyHtml: parts.textHtml || '',
        bodyTxt: parts.textPlain || ''
      });
    }
  }
  if (!blocks.length && fullMsg && fullMsg.payload) {
    var headersF = fullMsg.payload.headers || [];
    var partsF = gmailExtractParts(fullMsg.payload);
    blocks.push({
      titulo: 'Correo reenviado',
      from: gmailGetHeader(headersF, 'from'),
      date: gmailGetHeader(headersF, 'date'),
      to: gmailGetHeader(headersF, 'to'),
      cc: gmailGetHeader(headersF, 'cc'),
      subject: gmailGetHeader(headersF, 'subject'),
      bodyHtml: partsF.textHtml || '',
      bodyTxt: partsF.textPlain || ''
    });
  }
  var preferPlain = !!opts.preferPlainBody;
  blocks.forEach(function(b) {
    if (preferPlain) b.preferPlain = true;
    if (opts.soloEncabezados) b.soloEncabezados = true;
    html += gmailForwardHistorialBlockHtml(b);
  });
  if (opts.soloEncabezados) {
    html += '<p style="font-family:Arial,sans-serif;font-size:12px;color:#444">A continuación el correo recibido con sus anexos.</p>';
  }
  html += '<p style="font-size:11px;color:#888;font-family:Arial,sans-serif">Reenvío automático — Sistema de Seguimiento de Trámites CDA DEGUV.</p>';
  return html;
}
window.gmailBuildPqrsReenvioHtml = gmailBuildPqrsReenvioHtml;

function _buildMimeEmailForwardPqrs(to, subject, htmlBody, attachments) {
  attachments = attachments || [];
  var subjectPlain = typeof _normalizeEmailSubjectText === 'function'
    ? _normalizeEmailSubjectText(subject) : subject;
  var subjectEncoded = typeof _encodeEmailSubject === 'function'
    ? _encodeEmailSubject(subjectPlain)
    : subjectPlain;
  var boundaryMix = 'sst_mix_' + Date.now();
  var boundaryAlt = 'sst_alt_' + Date.now();
  var plain = String(htmlBody || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 12000);
  var htmlB64 = _gmailMimeFoldBase64(_gmailUtf8StringToBase64(htmlBody || ''));
  var plainB64 = _gmailMimeFoldBase64(_gmailUtf8StringToBase64(plain));
  var lines = [
    'MIME-Version: 1.0',
    'To: ' + to,
    'Subject: ' + subjectEncoded,
    'Content-Type: multipart/mixed; boundary="' + boundaryMix + '"',
    '',
    '--' + boundaryMix,
    'Content-Type: multipart/alternative; boundary="' + boundaryAlt + '"',
    '',
    '--' + boundaryAlt,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    plainB64,
    '',
    '--' + boundaryAlt,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    htmlB64,
    '',
    '--' + boundaryAlt + '--'
  ];
  attachments.forEach(function(att) {
    if (!att || !att.dataB64) return;
    var fn = String(att.filename || 'adjunto').replace(/[\r\n"]/g, '_');
    var mime = att.mimeType || 'application/octet-stream';
    lines.push('--' + boundaryMix);
    lines.push('Content-Type: ' + mime + '; name="' + fn + '"');
    lines.push('Content-Disposition: attachment; filename="' + fn + '"');
    lines.push('Content-Transfer-Encoding: base64');
    lines.push('');
    lines.push(_gmailMimeFoldBase64(_b64urlToStdB64(att.dataB64)));
    lines.push('');
  });
  lines.push('--' + boundaryMix + '--');
  return typeof _gmailOfiMimeToRawB64 === 'function'
    ? _gmailOfiMimeToRawB64(lines.join('\r\n'))
    : btoa(unescape(encodeURIComponent(lines.join('\r\n')))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function _gmailCollectMsgAttachmentsForForward(msg) {
  if (!msg || !msg.payload) return [];
  var parts = gmailExtractParts(msg.payload);
  var out = [];
  var list = parts.attachments || [];
  for (var i = 0; i < list.length; i++) {
    var att = list[i];
    if (!att || !att.attachmentId) continue;
    try {
      var data = typeof _gmailGetAttachmentAny === 'function'
        ? await _gmailGetAttachmentAny(msg.id, att.attachmentId)
        : await gmailGetAttachment(msg.id, att.attachmentId);
      if (data) {
        out.push({
          filename: att.filename || ('adjunto-' + (i + 1)),
          mimeType: att.mimeType || 'application/octet-stream',
          dataB64: data
        });
      }
    } catch (err) {
      console.warn('adjunto reenvío:', att.filename, err);
    }
  }
  return out;
}

function _reenviarEmailEncodeRawForRecipient(rawData, toEmail, expId) {
  if (!rawData || !rawData.raw) throw new Error('No se pudo obtener el correo original');
  const b64std = rawData.raw.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64std + '='.repeat((4 - b64std.length % 4) % 4);
  const binaryStr = atob(padded);
  const bytes = new Uint8Array(binaryStr.length);
  for (var bi = 0; bi < binaryStr.length; bi++) bytes[bi] = binaryStr.charCodeAt(bi);
  var sepPos = -1, sepLen = 4;
  for (var si = 0; si < bytes.length - 3; si++) {
    if (bytes[si] === 13 && bytes[si + 1] === 10 && bytes[si + 2] === 13 && bytes[si + 3] === 10) { sepPos = si; sepLen = 4; break; }
  }
  if (sepPos < 0) {
    for (var sj = 0; sj < bytes.length - 1; sj++) {
      if (bytes[sj] === 10 && bytes[sj + 1] === 10) { sepPos = sj; sepLen = 2; break; }
    }
  }
  if (sepPos < 0) throw new Error('Estructura del correo no reconocida');
  var headerBytes = bytes.slice(0, sepPos);
  var bodyBytes = bytes.slice(sepPos + sepLen);
  var headerText = new TextDecoder('utf-8', { fatal: false }).decode(headerBytes);
  var lb = headerText.indexOf('\r\n') >= 0 ? '\r\n' : '\n';
  var headerLines = headerText.split(lb);
  // Headers que deben eliminarse del mensaje original al reenviar desde una cuenta diferente.
  // "From/Sender" → Gmail los rellena con la cuenta autenticada, evitando el bloqueo 550 5.7.1.
  // "DKIM/ARC/Received/SPF/Auth" → son específicos de la entrega original; re-incluirlos activa filtros anti-spam.
  var SKIP_HEADERS = /^(To|Cc|Bcc|From|Sender|Reply-To|Return-Path|Message-ID|DKIM-Signature|ARC-Seal|ARC-Message-Signature|ARC-Authentication-Results|Authentication-Results|Received-SPF|Received|X-Received|X-Forwarded-To|X-Original-To|Delivered-To|X-Google-DKIM-Signature):/i;
  var newHeaderLines = [];
  var hj = 0;
  while (hj < headerLines.length) {
    var hline = headerLines[hj];
    if (SKIP_HEADERS.test(hline)) {
      hj++;
      while (hj < headerLines.length && /^[ \t]/.test(headerLines[hj])) hj++;
      continue;
    }
    if (/^Subject:/i.test(hline)) {
      var origSubj = hline.replace(/^Subject:\s*/i, '');
      hj++;
      while (hj < headerLines.length && /^[ \t]/.test(headerLines[hj])) {
        origSubj += headerLines[hj].replace(/^[\s\t]+/, '');
        hj++;
      }
      var cleanSubj = pqrsSubjectSinPrefijoRadicado(origSubj, expId);
      var expTag = expId ? 'PQRSD #' + expId + ' ' : '';
      var newSubj = 'Fwd: ' + expTag + cleanSubj;
      newHeaderLines.push('Subject: ' + _encodeEmailSubject(newSubj));
      continue;
    }
    newHeaderLines.push(hline);
    hj++;
  }
  newHeaderLines.unshift('To: ' + toEmail);
  var newHeaderText = newHeaderLines.join(lb) + lb + lb;
  var newHeaderEnc = new TextEncoder().encode(newHeaderText);
  var out = new Uint8Array(newHeaderEnc.length + bodyBytes.length);
  out.set(newHeaderEnc, 0);
  out.set(bodyBytes, newHeaderEnc.length);
  var binOut = '';
  out.forEach(function(b) { binOut += String.fromCharCode(b); });
  return btoa(binOut).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function _gmailRawB64urlToBytes(raw) {
  const b64std = String(raw || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64std + '='.repeat((4 - b64std.length % 4) % 4);
  const binaryStr = atob(padded);
  const bytes = new Uint8Array(binaryStr.length);
  for (var i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i);
  return bytes;
}

function _gmailBytesToB64url(bytes) {
  const CHUNK = 0x6000;
  var b64 = '';
  for (var i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
    var bin = '';
    for (var k = 0; k < slice.length; k++) bin += String.fromCharCode(slice[k]);
    b64 += btoa(bin);
  }
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Correo nuevo = bloque HTML de trazabilidad + correo original anidado sin reprocesar
 * (cuerpo y anexos con la codificación original, que Gmail ya aceptó).
 */
function _buildMimeWrapOriginalBytes(to, subject, htmlBody, rawData) {
  if (!rawData || !rawData.raw) throw new Error('No se pudo obtener el correo original');
  const bytes = _gmailRawB64urlToBytes(rawData.raw);
  var sepPos = -1, sepLen = 4;
  for (var si = 0; si < bytes.length - 3; si++) {
    if (bytes[si] === 13 && bytes[si + 1] === 10 && bytes[si + 2] === 13 && bytes[si + 3] === 10) { sepPos = si; break; }
  }
  if (sepPos < 0) {
    for (var sj = 0; sj < bytes.length - 1; sj++) {
      if (bytes[sj] === 10 && bytes[sj + 1] === 10) { sepPos = sj; sepLen = 2; break; }
    }
  }
  if (sepPos < 0) throw new Error('Estructura del correo no reconocida');
  const headerText = new TextDecoder('utf-8', { fatal: false }).decode(bytes.slice(0, sepPos));
  const bodyBytes = bytes.slice(sepPos + sepLen);
  const lb = headerText.indexOf('\r\n') >= 0 ? '\r\n' : '\n';
  const headerLines = headerText.split(lb);
  function origHeader(name) {
    const re = new RegExp('^' + name + ':', 'i');
    for (var i = 0; i < headerLines.length; i++) {
      if (!re.test(headerLines[i])) continue;
      var val = headerLines[i].replace(re, '').trim();
      var j = i + 1;
      while (j < headerLines.length && /^[ \t]/.test(headerLines[j])) { val += ' ' + headerLines[j].trim(); j++; }
      return val;
    }
    return '';
  }
  const origCt = origHeader('Content-Type') || 'text/plain; charset=us-ascii';
  const origCte = origHeader('Content-Transfer-Encoding');
  const subjectPlain = typeof _normalizeEmailSubjectText === 'function' ? _normalizeEmailSubjectText(subject) : subject;
  const subjectEncoded = typeof _encodeEmailSubject === 'function' ? _encodeEmailSubject(subjectPlain) : subjectPlain;
  const boundary = 'sst_wrap_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
  const htmlB64 = _gmailMimeFoldBase64(_gmailUtf8StringToBase64(htmlBody || ''));
  const head = [
    'MIME-Version: 1.0',
    'To: ' + to,
    'Subject: ' + subjectEncoded,
    'Content-Type: multipart/mixed; boundary="' + boundary + '"',
    '',
    '--' + boundary,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    htmlB64,
    '',
    '--' + boundary,
    'Content-Type: ' + origCt
  ];
  if (origCte) head.push('Content-Transfer-Encoding: ' + origCte);
  head.push('', '');
  const headBytes = new TextEncoder().encode(head.join('\r\n'));
  const tailBytes = new TextEncoder().encode('\r\n--' + boundary + '--\r\n');
  const out = new Uint8Array(headBytes.length + bodyBytes.length + tailBytes.length);
  out.set(headBytes, 0);
  out.set(bodyBytes, headBytes.length);
  out.set(tailBytes, headBytes.length + bodyBytes.length);
  return out;
}

async function _gmailGetRawPqrs(msgId) {
  const url = GMAIL_API_BASE + '/messages/' + msgId + '?format=raw';
  if (typeof gmailIsTokenValid === 'function' && gmailIsTokenValid()) {
    try {
      return await gmailApiCall('GET', url);
    } catch (errSec) {
      console.warn('_gmailGetRawPqrs (secretaría):', errSec);
    }
  }
  return _gmailApiBest('GET', url);
}

const GMAIL_PQRS_UPLOAD_SEND_MIN_BYTES = 4 * 1024 * 1024;

/** Envía MIME ya armado; correos pesados por el endpoint de carga (hasta 35 MB). */
async function _gmailSendMimeBytesPqrs(mimeBytes) {
  if (mimeBytes.length < GMAIL_PQRS_UPLOAD_SEND_MIN_BYTES) {
    return _gmailApiPqrsReenvio('POST', GMAIL_API_BASE + '/messages/send', { raw: _gmailBytesToB64url(mimeBytes) });
  }
  var token = '';
  if (typeof gmailIsTokenValid === 'function' && gmailIsTokenValid()) token = gmailGetToken();
  else if (typeof _gmailOfiIsSecretaria === 'function' && _gmailOfiIsSecretaria()) token = gmailGetToken();
  else if (typeof gmailOfiGetToken === 'function') token = gmailOfiGetToken();
  if (!token) throw new Error('Sin sesión Gmail. Conecte la bandeja.');
  const res = await fetch('https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=media', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'message/rfc822' },
    body: new Blob([mimeBytes], { type: 'message/rfc822' })
  });
  if (!res.ok) {
    const txt = await res.text().catch(function() { return ''; });
    throw new Error('Gmail API ' + res.status + ': ' + txt.slice(0, 200));
  }
  return res.json();
}

/**
 * Destinatarios a los que aún NO salió el reenvío «PQRSD #expId» (carpeta Enviados, últimos 3 min).
 * Gmail puede entregar el correo aunque la respuesta llegue con error: evita mandar un segundo formato.
 */
async function _gmailPqrsSinEnvioReciente(emails, expId) {
  if (!expId || !emails || !emails.length) return emails || [];
  const desde = Math.floor(Date.now() / 1000) - 3 * 60;
  const pend = [];
  for (var i = 0; i < emails.length; i++) {
    const em = emails[i];
    var enviado = false;
    for (var intento = 0; intento < 2 && !enviado; intento++) {
      if (intento) await new Promise(function(r) { setTimeout(r, 2500); });
      try {
        const q = encodeURIComponent('in:sent to:' + em + ' subject:"PQRSD #' + expId + '" after:' + desde);
        const sr = await _gmailApiPqrsReenvio('GET', GMAIL_API_BASE + '/messages?q=' + q + '&maxResults=1');
        enviado = !!(sr && sr.messages && sr.messages.length);
      } catch (errQ) {
        console.warn('_gmailPqrsSinEnvioReciente:', errQ);
        break;
      }
    }
    if (enviado) console.info('Reenvío PQRSD #' + expId + ': ya figura en Enviados para ' + em + ' — no se reenvía otro formato');
    else pend.push(em);
  }
  return pend;
}

async function reenviarEmailRawARecipientes(msg, recipientEmails, expId, opts) {
  opts = opts || {};
  const emails = (Array.isArray(recipientEmails) ? recipientEmails : [recipientEmails])
    .map(function(em) { return String(em || '').trim(); })
    .filter(Boolean);
  const uniq = [];
  const seen = {};
  emails.forEach(function(em) {
    const k = em.toLowerCase();
    if (!seen[k]) { seen[k] = true; uniq.push(em); }
  });
  if (!uniq.length) {
    if (!opts.silent) notif('Sin correo destino configurado', 'warn');
    return false;
  }
  const exp = opts.exp || (typeof getExpById === 'function' ? getExpById(expId) : null);
  const useHistorial = opts.pqrsHistorial !== false;
  const skipAdjuntosMime = !!opts.pqrsSinAdjuntosMime;
  const verificarEnviados = !!opts.verificarEnviados;
  async function quitarYaEnviados() {
    if (!verificarEnviados || !uniq.length) return;
    const pend = await _gmailPqrsSinEnvioReciente(uniq.slice(), expId);
    uniq.splice(0, uniq.length);
    pend.forEach(function(em) { uniq.push(em); });
  }
  try {
    var fullMsg = msg;
    const secMsgId = (exp && String(exp._gmail_message_id || '').trim()) || String(fullMsg.id || '').trim();
    if (!fullMsg.payload && fullMsg.id) {
      if (secMsgId && typeof _gmailFetchMessageSecretaria === 'function') {
        fullMsg = await _gmailFetchMessageSecretaria(secMsgId) || fullMsg;
      } else if (typeof _gmailFetchMessageFull === 'function') {
        fullMsg = await _gmailFetchMessageFull(fullMsg.id) || fullMsg;
      }
    }
    if (useHistorial && typeof gmailBuildPqrsReenvioHtml === 'function') {
      var headers = (fullMsg.payload && fullMsg.payload.headers) || [];
      var origSubj = gmailGetHeader(headers, 'subject') || (exp && exp._gmail_email_data && exp._gmail_email_data.asunto) || '';
      var cleanSubj = typeof pqrsSubjectSinPrefijoRadicado === 'function'
        ? pqrsSubjectSinPrefijoRadicado(origSubj, expId)
        : origSubj;
      var expTag = expId ? 'PQRSD #' + expId + ' ' : '';
      var fwdSubj = 'Fwd: ' + expTag + cleanSubj;
      var intro = opts.introHtml || '';
      if (!skipAdjuntosMime && fullMsg.id) {
        var okWrap = 0;
        try {
          const rawOrig = await _gmailGetRawPqrs(fullMsg.id);
          for (var wi = 0; wi < uniq.length; wi++) {
            const htmlWrap = gmailBuildPqrsReenvioHtml(fullMsg, exp, { introHtml: intro, soloEncabezados: true });
            await _gmailSendMimeBytesPqrs(_buildMimeWrapOriginalBytes(uniq[wi], fwdSubj, htmlWrap, rawOrig));
            okWrap++;
          }
          if (!opts.silent && okWrap) {
            notif('Correo reenviado con historial y adjuntos a ' + (opts.label || uniq.join(', ')), 'ok');
          }
          if (okWrap) {
            console.info('Reenvío PQRSD #' + expId + ': formato trazabilidad + correo original');
            return true;
          }
        } catch (errWrap) {
          console.warn('reenviarEmailRawARecipientes trazabilidad+original:', errWrap);
          if (okWrap) uniq.splice(0, okWrap);
          await quitarYaEnviados();
          if (!uniq.length) return true;
        }
      }
      try {
        var attachments = skipAdjuntosMime ? [] : await _gmailCollectMsgAttachmentsForForward(fullMsg);
        var okHist = 0;
        for (var hi = 0; hi < uniq.length; hi++) {
          var htmlBody = gmailBuildPqrsReenvioHtml(fullMsg, exp, { introHtml: intro });
          var rawFwd = _buildMimeEmailForwardPqrs(uniq[hi], fwdSubj, htmlBody, attachments);
          await _gmailApiPqrsReenvio('POST', GMAIL_API_BASE + '/messages/send', { raw: rawFwd });
          okHist++;
        }
        if (!opts.silent && okHist) {
          const lbl = opts.label || uniq.join(', ');
          notif('Correo reenviado con historial y adjuntos a ' + lbl, 'ok');
        }
        if (okHist) console.info('Reenvío PQRSD #' + expId + ': formato historial + anexos adjuntos');
        return okHist > 0;
      } catch (errHist) {
        console.warn('reenviarEmailRawARecipientes historial+MIME:', errHist);
        if (opts.pqrsHistorial === true) throw errHist;
        if (okHist) uniq.splice(0, okHist);
        await quitarYaEnviados();
        if (!uniq.length) return true;
        if (opts.soloConTrazabilidad) return false;
      }
    }
    if (opts.soloConTrazabilidad) return false;
    const rawData = await _gmailGetRawPqrs(msg.id);
    var okCount = 0;
    for (var ri = 0; ri < uniq.length; ri++) {
      const encoded = _reenviarEmailEncodeRawForRecipient(rawData, uniq[ri], expId);
      await _gmailApiPqrsReenvio('POST', GMAIL_API_BASE + '/messages/send', { raw: encoded });
      okCount++;
    }
    if (!opts.silent && okCount) {
      const lbl = opts.label || uniq.join(', ');
      notif('Correo reenviado con adjuntos a ' + lbl, 'ok');
    }
    if (okCount) console.info('Reenvío PQRSD #' + expId + ': formato correo original (sin trazabilidad)');
    return okCount > 0;
  } catch (e) {
    console.error('reenviarEmailRawARecipientes:', e);
    if (!opts.silent) notif('Error al reenviar correo: ' + e.message, 'err');
    return false;
  }
}

async function reenviarEmailAOficina(msg, ofiId, expId, opts) {
  opts = opts || {};
  let ofiEmail = typeof getCorreoAutorizadoOficina === 'function' ? String(getCorreoAutorizadoOficina(ofiId) || '').trim() : '';
  if (!ofiEmail) {
    const ofiData = (encargadosGlobal && encargadosGlobal.oficinas && encargadosGlobal.oficinas[ofiId]) || {};
    ofiEmail = (ofiData.email || '').trim();
  }
  const ofiLabel = typeof labelOficina === 'function' ? labelOficina(ofiId) : ofiId;
  if (!ofiEmail) {
    notif('La oficina ' + ofiLabel + ' no tiene correo configurado en Encargados.', 'warn');
    return false;
  }
  return reenviarEmailRawARecipientes(msg, [ofiEmail], expId, Object.assign({}, opts, {
    label: ofiLabel + ' (' + ofiEmail + ')',
    introHtml: opts.introHtml || '<p style="font-family:Arial,sans-serif;font-size:13px">La <strong>Secretaría DEGUV</strong> traslada esta PQRSD a su oficina. Debajo encontrará el correo original recibido en Secretaría (remitente, destinatarios y copia).</p>'
  }));
}

// Envío legacy al ciudadano (Secretaría). El flujo PQRSD usa confirmarEnvioRespuestaEmailPqrs en core.js.
async function enviarRespuestaCiudadano(e) {
  const ciudadanoEmail = (e._qd_correo || e._pn_correo || '').trim();
  if (!ciudadanoEmail) { notif('El expediente no tiene correo del ciudadano', 'err'); return false; }
  const links = [];
  if (e._pqrs_respuesta_link) links.push(e._pqrs_respuesta_link);
  if (Array.isArray(e._pqrs_respuesta_links)) {
    e._pqrs_respuesta_links.forEach(l => { if (l && !links.includes(l)) links.push(l); });
  }
  const linksHtml = links.length
    ? '<ul>' + links.map(l => '<li><a href="' + l + '">' + escAttr(l) + '</a></li>').join('') + '</ul>'
    : '<p><em>(Sin documentos adjuntos)</em></p>';
  const nota = e._pqrs_respuesta_nota ? '<p>' + escAttr(e._pqrs_respuesta_nota) + '</p>' : '';
  const oficio = e._pqrs_respuesta_oficio ? '<p>N° oficio: <strong>' + escAttr(e._pqrs_respuesta_oficio) + '</strong></p>' : '';
  const htmlBody =
    '<p>Estimado/a <strong>' + escAttr(e._qd_nombre || e._pn_nombre || 'ciudadano/a') + '</strong>,</p>' +
    '<p>Su solicitud <strong>' + escAttr(e._exp || '') + '</strong>' +
    (e.f_f1 ? ' — ' + escAttr(e.f_f1) : '') + ' ha sido atendida.</p>' +
    oficio + nota +
    '<p><strong>Documentos de respuesta:</strong></p>' + linksHtml +
    '<hr><p style="font-size:11px;color:#888">Mensaje enviado desde el Sistema de Seguimiento de Trámites — ' +
    'CDA Delegación Guaviare. No responda directamente a este correo.</p>';
  try {
    await gmailSend(ciudadanoEmail, 'Respuesta PQRSD N° ' + (e._exp || ''), htmlBody);
    notif('Respuesta enviada por correo a ' + ciudadanoEmail, 'ok');
    return true;
  } catch (err) {
    console.error('enviarRespuestaCiudadano:', err);
    notif('Error al enviar correo: ' + err.message, 'err');
    return false;
  }
}

// confirmarEnvioRespuestaEmailPqrs → definido en js/core.js (Sprint 7)

// ----------------------------------------------------------------
// UI — Gmail panel
// ----------------------------------------------------------------
function updateUnreadCount() {
  const badge = document.getElementById('gmail-unread-count');
  if (!badge) return;
  // Show count of non-radicated messages (sin etiqueta "RAD APP")
  const n = _gmailMessages.filter(m => !_msgEsRadicado(m)).length;
  badge.textContent = n > 0 ? n : '';
  badge.style.display = n > 0 ? 'inline' : 'none';
}

function updateGmailConnectBtn() {
  const btn = document.getElementById('gmail-connect-btn');
  const status = document.getElementById('gmail-connect-status');
  const refreshBtn = document.getElementById('gmail-refresh-btn');
  if (btn) {
    if (_gmailConnecting) {
      btn.textContent = 'Conectando…';
      btn.disabled = true;
    } else if (gmailIsTokenValid()) {
      btn.textContent = 'Reconectar';
      btn.disabled = false;
      if (status) status.textContent = '✅ Conectado — cdaguaviare1@gmail.com';
    } else {
      btn.textContent = 'Conectar bandeja';
      btn.disabled = false;
      if (status) status.textContent = '';
    }
  }
  if (refreshBtn) refreshBtn.disabled = !gmailIsTokenValid();
  if (typeof _updateGmailOfiBtn === 'function') _updateGmailOfiBtn();
  if (typeof renderSecGmailBloqueoRadicacion === 'function') renderSecGmailBloqueoRadicacion();
}

function toggleGmailPanel() {
  const body = document.getElementById('gmail-panel-body');
  const btn = document.getElementById('gmail-toggle-btn');
  if (!body) return;
  const visible = body.style.display !== 'none';
  body.style.display = visible ? 'none' : '';
  if (btn) btn.textContent = visible ? 'Ver bandeja' : 'Ocultar bandeja';
  if (!visible && gmailIsTokenValid() && !_gmailMessages.length) gmailLoadInbox();
}

async function gmailLoadInbox() {
  const listEl = document.getElementById('gmail-inbox-list');
  if (!listEl) return;
  if (!gmailIsTokenValid()) {
    listEl.innerHTML = '<div class="gmail-empty">Conecte la bandeja para ver los correos.</div>';
    return;
  }
  listEl.innerHTML = '<div class="gmail-loading">Cargando correos…</div>';
  _gmailNextPageToken = null;
  _gmailFilter = 'all';
  _gmailSearchMode = false;
  try {
    // Eagerly load/create the "RAD APP" label ID for filter logic
    if (!_gmailRadicadoLabelId) {
      try { _gmailRadicadoLabelId = await gmailGetOrCreateLabel(GMAIL_RADICADO_LABEL); } catch(e) { console.warn('Label init:', e.message); }
    }
    _gmailMessages = await gmailListMessages(50);
    renderGmailInboxList();
    updateUnreadCount();
    updateGmailFilterBtns();
  } catch (e) {
    console.error('gmailLoadInbox:', e);
    const scopeErr = e.message && (e.message.includes('403') || e.message.toLowerCase().includes('scope') || e.message.toLowerCase().includes('insufficient'));
    if (scopeErr) {
      listEl.innerHTML = '<div class="gmail-empty err">⚠️ Permisos insuficientes. Haga clic en <strong>Reconectar</strong> para autorizar el nuevo alcance.</div>';
      gmailSetToken('');
      updateGmailConnectBtn();
    } else {
      listEl.innerHTML = '<div class="gmail-empty err">' + escAttr(e.message) + '</div>';
      if (e.message.includes('Token expirado') || e.message.includes('Sin token')) { gmailSetToken(''); updateGmailConnectBtn(); }
    }
  }
}

function _msgEsRadicado(m) {
  if (!Array.isArray(m.labelIds)) return false;
  if (_gmailRadicadoLabelId && m.labelIds.includes(_gmailRadicadoLabelId)) return true;
  return false;
}
function renderGmailInboxList() {
  if (_gmailSearchMode) return; // Don't overwrite search results
  const msgs = _gmailFilter === 'unread'
    ? _gmailMessages.filter(m => !_msgEsRadicado(m))        // Sin radicar = sin etiqueta "RAD APP"
    : _gmailFilter === 'read'
      ? _gmailMessages.filter(m => _msgEsRadicado(m))        // Radicados = con etiqueta "RAD APP"
      : _gmailMessages;
  renderGmailMessageList(msgs, false);
}

function renderGmailMessageList(msgs, isSearch) {
  const listEl = document.getElementById('gmail-inbox-list');
  if (!listEl) return;
  if (!msgs.length) {
    const label = _gmailFilter === 'unread' ? 'sin radicar' : _gmailFilter === 'read' ? 'radicados' : 'recientes';
    listEl.innerHTML = '<div class="gmail-empty">No hay correos ' + (isSearch ? 'para esa búsqueda' : label) + '.</div>';
    return;
  }
  const rows = msgs.map(function(msg) {
    const headers = (msg.payload && msg.payload.headers) || [];
    const from = gmailParseFrom(gmailGetHeader(headers, 'from'));
    const subject = gmailGetHeader(headers, 'subject') || '(Sin asunto)';
    const date = gmailGetHeader(headers, 'date') || '';
    const hasAtt = gmailMsgHasAttachments(msg);
    const unread = Array.isArray(msg.labelIds) && msg.labelIds.includes('UNREAD');
    const activeClass = (_gmailCurrentMsg && _gmailCurrentMsg.id === msg.id) ? ' active' : '';
    return '<div class="gmail-row' + (unread ? ' unread' : '') + activeClass + '" ' +
      'onclick="gmailOpenMessage(\'' + escAttr(msg.id) + '\')" ' +
      'title="' + escAttr(subject) + '">' +
      '<div class="gmail-row-from">' + escAttr((from.name || from.email || 'Desconocido').slice(0, 28)) +
        (unread ? '<span class="gmail-badge-new">N</span>' : '') +
        (hasAtt ? '<span class="gmail-att-icon">📎</span>' : '') +
      '</div>' +
      '<div class="gmail-row-subject">' + escAttr(subject.slice(0, 60)) + '</div>' +
      '<div class="gmail-row-date">' + escAttr(gmailFmtDate(date)) + '</div>' +
      '</div>';
  }).join('');
  const footer = isSearch
    ? '<div style="padding:6px;text-align:center;font-size:11px;color:var(--tx3)">' + msgs.length + ' resultado(s) — <button class="btn bsm" onclick="gmailClearSearch()">← Volver a bandeja</button></div>'
    : _gmailNextPageToken
      ? '<div style="padding:8px;text-align:center"><button id="gmail-load-more-btn" class="btn bsm" onclick="gmailLoadMore()">Cargar 50 más (' + _gmailMessages.length + ' cargados)</button></div>'
      : '<div style="padding:6px;text-align:center;font-size:11px;color:var(--tx3)">— ' + _gmailMessages.length + ' correos cargados —</div>';
  listEl.innerHTML = rows + footer;
}

async function gmailOpenMessage(id) {
  const viewEl = document.getElementById('gmail-msg-view');
  if (!viewEl) return;
  viewEl.innerHTML = '<div class="gmail-loading">Cargando correo…</div>';
  try {
    const msg = await gmailGetMessage(id);
    _gmailCurrentMsg = msg;
    renderGmailMessageView(msg);
    renderGmailInboxList(); // refresh to show active state
  } catch (e) {
    console.error('gmailOpenMessage:', e);
    viewEl.innerHTML = '<div class="gmail-empty err">' + escAttr(e.message) + '</div>';
  }
}

function renderGmailMessageView(msg) {
  const viewEl = document.getElementById('gmail-msg-view');
  if (!viewEl || !msg) return;
  const headers = (msg.payload && msg.payload.headers) || [];
  const from = gmailParseFrom(gmailGetHeader(headers, 'from'));
  const subject = gmailGetHeader(headers, 'subject') || '(Sin asunto)';
  const date = gmailGetHeader(headers, 'date') || '';
  const parts = gmailExtractParts(msg.payload);
  const atts = parts.attachments;
  const bodyBlock = gmailMsgBodyHtmlForView(parts);
  const attsHtml = atts.length
    ? '<div class="gmail-atts-bar">' +
      '<span style="font-weight:600;font-size:12px">Adjuntos (' + atts.length + '):</span> ' +
      atts.map(function(a) {
        var sizeStr = a.size > 1024 ? Math.round(a.size / 1024) + ' KB' : (a.size || '?') + ' B';
        var isImg = (a.mimeType || '').startsWith('image/');
        var ico = isImg ? '🖼️' : ((a.mimeType || '').includes('pdf') ? '📄' : '📎');
        if (a.attachmentId) {
          return '<button id="att-chip-' + escAttr(a.attachmentId) + '" class="gmail-att-chip" ' +
            'onclick="gmailViewAttachment(\'' + escAttr(msg.id) + '\',\'' + escAttr(a.attachmentId) + '\',\'' + escAttr(a.filename) + '\',\'' + escAttr(a.mimeType || '') + '\')" ' +
            'title="' + escAttr(a.filename) + ' (' + sizeStr + ')">' +
            '<span class="att-ico">' + ico + '</span>' +
            '<span class="att-name">' + escAttr(a.filename) + '</span>' +
            '<em class="att-size">(' + sizeStr + ')</em>' +
            '</button>';
        }
        return '<span class="gmail-att-chip"><span class="att-ico">' + ico + '</span><span class="att-name">' + escAttr(a.filename) + '</span><em class="att-size">(' + sizeStr + ')</em></span>';
      }).join(' ') +
      '</div>'
    : '';
  viewEl.innerHTML =
    '<div class="gmail-msg-header">' +
    '<div class="gmail-msg-subject">' + escAttr(subject) + '</div>' +
    '<div class="gmail-msg-meta">' +
      '<span>De: <strong>' + escAttr(from.name || from.email || 'Desconocido') + '</strong>' +
        (from.email && from.name ? ' &lt;' + escAttr(from.email) + '&gt;' : '') + '</span>' +
      '<span>' + escAttr(gmailFmtDate(date)) + '</span>' +
    '</div>' +
    '</div>' +
    '<div class="gmail-msg-actions">' +
    '<button class="btn bp bsm" onclick="gmailPreRadicarPqrs()" title="Pre-llenar el formulario PQRSD con datos de este correo">📤 Radicar desde este correo</button>' +
    (atts.length
      ? '<button class="btn bsm" id="gmail-upload-atts-btn" onclick="gmailSubirAdjuntosYVincular()" title="Subir adjuntos a Google Drive y vincularlos al expediente">📎 Subir ' + atts.length + ' adjunto(s) a Drive</button>'
      : '') +
    '</div>' +
    attsHtml +
    bodyBlock;
}

// ----------------------------------------------------------------
// Sprint B — pre-popular formulario PQRSD desde email
// ----------------------------------------------------------------
function prePopularFormDesdeEmail(msg) {
  if (!msg) return;
  const headers = (msg.payload && msg.payload.headers) || [];
  const from = typeof gmailRemitenteParaRadicar === 'function'
    ? gmailRemitenteParaRadicar(msg)
    : gmailParseFrom(gmailGetHeader(headers, 'from'));
  const subject = typeof pqrsAsuntoFromEmailSubject === 'function'
    ? pqrsAsuntoFromEmailSubject(gmailGetHeader(headers, 'subject') || '')
    : (typeof gmailGetSubjectHeader === 'function' ? gmailGetSubjectHeader(headers) : (gmailGetHeader(headers, 'subject') || ''));
  const parts = gmailExtractParts(msg.payload);
  const snippet = msg.snippet || parts.textPlain.slice(0, 300) || '';

  // Asegurar formulario de ciudadano visible (no interna / no anónimo)
  const internaEl = document.getElementById('sec-interna');
  if (internaEl && internaEl.checked) {
    internaEl.checked = false;
    if (typeof toggleSecInterna === 'function') toggleSecInterna();
  }
  const anonEl = document.getElementById('sec-anonimo');
  if (anonEl && anonEl.checked) {
    anonEl.checked = false;
    if (typeof toggleSecAnonimo === 'function') toggleSecAnonimo();
  }

  // Switch to natural person
  const tipoEl = document.getElementById('sec-tipo-persona');
  if (tipoEl) {
    tipoEl.value = 'natural';
    if (typeof toggleSecPersona === 'function') toggleSecPersona();
  }
  // Set medio recepción → Correo
  const medioEl = document.getElementById('sec-medio');
  if (medioEl) {
    medioEl.value = 'Correo';
    if (typeof onSecMedioRecepcionChange === 'function') onSecMedioRecepcionChange();
  }
  const setv = function(id, val) {
    const el = document.getElementById(id);
    if (!el) return;
    const v = String(val || '').trim();
    if (!v) return;
    el.disabled = false;
    el.value = v;
  };
  // Limpiar solicitante previo para no mezclar con otro correo / catálogo.
  // Correo NO se prediligencia: el de recepción suele no ser el de respuesta;
  // la secretaría debe digitarlo (campo estilo chips Gmail).
  ['sec-pn-nombre', 'sec-pn-correo', 'sec-pn-telefono'].forEach(function(id) {
    const el = document.getElementById(id);
    if (el) {
      el.disabled = false;
      el.value = '';
      if (id === 'sec-pn-correo' && typeof sstEmailChipsRefresh === 'function') {
        try { sstEmailChipsRefresh(el); } catch (eCh) {}
      }
    }
  });
  window._gmailPrefillCorreo = '';
  setv('sec-pn-nombre', from.name || '');
  setv('sec-asunto', subject);
  if (snippet) setv('sec-detalle', snippet.slice(0, 300));
  // Auto-fill fecha de solicitud desde la fecha del correo
  const dateHeader = gmailGetHeader(headers, 'date');
  if (dateHeader) {
    try {
      const d = new Date(dateHeader);
      if (!isNaN(d.getTime())) {
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        setv('sec-fecha-solicitud', yyyy + '-' + mm + '-' + dd);
      }
    } catch (e) {}
  }

  if (from.phone) setv('sec-pn-telefono', from.phone);

  // Store message ID for saving with the expediente
  window._gmailPendingMsgId = msg.id;
  window._gmailPendingAttachments = window._gmailPendingAttachments || null;

  // Capture email metadata + body so offices can view it without needing Gmail OAuth
  try {
    const _h = (msg.payload && msg.payload.headers) || [];
    const _from = typeof gmailRemitenteParaRadicar === 'function'
      ? gmailRemitenteParaRadicar(msg)
      : gmailParseFrom(gmailGetHeader(_h, 'from'));
    const _parts = gmailExtractParts(msg.payload);
    const _rawHtml = _parts.textHtml || '';
    const _rawTxt = _parts.textPlain || '';
    const _safeHtml = (typeof DOMPurify !== 'undefined') ? DOMPurify.sanitize(_rawHtml, {USE_PROFILES:{html:true}}) : _rawHtml;
    // Cap HTML at ~60KB to stay safely under Firestore 1MB document limit
    const _bodyHtml = _safeHtml.length > 60000 ? _safeHtml.slice(0, 60000) + '…' : _safeHtml;
    const _bodyTxt = _rawTxt.length > 8000 ? _rawTxt.slice(0, 8000) + '…' : _rawTxt;
    const _atts = (_parts.attachments || []).map(a => ({
      nombre: a.filename || '',
      mimeType: a.mimeType || '',
      size: a.size || 0,
      attachmentId: a.attachmentId || ''
    }));
    const _dateHdr = gmailGetHeader(_h, 'date') || '';
    let _fechaTs = 0;
    if (_dateHdr) {
      try {
        const _dHdr = new Date(_dateHdr);
        if (!isNaN(_dHdr.getTime())) _fechaTs = _dHdr.getTime();
      } catch (_eTs) {}
    }
    window._gmailPendingEmailData = {
      remitente: _from.name ? (_from.name + ' <' + (_from.email || '') + '>') : (_from.email || ''),
      fecha: _dateHdr,
      fechaTs: _fechaTs || undefined,
      para: gmailGetHeader(_h, 'to') || '',
      cc: gmailGetHeader(_h, 'cc') || '',
      asunto: typeof pqrsAsuntoFromEmailSubject === 'function'
        ? pqrsAsuntoFromEmailSubject(gmailGetHeader(_h, 'subject') || '')
        : (typeof gmailGetSubjectHeader === 'function' ? gmailGetSubjectHeader(_h) : (gmailGetHeader(_h, 'subject') || '')),
      cuerpoHtml: _bodyHtml,
      cuerpoTxt: _bodyTxt,
      adjuntosInfo: _atts
    };
  } catch(e) {
    window._gmailPendingEmailData = null;
  }
}

async function gmailPreRadicarPqrs() {
  if (!_gmailCurrentMsg) return;
  // Asegurar mensaje completo (nombre/asunto/cuerpo) antes de prediligenciar
  try {
    var needsFull = !_gmailCurrentMsg.payload || !(_gmailCurrentMsg.payload.headers || []).length;
    if (!needsFull) {
      var partsChk = typeof gmailExtractParts === 'function' ? gmailExtractParts(_gmailCurrentMsg.payload) : {};
      if (!partsChk.textPlain && !partsChk.textHtml && !_gmailCurrentMsg.snippet) needsFull = true;
    }
    if (needsFull && typeof _gmailFetchMessageFull === 'function') {
      var fullMsg = await _gmailFetchMessageFull(_gmailCurrentMsg.id);
      if (fullMsg) _gmailCurrentMsg = fullMsg;
    }
  } catch (eFull) {}
  prePopularFormDesdeEmail(_gmailCurrentMsg);
  if (typeof gmailCloseAttViewer === 'function') gmailCloseAttViewer();
  var panelBody = document.getElementById('gmail-panel-body');
  var toggleBtn = document.getElementById('gmail-toggle-btn');
  if (panelBody) panelBody.style.display = 'none';
  if (toggleBtn) toggleBtn.textContent = 'Ver bandeja';
  activarSplitRadicacionEmail(_gmailCurrentMsg);
  // Correo queda vacío a propósito: digitar el de respuesta (no el de recepción)
  setTimeout(function() {
    var correoEl = document.getElementById('sec-pn-correo');
    if (!correoEl) return;
    correoEl.disabled = false;
    correoEl.value = '';
    if (typeof sstEmailChipsRefresh === 'function') {
      try { sstEmailChipsRefresh(correoEl); } catch (eC) {}
    }
    try {
      var wrap = correoEl.closest && correoEl.closest('.email-chips');
      if (wrap && wrap._sstChips && wrap._sstChips.edit) wrap._sstChips.edit.focus();
      else correoEl.focus();
    } catch (eF) {}
  }, 80);
  var rem = typeof gmailRemitenteParaRadicar === 'function' ? gmailRemitenteParaRadicar(_gmailCurrentMsg) : null;
  if (rem && rem.phone) {
    var telEl = document.getElementById('sec-pn-telefono');
    if (telEl && !String(telEl.value || '').trim()) {
      telEl.disabled = false;
      telEl.value = rem.phone;
    }
  }
  notif('Formulario pre-llenado. Digite el correo de respuesta del solicitante (no se prediligencia).', 'ok');
}

// Abre el visor inline de adjuntos dentro del panel izquierdo del split
async function openSplitAttViewer(msgId, attId, filename, mimeType) {
  if (!gmailIsTokenValid()) { notif('Reconecte la bandeja para ver adjuntos', 'err'); return; }
  var chipEl = document.getElementById('split-chip-' + attId);
  var origContent = chipEl ? chipEl.innerHTML : '';
  if (chipEl) { chipEl.innerHTML = '<span class="att-ico">⏳</span><span class="att-name">Cargando…</span>'; chipEl.style.opacity = '0.6'; }
  try {
    var b64url = await gmailGetAttachment(msgId, attId);
    // Decode as raw bytes (NOT via TextDecoder — that corrupts binary files like PDFs)
    var b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
    var binary = atob(b64);
    var bytes = new Uint8Array(binary.length);
    for (var bi = 0; bi < binary.length; bi++) bytes[bi] = binary.charCodeAt(bi);
    var mime = mimeType || 'application/octet-stream';
    var blob = new Blob([bytes], { type: mime });
    var url = URL.createObjectURL(blob);
    var inlineHdr = document.getElementById('sec-att-inline-hdr');
    var inlineTitle = document.getElementById('sec-att-inline-title');
    var inlineBody = document.getElementById('sec-att-inline-body');
    var inlineEl = document.getElementById('sec-att-inline');
    if (inlineTitle) inlineTitle.textContent = filename;
    if (inlineBody) {
      if (mime === 'application/pdf' || filename.toLowerCase().endsWith('.pdf')) {
        inlineBody.innerHTML = '<iframe src="' + url + '#toolbar=0" title="' + escAttr(filename) + '"></iframe>';
        if (inlineEl) inlineEl.classList.add('open');
      } else if (mime.startsWith('image/')) {
        inlineBody.innerHTML = '<img src="' + url + '" alt="' + escAttr(filename) + '" style="max-width:100%;height:auto;margin:auto;display:block;padding:10px">';
        if (inlineEl) inlineEl.classList.add('open');
      } else if (_gmailIsOfficeFile(filename, mime)) {
        // Office: subir a Drive y abrir con visor de Google Docs
        if (inlineEl) inlineEl.classList.add('open');
        inlineBody.innerHTML = _gmailOfficeLoadingHtml(filename, url);
        try {
          var driveFile = await driveUploadFile(filename, mime, b64url);
          if (driveFile && driveFile.id) {
            var viewUrl = 'https://drive.google.com/file/d/' + driveFile.id + '/preview';
            inlineBody.innerHTML = '<iframe src="' + escAttr(viewUrl) + '" title="' + escAttr(filename) + '" allow="autoplay"></iframe>';
          } else { throw new Error('Sin ID'); }
        } catch (officeErr) {
          inlineBody.innerHTML = _gmailOfficeDownloadHtml(filename, url);
        }
      } else {
        // Tipo desconocido: descarga directa sin abrir el visor
        var a = document.createElement('a'); a.href = url; a.download = filename; a.click();
        if (chipEl) { chipEl.innerHTML = origContent; chipEl.style.opacity = ''; }
        return;
      }
    }
  } catch (e) {
    console.error('openSplitAttViewer:', e);
    notif('No se pudo cargar el adjunto', 'err');
  } finally {
    if (chipEl) { chipEl.innerHTML = origContent; chipEl.style.opacity = ''; }
  }
}

// Cierra el visor inline de adjuntos del panel izquierdo
function closeSplitAttViewer() {
  var inlineEl = document.getElementById('sec-att-inline');
  var inlineBody = document.getElementById('sec-att-inline-body');
  if (inlineEl) inlineEl.classList.remove('open');
  if (inlineBody) inlineBody.innerHTML = '';
}

// Cierra el split view y vuelve al layout normal
function cerrarSplitView() {
  var emailPanel = document.getElementById('sec-email-panel');
  var split = document.getElementById('sec-radicar-split');
  if (emailPanel) emailPanel.classList.remove('active');
  if (split) split.classList.remove('split-active');
  closeSplitAttViewer();
  // Mostrar la bandeja Gmail de nuevo
  var panelBody = document.getElementById('gmail-panel-body');
  var toggleBtn = document.getElementById('gmail-toggle-btn');
  if (panelBody) panelBody.style.display = '';
  if (toggleBtn) toggleBtn.textContent = 'Ocultar bandeja';
  var wrap = document.getElementById('gmail-panel-wrap');
  if (wrap) wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ----------------------------------------------------------------
// Sprint C — subir adjuntos a Drive y vincular al formulario
// ----------------------------------------------------------------
async function gmailSubirAdjuntosYVincular() {
  if (!_gmailCurrentMsg) return;
  const btn = document.getElementById('gmail-upload-atts-btn');
  if (btn) { btn.textContent = '⏳ Subiendo…'; btn.disabled = true; }
  try {
    const files = await subirAdjuntosEmailADrive(_gmailCurrentMsg);
    if (files.length) {
      window._gmailPendingAttachments = files;
      window._gmailPendingMsgId = _gmailCurrentMsg.id;
      if (btn) btn.textContent = '✅ ' + files.length + ' adjunto(s) en Drive';
      notif(files.length + ' adjunto(s) subidos a Drive y vinculados al formulario', 'ok');
    } else {
      if (btn) { btn.textContent = '📎 Subir adjuntos a Drive'; btn.disabled = false; }
    }
  } catch (e) {
    console.error('gmailSubirAdjuntosYVincular:', e);
    notif('Error al subir adjuntos: ' + e.message, 'err');
    if (btn) { btn.textContent = '📎 Subir adjuntos a Drive'; btn.disabled = false; }
  }
}

// ================================================================
// GMAIL PANEL — OFICINAS / NCA / RESPONSABLES
// Interfaz tipo Gmail: bandeja, enviados, borradores, etiquetas,
// redactar, responder, reenviar y visor de adjuntos en línea.
// Token independiente del de Secretaría (sst_gmail_ofi_token).
// ================================================================
const GMAIL_OFI_TOKEN_KEY = 'sst_gmail_ofi_token';
const GMAIL_OFI_TOKEN_EXP_KEY = 'sst_gmail_ofi_exp';
const GMAIL_OFI_ACCOUNT_KEY = 'sst_gmail_ofi_account';
const GMAIL_OFI_SCOPES_KEY = 'sst_gmail_ofi_scopes';
// drive: escritura en carpetas PQRSD compartidas; drive.file/readonly: compatibilidad
const GMAIL_OFI_SCOPES = [
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.send',
  GMAIL_DRIVE_SCOPE,
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/spreadsheets'
].join(' ');
const GMAIL_OFI_SYS_LABELS = new Set([
  'INBOX','UNREAD','SENT','DRAFT','IMPORTANT','STARRED',
  'SPAM','TRASH','CATEGORY_SOCIAL','CATEGORY_UPDATES',
  'CATEGORY_FORUMS','CATEGORY_PROMOTIONS'
]);

let _gmailOfiTokenClient = null;
let _gmailOfiMessages    = [];
let _gmailOfiCurrentMsg  = null;
let _gmailOfiActiveFolder = 'INBOX';
let _gmailOfiLabels      = [];

// ---- Token helpers ----
function gmailOfiGetToken() {
  try { return sessionStorage.getItem(GMAIL_OFI_TOKEN_KEY) || ''; } catch(e) { return ''; }
}
function gmailOfiSetToken(tok, expiresInSec, accountEmail, scopesOpt) {
  try {
    if (tok) {
      sessionStorage.setItem(GMAIL_OFI_TOKEN_KEY, tok);
      const expMs = Date.now() + (expiresInSec || 3600) * 1000;
      sessionStorage.setItem(GMAIL_OFI_TOKEN_EXP_KEY, String(expMs));
      if (scopesOpt) {
        try { sessionStorage.setItem(GMAIL_OFI_SCOPES_KEY, String(scopesOpt)); } catch (eS) {}
      }
      _sstGmailExpiryWarnShown = false;
      _gmailScheduleTokenWarning(expMs);
      _gmailScheduleTokenExpiry(expMs, 'ofi');
      if (typeof sstRenderGmailDriveStatusBtn === 'function') sstRenderGmailDriveStatusBtn();
      if (accountEmail) sessionStorage.setItem(GMAIL_OFI_ACCOUNT_KEY, String(accountEmail).trim().toLowerCase());
    } else {
      sessionStorage.removeItem(GMAIL_OFI_TOKEN_KEY);
      sessionStorage.removeItem(GMAIL_OFI_TOKEN_EXP_KEY);
      sessionStorage.removeItem(GMAIL_OFI_ACCOUNT_KEY);
      try { sessionStorage.removeItem(GMAIL_OFI_SCOPES_KEY); } catch (eC) {}
      _gmailClearExpiryTimer('ofi');
    }
  } catch(e) {}
}
function gmailOfiGetStoredScopes() {
  try { return sessionStorage.getItem(GMAIL_OFI_SCOPES_KEY) || ''; } catch (e) { return ''; }
}
window.gmailOfiGetStoredScopes = gmailOfiGetStoredScopes;
function gmailOfiGetAccountEmail() {
  try { return String(sessionStorage.getItem(GMAIL_OFI_ACCOUNT_KEY) || '').trim().toLowerCase(); } catch(e) { return ''; }
}
/** Administrador (pruebas entre roles): puede conectar su propio correo autorizado. */
function gmailOfiSesionEsAdmin() {
  return (typeof esAdministrador === 'function' && esAdministrador())
    || (typeof esAdminFirestore === 'function' && esAdminFirestore());
}
/**
 * Cuenta Gmail actualmente usada para envíos de oficina / NCA / Secretaría.
 */
function gmailOfiCuentaConectadaParaEnvio() {
  if (typeof _gmailOfiIsSecretaria === 'function' && _gmailOfiIsSecretaria()) {
    const stored = gmailOfiGetAccountEmail();
    if (stored) return stored;
    return String((window._usuarioActual && window._usuarioActual.email) || '').trim().toLowerCase();
  }
  return gmailOfiGetAccountEmail();
}
/** Correo institucional NCA (envíos al ciudadano). */
function gmailCorreoAutorizadoNca() {
  let em = '';
  if (typeof getCorreoAutorizadoOficina === 'function')
    em = String(getCorreoAutorizadoOficina('guaviare') || '').trim().toLowerCase();
  if (!em && typeof ADMIN_GMAIL !== 'undefined') em = String(ADMIN_GMAIL || '').trim().toLowerCase();
  return em;
}
function gmailEsCuentaNca(email) {
  const em = String(email || '').trim().toLowerCase();
  const nca = gmailCorreoAutorizadoNca();
  return !!(em && nca && em === nca);
}
/** VITAL puede conectar su Gmail de ingreso o la bandeja NCA (una a la vez). */
function gmailVitalPuedeConectarEmail(email) {
  if (typeof esCargoVital !== 'function' || !esCargoVital()) return false;
  const em = String(email || '').trim().toLowerCase();
  if (!em) return false;
  const own = String((window._usuarioActual && window._usuarioActual.email) || '').trim().toLowerCase();
  if (own && em === own) return true;
  return gmailEsCuentaNca(em);
}
window.gmailCorreoAutorizadoNca = gmailCorreoAutorizadoNca;
window.gmailEsCuentaNca = gmailEsCuentaNca;
window.gmailVitalPuedeConectarEmail = gmailVitalPuedeConectarEmail;
/**
 * Verifica que la cuenta conectada sea el correo autorizado de la oficina
 * (encargado RN/OAP/Admin/Secretaría o encargado NCA).
 */
function gmailOfiVerificarCuentaOficina(ofiId) {
  ofiId = String(ofiId || (typeof deptoActivo !== 'undefined' ? deptoActivo : '') || '').trim();
  if (ofiId === 'responsables' || ofiId === 'ds_deguv') ofiId = 'guaviare';
  const esperado = typeof getCorreoAutorizadoOficina === 'function' ? getCorreoAutorizadoOficina(ofiId) : '';
  const conectado = gmailOfiCuentaConectadaParaEnvio();
  if (!esperado) {
    return { ok: !!(conectado || (typeof _gmailOfiTokenValid === 'function' && _gmailOfiTokenValid())), esperado: '', conectado: conectado, oficina: ofiId, sinConfig: true };
  }
  return { ok: !!conectado && conectado === esperado, esperado: esperado, conectado: conectado, oficina: ofiId, sinConfig: false };
}
/**
 * Obliga a usar el correo autorizado de la oficina antes de enviar al ciudadano.
 * ofiId: oficina de la PQRSD (rn_deguv, oap_deguv, admin_deguv, secretaria, guaviare).
 */
async function gmailOfiAsegurarCuentaOficinaParaEnvio(ofiId) {
  ofiId = String(ofiId || '').trim();
  if (typeof esCargoVital === 'function' && esCargoVital()) ofiId = 'guaviare';
  if (!ofiId || ofiId === 'responsables' || ofiId === 'ds_deguv') ofiId = 'guaviare';
  const tokenOk = (typeof _gmailOfiTokenValid === 'function' && _gmailOfiTokenValid())
    || (typeof gmailOfiIsTokenValid === 'function' && gmailOfiIsTokenValid())
    || (typeof gmailIsTokenValid === 'function' && gmailIsTokenValid())
    || !!(typeof _driveGetBestToken === 'function' && _driveGetBestToken());
  if (!tokenOk) {
    throw new Error('Conecte el correo de la oficina/NCA en la pestaña Correos.');
  }
  let conectado = gmailOfiCuentaConectadaParaEnvio();
  if (!conectado) {
    try {
      const tok = (typeof _gmailOfiIsSecretaria === 'function' && _gmailOfiIsSecretaria())
        ? (typeof gmailGetToken === 'function' ? gmailGetToken() : '')
        : gmailOfiGetToken();
      if (tok) {
        const profileP = _gmailFetchProfileEmail(tok);
        conectado = await Promise.race([
          profileP,
          new Promise(function(_, reject) {
            setTimeout(function() { reject(new Error('No se pudo verificar la cuenta de correo (tiempo agotado)')); }, 15000);
          })
        ]);
        if (conectado) {
          try { sessionStorage.setItem(GMAIL_OFI_ACCOUNT_KEY, conectado); } catch (eS) {}
        }
      }
    } catch (err) {
      console.warn('gmailOfiAsegurarCuentaOficinaParaEnvio profile:', err);
      if (err && /tiempo agotado/i.test(String(err.message || err))) throw err;
    }
  }
  if (gmailOfiSesionEsAdmin()) {
    return { ok: true, admin: true, conectado: conectado, esperado: '', oficina: ofiId };
  }
  const esperado = typeof getCorreoAutorizadoOficina === 'function' ? getCorreoAutorizadoOficina(ofiId) : '';
  const lbl = typeof labelOficina === 'function' ? labelOficina(ofiId) : ofiId;
  if (!esperado) {
    console.warn('Sin correo autorizado configurado para', ofiId, '— se usa la cuenta conectada', conectado);
    return { ok: true, sinConfig: true, conectado: conectado, esperado: '', oficina: ofiId };
  }
  if (!conectado || conectado !== esperado) {
    const vitalHint = (typeof esCargoVital === 'function' && esCargoVital())
      ? ' En Correos pulse Desconectar y, en Google, elija la cuenta NCA.'
      : ' Desconecte y conecte esa cuenta en Correos.';
    throw new Error(
      'El correo al ciudadano debe salir de la cuenta autorizada de ' + lbl + ' (' + esperado + '). ' +
      (conectado ? 'Ahora está conectado: ' + conectado + '.' : '') +
      vitalHint
    );
  }
  return { ok: true, sinConfig: false, conectado: conectado, esperado: esperado, oficina: ofiId };
}
window.gmailOfiGetAccountEmail = gmailOfiGetAccountEmail;
window.gmailOfiVerificarCuentaOficina = gmailOfiVerificarCuentaOficina;
window.gmailOfiAsegurarCuentaOficinaParaEnvio = gmailOfiAsegurarCuentaOficinaParaEnvio;

async function _gmailFetchProfileEmail(token) {
  if (!token) return '';
  const res = await fetch(GMAIL_API_BASE + '/profile', {
    headers: { 'Authorization': 'Bearer ' + token }
  });
  if (!res.ok) throw new Error('No se pudo verificar la cuenta de correo (' + res.status + ')');
  const data = await res.json();
  return String(data.emailAddress || '').trim().toLowerCase();
}
async function _gmailOfiValidarYGuardarToken(tok, expiresInSec) {
  let email = '';
  try {
    email = await _gmailFetchProfileEmail(tok);
  } catch (err) {
    notif('Error al verificar cuenta Gmail: ' + String(err.message || err).slice(0, 100), 'err');
    return false;
  }
  // Verificar que la cuenta conectada coincide con el email autorizado del usuario actual
  const usuarioEmail = String(
    (window._usuarioActual && window._usuarioActual.email) || ''
  ).trim().toLowerCase();
  if (usuarioEmail && email && email !== usuarioEmail) {
    if (typeof gmailVitalPuedeConectarEmail === 'function' && gmailVitalPuedeConectarEmail(email)) {
      /* VITAL: permite la bandeja NCA además de su correo de ingreso */
    } else {
      const nca = typeof gmailCorreoAutorizadoNca === 'function' ? gmailCorreoAutorizadoNca() : '';
      const vitalHint = (typeof esCargoVital === 'function' && esCargoVital() && nca)
        ? ('\nComo VITAL también puede conectar la cuenta NCA: ' + nca + '.')
        : '\nCierre sesión en Google y vuelva a conectar con su cuenta institucional.';
      if (typeof confirmPrecaucion === 'function') {
        confirmPrecaucion({
          title: '⛔ Cuenta de Gmail no autorizada',
          message: 'No puede conectar la cuenta "' + email + '" a este perfil.',
          detail: 'Su cuenta autorizada en el sistema es "' + usuarioEmail + '".' + vitalHint,
          confirmLabel: 'Entendido',
          hideCancel: true,
          tone: 'delete'
        }, function() {});
      } else {
        notif('⛔ No puede conectar "' + email + '". Su cuenta autorizada es "' + usuarioEmail + '".', 'err');
      }
      return false;
    }
  }
  // Responsables / contratistas: basta con el correo de ingreso (ya validado arriba).
  // No exigir el correo del encargado NCA/oficina — ese control aplica a encargados de módulo.
  const esResp = (typeof esModoResponsable === 'function' && esModoResponsable())
    || String((typeof deptoActivo !== 'undefined' ? deptoActivo : '') || '').trim() === 'responsables'
    || String((window._usuarioActual && window._usuarioActual.rol) || '').trim() === 'responsables'
    || String((window._usuarioActual && window._usuarioActual.rol) || '').trim() === 'contratista';
  if (!esResp && !gmailOfiSesionEsAdmin()) {
    let ofiId = String((typeof deptoActivo !== 'undefined' ? deptoActivo : '') || '').trim();
    if (ofiId === 'responsables') ofiId = 'guaviare';
    const ofisCorreo = { rn_deguv:1, oap_deguv:1, admin_deguv:1, secretaria:1, guaviare:1 };
    if (ofisCorreo[ofiId] && typeof getCorreoAutorizadoOficina === 'function') {
      const esperado = getCorreoAutorizadoOficina(ofiId);
      if (esperado && email && email !== esperado) {
        const lbl = typeof labelOficina === 'function' ? labelOficina(ofiId) : ofiId;
        if (typeof confirmPrecaucion === 'function') {
          confirmPrecaucion({
            title: '⛔ Correo de oficina incorrecto',
            message: 'Para ' + lbl + ' debe conectar el correo autorizado del encargado.',
            detail: 'Esperado: ' + esperado + '\nConectó: ' + email +
              '\n\nLas respuestas PQRSD deben salir de la cuenta institucional de la oficina.',
            confirmLabel: 'Entendido',
            hideCancel: true,
            tone: 'delete'
          }, function() {});
        } else {
          notif('⛔ Conecte el correo autorizado de ' + lbl + ' (' + esperado + ').', 'err');
        }
        return false;
      }
    }
  }
  gmailOfiSetToken(tok, expiresInSec, email, GMAIL_OFI_SCOPES);
  if (typeof renderSstGmailSesionBloqueo === 'function') renderSstGmailSesionBloqueo();
  if (typeof _updateGmailOfiBtn === 'function') _updateGmailOfiBtn();
  // No avisar aquí por falta de carpeta raíz: el mensaje sale al intentar cargar un archivo.
  return true;
}
function gmailOfiIsTokenValid() {
  const tok = gmailOfiGetToken();
  if (!tok) return false;
  try {
    const exp = parseInt(sessionStorage.getItem(GMAIL_OFI_TOKEN_EXP_KEY) || '0', 10);
    return exp > Date.now() + 60000;
  } catch(e) { return !!tok; }
}

// ---- Connect / disconnect ----
function _gmailOfiCargarBandejaEnSegundoPlano() {
  setTimeout(function() {
    try {
      gmailOfiFolder('INBOX');
      gmailOfiLoadLabels();
      _gmailOfiLoadSignature();
    } catch (e) { console.warn('gmailOfi carga bandeja:', e); }
  }, 0);
}
function gmailOfiConnect(callback) {
  if (_gmailOfiIsSecretaria()) {
    if (gmailIsTokenValid()) {
      _updateGmailOfiBtn();
      if (typeof sstFinalizeGmailConnect === 'function') sstFinalizeGmailConnect();
      if (callback) callback();
      _gmailOfiCargarBandejaEnSegundoPlano();
      return true;
    }
    const started = gmailConnect(function() {
      _updateGmailOfiBtn();
      if (typeof sstFinalizeGmailConnect === 'function') sstFinalizeGmailConnect();
      if (callback) callback();
      _gmailOfiCargarBandejaEnSegundoPlano();
    });
    return !!started;
  }
  const started = _gmailStartOAuth(GMAIL_OFI_SCOPES, async function(tok, exp) {
    const ok = await _gmailOfiValidarYGuardarToken(tok, exp);
    if (!ok) {
      _updateGmailOfiBtn();
      if (callback) callback();
      return;
    }
    _updateGmailOfiBtn();
    if (typeof sstFinalizeGmailConnect === 'function') sstFinalizeGmailConnect();
    if (callback) callback();
    notif('✅ Correo conectado.', 'ok');
    _gmailOfiCargarBandejaEnSegundoPlano();
  });
  if (!started && callback) callback();
  return !!started;
}
window.gmailOfiConnect = gmailOfiConnect;

function gmailOfiDisconnect() {
  if (_gmailOfiIsSecretaria()) {
    if (typeof gmailDisconnect === 'function') gmailDisconnect();
  } else {
    gmailOfiSetToken('');
  }
  _gmailOfiMessages   = [];
  _gmailOfiCurrentMsg = null;
  _gmailOfiLabels     = [];
  _gmailOfiSignature     = '';
  _gmailOfiSignatureHtml = '';
  _gmailOfiSignatureForAccount = '';
  _updateGmailOfiBtn();
  const listEl = document.getElementById('gmail-ofi-inbox-list');
  if (listEl) listEl.innerHTML = '<div class="gm-empty-state"><div class="gm-empty-ico">🔒</div><div>Conecte su correo para ver los mensajes.</div></div>';
  gmailOfiCloseMessage();
  const labelsEl = document.getElementById('gm-labels-list');
  if (labelsEl) labelsEl.innerHTML = '';
  if (typeof renderSstGmailSesionBloqueo === 'function') renderSstGmailSesionBloqueo();
}

// For secretary, the Correos tab reuses her primary Gmail token (no double-login)
function _gmailOfiIsSecretaria() { return typeof esSecretaria === 'function' && esSecretaria(); }
function _gmailOfiTokenValid() {
  if (_gmailOfiIsSecretaria()) return typeof gmailIsTokenValid === 'function' ? gmailIsTokenValid() : false;
  return gmailOfiIsTokenValid();
}

function _updateGmailOfiBtn() {
  const btn = document.getElementById('gmail-ofi-connect-btn');
  if (!btn) return;
  const connecting = _gmailConnecting;
  if (connecting) {
    btn.textContent = '⏳ Conectando…';
    return;
  }
  const valid = _gmailOfiTokenValid();
  if (valid) {
    btn.textContent = '🔌 Desconectar';
    btn.onclick = gmailOfiDisconnect;
  } else {
    btn.textContent = '📧 Conectar correo de oficina';
    btn.onclick = gmailOfiConnect;
  }
  const rb = document.getElementById('gmail-ofi-refresh-btn');
  if (rb) rb.style.display = valid ? '' : 'none';
  // Estado: cuenta conectada vs correo autorizado de la oficina
  let st = document.getElementById('gmail-ofi-account-status');
  if (!st) {
    const right = document.querySelector('#pg-gmail-ofi .gm-topbar-right');
    if (right) {
      st = document.createElement('span');
      st.id = 'gmail-ofi-account-status';
      st.style.cssText = 'font-size:11px;color:var(--tx2);margin-right:8px;max-width:280px;';
      right.insertBefore(st, right.firstChild);
    }
  }
  if (st) {
    const ofiId = String((typeof deptoActivo !== 'undefined' ? deptoActivo : '') || '').trim();
    const esVital = typeof esCargoVital === 'function' && esCargoVital();
    const esResp = (typeof esModoResponsable === 'function' && esModoResponsable())
      || ofiId === 'responsables'
      || String((window._usuarioActual && window._usuarioActual.rol) || '').trim() === 'responsables'
      || String((window._usuarioActual && window._usuarioActual.rol) || '').trim() === 'contratista';
    const usuarioEmail = String((window._usuarioActual && window._usuarioActual.email) || '').trim().toLowerCase();
    const ofiEff = (ofiId === 'responsables' || ofiId === 'ds_deguv') ? 'guaviare' : ofiId;
    const ncaMail = typeof gmailCorreoAutorizadoNca === 'function' ? gmailCorreoAutorizadoNca() : '';
    const esperado = esVital ? ncaMail : (esResp ? usuarioEmail : (typeof getCorreoAutorizadoOficina === 'function' ? getCorreoAutorizadoOficina(ofiEff) : ''));
    const conectado = gmailOfiCuentaConectadaParaEnvio();
    const lbl = esVital ? 'NCA DEGUV' : (esResp ? 'su cuenta' : (typeof labelOficina === 'function' ? labelOficina(ofiEff) : ofiEff));
    if (valid && conectado) {
      const adminOk = typeof gmailOfiSesionEsAdmin === 'function' && gmailOfiSesionEsAdmin();
      const ncaOk = esVital && typeof gmailEsCuentaNca === 'function' && gmailEsCuentaNca(conectado);
      const ok = adminOk || ncaOk || (esResp && !esVital) || !esperado || conectado === esperado;
      st.style.color = (esVital && !ncaOk && ok) ? 'var(--or)' : (ok ? 'var(--gn)' : 'var(--or)');
      if (esVital && ncaOk) {
        st.textContent = '✅ ' + conectado + ' · NCA (envíos al ciudadano)';
        st.title = 'Los correos al ciudadano saldrán de esta bandeja';
      } else if (esVital) {
        st.textContent = '✅ ' + conectado + (ncaMail ? (' · para notificar: ' + ncaMail) : '');
        st.title = ncaMail
          ? ('Bandeja actual: ' + conectado + '. Para notificar al ciudadano, desconecte y elija ' + ncaMail)
          : ('Drive y correo con ' + conectado);
      } else {
        st.textContent = ok
          ? ('✅ ' + conectado + (adminOk ? ' · Admin' : (esResp ? ' · Responsable' : (esperado ? ' · ' + lbl : ''))))
          : ('⚠️ ' + conectado + ' ≠ ' + esperado);
        st.title = ok
          ? (esResp ? ('Drive y correo con ' + conectado) : ('Envíos PQRSD saldrán de ' + conectado))
          : ('Debe conectar el correo autorizado de ' + lbl + ': ' + esperado);
      }
    } else if (esVital && (usuarioEmail || ncaMail)) {
      st.style.color = 'var(--or)';
      st.textContent = ncaMail ? ('Conecte su correo o NCA (' + ncaMail + ')') : ('Conecte: ' + usuarioEmail);
      st.title = ncaMail
        ? ('Su correo de ingreso o la cuenta NCA para notificar al ciudadano: ' + ncaMail)
        : 'Conecte el mismo correo con el que ingresó';
    } else if (esperado) {
      st.style.color = 'var(--or)';
      st.textContent = 'Conecte: ' + esperado;
      st.title = esResp ? 'Conecte el mismo correo con el que ingresó' : ('Correo autorizado de ' + lbl);
    } else {
      st.textContent = '';
      st.title = '';
    }
  }
}

// ---- API helper ----
async function _gmailOfiApi(method, url, body, optsApi) {
  optsApi = optsApi || {};
  // Secretary reuses her primary token; other roles use the OFI token
  let token = _gmailOfiIsSecretaria()
    ? (sessionStorage.getItem(GMAIL_TOKEN_KEY) || '')
    : gmailOfiGetToken();
  // NCA / oficinas: si el token OFI no está pero sí hay sesión Drive/Gmail válida, usar el mejor token
  if (!token && !_gmailOfiIsSecretaria() && typeof _driveGetBestToken === 'function') {
    token = _driveGetBestToken() || '';
  }
  if (!token) { notif('⚠️ Reconecte su correo para continuar.', 'err'); throw new Error('Sin token.'); }
  const ms = optsApi.timeoutMs != null ? optsApi.timeoutMs : 45000;
  const doFetch = async function() {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timer = null;
    if (ctrl) timer = setTimeout(function() { try { ctrl.abort(); } catch (eA) {} }, ms);
    const opts = { method, headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' } };
    if (body) opts.body = JSON.stringify(body);
    if (ctrl) opts.signal = ctrl.signal;
    try {
      const res = await fetch(url, opts);
      if (res.status === 401) {
        if (_gmailOfiIsSecretaria()) {
          gmailSetToken('', 0);
        } else {
          gmailOfiSetToken('');
        }
        _updateGmailOfiBtn();
        notif('⚠️ Sesión de correo expirada. Reconecte.', 'err');
        throw new Error('Token expirado.');
      }
      if (!res.ok) {
        const t = await res.text().catch(function() { return ''; });
        const quotaMsg = _gmailQuotaFriendlyMessage(t);
        if (quotaMsg) throw new Error(quotaMsg);
        let gMsg = '';
        try { const j = JSON.parse(t); gMsg = (j && j.error && (j.error.message || j.error.status)) || ''; } catch (eJ) {}
        throw new Error('API ' + res.status + ': ' + (gMsg || t.slice(0, 200)));
      }
      return res.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  };
  try {
    return await doFetch();
  } catch (err) {
    if (err && (err.name === 'AbortError' || /aborted/i.test(String(err.message || '')))) {
      throw new Error('El envío de correo no respondió a tiempo. Verifique la conexión Gmail e intente de nuevo.');
    }
    const esEnvio = String(method || '').toUpperCase() === 'POST' && /\/messages\/send/.test(String(url || ''));
    if (!esEnvio && err && /failed to fetch|networkerror|load failed/i.test(String(err.message || err))) {
      try {
        await new Promise(function(r) { setTimeout(r, 500); });
        return await doFetch();
      } catch (err2) {
        if (err2 && (err2.name === 'AbortError' || /aborted/i.test(String(err2.message || '')))) {
          throw new Error('El envío de correo no respondió a tiempo. Verifique la conexión Gmail e intente de nuevo.');
        }
        throw new Error('No se pudo contactar Gmail (Failed to fetch). Reconecte Correos (NCA/oficina) y reintente. Si el PDF es muy grande, el correo saldrá con enlace Drive.');
      }
    }
    throw err;
  }
}

// ---- Date formatting ----
function _gmailOfiShortDate(dateStr) {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const now = new Date();
    if (d.toDateString() === now.toDateString())
      return d.toLocaleTimeString('es-CO', { hour:'2-digit', minute:'2-digit' });
    if (d.getFullYear() === now.getFullYear())
      return d.toLocaleDateString('es-CO', { day:'2-digit', month:'short' });
    return d.toLocaleDateString('es-CO', { day:'2-digit', month:'short', year:'2-digit' });
  } catch(e) { return dateStr; }
}

// ---- Folder navigation ----
const _gmailOfiSysNames = {
  INBOX:'Recibidos', SENT:'Enviados', DRAFT:'Borradores',
  SPAM:'Spam', TRASH:'Papelera', STARRED:'Destacados'
};

function gmailOfiFolder(labelId) {
  _gmailOfiActiveFolder = labelId;
  document.querySelectorAll('.gm-folder').forEach(el => el.classList.remove('gm-folder-active'));
  const folderEl = document.getElementById('gmf-' + labelId);
  if (folderEl) folderEl.classList.add('gm-folder-active');
  const titleEl = document.getElementById('gm-list-title');
  if (titleEl) {
    const lbl = _gmailOfiLabels.find(l => l.id === labelId);
    titleEl.textContent = _gmailOfiSysNames[labelId] || (lbl ? lbl.name : labelId);
  }
  gmailOfiCloseMessage();
  _gmailOfiLoadMessages({ labelId, readFilter: _gmailOfiReadFilter || 'all' });
}

function gmailOfiRefresh() {
  if (_gmailOfiActiveFolder) gmailOfiFolder(_gmailOfiActiveFolder);
  else gmailOfiFolder('INBOX');
}

function gmailOfiSearch(query) {
  const q = String(query || '').trim();
  if (!q) { gmailOfiFolder('INBOX'); return; }
  if (q.length < 2) {
    notif('Escriba al menos 2 caracteres para buscar.', 'warn');
    return;
  }
  if (_gmailOfiSearchDebounceTimer) clearTimeout(_gmailOfiSearchDebounceTimer);
  _gmailOfiSearchDebounceTimer = setTimeout(function() {
    _gmailOfiSearchDebounceTimer = null;
    document.querySelectorAll('.gm-folder').forEach(function(el) { el.classList.remove('gm-folder-active'); });
    const titleEl = document.getElementById('gm-list-title');
    if (titleEl) titleEl.textContent = 'Búsqueda: ' + q;
    gmailOfiCloseMessage();
    _gmailOfiLoadMessages({ query: q, readFilter: _gmailOfiReadFilter || 'all' });
  }, 280);
}

// Backward-compat alias
function gmailOfiLoadInbox(query) {
  if (query) gmailOfiSearch(query); else gmailOfiFolder('INBOX');
}

let _gmailOfiNextPageToken = '';
let _gmailOfiListOpts = null;
let _gmailOfiReadFilter = 'all'; // all | unread | read

function gmailOfiSetReadFilter(filter) {
  filter = String(filter || 'all');
  if (filter !== 'all' && filter !== 'unread' && filter !== 'read') filter = 'all';
  _gmailOfiReadFilter = filter;
  document.querySelectorAll('#gm-read-filter .gm-read-filter-btn').forEach(function(b) {
    b.classList.toggle('on', b.getAttribute('data-filter') === filter);
  });
  gmailOfiCloseMessage();
  if (_gmailOfiReadFilterTimer) clearTimeout(_gmailOfiReadFilterTimer);
  _gmailOfiReadFilterTimer = setTimeout(function() {
    _gmailOfiReadFilterTimer = null;
    if (_gmailOfiListOpts && _gmailOfiListOpts.query && !_gmailOfiListOpts._fromReadFilter) {
      _gmailOfiLoadMessages(Object.assign({}, _gmailOfiListOpts, { readFilter: filter }));
    } else {
      _gmailOfiLoadMessages({
        labelId: _gmailOfiActiveFolder || 'INBOX',
        readFilter: filter
      });
    }
  }, 320);
}
window.gmailOfiSetReadFilter = gmailOfiSetReadFilter;

function _gmailOfiBuildListUrl(opts, pageToken) {
  opts = opts || {};
  const filter = opts.readFilter || _gmailOfiReadFilter || 'all';
  const labelId = opts.labelId || 'INBOX';
  let url;
  if (opts.query && !opts._fromReadFilter) {
    // Búsqueda del usuario: combinar con filtro de lectura
    let q = _gmailNormalizeSearchQueryForApi(String(opts.query || '').trim());
    if (filter === 'unread') q = (q + ' is:unread').trim();
    else if (filter === 'read') q = (q + ' is:read').trim();
    url = GMAIL_API_BASE + '/messages?q=' + encodeURIComponent(q) + '&maxResults=25';
  } else if (filter === 'unread') {
    if (labelId === 'INBOX') {
      url = GMAIL_API_BASE + '/messages?labelIds=INBOX&labelIds=UNREAD&maxResults=50';
    } else {
      const q = 'label:' + labelId + ' is:unread';
      url = GMAIL_API_BASE + '/messages?q=' + encodeURIComponent(q) + '&maxResults=50';
    }
  } else if (filter === 'read') {
    const q = (labelId === 'INBOX' ? 'in:inbox' : ('label:' + labelId)) + ' is:read';
    url = GMAIL_API_BASE + '/messages?q=' + encodeURIComponent(q) + '&maxResults=50';
  } else {
    url = GMAIL_API_BASE + '/messages?labelIds=' + encodeURIComponent(labelId) + '&maxResults=50';
  }
  if (pageToken) url += '&pageToken=' + encodeURIComponent(pageToken);
  return url;
}

async function _gmailOfiLoadMessages(opts, append) {
  opts = opts || {};
  if (!opts.readFilter) opts.readFilter = _gmailOfiReadFilter || 'all';
  if (!append) {
    _gmailOfiNextPageToken = '';
    _gmailOfiListOpts = opts;
  }
  const listEl = document.getElementById('gmail-ofi-inbox-list');
  if (!listEl) return;
  if (!_gmailOfiTokenValid()) {
    listEl.innerHTML = '<div class="gm-empty-state"><div class="gm-empty-ico">🔒</div><div>Conecte su correo para ver los mensajes.</div></div>';
    _updateGmailOfiBtn();
    return;
  }
  if (!append) listEl.innerHTML = '<div class="gm-loading-state"><div class="gm-spinner"></div><span>Cargando…</span></div>';
  const countEl = document.getElementById('gm-list-count');
  if (!append && countEl) countEl.textContent = '';
  const loadMoreBtn = document.getElementById('gm-load-more-btn');
  if (loadMoreBtn && append) { loadMoreBtn.disabled = true; loadMoreBtn.textContent = 'Cargando…'; }
  const cacheKey = JSON.stringify({
    q: opts.query || '',
    label: opts.labelId || _gmailOfiActiveFolder || '',
    filter: opts.readFilter || _gmailOfiReadFilter || 'all',
    page: append ? _gmailOfiNextPageToken : ''
  });
  if (!append && _gmailOfiListFetchCache.key === cacheKey && (Date.now() - _gmailOfiListFetchCache.ts) < GMAIL_LIST_CACHE_MS) {
    _gmailOfiMessages = (_gmailOfiListFetchCache.msgs || []).slice();
    _gmailOfiNextPageToken = _gmailOfiListFetchCache.nextPageToken || '';
    if (countEl) countEl.textContent = _gmailOfiMessages.length + ' mensaje' + (_gmailOfiMessages.length !== 1 ? 's' : '') + (_gmailOfiNextPageToken ? '+' : '');
    _renderGmailOfiList();
    if (loadMoreBtn) {
      loadMoreBtn.disabled = false;
      loadMoreBtn.style.display = _gmailOfiNextPageToken ? '' : 'none';
      loadMoreBtn.textContent = 'Cargar más mensajes';
    }
    return;
  }
  try {
    const url = _gmailOfiBuildListUrl(opts, append ? _gmailOfiNextPageToken : '');
    const data = await _gmailOfiApi('GET', url);
    const ids = (data.messages || []).map(m => m.id);
    _gmailOfiNextPageToken = data.nextPageToken || '';
    if (!ids.length && !append) {
      const emptyLbl = opts.readFilter === 'unread' ? 'No hay mensajes no leídos' : (opts.readFilter === 'read' ? 'No hay mensajes leídos' : 'No hay mensajes aquí');
      listEl.innerHTML = '<div class="gm-empty-state"><div class="gm-empty-ico">📭</div><div>' + emptyLbl + '</div></div>';
      if (countEl) countEl.textContent = '';
      if (loadMoreBtn) loadMoreBtn.style.display = 'none';
      return;
    }
    const msgs = await _gmailOfiFetchMessagesForList(ids);
    if (append) _gmailOfiMessages = _gmailOfiMessages.concat(msgs);
    else _gmailOfiMessages = msgs;
    if (!append) {
      _gmailOfiListFetchCache = { key: cacheKey, ts: Date.now(), msgs: msgs.slice(), nextPageToken: _gmailOfiNextPageToken || '' };
    }
    if (countEl) countEl.textContent = _gmailOfiMessages.length + ' mensaje' + (_gmailOfiMessages.length !== 1 ? 's' : '') + (_gmailOfiNextPageToken ? '+' : '');
    _renderGmailOfiList();
    if (loadMoreBtn) {
      loadMoreBtn.disabled = false;
      loadMoreBtn.style.display = _gmailOfiNextPageToken ? '' : 'none';
      loadMoreBtn.textContent = 'Cargar más mensajes';
    }
  } catch(e) {
    const msg = String(e && e.message || e || 'Error al cargar');
    if (!append) listEl.innerHTML = '<div class="gm-empty-state gm-err-state"><div class="gm-empty-ico">⚠️</div><div style="max-width:420px;line-height:1.45">' + escAttr(msg) + '</div></div>';
    if (loadMoreBtn) { loadMoreBtn.disabled = false; loadMoreBtn.textContent = 'Cargar más mensajes'; }
  }
}

function gmailOfiLoadMore() {
  if (!_gmailOfiListOpts || !_gmailOfiNextPageToken) return;
  _gmailOfiLoadMessages(_gmailOfiListOpts, true);
}
window.gmailOfiLoadMore = gmailOfiLoadMore;

// ---- Labels ----
async function gmailOfiLoadLabels() {
  try {
    const data = await _gmailOfiApi('GET', GMAIL_API_BASE + '/labels');
    _gmailOfiLabels = (data.labels || []).filter(l => l.type === 'user');
    _renderGmailOfiLabels();
  } catch(e) { console.warn('gmailOfiLoadLabels:', e); }
}

function _renderGmailOfiLabels() {
  const el = document.getElementById('gm-labels-list');
  if (!el) return;
  if (!_gmailOfiLabels.length) { el.innerHTML = ''; return; }
  el.innerHTML = _gmailOfiLabels.map(function(lbl) {
    const color = (lbl.color && lbl.color.backgroundColor) ? lbl.color.backgroundColor : '#888';
    return '<div class="gm-folder" id="gmf-' + escAttr(lbl.id) + '" onclick="gmailOfiFolder(\'' + escAttr(lbl.id) + '\')">' +
      '<span class="gmf-ico" style="font-size:10px;color:' + escAttr(color) + '">●</span>' +
      '<span class="gmf-name">' + escAttr(lbl.name) + '</span>' +
      '</div>';
  }).join('');
}

async function _gmailOfiUpdateBadges() {
  if (!_gmailOfiTokenValid()) return;
  try {
    const [unreadData, draftData] = await Promise.all([
      _gmailOfiApi('GET', GMAIL_API_BASE + '/messages?labelIds=INBOX&labelIds=UNREAD&maxResults=1').catch(()=>null),
      _gmailOfiApi('GET', GMAIL_API_BASE + '/messages?labelIds=DRAFT&maxResults=1').catch(()=>null)
    ]);
    const ub = document.getElementById('gmb-INBOX');
    if (ub) ub.textContent = (unreadData && unreadData.resultSizeEstimate) ? unreadData.resultSizeEstimate : '';
    const db = document.getElementById('gmb-DRAFT');
    if (db) db.textContent = (draftData && draftData.resultSizeEstimate) ? draftData.resultSizeEstimate : '';
  } catch(e) {}
}

// ---- Gmail Signature ----
let _gmailOfiSignature = '';     // plain-text version (for text/plain MIME part)
let _gmailOfiSignatureHtml = ''; // raw HTML version (for text/html MIME part + preview)
let _gmailOfiSignatureForAccount = ''; // email de la cuenta cuya firma está en caché

async function _gmailOfiLoadSignature(force) {
  try {
    const cuenta = (typeof gmailOfiCuentaConectadaParaEnvio === 'function'
      ? gmailOfiCuentaConectadaParaEnvio()
      : '') || '';
    if (!force && _gmailOfiSignatureHtml && _gmailOfiSignatureForAccount
      && cuenta && cuenta === _gmailOfiSignatureForAccount) {
      return;
    }
    // No bloquear el envío si la firma tarda: tope 6s.
    const data = await Promise.race([
      _gmailOfiApi('GET', 'https://gmail.googleapis.com/gmail/v1/users/me/settings/sendAs', null, { timeoutMs: 6000 }),
      new Promise(function(_, reject) {
        setTimeout(function() { reject(new Error('firma timeout')); }, 6000);
      })
    ]);
    const primary = (data.sendAs || []).find(s => s.isPrimary) || (data.sendAs || [])[0];
    if (primary && primary.signature) {
      _gmailOfiSignatureHtml = primary.signature; // keep full HTML (logo, colors, etc.)
      const div = document.createElement('div');
      div.innerHTML = primary.signature;
      _gmailOfiSignature = '\n-- \n' + (div.textContent || div.innerText || '').trim();
      _gmailOfiSignatureForAccount = String(primary.sendAsEmail || cuenta || '').trim().toLowerCase();
    } else {
      _gmailOfiSignature = '';
      _gmailOfiSignatureHtml = '';
      _gmailOfiSignatureForAccount = cuenta || '';
    }
  } catch(e) {
    if (!_gmailOfiSignatureHtml) {
      _gmailOfiSignature = '';
      _gmailOfiSignatureHtml = '';
      _gmailOfiSignatureForAccount = '';
    }
  }
}

// Convert plain text to simple HTML paragraphs for the html/mime part
function _gmailOfiTextToHtml(text) {
  return (text || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .split('\n').map(l => '<p style="margin:0 0 6px 0">' + (l || '&nbsp;') + '</p>').join('');
}

// ---- Email list rendering ----
function _renderGmailOfiList() {
  const listEl = document.getElementById('gmail-ofi-inbox-list');
  if (!listEl) return;
  if (!_gmailOfiMessages.length) {
    listEl.innerHTML = '<div class="gm-empty-state"><div class="gm-empty-ico">📭</div><div>No hay mensajes</div></div>';
    return;
  }
  listEl.innerHTML = _gmailOfiMessages.map(function(msg) {
    const headers = (msg.payload && msg.payload.headers) || [];
    const subject  = gmailGetHeader(headers, 'subject') || '(Sin asunto)';
    const date     = gmailGetHeader(headers, 'date') || '';
    const from     = gmailParseFrom(gmailGetHeader(headers, 'from'));
    const fromLabel = (from.name || from.email || 'Desconocido').slice(0, 28);
    const unread   = Array.isArray(msg.labelIds) && msg.labelIds.includes('UNREAD');
    const starred  = Array.isArray(msg.labelIds) && msg.labelIds.includes('STARRED');
    const hasAtt   = gmailMsgHasAttachments(msg);
    const snippet  = (msg.snippet || '').slice(0, 80);
    const active   = (_gmailOfiCurrentMsg && _gmailOfiCurrentMsg.id === msg.id) ? ' gm-row-active' : '';
    // Custom label chips
    const customIds = (msg.labelIds || []).filter(l => !GMAIL_OFI_SYS_LABELS.has(l));
    const labelsHtml = customIds.map(function(lid) {
      const lbl = _gmailOfiLabels.find(x => x.id === lid);
      if (!lbl) return '';
      const bg = (lbl.color && lbl.color.backgroundColor) ? lbl.color.backgroundColor : '#e0e0e0';
      const tx = (lbl.color && lbl.color.textColor) ? lbl.color.textColor : '#000';
      return '<span class="gm-row-label" style="background:' + escAttr(bg) + ';color:' + escAttr(tx) + '">' + escAttr(lbl.name) + '</span>';
    }).join('');
    return '<div class="gm-email-row' + (unread ? ' gm-unread' : '') + active + '" onclick="gmailOfiOpenMessage(\'' + escAttr(msg.id) + '\')">' +
      '<button class="gm-row-star" onclick="gmailOfiToggleStar(\'' + escAttr(msg.id) + '\',event)" title="' + (starred?'Quitar destacado':'Destacar') + '">' + (starred?'★':'☆') + '</button>' +
      '<div class="gm-row-from">' + escAttr(fromLabel) + '</div>' +
      '<div class="gm-row-body">' +
        '<span class="gm-row-subject">' + escAttr(subject.slice(0,55)) + '</span>' +
        (hasAtt ? '<span class="gm-row-att">📎</span>' : '') +
        (labelsHtml ? '<span class="gm-row-labels">' + labelsHtml + '</span>' : '') +
        (snippet ? '<span class="gm-row-snippet"> — ' + escAttr(snippet) + '</span>' : '') +
      '</div>' +
      '<div class="gm-row-date">' + escAttr(_gmailOfiShortDate(date)) + '</div>' +
      '</div>';
  }).join('');
}

// ---- Message view ----
function gmailOfiCloseMessage() {
  const mp = document.getElementById('gm-msg-pane');
  const lp = document.getElementById('gm-list-pane');
  if (mp) { mp.classList.remove('open'); mp.style.display = 'none'; }
  if (lp) lp.style.display = '';
  _gmailOfiCurrentMsg = null;
  const viewEl = document.getElementById('gmail-ofi-msg-view');
  if (viewEl) viewEl.innerHTML = '';
}

async function gmailOfiOpenMessage(id) {
  if (!_gmailOfiTokenValid()) { notif('⚠️ Reconecte su correo.', 'err'); return; }
  const mp = document.getElementById('gm-msg-pane');
  const lp = document.getElementById('gm-list-pane');
  const viewEl = document.getElementById('gmail-ofi-msg-view');
  if (viewEl) viewEl.innerHTML = '<div class="gm-loading-state"><div class="gm-spinner"></div><span>Cargando mensaje…</span></div>';
  if (mp) { mp.style.display = 'flex'; mp.classList.add('open'); }
  // On narrow screens, hide list
  if (lp && window.innerWidth < 860) lp.style.display = 'none';
  try {
    let msg = _gmailOfiMessages.find(m => m.id === id) || null;
    if (!msg || _gmailOfiMsgNeedsFullFetch(msg)) {
      msg = await _gmailOfiApi('GET', GMAIL_API_BASE + '/messages/' + id + '?format=full');
      const idx = _gmailOfiMessages.findIndex(function(m) { return m && m.id === id; });
      if (idx >= 0) _gmailOfiMessages[idx] = msg;
    }
    _gmailOfiCurrentMsg = msg;
    if (Array.isArray(msg.labelIds) && msg.labelIds.includes('UNREAD')) {
      _gmailOfiApi('POST', GMAIL_API_BASE + '/messages/' + id + '/modify', { removeLabelIds: ['UNREAD'] })
        .then(() => {
          if (msg.labelIds) msg.labelIds = msg.labelIds.filter(l => l !== 'UNREAD');
          _renderGmailOfiList();
          _gmailOfiUpdateBadges();
        }).catch(() => {});
    }
    _renderGmailOfiMsgView(msg);
    _renderGmailOfiList();
  } catch(e) {
    if (viewEl) viewEl.innerHTML = '<div class="gm-empty-state gm-err-state"><div class="gm-empty-ico">⚠️</div><div>' + escAttr(e.message) + '</div></div>';
  }
}

function _renderGmailOfiMsgView(msg) {
  const viewEl = document.getElementById('gmail-ofi-msg-view');
  if (!viewEl || !msg) return;
  const headers  = (msg.payload && msg.payload.headers) || [];
  const subject  = gmailGetHeader(headers, 'subject') || '(Sin asunto)';
  const from     = gmailGetHeader(headers, 'from') || '';
  const to       = gmailGetHeader(headers, 'to') || '';
  const date     = gmailGetHeader(headers, 'date') || '';
  const replyTo  = gmailGetHeader(headers, 'reply-to') || '';
  const msgId    = gmailGetHeader(headers, 'message-id') || '';
  const parts    = gmailExtractParts(msg.payload);
  // Body
  let bodyHtml = '';
  if (parts.textHtml || parts.textPlain) {
    bodyHtml = gmailMsgBodyHtmlForView(parts).replace('sec-split-email-body', 'gm-msg-body');
  }
  // Attachments
  let attsHtml = '';
  if (parts.attachments && parts.attachments.length) {
    attsHtml = '<div class="gm-msg-atts">' +
      parts.attachments.map(function(att) {
        const mime = (att.mimeType||'').toLowerCase();
        const ico  = mime.includes('pdf')?'📄':mime.includes('word')||(att.filename||'').match(/\.docx?$/i)?'📝':mime.includes('sheet')||mime.includes('excel')||(att.filename||'').match(/\.xlsx?$/i)?'📊':mime.startsWith('image/')?'🖼️':'📎';
        return '<button type="button" class="gmail-att-chip" onclick="gmailOfiViewAttachment(\'' + escAttr(msg.id) + '\',\'' + escAttr(att.attachmentId) + '\',\'' + escAttr(att.filename||'Adjunto') + '\',\'' + escAttr(att.mimeType||'application/octet-stream') + '\')" title="' + escAttr(att.filename||'Adjunto') + '">' +
          '<span class="att-ico">' + ico + '</span><span class="att-name">' + escAttr((att.filename||'Adjunto').slice(0,32)) + '</span></button>';
      }).join('') + '</div>';
  }
  // From email for reply
  const fromParsed = gmailParseFrom(from);
  const replyEmail = (replyTo ? gmailParseFrom(replyTo).email : '') || fromParsed.email || '';
  const replySubj  = subject.startsWith('Re:') ? subject : 'Re: ' + subject;
  const fwdSubj    = subject.startsWith('Fwd:') ? subject : 'Fwd: ' + subject;
  const fwdBody    = '\n\n--- Mensaje reenviado ---\nDe: ' + from + '\nFecha: ' + date + '\nPara: ' + to + '\nAsunto: ' + subject + '\n\n' + (parts.textPlain || '');

  const radicarBtn = _gmailOfiIsSecretaria()
    ? '<button type="button" class="gm-action-btn gm-radicar-btn" onclick="gmailOfiRadicarDesdeCorreo()">📋 Radicar desde este correo</button>'
    : '';

  // Responder PQRSD: permite a cualquier oficina vincular este correo como respuesta oficial
  const pqrsRelacionada = _gmailOfiCurrentMsg ? _gmailOfiCurrentMsg._pqrsVinculada || '' : '';
  const respPqrsBtn = '<button type="button" class="gm-action-btn" style="background:var(--bll);border:1px solid var(--bl);color:var(--bl)" onclick="gmailOfiVincularRespuestaPqrs()" title="Abrir modal para elegir PQRSD y registrar este correo como respuesta oficial">📨 Responder PQRSD</button>';
  const infPqrsBtn = !_gmailOfiIsSecretaria()
    ? '<button type="button" class="gm-action-btn" style="background:var(--sf2);border:1px solid var(--bd);color:var(--tx)" onclick="gmailOfiMarcarInformativaPqrs()" title="Marcar PQRSD como informativa y cerrar sin enviar correo al ciudadano">ℹ Informativa</button>'
    : '';
  const isUnread = Array.isArray(msg.labelIds) && msg.labelIds.includes('UNREAD');
  const unreadBtn = isUnread
    ? ''
    : '<button type="button" class="gm-action-btn" onclick="gmailOfiMarkUnread(\'' + escAttr(msg.id) + '\')" title="Marcar este mensaje como no leído">👁‍🗨 Marcar no leído</button>';

  viewEl.innerHTML =
    '<div class="gm-msg-header">' +
      '<h2 class="gm-msg-title">' + escAttr(subject) + '</h2>' +
      '<div class="gm-msg-sender">' +
        '<span class="gm-sender-avatar">' + escAttr((fromParsed.name||fromParsed.email||'?').charAt(0).toUpperCase()) + '</span>' +
        '<div class="gm-sender-info">' +
          '<div class="gm-sender-name">' + escAttr(fromParsed.name || fromParsed.email) + ' <span class="gm-sender-addr">&lt;' + escAttr(fromParsed.email) + '&gt;</span></div>' +
          '<div class="gm-sender-meta">Para: ' + escAttr(to) + ' · ' + escAttr(gmailFmtDate(date)) + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="gm-msg-actions">' +
        (replyEmail ? '<button type="button" class="gm-action-btn" onclick="gmailOfiReplyCurrent()">↩ Responder</button>' : '') +
        '<button type="button" class="gm-action-btn" onclick="gmailOfiForwardCurrent()">↪ Reenviar</button>' +
        unreadBtn +
        respPqrsBtn +
        infPqrsBtn +
        radicarBtn +
      '</div>' +
    '</div>' +
    attsHtml + bodyHtml;
}

async function gmailOfiMarkUnread(msgId) {
  msgId = String(msgId || (_gmailOfiCurrentMsg && _gmailOfiCurrentMsg.id) || '').trim();
  if (!msgId) return;
  if (!_gmailOfiTokenValid()) { notif('⚠️ Reconecte su correo.', 'err'); return; }
  try {
    await _gmailOfiApi('POST', GMAIL_API_BASE + '/messages/' + msgId + '/modify', { addLabelIds: ['UNREAD'] });
    const msg = _gmailOfiMessages.find(m => m.id === msgId) || _gmailOfiCurrentMsg;
    if (msg) {
      if (!Array.isArray(msg.labelIds)) msg.labelIds = [];
      if (!msg.labelIds.includes('UNREAD')) msg.labelIds.push('UNREAD');
    }
    _renderGmailOfiList();
    _gmailOfiUpdateBadges();
    if (_gmailOfiCurrentMsg && _gmailOfiCurrentMsg.id === msgId) _renderGmailOfiMsgView(_gmailOfiCurrentMsg);
    notif('Mensaje marcado como no leído', 'ok');
  } catch (e) {
    notif('No se pudo marcar como no leído: ' + e.message, 'err');
  }
}
window.gmailOfiMarkUnread = gmailOfiMarkUnread;

// ---- Star toggle ----
async function gmailOfiToggleStar(msgId, event) {
  if (event) { event.preventDefault(); event.stopPropagation(); }
  if (!_gmailOfiTokenValid()) { notif('⚠️ Reconecte su correo.', 'err'); return; }
  const msg = _gmailOfiMessages.find(m => m.id === msgId);
  if (!msg) return;
  const starred = Array.isArray(msg.labelIds) && msg.labelIds.includes('STARRED');
  try {
    if (starred) {
      await _gmailOfiApi('POST', GMAIL_API_BASE + '/messages/' + msgId + '/modify', { removeLabelIds: ['STARRED'] });
      msg.labelIds = (msg.labelIds||[]).filter(l => l !== 'STARRED');
    } else {
      await _gmailOfiApi('POST', GMAIL_API_BASE + '/messages/' + msgId + '/modify', { addLabelIds: ['STARRED'] });
      if (!msg.labelIds) msg.labelIds = [];
      msg.labelIds.push('STARRED');
    }
    _renderGmailOfiList();
  } catch(e) { notif('Error: ' + e.message, 'err'); }
}

// ---- Attachment viewer ----
async function gmailOfiViewAttachment(msgId, attachmentId, filename, mimeType) {
  if (!_gmailOfiTokenValid()) { notif('⚠️ Reconecte su correo para ver adjuntos.', 'err'); return; }
  notif('📄 Abriendo adjunto…', 'ok');
  try {
    const data = await _gmailOfiApi('GET', GMAIL_API_BASE + '/messages/' + msgId + '/attachments/' + attachmentId);
    const b64    = (data.data || '').replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - b64.length % 4) % 4);
    const binary = atob(padded);
    const bytes  = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const blob   = new Blob([bytes], { type: mimeType || 'application/octet-stream' });
    abrirVisorAdjunto(URL.createObjectURL(blob), filename);
    notif('', '');
  } catch(e) { notif('Error al abrir adjunto: ' + e.message, 'err'); }
}

// ---- Compose / Reply / Forward / Draft ----
function gmailOfiOpenCompose(opts) {
  const modal = document.getElementById('gm-compose-modal');
  if (!modal) return;
  if (!_gmailOfiTokenValid()) { notif('Conecte su correo para redactar.', 'err'); return; }
  window._gmailOfiComposeAttachments = [];
  gmailOfiRenderComposeAttachments();
  // Limpiar contexto de respuesta PQRSD: solo aplica cuando se abre vía gmailOfiAbrirComposeRespuestaPqrs.
  window._gmailOfiPqrsRespCtx = null;
  opts = opts || {};
  const f = (id, v) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.value = v || '';
    if (typeof sstEmailChipsRefresh === 'function') sstEmailChipsRefresh(el);
  };
  f('gm-compose-to',      opts.to || '');
  f('gm-compose-cc',      opts.cc || '');
  f('gm-compose-bcc',     opts.bcc || '');
  f('gm-compose-subject', opts.subject || '');
  // Body textarea: only user message / quoted text — NO plain-text signature (handled in MIME builder)
  f('gm-compose-body', opts.body || '');
  // HTML signature preview below textarea
  const sigPreview = document.getElementById('gm-sig-preview');
  if (sigPreview) {
    if (_gmailOfiSignatureHtml) {
      sigPreview.innerHTML = '<div class="gm-sig-divider">--</div>' + _gmailOfiSignatureHtml;
      sigPreview.style.display = 'block';
    } else {
      sigPreview.style.display = 'none';
    }
  }
  const title = document.getElementById('gm-compose-title');
  if (title) title.textContent = opts.title || 'Nuevo mensaje';
  modal.dataset.inReplyTo = opts.inReplyTo || '';
  modal.style.display = 'flex';
  if (typeof sstInitEmailChipsIn === 'function') sstInitEmailChipsIn(modal);
  const toEl = document.getElementById('gm-compose-to');
  const bodyEl = document.getElementById('gm-compose-body');
  if (toEl && !toEl.value) {
    const edit = toEl.closest && toEl.closest('.email-chips') && toEl.closest('.email-chips')._sstChips && toEl.closest('.email-chips')._sstChips.edit;
    if (edit) edit.focus(); else toEl.focus();
  } else if (bodyEl) bodyEl.focus();
}

function gmailOfiReplyCurrent() {
  const msg = _gmailOfiCurrentMsg;
  if (!msg) return;
  const headers = (msg.payload && msg.payload.headers) || [];
  const h = n => (headers.find(x => x.name.toLowerCase() === n.toLowerCase()) || {}).value || '';
  const from = h('From'), replyTo = h('Reply-To'), subject = h('Subject'), msgId = h('Message-Id');
  const fromParsed = gmailParseFrom(from);
  const replyEmail = (replyTo ? gmailParseFrom(replyTo).email : '') || fromParsed.email || '';
  const replySubj  = subject.startsWith('Re:') ? subject : 'Re: ' + subject;
  gmailOfiOpenCompose({ to: replyEmail, subject: replySubj, inReplyTo: msgId, title: 'Responder' });
}

function gmailOfiForwardCurrent() {
  const msg = _gmailOfiCurrentMsg;
  if (!msg) return;
  const headers = (msg.payload && msg.payload.headers) || [];
  const h = n => (headers.find(x => x.name.toLowerCase() === n.toLowerCase()) || {}).value || '';
  const from = h('From'), date = h('Date'), to = h('To'), subject = h('Subject');
  const fwdSubj = subject.startsWith('Fwd:') ? subject : 'Fwd: ' + subject;
  const parts   = gmailExtractParts(msg.payload || {});
  const fwdBody = '\n\n--- Mensaje reenviado ---\nDe: ' + from + '\nFecha: ' + date + '\nPara: ' + to + '\nAsunto: ' + subject + '\n\n' + (parts.textPlain || '');
  gmailOfiOpenCompose({ subject: fwdSubj, body: fwdBody, title: 'Reenviar' });
}

function gmailOfiDiscardDraft() {
  const modal = document.getElementById('gm-compose-modal');
  if (modal) modal.style.display = 'none';
  window._gmailOfiPqrsRespCtx = null;
  window._gmailOfiComposeAttachments = [];
  gmailOfiRenderComposeAttachments();
}
function gmailOfiAddComposeAttachment() {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.multiple = true;
  inp.accept = '*/*';
  inp.onchange = function() {
    window._gmailOfiComposeAttachments = window._gmailOfiComposeAttachments || [];
    Array.from(inp.files || []).forEach(function(f) { window._gmailOfiComposeAttachments.push(f); });
    gmailOfiRenderComposeAttachments();
  };
  inp.click();
}
function gmailOfiRenderComposeAttachments() {
  const box = document.getElementById('gm-compose-att-list');
  if (!box) return;
  const files = window._gmailOfiComposeAttachments || [];
  if (!files.length) { box.innerHTML = ''; return; }
  box.innerHTML = files.map(function(f, i) {
    return '<div class="fx" style="gap:6px;align-items:center;margin-top:4px;font-size:12px;padding:4px 6px;background:var(--sf2);border-radius:var(--r)">' +
      '📎 <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + escAttr(f.name) + '</span>' +
      '<button type="button" class="btn bsm bd2" onclick="gmailOfiRemoveComposeAttachment(' + i + ')">✕</button></div>';
  }).join('');
}
function gmailOfiRemoveComposeAttachment(idx) {
  window._gmailOfiComposeAttachments = (window._gmailOfiComposeAttachments || []).filter(function(_, i) { return i !== idx; });
  gmailOfiRenderComposeAttachments();
}
function _gmailOfiFileToBase64(file) {
  return new Promise(function(resolve, reject) {
    const reader = new FileReader();
    reader.onload = function() {
      const res = reader.result || '';
      const b64 = String(res).split(',')[1] || '';
      resolve(b64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
async function _gmailOfiBuildMimeWithAttachments(to, cc, subject, userText, inReplyTo, files, bcc) {
  files = files || [];
  if (!files.length) return _gmailOfiBuildMime(to, cc, subject, userText, inReplyTo, bcc);
  const altBoundary = 'sst_alt_' + Date.now();
  const mixBoundary = 'sst_mix_' + Date.now();
  const subjectEnc = '=?UTF-8?B?' + btoa(unescape(encodeURIComponent(subject))) + '?=';
  const plainBody = (userText || '') + (_gmailOfiSignature || '');
  const userHtml = '<div style="font-family:Arial,sans-serif;font-size:14px">' + _gmailOfiTextToHtml(userText || '') + '</div>';
  const sigHtml = _gmailOfiSignatureHtml
    ? '<div><br><div style="border-top:1px solid #e0e0e0;padding-top:8px">' + _gmailOfiSignatureHtml + '</div></div>'
    : '';
  const htmlB64 = _gmailMimeFoldBase64(_gmailUtf8StringToBase64(userHtml + sigHtml));
  const altPart = [
    '--' + altBoundary,
    'Content-Type: text/plain; charset=utf-8',
    '',
    plainBody,
    '',
    '--' + altBoundary,
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    htmlB64,
    '',
    '--' + altBoundary + '--'
  ].join('\r\n');
  const attParts = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const b64 = await _gmailOfiFileToBase64(f);
    const fnameEnc = '=?UTF-8?B?' + btoa(unescape(encodeURIComponent(f.name || 'adjunto'))) + '?=';
    attParts.push(
      '--' + mixBoundary,
      'Content-Type: ' + (f.type || 'application/octet-stream') + '; name="' + fnameEnc + '"',
      'Content-Disposition: attachment; filename="' + fnameEnc + '"',
      'Content-Transfer-Encoding: base64',
      '',
      _gmailMimeFoldBase64(b64.replace(/\s/g, ''))
    );
  }
  const lines = [
    'To: ' + to,
    cc ? 'Cc: ' + cc : null,
    bcc ? 'Bcc: ' + bcc : null,
    'Subject: ' + subjectEnc,
    inReplyTo ? 'In-Reply-To: ' + inReplyTo : null,
    inReplyTo ? 'References: ' + inReplyTo : null,
    'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary="' + mixBoundary + '"',
    '',
    '--' + mixBoundary,
    'Content-Type: multipart/alternative; boundary="' + altBoundary + '"',
    '',
    altPart,
    ''
  ].concat(attParts).concat(['--' + mixBoundary + '--']).filter(function(l) { return l !== null; });
  return _gmailOfiMimeToRawB64(lines.join('\r\n'));
}

function _gmailOfiBuildMime(to, cc, subject, userText, inReplyTo, bcc) {
  const boundary = 'sst_ofi_' + Date.now();
  const subjectEnc = '=?UTF-8?B?' + btoa(unescape(encodeURIComponent(subject))) + '?=';

  // Plain-text part: user message + stripped signature
  const plainBody = (userText || '') + (_gmailOfiSignature || '');

  // HTML part: user text converted to paragraphs + full HTML signature with logo
  const userHtml = '<div style="font-family:Arial,sans-serif;font-size:14px">' + _gmailOfiTextToHtml(userText || '') + '</div>';
  const sigHtml = _gmailOfiSignatureHtml
    ? '<div><br><div style="border-top:1px solid #e0e0e0;padding-top:8px">' + _gmailOfiSignatureHtml + '</div></div>'
    : '';
  const htmlBody = userHtml + sigHtml;
  const htmlB64 = _gmailMimeFoldBase64(_gmailUtf8StringToBase64(htmlBody));

  const lines = [
    'To: ' + to,
    cc ? 'Cc: ' + cc : null,
    bcc ? 'Bcc: ' + bcc : null,
    'Subject: ' + subjectEnc,
    inReplyTo ? 'In-Reply-To: ' + inReplyTo : null,
    inReplyTo ? 'References: ' + inReplyTo : null,
    'MIME-Version: 1.0',
    'Content-Type: multipart/alternative; boundary="' + boundary + '"',
    '',
    '--' + boundary,
    'Content-Type: text/plain; charset=utf-8',
    '',
    plainBody,
    '',
    '--' + boundary,
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    htmlB64,
    '',
    '--' + boundary + '--'
  ].filter(l => l !== null).join('\r\n');
  return _gmailOfiMimeToRawB64(lines);
}

// Construye un MIME cuyo cuerpo YA es HTML (no lo re-escapa como texto de usuario).
// Se usa para las notificaciones automáticas al ciudadano (radicación/respuesta PQRSD).
function _gmailOfiAppendSignatureHtml(htmlBody){
  const body=String(htmlBody||'');
  if(typeof _gmailOfiSignatureHtml==='undefined'||!_gmailOfiSignatureHtml)return body;
  return body+'<div><br><div style="border-top:1px solid #e0e0e0;padding-top:8px">'+_gmailOfiSignatureHtml+'</div></div>';
}
/** Base64url del MIME. Evita encodeURIComponent sobre PDFs grandes (rompe / lanza URIError).
 *  CHUNK debe ser múltiplo de 3: si no, btoa deja '=' intermedios y Gmail rechaza el raw. */
function _gmailOfiMimeToRawB64(mimeStr) {
  const s = String(mimeStr || '');
  // Ruta rápida: TextEncoder + btoa por bloques (evita congelar 1–5 min con PDFs).
  try {
    if (typeof TextEncoder !== 'undefined') {
      const bytes = new TextEncoder().encode(s);
      const CHUNK = 0x6000;
      let b64 = '';
      for (let i = 0; i < bytes.length; i += CHUNK) {
        const slice = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
        let bin = '';
        for (let k = 0; k < slice.length; k++) bin += String.fromCharCode(slice[k]);
        b64 += btoa(bin);
      }
      return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
  } catch (errFast) { console.warn('_gmailOfiMimeToRawB64 fast:', errFast); }
  const CHUNK = 0x6000;
  let b64 = '';
  for (let j = 0; j < s.length; j += CHUNK) {
    const slice = s.slice(j, j + CHUNK);
    let bin = '';
    for (let k = 0; k < slice.length; k++) bin += String.fromCharCode(slice.charCodeAt(k) & 0xff);
    b64 += btoa(bin);
  }
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function _gmailOfiBuildHtmlMime(to, subject, htmlBody) {
  const boundary = 'sst_ofihtml_' + Date.now();
  const subjectEnc = '=?UTF-8?B?' + btoa(unescape(encodeURIComponent(subject))) + '?=';
  const htmlFull=_gmailOfiAppendSignatureHtml(htmlBody);
  const htmlB64 = _gmailMimeFoldBase64(_gmailUtf8StringToBase64(htmlFull || ''));
  const plainAlt = String(htmlFull || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 800);
  const lines = [
    'To: ' + to,
    'Subject: ' + subjectEnc,
    'MIME-Version: 1.0',
    'Content-Type: multipart/alternative; boundary="' + boundary + '"',
    '',
    '--' + boundary,
    'Content-Type: text/plain; charset=utf-8',
    '',
    plainAlt,
    '',
    '--' + boundary,
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    htmlB64,
    '',
    '--' + boundary + '--'
  ].join('\r\n');
  return _gmailOfiMimeToRawB64(lines);
}

// Alias used by core.js workflow — sends a plain HTML email using the office token
async function gmailOfiSendMessage(to, subject, htmlBody, opts) {
  opts = opts || {};
  try { await _gmailOfiLoadSignature(false); } catch (eSig) { console.warn('gmailOfiSendMessage signature:', eSig); }
  // Si hay Cc/Bcc, reutilizar el builder con adjuntos vacíos (soporta esos headers)
  if ((opts.cc || opts.bcc) && typeof _gmailOfiBuildHtmlMimeWithAttachments === 'function') {
    const mimeCc = await _gmailOfiBuildHtmlMimeWithAttachments(to, subject, htmlBody, [], opts.cc || '', opts.bcc || '');
    return _gmailOfiApi('POST', GMAIL_API_BASE + '/messages/send', { raw: mimeCc }, { timeoutMs: 60000 });
  }
  const mime = _gmailOfiBuildHtmlMime(to, subject, htmlBody);
  return _gmailOfiApi('POST', GMAIL_API_BASE + '/messages/send', { raw: mime }, { timeoutMs: 60000 });
}

/** MIME HTML institucional con adjuntos reales (oficio / anexos de notificación PQRSD). */
async function _gmailOfiBuildHtmlMimeWithAttachments(to, subject, htmlBody, files, cc, bcc) {
  files = files || [];
  // Sin adjuntos pero con Cc/Bcc: construir MIME con esos headers (no degradar a MIME simple)
  if (!files.length && !(cc || bcc)) return _gmailOfiBuildHtmlMime(to, subject, htmlBody);
  const altBoundary = 'sst_ofihtml_alt_' + Date.now();
  const mixBoundary = 'sst_ofihtml_mix_' + Date.now();
  const subjectEnc = '=?UTF-8?B?' + btoa(unescape(encodeURIComponent(subject || ''))) + '?=';
  const htmlFull=_gmailOfiAppendSignatureHtml(htmlBody);
  const htmlB64 = _gmailMimeFoldBase64(_gmailUtf8StringToBase64(htmlFull || ''));
  const plainAlt = String(htmlFull || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 800);
  const altPart = [
    '--' + altBoundary,
    'Content-Type: text/plain; charset=utf-8',
    '',
    plainAlt,
    '',
    '--' + altBoundary,
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    htmlB64,
    '',
    '--' + altBoundary + '--'
  ].join('\r\n');
  const attParts = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    if (!f) continue;
    const b64 = await _gmailOfiFileToBase64(f);
    const fnameEnc = '=?UTF-8?B?' + btoa(unescape(encodeURIComponent(f.name || 'adjunto'))) + '?=';
    attParts.push(
      '--' + mixBoundary,
      'Content-Type: ' + (f.type || 'application/octet-stream') + '; name="' + fnameEnc + '"',
      'Content-Disposition: attachment; filename="' + fnameEnc + '"',
      'Content-Transfer-Encoding: base64',
      '',
      _gmailMimeFoldBase64(b64.replace(/\s/g, ''))
    );
  }
  const lines = [
    'To: ' + to,
    cc ? 'Cc: ' + cc : null,
    bcc ? 'Bcc: ' + bcc : null,
    'Subject: ' + subjectEnc,
    'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary="' + mixBoundary + '"',
    '',
    '--' + mixBoundary,
    'Content-Type: multipart/alternative; boundary="' + altBoundary + '"',
    '',
    altPart,
    ''
  ].concat(attParts).concat(['--' + mixBoundary + '--']).filter(function(l) { return l !== null; });
  return _gmailOfiMimeToRawB64(lines.join('\r\n'));
}

/** Envía HTML desde el Gmail de oficina con adjuntos (File/Blob). opts: {cc,bcc} */
async function gmailOfiSendHtmlWithAttachments(to, subject, htmlBody, files, opts) {
  opts = opts || {};
  // Usar firma en caché; no forzar recarga en cada envío (eso sumaba varios segundos o colgaba).
  try { await _gmailOfiLoadSignature(false); } catch (eSig) { console.warn('gmailOfiSendHtmlWithAttachments signature:', eSig); }
  const list = Array.isArray(files) ? files.filter(Boolean) : [];
  if (!list.length) {
    return gmailOfiSendMessage(to, subject, htmlBody, opts);
  }
  const mime = await _gmailOfiBuildHtmlMimeWithAttachments(
    to, subject, htmlBody, list, opts.cc || '', opts.bcc || ''
  );
  const mimeBytes = typeof _gmailRawB64urlToBytes === 'function' ? _gmailRawB64urlToBytes(mime) : null;
  if (mime.length * 3 / 4 >= GMAIL_PQRS_UPLOAD_SEND_MIN_BYTES && mimeBytes) return _gmailOfiSendMimeUpload(mimeBytes);
  try {
    return await _gmailOfiApi('POST', GMAIL_API_BASE + '/messages/send', { raw: mime }, { timeoutMs: 60000 });
  } catch (errSend) {
    const msg = String(errSend && errSend.message || errSend || '');
    if (mimeBytes && /invalid value|message\.raw|413|400/i.test(msg))
      return _gmailOfiSendMimeUpload(mimeBytes);
    throw errSend;
  }
}

/** Correo pesado (anexos del correo origen): el JSON de messages/send no lo acepta; endpoint de carga hasta 35 MB. */
async function _gmailOfiSendMimeUpload(mimeBytes) {
  let token = _gmailOfiIsSecretaria()
    ? (sessionStorage.getItem(GMAIL_TOKEN_KEY) || '')
    : gmailOfiGetToken();
  if (!token && !_gmailOfiIsSecretaria() && typeof _driveGetBestToken === 'function') token = _driveGetBestToken() || '';
  if (!token) { notif('⚠️ Reconecte su correo para continuar.', 'err'); throw new Error('Sin token.'); }
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(function() { try { ctrl.abort(); } catch (eA) {} }, 180000) : null;
  try {
    const res = await fetch('https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=media', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'message/rfc822' },
      body: new Blob([mimeBytes], { type: 'message/rfc822' }),
      signal: ctrl ? ctrl.signal : undefined
    });
    if (!res.ok) {
      const txt = await res.text().catch(function() { return ''; });
      throw new Error('API ' + res.status + ': ' + txt.slice(0, 200));
    }
    return res.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function gmailOfiSendCompose() {
  if (!_gmailOfiTokenValid()) { notif('⚠️ Reconecte su correo.', 'err'); return; }
  const modal = document.getElementById('gm-compose-modal');
  const g = id => (document.getElementById(id)||{}).value||'';
  const to = g('gm-compose-to'), cc = g('gm-compose-cc'), bcc = g('gm-compose-bcc'),
        subject = g('gm-compose-subject'), body = g('gm-compose-body'),
        inReplyTo = (modal&&modal.dataset.inReplyTo)||'';
  if (!to.trim()) { notif('Ingrese el destinatario.', 'err'); return; }
  if (!body.trim()) { notif('El mensaje está vacío.', 'err'); return; }
  const sendBtn = document.querySelector('#gm-compose-modal .gm-compose-send');
  if (sendBtn) { sendBtn.textContent = '⏳ Enviando…'; sendBtn.disabled = true; }
  try {
    const files = window._gmailOfiComposeAttachments || [];
    const raw = files.length
      ? await _gmailOfiBuildMimeWithAttachments(to, cc, subject, body, inReplyTo, files, bcc)
      : _gmailOfiBuildMime(to, cc, subject, body, inReplyTo, bcc);
    await _gmailOfiApi('POST', GMAIL_API_BASE + '/messages/send', { raw: raw });
    // Capturar el contexto de respuesta PQRSD antes de descartar (discardDraft lo limpia).
    const pqrsCtx = window._gmailOfiPqrsRespCtx;
    notif('✅ Mensaje enviado.', 'ok');
    gmailOfiDiscardDraft();
    if (_gmailOfiActiveFolder === 'SENT') gmailOfiFolder('SENT');
    if (pqrsCtx && pqrsCtx.expId) {
      try { _gmailOfiFinalizarRespuestaPqrsDesdeCompose(pqrsCtx, { subject: subject, body: body, to: to }); }
      catch (err) { console.warn('finalizar PQRSD tras compose:', err); }
    }
  } catch(e) {
    notif('Error al enviar: ' + e.message, 'err');
    if (sendBtn) { sendBtn.textContent = '📤 Enviar'; sendBtn.disabled = false; }
  }
}

// Cierra y persiste la PQRSD tras enviar respuesta por correo (compose inline o bandeja).
async function _gmailOfiFinalizarRespuestaPqrsDesdeCompose(ctx, mail) {
  const e = (typeof exps !== 'undefined' ? exps : []).find(x => String(x._exp || '').trim() === String(ctx.expId || '').trim());
  if (!e) return;
  const yaCerrada = typeof pqrsEstaCerrada === 'function' && pqrsEstaCerrada(e);
  const fecha = ctx.fechaResp || (typeof hoy === 'function' ? hoy() : new Date().toISOString().slice(0, 10));
  const cuerpo = String((mail && mail.body) || '').trim();
  const tipo = ctx.tipo || (typeof PQRS_WF_TIPO !== 'undefined' ? PQRS_WF_TIPO.MENSAJE : 'mensaje');
  const oficio = ctx.oficio || '';
  const paraRaw = String(ctx.ciudEmail || (mail && mail.to) || '').trim();
  const para = paraRaw.split(/[,;]+/).map(function(s){ return s.trim().toLowerCase(); }).filter(function(s){ return s && s.indexOf('@') > 0; }).join(', ') || paraRaw;
  const canalCorreo = typeof PQRS_WF_CANAL !== 'undefined' ? PQRS_WF_CANAL.CORREO : 'correo';
  const cerradoPor = typeof responsableActivo !== 'undefined' ? responsableActivo : '';
  const documentos = [];
  const adjFiles = ctx.attachments || [];
  const expId = e._exp || ctx.expId || '';
  const nombreCarpeta = e._qd_nombre || e._pn_nombre || e._pj_empresa || expId;
  const fechaExp = e._fecha || e._fecha_solicitud || '';

  if (!yaCerrada && adjFiles.length && typeof driveUploadInstitutional === 'function') {
    for (let i = 0; i < adjFiles.length; i++) {
      const file = adjFiles[i];
      if (!file) continue;
      try {
        const driveName = (typeof pqrsBuildDriveFilename === 'function')
          ? pqrsBuildDriveFilename(i === 0 ? 'RSP' : 'ANX', expId, { origName: file.name, n: i })
          : file.name;
        const res = await driveUploadInstitutional(
          file, driveName, file.type || 'application/octet-stream',
          'respuesta_aprobada', expId, nombreCarpeta, fechaExp,
          { expediente: e, uploadTarget: 'respuesta' }
        );
        documentos.push({
          nombre: driveName, driveLink: res.driveLink, previewLink: res.previewLink || '',
          fileId: res.fileId || '', tipo: 'archivo', mime: file.type || ''
        });
      } catch (err) {
        console.warn('Adjunto respuesta PQRSD:', file.name, err);
      }
    }
  }

  if (!yaCerrada && typeof _pqrsSubirSoporteRespuesta === 'function') {
    try {
      const soporteRes = await _pqrsSubirSoporteRespuesta(e, { fechaResp: fecha, cuerpo, documentos, cerradoPor: cerradoPor });
      if (soporteRes && soporteRes.driveLink) {
        const yaTiene = documentos.some(d => d && d.tipo === 'soporte_respuesta');
        if (!yaTiene) {
          documentos.push({
            nombre: 'Soporte de respuesta', driveLink: soporteRes.driveLink,
            previewLink: soporteRes.previewLink || '', fileId: soporteRes.fileId || '', tipo: 'soporte_respuesta'
          });
        }
      }
    } catch (err) { console.warn('Soporte respuesta compose:', err); }
  }

  if (!yaCerrada && typeof setPqrsWorkflow === 'function') {
    setPqrsWorkflow(e, {
      fase: typeof PQRS_WF !== 'undefined' ? PQRS_WF.CERRADA : 'cerrada_atendida',
      tipo: tipo,
      canal: canalCorreo,
      cuerpo: cuerpo || '',
      oficio: oficio,
      fecha_respuesta: fecha,
      documentos: documentos,
      cerrado_por: cerradoPor,
      cerrado_en: new Date().toISOString()
    });
  }
  if (!yaCerrada && typeof registrarPqrsRespuestaCore === 'function') {
    registrarPqrsRespuestaCore(e, {
      fechaResp: fecha, oficioExt: oficio, medioResp: canalCorreo, cuerpo: cuerpo,
      tipo: tipo, canal: canalCorreo, notaInterna: ctx.notaInterna, esNotaPublica: false,
      adj: { links: [], files: [] }, archivos: documentos
    });
    if (documentos.length) {
      e._pqrs_respuesta_soportes = documentos.map(function(a, i) {
        return {
          label: a.nombre || ('Respuesta ' + (i + 1)),
          url: a.driveLink || a.previewLink || '',
          preview: a.previewLink || a.driveLink || '',
          mime: a.mime || ''
        };
      });
      if (!e._pqrs_respuesta_link && documentos[0]) {
        e._pqrs_respuesta_link = documentos[0].driveLink || documentos[0].previewLink || '';
      }
    }
  } else if (!yaCerrada) {
    e._pqrs_estado_oficina = 'cerrado';
    e._estado = 'Atendido';
    e._fecha_res = fecha;
    e._pqrs_respuesta_fecha = fecha;
    e._pqrs_respuesta_medio = 'electronica';
    if (cuerpo) e._pqrs_respuesta_nota = cuerpo;
    if (documentos.length) {
      e._pqrs_respuesta_soportes = documentos.map(function(a, i) {
        return {
          label: a.nombre || ('Respuesta ' + (i + 1)),
          url: a.driveLink || a.previewLink || '',
          preview: a.previewLink || a.driveLink || '',
          mime: a.mime || ''
        };
      });
    }
  }
  if (ctx.notaInterna) e._pqrs_notas_internas = ctx.notaInterna;
  if (oficio) e._pqrs_respuesta_oficio = oficio;
  if (typeof registrarNotificacionCiudadanoPqrs === 'function') {
    registrarNotificacionCiudadanoPqrs(e, {
      tipo: 'respuesta', medio: 'correo', enviado: true, a: para,
      por: typeof responsableActivo !== 'undefined' ? responsableActivo : '',
      histTipo: 'notificacion_correo',
      histNota: 'Respuesta enviada por correo a ' + (para || 'ciudadano')
    });
  } else {
    if (!Array.isArray(e._pqrs_historial)) e._pqrs_historial = [];
    e._pqrs_historial.push({ ts: Date.now(), tipo: 'notificacion_correo', fecha: fecha, nota: 'Respuesta enviada por correo a ' + (para || 'ciudadano'), oficina: e._pqrs_oficina || '' });
  }
  if (typeof persistExpedienteGranular === 'function') persistExpedienteGranular(e);
  if (typeof renderPqrsOficinaInbox === 'function') renderPqrsOficinaInbox();
  if (typeof renderSecretariaPqrs === 'function') renderSecretariaPqrs();
  if (typeof refreshPqrsDetalleViews === 'function') refreshPqrsDetalleViews(e._exp);
  notif('✅ PQRSD ' + e._exp + ' registrada como respondida por correo', 'ok');
}

async function gmailOfiSaveDraft() {
  if (!_gmailOfiTokenValid()) { notif('⚠️ Reconecte su correo.', 'err'); return; }
  const g = id => (document.getElementById(id)||{}).value||'';
  const to = g('gm-compose-to'), subject = g('gm-compose-subject'), body = g('gm-compose-body');
  if (!body.trim()) { notif('El borrador está vacío.', 'err'); return; }
  try {
    const raw = _gmailOfiBuildMime(to||'(sin destinatario)', '', subject, body, '');
    await _gmailOfiApi('POST', GMAIL_API_BASE + '/drafts', { message: { raw } });
    notif('💾 Borrador guardado.', 'ok');
    gmailOfiDiscardDraft();
    setTimeout(_gmailOfiUpdateBadges, 600);
  } catch(e) { notif('Error al guardar borrador: ' + e.message, 'err'); }
}

// Extrae el número de radicado del asunto, ej. "PQRSD #707" o "[PQRSD #707]" → "707".
function _gmailExtractRadicadoFromSubject(subject) {
  if (!subject) return '';
  const s = String(subject);
  const patterns = [
    /\[?\s*PQRSD\s*[#N°ºo:.\-\s]*\s*([A-Za-z0-9\-]+)\s*\]?/i,
    /PQRSD\s*[#N°ºo:.\-\s]*\s*([A-Za-z0-9\-]+)/i,
    /radicado\s*[#N°ºo:.\-\s]*\s*([A-Za-z0-9\-]+)/i
  ];
  for (var i = 0; i < patterns.length; i++) {
    const m = s.match(patterns[i]);
    if (m && m[1]) return String(m[1]).replace(/\]$/, '').trim();
  }
  return '';
}

// Busca un expediente PQRSD abierto cuyo radicado coincide con el token del asunto.
function _gmailFindPqrsByRadicado(token) {
  const norm = function(s){ return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); };
  const t = norm(token);
  if (!t) return null;
  const list = _gmailPqrsRespCandidatas();
  let hit = list.find(function(e){ return norm(e._exp) === t; });
  if (hit) return hit;
  hit = list.find(function(e){ var n = norm(e._exp); return n && (n.endsWith(t) || t.endsWith(n)); });
  return hit || null;
}

// PQRSD abiertas elegibles para vincular como respuesta (solo radicadas por Secretaría, no trámites).
function _gmailPqrsRespCandidatas() {
  const depto = typeof deptoActivo !== 'undefined' ? deptoActivo : '';
  return (typeof exps !== 'undefined' ? exps : []).filter(function(e) {
    if (!e || typeof esPqrsSecretaria !== 'function' || !esPqrsSecretaria(e)) return false;
    if (typeof pqrsEstaCerrada === 'function' && pqrsEstaCerrada(e)) return false;
    if (e._pqrs_oficina && e._pqrs_oficina !== depto &&
        !(typeof esNcaDeguv === 'function' && esNcaDeguv() && e._pqrs_oficina === 'guaviare') &&
        !(typeof esCargoVital === 'function' && esCargoVital())) return false;
    return true;
  });
}

function gmailFiltrarPqrsRespSug(inp) {
  const q = (inp && inp.value || '').trim().toLowerCase();
  const box = document.getElementById('gmail-resp-pqrs-sug');
  if (!box) return;
  // Solo buscar cuando el usuario escribe (no al abrir/focus). Números: 1+ dígito; texto: 2+ chars.
  const minLen = /^\d+$/.test(q) ? 1 : 2;
  if (q.length < minLen) {
    box.style.display = 'none';
    box.innerHTML = '';
    return;
  }
  const list = _gmailPqrsRespCandidatas().filter(function(e) {
    const num = String(e._exp || '').toLowerCase();
    const asunto = String(e.f_f1 || e._pqrs_detalle || '').toLowerCase();
    const nom = (typeof getNom === 'function' ? getNom(e) : '').toLowerCase();
    return num.includes(q) || asunto.includes(q) || nom.includes(q);
  }).slice(0, 10);
  window._gmailPqrsRespSugList = list;
  if (!list.length) {
    box.style.display = 'block';
    box.innerHTML = '<div style="padding:10px;font-size:12px;color:var(--tx3)">Sin coincidencias. Pruebe con el número o parte del asunto.</div>';
    return;
  }
  box.style.display = 'block';
  box.innerHTML = list.map(function(ex, i) {
    const asunto = ex.f_f1 || ex._pqrs_detalle || '—';
    return '<button type="button" style="display:block;width:100%;text-align:left;padding:8px 10px;border:0;border-bottom:1px solid var(--bd);background:var(--sf);cursor:pointer;font-size:12px;font-family:\'DM Sans\',sans-serif" onmousedown="event.preventDefault();gmailPickPqrsRespSug(' + i + ')">' +
      '<strong style="font-family:\'DM Mono\',monospace">' + escAttr(ex._exp) + '</strong> — ' + escAttr(asunto.slice(0, 70)) + '</button>';
  }).join('');
}

function gmailTogglePqrsRespSearch(show) {
  const wrap = document.getElementById('gmail-resp-pqrs-search-wrap');
  const toggle = document.getElementById('gmail-resp-pqrs-toggle-search');
  const search = document.getElementById('gmail-resp-pqrs-search');
  const sug = document.getElementById('gmail-resp-pqrs-sug');
  if (!wrap) return;
  const abrir = show === undefined ? wrap.style.display === 'none' : !!show;
  wrap.style.display = abrir ? '' : 'none';
  if (toggle) toggle.style.display = abrir ? 'none' : '';
  if (sug && !abrir) { sug.style.display = 'none'; sug.innerHTML = ''; }
  if (search) {
    if (abrir) { search.value = ''; setTimeout(function(){ search.focus(); }, 60); }
    else search.value = '';
  }
}

function gmailSetPqrsRespSel(e, opts) {
  opts = opts || {};
  const hid = document.getElementById('gmail-resp-pqrs-hid');
  const chip = document.getElementById('gmail-resp-pqrs-chip');
  const sug = document.getElementById('gmail-resp-pqrs-sug');
  if (hid) hid.value = e ? String(e._exp || '').trim() : '';
  if (chip) {
    if (e) {
      const asunto = e.f_f1 || e._pqrs_detalle || '—';
      const det = opts.detectada ? ' <span style="font-weight:400;font-size:11px;color:var(--tx2)">— detectada del asunto</span>' : '';
      chip.style.display = '';
      chip.innerHTML =
        '<div style="padding:10px 12px;background:var(--bll);border:1px solid var(--bl);border-radius:var(--r)">' +
        '<div style="font-weight:600;color:var(--bl);font-size:13px">📌 PQRSD #' + escAttr(e._exp) + det + '</div>' +
        '<div style="font-size:12px;color:var(--tx2);margin-top:2px">' + escAttr(asunto.slice(0, 90)) + '</div>' +
        '</div>';
      gmailTogglePqrsRespSearch(false);
    } else {
      chip.style.display = 'none';
      chip.innerHTML = '';
    }
  }
  if (sug) { sug.style.display = 'none'; sug.innerHTML = ''; }
  if (e && !opts.keepEmail) {
    const emailInp = document.getElementById('gmail-resp-pqrs-email');
    const ciud = (e._qd_correo || e._pn_correo || '').trim();
    if (emailInp && ciud) emailInp.value = ciud;
  }
}

function gmailPickPqrsRespSug(idx) {
  const ex = (window._gmailPqrsRespSugList || [])[idx];
  if (!ex) return;
  gmailSetPqrsRespSel(ex);
  const tit = document.getElementById('task-modal-title');
  if (tit) tit.textContent = 'Registrar respuesta por correo · ' + ex._exp;
  if (window._taskModalCtx) window._taskModalCtx.expId = ex._exp;
}

function gmailClearPqrsRespSel() {
  gmailSetPqrsRespSel(null);
  gmailTogglePqrsRespSearch(true);
}

async function gmailOfiVincularRespuestaPqrs() {
  const msg = _gmailOfiCurrentMsg;
  if (!msg) { notif('Seleccione un correo de la bandeja', 'err'); return; }
  const detectada = await _gmailFindPqrsForCurrentMsgAsync(msg);
  // Los responsables NUNCA responden directo al ciudadano desde su correo:
  // se enruta al flujo de entrega para revisión del encargado/NCA (igual que
  // el botón "entregar actividad" del menú de Actividades).
  if (typeof esModoResponsable === 'function' && esModoResponsable()) {
    return _gmailResponsableEntregarPqrsDesdeCorreo(detectada, false);
  }
  if (typeof openPqrsRespuestaModal === 'function') {
    openPqrsRespuestaModal(detectada ? detectada._exp : '', { fromGmail: true, gmailMsg: msg, detectada: !!detectada });
  }
}

// Enruta a un responsable al flujo de entrega (revisión NCA) desde su bandeja de correo.
function _gmailResponsableEntregarPqrsDesdeCorreo(e, informativa) {
  if (!e) {
    notif('No se detectó la PQRSD de este correo. Verifique que el número esté en el asunto y radicado en el sistema.', 'err');
    return;
  }
  const expId = String(e._exp || '').trim();
  const task = (e.tasks || []).find(function(t) {
    return t && !t.eliminada && typeof taskEsAtenderPqrs === 'function' && taskEsAtenderPqrs(t, e);
  });
  if (!task) { notif('No tiene una actividad de atención asignada para esta PQRSD.', 'err'); return; }
  // Verificar que el responsable activo esté entre los asignados
  if (typeof responsableActivo !== 'undefined' && responsableActivo && typeof getTaskResponsables === 'function') {
    const rs = getTaskResponsables(task);
    if (rs.length && !rs.some(function(n) { return agendaNorm(n) === agendaNorm(responsableActivo); })) {
      notif('Esta PQRSD no está asignada a usted.', 'err');
      return;
    }
  }
  if (typeof openEnviarSoporteModal !== 'function') { notif('No se pudo abrir el formulario de entrega', 'err'); return; }
  openEnviarSoporteModal(expId, task.id);
  if (informativa) {
    setTimeout(function() {
      try { if (typeof setPqrsRespTipo === 'function' && typeof PQRS_WF_TIPO !== 'undefined') setPqrsRespTipo(PQRS_WF_TIPO.INFORMATIVA); } catch (_e) {}
      const c = document.getElementById('pqrs-entrega-resp-cuerpo');
      if (c) { c.focus(); }
    }, 80);
    notif('Indique la descripción informativa (obligatoria). Se enviará a revisión de NCA y será visible en consulta ciudadana.', 'info');
  }
}
window._gmailResponsableEntregarPqrsDesdeCorreo = _gmailResponsableEntregarPqrsDesdeCorreo;

function _gmailFindPqrsForCurrentMsg(msg) {
  if (!msg) return null;
  const headers = msg.payload && msg.payload.headers ? msg.payload.headers : [];
  const subjH = headers.find(function(h) { return h.name === 'Subject'; });
  const subject = subjH ? String(subjH.value || '') : '';
  const radTok = _gmailExtractRadicadoFromSubject(subject);
  let hit = radTok ? _gmailFindPqrsByRadicado(radTok) : null;
  if (hit) return hit;
  const mid = String(msg.id || '').trim();
  if (!mid) return null;
  return (typeof exps !== 'undefined' ? exps : []).find(function(e) {
    return e && String(e._gmail_message_id || '') === mid && typeof esPqrsSecretaria === 'function' && esPqrsSecretaria(e);
  }) || null;
}

async function _gmailFindPqrsForCurrentMsgAsync(msg) {
  let hit = _gmailFindPqrsForCurrentMsg(msg);
  if (hit) return hit;
  const headers = msg && msg.payload && msg.payload.headers ? msg.payload.headers : [];
  const subjH = headers.find(function(h) { return h.name === 'Subject'; });
  const subject = subjH ? String(subjH.value || '') : '';
  const radTok = _gmailExtractRadicadoFromSubject(subject);
  if (!radTok || typeof fetchExpedientePorNumero !== 'function') return null;
  try {
    const remote = await fetchExpedientePorNumero(radTok);
    if (!remote || typeof esPqrsSecretaria !== 'function' || !esPqrsSecretaria(remote)) return null;
    if (typeof mergeExpIntoExpsCache === 'function') mergeExpIntoExpsCache(remote);
    else if (typeof exps !== 'undefined') {
      const idx = exps.findIndex(function(e) { return String(e._exp || '').trim() === String(remote._exp || '').trim(); });
      if (idx >= 0) exps[idx] = remote; else exps.push(remote);
    }
    return remote;
  } catch (err) {
    console.warn('_gmailFindPqrsForCurrentMsgAsync:', err);
    return null;
  }
}

async function gmailOfiMarcarInformativaPqrs() {
  const msg = _gmailOfiCurrentMsg;
  if (!msg) { notif('Seleccione un correo de la bandeja', 'err'); return; }
  const detectada = await _gmailFindPqrsForCurrentMsgAsync(msg);
  // Responsables: la "informativa" pasa por revisión de NCA (con motivo obligatorio),
  // no cierra directamente. Se enruta al flujo de entrega.
  if (typeof esModoResponsable === 'function' && esModoResponsable()) {
    return _gmailResponsableEntregarPqrsDesdeCorreo(detectada, true);
  }
  if (!detectada) {
    const headers = msg.payload && msg.payload.headers ? msg.payload.headers : [];
    const subjH = headers.find(function(h) { return h.name === 'Subject'; });
    const subject = subjH ? String(subjH.value || '') : '';
    const tok = _gmailExtractRadicadoFromSubject(subject);
    notif(tok
      ? ('No se encontró la PQRSD #' + tok + ' en el sistema. Verifique que esté radicada y sincronizada en Firestore.')
      : 'No se detectó PQRSD en el asunto. Busque el número en el menú PQRSD → ℹ Informativa.', 'err');
    return;
  }
  if (typeof puedeMarcarPqrsInformativa === 'function' && !puedeMarcarPqrsInformativa(detectada)) {
    notif('No puede marcar esta PQRSD como informativa', 'err');
    return;
  }
  if (typeof SST !== 'undefined' && typeof SST.openMarcarPqrsInformativaModal === 'function') {
    SST.openMarcarPqrsInformativaModal(detectada._exp);
  } else if (typeof openMarcarPqrsInformativaModal === 'function') {
    openMarcarPqrsInformativaModal(detectada._exp);
  }
}
window.gmailOfiMarcarInformativaPqrs = gmailOfiMarcarInformativaPqrs;

async function submitPqrsRespuestaGmailVinculo() {
  const expId = String((document.getElementById('gmail-resp-pqrs-hid') || {}).value || '').trim();
  const fecha = String((document.getElementById('pqrs-resp-fecha') || {}).value || '').trim();
  const oficio = String((document.getElementById('pqrs-resp-oficio') || {}).value || '').trim();
  const ciudEmail = String((document.getElementById('gmail-resp-pqrs-email') || {}).value || '').trim().toLowerCase();
  const ciudCc = String((document.getElementById('gmail-resp-pqrs-cc') || {}).value || '').trim().toLowerCase();
  const ciudBcc = String((document.getElementById('gmail-resp-pqrs-bcc') || {}).value || '').trim().toLowerCase();
  const cuerpo = String((document.getElementById('pqrs-resp-cuerpo') || {}).value || '').trim();
  const tipoResp = String((document.getElementById('pqrs-resp-tipo') || {}).value || PQRS_WF_TIPO.MENSAJE).trim();
  const notaInterna = String((document.getElementById('pqrs-resp-nota') || {}).value || '').trim();

  if (!expId) { notif('Seleccione la PQRSD a cerrar', 'err'); return; }
  if (!fecha) { notif('Indique la fecha de la respuesta', 'err'); return; }
  if (!cuerpo) { notif('Escriba el resumen de la respuesta', 'err'); return; }

  // Oficio firmado: N° + adjunto obligatorio + no duplicado
  if (typeof pqrsValidateOficioRespuesta === 'function') {
    if (!pqrsValidateOficioRespuesta(tipoResp, {
      requireAdj: tipoResp === PQRS_WF_TIPO.OFICIO,
      adjMsg: 'Para oficio firmado debe adjuntar el documento del oficio.'
    })) return;
  } else if (tipoResp === PQRS_WF_TIPO.OFICIO && !oficio) {
    notif('Indique el N° de oficio', 'err'); return;
  }

  const e = (typeof exps !== 'undefined' ? exps : []).find(x => String(x._exp || '').trim() === expId);
  if (!e) { notif('PQRSD no encontrada', 'err'); return; }
  if (typeof pqrsEstaCerrada === 'function' && pqrsEstaCerrada(e)) { notif('Esta PQRSD ya está cerrada', 'err'); return; }

  const btn = document.getElementById('pqrs-resp-submit-btn');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Procesando…'; }

  const adj = typeof collectPqrsRespAdjuntos === 'function' ? collectPqrsRespAdjuntos('pqrs-resp-adj-rows') : { links: [], files: [] };
  let documentos = [];
  const usaDriveInst = typeof DRIVE_INST_DEPTOS !== 'undefined' && DRIVE_INST_DEPTOS.has((typeof deptoActivo !== 'undefined' ? deptoActivo : '') || '');
  const nombreCarpeta = e._qd_nombre || e._pn_nombre || expId;
  const gmailMsg = window._gmailVinculoMsg || _gmailOfiCurrentMsg;

  if (gmailMsg && typeof subirAdjuntosGmailMsgRespuestaADrive === 'function') {
    const driveOkGmail = typeof sstSolicitarDriveParaPqrs === 'function' ? await sstSolicitarDriveParaPqrs(e) : true;
    if (!driveOkGmail) {
      if (btn) { btn.disabled = false; btn.textContent = '✅ Registrar como respuesta oficial'; }
      return;
    }
    if (btn) btn.textContent = 'Subiendo adjuntos del correo…';
    const gmailDocs = await subirAdjuntosGmailMsgRespuestaADrive(gmailMsg, e);
    documentos = documentos.concat(gmailDocs);
  }

  if (usaDriveInst && adj.files && adj.files.length) {
    const driveOk = typeof sstSolicitarDriveParaPqrs === 'function' ? await sstSolicitarDriveParaPqrs(e) : true;
    if (!driveOk) {
      if (btn) { btn.disabled = false; btn.textContent = '✅ Registrar como respuesta oficial'; }
      return;
    }
    let idxFile = 0;
    for (const item of adj.files) {
      const file = item.file;
      const statusEl = item.statusEl;
      try {
        if (statusEl) statusEl.textContent = '⬆ Subiendo…';
        const kind = (tipoResp === PQRS_WF_TIPO.OFICIO && idxFile === 0) ? 'OFC' : (idxFile === 0 ? 'RSP' : 'ANX');
        const driveName = (typeof pqrsBuildDriveFilename === 'function')
          ? pqrsBuildDriveFilename(kind, expId, { origName: file.name, n: Math.max(1, idxFile) })
          : file.name;
        const res = await driveUploadInstitutional(file, driveName, file.type || 'application/octet-stream', 'respuesta_aprobada', expId, nombreCarpeta, e._fecha || e._fecha_solicitud || '', { expediente: e, uploadTarget: 'respuesta' });
        if (statusEl) statusEl.textContent = '✅ Subido';
        documentos.push({
          nombre: driveName, driveLink: res.driveLink, previewLink: res.previewLink, fileId: res.fileId,
          tipo: (tipoResp === PQRS_WF_TIPO.OFICIO && idxFile === 0) ? 'oficio_firmado' : 'archivo',
          mime: file.type || ''
        });
        idxFile++;
      } catch (err) {
        if (statusEl) statusEl.textContent = '❌ Error';
        console.error('Drive upload:', err);
      }
    }
  }
  (adj.links || []).forEach(function(lnk) {
    const u = String(lnk || '').trim();
    if (!u) return;
    const already = documentos.some(function(d) {
      return typeof _pqrsDocKey === 'function' && _pqrsDocKey(d) === _pqrsDocKey({ driveLink: u });
    });
    if (already) return;
    documentos.push({ nombre: 'Enlace Drive', driveLink: u, tipo: 'link' });
  });
  if (typeof _pqrsDeduplicarDocumentosRespuesta === 'function') {
    const dedup = _pqrsDeduplicarDocumentosRespuesta(documentos);
    documentos.length = 0;
    dedup.forEach(function(d) { documentos.push(d); });
  }
  if (btn) btn.textContent = 'Generando soporte…';
  const soporteRes = typeof _pqrsSubirSoporteRespuesta === 'function'
    ? await _pqrsSubirSoporteRespuesta(e, { fechaResp: fecha, cuerpo, documentos })
    : null;
  if (soporteRes && soporteRes.driveLink && !documentos.some(d => d && d.tipo === 'soporte_respuesta')) {
    documentos.push({ nombre: 'Soporte de respuesta', driveLink: soporteRes.driveLink, previewLink: soporteRes.previewLink || '', fileId: soporteRes.fileId || '', tipo: 'soporte_respuesta' });
  }

  const wfPatch = {
    fase: typeof PQRS_WF !== 'undefined' ? PQRS_WF.CERRADA : 'cerrada_atendida',
    tipo: tipoResp,
    canal: typeof PQRS_WF_CANAL !== 'undefined' ? PQRS_WF_CANAL.CORREO : 'correo',
    cuerpo, oficio, fecha_respuesta: fecha, documentos,
    email_to: ciudEmail,
    email_cc: ciudCc,
    email_bcc: ciudBcc,
    cerrado_por: typeof responsableActivo !== 'undefined' ? responsableActivo : '',
    cerrado_en: new Date().toISOString()
  };
  if (typeof setPqrsWorkflow === 'function') setPqrsWorkflow(e, wfPatch);
  if (typeof registrarPqrsRespuestaCore === 'function') {
    registrarPqrsRespuestaCore(e, {
      fechaResp: fecha, oficioExt: oficio, medioResp: 'correo', cuerpo, tipo: tipoResp,
      canal: typeof PQRS_WF_CANAL !== 'undefined' ? PQRS_WF_CANAL.CORREO : 'correo',
      notaInterna, esNotaPublica: false, adj: { links: adj.links || [], files: [] }, archivos: documentos
    });
  }
  if (typeof registrarNotificacionCiudadanoPqrs === 'function') {
    const destNota = (ciudEmail || 'ciudadano') + (ciudCc ? ' · Cc: ' + ciudCc : '') + (ciudBcc ? ' · Cco: ' + ciudBcc : '');
    registrarNotificacionCiudadanoPqrs(e, {
      tipo: 'respuesta', medio: 'correo', enviado: true, a: ciudEmail,
      cc: ciudCc, bcc: ciudBcc,
      por: typeof responsableActivo !== 'undefined' ? responsableActivo : '',
      histTipo: 'notificacion_correo',
      histNota: 'Respuesta registrada por correo a ' + destNota
    });
  }
  if (typeof persistExpedienteGranular === 'function') persistExpedienteGranular(e);
  window._gmailVinculoMsg = null;
  if (typeof closeTaskModal === 'function') closeTaskModal();
  if (typeof renderPqrsOficinaInbox === 'function') renderPqrsOficinaInbox();
  if (typeof renderSecretariaPqrs === 'function') renderSecretariaPqrs();
  if (typeof refreshPqrsDetalleViews === 'function') refreshPqrsDetalleViews(expId);
  notif('✅ PQRSD ' + expId + ' cerrada como respondida por correo', 'ok');
  if (btn) { btn.disabled = false; btn.textContent = '✅ Registrar como respuesta oficial'; }
  if (_gmailOfiCurrentMsg && _gmailOfiTokenValid()) {
    try { await _gmailApplyRadLabel(_gmailOfiCurrentMsg.id); } catch (err) { console.warn('Label error:', err); }
  }
}
window.submitPqrsRespuestaGmailVinculo = submitPqrsRespuestaGmailVinculo;

// ---- Abrir compose pre-llenado para responder una PQRSD ----
async function gmailOfiSendPqrsRespuestaInline(opts) {
  opts = opts || {};
  const expId = opts.expId;
  const toRaw = String(opts.to || '').trim();
  const ccRaw = String(opts.cc || '').trim();
  const bccRaw = String(opts.bcc || '').trim();
  const subject = String(opts.subject || '').trim();
  const body = String(opts.body || '').trim();
  const attachments = opts.attachments || [];
  const toList = toRaw.split(/[,;]+/).map(function(s){ return s.trim().toLowerCase(); }).filter(function(s){ return s && s.indexOf('@') > 0; });
  const ccList = ccRaw.split(/[,;]+/).map(function(s){ return s.trim().toLowerCase(); }).filter(function(s){ return s && s.indexOf('@') > 0; });
  const bccList = bccRaw.split(/[,;]+/).map(function(s){ return s.trim().toLowerCase(); }).filter(function(s){ return s && s.indexOf('@') > 0; });
  if (!expId || !toList.length || !body) throw new Error('Datos incompletos para enviar');
  if (!_gmailOfiTokenValid() && !(typeof gmailIsTokenValid === 'function' && gmailIsTokenValid())) {
    throw new Error('Conecte su correo Gmail');
  }
  // Debe salir del correo autorizado de la oficina (RN/OAP/Admin/Secretaría) o NCA
  const ePqrs = (typeof exps !== 'undefined' ? exps : []).find(function(x) {
    return String(x._exp || '').trim() === String(expId || '').trim();
  });
  const ofiEnvio = typeof getOficinaParaEnvioCorreoPqrs === 'function'
    ? getOficinaParaEnvioCorreoPqrs(ePqrs)
    : String((ePqrs && ePqrs._pqrs_oficina) || (typeof deptoActivo !== 'undefined' ? deptoActivo : 'guaviare') || 'guaviare');
  if (typeof gmailOfiAsegurarCuentaOficinaParaEnvio === 'function') {
    await gmailOfiAsegurarCuentaOficinaParaEnvio(ofiEnvio);
  }
  // Siempre recargar firma de la cuenta Gmail de esa oficina (logo / pie institucional)
  try { await _gmailOfiLoadSignature(true); } catch (eSig) { console.warn('gmailOfiSendPqrsRespuestaInline signature:', eSig); }
  const cc = ccList.join(', ');
  const bcc = bccList.join(', ');
  // Un solo envío con To (todos) + Cc + Bcc — evita duplicar adjuntos por destinatario
  const to = toList.join(', ');
  const raw = attachments.length
    ? await _gmailOfiBuildMimeWithAttachments(to, cc, subject, body, '', attachments, bcc)
    : _gmailOfiBuildMime(to, cc, subject, body, '', bcc);
  await _gmailOfiApi('POST', GMAIL_API_BASE + '/messages/send', { raw: raw });
  notif(toList.length > 1 ? ('✅ Mensaje enviado a ' + toList.length + ' destinatarios.') : '✅ Mensaje enviado.', 'ok');
  await _gmailOfiFinalizarRespuestaPqrsDesdeCompose({
    expId: expId,
    ciudEmail: to,
    tipo: opts.tipo,
    oficio: opts.oficio,
    fechaResp: opts.fechaResp,
    notaInterna: opts.notaInterna,
    attachments: attachments
  }, { subject: subject, body: body, to: to, cc: cc, bcc: bcc });
}
window.gmailOfiSendPqrsRespuestaInline = gmailOfiSendPqrsRespuestaInline;

// Llama desde la bandeja PQRSD de la oficina para componer la respuesta por correo
function gmailOfiAbrirComposeRespuestaPqrs(expId) {
  const e = (typeof exps !== 'undefined' ? exps : []).find(x => String(x._exp || '').trim() === String(expId || '').trim());
  if (!e) { notif('PQRSD no encontrada', 'err'); return; }
  const ciudEmail = typeof pqrsCorreoCiudadano === 'function' ? pqrsCorreoCiudadano(e) : ((e._qd_correo || e._pn_correo || '').trim());
  const asunto = 'Respuesta a su ' + (e._tipo_solicitud || 'solicitud PQRSD') + ' — ' + e._exp;
  const wf = typeof getPqrsWorkflow === 'function' ? getPqrsWorkflow(e) : {};
  const cuerpo = wf.cuerpo || e._pqrs_respuesta_nota || '';
  // Build document links for compose body
  const docs = (wf.documentos || []).filter(d => d.driveLink);
  const linksText = docs.length ? '\n\n' + docs.map(d => d.nombre + ': ' + d.driveLink).join('\n') : '';

  // Navigate to Correos tab and open compose
  if (typeof showTab === 'function') showTab('correos');
  setTimeout(function() {
    if (typeof gmailOfiOpenCompose === 'function') {
      gmailOfiOpenCompose({
        to: ciudEmail,
        subject: asunto,
        body: cuerpo + linksText
      });
      // Store the PQRSD context so we can close it after sending
      window._gmailOfiPqrsRespCtx = { expId, ciudEmail };
    } else {
      notif('Conecte su correo primero para enviar la respuesta.', 'warn');
    }
  }, 200);
}

// ---- Radicar desde correo (secretaría) ----
// Navega al tab de Radicación y activa el split view con el correo actual
function gmailOfiRadicarDesdeCorreo() {
  const msg = _gmailOfiCurrentMsg;
  if (!msg) return;
  _gmailCurrentMsg = msg;
  window._gmailPendingMsgId = msg.id;
  window._gmailPendingAttachments = null;
  if (typeof showTab === 'function') showTab('sec');
  requestAnimationFrame(function() {
    requestAnimationFrame(function() {
      if (typeof gmailPreRadicarPqrs === 'function') gmailPreRadicarPqrs();
    });
  });
}

// ---- Init panel ----
function gmailOfiInitPanel() {
  _updateGmailOfiBtn();
  if (_gmailOfiTokenValid()) {
    if (!_gmailOfiMessages.length) {
      gmailOfiFolder('INBOX');
      gmailOfiLoadLabels();
      _gmailOfiUpdateBadges();
      if (!_gmailOfiSignature) _gmailOfiLoadSignature();
    } else {
      _renderGmailOfiList();
      _renderGmailOfiLabels();
    }
  }
}
