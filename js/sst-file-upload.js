// =============================================================================
// sst-file-upload.js — Carga a Drive con barra, vista previa y eliminación
// =============================================================================

window._sstFileStaging = window._sstFileStaging || {};
window._sstFileListMeta = window._sstFileListMeta || {};

function sstFileRegisterList(listId, ctxKey, slot, renderFn) {
  if (!listId) return;
  window._sstFileListMeta[listId] = {
    ctxKey: ctxKey,
    slot: slot || 'all',
    renderFn: typeof renderFn === 'function' ? renderFn : null
  };
}

function sstFileListSlot(listId) {
  const meta = listId && window._sstFileListMeta[listId];
  return meta && meta.slot ? meta.slot : 'all';
}

function sstFileRefreshCtxLists(ctxKey, alsoListId) {
  const seen = {};
  Object.keys(window._sstFileListMeta || {}).forEach(function (listId) {
    const m = window._sstFileListMeta[listId];
    if (m && m.ctxKey === ctxKey) {
      sstFileRenderList(listId, ctxKey);
      seen[listId] = true;
    }
  });
  if (alsoListId && !seen[alsoListId]) sstFileRenderList(alsoListId, ctxKey);
}

function sstFileStagingCtx(key) {
  key = String(key || 'default').trim() || 'default';
  if (!window._sstFileStaging[key]) {
    window._sstFileStaging[key] = { main: null, anexos: [] };
  }
  return window._sstFileStaging[key];
}

function sstFileStagingReset(key) {
  const ctx = key ? window._sstFileStaging[key] : null;
  if (ctx) {
    [ctx.main].concat(ctx.anexos || []).filter(Boolean).forEach(function (it) {
      if (it.blobUrl) try { URL.revokeObjectURL(it.blobUrl); } catch (e) {}
    });
    delete window._sstFileStaging[key];
    return;
  }
  Object.keys(window._sstFileStaging).forEach(function (k) { sstFileStagingReset(k); });
}

function sstFileNewItem(file, opts) {
  opts = opts || {};
  const blobUrl = (file && typeof URL !== 'undefined' && URL.createObjectURL)
    ? URL.createObjectURL(file)
    : '';
  return {
    id: 'sf_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    nombre: file ? (file.name || 'archivo') : '',
    blob: file || null,
    blobUrl: blobUrl,
    tipo: file ? (file.type || '') : '',
    esAnexo: !!opts.esAnexo,
    state: 'local',
    pct: 0,
    driveFileId: '',
    driveLink: '',
    previewLink: '',
    driveFilename: '',
    error: ''
  };
}

function sstFileListEl(listId) {
  return listId ? document.getElementById(listId) : null;
}

function sstFileRenderItemRow(it, ctxKey, listId) {
  const st = it.state || 'local';
  const canPreview = !!(it.blobUrl || it.previewLink || it.driveLink);
  let statusHtml = '';
  if (st === 'uploading') {
    statusHtml = '<div class="sst-file-row-prog">' +
      '<div class="sst-file-prog"><div class="sst-file-prog-fill" style="width:' + Math.max(4, it.pct || 0) + '%"></div></div>' +
      '<span class="sst-file-row-prog-txt">' + escAttr(it.pct != null ? (it.pct + '%') : '…') + '</span></div>';
  } else if (st === 'error') {
    statusHtml = '<span class="sst-file-row-err" title="' + escAttr(it.error || 'Error al subir') + '">Error</span>';
  } else if (st === 'uploaded') {
    statusHtml = '<span class="sst-file-row-ok" title="En Drive">✓</span>';
  } else {
    statusHtml = '<span class="sst-file-row-ok" title="Cargado">✓</span>';
  }
  const previewBtn = canPreview
    ? '<button type="button" class="btn bsm bic act-ico" onclick="sstFilePreview(\'' + jsStr(ctxKey) + '\',\'' + jsStr(it.id) + '\')" title="Ver documento">🔍</button>'
    : '';
  const delBtn = '<button type="button" class="btn bsm bic act-ico bd2" onclick="sstFileRemove(\'' + jsStr(ctxKey) + '\',\'' + jsStr(it.id) + '\',\'' + jsStr(listId) + '\')" title="Quitar archivo">🗑</button>';
  return '<div class="sst-file-row' + (st === 'error' ? ' is-err' : '') + (st === 'uploading' ? ' is-uploading' : '') + '" data-sst-file-id="' + escAttr(it.id) + '">' +
    '<span class="sst-file-row-name" title="' + escAttr(it.nombre) + '">📎 ' +
      (it.informeAct ? '<strong>Act ' + escAttr(String(it.informeAct.n)) + ' — ' + escAttr(it.informeAct.nombre) + ':</strong> ' : '') +
      escAttr(it.nombre) + '</span>' +
    statusHtml +
    '<div class="sst-file-row-actions">' + previewBtn + delBtn + '</div>' +
    '</div>';
}

