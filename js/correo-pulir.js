/**
 * Ortografía / Pulir cuerpo de correo.
 * - CORREO_PULIR_UI_ACTIVO: Gemini (oculto si no hay crédito).
 * - CORREO_ORTO_UI_ACTIVO: botón «ABC Revisar» con LanguageTool (clic del usuario).
 * No escribe Firestore.
 */
(function () {
  'use strict';

  var CORREO_PULIR_UI_ACTIVO = false;
  var CORREO_ORTO_UI_ACTIVO = true;
  var CORREO_PULIR_MAX = 8000;
  var CORREO_ORTO_MAX = 8000;
  var CORREO_ORTO_API = 'https://api.languagetool.org/v2/check';
  var _correoPulirCtx = null;
  var _correoOrtoCtx = null;

  function esc(s) {
    if (typeof escAttr === 'function') return escAttr(s);
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function aviso(msg, tipo) {
    if (typeof notif === 'function') notif(msg, tipo || 'err');
  }

  function htmlCorreoPulirBtn(textareaId) {
    if (!CORREO_PULIR_UI_ACTIVO) return '';
    var id = String(textareaId || '').trim();
    if (!id) return '';
    return (
      '<button type="button" class="btn bsm correo-pulir-btn" title="Mejorar ortografía y redacción" ' +
      'style="flex-shrink:0;font-size:11px;padding:3px 8px;white-space:nowrap" ' +
      'onclick="correoPulirAbrir(\'' +
      esc(id) +
      '\')">🪄 Pulir</button>'
    );
  }

  function htmlCorreoOrtoBtn(textareaId) {
    if (!CORREO_ORTO_UI_ACTIVO) return '';
    var id = String(textareaId || '').trim();
    if (!id) return '';
    return (
      '<button type="button" class="btn bsm correo-orto-btn" title="Revisar ortografía y gramática" ' +
      'style="flex-shrink:0;font-size:11px;padding:3px 8px;white-space:nowrap;color:#b91c1c;border-color:#fca5a5" ' +
      'onclick="correoOrtoAbrir(\'' +
      esc(id) +
      '\')">ABC Revisar</button>'
    );
  }

  function htmlCorreoPulirLabelRow(labelHtml, textareaId, labelId) {
    var lid = labelId ? ' id="' + esc(labelId) + '"' : '';
    var btns = htmlCorreoPulirBtn(textareaId) + htmlCorreoOrtoBtn(textareaId);
    if (!btns) {
      return (
        '<label' +
        lid +
        ' style="font-size:11px;font-weight:600;display:block;margin:0 0 4px">' +
        labelHtml +
        '</label>'
      );
    }
    return (
      '<div class="correo-pulir-label-row" style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;flex-wrap:wrap">' +
      '<label' +
      lid +
      ' style="font-size:11px;font-weight:600;margin:0">' +
      labelHtml +
      '</label>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
      btns +
      '</div></div>'
    );
  }

  function correoPulirValidarTexto(texto) {
    var t = String(texto == null ? '' : texto).trim();
    if (!t) return { ok: false, error: 'Escriba el cuerpo del correo antes de revisar.' };
    if (t.length > CORREO_PULIR_MAX) {
      return { ok: false, error: 'El texto supera ' + CORREO_PULIR_MAX + ' caracteres.' };
    }
    return { ok: true, texto: t };
  }

  function correoOrtoValidarTexto(texto) {
    var t = String(texto == null ? '' : texto);
    if (!String(t).trim()) return { ok: false, error: 'Escriba el cuerpo del correo antes de revisar.' };
    if (t.length > CORREO_ORTO_MAX) {
      return { ok: false, error: 'El texto supera ' + CORREO_ORTO_MAX + ' caracteres.' };
    }
    return { ok: true, texto: t };
  }

  /** Aplica sugerencias de LanguageTool de atrás hacia adelante (offsets estables). */
  function correoOrtoAplicarMatches(texto, matches) {
    var out = String(texto == null ? '' : texto);
    var list = Array.isArray(matches) ? matches.slice() : [];
    list.sort(function (a, b) {
      return (b.offset || 0) - (a.offset || 0);
    });
    list.forEach(function (m) {
      if (!m || m.offset == null || m.length == null) return;
      var reps = m.replacements || [];
      if (!reps.length || !reps[0] || reps[0].value == null) return;
      var ini = m.offset | 0;
      var len = m.length | 0;
      if (ini < 0 || len < 0 || ini + len > out.length) return;
      out = out.slice(0, ini) + String(reps[0].value) + out.slice(ini + len);
    });
    return out;
  }

  function correoOrtoResaltarHtml(texto, matches) {
    var t = String(texto == null ? '' : texto);
    var list = (Array.isArray(matches) ? matches.slice() : []).filter(function (m) {
      return m && m.offset != null && m.length != null && (m.length | 0) > 0;
    });
    list.sort(function (a, b) {
      return (a.offset || 0) - (b.offset || 0);
    });
    var html = '';
    var cursor = 0;
    list.forEach(function (m) {
      var ini = m.offset | 0;
      var fin = ini + (m.length | 0);
      if (ini < cursor || fin > t.length) return;
      html += escHtml(t.slice(cursor, ini));
      var frag = t.slice(ini, fin);
      var tip = String((m.message || m.shortMessage || 'Error') + '').slice(0, 180);
      html +=
        '<mark class="correo-orto-mark" title="' +
        esc(tip) +
        '" style="background:#fee2e2;color:#991b1b;border-bottom:2px solid #dc2626;padding:0 1px;border-radius:2px">' +
        escHtml(frag) +
        '</mark>';
      cursor = fin;
    });
    html += escHtml(t.slice(cursor));
    return html.replace(/\n/g, '<br>');
  }

  function correoOrtoCerrar() {
    var ov = document.getElementById('correo-orto-overlay');
    if (ov) ov.classList.remove('on');
    _correoOrtoCtx = null;
  }

  function correoOrtoEnsureOverlay() {
    var ov = document.getElementById('correo-orto-overlay');
    if (ov) return ov;
    ov = document.createElement('div');
    ov.id = 'correo-orto-overlay';
    ov.className = 'task-modal-overlay';
    ov.innerHTML =
      '<div class="task-modal" style="width:min(720px,96vw);max-height:90vh" onclick="event.stopPropagation()">' +
      '<div class="task-modal-hd" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;border-bottom:1px solid var(--bd)">' +
      '<div style="font-weight:600;font-size:14px">ABC Revisar ortografía</div>' +
      '<button type="button" class="btn bsm" onclick="correoOrtoCerrar()">✕</button>' +
      '</div>' +
      '<div class="task-modal-body" style="padding:12px 14px;overflow:auto">' +
      '<div id="correo-orto-status" style="font-size:12px;color:var(--tx2);margin-bottom:10px"></div>' +
      '<div id="correo-orto-preview" style="min-height:160px;padding:10px;border:1px solid var(--bd);border-radius:var(--r);font-size:13px;line-height:1.5;background:var(--sf);white-space:pre-wrap"></div>' +
      '<div id="correo-orto-lista" style="margin-top:10px;font-size:12px"></div>' +
      '<div style="font-size:11px;color:var(--tx3);margin-top:8px">Al pulsar Revisar, el texto se envía a LanguageTool solo para esta corrección. Nada se guarda en el expediente hasta que aplique los cambios y guarde/envíe como de costumbre.</div>' +
      '</div>' +
      '<div class="task-modal-ft" style="display:flex;gap:8px;flex-wrap:wrap;padding:10px 14px;border-top:1px solid var(--bd)">' +
      '<button type="button" class="btn bsm bp" id="correo-orto-aplicar" onclick="correoOrtoAplicar()" disabled>✓ Aplicar correcciones</button>' +
      '<button type="button" class="btn bsm" onclick="correoOrtoCerrar()">Cerrar</button>' +
      '<button type="button" class="btn bsm" id="correo-orto-reintentar" onclick="correoOrtoEjecutar()">↻ Revisar de nuevo</button>' +
      '</div></div>';
    ov.addEventListener('click', function () {
      correoOrtoCerrar();
    });
    document.body.appendChild(ov);
    return ov;
  }

  function correoOrtoSetStatus(msg, loading) {
    var el = document.getElementById('correo-orto-status');
    if (el) el.textContent = msg || '';
    var btn = document.getElementById('correo-orto-aplicar');
    var re = document.getElementById('correo-orto-reintentar');
    if (btn) btn.disabled = !!loading || !( _correoOrtoCtx && _correoOrtoCtx.matches && _correoOrtoCtx.matches.length);
    if (re) re.disabled = !!loading;
  }

  async function correoOrtoLlamarApi(texto) {
    var body = new URLSearchParams();
    body.set('language', 'es');
    body.set('text', texto);
    var res = await fetch(CORREO_ORTO_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString()
    });
    if (!res.ok) {
      throw new Error('No se pudo revisar la ortografía (servicio ' + res.status + ').');
    }
    var data = await res.json();
    return Array.isArray(data && data.matches) ? data.matches : [];
  }

  function correoOrtoPintarLista(matches) {
    var box = document.getElementById('correo-orto-lista');
    if (!box) return;
    if (!matches || !matches.length) {
      box.innerHTML = '<div style="color:var(--gn);font-weight:600">Sin errores detectados.</div>';
      return;
    }
    var h = '<div style="font-weight:600;margin-bottom:6px;color:#b91c1c">' + matches.length + ' posible(s) corrección(es)</div><ul style="margin:0;padding-left:18px">';
    matches.slice(0, 40).forEach(function (m) {
      var sug = (m.replacements && m.replacements[0] && m.replacements[0].value) || '';
      h +=
        '<li style="margin-bottom:4px">' +
        escHtml(m.shortMessage || m.message || 'Error') +
        (sug ? ' → <strong style="color:#991b1b">' + escHtml(sug) + '</strong>' : '') +
        '</li>';
    });
    h += '</ul>';
    box.innerHTML = h;
  }

  async function correoOrtoEjecutar() {
    if (!_correoOrtoCtx) return;
    var v = correoOrtoValidarTexto(_correoOrtoCtx.original);
    if (!v.ok) {
      correoOrtoSetStatus(v.error, false);
      aviso(v.error, 'err');
      return;
    }
    correoOrtoSetStatus('Revisando ortografía…', true);
    var prev = document.getElementById('correo-orto-preview');
    if (prev) prev.innerHTML = escHtml(v.texto).replace(/\n/g, '<br>');
    try {
      var matches = await correoOrtoLlamarApi(v.texto);
      _correoOrtoCtx.matches = matches;
      if (prev) prev.innerHTML = correoOrtoResaltarHtml(v.texto, matches);
      correoOrtoPintarLista(matches);
      if (!matches.length) {
        correoOrtoSetStatus('No se encontraron errores.', false);
        var btn = document.getElementById('correo-orto-aplicar');
        if (btn) btn.disabled = true;
      } else {
        correoOrtoSetStatus('Errores en rojo. Puede aplicar la primera sugerencia de cada uno.', false);
        var b2 = document.getElementById('correo-orto-aplicar');
        if (b2) b2.disabled = false;
      }
    } catch (err) {
      var msg = (err && err.message) || 'No se pudo revisar la ortografía.';
      correoOrtoSetStatus(msg, false);
      aviso(msg, 'err');
    }
  }

  function correoOrtoAbrir(textareaId) {
    if (!CORREO_ORTO_UI_ACTIVO) {
      aviso('La revisión ortográfica está desactivada.', 'err');
      return;
    }
    var id = String(textareaId || '').trim();
    var ta = document.getElementById(id);
    if (!ta) {
      aviso('No se encontró el campo de cuerpo del correo.', 'err');
      return;
    }
    var original = String(ta.value || '');
    var v = correoOrtoValidarTexto(original);
    if (!v.ok) {
      aviso(v.error, 'err');
      return;
    }
    _correoOrtoCtx = { textareaId: id, original: original, matches: [] };
    var ov = correoOrtoEnsureOverlay();
    var lista = document.getElementById('correo-orto-lista');
    if (lista) lista.innerHTML = '';
    ov.classList.add('on');
    correoOrtoEjecutar();
  }

  function correoOrtoAplicar() {
    if (!_correoOrtoCtx) return;
    var matches = _correoOrtoCtx.matches || [];
    if (!matches.length) {
      aviso('No hay correcciones para aplicar.', 'err');
      return;
    }
    var corregido = correoOrtoAplicarMatches(_correoOrtoCtx.original, matches);
    var ta = document.getElementById(_correoOrtoCtx.textareaId);
    if (!ta) {
      aviso('El campo de correo ya no está en pantalla.', 'err');
      correoOrtoCerrar();
      return;
    }
    ta.value = corregido;
    try {
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      ta.dispatchEvent(new Event('change', { bubbles: true }));
    } catch (e) { /* ignore */ }
    correoOrtoCerrar();
    aviso('Correcciones aplicadas. Revise el texto y guarde/envíe cuando corresponda.', 'ok');
  }

  function correoPulirCerrar() {
    var ov = document.getElementById('correo-pulir-overlay');
    if (ov) ov.classList.remove('on');
    _correoPulirCtx = null;
  }

  function correoPulirEnsureOverlay() {
    var ov = document.getElementById('correo-pulir-overlay');
    if (ov) return ov;
    ov = document.createElement('div');
    ov.id = 'correo-pulir-overlay';
    ov.className = 'task-modal-overlay';
    ov.innerHTML =
      '<div class="task-modal" style="width:min(860px,96vw);max-height:90vh" onclick="event.stopPropagation()">' +
      '<div class="task-modal-hd" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;border-bottom:1px solid var(--bd)">' +
      '<div style="font-weight:600;font-size:14px">🪄 Pulir redacción</div>' +
      '<button type="button" class="btn bsm" onclick="correoPulirCerrar()">✕</button>' +
      '</div>' +
      '<div class="task-modal-body" style="padding:12px 14px;overflow:auto">' +
      '<div id="correo-pulir-status" style="font-size:12px;color:var(--tx2);margin-bottom:10px"></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
      '<div><div style="font-size:11px;font-weight:600;margin-bottom:4px">Original</div>' +
      '<textarea id="correo-pulir-orig" readonly style="min-height:220px;width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r);font-size:12px;font-family:\'DM Sans\',sans-serif;line-height:1.45;box-sizing:border-box;white-space:pre-wrap;background:var(--sf2)"></textarea></div>' +
      '<div><div style="font-size:11px;font-weight:600;margin-bottom:4px">Pulido</div>' +
      '<textarea id="correo-pulir-nuevo" style="min-height:220px;width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r);font-size:12px;font-family:\'DM Sans\',sans-serif;line-height:1.45;box-sizing:border-box;white-space:pre-wrap"></textarea></div>' +
      '</div></div>' +
      '<div class="task-modal-ft" style="display:flex;gap:8px;flex-wrap:wrap;padding:10px 14px;border-top:1px solid var(--bd)">' +
      '<button type="button" class="btn bsm bp" id="correo-pulir-usar" onclick="correoPulirUsar()">✓ Usar texto pulido</button>' +
      '<button type="button" class="btn bsm" onclick="correoPulirCerrar()">Conservar original</button>' +
      '<button type="button" class="btn bsm" id="correo-pulir-reintentar" onclick="correoPulirReintentar()">↻ Reintentar</button>' +
      '</div></div>';
    ov.addEventListener('click', function () {
      correoPulirCerrar();
    });
    document.body.appendChild(ov);
    return ov;
  }

  function setStatus(msg, loading) {
    var el = document.getElementById('correo-pulir-status');
    if (el) el.textContent = msg || '';
    var btn = document.getElementById('correo-pulir-usar');
    var re = document.getElementById('correo-pulir-reintentar');
    if (btn) btn.disabled = !!loading;
    if (re) re.disabled = !!loading;
  }

  async function correoPulirLlamarApi(texto) {
    var auth = window._firebaseAuth;
    if (!auth || !auth.currentUser) throw new Error('Debe iniciar sesión para pulir el texto.');
    var functions = window._firebaseFunctions;
    var httpsCallable = window._httpsCallable;
    if (!functions || typeof httpsCallable !== 'function') {
      throw new Error('Functions no está disponible. Publique la Cloud Function pulirCorreoTexto.');
    }
    var fn = httpsCallable(functions, 'pulirCorreoTexto');
    var res = await fn({ texto: texto });
    var pulido = String((res && res.data && res.data.pulido) || '').trim();
    if (!pulido) throw new Error('No se obtuvo texto pulido.');
    return pulido;
  }

  async function correoPulirEjecutar() {
    if (!_correoPulirCtx) return;
    var v = correoPulirValidarTexto(_correoPulirCtx.original);
    if (!v.ok) {
      setStatus(v.error, false);
      aviso(v.error, 'err');
      return;
    }
    setStatus('Puliendo redacción…', true);
    var nuevoEl = document.getElementById('correo-pulir-nuevo');
    if (nuevoEl) nuevoEl.value = '';
    try {
      var pulido = await correoPulirLlamarApi(v.texto);
      if (nuevoEl) nuevoEl.value = pulido;
      _correoPulirCtx.pulido = pulido;
      setStatus('Compare ambos textos y elija cuál conservar.', false);
    } catch (err) {
      var msg = (err && err.message) || 'No se pudo pulir el texto.';
      if (err && err.details) msg = String(err.details);
      setStatus(msg, false);
      aviso(msg, 'err');
    }
  }

  function correoPulirAbrir(textareaId) {
    if (!CORREO_PULIR_UI_ACTIVO) {
      aviso('Pulir está temporalmente desactivado. Use «ABC Revisar».', 'err');
      return;
    }
    var id = String(textareaId || '').trim();
    var ta = document.getElementById(id);
    if (!ta) {
      aviso('No se encontró el campo de cuerpo del correo.', 'err');
      return;
    }
    var original = String(ta.value || '');
    var v = correoPulirValidarTexto(original);
    if (!v.ok) {
      aviso(v.error, 'err');
      return;
    }
    _correoPulirCtx = { textareaId: id, original: original, pulido: '' };
    var ov = correoPulirEnsureOverlay();
    var o = document.getElementById('correo-pulir-orig');
    var n = document.getElementById('correo-pulir-nuevo');
    if (o) o.value = original;
    if (n) n.value = '';
    ov.classList.add('on');
    correoPulirEjecutar();
  }

  function correoPulirReintentar() {
    correoPulirEjecutar();
  }

  function correoPulirUsar() {
    if (!_correoPulirCtx) return;
    var id = _correoPulirCtx.textareaId;
    var n = document.getElementById('correo-pulir-nuevo');
    var pulido = String((n && n.value) || _correoPulirCtx.pulido || '').trim();
    if (!pulido) {
      aviso('Aún no hay texto pulido para usar.', 'err');
      return;
    }
    var ta = document.getElementById(id);
    if (!ta) {
      aviso('El campo de correo ya no está en pantalla.', 'err');
      correoPulirCerrar();
      return;
    }
    ta.value = pulido;
    try {
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      ta.dispatchEvent(new Event('change', { bubbles: true }));
    } catch (e) { /* ignore */ }
    correoPulirCerrar();
    aviso('Texto pulido aplicado. Revise y guarde/envíe cuando corresponda.', 'ok');
  }

  window.htmlCorreoPulirBtn = htmlCorreoPulirBtn;
  window.htmlCorreoOrtoBtn = htmlCorreoOrtoBtn;
  window.htmlCorreoPulirLabelRow = htmlCorreoPulirLabelRow;
  window.correoPulirValidarTexto = correoPulirValidarTexto;
  window.correoOrtoValidarTexto = correoOrtoValidarTexto;
  window.correoOrtoAplicarMatches = correoOrtoAplicarMatches;
  window.correoOrtoResaltarHtml = correoOrtoResaltarHtml;
  window.correoPulirAbrir = correoPulirAbrir;
  window.correoPulirCerrar = correoPulirCerrar;
  window.correoPulirUsar = correoPulirUsar;
  window.correoPulirReintentar = correoPulirReintentar;
  window.correoOrtoAbrir = correoOrtoAbrir;
  window.correoOrtoCerrar = correoOrtoCerrar;
  window.correoOrtoEjecutar = correoOrtoEjecutar;
  window.correoOrtoAplicar = correoOrtoAplicar;
  window.CORREO_PULIR_MAX = CORREO_PULIR_MAX;
  window.CORREO_PULIR_UI_ACTIVO = CORREO_PULIR_UI_ACTIVO;
  window.CORREO_ORTO_UI_ACTIVO = CORREO_ORTO_UI_ACTIVO;
})();