function sstFileRenderList(listId, ctxKey) {
  const el = sstFileListEl(listId);
  if (!el) return;
  const meta = window._sstFileListMeta && window._sstFileListMeta[listId];
  if (meta && typeof meta.renderFn === 'function') {
    meta.renderFn(ctxKey, listId);
    return;
  }
  const ctx = sstFileStagingCtx(ctxKey);
  const slot = sstFileListSlot(listId);
  const items = [];
  if (slot === 'main' || slot === 'all') { if (ctx.main) items.push(ctx.main); }
  if (slot === 'anexos' || slot === 'all') { (ctx.anexos || []).forEach(function (a) { items.push(a); }); }
  if (!items.length) {
    el.innerHTML = '';
    return;
  }
  el.innerHTML = items.map(function (it) { return sstFileRenderItemRow(it, ctxKey, listId); }).join('');
}

function sstFileFindItem(ctx, itemId) {
  if (!ctx) return null;
  if (ctx.main && ctx.main.id === itemId) return { item: ctx.main, slot: 'main', idx: -1 };
  const idx = (ctx.anexos || []).findIndex(function (a) { return a && a.id === itemId; });
  if (idx >= 0) return { item: ctx.anexos[idx], slot: 'anexos', idx: idx };
  return null;
}

function sstFilePreview(ctxKey, itemId) {
  const ctx = sstFileStagingCtx(ctxKey);
  const hit = sstFileFindItem(ctx, itemId);
  if (!hit || !hit.item) return;
  const it = hit.item;
  const openExt = it.driveLink || it.previewLink || '';
  // Preferir blob local con MIME correcto (Drive /preview en iframe suele fallar; popup sí abre).
  if (it.blob || it.blobUrl) {
    let previewUrl = '';
    try {
      if (it.blob) {
        let mime = it.tipo || it.blob.type || '';
        if (!mime || mime === 'application/octet-stream') {
          if (/\.pdf$/i.test(it.nombre || '')) mime = 'application/pdf';
          else if (/\.(png|jpe?g|gif|webp)$/i.test(it.nombre || '')) {
            const ext = (it.nombre.match(/\.(png|jpe?g|gif|webp)$/i) || [])[1] || 'png';
            mime = 'image/' + String(ext).toLowerCase().replace('jpg', 'jpeg');
          }
        }
        const typed = (mime && it.blob.type !== mime) ? new Blob([it.blob], { type: mime }) : it.blob;
        previewUrl = URL.createObjectURL(typed);
        // Mantener blobUrl usable para reabrir
        try {
          if (it.blobUrl) URL.revokeObjectURL(it.blobUrl);
        } catch (eR) {}
        it.blobUrl = previewUrl;
      } else {
        previewUrl = it.blobUrl || '';
      }
    } catch (eB) { previewUrl = it.blobUrl || ''; }
    if (previewUrl && typeof openCiudadanoDocViewer === 'function') {
      openCiudadanoDocViewer(previewUrl, it.nombre || 'Vista previa', openExt || previewUrl);
      return;
    }
    if (previewUrl) { window.open(previewUrl, '_blank', 'noopener'); return; }
  }
  // Sin blob: abrir por fileId/Drive (openCiudadanoDocViewer descarga con token OFI/NCA)
  const url = it.previewLink || it.driveLink || '';
  const fid = String(it.driveFileId || (it.uploaded && (it.uploaded.driveFileId || it.uploaded.fileId)) || '').trim();
  if (fid && typeof openCiudadanoDocViewer === 'function') {
    openCiudadanoDocViewer(
      url || ('https://drive.google.com/file/d/' + fid + '/view'),
      it.nombre || 'Documento',
      url || ('https://drive.google.com/file/d/' + fid + '/view')
    );
    return;
  }
  if (!url) return;
  if (typeof openPqrsDocViewer === 'function') {
    openPqrsDocViewer(url, it.nombre || 'Documento');
    return;
  }
  if (typeof openCiudadanoDocViewer === 'function') {
    openCiudadanoDocViewer(url, it.nombre || 'Documento', url);
    return;
  }
  window.open(url, '_blank', 'noopener');
}

function sstFileConfirmQuitar(opts, onOk, onCancel) {
  opts = opts || {};
  const cancelFn = typeof onCancel === 'function' ? onCancel : null;
  const okFn = typeof onOk === 'function' ? onOk : null;
  if (typeof confirmEliminar === 'function') {
    const restoreHandlers = function () {
      const c = document.getElementById('confirm-prec-cancel');
      const o = document.getElementById('confirm-prec-overlay');
      if (c) c.onclick = function () { closeConfirmDialog(false); };
      if (o) o.onclick = function (ev) { if (ev.target === o) closeConfirmDialog(false); };
    };
    confirmEliminar({
      title: opts.title || 'Confirmar',
      message: opts.message || '¿Está seguro?',
      detail: opts.detail || 'Se eliminará de Drive.',
      confirmLabel: opts.confirmLabel || 'Sí, quitar'
    }, function () {
      restoreHandlers();
      if (okFn) okFn();
    });
    // Cancelar / clic fuera: liberar input pendiente si aplica
    const cancel = document.getElementById('confirm-prec-cancel');
    if (cancel) {
      cancel.onclick = function () {
        closeConfirmDialog(false);
        restoreHandlers();
        if (cancelFn) cancelFn();
      };
    }
    const ov = document.getElementById('confirm-prec-overlay');
    if (ov) {
      ov.onclick = function (ev) {
        if (ev.target !== ov) return;
        closeConfirmDialog(false);
        restoreHandlers();
        if (cancelFn) cancelFn();
      };
    }
    return;
  }
  const msg = String(opts.message || '') + (opts.detail ? '\n' + opts.detail : '');
  if (window.confirm(msg)) { if (okFn) okFn(); }
  else if (cancelFn) cancelFn();
}

async function sstFileRemove(ctxKey, itemId, listId) {
  const ctx = sstFileStagingCtx(ctxKey);
  const hit = sstFileFindItem(ctx, itemId);
  if (!hit || !hit.item) return;
  const it = hit.item;
  const aplicar = async function () {
    // Documento principal de entrega devuelta: se conserva en Drive para comparar versiones (se borra al aprobar).
    // Anexos: sí se eliminan de Drive y no quedan pestaña.
    const conservarCorr = !!it.corrPrev || (typeof driveArchivoReferenciado === 'function' && driveArchivoReferenciado(it.driveFileId));
    if (it.driveFileId && !conservarCorr && typeof driveDeleteInstitutional === 'function') {
      try { await driveDeleteInstitutional(it.driveFileId); } catch (err) {
        console.warn('sstFileRemove drive:', err);
        if (typeof notif === 'function') notif('No se pudo eliminar del Drive', 'warn');
      }
    }
    if (it.blobUrl) try { URL.revokeObjectURL(it.blobUrl); } catch (e) {}
    if (hit.slot === 'main') ctx.main = null;
    else if (hit.idx >= 0) ctx.anexos.splice(hit.idx, 1);
    if (window._sstFilePickRegistry) {
      Object.keys(window._sstFilePickRegistry).forEach(function (inpId) {
        const r = window._sstFilePickRegistry[inpId];
        if (r && r.ctxKey === ctxKey) {
          const inp = document.getElementById(inpId);
          if (inp) inp.value = '';
        }
      });
    }
    const inpMain = document.getElementById('enviar-adj-file');
    const inpAnex = document.getElementById('enviar-anexos-file');
    if (hit.slot === 'main' && inpMain) inpMain.value = '';
    if (hit.slot === 'anexos' && inpAnex) inpAnex.value = '';
    sstFileRefreshCtxLists(ctxKey, listId);
    if (it.borrador && typeof informeBorradorOnQuitar === 'function') informeBorradorOnQuitar();
    if (it.corrPrev && typeof informeCorreccionOnQuitar === 'function') informeCorreccionOnQuitar(it);
  };
  if (it.borrador) {
    sstFileConfirmQuitar({
      title: 'Quitar del borrador',
      message: '¿Quitar este soporte del borrador?',
      detail: 'Se eliminará de Drive.',
      confirmLabel: 'Sí, quitar'
    }, function () { aplicar(); });
    return;
  }
  if (it.corrPrev) {
    sstFileConfirmQuitar({
      title: 'Quitar de la entrega anterior',
      message: '¿Quitar «' + (it.nombre || 'archivo') + '» de esta entrega?',
      detail: 'Queda para el encargado hasta que apruebe. No se borra de Drive ahora.',
      confirmLabel: 'Sí, quitar'
    }, function () { aplicar(); });
    return;
  }
  await aplicar();
}

async function sstFileUploadItem(it, uploadCtx, onPct) {
  if (!it || !it.blob) return null;
  const f = it.blob;
  const nombre = it.nombre || f.name || 'archivo';
  const tipo = it.tipo || f.type || '';
  const rep = (typeof responsableActivo !== 'undefined' && responsableActivo)
    || (typeof taskComentarioAutor === 'function' ? taskComentarioAutor() : '');
  if (onPct) onPct(8);
  if (uploadCtx.biblioteca && typeof driveUploadBiblioteca === 'function') {
    if (onPct) onPct(12);
    const up = await driveUploadBiblioteca(f, nombre, tipo, uploadCtx.folderId, uploadCtx.description || '');
    if (onPct) onPct(100);
    return {
      driveFileId: up.fileId || '',
      fileId: up.fileId || '',
      driveLink: up.driveLink || '',
      previewLink: up.previewLink || up.driveLink || '',
      driveFilename: up.nombre || nombre,
      nombre: up.nombre || nombre
    };
  }
  if (uploadCtx.chatDrive && typeof driveUploadChat === 'function') {
    const up = await driveUploadChat(f, nombre, tipo);
    if (onPct) onPct(100);
    return {
      driveFileId: up.fileId || '',
      fileId: up.fileId || '',
      driveLink: up.driveLink || '',
      previewLink: up.previewLink || up.driveLink || '',
      driveFilename: up.nombre || nombre,
      nombre: up.nombre || nombre,
      mime: tipo,
      expiresAt: up.expiresAt || ''
    };
  }
  const driveEstado = uploadCtx.driveEstado || 'revision';
  if (uploadCtx.esPqrs && typeof driveUploadPqrsExpediente === 'function') {
    const up = await driveUploadPqrsExpediente(f, nombre, tipo, uploadCtx.e, {
      label: driveEstado === 'guia_correccion' ? 'Guía corrección' : (it.esAnexo ? 'Anexo' : 'Respuesta'),
      uploadTarget: 'respuesta',
      kind: driveEstado === 'guia_correccion' ? 'GUIA' : (it.esAnexo ? 'ANX' : (uploadCtx.pqrsKind || 'RSP')),
      anexoN: it.esAnexo ? (it.anexo_n || it.anexoN || 1) : null,
      driveName: undefined
    });
    if (onPct) onPct(100);
    return Object.assign({}, up, { driveEstado: driveEstado });
  }
  const eDrive = uploadCtx.eDrive || uploadCtx.e;
  if (eDrive && typeof driveUploadExpedienteActividad === 'function') {
    const up = await driveUploadExpedienteActividad(f, nombre, tipo, eDrive, uploadCtx.t, rep, driveEstado, {
      esAnexo: !!it.esAnexo,
      anexoN: it.anexo_n || it.anexoN || null
    });
    if (onPct) onPct(100);
    return up;
  }
  throw new Error('No hay contexto de expediente para subir el archivo');
}

async function sstFileTryUpload(ctxKey, listId, getUploadCtx) {
  const ctx = sstFileStagingCtx(ctxKey);
  const uploadCtx = typeof getUploadCtx === 'function' ? getUploadCtx() : null;
  if (!uploadCtx) return;
  const items = [];
  if (ctx.main) items.push(ctx.main);
  (ctx.anexos || []).forEach(function (a) { items.push(a); });
  const okAuth = typeof sstSolicitarGmailParaAdjuntar === 'function'
    ? await sstSolicitarGmailParaAdjuntar()
    : true;
  if (!okAuth) return;
  let bibliotecaUploaded = false;
  if (uploadCtx.biblioteca && typeof recExpAskUploadDetalle === 'function') {
    const pending = items.filter(function (it) { return it && it.state !== 'uploaded' && it.blob; });
    if (pending.length) {
      const det = await recExpAskUploadDetalle(pending.map(function (it) { return it.nombre || 'archivo'; }));
      if (det === null) return;
      uploadCtx.description = det;
    }
  }
  let anexoSeq = 0;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (!it || it.state === 'uploaded' || !it.blob) continue;
    if (it.esAnexo) {
      anexoSeq++;
      it.anexo_n = it.anexo_n || anexoSeq;
      it.anexoN = it.anexo_n;
    }
    it.state = 'uploading';
    it.pct = 0;
    sstFileRefreshCtxLists(ctxKey, listId);
    try {
      const up = await sstFileUploadItem(it, uploadCtx, function (p) {
        it.pct = p;
        sstFileRefreshCtxLists(ctxKey, listId);
      });
      if (up) {
        it.driveFileId = up.driveFileId || up.fileId || '';
        it.driveLink = up.driveLink || '';
        it.previewLink = up.previewLink || up.driveLink || '';
        it.driveFilename = up.driveFilename || up.nombre || it.nombre;
        it.state = 'uploaded';
        it.pct = 100;
        it.uploaded = up;
        if (uploadCtx.biblioteca) bibliotecaUploaded = true;
      }
    } catch (err) {
      // Mantener como local: el envío puede reintentar; si es 403 por alcance, pedir Autorizar Drive.
      it.state = 'local';
      it.error = (err && err.message) ? err.message : 'Error al subir';
      it.pct = 0;
      console.warn('sstFileTryUpload:', it.nombre, err);
      const em = String((err && err.message) || err || '');
      if (typeof alertErrorDriveAdjunto === 'function'
        && /403|permission|forbidden|drive_write_scope|fileNotWritable|insufficient/i.test(em)) {
        alertErrorDriveAdjunto(err);
      } else if (typeof notif === 'function') {
        notif('«' + (it.nombre || 'Archivo') + '» quedó en el formulario; se subirá al registrar/enviar.', 'warn');
      }
    }
    sstFileRefreshCtxLists(ctxKey, listId);
  }
  if (bibliotecaUploaded && typeof cargarRecursosRepoArchivos === 'function') {
    cargarRecursosRepoArchivos();
  }
}

function sstFileOnMainPickApply(inputEl, opts, old) {
  opts = opts || {};
  const ctxKey = opts.ctxKey || 'entrega';
  const listId = opts.listId || 'entrega-resp-file-list';
  const f = inputEl && inputEl.files && inputEl.files[0];
  const ctx = sstFileStagingCtx(ctxKey);
  if (old) {
    const yaEnEntrega = !!old.corrPrev || (typeof driveArchivoReferenciado === 'function' && driveArchivoReferenciado(old.driveFileId));
    if (old.driveFileId && !yaEnEntrega && typeof driveDeleteInstitutional === 'function') {
      driveDeleteInstitutional(old.driveFileId).catch(function () {});
    }
    if (old.blobUrl) try { URL.revokeObjectURL(old.blobUrl); } catch (e) {}
    if (old.corrPrev && typeof informeCorreccionOnQuitar === 'function') informeCorreccionOnQuitar(old);
  }
  if (!f) {
    ctx.main = null;
    sstFileRefreshCtxLists(ctxKey, listId);
    return;
  }
  if (typeof archivoPermitidoEnviar === 'function' && !archivoPermitidoEnviar(f)) {
    if (typeof notif === 'function') notif('Tipo de archivo no permitido', 'err');
    inputEl.value = '';
    return;
  }
  ctx.main = sstFileNewItem(f, { esAnexo: false });
  sstFileRefreshCtxLists(ctxKey, listId);
  if (typeof opts.getUploadCtx === 'function') {
    sstFileTryUpload(ctxKey, listId, opts.getUploadCtx);
  }
}

function sstFileOnMainPick(inputEl, opts) {
  opts = opts || {};
  const ctxKey = opts.ctxKey || 'entrega';
  const listId = opts.listId || 'entrega-resp-file-list';
  if (typeof sstFileRegisterList === 'function') sstFileRegisterList(listId, ctxKey, 'main');
  const f = inputEl && inputEl.files && inputEl.files[0];
  const ctx = sstFileStagingCtx(ctxKey);
  if (ctx.main) {
    const old = ctx.main;
    // Informe de la entrega devuelta: solo se reemplaza con archivo elegido y confirmación
    if (old.corrPrev) {
      if (!f) {
        if (inputEl) inputEl.value = '';
        return;
      }
      sstFileConfirmQuitar({
        title: 'Reemplazar entrega anterior',
        message: '¿Reemplazar el documento de la entrega anterior?',
        detail: 'El anterior queda para el encargado hasta que apruebe.',
        confirmLabel: 'Sí, reemplazar'
      }, function () {
        sstFileOnMainPickApply(inputEl, opts, old);
      }, function () {
        if (inputEl) inputEl.value = '';
      });
      return;
    }
    sstFileOnMainPickApply(inputEl, opts, old);
    return;
  }
  sstFileOnMainPickApply(inputEl, opts, null);
}

function sstFileOnAnexosPick(inputEl, opts) {
  opts = opts || {};
  const ctxKey = opts.ctxKey || 'entrega';
  const listId = opts.listId || 'entrega-resp-anexos-list';
  if (typeof sstFileRegisterList === 'function') sstFileRegisterList(listId, ctxKey, 'anexos');
  const files = inputEl && inputEl.files ? Array.from(inputEl.files) : [];
  const ctx = sstFileStagingCtx(ctxKey);
  if (!ctx.anexos) ctx.anexos = [];
  if (opts.replace) {
    (ctx.anexos || []).forEach(function (old) {
      const anexoYaEnEntrega = !!(old && (old.corrPrev || (typeof driveArchivoReferenciado === 'function' && driveArchivoReferenciado(old.driveFileId))));
      if (old && old.driveFileId && !anexoYaEnEntrega && typeof driveDeleteInstitutional === 'function') {
        driveDeleteInstitutional(old.driveFileId).catch(function () {});
      }
      if (old && old.blobUrl) try { URL.revokeObjectURL(old.blobUrl); } catch (e) {}
    });
    ctx.anexos = [];
  }
  // Soporte de informe de contrato: actividad elegida justo antes de abrir el selector
  const informeAct = window._informeActPendiente || null;
  window._informeActPendiente = null;
  files.forEach(function (f) {
    if (typeof archivoPermitidoEnviar === 'function' && !archivoPermitidoEnviar(f)) return;
    const it = sstFileNewItem(f, { esAnexo: true });
    if (informeAct) it.informeAct = informeAct;
    ctx.anexos.push(it);
  });
  if (informeAct) {
    ctx.anexos.sort(function (a, b) {
      return ((a && a.informeAct && parseInt(a.informeAct.n, 10)) || 0) - ((b && b.informeAct && parseInt(b.informeAct.n, 10)) || 0);
    });
  }
  if (inputEl) inputEl.value = '';
  sstFileRefreshCtxLists(ctxKey, listId);
  if (files.length && typeof opts.getUploadCtx === 'function') {
    sstFileTryUpload(ctxKey, listId, opts.getUploadCtx);
  }
}

function sstFileCollect(ctxKey) {
  const ctx = sstFileStagingCtx(ctxKey);
  const files = [];
  const anexos = [];
  const preUploaded = [];
  function pushItem(it, asAnexo) {
    if (!it) return;
    if (it.state === 'uploaded' && it.uploaded) {
      const up = Object.assign({}, it.uploaded);
      up.esAnexo = !!asAnexo;
      // Conservar blob local para preview/correo sin re-descargar (NCA/oficinas)
      if (it.blob && !up.localBlob) {
        up.localBlob = it.blob;
        up.localNombre = it.nombre || up.nombre || '';
        up.localMime = it.tipo || (it.blob && it.blob.type) || '';
      }
      if (!up.driveFileId && it.driveFileId) up.driveFileId = it.driveFileId;
      if (!up.fileId && (it.driveFileId || up.driveFileId)) up.fileId = it.driveFileId || up.driveFileId;
      if (!up.driveLink && it.driveLink) up.driveLink = it.driveLink;
      if (!up.previewLink && it.previewLink) up.previewLink = it.previewLink;
      preUploaded.push(up);
      return;
    }
    if (!it.blob) return;
    const row = { blob: it.blob, nombre: it.nombre, tipo: it.tipo, esAnexo: !!asAnexo };
    if (it.informeAct) row.informeAct = it.informeAct;
    if (asAnexo) anexos.push(row);
    else files.push(row);
  }
  pushItem(ctx.main, false);
  (ctx.anexos || []).forEach(function (a) { pushItem(a, true); });
  return { files: files, anexos: anexos, preUploaded: preUploaded };
}

function sstFilePickMainBtn(opts) {
  opts = opts || {};
  const run = function () {
    const inp = document.getElementById(opts.inputId || 'enviar-adj-file');
    if (inp) inp.click();
  };
  (typeof sstSolicitarGmailParaAdjuntar === 'function'
    ? sstSolicitarGmailParaAdjuntar()
    : Promise.resolve(true)
  ).then(function (ok) { if (ok) run(); });
}

function sstFilePickAnexosBtn(opts) {
  opts = opts || {};
  const run = function () {
    const inp = document.getElementById(opts.inputId || 'enviar-anexos-file');
    if (inp) inp.click();
  };
  (typeof sstSolicitarGmailParaAdjuntar === 'function'
    ? sstSolicitarGmailParaAdjuntar()
    : Promise.resolve(true)
  ).then(function (ok) { if (ok) run(); });
}

window._sstFilePickRegistry = window._sstFilePickRegistry || {};

/** HTML reutilizable: botón + input oculto + lista con barra / preview / eliminar. */
function sstFilePickBlock(opts) {
  opts = opts || {};
  const inputId = opts.inputId || ('sst-file-inp-' + Date.now());
  const listId = opts.listId || (inputId + '-list');
  const ctxKey = opts.ctxKey || inputId;
  const multi = !!opts.multi;
  const accept = opts.accept || '';
  const label = opts.label != null ? opts.label : (multi ? 'Seleccionar anexos' : 'Seleccionar archivo');
  const btnCls = opts.btnClass || (multi ? 'btn bsm' : 'btn bsm bp');
  const title = opts.title || (label ? String(label) : 'Subir');
  const btnText = opts.iconOnly ? '📎' : ('📎' + (label ? ' ' + escAttr(label) : ''));
  sstFileRegisterPick(inputId, { ctxKey: ctxKey, listId: listId, multi: multi, getUploadCtx: opts.getUploadCtx || null });
  if (typeof sstFileRegisterList === 'function') sstFileRegisterList(listId, ctxKey, multi ? 'anexos' : 'main');
  return '<div class="sst-file-pick">' +
    '<button type="button" class="' + btnCls + '" title="' + escAttr(title) + '" onclick="sstFilePickByInputId(\'' + jsStr(inputId) + '\')">' + btnText + '</button>' +
    '<input type="file" id="' + escAttr(inputId) + '"' + (multi ? ' multiple' : '') + (accept ? ' accept="' + escAttr(accept) + '"' : '') + ' style="display:none" onchange="sstFileOnPickByInputId(this)">' +
    '</div>' +
    '<div id="' + escAttr(listId) + '" class="sst-file-slot-list"></div>';
}

function sstFileRegisterPick(inputId, opts) {
  window._sstFilePickRegistry[inputId] = opts || {};
}

function sstFileInitPick(inputId) {
  const reg = window._sstFilePickRegistry[inputId];
  if (!reg) return;
  sstFileRenderList(reg.listId, reg.ctxKey);
}

function sstFilePickByInputId(inputId) {
  (typeof sstSolicitarGmailParaAdjuntar === 'function' ? sstSolicitarGmailParaAdjuntar() : Promise.resolve(true))
    .then(function (ok) {
      if (!ok) return;
      const inp = document.getElementById(inputId);
      if (inp) inp.click();
    });
}

function sstFileOnPickByInputId(inp) {
  const reg = inp && inp.id && window._sstFilePickRegistry[inp.id];
  if (!reg) return;
  const opts = { ctxKey: reg.ctxKey, listId: reg.listId, getUploadCtx: reg.getUploadCtx };
  if (reg.multi) sstFileOnAnexosPick(inp, opts);
  else sstFileOnMainPick(inp, opts);
}

function sstFileGetMainItem(ctxKey) {
  const ctx = window._sstFileStaging && window._sstFileStaging[ctxKey];
  return ctx && ctx.main ? ctx.main : null;
}

function sstFileGetMainBlob(ctxKey) {
  const it = sstFileGetMainItem(ctxKey);
  return it && it.blob ? it.blob : null;
}

function sstFileHasMain(ctxKey) {
  return !!sstFileGetMainItem(ctxKey);
}

function sstFileEnviarCtxKey(expId, taskId) {
  return 'enviar-soporte:' + String(expId || '').trim() + ':' + String(taskId || '').trim();
}

function sstFileChatGuiaCtxKey(expId, taskId) {
  return 'chat-guia:' + String(expId || '').trim() + ':' + String(taskId || '').trim();
}

function sstFileUploadCtxForExpTask(expId, taskId) {
  return function () {
    expId = String(expId || '').trim();
    taskId = String(taskId || '').trim();
    let e = typeof getExpById === 'function' ? getExpById(expId) : null;
    let t = e && taskId && typeof getTaskFromExp === 'function' ? getTaskFromExp(e, taskId) : null;
    if (!t && typeof getActLibreById === 'function') t = getActLibreById(taskId);
    if (!t && typeof getActLibreByCodigo === 'function') t = getActLibreByCodigo(expId);
    // Informe de contrato: la carpeta/nombre dependen de la actividad del soporte → se sube al enviar
    if (t && t.informeContrato) return null;
    if (t && t.sinExpediente) {
      const cod = t.codigo || expId;
      const depto = t.depto || (typeof getDeptoOperativo === 'function' ? getDeptoOperativo() : 'guaviare');
      return {
        esPqrs: false,
        expId: cod,
        e: null,
        eDrive: {
          _exp: cod,
          _fecha: typeof hoy === 'function' ? hoy() : '',
          _depto: depto,
          _sin_expediente: true,
          _pn_nombre: 'Sin expediente',
          _contrato_informe: t.informeContrato || null,
          _drive_folder_id: t._drive_folder_id || '',
          _drive_folder_link: t._drive_folder_link || ''
        },
        t: t
      };
    }
    if (!e) return null;
    const esPqrs = typeof esPqrsSecretaria === 'function' && esPqrsSecretaria(e);
    if (!t) t = { id: taskId || '_staging_', actividad: 'Entrega' };
    return { esPqrs: !!esPqrs, expId: e._exp, e: e, eDrive: e, t: t };
  };
}

function sstFileUploadCtxForPqrsExp(expId, pqrsKind) {
  expId = String(expId || '').trim();
  return function () {
    const e = typeof getExpById === 'function' ? getExpById(expId) : null;
    if (!e) return null;
    const t = { id: '_staging_', actividad: 'Notificación PQRSD' };
    return { esPqrs: true, expId: expId, e: e, eDrive: e, t: t, pqrsKind: pqrsKind || '' };
  };
}

function sstFileUploadCtxForBiblioteca(getFolderId) {
  return function () {
    const folderId = typeof getFolderId === 'function' ? getFolderId() : '';
    if (!folderId) return null;
    return { biblioteca: true, folderId: folderId };
  };
}

function sstFileCollectRawFiles(ctxKey) {
  const col = typeof sstFileCollect === 'function' ? sstFileCollect(ctxKey) : { files: [], anexos: [] };
  const out = [];
  (col.files || []).forEach(function (r) { if (r && r.blob) out.push(r.blob); });
  (col.anexos || []).forEach(function (r) { if (r && r.blob) out.push(r.blob); });
  return out;
}

function sstFileCtxKeySecRadicacion() {
  return 'sec-radicacion-anexos';
}

function sstFileCtxKeyPqrsRespAdj(expId) {
  return 'pqrs-resp-adj:' + String(expId || '').trim();
}

function sstFileCtxKeyPqrsRespAnexos(expId) {
  return 'pqrs-resp-anexos:' + String(expId || '').trim();
}

function sstFileCtxKeyDirectorPdf(expId) {
  return 'director-pdf:' + String(expId || '').trim();
}

function sstFileCtxKeyTramiteDirectorPdf(refId, taskId) {
  return 'tramite-director-pdf:' + String(refId || '').trim() + ':' + String(taskId || '').trim();
}

function sstFileCtxKeyTramiteAtajoFirmado(refId, taskId) {
  return 'tramite-atajo-firmado:' + String(refId || '').trim() + ':' + String(taskId || '').trim();
}

window.sstFileRegisterList = sstFileRegisterList;
window.sstFileRefreshCtxLists = sstFileRefreshCtxLists;
window.sstFileStagingCtx = sstFileStagingCtx;
window.sstFileStagingReset = sstFileStagingReset;
window.sstFileOnMainPick = sstFileOnMainPick;
window.sstFileOnAnexosPick = sstFileOnAnexosPick;
window.sstFileRenderList = sstFileRenderList;
window.sstFilePreview = sstFilePreview;
window.sstFileRemove = sstFileRemove;
window.sstFileCollect = sstFileCollect;
window.sstFileTryUpload = sstFileTryUpload;
window.sstFilePickMainBtn = sstFilePickMainBtn;
window.sstFilePickAnexosBtn = sstFilePickAnexosBtn;
window.sstFilePickBlock = sstFilePickBlock;
window.sstFileRegisterPick = sstFileRegisterPick;
window.sstFileInitPick = sstFileInitPick;
window.sstFilePickByInputId = sstFilePickByInputId;
window.sstFileOnPickByInputId = sstFileOnPickByInputId;
window.sstFileGetMainItem = sstFileGetMainItem;
window.sstFileGetMainBlob = sstFileGetMainBlob;
window.sstFileHasMain = sstFileHasMain;
window.sstFileEnviarCtxKey = sstFileEnviarCtxKey;
window.sstFileChatGuiaCtxKey = sstFileChatGuiaCtxKey;
window.sstFileUploadCtxForExpTask = sstFileUploadCtxForExpTask;
window.sstFileUploadCtxForPqrsExp = sstFileUploadCtxForPqrsExp;
window.sstFileUploadCtxForBiblioteca = sstFileUploadCtxForBiblioteca;
window.sstFileCollectRawFiles = sstFileCollectRawFiles;
window.sstFileCtxKeySecRadicacion = sstFileCtxKeySecRadicacion;
window.sstFileCtxKeyPqrsRespAdj = sstFileCtxKeyPqrsRespAdj;
window.sstFileCtxKeyPqrsRespAnexos = sstFileCtxKeyPqrsRespAnexos;
window.sstFileCtxKeyDirectorPdf = sstFileCtxKeyDirectorPdf;
window.sstFileCtxKeyTramiteDirectorPdf = sstFileCtxKeyTramiteDirectorPdf;
window.sstFileCtxKeyTramiteAtajoFirmado = sstFileCtxKeyTramiteAtajoFirmado;
