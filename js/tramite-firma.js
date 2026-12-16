// =============================================================================
// tramite-firma.js — Firma / notificación de actividades de trámite (no PQRSD)
// Workflow a nivel de TASK (t.firmaWf), reutiliza fases PQRS_WF y roles existentes.
// =============================================================================

function resolveActividadRequiereFirma(nombreAct,deptoId){
  const nom=String(nombreAct||'').trim();
  if(!nom)return false;
  const cfgAct=typeof getCfgActividadesPred==='function'?getCfgActividadesPred(deptoId):(typeof cfgFor==='function'?cfgFor(deptoId):null);
  const map=(cfgAct&&cfgAct.actFirmaMap)||{};
  if(map[nom]===true||map[nom]==='1'||map[nom]==='si')return true;
  if(map[nom]===false||map[nom]==='0'||map[nom]==='no')return false;
  // Heurística: actos / resoluciones suelen ir a firma
  const s=nom.toLowerCase();
  if(/proyectar acto|resoluci[oó]n|acto administrativo/.test(s))return true;
  return false;
}

function getTaskFirmaWf(t){
  if(!t)return{};
  const wf=(t.firmaWf&&typeof t.firmaWf==='object')?t.firmaWf:{};
  return Object.assign({},wf);
}
function setTaskFirmaWf(expId,taskId,patch){
  patch=patch||{};
  return mutateTask(expId,taskId,function(t){
    const prev=getTaskFirmaWf(t);
    t.firmaWf=Object.assign({},prev,patch);
    // Permitir limpiar fase ('' / null) — antes `if(patch.fase)` no aplicaba string vacío
    if(Object.prototype.hasOwnProperty.call(patch,'fase'))
      t.firmaWf.fase=patch.fase==null?'':String(patch.fase);
    if(!Array.isArray(t.historial))t.historial=[];
    const faseNota=Object.prototype.hasOwnProperty.call(patch,'fase')
      ?(patch.fase?String(patch.fase):'(cancelado)')
      :(prev.fase||'');
    t.historial.push({
      tipo:'firma_wf',
      fecha:typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10),
      ts:Date.now(),
      por:typeof taskComentarioAutor==='function'?taskComentarioAutor():'',
      nota:'Firma trámite → '+faseNota
    });
  });
}
/** Encargado puede devolver a corregir si está en Por imprimir / Por firmar (antes de notificar). */
function tramitePuedeDevolverDesdeFirma(t){
  if(!t||t.eliminada)return false;
  if(!taskEnFlujoFirmaTramite(t))return false;
  if(taskFirmaEnPorNotificar(t))return false;
  if(typeof taskFirmaEnRevisionFinalNotif==='function'&&taskFirmaEnRevisionFinalNotif(t))return false;
  return taskFirmaEnParaFirma(t)||taskFirmaEnPorFirmar(t);
}
/**
 * Devolver desde Por imprimir / Por firmar → Por corregir.
 * Sale de firma (Director ya no la ve), encargado en Revisados (✓ Revisada · X Corregir),
 * responsable sale de Atendidas → Por ejecutar / corregir.
 */
function tramiteDevolverDesdeFirmaACorregir(expId,taskId,nota,opts){
  nota=String(nota||'').trim()||'Devuelta para corregir (impresión/firma)';
  const por=typeof taskComentarioAutor==='function'?taskComentarioAutor():(typeof responsableActivo!=='undefined'?responsableActivo:'Encargado');
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  if(!t){if(typeof notif==='function')notif('No se encontró la actividad','err');return false;}
  const desdeNotif=!!(opts&&opts.desdePorNotificar&&taskFirmaEnPorNotificar(t));
  if(!desdeNotif&&!tramitePuedeDevolverDesdeFirma(t)){
    if(typeof devolverTaskAlResponsable==='function')return devolverTaskAlResponsable(expId,taskId,nota);
    return false;
  }
  const refId=t.sinExpediente?(t.codigo||expId):expId;
  const ok=typeof mutateTask==='function'&&mutateTask(refId,taskId,function(tk){
    if(!tk)return;
    const prev=getTaskFirmaWf(tk);
    if(typeof resetTaskPorCorregir==='function')resetTaskPorCorregir(tk,nota);
    if(tk.firmaWf&&typeof tk.firmaWf==='object'){
      tk.firmaWf.devolucion_encargado={por:por,en:new Date().toISOString(),motivo:nota,fase_prev:prev.fase||''};
      if(desdeNotif)Object.assign(tk.firmaWf,{notificar_por:'',notificar_por_propuesto:'',notif_vence:'',notif_sin_plazo:false});
    }
    else{
      tk.fechaReportada='';
      tk.fechaAtendida='';
      tk.estado='Por corregir';
    }
    if(!Array.isArray(tk.historial))tk.historial=[];
    tk.historial.push({tipo:'devolver_desde_firma',fecha:typeof hoy==='function'?hoy():'',ts:Date.now(),por:por,nota:nota});
  });
  if(!ok){if(typeof notif==='function')notif('No se pudo devolver la actividad','err');return false;}
  if(typeof driveRenombrarSoporteActivoExp==='function'){
    driveRenombrarSoporteActivoExp(refId,taskId,'corregir').catch(function(err){console.warn('devolver firma rename:',err);});
  }
  if(typeof closeTaskModal==='function')closeTaskModal();
  if(typeof renderActividades==='function')renderActividades();
  if(typeof renderBandejaDepto==='function')renderBandejaDepto();
  if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
  if(typeof notif==='function')notif('↩ Devuelta — ✓ Revisada · X Corregir','ok');
  return true;
}
window.tramitePuedeDevolverDesdeFirma=tramitePuedeDevolverDesdeFirma;
window.tramiteDevolverDesdeFirmaACorregir=tramiteDevolverDesdeFirmaACorregir;
function taskFirmaFase(t){
  const wf=getTaskFirmaWf(t);
  return String(wf.fase||'').trim();
}
/** Contexto de expediente o stub para actividades sin expediente (firma / notificador / Drive). */
function tramiteFirmaExpCtx(t,expId){
  if(t&&t.sinExpediente){
    return{
      _exp:t.codigo||expId||'',
      _fecha:typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10),
      _depto:t.depto||(typeof deptoActivo!=='undefined'?deptoActivo:'guaviare'),
      _sin_expediente:true,
      _pn_nombre:'(Sin expediente)',
      tasks:[t],
      _contrato_informe:t.informeContrato||null,
      _drive_folder_id:t._drive_folder_id||'',
      _drive_folder_link:t._drive_folder_link||''
    };
  }
  const id=expId||(t&&(t.exp||t.codigo))||'';
  return typeof getExpById==='function'?getExpById(id):null;
}
function taskEnFlujoFirmaTramite(t){
  if(!t||t.eliminada)return false;
  if(!t.sinExpediente){
    const e=typeof getExpById==='function'?getExpById(t.exp||t.codigo):null;
    if(e&&typeof esPqrsSecretaria==='function'&&esPqrsSecretaria(e)
      &&!(typeof taskPqrsActividadPosCierre==='function'&&taskPqrsActividadPosCierre(t,e)))return false;
  }
  const f=taskFirmaFase(t);
  if(!f)return false;
  const cerrada=(typeof PQRS_WF!=='undefined'&&f===PQRS_WF.CERRADA)||f==='cerrada_atendida';
  return!cerrada;
}
function taskFirmaEnParaFirma(t){
  const f=taskFirmaFase(t);
  return f===(typeof PQRS_WF!=='undefined'?PQRS_WF.PARA_FIRMA:'para_firma')||f===(typeof PQRS_WF!=='undefined'?PQRS_WF.VITAL_GESTION:'pendiente_gestion_vital');
}
function taskFirmaEnPorFirmar(t){
  return taskFirmaFase(t)===(typeof PQRS_WF!=='undefined'?PQRS_WF.POR_FIRMAR:'por_firmar');
}
function taskFirmaEsFirmadoPendiente(t){
  if(!taskFirmaEnPorFirmar(t))return false;
  const wf=getTaskFirmaWf(t);
  return !!(wf.firma_fisica&&wf.firma_fisica.en);
}
/** Pasó por firma del Director (físico o PDF) — seguimiento en «Firmados». */
function taskPasoPorFirmaDirector(t){
  if(!t||t.eliminada)return false;
  const wf=getTaskFirmaWf(t);
  if(wf.firma_fisica&&wf.firma_fisica.en)return true;
  if(wf.firma_director&&wf.firma_director.en)return true;
  if((t.historial||[]).some(function(h){
    return h&&(h.tipo==='firma_fisica_director'||h.tipo==='atajo_firmado_revision'||h.tipo==='firma_director');
  }))return true;
  return false;
}
/** Ya notificada / cerrada tras firma. */
function taskFirmaEsNotificada(t){
  if(!t)return false;
  const f=taskFirmaFase(t);
  if(f==='cerrada_atendida'||(typeof PQRS_WF!=='undefined'&&f===PQRS_WF.CERRADA))return true;
  const wf=getTaskFirmaWf(t);
  if(wf.notificacion&&(wf.notificacion.en||wf.notificacion.a))return true;
  if(wf.notificacion_reportada&&(wf.notificacion_reportada.en||wf.notificacion_reportada.fecha||wf.notificacion_reportada.soporteLink))return true;
  if(t.ultimaRevisionDepto&&t.ultimaRevisionDepto.notificada)return true;
  return false;
}
window.taskPasoPorFirmaDirector=taskPasoPorFirmaDirector;
window.taskFirmaEsNotificada=taskFirmaEsNotificada;
function taskFirmaEnPorNotificar(t){
  const f=taskFirmaFase(t);
  return f===(typeof PQRS_WF!=='undefined'?PQRS_WF.PENDIENTE_NOTIF:'pendiente_notificacion')
    ||f===(typeof PQRS_WF!=='undefined'?PQRS_WF.LISTA_ENVIO:'lista_para_envio');
}
/** Proyectista / quien entregó: candidato por defecto a notificar (no VITAL/encargado). */
function tramiteProyectistaNotificarDefault(t){
  if(!t)return'';
  const wf=typeof getTaskFirmaWf==='function'?getTaskFirmaWf(t):(t.firmaWf||{});
  const ent=String((wf&&wf.entregado_por)||'').trim();
  if(ent)return ent;
  const r=String(t.responsable||'').trim();
  if(r)return r;
  if(Array.isArray(t.responsables)){
    for(let i=0;i<t.responsables.length;i++){
      const n=String(t.responsables[i]||'').trim();
      if(n)return n;
    }
  }
  return'';
}
/**
 * Quién debe notificar: preferido → notificar_por → propuesto → proyectista.
 * No cae a VITAL/encargado: eso dejaba al proyectista en Atendidas sin deuda en Por notificar.
 */
function tramiteResolverNotificarPor(t,preferido){
  const pref=String(preferido||'').trim();
  if(pref)return pref;
  const wf=typeof getTaskFirmaWf==='function'?getTaskFirmaWf(t):(t&&t.firmaWf)||{};
  const ya=String((wf&&wf.notificar_por)||'').trim();
  if(ya)return ya;
  const prop=String((wf&&wf.notificar_por_propuesto)||'').trim();
  if(prop)return prop;
  return tramiteProyectistaNotificarDefault(t);
}
window.tramiteResolverNotificarPor=tramiteResolverNotificarPor;
window.tramiteProyectistaNotificarDefault=tramiteProyectistaNotificarDefault;
/** ¿El nombre es notificador institucional de correo (VITAL / encargado), no el proyectista? */
function tramiteNotificarPorEsInstitucional(nombre,t){
  const n=String(nombre||'').trim();
  if(!n)return false;
  const eq=typeof agendaNorm==='function'
    ?function(a,b){return agendaNorm(a)===agendaNorm(b);}
    :function(a,b){return String(a||'').trim().toLowerCase()===String(b||'').trim().toLowerCase();}
  if(typeof pqrsNombresVital==='function'){
    const vit=pqrsNombresVital()||[];
    if(vit.some(function(v){return eq(v,n);}))return true;
  }
  const depto=String((t&&t.depto)||'guaviare').trim()||'guaviare';
  if(typeof getEncargadoDepto==='function'){
    const enc=String(getEncargadoDepto(depto)||'').trim();
    if(enc&&eq(enc,n))return true;
  }
  return false;
}
/**
 * Sana fase Por notificar sin designado / con fechaAtendida de proyección:
 * fija notificar_por al proyectista y reabre su deuda (sale de Atendidas → Por notificar).
 * También corrige el eco del atajo que dejaba VITAL/encargado por selector vacío.
 * No escribe Firestore; el caller persiste si cambió.
 */
function repararTramiteNotificarPorSiFalta(t){
  if(!t||t.eliminada)return false;
  if(typeof taskFirmaEnPorNotificar!=='function'||!taskFirmaEnPorNotificar(t))return false;
  const wf0=typeof getTaskFirmaWf==='function'?getTaskFirmaWf(t):(t.firmaWf||{});
  if(wf0&&wf0.notificacion_reportada)return false;
  if(/cerrad/i.test(String((wf0&&wf0.fase)||'')))return false;
  let changed=false;
  let nPor=String((wf0&&wf0.notificar_por)||'').trim();
  const proy=tramiteProyectistaNotificarDefault(t);
  const eq=typeof agendaNorm==='function'
    ?function(a,b){return agendaNorm(a)===agendaNorm(b);}
    :function(a,b){return String(a||'').trim().toLowerCase()===String(b||'').trim().toLowerCase();}
  // Atajo firmado → Por notificar: si quedó VITAL/encargado y hay proyectista distinto, devolver deuda al proyectista.
  const vinoAtajo=!!(wf0&&wf0.firma_director&&wf0.firma_director.atajo_desde_revision)
    ||(Array.isArray(t.historial)&&t.historial.some(function(h){return h&&h.tipo==='atajo_firmado_revision';}));
  if(proy&&nPor&&!eq(nPor,proy)&&vinoAtajo&&tramiteNotificarPorEsInstitucional(nPor,t)&&!wf0.notif_sin_plazo){
    nPor=proy;
    t.firmaWf=Object.assign({},wf0,{notificar_por:nPor,notificar_por_propuesto:nPor});
    changed=true;
  }
  if(!nPor){
    nPor=tramiteResolverNotificarPor(t,'');
    if(nPor){
      t.firmaWf=Object.assign({},wf0,{
        notificar_por:nPor,
        notificar_por_propuesto:String((wf0&&wf0.notificar_por_propuesto)||'').trim()||nPor
      });
      changed=true;
    }
  }
  if(!nPor)return changed;
  const before=JSON.stringify({
    fa:t.fechaAtendida,est:t.estado,np:(t.firmaWf&&t.firmaWf.notificar_por)||'',
    asig:(t.asignados||[]).map(function(a){return a&&[a.nombre,a.estado,a.fechaAtendida];})
  });
  if(typeof tramiteSincronizarParticipacionPostAprobacionFirma==='function')
    tramiteSincronizarParticipacionPostAprobacionFirma(t);
  if(String(t.fechaAtendida||'').trim()){t.fechaAtendida='';changed=true;}
  if(String(t.estado||'')==='Atendida'){t.estado='En ejecución';changed=true;}
  if(typeof syncTaskAggregateState==='function')syncTaskAggregateState(t);
  // Tras sync con notificador pendiente no debe quedar Atendida agregada
  if(typeof taskFirmaEnPorNotificar==='function'&&taskFirmaEnPorNotificar(t)){
    if(String(t.fechaAtendida||'').trim()){t.fechaAtendida='';changed=true;}
    if(String(t.estado||'')==='Atendida'){t.estado='En ejecución';changed=true;}
  }
  const after=JSON.stringify({
    fa:t.fechaAtendida,est:t.estado,np:(t.firmaWf&&t.firmaWf.notificar_por)||'',
    asig:(t.asignados||[]).map(function(a){return a&&[a.nombre,a.estado,a.fechaAtendida];})
  });
  if(before!==after)changed=true;
  return changed;
}
window.repararTramiteNotificarPorSiFalta=repararTramiteNotificarPorSiFalta;
window.tramiteNotificarPorEsInstitucional=tramiteNotificarPorEsInstitucional;
function taskFirmaEnRevisionFinalNotif(t){
  const f=taskFirmaFase(t);
  return f===(typeof PQRS_WF!=='undefined'?PQRS_WF.REVISION_FINAL:'revision_final_nca');
}
/** Oficina dueña de un documento de firma (oficios de RN/OAP/Admin/Secretaría, no PQRSD). */
function tramiteFirmaOficinaId(t){
  if(!t)return'';
  const ofi=String(t.oficina||'').trim();
  if(ofi)return ofi;
  if(t.origen==='oficina_firma'&&t.depto&&typeof OFICINAS_DEGUV!=='undefined'&&OFICINAS_DEGUV.some(function(o){return o.id===t.depto;}))
    return String(t.depto);
  return'';
}
/** Documento/comunicado creado desde oficinas / Secretaría (paleta Respondidas / Firmados Director). */
function taskEsDocumentoComunicadoOficina(t){
  if(!t)return false;
  if(String(t.origen||'').trim()==='oficina_firma')return true;
  const wf=(typeof getTaskFirmaWf==='function'?getTaskFirmaWf(t):(t.firmaWf||{}))||{};
  if(wf.doc_comunicado_oficina||wf.oficina_doc_comunicado)return true;
  const ofi=String(t.oficina||tramiteFirmaOficinaId(t)||'').trim();
  if(!t.sinExpediente||!ofi)return false;
  if(ofi==='secretaria')return true;
  if(typeof OFICINAS_DEGUV!=='undefined'&&OFICINAS_DEGUV.some(function(o){return o&&o.id===ofi;}))return true;
  return false;
}
window.taskEsDocumentoComunicadoOficina=taskEsDocumentoComunicadoOficina;
/** Oficinas RN/OAP/Admin/Secretaría: entregar oficios no-PQRSD a firma del Director. */
function puedeEntregarOficinaParaFirma(){
  if(typeof esAdministrador==='function'&&esAdministrador()&&typeof esModoOficinaDeguv==='function'&&esModoOficinaDeguv()&&typeof deptoActivo!=='undefined'&&deptoActivo!=='ds_deguv')return true;
  if(typeof esModoOficinaDeguv==='function'&&esModoOficinaDeguv()&&typeof deptoActivo!=='undefined'&&deptoActivo!=='ds_deguv')return true;
  if(typeof esSecretaria==='function'&&esSecretaria())return true;
  return false;
}
/** Oficina puede gestionar firma/notificación de su propio documento (no PQRSD). */
function tramitePuedeGestionarComoOficina(t){
  if(!t||!puedeEntregarOficinaParaFirma())return false;
  const ofi=tramiteFirmaOficinaId(t);
  if(!ofi)return false;
  const act=typeof getPqrsOficinaActiva==='function'?String(getPqrsOficinaActiva()||'').trim():String(typeof deptoActivo!=='undefined'?deptoActivo:'');
  return ofi===act;
}
/** VITAL o Encargado del depto de la actividad pueden notificar por correo. */
function tramitePuedeNotificarCorreo(t){
  if(typeof esCargoVital==='function'&&esCargoVital())return true;
  if(typeof esAdministrador==='function'&&esAdministrador())return true;
  if(tramitePuedeGestionarComoOficina(t))return true;
  const depto=String((t&&t.depto)||(typeof deptoActivo!=='undefined'?deptoActivo:'')||'guaviare').trim()||'guaviare';
  if(typeof esEncargadoDeptoUsuario==='function'&&esEncargadoDeptoUsuario(depto))return true;
  if(typeof esVistaActividadesDepto==='function'&&esVistaActividadesDepto()){
    const enc=typeof getEncargadoDepto==='function'?String(getEncargadoDepto(depto)||'').trim():'';
    const yo=typeof responsableActivo!=='undefined'?String(responsableActivo||'').trim():'';
    if(enc&&yo&&typeof agendaNorm==='function'&&agendaNorm(enc)===agendaNorm(yo))return true;
    if(enc&&!yo)return true; // vista depto del encargado
  }
  const enc=typeof getEncargadoDepto==='function'?String(getEncargadoDepto(depto)||'').trim():'';
  const yo=typeof responsableActivo!=='undefined'?String(responsableActivo||'').trim():'';
  if(enc&&yo&&typeof agendaNorm==='function'&&agendaNorm(enc)===agendaNorm(yo))return true;
  return false;
}
/**
 * Encargado / NCA / VITAL (no responsable ni oficina): si él notifica,
 * cierra a atendida. No pasa por «Por revisar» su propia notificación.
 */
function tramiteEncargadoNotificaCierraDirecto(t){
  if(typeof esModoResponsable==='function'&&esModoResponsable())return false;
  if(typeof esModoOficinaDeguv==='function'&&esModoOficinaDeguv())return false;
  if(typeof esAdministrador==='function'&&esAdministrador())return true;
  if(typeof esNcaDeguv==='function'&&esNcaDeguv())return true;
  if(typeof esCargoVital==='function'&&esCargoVital())return true;
  if(typeof esVistaActividadesDepto==='function'&&esVistaActividadesDepto())return true;
  if(t&&typeof tramitePuedeNotificarCorreo==='function'&&tramitePuedeNotificarCorreo(t)
    &&!(typeof esModoResponsable==='function'&&esModoResponsable()))return true;
  return false;
}
window.tramiteEncargadoNotificaCierraDirecto=tramiteEncargadoNotificaCierraDirecto;
function tramiteHtmlCuerpoNotifConDocs(e,t,cuerpo,opts){
  opts=opts||{};
  const docsNotif=typeof collectDocsParaNotificacionCorreo==='function'
    ?collectDocsParaNotificacionCorreo(e&&e._sin_expediente?null:e,t):[];
  const docsConLink=(docsNotif||[]).filter(function(d){
    return d&&(d.driveLink||d.previewLink||d.url||d.fileId||d.driveFileId)
      &&d.tipo!=='soporte_notificacion'&&d.tipo!=='soporte_respuesta'&&d.tipo!=='notificacion_soporte';
  });
  let linksHtml='';
  if(docsConLink.length){
    linksHtml='<hr><p><strong>Documentos</strong> (enlace Drive):</p>';
    docsConLink.forEach(function(d,di){
      let href=String(d.driveLink||d.previewLink||d.url||'').trim();
      if(!href&&(d.fileId||d.driveFileId))
        href='https://drive.google.com/file/d/'+encodeURIComponent(d.fileId||d.driveFileId)+'/view';
      if(!href)return;
      const nom=escAttr(typeof etiquetaDocNotifPublica==='function'
        ?etiquetaDocNotifPublica(d,di)
        :(d.nombre||d.label||d.driveFilename||'Documento'));
      linksHtml+='<p>📎 <a href="'+escAttr(href)+'">'+nom+'</a></p>';
    });
  }
  const expId=(e&&e._exp)||'';
  const modoHtml=String(opts.modo||(opts.interna||opts.entidad?'traslado':'')||'').trim();
  const cuerpoHtml=typeof pqrsCuerpoSegunModoCorreo==='function'?pqrsCuerpoSegunModoCorreo(cuerpo,modoHtml):(cuerpo||'');
  const bloque=modoHtml==='resp_entidad'&&expId&&typeof pqrsCorreoHtmlBloqueTramite==='function'
    ?pqrsCorreoHtmlBloqueTramite(expId)
    :((!modoHtml||modoHtml==='solicitante')&&!opts.interna&&!opts.entidad&&expId&&typeof pqrsCorreoHtmlBloqueConsulta==='function'?pqrsCorreoHtmlBloqueConsulta(expId):'');
  const htmlBody='<div style="font-family:sans-serif;font-size:14px;line-height:1.5;white-space:pre-wrap">'+escAttr(cuerpoHtml||'').replace(/\n/g,'<br>')+'</div>'+
    linksHtml+
    bloque+
    (typeof pqrsCorreoHtmlPieInstitucional==='function'?pqrsCorreoHtmlPieInstitucional():'');
  return{htmlBody:htmlBody,docsConLink:docsConLink};
}
function tramiteCorreoQuedoEnEnviados(sent){
  if(!sent)return false;
  const id=String(sent.messageId||sent.id||(sent.raw&&(sent.raw.id||sent.raw.messageId))||'').trim();
  return !!id;
}
/** Quién puede abrir el modal «Notificar» de un trámite en Por notificar. */
function tramitePuedeNotificar(t){
  if(!t||t.eliminada)return false;
  if(!taskFirmaEnPorNotificar(t)&&!taskFirmaEnRevisionFinalNotif(t))return false;
  if(typeof esDirectorDsDeguv==='function'&&esDirectorDsDeguv())return false;
  if(tramitePuedeGestionarComoOficina(t))return true;
  if(taskFirmaEnRevisionFinalNotif(t)){
    return !!(typeof esNcaDeguv==='function'&&esNcaDeguv())
      ||(typeof esAdministrador==='function'&&esAdministrador())
      ||(typeof esVistaActividadesDepto==='function'&&esVistaActividadesDepto())
      ||tramitePuedeNotificarCorreo(t);
  }
  if(typeof esCargoVital==='function'&&esCargoVital())return true;
  if(typeof esAdministrador==='function'&&esAdministrador())return true;
  if(typeof esNcaDeguv==='function'&&esNcaDeguv())return true;
  if(typeof esVistaActividadesDepto==='function'&&esVistaActividadesDepto())return true;
  const wf=getTaskFirmaWf(t);
  const notifPor=String(wf.notificar_por||'').trim();
  if(typeof esModoResponsable==='function'&&esModoResponsable()&&typeof responsableActivo!=='undefined'&&responsableActivo){
    // Solo si está designado como notificador (sin designación → solo «Atendidas»)
    if(!notifPor)return false;
    if(typeof agendaNorm==='function')return agendaNorm(notifPor)===agendaNorm(responsableActivo);
    return notifPor===responsableActivo;
  }
  return false;
}
/** Responsable diligenció el correo de notificación: pendiente de que el encargado apruebe y envíe. */
function tramiteNotifCorreoPropuesta(t){
  if(!t||!taskFirmaEnRevisionFinalNotif(t))return false;
  const wf=getTaskFirmaWf(t);
  return !!(wf.notificacion_reportada&&wf.notificacion_reportada.correo_propuesta);
}
function tramiteNotifCorreoDefaults(e,t,wf){
  wf=wf||getTaskFirmaWf(t);
  return{
    asunto:String(wf.email_subject||wf.asunto||'').trim()||(t.sinExpediente
      ?('Documento aprobado — '+(t.actividad||t.desc||t.codigo||'actividad'))
      :('Documento aprobado — expediente '+((e&&e._exp)||''))),
    cuerpo:String(wf.cuerpo||wf.email_body||'').trim()||(t.sinExpediente
      ?('Estimado(a),\n\nLe informamos que el documento de la actividad «'+(t.actividad||t.desc||'')+'» ha sido aprobado y notificado.')
      :('Estimado(a),\n\nLe informamos que el documento de la actividad «'+(t.actividad||t.desc||'')+'» del expediente '+((e&&e._exp)||'')+' ha sido aprobado y notificado.\n\nPuede consultarlo en la consulta ciudadana de la Corporación CDA.'))
  };
}
/** Campos Para / Cc / Cco / Asunto / Mensaje (ids tramite-notif-*) que lee submitTramiteNotificar. */
function tramiteNotifCorreoCamposHtml(e,t,wf){
  wf=wf||getTaskFirmaWf(t);
  const def=tramiteNotifCorreoDefaults(e,t,wf);
  const sug=typeof htmlCorreosSugeridosNotificacion==='function'?htmlCorreosSugeridosNotificacion(e&&!e._sin_expediente?e:null,t):'';
  return sug+
    '<div class="fld" style="margin-bottom:6px"><label>Para <span class="req-star">*</span></label><input type="text" id="tramite-notif-to" class="sst-email-chips" value="'+escAttr(String(wf.email_to||'').trim())+'" placeholder="correo1@ejemplo.com, …"></div>'+
    '<div class="fld" style="margin-bottom:6px"><label>Cc (opcional)</label><input type="text" id="tramite-notif-cc" class="sst-email-chips" value="'+escAttr(String(wf.email_cc||'').trim())+'"></div>'+
    '<div class="fld" style="margin-bottom:6px"><label>Cco (opcional)</label><input type="text" id="tramite-notif-bcc" class="sst-email-chips" value="'+escAttr(String(wf.email_bcc||'').trim())+'"></div>'+
    '<div class="fld" style="margin-bottom:6px"><label>Asunto</label><input type="text" id="tramite-notif-asunto" value="'+escAttr(def.asunto)+'"></div>'+
    '<div class="fld" style="margin-bottom:8px">'+(typeof htmlCorreoPulirLabelRow==='function'
      ?htmlCorreoPulirLabelRow('Mensaje','tramite-notif-cuerpo')
      :'<label>Mensaje</label>')+
    '<textarea spellcheck="true" id="tramite-notif-cuerpo" style="min-height:100px;width:100%;padding:6px;border:1px solid var(--bd);border-radius:var(--r);font-size:12px">'+escAttr(def.cuerpo)+'</textarea></div>';
}
window.tramiteNotifCorreoPropuesta=tramiteNotifCorreoPropuesta;
window.tramiteNotifCorreoCamposHtml=tramiteNotifCorreoCamposHtml;
function taskFirmaEstadoUi(t){
  // En papelera no sigue «X Firmar»: Consulta la mostraba como si aún esperara firma.
  if(!t||t.eliminada)return null;
  if(!taskEnFlujoFirmaTramite(t)&&!taskFirmaFase(t)&&!taskFirmaEnRevisionFinalNotif(t))return null;
  const f=taskFirmaFase(t);
  const wf=getTaskFirmaWf(t);
  const subPend=typeof _actEstSubPendienteUi==='function'?_actEstSubPendienteUi:function(s){return{sub:s,subFg:'#a16207',subBg:'#fef9c3'};};
  const est=typeof estadoTask==='function'?estadoTask(t):String(t.estado||'');
  const notifDev=!!(wf.notificacion_devuelta||wf._notif_devuelta_corregir);
  if(est==='Por corregir'&&(notifDev||taskFirmaEnRevisionFinalNotif(t)||(taskFirmaEnPorNotificar(t)&&notifDev))){
    const n=typeof taskCountDevolucionesNotifCorreccion==='function'?taskCountDevolucionesNotifCorreccion(t):(typeof taskCountDevolucionesCorreccion==='function'?taskCountDevolucionesCorreccion(t):0);
    return Object.assign({lbl:'✓ Notificada',bg:'var(--gnl)',fg:'var(--gn)'},subPend('X Corregir'),{subCount:n});
  }
  if(taskFirmaEnParaFirma(t)||taskFirmaEnPorFirmar(t)){
    if(taskFirmaEnPorFirmar(t)&&taskFirmaEsFirmadoPendiente(t))
      return Object.assign({lbl:'✓ Firmada',bg:'var(--gnl)',fg:'var(--gn)'},subPend('X Notificar'));
    if(wf.impreso&&wf.impreso.en)
      return Object.assign({lbl:'✓ Revisada',bg:'var(--gnl)',fg:'var(--gn)'},subPend('X Firmar'));
    return Object.assign({lbl:'✓ Revisada',bg:'var(--gnl)',fg:'var(--gn)'},subPend('X Imprimir'));
  }
  if(taskFirmaEnPorNotificar(t))
    return Object.assign({lbl:'✓ Firmada',bg:'var(--gnl)',fg:'var(--gn)'},subPend('X Notificar'));
  if(taskFirmaEnRevisionFinalNotif(t))
    return Object.assign({lbl:'✓ Notificada',bg:'var(--gnl)',fg:'var(--gn)'},subPend('X Revisar'));
  if(f==='cerrada_atendida'||f==='cerrada'||(typeof PQRS_WF!=='undefined'&&f===PQRS_WF.CERRADA)){
    // Documento/comunicado de oficina: estado simple «Atendida» (no dual Revisada/Notificada de trámites)
    if(typeof taskEsDocumentoComunicadoOficina==='function'?taskEsDocumentoComunicadoOficina(t):(t&&t.origen==='oficina_firma'))
      return{lbl:'✓ Atendida',bg:'var(--gnl)',fg:'var(--gn)'};
    return{lbl:'✓ Revisada',bg:'var(--gnl)',fg:'var(--gn)',sub:'✓ Notificada',subFg:'var(--gn)'};
  }
  // Cerrado por estado/notificación aunque la fase venga incompleta
  if((typeof taskEsDocumentoComunicadoOficina==='function'?taskEsDocumentoComunicadoOficina(t):(t&&t.origen==='oficina_firma'))
    &&(est==='Atendida'||(typeof taskFirmaEsNotificada==='function'&&taskFirmaEsNotificada(t))))
    return{lbl:'✓ Atendida',bg:'var(--gnl)',fg:'var(--gn)'};
  return null;
}
/**
 * Marca como atendida la participación de quienes proyectaron (trámite/libre),
 * excepto el notificador designado en fase de notificación.
 */
function tramiteSincronizarParticipacionPostAprobacionFirma(t){
  if(!t||!(typeof taskEnFlujoFirmaTramite==='function'?taskEnFlujoFirmaTramite(t):!!taskFirmaFase(t)))return;
  if(typeof normalizeTask==='function')normalizeTask(t);
  if(typeof migrateLegacyAsignados==='function')migrateLegacyAsignados(t);
  let wf=getTaskFirmaWf(t);
  const enNotif=typeof taskFirmaEnPorNotificar==='function'&&taskFirmaEnPorNotificar(t);
  let notifPor=String(wf.notificar_por||'').trim();
  // Fase Por notificar sin designado: fijar proyectista (no dejar deuda huérfana).
  if(enNotif&&!notifPor&&typeof tramiteResolverNotificarPor==='function'){
    notifPor=tramiteResolverNotificarPor(t,'');
    if(notifPor){
      t.firmaWf=Object.assign({},wf,{
        notificar_por:notifPor,
        notificar_por_propuesto:String(wf.notificar_por_propuesto||'').trim()||notifPor
      });
      wf=getTaskFirmaWf(t);
    }
  }
  const hoyStr=typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10);
  const nombres=new Set();
  (t.responsables||[]).forEach(function(n){if(n)nombres.add(String(n).trim());});
  if(wf.entregado_por)nombres.add(String(wf.entregado_por).trim());
  // Quien notificará debe figurar como asignado para ver chat/notas/organizar y la deuda
  if(enNotif&&notifPor){
    nombres.add(notifPor);
    if(Array.isArray(t.responsables)&&!t.responsables.some(function(n){return typeof agendaNorm==='function'?agendaNorm(n)===agendaNorm(notifPor):n===notifPor;}))
      t.responsables=t.responsables.concat([notifPor]);
  }
  nombres.forEach(function(n){
    if(!n)return;
    const a=typeof ensureAsignado==='function'?ensureAsignado(t,n):null;
    if(!a)return;
    const esNotif=enNotif&&notifPor&&typeof agendaNorm==='function'&&agendaNorm(notifPor)===agendaNorm(n);
    if(esNotif){
      // Designado a notificar: sale de Atendidas → deuda en Por notificar
      a.fechaAtendida='';
      if(a.estado==='atendido')a.estado=a.fechaReportada?'por_verificar':'pendiente';
      else if(!a.estado||a.estado==='atendido')a.estado=a.fechaReportada?'por_verificar':'pendiente';
    }else{
      if(!a.fechaReportada)a.fechaReportada=hoyStr;
      a.fechaAtendida=a.fechaAtendida||hoyStr;
      a.estado='atendido';
    }
  });
  // No cerrar el agregado mientras la notificación siga abierta
  if(enNotif&&notifPor){
    t.fechaAtendida='';
    if(String(t.estado||'')==='Atendida')t.estado='En ejecución';
  }
  t._firma_proyeccion_atendida=true;
  if(!Array.isArray(t.historial))t.historial=[];
  if(!t.historial.some(function(h){return h&&h.tipo==='firma_proyeccion_atendida';})){
    t.historial.push({
      tipo:'firma_proyeccion_atendida',
      fecha:hoyStr,
      por:typeof taskComentarioAutor==='function'?taskComentarioAutor():'',
      nota:'Proyección aprobada — participación atendida; flujo firma/notif sigue abierto'
    });
  }
}

function getTareasTramiteFirmaPorFase(matchFn){
  const out=[];
  (typeof exps!=='undefined'?exps:[]).forEach(function(e){
    if(!e)return;
    const esPq=typeof esPqrsSecretaria==='function'&&esPqrsSecretaria(e);
    if(!esPq&&typeof esTramitePqrs==='function'&&esTramitePqrs(e._tramite))return;
    (e.tasks||[]).forEach(function(t){
      if(!t||t.eliminada||!taskEnFlujoFirmaTramite(t))return;
      if(esPq&&!(typeof taskPqrsActividadPosCierre==='function'&&taskPqrsActividadPosCierre(t,e)))return;
      if(matchFn&&!matchFn(t,e))return;
      const tramObj=typeof getTram==='function'?getTram(e._tramite,e):null;
      const nt=typeof normalizeTask==='function'?normalizeTask(Object.assign({},t,{
        codigo:e._exp,exp:e._exp,
        tram:tramObj?tramObj.nombre:(e._tramite||''),
        nombre:typeof getNom==='function'?getNom(e):'',
        depto:e._depto
      })):t;
      out.push(nt);
    });
  });
  // Actividades sin expediente en el mismo flujo de firma
  (typeof actividadesLibres!=='undefined'?actividadesLibres:[]).forEach(function(raw){
    const t=typeof normalizeActLibre==='function'?normalizeActLibre(raw):(raw||{});
    if(!t||t.eliminada||!taskEnFlujoFirmaTramite(t))return;
    const eStub=tramiteFirmaExpCtx(t,t.codigo);
    if(matchFn&&!matchFn(t,eStub))return;
    const nt=typeof normalizeTask==='function'?normalizeTask(Object.assign({},t,{
      codigo:t.codigo,exp:t.codigo,
      tram:'Actividad',
      nombre:'(Sin expediente)',
      depto:t.depto||'',
      sinExpediente:true
    })):Object.assign({},t,{exp:t.codigo,sinExpediente:true});
    out.push(nt);
  });
  return out;
}

function taskRequiereFirmaEffective(t,expId){
  if(!t)return false;
  if(t.requiereFirma===true)return true;
  if(t.requiereFirma===false)return false;
  const e=tramiteFirmaExpCtx(t,expId||t.exp||t.codigo);
  return resolveActividadRequiereFirma(t.actividad||t.desc||'',(e&&e._depto)||t.depto);
}

/** Checkbox + botones de firma en la barra de verificación de trámite. */
function renderTramiteFirmaVerifyExtrasHtml(expId,taskId,t){
  if(!t)return'';
  if(typeof getTaskSolicitudPendiente==='function'&&getTaskSolicitudPendiente(t))return'';
  const e=tramiteFirmaExpCtx(t,expId);
  if(typeof expPqrsBloqueaFlujoTramite==='function'&&expPqrsBloqueaFlujoTramite(e,t))return'';
  if(taskEnFlujoFirmaTramite(t)){
    return renderTramiteFirmaGestionHtml(expId,taskId,t);
  }
  // Libres: la decisión (imprimir / firma / cerrar) va en renderTaskVerifyBarHtml
  if(t.sinExpediente)return'';
  const wf=getTaskFirmaWf(t);
  let selNotif='';
  if(typeof _pqrsOpcionesNotificadorHtml==='function'&&e){
    selNotif=_pqrsOpcionesNotificadorHtml(e,wf,wf.notificar_por||wf.notificar_por_propuesto||'',{modo:'revision',id:'tramite-notif-por-sel',todosResponsables:true,deptoId:e._depto});
  }
  if(!selNotif)return'';
  return '<div style="margin-bottom:10px;padding:8px;background:var(--sf);border:1px solid var(--bd);border-radius:var(--r)">'+
    selNotif+
    '</div>';
}

function renderTramiteFirmaGestionHtml(expId,taskId,t){
  const wf=getTaskFirmaWf(t);
  const ui=taskFirmaEstadoUi(t)||{};
  let btns='';
  const eid=escAttr(expId),tid=escAttr(taskId);
  if(taskFirmaEnParaFirma(t)||taskFirmaEnPorFirmar(t)){
    const enPorFirmar=taskFirmaEnPorFirmar(t);
    const puedeImp=typeof pqrsPuedeFlujoPorImprimir==='function'&&pqrsPuedeFlujoPorImprimir();
    if(puedeImp){
      if(typeof actImpresoCheckBtnHtml==='function')
        btns+=actImpresoCheckBtnHtml(wf.impreso,"tramiteMarcarImpreso('"+eid+"','"+tid+"')")+' ';
      else{
        const imp=!!(wf.impreso&&wf.impreso.en);
        btns+='<button type="button" class="btn bsm bic act-ico act-impreso-btn'+(imp?' act-impreso-on':'')+'" onclick="tramiteMarcarImpreso(\''+eid+'\',\''+tid+'\')" title="'+(imp?'Desmarcar impreso':'Marcar como impreso')+'">'+(imp?'<span class="act-agenda-check" aria-hidden="true">✓</span>':'')+'🖨️</button> ';
      }
    }else if(!enPorFirmar) btns+='<span style="font-size:11px;color:var(--tx2)">Pendiente VITAL / encargado</span> ';
    if(enPorFirmar){
      if(taskFirmaEsFirmadoPendiente(t)){
        btns+='<button type="button" class="btn bsm bp" onclick="tramitePasarAPorNotificar(\''+eid+'\',\''+tid+'\')">📬 Pasar a por notificar</button> ';
      }else if(typeof pqrsPuedeFirmarDirector==='function'&&pqrsPuedeFirmarDirector({})){
        btns+='<button type="button" class="btn bsm bp" style="background:#0d5c2e;border-color:#0d5c2e" onclick="tramiteMarcarFirmadoFisico(\''+eid+'\',\''+tid+'\')">🖊 Marcar firmado</button> ';
      }else{
        btns+='<button type="button" class="btn bsm" onclick="tramiteMarcarFirmadoFisico(\''+eid+'\',\''+tid+'\')">⬆ Cargar / marcar firmado</button> ';
      }
    }
  }else if(taskFirmaEnPorNotificar(t)){
    if(typeof tramitePuedeNotificar==='function'?tramitePuedeNotificar(t):true)
      btns+='<button type="button" class="btn bsm bp" onclick="openTramiteNotificarModal(\''+eid+'\',\''+tid+'\')">📬 Notificar ciudadano</button> ';
    else{
      const quien=String(wf.notificar_por||'').trim();
      btns+='<span class="bdg" style="background:#185fa522;color:var(--bl);font-size:10px">📬 '+(quien?'Notifica: '+escAttr(quien):'Por notificar')+'</span> ';
    }
  }else if(taskFirmaEnRevisionFinalNotif(t)){
    if(tramitePuedeNotificar(t))
      btns+='<button type="button" class="btn bsm bp" style="background:var(--gn);border-color:var(--gn)" onclick="openTaskCommentsModal(\''+eid+'\',\''+tid+'\',{revisarEntrega:true})">🧐 Revisar entrega</button> ';
    else btns+='<span style="font-size:11px;color:var(--tx2)">Pendiente revisión del departamento</span> ';
  }
  const e=tramiteFirmaExpCtx(t,expId);
  let selNotif='';
  if(typeof _pqrsOpcionesNotificadorHtml==='function'&&e&&(taskFirmaEnParaFirma(t)||taskFirmaEnPorFirmar(t))){
    selNotif=_pqrsOpcionesNotificadorHtml(e,wf,wf.notificar_por||wf.notificar_por_propuesto||'',{modo:'firma',id:'tramite-notif-por-sel',todosResponsables:true,deptoId:e._depto});
  }
  return '<div class="task-cmt-form" style="padding:.65rem;border:1px solid #0d5c2e;border-radius:var(--r);background:#0d5c2e12;margin-bottom:10px">'+
    '<div style="font-size:12px;font-weight:600;margin-bottom:6px;color:#0d5c2e">🖊 Flujo de firma (trámite) · '+escAttr(ui.lbl||taskFirmaFase(t))+'</div>'+
    '<div style="font-size:11px;color:var(--tx2);margin-bottom:8px">El documento no se publica en consulta ciudadana ni se envía correo hasta notificar.</div>'+
    selNotif+
    '<div class="fx" style="gap:8px;flex-wrap:wrap">'+btns+'</div></div>';
}

async function tramiteEnviarAFirmaDesdeRevision(expId,taskId,opts){
  opts=opts||{};
  if(window._tramiteEnviarFirmaBusy)return;
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  if(!t){notif('Actividad no encontrada','err');return;}
  const e=tramiteFirmaExpCtx(t,expId);
  if(typeof expPqrsBloqueaFlujoTramite==='function'&&expPqrsBloqueaFlujoTramite(e,t)){notif('Use el flujo PQRSD','err');return;}
  const refId=t.sinExpediente?(t.codigo||expId):expId;
  // Liberar Por corregir DENTRO del mismo mutate de firma (abajo): un solo persist.
  // Un liberar+persist previo dejaba eco «Por verificar» sin firmaWf que, con historial
  // de ajuste_soporte, volvía a Por revisar minutos después (SAN-00052-24).
  // opts.modo: 'imprimir' | 'firma' — ambos van a «Por firmar» (impreso se marca con 🖨️ en paleta)
  const modo=String(opts.modo||opts.fase||'').trim().toLowerCase();
  const esImprimir=modo==='imprimir'||modo==='para_firma'||modo==='por_imprimir';
  const esFirmaAtajo=modo==='firma'||modo==='por_firmar'||modo==='atajo';
  const omitNotifEnAprobacion=!!opts.omitNotificadorEnAprobacion||esImprimir;
  let notifPor='';
  if(!omitNotifEnAprobacion){
    const sel=document.getElementById('tramite-notif-por-sel')||document.getElementById('pqrs-notif-por-sel');
    if(sel)notifPor=String(sel.value||'').trim();
    if(!notifPor&&typeof pqrsResolverNotificadorCorreo==='function')
      notifPor=pqrsResolverNotificadorCorreo((e&&e._depto)||t.depto||'guaviare','');
  }
  const faseDest=(typeof PQRS_WF!=='undefined'?PQRS_WF.POR_FIRMAR:'por_firmar');
  window._tramiteEnviarFirmaBusy=true;
  const okMsg='🖨️ En «Por firmar» — marque 🖨️ cuando esté impreso'
    +(omitNotifEnAprobacion?'':(notifPor?' · Notificará: '+notifPor:''));
  try{
  if(typeof sstCargaShow==='function'){
    sstCargaShow({
      title:'Procesando aprobación',
      message:esImprimir?'Aprobando y pasando a Por firmar…':'Enviando a Por firmar…',
      sub:'Renombrando documento en Drive…',
      pct:null
    });
  }
  if(typeof driveRenombrarSoporteActivoExp==='function'){
    try{await driveRenombrarSoporteActivoExp(refId,taskId,'por_firmar');}catch(err){console.warn('tramite firma rename:',err);}
  }
  if(typeof sstCargaProgress==='function')sstCargaProgress(72,'Actualizando actividad…');
  const ok=mutateTask(refId,taskId,function(tk){
    if(typeof aplicarLiberarPorCorregirEnTask==='function')aplicarLiberarPorCorregirEnTask(tk);
    tk.requiereFirma=true;
    try{
      if(typeof confirmarRegistroPendienteDeEntrega==='function'){
        const eConf=(e&&!e._sin_expediente)?e:null;
        confirmarRegistroPendienteDeEntrega(eConf,tk);
      }
    }catch(errConf){}
    const prev=getTaskFirmaWf(tk);
    const patch={
      fase:faseDest,
      notificar_por:omitNotifEnAprobacion?'':(notifPor||prev.notificar_por||''),
      notificar_por_propuesto:omitNotifEnAprobacion?(prev.notificar_por_propuesto||''):(notifPor||prev.notificar_por_propuesto||''),
      canal:prev.canal||(prev.notif_correo_entrega===false?'presencial':(tk.notifCorreoEntrega===false?'presencial':'correo')),
      enviado_firma_en:new Date().toISOString(),
      enviado_firma_por:typeof taskComentarioAutor==='function'?taskComentarioAutor():'',
      impreso:null,
      firma_fisica:null,
      firma_director:null
    };
    if(esFirmaAtajo&&!esImprimir){
      patch.listo_firma={por:taskComentarioAutor(),en:new Date().toISOString(),atajo_digital:true};
    }
    tk.firmaWf=Object.assign({},prev,patch);
    if(tk.estado==='Por verificar'||tk.estado==='Por corregir')tk.estado='En ejecución';
    // Marca de proyección aprobada: si un eco pierde firmaWf, no debe volver a «Por revisar»
    const fechaApr=typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10);
    tk._firma_proyeccion_atendida=true;
    tk.ultimaRevisionDepto={
      tipo:'aprobada',fecha:fechaApr,ts:Date.now(),
      por:typeof taskComentarioAutor==='function'?taskComentarioAutor():'',
      nota:esImprimir?'Aprobada — enviada a Por firmar (imprimir)':'Aprobada — enviada a Por firmar'
    };
    if(!Array.isArray(tk.historial))tk.historial=[];
    tk.historial.push({
      tipo:'enviar_firma',
      fecha:fechaApr,
      ts:Date.now(),
      por:taskComentarioAutor(),
      nota:esImprimir?'Enviado a «Por firmar» (pendiente impresión)':'Enviado a «Por firmar» (Director)'
    });
    tramiteSincronizarParticipacionPostAprobacionFirma(tk);
    if(typeof syncTaskAggregateState==='function')syncTaskAggregateState(tk);
  });
  if(ok){
    if(typeof clearAltaResponsableAlAprobarDocumento==='function'&&!t.sinExpediente)
      clearAltaResponsableAlAprobarDocumento(refId,{force:true});
    // Confirmar en Firestore antes de repintar: otra PC debe ver lo mismo (no solo localStorage).
    let persistOk=true;
    try{
      const ePers=(!t.sinExpediente&&typeof getExpById==='function')?getExpById(refId):null;
      if(ePers&&typeof persistExpedienteGranularAsync==='function')await persistExpedienteGranularAsync(ePers);
      else if(ePers&&typeof persistExpedienteGranular==='function')await persistExpedienteGranular(ePers);
      else if(t.sinExpediente){
        // ACT-GV / libres: no basta saveGlobalFirestore (puede guardar índice sin la lista).
        const persistLib=typeof persistActividadesLibresFirestore==='function'
          ?persistActividadesLibresFirestore
          :null;
        if(persistLib){
          persistOk=!!(await persistLib());
        }else if(typeof saveGlobalFirestore==='function'){
          await saveGlobalFirestore();
          persistOk=window._lastGlobalLibresWritten!==false;
        }
        if(!persistOk){
          if(typeof sstCargaHide==='function')sstCargaHide();
          notif('No se pudo guardar en Firebase la actividad en Por firmar. Reintente; no cierre hasta ver confirmación.','err');
          return;
        }
      }
    }catch(errP){
      console.warn('tramiteEnviarAFirma persist:',errP);
      if(t.sinExpediente){
        if(typeof sstCargaHide==='function')sstCargaHide();
        notif('Error al guardar en Firebase: '+String(errP&&errP.message||errP).slice(0,100),'err');
        return;
      }
    }
    if(typeof sstCargaDone==='function'){
      sstCargaDone({title:'Listo',message:okMsg,autoCloseMs:2000,holdMs:260});
    }else notif(okMsg,'ok');
    if(opts.keepOpen&&typeof taskReviewRefreshModal==='function'){
      if(opts.closeSide&&typeof taskReviewCloseSidePanel==='function')taskReviewCloseSidePanel();
      taskReviewRefreshModal(refId,taskId,opts.closeSide?'doc':'decision');
    }else{
      closeTaskModal();
      // Mantenerse en Por revisar solo para seguir el lote; la actividad ya no debe listarse ahí
      if(opts.mantenerPaletaPorRevisar){
        try{if(typeof setActFiltro==='function')setActFiltro('porver');}catch(e){}
      }else{
        try{if(typeof setActFiltro==='function')setActFiltro('porfirma');}catch(e){}
      }
    }
    if(typeof renderActividades==='function')renderActividades();
    if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
  }else{
    if(typeof sstCargaHide==='function')sstCargaHide();
    notif('No se pudo actualizar la actividad','err');
  }
  }catch(err){
    console.warn('tramiteEnviarAFirmaDesdeRevision:',err);
    if(typeof sstCargaError==='function')sstCargaError('No se pudo completar la aprobación',String(err&&err.message||err).slice(0,160));
    else{
      if(typeof sstCargaHide==='function')sstCargaHide();
      notif('Error al aprobar: '+String(err&&err.message||err).slice(0,100),'err');
    }
  }finally{
    window._tramiteEnviarFirmaBusy=false;
  }
}

function tramiteMarcarImpreso(expId,taskId){
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  if(!t||!(taskFirmaEnPorFirmar(t)||taskFirmaEnParaFirma(t))){notif('Solo en fase Por firmar','err');return;}
  if(typeof pqrsPuedeFlujoPorImprimir==='function'&&!pqrsPuedeFlujoPorImprimir()){
    notif('No puede marcar impreso','err');return;
  }
  const wf=getTaskFirmaWf(t);
  if(wf.impreso&&wf.impreso.en){
    setTaskFirmaWf(expId,taskId,{impreso:null});
    notif('Impreso desmarcado','ok');
    if(typeof renderActividades==='function')renderActividades();
    if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
    if(typeof taskModalIsReviewOpen==='function'&&taskModalIsReviewOpen()&&typeof taskReviewRefreshModal==='function'){
      const refId=(t.sinExpediente?(t.codigo||expId):expId);
      taskReviewRefreshModal(refId,taskId,window._taskReviewSideMode||'doc');
    }
    return;
  }
  setTaskFirmaWf(expId,taskId,{
    impreso:{por:typeof taskComentarioAutor==='function'?taskComentarioAutor():'',en:new Date().toISOString()}
  });
  notif('✓ Marcado como impreso','ok');
  if(typeof renderActividades==='function')renderActividades();
  if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
  if(typeof taskModalIsReviewOpen==='function'&&taskModalIsReviewOpen()&&typeof taskReviewRefreshModal==='function'){
    const refId=(t.sinExpediente?(t.codigo||expId):expId);
    taskReviewRefreshModal(refId,taskId,window._taskReviewSideMode||'doc');
  }
}

async function tramitePasarAPorFirmar(expId,taskId){
  if(typeof driveRenombrarSoporteActivoExp==='function'){
    try{await driveRenombrarSoporteActivoExp(expId,taskId,'por_firmar');}catch(err){console.warn(err);}
  }
  const wf=getTaskFirmaWf(getTaskAny(expId,taskId));
  let notifPor=String(wf.notificar_por||'').trim();
  const sel=document.getElementById('tramite-notif-por-sel');
  if(sel&&sel.value)notifPor=String(sel.value).trim();
  setTaskFirmaWf(expId,taskId,{
    fase:(typeof PQRS_WF!=='undefined'?PQRS_WF.POR_FIRMAR:'por_firmar'),
    // No auto-marcar impreso: VITAL / encargado NCA lo confirman con 🖨️ en «Por firmar»
    impreso:null,
    listo_firma:{por:taskComentarioAutor(),en:new Date().toISOString()},
    notificar_por:notifPor
  });
  notif('🖊 Pasó a «Por firmar» — marque 🖨️ cuando esté impreso','ok');
  closeTaskModal();
  try{if(typeof setActFiltro==='function')setActFiltro('porfirma');}catch(e){}
  if(typeof renderActividades==='function')renderActividades();
  if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
}

function tramitePuedeAtajoFirmaGestion(t){
  if(typeof esCargoVital==='function'&&esCargoVital())return true;
  if(typeof esAdministrador==='function'&&esAdministrador())return true;
  if(typeof esVistaActividadesDepto==='function'&&esVistaActividadesDepto())return true;
  if(t&&tramitePuedeGestionarComoOficina(t))return true;
  if(!t&&puedeEntregarOficinaParaFirma())return true;
  return false;
}
function tramiteMarcarFirmadoFisico(expId,taskId){
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  const puedeDir=typeof esDirectorDsDeguv==='function'&&esDirectorDsDeguv();
  const atajo=tramitePuedeAtajoFirmaGestion(t);
  if(!puedeDir&&!atajo){notif('Solo el Director, VITAL, encargado u oficina dueña pueden marcar firmado','err');return;}
  setTaskFirmaWf(expId,taskId,{
    firma_fisica:{por:taskComentarioAutor(),en:new Date().toISOString()},
    firma_director:{por:taskComentarioAutor(),en:new Date().toISOString(),modo:'fisico'}
  });
  notif('✓ Firmado físico registrado — pase a «Por notificar»','ok');
  if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
  if(typeof renderActividades==='function')renderActividades();
  // No abrir modal de actividad completo (biblioteca / co-ejecutores) para el Director
  if(puedeDir){
    if(typeof closeTaskModal==='function')closeTaskModal();
    return;
  }
  if(typeof openTaskCommentsModal==='function')openTaskCommentsModal(expId,taskId);
}
/** Oficinas (Documento/comunicado): marcar / desmarcar firma física del Director (como PQRSD). */
function tramiteOficinaToggleFirmaFisica(expId,taskId){
  if(typeof guardMantenimientoSoloConsulta==='function'&&guardMantenimientoSoloConsulta())return;
  expId=String(expId||'').trim();
  taskId=String(taskId||'').trim();
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  if(!t){notif('Actividad no encontrada','err');return;}
  if(!(typeof taskFirmaEnPorFirmar==='function'&&taskFirmaEnPorFirmar(t))){
    notif('El documento no está en «Por firmar»','err');return;
  }
  const puede=tramitePuedeAtajoFirmaGestion(t)
    ||(typeof esDirectorDsDeguv==='function'&&esDirectorDsDeguv())
    ||(typeof esAdministrador==='function'&&esAdministrador());
  if(!puede){notif('No puede marcar firma física','err');return;}
  const wf=getTaskFirmaWf(t);
  const por=typeof taskComentarioAutor==='function'?taskComentarioAutor():'';
  if(wf.firma_fisica&&wf.firma_fisica.en){
    setTaskFirmaWf(expId,taskId,{firma_fisica:null,firma_director:null});
    notif('Firma física desmarcada — sigue en «Por firmar»','ok');
  }else{
    setTaskFirmaWf(expId,taskId,{
      firma_fisica:{por:por,en:new Date().toISOString(),modo:'fisico',registrado_por:'oficina'},
      firma_director:{por:por,en:new Date().toISOString(),modo:'fisico'}
    });
    notif('✓ Firma física marcada — visible para el Director en «Por firmar»','ok');
  }
  if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
  if(typeof renderActividades==='function')renderActividades();
}
/** ✍️ clicable para Documento/comunicado en Por firmar (oficinas). */
function tramiteOficinaFirmaFisicaBtnHtml(expId,taskId,t){
  t=t||(typeof getTaskAny==='function'?getTaskAny(expId,taskId):null);
  if(!t||!(typeof taskFirmaEnPorFirmar==='function'&&taskFirmaEnPorFirmar(t)))return'';
  const wf=getTaskFirmaWf(t);
  const firm=!!(wf.firma_fisica&&wf.firma_fisica.en);
  const cuando=firm?String(wf.firma_fisica.en||'').slice(0,10):'';
  const tip=firm
    ?('Firma física marcada'+(cuando&&typeof fmtF==='function'?' '+fmtF(cuando):(cuando?' '+cuando:''))+(wf.firma_fisica.por?' · '+wf.firma_fisica.por:'')+' — clic para desmarcar')
    :'Marcar que el Director ya firmó (clic de nuevo para desmarcar)';
  const eid=escAttr(expId),tid=escAttr(taskId);
  if(firm){
    return '<button type="button" class="btn bsm bic act-ico act-impreso-btn act-impreso-on" title="'+escAttr(tip)+'" onclick="event.stopPropagation();tramiteOficinaToggleFirmaFisica(\''+eid+'\',\''+tid+'\')"><span class="act-agenda-check" aria-hidden="true">✓</span>✍️</button>';
  }
  return '<button type="button" class="btn bsm bic act-ico" title="'+escAttr(tip)+'" onclick="event.stopPropagation();tramiteOficinaToggleFirmaFisica(\''+eid+'\',\''+tid+'\')">✍️</button>';
}
window.tramiteOficinaToggleFirmaFisica=tramiteOficinaToggleFirmaFisica;
window.tramiteOficinaFirmaFisicaBtnHtml=tramiteOficinaFirmaFisicaBtnHtml;

function tramitePasarAPorNotificar(expId,taskId){
  const t=getTaskAny(expId,taskId);
  const wf=getTaskFirmaWf(t);
  if(!(wf.firma_fisica&&wf.firma_fisica.en)){notif('Marque primero como firmado','err');return;}
  const inicio=typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10);
  let notifPor=String(wf.notificar_por||wf.notificar_por_propuesto||'').trim();
  const sel=document.getElementById('pqrs-notif-por-sel')||document.getElementById('tramite-notif-por-sel');
  if(sel&&String(sel.value||'').trim())notifPor=String(sel.value||'').trim();
  // Con notificador designado: siempre plazo 5 días hábiles (CO). Sin designar + correo: sin plazo.
  const sinPlazo=!notifPor&&(String(wf.canal||'').trim().toLowerCase()==='correo'||wf.notif_correo_entrega===true);
  let vence='';
  if(!sinPlazo){
    if(typeof addDiasHabilesCO==='function')vence=addDiasHabilesCO(inicio,5);
    else if(typeof addDiasHabiles==='function')vence=addDiasHabiles(inicio,5);
    else{
      const d=new Date(inicio+'T12:00:00');d.setDate(d.getDate()+5);vence=d.toISOString().slice(0,10);
    }
  }
  const patch={
    fase:(typeof PQRS_WF!=='undefined'?PQRS_WF.PENDIENTE_NOTIF:'pendiente_notificacion'),
    notif_inicio:inicio,
    notif_vence:vence,
    notif_plazo_dias:sinPlazo?0:5,
    notif_sin_plazo:!!sinPlazo
  };
  if(notifPor){patch.notificar_por=notifPor;patch.notificar_por_propuesto=notifPor;}
  setTaskFirmaWf(expId,taskId,patch);
  if(typeof mutateTask==='function'){
    mutateTask(expId,taskId,function(tk){tramiteSincronizarParticipacionPostAprobacionFirma(tk);});
  }
  closeTaskModal();
  if(typeof renderActividades==='function')renderActividades();
  if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
}

function tramiteDocsFirmadosHtml(t,wf){
  const items=[];
  const seen=new Set();
  const push=function(label,link){
    const u=String(link||'').trim();
    if(!u||seen.has(u))return;
    seen.add(u);
    items.push({label:label||'Documento',link:u});
  };
  (wf&&wf.documentos||[]).forEach(function(d){
    if(!d)return;
    push(d.nombre||d.tipo||'Documento',d.driveLink||d.previewLink||d.url);
  });
  (t&&t.soportes||[]).forEach(function(s){
    if(!s)return;
    push(s.nombre||s.label||'Soporte',s.driveLink||s.previewLink||s.url);
  });
  if(!items.length)return'<div style="font-size:11px;color:var(--tx3)">Sin documento firmado cargado aún. Puede subir el oficio notificado abajo.</div>';
  return items.map(function(d){
    return'<div style="font-size:11px;margin-top:3px">📎 <a href="'+escAttr(d.link)+'" target="_blank" rel="noopener">'+escAttr(d.label)+'</a></div>';
  }).join('');
}

function openTramiteNotificarModal(expId,taskId){
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  if(!t){notif('No encontrada','err');return;}
  if(typeof tramitePuedeNotificar==='function'&&!tramitePuedeNotificar(t)){
    notif('No puede notificar esta actividad (revise quién está designado)','err');
    return;
  }
  if(taskFirmaEnRevisionFinalNotif(t)&&!tramiteNotifCorreoPropuesta(t)){
    return tramiteAprobarRevisionFinalNotif(expId,taskId);
  }
  const e=tramiteFirmaExpCtx(t,expId);
  const refId=t.sinExpediente?(t.codigo||expId):expId;
  const wf=getTaskFirmaWf(t);
  const puedeCorreo=tramitePuedeNotificarCorreo(t);
  let canal=String(wf.canal||'').trim();
  if(!canal||(!puedeCorreo&&(canal==='correo'||canal===(typeof PQRS_WF_CANAL!=='undefined'?PQRS_WF_CANAL.CORREO:'correo')))){
    canal=(typeof PQRS_WF_CANAL!=='undefined'?PQRS_WF_CANAL.PRESENCIAL:'presencial');
  }
  if(puedeCorreo&&!canal)canal=(typeof PQRS_WF_CANAL!=='undefined'?PQRS_WF_CANAL.CORREO:'correo');
  const ov=document.getElementById('task-modal-overlay');
  const tit=document.getElementById('task-modal-title');
  const body=document.getElementById('task-modal-body');
  const modal=ov?ov.querySelector('.task-modal'):null;
  if(!ov||!body)return;
  if(tit)tit.textContent='Por notificar · '+(t.sinExpediente?(t.codigo||refId):((e&&e._exp)||expId));
  if(modal){modal.classList.add('task-modal-wide');modal.classList.remove('enviar-modal-only');}
  const notifAsignado=String(wf.notificar_por||'').trim();
  const sinPlazo=!!wf.notif_sin_plazo||(puedeCorreo&&(!wf.notif_vence||!notifAsignado));
  const plazo=(!sinPlazo&&wf.notif_vence)?('<span style="color:'+(wf.notif_vence<(typeof hoy==='function'?hoy():'')?'var(--rd)':'var(--bl)')+'">Plazo: <strong>'+(typeof fmtF==='function'?fmtF(wf.notif_vence):wf.notif_vence)+'</strong> (5 días hábiles).</span>'):(sinPlazo&&puedeCorreo?'<span style="color:var(--tx2)">Correo VITAL/encargado: sin plazo de 5 días ni autoasignación.</span>':'');
  const isCorreo=canal==='correo'||(typeof PQRS_WF_CANAL!=='undefined'&&canal===PQRS_WF_CANAL.CORREO);
  const docsNotif=typeof collectDocsParaNotificacionCorreo==='function'?collectDocsParaNotificacionCorreo(e&&!e._sin_expediente?e:null,t):[];
  let canalBtns='';
  if(puedeCorreo){
    canalBtns+='<button type="button" class="btn bsm canal-resp-btn'+(isCorreo?' on':'')+'" data-val="correo" onclick="tramiteNotifSetCanal(\'correo\')">📧 Correo</button>';
  }
  canalBtns+=
    '<button type="button" class="btn bsm canal-resp-btn'+(!isCorreo&&canal==='presencial'?' on':'')+'" data-val="presencial" onclick="tramiteNotifSetCanal(\'presencial\')">🤝 Presencial</button>'+
    '<button type="button" class="btn bsm canal-resp-btn'+(canal==='whatsapp'?' on':'')+'" data-val="whatsapp" onclick="tramiteNotifSetCanal(\'whatsapp\')">💬 WhatsApp</button>'+
    '<button type="button" class="btn bsm canal-resp-btn'+(canal==='aviso'?' on':'')+'" data-val="aviso" onclick="tramiteNotifSetCanal(\'aviso\')">📌 Por aviso</button>';

  body.innerHTML=
    '<div style="font-size:13px;font-weight:600;margin-bottom:.5rem">📬 Notificar documento firmado — '+escAttr(refId)+'</div>'+
    '<div style="font-size:11px;color:var(--tx2);margin-bottom:10px">'+
    (puedeCorreo
      ?'<strong>Correo:</strong> solo VITAL o el Encargado del departamento. Otros responsables notifican por presencial, WhatsApp o aviso cargando el soporte.'
      :'<strong>Usted debe notificar</strong> por presencial, WhatsApp o aviso: vea el documento firmado, cargue el oficio notificado e indique fecha y medio.')+
    (notifAsignado?' Encargado de notificar: <strong>'+escAttr(notifAsignado)+'</strong>.':'')+
    (plazo?' '+plazo:'')+
    '</div>'+
    (typeof renderAdjuntosNotificacionPreviewHtml==='function'
      ?renderAdjuntosNotificacionPreviewHtml(docsNotif,{title:'📎 Documento y anexos que se enviarán'})
      :('<div style="margin-bottom:10px;padding:8px;border:1px solid var(--bd);border-radius:var(--r);background:var(--sf2)">'+
        '<div style="font-size:12px;font-weight:600;margin-bottom:4px">📄 Documento firmado</div>'+
        tramiteDocsFirmadosHtml(t,wf)+
        '</div>'))+
    '<div style="margin-bottom:10px;padding:10px;border:1px solid var(--bd);border-radius:var(--r);background:var(--sf2)">'+
    '<div style="font-size:12px;font-weight:600;margin-bottom:4px">📄 Oficio / documento notificado (PDF)</div>'+
    '<div style="font-size:11px;color:var(--tx2);margin-bottom:6px">Cargue aquí el documento ya notificado (recomendado). Quedará en Drive y, al cerrar, en consulta ciudadana.</div>'+
    (typeof sstFilePickBlock==='function'
      ?sstFilePickBlock({inputId:'tramite-notif-oficio-file',listId:'tramite-notif-oficio-list',ctxKey:'tramite-notif-oficio:'+refId+':'+taskId,label:'Cargar documento notificado',accept:'.pdf,application/pdf',getUploadCtx:typeof sstFileUploadCtxForExpTask==='function'?sstFileUploadCtxForExpTask(refId,taskId):null})
      :('<div class="sst-file-pick"><button type="button" class="btn bsm bp" onclick="document.getElementById(\'tramite-notif-oficio-file\').click()">📎 Cargar documento notificado</button><input type="file" id="tramite-notif-oficio-file" accept=".pdf,application/pdf" style="display:none"><span id="tramite-notif-oficio-name" class="sst-file-pick-name">Sin archivo seleccionado</span></div>'))+
    '</div>'+
    '<div class="fld" style="margin-bottom:8px"><label style="font-weight:600;font-size:12px">Medio de notificación</label>'+
    '<div class="fx" style="gap:5px;flex-wrap:wrap;margin-top:4px" id="tramite-notif-canal-btns">'+canalBtns+'</div>'+
    '<input type="hidden" id="tramite-notif-canal" value="'+escAttr(canal)+'"></div>'+
    '<div id="tramite-notif-correo-box" style="'+(isCorreo?'':'display:none')+'">'+
    tramiteNotifCorreoCamposHtml(e,t,wf)+
    '</div>'+
    '<div id="tramite-notif-otro-box" style="'+(isCorreo?'display:none':'')+'">'+
    '<div class="fld" style="margin-bottom:8px"><label>Fecha de notificación<span class="req-star">*</span></label><input type="date" id="tramite-notif-fecha" value="'+escAttr(typeof hoy==='function'?hoy():'')+'"></div>'+
    '<div class="fld" style="margin-bottom:8px"><label>Observación</label><textarea id="tramite-notif-obs" placeholder="Ej. Entregado en ventanilla / enviado por WhatsApp…" style="min-height:60px;width:100%;padding:6px;border:1px solid var(--bd);border-radius:var(--r);font-size:12px"></textarea></div>'+
    '<div class="fld" style="margin-bottom:8px"><label>Soporte de notificación<span class="req-star">*</span> <span style="font-weight:400;color:var(--tx3)">(constancia/aviso en cualquier formato)</span></label>'+
    (typeof sstFilePickBlock==='function'
      ?sstFilePickBlock({inputId:'tramite-notif-soporte',listId:'tramite-notif-soporte-list',ctxKey:'tramite-notif-soporte:'+refId+':'+taskId,label:'Seleccionar archivo',getUploadCtx:typeof sstFileUploadCtxForExpTask==='function'?sstFileUploadCtxForExpTask(refId,taskId):null})
      :('<div class="sst-file-pick"><button type="button" class="btn bsm bp" onclick="document.getElementById(\'tramite-notif-soporte\').click()">📎 Seleccionar archivo</button><input type="file" id="tramite-notif-soporte" style="display:none"><span id="tramite-notif-soporte-name" class="sst-file-pick-name">Sin archivo seleccionado</span></div>'))+
    '<div style="font-size:11px;color:var(--tx2);margin-top:4px">Obligatorio. Al confirmar pasa a <strong>revisión del departamento</strong> para cerrar la actividad.</div></div>'+
    '</div>'+
    (typeof htmlTramiteNotifActoVencBlock==='function'?htmlTramiteNotifActoVencBlock(e,t):'')+
    (puedeCorreo&&typeof htmlTerminoCumplBlock==='function'
      ?htmlTerminoCumplBlock(e&&!e._sin_expediente?e:null,t,{inicio:(typeof hoy==='function'?hoy():''),inicioInputId:'tramite-notif-fecha',inicioLbl:'la notificación (correo: fecha de envío; otros medios: fecha de notificación)'})
      :'')+
    '<div class="fx" style="gap:8px;flex-wrap:wrap">'+
    '<button type="button" class="btn bsm bp" id="tramite-notif-btn" onclick="submitTramiteNotificar(\''+escAttr(refId)+'\',\''+escAttr(taskId)+'\')">✅ Confirmar notificación</button>'+
    '<button type="button" class="btn bsm" onclick="closeTaskModal()">Cancelar</button></div>';
  ov.classList.add('on');
  window._taskModalCtx={expId:refId,taskId:taskId,mode:'tramiteNotificar'};
  if(typeof sstFileStagingReset==='function'){
    sstFileStagingReset('tramite-notif-oficio:'+refId+':'+taskId);
    sstFileStagingReset('tramite-notif-soporte:'+refId+':'+taskId);
  }
  if(typeof sstFileInitPick==='function'){
    sstFileInitPick('tramite-notif-oficio-file');
    sstFileInitPick('tramite-notif-soporte');
  }
  if(typeof syncTramiteNotifActoVencUi==='function')syncTramiteNotifActoVencUi();
  const fNotifEl=document.getElementById('tramite-notif-fecha');
  if(fNotifEl&&typeof syncTerminoCumplUi==='function'){
    fNotifEl.addEventListener('change',syncTerminoCumplUi);
    syncTerminoCumplUi();
  }
}

function tramiteNotifSetCanal(val){
  const hid=document.getElementById('tramite-notif-canal');
  if(hid)hid.value=val||'';
  document.querySelectorAll('#tramite-notif-canal-btns .canal-resp-btn').forEach(function(b){
    b.classList.toggle('on',b.getAttribute('data-val')===val);
  });
  const isCorreo=val==='correo'||(typeof PQRS_WF_CANAL!=='undefined'&&val===PQRS_WF_CANAL.CORREO);
  const correo=document.getElementById('tramite-notif-correo-box');
  const otro=document.getElementById('tramite-notif-otro-box');
  if(correo)correo.style.display=isCorreo?'':'none';
  if(otro)otro.style.display=isCorreo?'none':'';
  if(typeof syncTerminoCumplUi==='function')syncTerminoCumplUi();
}

/** Formulario lateral 📬: reportar notificación (presencial / WhatsApp / aviso) para revisión del encargado. */
function renderTaskReviewNotificarSideHtml(expId,taskId,t){
  t=t||(typeof getTaskAny==='function'?getTaskAny(expId,taskId):null);
  if(!t)return'<div style="padding:12px;font-size:12px;color:var(--tx3)">Actividad no encontrada</div>';
  const refId=t.sinExpediente?(t.codigo||expId):expId;
  const wf=typeof getTaskFirmaWf==='function'?getTaskFirmaWf(t):(t.firmaWf||{});
  let canal=String(wf.canal||'').trim().toLowerCase();
  const isCorreo=canal==='correo'||canal==='electronica'||(typeof PQRS_WF_CANAL!=='undefined'&&canal===PQRS_WF_CANAL.CORREO);
  if(isCorreo)canal='correo';
  else if(!canal)canal=(typeof PQRS_WF_CANAL!=='undefined'?PQRS_WF_CANAL.PRESENCIAL:'presencial');
  const e=typeof tramiteFirmaExpCtx==='function'?tramiteFirmaExpCtx(t,refId):null;
  const enviaDirecto=tramitePuedeNotificarCorreo(t);
  const canalBtns=
    '<button type="button" class="btn bsm canal-resp-btn'+(isCorreo?' on':'')+'" data-val="correo" onclick="tramiteNotifSetCanal(\'correo\')">📧 Correo</button>'+
    '<button type="button" class="btn bsm canal-resp-btn'+(canal==='presencial'||canal==='fisica'?' on':'')+'" data-val="presencial" onclick="tramiteNotifSetCanal(\'presencial\')">🤝 Presencial</button>'+
    '<button type="button" class="btn bsm canal-resp-btn'+(canal==='whatsapp'?' on':'')+'" data-val="whatsapp" onclick="tramiteNotifSetCanal(\'whatsapp\')">💬 WhatsApp</button>'+
    '<button type="button" class="btn bsm canal-resp-btn'+(canal==='aviso'||canal==='avisos'?' on':'')+'" data-val="aviso" onclick="tramiteNotifSetCanal(\'aviso\')">📌 Por aviso</button>';
  const ctxDoc='tramite-notif-doc:'+refId+':'+taskId;
  const pickDoc=typeof sstFilePickBlock==='function'
    ?sstFilePickBlock({inputId:'tramite-notif-doc-file',listId:'tramite-notif-doc-list',ctxKey:ctxDoc,label:'Cargar documento notificado',getUploadCtx:typeof sstFileUploadCtxForExpTask==='function'?sstFileUploadCtxForExpTask(refId,taskId):null})
    :'<input type="file" id="tramite-notif-doc-file">';
  return '<div class="task-review-side-scroll" style="padding:10px 12px">'+
    '<div style="font-size:13px;font-weight:600;margin-bottom:10px">📬 Reportar notificación</div>'+
    '<div class="fld" style="margin-bottom:8px"><label style="font-weight:600;font-size:12px">Medio de notificación</label>'+
    '<div class="fx" style="gap:5px;flex-wrap:wrap;margin-top:4px" id="tramite-notif-canal-btns">'+canalBtns+'</div>'+
    '<input type="hidden" id="tramite-notif-canal" value="'+escAttr(canal)+'"></div>'+
    '<div id="tramite-notif-correo-box" style="'+(isCorreo?'':'display:none')+'">'+
    '<div style="font-size:11px;color:var(--tx2);margin-bottom:8px">'+(enviaDirecto
      ?'📧 Se envía desde el correo autorizado y la actividad queda <strong>atendida</strong>.'
      :'📧 No se envía todavía: pasa a <strong>Por revisar</strong> del encargado NCA, que revisa estos datos, aprueba y envía el correo.')+'</div>'+
    tramiteNotifCorreoCamposHtml(e,t,wf)+
    '</div>'+
    '<div id="tramite-notif-otro-box" style="'+(isCorreo?'display:none':'')+'">'+
    '<div class="fld" style="margin-bottom:8px"><label>Fecha de notificación<span class="req-star">*</span></label><input type="date" id="tramite-notif-fecha" value="'+escAttr(typeof hoy==='function'?hoy():'')+'"></div>'+
    '<div class="fld" style="margin-bottom:8px"><label>Observación</label><textarea id="tramite-notif-obs" placeholder="Ej. Entregado en ventanilla / WhatsApp…" style="min-height:56px;width:100%;padding:6px;border:1px solid var(--bd);border-radius:var(--r);font-size:12px"></textarea></div>'+
    '<div class="fld" style="margin-bottom:10px"><label style="font-weight:600;font-size:12px">Documento notificado<span class="req-star">*</span></label>'+
    '<div class="sst-file-pick-row" style="margin-top:4px">'+pickDoc+'</div></div>'+
    '</div>'+
    (enviaDirecto&&typeof htmlTerminoCumplBlock==='function'
      ?htmlTerminoCumplBlock(e&&!e._sin_expediente?e:null,t,{inicio:(typeof hoy==='function'?hoy():''),inicioInputId:'tramite-notif-fecha'})
      :'')+
    '<button type="button" class="btn bsm bp" id="tramite-notif-btn" style="width:100%" onclick="submitTramiteNotificar(\''+escAttr(refId)+'\',\''+escAttr(taskId)+'\')">✅ Reportar como notificado</button>'+
    '</div>';
}
function initTaskReviewNotificarSide(expId,taskId){
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  const refId=t&&t.sinExpediente?(t.codigo||expId):expId;
  if(typeof sstFileStagingReset==='function'){
    sstFileStagingReset('tramite-notif-doc:'+refId+':'+taskId);
    sstFileStagingReset('tramite-notif-oficio:'+refId+':'+taskId);
    sstFileStagingReset('tramite-notif-soporte:'+refId+':'+taskId);
  }
  if(typeof sstFileInitPick==='function')sstFileInitPick('tramite-notif-doc-file');
  const fNotifEl=document.getElementById('tramite-notif-fecha');
  if(fNotifEl&&document.getElementById('term-cumpl-box')&&typeof syncTerminoCumplUi==='function'){
    fNotifEl.addEventListener('change',syncTerminoCumplUi);
    syncTerminoCumplUi();
  }
}
window.renderTaskReviewNotificarSideHtml=renderTaskReviewNotificarSideHtml;
window.initTaskReviewNotificarSide=initTaskReviewNotificarSide;
window.tramiteNotifSetCanal=tramiteNotifSetCanal;

/** Ventana standalone 📬 (desde la fila): mismo formulario del panel, sin rail de documento. */
function openActReportarNotificacion(expId,taskId){
  expId=String(expId||'').trim();
  taskId=String(taskId||'').trim();
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  if(!t){notif('Actividad no encontrada','err');return;}
  const e=typeof getExpById==='function'?getExpById(expId):null;
  const esPqrs=e&&typeof taskEsAtenderPqrs==='function'&&taskEsAtenderPqrs(t,e)
    &&typeof pqrsEnFaseNotificacion==='function'&&pqrsEnFaseNotificacion(e);
  if(esPqrs){
    if(typeof pqrsPuedeNotificarOficio==='function'&&!pqrsPuedeNotificarOficio(e)){
      notif('No puede notificar esta PQRSD','err');return;
    }
  }else if(typeof tramitePuedeNotificar==='function'&&!tramitePuedeNotificar(t)){
    notif('No puede notificar esta actividad (revise quién está designado)','err');return;
  }
  const refId=t.sinExpediente?(t.codigo||expId):expId;
  const ov=document.getElementById('task-modal-overlay');
  const tit=document.getElementById('task-modal-title');
  const body=document.getElementById('task-modal-body');
  const modal=ov?ov.querySelector('.task-modal'):null;
  if(!ov||!body)return;
  if(tit)tit.textContent='Reportar notificación · '+(t.sinExpediente?(t.codigo||refId):((e&&e._exp)||refId));
  if(modal){
    modal.classList.remove('task-modal-wide','task-modal-review','task-modal-resp-ver','task-modal-review-wa-side','task-modal-archivos','task-modal-chat');
    modal.classList.add('enviar-modal-only');
  }
  document.body.classList.remove('task-review-doc-mode');
  const formHtml=esPqrs&&typeof renderTaskReviewPqrsNotificarSideHtml==='function'
    ?renderTaskReviewPqrsNotificarSideHtml(refId,taskId,e,t)
    :(typeof renderTaskReviewNotificarSideHtml==='function'?renderTaskReviewNotificarSideHtml(refId,taskId,t):'');
  body.innerHTML='<div style="max-width:480px;margin:0 auto">'+formHtml+'</div>';
  ov.classList.add('on');
  window._taskModalCtx={expId:refId,taskId:taskId,mode:'reportarNotificacion',actLibre:!!t.sinExpediente};
  setTimeout(function(){
    if(esPqrs&&typeof initTaskReviewPqrsNotificarSide==='function')initTaskReviewPqrsNotificarSide(refId);
    else if(typeof initTaskReviewNotificarSide==='function')initTaskReviewNotificarSide(refId,taskId);
  },40);
}
window.openActReportarNotificacion=openActReportarNotificacion;

async function submitTramiteNotificar(expId,taskId){
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  if(!t)return;
  if(typeof tramitePuedeNotificar==='function'&&!tramitePuedeNotificar(t)){
    notif('No puede notificar esta actividad','err');
    return;
  }
  const refId=t.sinExpediente?(t.codigo||expId):expId;
  const e=tramiteFirmaExpCtx(t,refId);
  const canal=String((document.getElementById('tramite-notif-canal')||{}).value||'correo').trim();
  const isCorreo=canal==='correo'||(typeof PQRS_WF_CANAL!=='undefined'&&canal===PQRS_WF_CANAL.CORREO);
  const btn=document.getElementById('tramite-notif-btn');
  if(btn){btn.disabled=true;btn.textContent='Procesando…';}
  const por=typeof taskComentarioAutor==='function'?taskComentarioAutor():(responsableActivo||'');

  if(isCorreo&&!tramitePuedeNotificarCorreo(t)){
    if(taskFirmaEnRevisionFinalNotif(t)){
      notif('Solo VITAL o el Encargado del departamento pueden enviar el correo','err');
      if(btn){btn.disabled=false;btn.textContent='✅ Confirmar notificación';}
      return;
    }
    return tramiteGuardarCorreoPropuestoNotif(refId,taskId,por,btn);
  }

  let actoVencPayload=null;
  if(typeof collectTramiteNotifActoVencimiento==='function'){
    actoVencPayload=collectTramiteNotifActoVencimiento();
    if(actoVencPayload===false){
      if(btn){btn.disabled=false;btn.textContent='✅ Confirmar notificación';}
      return;
    }
  }
  const termPayload=typeof collectTerminoCumplFromUi==='function'?collectTerminoCumplFromUi():null;
  if(termPayload===false){
    if(btn){btn.disabled=false;btn.textContent='✅ Confirmar notificación';}
    return;
  }
  const applyTermino=function(inicio,canalT){
    if(!termPayload||!termPayload.otorga||typeof aplicarTerminoCumplimiento!=='function')return;
    try{aplicarTerminoCumplimiento(refId,taskId,termPayload,{inicio:inicio,canal:canalT,origen:'por_notificar'});}
    catch(errT){console.warn('término de cumplimiento (Por notificar):',errT);}
  };
  const applyActoVenc=function(){
    if(!actoVencPayload||typeof applyActoVencimientoDesdeNotificacion!=='function')return true;
    const eAct=(!t.sinExpediente&&typeof getExpById==='function')?getExpById(refId):(e&&e._exp?e:null);
    if(!eAct||eAct._sin_expediente)return true;
    return applyActoVencimientoDesdeNotificacion(eAct,t,actoVencPayload);
  };

  // Documento notificado único (panel responsable) o legado soporte/oficio
  const ctxDoc='tramite-notif-doc:'+refId+':'+taskId;
  const ctxOfi='tramite-notif-oficio:'+refId+':'+taskId;
  const ctxSopLegacy='tramite-notif-soporte:'+refId+':'+taskId;
  const itDoc=(typeof sstFileGetMainItem==='function'&&(sstFileGetMainItem(ctxDoc)||sstFileGetMainItem(ctxSopLegacy)||sstFileGetMainItem(ctxOfi)))||null;
  const fileDoc=(itDoc&&itDoc.blob)
    ||window._tramiteNotifSoporteFile
    ||window._tramiteNotifOficioFile
    ||((document.getElementById('tramite-notif-doc-file')||{}).files||[])[0]
    ||((document.getElementById('tramite-notif-soporte')||{}).files||[])[0]
    ||((document.getElementById('tramite-notif-oficio-file')||{}).files||[])[0]
    ||null;

  if(isCorreo){
    const maloN=typeof sstEmailChipsConfirmarPendientes==='function'
      ?sstEmailChipsConfirmarPendientes(['tramite-notif-to','tramite-notif-cc','tramite-notif-bcc']):'';
    if(maloN){notif('Correo no válido en '+maloN+'. Corríjalo o quítelo antes de enviar.','err');if(btn){btn.disabled=false;btn.textContent='✅ Confirmar notificación';}return;}
    const toRaw=String((document.getElementById('tramite-notif-to')||{}).value||'').trim();
    const asunto=String((document.getElementById('tramite-notif-asunto')||{}).value||'').trim();
    const cuerpo=String((document.getElementById('tramite-notif-cuerpo')||{}).value||'').trim();
    const destinos=toRaw.split(/[,;]+/).map(function(s){return s.trim().toLowerCase();}).filter(Boolean);
    if(!destinos.length){notif('Indique al menos un correo destino','err');if(btn){btn.disabled=false;btn.textContent='✅ Confirmar notificación';}return;}
    if(!cuerpo){notif('Indique el mensaje','err');if(btn){btn.disabled=false;btn.textContent='✅ Confirmar notificación';}return;}
    const pack=typeof tramiteHtmlCuerpoNotifConDocs==='function'?tramiteHtmlCuerpoNotifConDocs(e,t,cuerpo):null;
    const htmlBody=(pack&&pack.htmlBody)||('<div style="font-family:sans-serif;font-size:14px;line-height:1.5;white-space:pre-wrap">'+escAttr(cuerpo).replace(/\n/g,'<br>')+'</div>');
    const docsConLink=(pack&&pack.docsConLink)||[];
    const expSub=String(refId||expId||'').trim();
    const progNotif=function(p,msg){
      if(typeof sstCargaProgress==='function')sstCargaProgress(p,msg||expSub);
    };
    try{
      if(typeof sstSolicitarGmailParaAdjuntar==='function'){
        const okG=await sstSolicitarGmailParaAdjuntar();
        if(!okG){if(btn){btn.disabled=false;btn.textContent='✅ Confirmar notificación';}return;}
      }
      // Misma ventana de progreso que el encargado (VITAL / designado al notificar por correo)
      if(typeof sstCargaShow==='function')
        sstCargaShow({title:'Notificando por correo',message:'Preparando envío…',pct:12,sub:expSub,unico:true});
      if(btn)btn.textContent='Enviando correo…';
      progNotif(35,'Preparando correo…');
      const emailCc=String((document.getElementById('tramite-notif-cc')||{}).value||'').trim();
      const emailBcc=String((document.getElementById('tramite-notif-bcc')||{}).value||'').trim();
      const ofiId=(e&&e._depto)||t.depto||(typeof deptoActivo!=='undefined'?deptoActivo:'guaviare');
      if(typeof pqrsEnviarCorreoCiudadano!=='function'){
        if(typeof sstCargaHide==='function')sstCargaHide();
        notif('No hay envío de correo disponible','err');
        if(btn){btn.disabled=false;btn.textContent='✅ Confirmar notificación';}
        return;
      }
      progNotif(55,'Enviando correo…');
      let sent=null;
      try{
        sent=await pqrsEnviarCorreoCiudadano(destinos,asunto,htmlBody,true,[],{cc:emailCc,bcc:emailBcc,expediente:e&&!e._sin_expediente?e:null,oficinaId:ofiId});
      }catch(errSend){
        const msg=String(errSend&&errSend.message||errSend||'');
        if(/failed to fetch|network|tiempo agotado|respondió a tiempo/i.test(msg)){
          progNotif(60,'Reintentando envío…');
          await new Promise(function(r){setTimeout(r,600);});
          sent=await pqrsEnviarCorreoCiudadano(destinos,asunto,htmlBody,true,[],{cc:emailCc,bcc:emailBcc,expediente:e&&!e._sin_expediente?e:null,oficinaId:ofiId});
        }else throw errSend;
      }
      if(!tramiteCorreoQuedoEnEnviados(sent))
        throw new Error('El correo no quedó registrado en Enviados. Verifique Gmail e intente de nuevo.');
      progNotif(80,'Registrando soporte de envío…');
      if(typeof registrarSoporteEnvioCorreoNotif==='function'){
        await registrarSoporteEnvioCorreoNotif(e&&!e._sin_expediente?e:null,t,refId,{
          para:destinos.join(', '),cc:emailCc,asunto:asunto,cuerpo:cuerpo,por:por,
          cuenta:(sent&&(sent.cuenta||sent.from))||'',
          enviadoEn:new Date().toISOString(),
          documentos:docsConLink,skipAttach:true
        },[]);
      }
    }catch(err){
      if(typeof sstCargaHide==='function')sstCargaHide();
      notif('No se pudo enviar el correo: '+String(err.message||err).slice(0,100),'err');
      if(btn){btn.disabled=false;btn.textContent='✅ Confirmar notificación';}
      return;
    }
    setTaskFirmaWf(refId,taskId,{canal:'correo'});
    if(t&&t.soportes&&typeof mutateTask==='function'){
      mutateTask(refId,taskId,function(tk){tk.soportes=(t.soportes||[]).slice();});
    }
    if(!applyActoVenc()){
      if(typeof sstCargaHide==='function')sstCargaHide();
      if(btn){btn.disabled=false;btn.textContent='✅ Confirmar notificación';}
      return;
    }
    progNotif(92,'Cerrando actividad…');
    await finalizarTramiteTrasPublicar(refId,taskId,{via:'notificacion',destinos:destinos,canal:'correo'});
    applyTermino(typeof hoy==='function'?hoy():'','correo');
    if(typeof sstCargaDone==='function'&&window._confirmRadicacionLoading)sstCargaDone({holdMs:400});
    notif('📬 Notificado por correo y actividad cerrada','ok');
    closeTaskModal();
    return;
  }

  // Canales no correo → documento notificado + revisión final del departamento
  const fechaN=String((document.getElementById('tramite-notif-fecha')||{}).value||(typeof hoy==='function'?hoy():'')).trim()||(typeof hoy==='function'?hoy():'');
  const obs=String((document.getElementById('tramite-notif-obs')||{}).value||'').trim();
  if(!fileDoc&&!itDoc){
    notif('Cargue el documento notificado','err');
    if(btn){btn.disabled=false;btn.textContent='✅ Confirmar notificación';}
    return;
  }
  try{
    if(btn)btn.textContent='Subiendo documento notificado…';
    if(typeof sstSolicitarGmailParaAdjuntar==='function'){
      const okG=await sstSolicitarGmailParaAdjuntar();
      if(!okG){if(btn){btn.disabled=false;btn.textContent='✅ Confirmar notificación';}return;}
    }
    const res=(itDoc&&itDoc.state==='uploaded'&&itDoc.uploaded)
      ?{driveLink:itDoc.uploaded.driveLink||itDoc.uploaded.previewLink,fileId:itDoc.uploaded.fileId||itDoc.uploaded.driveFileId,nombre:itDoc.uploaded.nombre||itDoc.nombre,previewLink:itDoc.uploaded.previewLink||itDoc.uploaded.driveLink}
      :await tramiteUploadPdfFirmado(fileDoc,t,e,refId);
    const nomDoc=(res&&res.nombre)||(fileDoc&&fileDoc.name)||(itDoc&&itDoc.nombre)||'documento-notificado.pdf';
    const cierraDirecto=typeof tramiteEncargadoNotificaCierraDirecto==='function'&&tramiteEncargadoNotificaCierraDirecto(t);
    const driveEst=cierraDirecto?'atendido':'revision_final';
    const faseNotif=cierraDirecto
      ?(typeof PQRS_WF!=='undefined'?PQRS_WF.CERRADA:'cerrada_atendida')
      :(typeof PQRS_WF!=='undefined'?PQRS_WF.REVISION_FINAL:'revision_final_nca');
    mutateTask(refId,taskId,function(tk){
      const prev=getTaskFirmaWf(tk);
      const docs=(prev.documentos||[]).slice();
      docs.push({
        nombre:'Documento notificado '+canal+' — '+nomDoc,
        driveLink:res&&(res.driveLink||res.previewLink)||'',
        previewLink:res&&(res.previewLink||res.driveLink)||'',
        fileId:res&&(res.fileId||res.driveFileId)||'',
        tipo:'notificacion_soporte',
        driveEstado:driveEst,
        canal:canal,
        notificado:true
      });
      if(!Array.isArray(tk.soportes))tk.soportes=[];
      if(res&&(res.fileId||res.driveFileId)){
        tk.soportes.push({
          id:'sop_'+Date.now(),
          nombre:nomDoc,
          label:'Documento notificado',
          driveFileId:res.fileId||res.driveFileId,
          driveLink:res.driveLink||'',
          previewLink:res.previewLink||res.driveLink||'',
          url:res.driveLink||res.previewLink||'',
          preview:res.previewLink||res.driveLink||'',
          driveInstitutional:true,
          autor:por,
          fecha:fechaN,
          tipo:'notificacion_soporte',
          notificado:true,
          driveEstado:driveEst,
          es_proyeccion:false,
          activo:true,
          version:1
        });
      }
      if(!Array.isArray(tk.historial))tk.historial=[];
      tk.historial.push({
        tipo:cierraDirecto?'notif_encargado_cierre':'notif_reportada_revision',
        fecha:typeof hoy==='function'?hoy():fechaN,
        ts:Date.now(),
        por:por,
        nota:cierraDirecto
          ?('Notificación '+canal+' por encargado — actividad atendida'+(obs?' · '+obs:''))
          :('Notificación '+canal+' reportada con documento notificado — pendiente revisión del departamento'+(obs?' · '+obs:''))
      });
      tk.firmaWf=Object.assign({},prev,{
        fase:faseNotif,
        canal:canal,
        documentos:docs,
        notificacion_devuelta:null,
        _notif_devuelta_corregir:false,
        notificacion_reportada:{
          fecha:fechaN,
          obs:obs,
          por:por,
          en:new Date().toISOString(),
          soporteLink:res&&(res.driveLink||'')||'',
          soporteFileId:res&&(res.fileId||res.driveFileId)||'',
          soporteNombre:nomDoc
        }
      });
      if(!cierraDirecto&&typeof marcarActividadTrasNotifReportada==='function')
        marcarActividadTrasNotifReportada(tk,por,fechaN);
    });
    window._tramiteNotifSoporteFile=null;
    window._tramiteNotifOficioFile=null;
    if(typeof sstFileStagingReset==='function'){
      sstFileStagingReset(ctxDoc);
      sstFileStagingReset(ctxOfi);
      sstFileStagingReset(ctxSopLegacy);
    }
    if(!applyActoVenc()){
      if(btn){btn.disabled=false;btn.textContent='✅ Confirmar notificación';}
      return;
    }
    if(cierraDirecto){
      await finalizarTramiteTrasPublicar(refId,taskId,{via:'notificacion',destinos:[],canal:canal});
      applyTermino(fechaN,canal);
      const ml=typeof medioNotificacionRespLabel==='function'?medioNotificacionRespLabel(canal):canal;
      notif('✅ Notificado por '+ml+' — actividad atendida','ok');
    }else{
      if(termPayload&&termPayload.otorga&&typeof proponerTerminoCumplimiento==='function'){
        try{proponerTerminoCumplimiento(refId,taskId,termPayload);}catch(errP){console.warn('término sugerido:',errP);}
      }
      // Confirmar revisión final en Firestore antes de repintar (evita huérfanas en Por notificar)
      try{
        const ePers=(!t.sinExpediente&&typeof getExpById==='function')?getExpById(refId):null;
        if(ePers&&typeof persistExpedienteGranularAsync==='function')await persistExpedienteGranularAsync(ePers);
        else if(ePers&&typeof persistExpedienteGranular==='function')await persistExpedienteGranular(ePers);
        else if(typeof saveGlobalFirestore==='function'&&t.sinExpediente)await saveGlobalFirestore();
      }catch(errP){console.warn('tramiteConfirmarNotificacion persist revisión final:',errP);}
      notif('⏳ Documento cargado — pasa a revisión del departamento para cerrar','ok');
    }
    closeTaskModal();
    if(typeof renderActividades==='function')renderActividades();
  }catch(err){
    notif('No se pudo subir el documento notificado: '+String(err.message||err).slice(0,90),'err');
    if(btn){btn.disabled=false;btn.textContent='✅ Confirmar notificación';}
  }
}

/** Responsable designado: deja el correo diligenciado en «Por revisar» para que el encargado apruebe y envíe. */
function tramiteGuardarCorreoPropuestoNotif(refId,taskId,por,btn){
  const reset=function(){if(btn){btn.disabled=false;btn.textContent='✅ Reportar como notificado';}};
  const malo=typeof sstEmailChipsConfirmarPendientes==='function'
    ?sstEmailChipsConfirmarPendientes(['tramite-notif-to','tramite-notif-cc','tramite-notif-bcc']):'';
  if(malo){notif('Correo no válido en '+malo+'. Corríjalo o quítelo.','err');reset();return false;}
  const val=function(id){return String((document.getElementById(id)||{}).value||'').trim();};
  const toRaw=val('tramite-notif-to');
  const destinos=toRaw.split(/[,;]+/).map(function(s){return s.trim().toLowerCase();}).filter(Boolean);
  const cuerpo=val('tramite-notif-cuerpo');
  if(!destinos.length){notif('Indique al menos un correo destino','err');reset();return false;}
  if(!cuerpo){notif('Indique el mensaje','err');reset();return false;}
  const fecha=typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10);
  mutateTask(refId,taskId,function(tk){
    const prev=getTaskFirmaWf(tk);
    if(!Array.isArray(tk.historial))tk.historial=[];
    tk.historial.push({
      tipo:'notif_correo_propuesta',
      fecha:fecha,
      ts:Date.now(),
      por:por,
      nota:'Correo de notificación diligenciado para '+destinos.join(', ')+' — pendiente aprobación y envío del encargado'
    });
    tk.firmaWf=Object.assign({},prev,{
      fase:typeof PQRS_WF!=='undefined'?PQRS_WF.REVISION_FINAL:'revision_final_nca',
      canal:'correo',
      email_to:toRaw,
      email_cc:val('tramite-notif-cc'),
      email_bcc:val('tramite-notif-bcc'),
      email_subject:val('tramite-notif-asunto'),
      cuerpo:cuerpo,
      notificacion_devuelta:null,
      _notif_devuelta_corregir:false,
      notificacion_reportada:{fecha:fecha,obs:'',por:por,en:new Date().toISOString(),correo_propuesta:true,para:toRaw}
    });
    if(typeof marcarActividadTrasNotifReportada==='function')marcarActividadTrasNotifReportada(tk,por,fecha);
  });
  notif('⏳ Correo diligenciado — pasa a Por revisar del encargado para aprobar y enviar','ok');
  closeTaskModal();
  if(typeof renderActividades==='function')renderActividades();
  return true;
}

async function tramiteAprobarRevisionFinalNotif(expId,taskId){
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  if(!t){notif('Actividad no encontrada','err');return;}
  if(!taskFirmaEnRevisionFinalNotif(t)){notif('No está en revisión final de notificación','err');return;}
  if(tramiteNotifCorreoPropuesta(t)){notif('Notificación por correo: revise y envíe desde ✅ Aprobar','warn');return;}
  if(!tramitePuedeNotificar(t)){notif('Solo el encargado / VITAL puede aprobar la revisión final','err');return;}
  const refId=t.sinExpediente?(t.codigo||expId):expId;
  const wf=getTaskFirmaWf(t);
  const dest=wf.notificacion_reportada
    ?('canal '+(wf.canal||'')+' · '+(wf.notificacion_reportada.fecha||''))
    :(wf.canal||'');
  await finalizarTramiteTrasPublicar(refId,taskId,{
    via:'notificacion',
    destinos:[dest],
    canal:wf.canal||''
  });
  notif('✅ Actividad cerrada tras revisión final de notificación','ok');
  closeTaskModal();
  if(typeof renderActividades==='function')renderActividades();
}

window.tramitePuedeNotificar=tramitePuedeNotificar;
window.tramitePuedeNotificarCorreo=tramitePuedeNotificarCorreo;
window.tramiteNotifSetCanal=tramiteNotifSetCanal;
window.tramiteAprobarRevisionFinalNotif=tramiteAprobarRevisionFinalNotif;
window.taskFirmaEnRevisionFinalNotif=taskFirmaEnRevisionFinalNotif;
window.openTramiteNotificarModal=openTramiteNotificarModal;
window.submitTramiteNotificar=submitTramiteNotificar;

/** Cierra actividad + publica en consulta ciudadana (+ correo opcional externo). */
async function finalizarTramiteTrasPublicar(expId,taskId,opts){
  opts=opts||{};
  const fechaC=typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10);
  if(typeof driveRenombrarSoporteActivoExp==='function'){
    try{await driveRenombrarSoporteActivoExp(expId,taskId,'aprobado');}catch(err){console.warn(err);}
  }
  mutateTask(expId,taskId,function(t){
    normalizeTask(t);
    const repPend=typeof getUltimoReportadoPor==='function'?getUltimoReportadoPor(t):'';
    (t.asignados||[]).forEach(function(a){
      if(a.estado!=='atendido'){
        a.estado='atendido';
        a.fechaAtendida=fechaC;
        if(!a.fechaReportada)a.fechaReportada=fechaC;
      }
    });
    t.fechaReportada=t.fechaReportada||fechaC;
    t.fechaAtendida=fechaC;
    t.estado='Atendida';
    t.publicado=true;
    t.verificadoPor=(typeof taskComentarioAutor==='function'?taskComentarioAutor():'')+' · '+new Date().toLocaleString('es-CO',{hour:'2-digit',minute:'2-digit'});
    t.ultimaRevisionDepto={tipo:'aprobada',fecha:fechaC,por:taskComentarioAutor(),nota:opts.via==='notificacion'?'Aprobada y notificada':'Actividad aprobada y publicada',notificada:opts.via==='notificacion'};
    if(!Array.isArray(t.historial))t.historial=[];
    t.historial.push({tipo:'verificacion',fecha:fechaC,por:taskComentarioAutor(),nota:opts.via==='notificacion'?'Notificación ciudadana':'Publicación en consulta ciudadana',reportadoPor:repPend||''});
    const prev=getTaskFirmaWf(t);
    if(prev.fase||t.requiereFirma){
      const esOfiDoc=String(t.origen||'')==='oficina_firma'
        ||!!prev.doc_comunicado_oficina
        ||!!(t.sinExpediente&&String(t.oficina||'').trim());
      if(esOfiDoc)t.origen='oficina_firma';
      t.firmaWf=Object.assign({},prev,{
        fase:(typeof PQRS_WF!=='undefined'?PQRS_WF.CERRADA:'cerrada_atendida'),
        publicado:true,
        doc_comunicado_oficina:!!(esOfiDoc||prev.doc_comunicado_oficina),
        canal:opts.canal||prev.canal||'',
        notificacion:{en:new Date().toISOString(),a:(opts.destinos||[]).join(', '),por:taskComentarioAutor(),canal:opts.canal||prev.canal||''}
      });
    }
    // Quitar solo la proyección intermedia. El documento notificado y el PDF de soporte se quedan.
    if(opts.via==='notificacion'&&Array.isArray(t.soportes)&&t.soportes.length&&typeof filtrarSoportesTrasNotificar==='function'){
      const pack=filtrarSoportesTrasNotificar(t.soportes);
      t.soportes=pack.keep;
      const vivos={};
      (pack.keep||[]).forEach(function(s){
        const id=String((s&&(s.driveFileId||s.fileId))||'').trim();
        if(id)vivos[id]=true;
      });
      const drop=(pack.drop||[]).filter(function(s){
        if(!s||s===pack.vigente)return false;
        if(typeof esSoporteEnvioCorreoItem==='function'&&esSoporteEnvioCorreoItem(s))return false;
        const id=String(s.driveFileId||s.fileId||'').trim();
        if(id&&vivos[id])return false;
        return true;
      });
      window._tramiteDropProyPend=(window._tramiteDropProyPend||[]).concat(drop.map(function(s){return s.driveFileId||s.fileId;}).filter(Boolean));
    }
    if(typeof syncTaskAggregateState==='function')syncTaskAggregateState(t);
  });
  // mutateTask dispara persist sin await: forzar commit del cierre antes de dar por notificado
  try{
    const eCierre=typeof getExpById==='function'?getExpById(expId):null;
    if(eCierre&&eCierre._exp&&typeof persistExpedienteGranularAsync==='function'){
      const okCierre=await persistExpedienteGranularAsync(eCierre);
      if(!okCierre)console.warn('finalizarTramiteTrasPublicar: cierre no confirmado en Firestore');
    }
  }catch(errC){console.warn('finalizarTramiteTrasPublicar persist:',errC);}
  const dropIds=window._tramiteDropProyPend||[];
  window._tramiteDropProyPend=[];
  if(dropIds.length&&typeof driveDeleteInstitutional==='function'){
    for(let i=0;i<dropIds.length;i++){
      try{await driveDeleteInstitutional(dropIds[i]);}catch(err){}
    }
  }
  if(opts.via==='notificacion'&&typeof applyConceptoReqDesdeNotificacion==='function'){
    try{
      const eNot=typeof getExpById==='function'?getExpById(expId):null;
      const tNot=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
      const fechaN=(tNot&&tNot.firmaWf&&tNot.firmaWf.notificacion_reportada&&tNot.firmaWf.notificacion_reportada.fecha)
        ||fechaC;
      if(eNot&&tNot)applyConceptoReqDesdeNotificacion(eNot,tNot,fechaN,opts.canal||'');
    }catch(errN){console.warn('applyConceptoReqDesdeNotificacion',errN);}
  }
  if(typeof renderActividades==='function')renderActividades();
  if(typeof renderConsulta==='function'&&document.getElementById('pg-con')&&document.getElementById('pg-con').classList.contains('on'))renderConsulta();
}

/** Legacy: no se invoca al «Aprobar y cerrar». El correo de entrega va solo por taskReviewConfirmarYNotificar. */
async function notificarCiudadanoTrasVerificarTramite(expId,taskId){
  const e=getExpById(expId);
  if(!e)return;
  const t=getTaskFromExp(e,taskId);
  const actNom=String((t&&(t.actividad||t.desc))||'').trim();
  const esConceptoSeg=/concepto\s+de\s+seguimiento/i.test(actNom);
  const wf=(t&&typeof getTaskFirmaWf==='function'?getTaskFirmaWf(t):null)||(t&&t.firmaWf)||{};
  let correos=String(wf.email_to||'').split(/[,;]+/).map(function(s){return s.trim().toLowerCase();}).filter(function(s){return s&&s.includes('@');});
  if(!correos.length&&t&&t.interesadoCorreo){
    const v=String(t.interesadoCorreo||'').trim().toLowerCase();
    if(v&&v.includes('@'))correos=[v];
  }
  if(!correos.length){
    if(esConceptoSeg&&typeof notif==='function')
      notif('Concepto de seguimiento aprobado, pero no hay destinatarios digitados en Para para notificar','warn');
    return;
  }
  const expLbl=e._exp||expId;
  let asunto=esConceptoSeg
    ?('Concepto de seguimiento aprobado — expediente '+expLbl)
    :('Documento aprobado — expediente '+expLbl);
  let cuerpo;
  const sop=typeof getSoporteActivo==='function'?getSoporteActivo(t):null;
  const linkDoc=(sop&&(sop.url||sop.preview||sop.driveLink))||'';
  if(esConceptoSeg){
    cuerpo='Estimado(a),\n\nLe informamos que el Concepto de seguimiento del expediente '+expLbl+' ha sido aprobado.\n\n';
    if(linkDoc)cuerpo+='Puede consultar el documento en el siguiente enlace:\n'+linkDoc+'\n\n';
    else cuerpo+='Puede consultarlo en la consulta ciudadana de la Corporación CDA.\n\n';
  }else{
    cuerpo='Estimado(a),\n\nLe informamos que se aprobó el documento de la actividad «'+actNom+'» del expediente '+expLbl+'.\n\nPuede consultarlo en la consulta ciudadana.\n\n';
  }
  const html='<div style="font-family:sans-serif;font-size:14px;line-height:1.5;white-space:pre-wrap">'+escAttr(cuerpo).replace(/\n/g,'<br>')+'</div>';
  try{
    if(typeof sstSolicitarGmailParaAdjuntar==='function'){
      const okG=await sstSolicitarGmailParaAdjuntar();
      if(!okG){
        if(esConceptoSeg&&typeof notif==='function')
          notif('Concepto aprobado; conecte Gmail para enviar el correo a los interesados','warn');
        return;
      }
    }
    if(typeof pqrsEnviarCorreoCiudadano==='function')
      await pqrsEnviarCorreoCiudadano(correos,asunto,html,true,[],{});
    if(esConceptoSeg&&typeof notif==='function')
      notif('📬 Concepto de seguimiento notificado a '+correos.length+' correo(s)','ok');
  }catch(err){
    console.warn('notificarCiudadanoTrasVerificarTramite:',err);
    if(typeof notif==='function')notif('Actividad cerrada; no se pudo enviar correo: '+String(err.message||err).slice(0,80),'warn');
  }
}

/** «Aprobar y cerrar» no manda a Por firmar. Ese paso es solo «Aprobar y pasar para Imprimir». */
function confirmarCierreTaskTramiteAware(expId,taskId){
  return false;
}

/** Filas sintéticas para la paleta PQRSD (trámites / oficios oficina en firma). */
function getTramiteFirmaRowsParaPaletaDirector(modo){
  modo=String(modo||'por_firmar');
  const esDir=typeof esDirectorDsDeguv==='function'&&esDirectorDsDeguv();
  const tasks=(modo==='firmados'&&esDir)
    ?getTareasTramiteFirmaDirectorSeguimiento()
    :getTareasTramiteFirmaPorFase(function(t){
      if(modo==='firmados')return taskFirmaEsFirmadoPendiente(t);
      if(modo==='por_notificar')return taskFirmaEnPorNotificar(t)||taskFirmaEnRevisionFinalNotif(t);
      if(!taskFirmaEnPorFirmar(t))return false;
      // Director: firmados físicos van a «Firmados». VITAL/oficina: siguen en «Por firmar».
      if(esDir&&taskFirmaEsFirmadoPendiente(t))return false;
      return true;
    });
  return tasks.map(function(t){
    const e=t.sinExpediente?null:(typeof getExpById==='function'?getExpById(t.exp||t.codigo):null);
    const nom=e?(typeof getNom==='function'?getNom(e):''):(t.nombre||'(Sin expediente)');
    const ofi=tramiteFirmaOficinaId(t)||(e&&e._pqrs_oficina)||(e&&e._depto)||'';
    const tipoLbl=(typeof taskEsDocumentoComunicadoOficina==='function'?taskEsDocumentoComunicadoOficina(t):t.origen==='oficina_firma')?'Oficio oficina':'Trámite';
    const esOfiDoc=typeof taskEsDocumentoComunicadoOficina==='function'?taskEsDocumentoComunicadoOficina(t):t.origen==='oficina_firma';
    const f=String(typeof taskFirmaFase==='function'?taskFirmaFase(t):((t.firmaWf&&t.firmaWf.fase)||'')).trim();
    const cerrada=f==='cerrada_atendida'||f==='cerrada'||(typeof PQRS_WF!=='undefined'&&f===PQRS_WF.CERRADA)
      ||(typeof taskFirmaEsNotificada==='function'&&taskFirmaEsNotificada(t))
      ||String(t.estado||'')==='Atendida';
    return {
      _exp:t.exp||t.codigo,
      _tramite_firma_task:true,
      _taskId:t.id,
      _fecha:t.fechaReportada||t.vence||(e&&e._fecha)||'',
      _tipo_solicitud:tipoLbl,
      f_f1:t.actividad||t.desc||'Documento para firma',
      _pn_nombre:nom,
      _qd_nombre:nom,
      _depto:e?e._depto:(t.depto||''),
      _estado:e?e._estado:'En trámite',
      _tramite:e?e._tramite:'',
      _pqrs_oficina:ofi||'guaviare',
      _sin_expediente:!!t.sinExpediente,
      _oficina_firma:!!esOfiDoc,
      _oficina_doc_respondida:!!(esOfiDoc&&cerrada)
    };
  });
}
/** Director «Firmados»: trámites que ya firmó (incluye por notificar y cerrados). */
function getTareasTramiteFirmaDirectorSeguimiento(){
  const out=[];
  const pushT=function(t,e){
    if(!t||t.eliminada||!taskPasoPorFirmaDirector(t))return;
    const tramObj=e&&typeof getTram==='function'?getTram(e._tramite,e):null;
    const nt=typeof normalizeTask==='function'?normalizeTask(Object.assign({},t,{
      codigo:(e&&e._exp)||t.codigo||t.exp,
      exp:(e&&e._exp)||t.exp||t.codigo,
      tram:tramObj?tramObj.nombre:((e&&e._tramite)||(t.sinExpediente?'Actividad':'')),
      nombre:e?(typeof getNom==='function'?getNom(e):''):(t.nombre||'(Sin expediente)'),
      depto:(e&&e._depto)||t.depto||'',
      sinExpediente:!!t.sinExpediente
    })):t;
    out.push(nt);
  };
  (typeof exps!=='undefined'?exps:[]).forEach(function(e){
    if(!e)return;
    const esPq=typeof esPqrsSecretaria==='function'&&esPqrsSecretaria(e);
    if(!esPq&&typeof esTramitePqrs==='function'&&esTramitePqrs(e._tramite))return;
    (e.tasks||[]).forEach(function(t){
      // PQRSD: solo actividades posteriores que firmaron por el flujo de trámite
      if(esPq){
        const fw=getTaskFirmaWf(t);
        if(!((fw.firma_fisica&&fw.firma_fisica.en)||(fw.firma_director&&fw.firma_director.en)))return;
      }
      pushT(t,e);
    });
  });
  (typeof actividadesLibres!=='undefined'?actividadesLibres:[]).forEach(function(raw){
    const t=typeof normalizeActLibre==='function'?normalizeActLibre(raw):(raw||{});
    pushT(t,null);
  });
  return out;
}
window.getTareasTramiteFirmaDirectorSeguimiento=getTareasTramiteFirmaDirectorSeguimiento;
/** Documentos/comunicados de oficina ya notificados o cerrados → paleta Respondidas.
 *  Director (DS): no incluye docs de otras oficinas ni los que pasó a firma (van a «Firmados»).
 *  Oficinas: solo los de su oficina (incl. oficios ya firmados/notificados).
 */
function getOficinaDocRespondidasRows(oficinaId,esDir){
  const ofi=String(oficinaId||'').trim();
  const faseCerrada=typeof PQRS_WF!=='undefined'?PQRS_WF.CERRADA:'cerrada_atendida';
  const out=[];
  (typeof actividadesLibres!=='undefined'?actividadesLibres:[]).forEach(function(raw){
    const t=typeof normalizeActLibre==='function'?normalizeActLibre(raw):(raw||{});
    if(!t||t.eliminada||t.origen!=='oficina_firma')return;
    const f=String(typeof taskFirmaFase==='function'?taskFirmaFase(t):((t.firmaWf&&t.firmaWf.fase)||'')).trim();
    const cerrada=f===faseCerrada||f==='cerrada_atendida'||f==='cerrada'
      ||(typeof taskFirmaEsNotificada==='function'&&taskFirmaEsNotificada(t))
      ||String(t.estado||'')==='Atendida';
    if(!cerrada)return;
    // Excluir los que siguen en por firmar / por notificar
    if(typeof taskFirmaEnPorFirmar==='function'&&taskFirmaEnPorFirmar(t))return;
    if(typeof taskFirmaEnPorNotificar==='function'&&taskFirmaEnPorNotificar(t))return;
    const ofiT=typeof tramiteFirmaOficinaId==='function'?tramiteFirmaOficinaId(t):String(t.oficina||'');
    const pasoFirmaDir=typeof taskPasoPorFirmaDirector==='function'&&taskPasoPorFirmaDirector(t);
    if(esDir){
      // Director: Respondidas = solo lo que él emite como oficina (ds_deguv), sin firma de Director.
      // Oficios firmados de otras oficinas → paleta «Firmados», no aquí.
      if(pasoFirmaDir)return;
      if(ofiT&&ofiT!=='ds_deguv')return;
      if(ofi&&ofi!=='ds_deguv'&&ofiT!==ofi)return;
    }else{
      if(ofi&&ofiT!==ofi)return;
    }
    const wf=t.firmaWf&&typeof t.firmaWf==='object'?t.firmaWf:{};
    const tipoWf=String(wf.tipo||'').trim();
    const TIPO_MSG=typeof PQRS_WF_TIPO!=='undefined'?PQRS_WF_TIPO.MENSAJE:'mensaje';
    const tipoLbl=tipoWf===TIPO_MSG||tipoWf==='mensaje'?'Mensaje / comunicado':'Oficio oficina';
    out.push({
      _exp:t.codigo||t.id,
      _tramite_firma_task:true,
      _taskId:t.id,
      _fecha:t.fechaAtendida||t.fechaReportada||(wf.cerrado_en||'').slice(0,10)||'',
      _tipo_solicitud:tipoLbl,
      f_f1:t.actividad||t.desc||'Documento / comunicado',
      _pn_nombre:'(Sin expediente)',
      _qd_nombre:'(Sin expediente)',
      _depto:t.depto||'',
      _estado:'Atendido',
      _tramite:'',
      _pqrs_oficina:ofiT||'guaviare',
      _sin_expediente:true,
      _oficina_firma:true,
      _oficina_doc_respondida:true
    });
  });
  return out;
}
window.getOficinaDocRespondidasRows=getOficinaDocRespondidasRows;
/** Abre Documento/comunicado desde Respondidas con rail vertical (mismo modal de revisión PQRSD). */
function openOficinaDocRespondida(expId,taskId){
  expId=String(expId||'').trim();
  taskId=String(taskId||'').trim();
  if(!expId||!taskId){notif('Documento no encontrado','err');return;}
  if(typeof openTaskCommentsModal==='function')
    openTaskCommentsModal(expId,taskId,{verDocumento:true,oficinaDocRespondida:true});
  else if(typeof openTaskVerDocumentoResp==='function')
    openTaskVerDocumentoResp(expId,taskId);
}
window.openOficinaDocRespondida=openOficinaDocRespondida;
/** Filtra filas de trámite-firma por oficina (Director ve todas). */
function filterTramiteFirmaRowsPorOficina(rows,oficinaId,esDir,opts){
  rows=Array.isArray(rows)?rows:[];
  opts=opts&&typeof opts==='object'?opts:{};
  if(esDir)return rows;
  if(opts.paletaPorFirmar){
    if(typeof pqrsSesionConsolidaPorFirmarTodasOficinas==='function'&&pqrsSesionConsolidaPorFirmarTodasOficinas())return rows;
    if(typeof pqrsVisiblePaletaPorFirmar==='function')
      return rows.filter(function(r){
        const t=r&&r._taskId&&typeof getTaskAny==='function'?getTaskAny(r._exp,r._taskId):null;
        return pqrsVisiblePaletaPorFirmar(r,t);
      });
  }
  const ofi=String(oficinaId||'').trim();
  if(!ofi)return rows;
  return rows.filter(function(r){return String(r._pqrs_oficina||'')===ofi;});
}

/** Modal de firma del Director para trámites (misma UX que PQRSD). */
function openTramiteDirectorFirmarModal(expId,taskId,mode){
  expId=String(expId||'').trim();
  taskId=String(taskId||'').trim();
  mode=String(mode||'').trim();
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  if(!t){notif('Actividad no encontrada','err');return;}
  if(!taskFirmaEnPorFirmar(t)){notif('Esta actividad no está en «Por firmar»','err');return;}
  const esDirector=typeof esDirectorDsDeguv==='function'&&esDirectorDsDeguv();
  const atajo=tramitePuedeAtajoFirmaGestion(t);
  if(!esDirector&&!atajo){notif('Solo el Director, VITAL, encargado u oficina dueña pueden gestionar la firma','err');return;}
  const refId=t.sinExpediente?(t.codigo||expId):expId;
  // Modos dedicados del Director (misma UX que PQRSD)
  if(esDirector&&(mode==='ver'||mode==='cargar'||mode==='ya_firmado'||mode==='devolver')){
    return openTramiteDirectorAccionModal(refId,taskId,mode);
  }
  if(esDirector){
    return openTramiteDirectorAccionModal(refId,taskId,'ver');
  }
  // Oficina dueña: mismo atajo que PQRSD (cargar / ya firmado → notificar)
  if(tramitePuedeGestionarComoOficina(t)&&(mode==='cargar'||mode==='ya_firmado'||mode==='gestionar'||!mode)){
    if(mode==='ya_firmado'||(mode==='gestionar'&&taskFirmaEsFirmadoPendiente(t))){
      if(taskFirmaEsFirmadoPendiente(t))return tramitePasarAPorNotificar(refId,taskId);
      return tramiteMarcarFirmadoFisico(refId,taskId);
    }
    return openTramiteAtajoFirmadoModal(refId,taskId);
  }
  // VITAL / encargado: flujo previo (comentarios / marcar firmado)
  if(typeof openTaskCommentsModal==='function'){
    openTaskCommentsModal(refId,taskId);
    return;
  }
  tramiteMarcarFirmadoFisico(refId,taskId);
}

function _tramiteDirectorDocUrls(t){
  const sop=typeof getSoporteActivo==='function'?getSoporteActivo(t):null;
  const link=(sop&&(sop.url||sop.preview||sop.driveLink))||'';
  if(!link)return{preview:'',view:'',download:'',nombre:''};
  let preview=link,view=link,download=link;
  if(typeof parseDrivePreviewUrl==='function'){
    const p=parseDrivePreviewUrl(link);
    if(p){
      preview=p.preview||p.url||link;
      view=p.url||link;
      download=p.download||p.url||link;
    }
  }else{
    preview=String(link).replace(/\/view(\?.*)?$/,'/preview');
  }
  return{preview,view,download,nombre:(sop&&(sop.nombre||sop.name))||'Documento'};
}

function openTramiteDirectorAccionModal(expId,taskId,mode){
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  if(!t){notif('Actividad no encontrada','err');return;}
  if(!(typeof esDirectorDsDeguv==='function'&&esDirectorDsDeguv())&&!(typeof esAdministrador==='function'&&esAdministrador())){
    notif('Solo el Director puede usar esta acción','err');return;
  }
  const refId=t.sinExpediente?(t.codigo||expId):expId;
  const e=tramiteFirmaExpCtx(t,expId);
  const wf=getTaskFirmaWf(t);
  const urls=_tramiteDirectorDocUrls(t);
  const quien=String(wf.notificar_por||'').trim()||'— (sin designar)';
  const actNom=String(t.actividad||t.desc||'Actividad').trim();
  const expLbl=t.sinExpediente?(t.codigo||expId):((e&&e._exp)||expId);
  if(typeof abrirPqrsModalPrep==='function')abrirPqrsModalPrep();
  const ov=document.getElementById('task-modal-overlay');
  const tit=document.getElementById('task-modal-title');
  const body=document.getElementById('task-modal-body');
  const modal=ov?ov.querySelector('.task-modal'):null;
  if(!ov||!body)return;
  if(modal){
    if(mode==='ya_firmado'){
      modal.classList.remove('task-modal-wide','task-modal-firma');
      modal.classList.add('enviar-modal-only','task-modal-firma-fisica');
    }else{
      modal.classList.remove('enviar-modal-only','task-modal-firma-fisica');
      modal.classList.add('task-modal-wide');
      modal.classList.add('task-modal-firma');
    }
  }
  const infoReadonly='<div style="padding:10px;background:var(--sf2);border:1px solid var(--bd);border-radius:var(--r);margin-bottom:12px;font-size:12px">'+
    '<div style="font-size:11px;font-weight:600;color:var(--tx2);margin-bottom:6px">Datos de la actividad</div>'+
    '<div style="margin-bottom:4px">Actividad: <strong>'+escAttr(actNom)+'</strong></div>'+
    '<div style="margin-bottom:4px">'+(t.sinExpediente?'Código':'Expediente')+': <strong>'+escAttr(expLbl)+'</strong></div>'+
    '<div>Quién notificará: <strong>'+escAttr(quien)+'</strong></div></div>';
  let preview='';
  if(urls.preview){
    preview='<div style="margin-bottom:12px">'+
      '<div style="font-size:12px;font-weight:600;margin-bottom:6px">Documento a firmar'+(urls.nombre?' — '+escAttr(urls.nombre):'')+'</div>'+
      '<div class="pqrs-firma-preview"><iframe title="Vista del documento" src="'+escAttr(urls.preview)+'"></iframe></div>'+
      '<div class="fx" style="gap:8px;flex-wrap:wrap;margin-top:8px">'+
      '<a class="btn bsm" href="'+escAttr(urls.download||urls.view)+'" target="_blank" rel="noopener" style="background:#0f766e;color:#fff;border-color:#0f766e">⬇ Descargar</a>'+
      (urls.view?'<button type="button" class="btn bsm" onclick="openDriveVentanaEmergente(\''+escAttr(urls.view)+'\')">↗ Abrir en ventana</button>':'')+
      '</div></div>';
  }else{
    preview='<div style="padding:10px;background:var(--rdl);border-radius:var(--r);margin-bottom:12px;font-size:12px">No hay documento de soporte para previsualizar.</div>';
  }
  let histHtml='';
  if(Array.isArray(t.historial)&&t.historial.length){
    histHtml='<div class="pqrs-det-sec"><div class="pqrs-det-k">Historial de la actividad</div>'+
      t.historial.slice(-12).map(function(h){
        return '<div style="font-size:12px;margin-bottom:4px"><strong>'+escAttr(fmtF(h.fecha||''))+'</strong> · '+escAttr(h.tipo||'')+(h.nota?': '+escAttr(h.nota):'')+(h.por?' · '+escAttr(h.por):'')+'</div>';
      }).join('')+'</div>';
  }
  let docsExp='';
  if(e&&!t.sinExpediente&&typeof collectEnlacesExpediente==='function'){
    const links=(collectEnlacesExpediente(e)||[]).filter(function(l){return l&&(l.url||l.link);}).slice(0,20);
    if(links.length){
      docsExp='<div class="pqrs-det-sec"><div class="pqrs-det-k">Documentos del expediente</div>'+
        links.map(function(l){
          return '<div style="font-size:12px;margin-bottom:3px">📄 <a href="'+escAttr(l.url||l.link)+'" target="_blank" rel="noopener">'+escAttr(l.label||l.nombre||l.tipo||'Documento')+'</a></div>';
        }).join('')+'</div>';
    }
  }
  let titulo=typeof taskModalVistaDocTitulo==='function'?taskModalVistaDocTitulo(t,expId,e):(expLbl+(actNom?' · '+actNom:''));
  let html='';
  if(mode==='ver'){
    titulo=typeof taskModalVistaDocTitulo==='function'?taskModalVistaDocTitulo(t,expId,e):('👁 Ver documento — '+expLbl);
    html='<div style="font-size:13px;font-weight:600;margin-bottom:.35rem">Documento a firmar (trámite)</div>'+
      '<div style="font-size:11px;color:var(--tx2);margin-bottom:10px">Solo lectura: auto, resolución u otro documento de la actividad. No puede asignar responsable ni asociar.</div>'+
      preview+infoReadonly+docsExp+histHtml+
      '<div class="pqrs-firma-actions"><button type="button" class="btn bsm" onclick="closeTaskModal()">Cerrar</button></div>';
  }else if(mode==='cargar'){
    titulo='📤 Cargar documento firmado — '+expLbl;
    const dirPdfCtx=typeof sstFileCtxKeyTramiteDirectorPdf==='function'?sstFileCtxKeyTramiteDirectorPdf(refId,taskId):('tramite-director-pdf:'+refId+':'+taskId);
    const dirPdfPick=typeof sstFilePickBlock==='function'
      ?sstFilePickBlock({inputId:'tramite-director-pdf-file',listId:'tramite-director-pdf-list',ctxKey:dirPdfCtx,label:'Seleccionar PDF firmado',accept:'.pdf,application/pdf'})
      :'';
    let selNotif='';
    if(typeof _pqrsOpcionesNotificadorHtml==='function'&&e){
      selNotif=_pqrsOpcionesNotificadorHtml(e,wf,wf.notificar_por||wf.notificar_por_propuesto||'',{
        modo:'firma',id:'tramite-notif-por-sel',todosResponsables:true,deptoId:(e&&e._depto)||t.depto
      });
    }
    html='<div style="font-size:13px;font-weight:600;margin-bottom:.35rem">Cargar PDF ya firmado</div>'+
      '<div style="font-size:11px;color:var(--tx2);margin-bottom:10px">Suba el documento firmado. Pasará a <strong>Por notificar</strong> a la persona designada (puede cambiarla).</div>'+
      preview+infoReadonly+
      (selNotif?'<div style="margin-bottom:12px;padding:10px;border:1px solid var(--bd);border-radius:var(--r);background:var(--sf2)">'+selNotif+'</div>':'')+
      '<div style="margin-bottom:12px;padding:10px;border:1px solid var(--bd);border-radius:var(--r);background:#0d5c2e08">'+
      dirPdfPick+
      '</div>'+
      '<div class="pqrs-firma-actions">'+
      '<button type="button" class="btn bsm bp" id="tramite-director-firmar-btn" onclick="tramiteDirectorConfirmarFirmado(\''+escAttr(expId)+'\',\''+escAttr(taskId)+'\')">📤 Confirmar y pasar a notificar</button>'+
      '<button type="button" class="btn bsm" onclick="closeTaskModal()">Cancelar</button></div>';
  }else if(mode==='ya_firmado'){
    titulo='✍️ Firma física — '+expLbl;
    html='<div style="font-size:13px;font-weight:600;margin-bottom:.35rem">Confirmar firma física</div>'+
      infoReadonly+
      '<div class="pqrs-firma-actions">'+
      '<button type="button" class="btn bsm" style="background:#15803d;color:#fff;border-color:#15803d" onclick="tramiteDirectorMarcarYaFirmado(\''+escAttr(expId)+'\',\''+escAttr(taskId)+'\')">✍️ Confirmar firma física</button>'+
      '<button type="button" class="btn bsm" onclick="closeTaskModal()">Cancelar</button></div>';
  }else if(mode==='devolver'){
    titulo='↩ Devolver documento — '+expLbl;
    html='<div style="font-size:13px;font-weight:600;margin-bottom:.35rem">Devolver por error / corrección</div>'+
      '<div style="font-size:11px;color:var(--tx2);margin-bottom:10px">La actividad quedará <strong>Por corregir</strong> (por ejecutar) para el encargado u oficina.</div>'+
      preview+
      '<div style="margin-bottom:12px;padding:10px;border:1px dashed var(--or);border-radius:var(--r);background:#fff7ed">'+
      '<textarea id="tramite-director-devolver-motivo" placeholder="Indique el error o qué debe corregirse…" style="width:100%;min-height:80px;padding:8px;border:1px solid var(--bd);border-radius:var(--r);font-size:12px;box-sizing:border-box;font-family:\'DM Sans\',sans-serif"></textarea></div>'+
      '<div class="pqrs-firma-actions">'+
      '<button type="button" class="btn bsm bd2" onclick="tramiteDirectorDevolver(\''+escAttr(expId)+'\',\''+escAttr(taskId)+'\')">↩ Devolver documento</button>'+
      '<button type="button" class="btn bsm" onclick="closeTaskModal()">Cancelar</button></div>';
  }
  if(tit)tit.textContent=titulo;
  body.innerHTML=html;
  window._tramiteDirectorSignedFile=null;
  if(mode==='cargar'){
    const dirPdfCtx=typeof sstFileCtxKeyTramiteDirectorPdf==='function'?sstFileCtxKeyTramiteDirectorPdf(refId,taskId):('tramite-director-pdf:'+refId+':'+taskId);
    if(typeof sstFileStagingReset==='function')sstFileStagingReset(dirPdfCtx);
    if(typeof sstFileInitPick==='function')sstFileInitPick('tramite-director-pdf-file');
  }
  ov.classList.add('on');
  window._taskModalCtx={mode:'tramiteDirectorAccion',accion:mode,expId,taskId};
}

function tramiteDirectorGetSignedPdfBlob(refId,taskId){
  const ctxKey=typeof sstFileCtxKeyTramiteDirectorPdf==='function'?sstFileCtxKeyTramiteDirectorPdf(refId,taskId):('tramite-director-pdf:'+refId+':'+taskId);
  if(typeof sstFileGetMainBlob==='function'){
    const b=sstFileGetMainBlob(ctxKey);
    if(b)return b;
  }
  return window._tramiteDirectorSignedFile||null;
}
function tramiteDirectorAddSignedPdf(){
  (typeof sstSolicitarGmailParaAdjuntar==='function'?sstSolicitarGmailParaAdjuntar():Promise.resolve(true)).then(function(ok){
    if(!ok)return;
    const inp=document.getElementById('tramite-director-pdf-file');
    if(inp)inp.click();
  });
}
function tramiteDirectorOnSignedPdf(inp){
  const f=inp&&inp.files&&inp.files[0];
  window._tramiteDirectorSignedFile=f||null;
  const box=document.getElementById('tramite-director-pdf-list');
  if(!box)return;
  if(!f){box.innerHTML='';return;}
  box.innerHTML='<div class="fx" style="gap:6px;align-items:center;font-size:12px;padding:4px 6px;background:var(--sf2);border-radius:var(--r)">📎 '+escAttr(f.name)+
    '<button type="button" class="btn bsm bd2" onclick="window._tramiteDirectorSignedFile=null;document.getElementById(\'tramite-director-pdf-file\').value=\'\';document.getElementById(\'tramite-director-pdf-list\').innerHTML=\'\'">✕</button></div>';
}
function tramiteDirectorMarcarYaFirmado(expId,taskId){
  const puedeDir=typeof esDirectorDsDeguv==='function'&&esDirectorDsDeguv();
  if(!puedeDir&&!(typeof esAdministrador==='function'&&esAdministrador())){notif('Solo el Director puede marcar firmado','err');return;}
  setTaskFirmaWf(expId,taskId,{
    firma_fisica:{por:taskComentarioAutor(),en:new Date().toISOString(),modo:'fisico'},
    firma_director:{por:taskComentarioAutor(),en:new Date().toISOString(),modo:'fisico'}
  });
  closeTaskModal();
  notif('✍️ Firma física registrada — queda en «Firmados»','ok');
  if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
  if(typeof renderActividades==='function')renderActividades();
}
async function tramiteDirectorConfirmarFirmado(expId,taskId){
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  if(!t){notif('Actividad no encontrada','err');return;}
  const refId=t.sinExpediente?(t.codigo||expId):expId;
  const file=tramiteDirectorGetSignedPdfBlob(refId,taskId);
  if(!file){notif('Seleccione el PDF firmado','err');return;}
  const btn=document.getElementById('tramite-director-firmar-btn');
  if(btn){btn.disabled=true;btn.textContent='Procesando…';}
  try{
    if(typeof sstSolicitarGmailParaAdjuntar==='function'){
      const okG=await sstSolicitarGmailParaAdjuntar();
      if(!okG){if(btn){btn.disabled=false;btn.textContent='📤 Confirmar y pasar a notificar';}return;}
    }
    const e=tramiteFirmaExpCtx(t,expId);
    if(typeof sstCargaShow==='function')sstCargaShow({title:'Cargando PDF firmado',message:'Subiendo documento…',sub:file.name||'PDF',pct:20});
    const up=await tramiteUploadPdfFirmado(file,t,e,expId);
    const pdfLink=up&&(up.driveLink||up.previewLink)||'';
    if(typeof driveRenombrarSoporteActivoExp==='function'){
      try{await driveRenombrarSoporteActivoExp(expId,taskId,'por_notificar');}catch(errR){console.warn(errR);}
    }
    const inicio=typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10);
    const wfPrev=getTaskFirmaWf(t);
    const canal=String(wfPrev.canal||'correo').trim();
    const esCorreo=canal==='correo'||(typeof PQRS_WF_CANAL!=='undefined'&&canal===PQRS_WF_CANAL.CORREO);
    const sinPlazo=esCorreo;
    let vence='';
    if(!sinPlazo&&typeof addDiasHabiles==='function')vence=addDiasHabiles(inicio,5);
    let notifPor=typeof _pqrsLeerNotifPorSel==='function'?_pqrsLeerNotifPorSel('tramite-notif-por-sel'):'';
    if(!notifPor&&typeof tramiteResolverNotificarPor==='function')notifPor=tramiteResolverNotificarPor(t,'');
    else if(!notifPor)notifPor=String(wfPrev.notificar_por||wfPrev.notificar_por_propuesto||'').trim();
    const patchNotif={
      fase:(typeof PQRS_WF!=='undefined'?PQRS_WF.PENDIENTE_NOTIF:'pendiente_notificacion'),
      firma_director:{por:taskComentarioAutor(),en:new Date().toISOString(),pdfLink:pdfLink,modo:'digital'},
      firma_fisica:null,
      notif_inicio:inicio,
      notif_vence:vence,
      notif_plazo_dias:sinPlazo?0:5,
      notif_sin_plazo:!!sinPlazo
    };
    // Siempre fijar notificar_por al entrar a Por notificar (antes solo propuesto en correo sin plazo).
    if(notifPor){
      patchNotif.notificar_por=notifPor;
      patchNotif.notificar_por_propuesto=notifPor;
    }
    setTaskFirmaWf(expId,taskId,patchNotif);
    mutateTask(expId,taskId,function(tk){
      if(typeof tramiteSincronizarParticipacionPostAprobacionFirma==='function')
        tramiteSincronizarParticipacionPostAprobacionFirma(tk);
      if(typeof syncTaskAggregateState==='function')syncTaskAggregateState(tk);
    });
    if(typeof sstCargaDone==='function'&&window._confirmRadicacionLoading)sstCargaDone({holdMs:200});
    window._tramiteDirectorSignedFile=null;
    closeTaskModal();
    if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
    if(typeof renderActividades==='function')renderActividades();
  }catch(err){
    if(typeof sstCargaHide==='function')sstCargaHide();
    notif('Error: '+String(err.message||err).slice(0,100),'err');
    if(btn){btn.disabled=false;btn.textContent='📤 Confirmar y pasar a notificar';}
  }
}
function tramiteDirectorDevolver(expId,taskId){
  const motivo=String((document.getElementById('tramite-director-devolver-motivo')||{}).value||'').trim();
  if(!motivo){notif('Indique el motivo de la devolución','err');return;}
  if(typeof directorDevolverDesdePorFirmar==='function'){
    directorDevolverDesdePorFirmar(expId,taskId,motivo);
    return;
  }
  const por=typeof taskComentarioAutor==='function'?taskComentarioAutor():'DS DEGUV';
  mutateTask(expId,taskId,function(tk){
    if(!tk)return;
    const prev=(typeof getTaskFirmaWf==='function'?getTaskFirmaWf(tk):(tk.firmaWf||{}))||{};
    tk.firmaWf=Object.assign({},prev,{
      fase:'',
      firma_fisica:null,
      firma_director:null,
      listo_firma:null,
      impreso:null,
      devolucion_director:{por:por,en:new Date().toISOString(),motivo:motivo,fase_prev:prev.fase||''}
    });
    tk._firma_proyeccion_atendida=false;
    if(typeof resetTaskPorCorregir==='function')resetTaskPorCorregir(tk,motivo);
    else{
      tk.fechaAtendida='';
      tk.verificadoPor='';
      tk.estado='Por corregir';
    }
    if(!Array.isArray(tk.comentarios))tk.comentarios=[];
    tk.comentarios.push({autor:por,fecha:new Date().toISOString(),texto:'[Devolución Director — por firmar] '+motivo,rol:'asignador',incluidoEnReporte:false});
    if(!Array.isArray(tk.historial))tk.historial=[];
    tk.historial.push({tipo:'devuelto_director_firma',fecha:typeof hoy==='function'?hoy():'',ts:Date.now(),por:por,nota:motivo});
  });
  closeTaskModal();
  notif('↩ Documento devuelto — queda por corregir','ok');
  if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
  if(typeof renderActividades==='function')renderActividades();
}

window.openTramiteDirectorAccionModal=openTramiteDirectorAccionModal;
window.tramiteDirectorAddSignedPdf=tramiteDirectorAddSignedPdf;
window.tramiteDirectorOnSignedPdf=tramiteDirectorOnSignedPdf;
window.tramiteDirectorMarcarYaFirmado=tramiteDirectorMarcarYaFirmado;
window.tramiteDirectorConfirmarFirmado=tramiteDirectorConfirmarFirmado;
window.tramiteDirectorDevolver=tramiteDirectorDevolver;

window.resolveActividadRequiereFirma=resolveActividadRequiereFirma;
window.tramiteFirmaExpCtx=tramiteFirmaExpCtx;
window.getTaskFirmaWf=getTaskFirmaWf;
window.setTaskFirmaWf=setTaskFirmaWf;
window.taskFirmaFase=taskFirmaFase;
window.taskEnFlujoFirmaTramite=taskEnFlujoFirmaTramite;
window.taskFirmaEnParaFirma=taskFirmaEnParaFirma;
window.taskFirmaEnPorFirmar=taskFirmaEnPorFirmar;
window.taskFirmaEsFirmadoPendiente=taskFirmaEsFirmadoPendiente;
window.taskFirmaEnPorNotificar=taskFirmaEnPorNotificar;
window.taskFirmaEstadoUi=taskFirmaEstadoUi;
window.getTareasTramiteFirmaPorFase=getTareasTramiteFirmaPorFase;
window.getTramiteFirmaRowsParaPaletaDirector=getTramiteFirmaRowsParaPaletaDirector;
window.openTramiteDirectorFirmarModal=openTramiteDirectorFirmarModal;
window.taskRequiereFirmaEffective=taskRequiereFirmaEffective;
window.renderTramiteFirmaVerifyExtrasHtml=renderTramiteFirmaVerifyExtrasHtml;
window.tramiteEnviarAFirmaDesdeRevision=tramiteEnviarAFirmaDesdeRevision;
window.tramiteSincronizarParticipacionPostAprobacionFirma=tramiteSincronizarParticipacionPostAprobacionFirma;
window.tramiteMarcarImpreso=tramiteMarcarImpreso;
window.tramitePasarAPorFirmar=tramitePasarAPorFirmar;
window.tramiteMarcarFirmadoFisico=tramiteMarcarFirmadoFisico;
window.tramitePasarAPorNotificar=tramitePasarAPorNotificar;
window.openTramiteNotificarModal=openTramiteNotificarModal;
window.submitTramiteNotificar=submitTramiteNotificar;
window.finalizarTramiteTrasPublicar=finalizarTramiteTrasPublicar;
window.notificarCiudadanoTrasVerificarTramite=notificarCiudadanoTrasVerificarTramite;
window.confirmarCierreTaskTramiteAware=confirmarCierreTaskTramiteAware;
function tramiteLibreParaImprimir(expId,taskId,opts){
  return tramiteEnviarAFirmaDesdeRevision(expId,taskId,Object.assign({modo:'imprimir'},opts||{}));
}
function tramiteLibreParaFirma(expId,taskId,opts){
  return tramiteEnviarAFirmaDesdeRevision(expId,taskId,Object.assign({modo:'firma'},opts||{}));
}
window.tramiteLibreParaImprimir=tramiteLibreParaImprimir;
window.tramiteLibreParaFirma=tramiteLibreParaFirma;

/**
 * Atajo desde Por revisar: documento ya firmado → subir PDF (opcional) → Por notificar.
 * No pasa por Por imprimir / Por firmar.
 */
function openTramiteAtajoFirmadoModal(expId,taskId){
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  if(!t){notif('Actividad no encontrada','err');return;}
  const e=tramiteFirmaExpCtx(t,expId);
  if(typeof expPqrsBloqueaFlujoTramite==='function'&&expPqrsBloqueaFlujoTramite(e,t)){notif('Use el flujo PQRSD','err');return;}
  const refId=t.sinExpediente?(t.codigo||expId):expId;
  const ov=document.getElementById('task-modal-overlay');
  const tit=document.getElementById('task-modal-title');
  const body=document.getElementById('task-modal-body');
  const modal=ov?ov.querySelector('.task-modal'):null;
  if(!ov||!body)return;
  if(tit)tit.textContent='Cargar firmado → Por notificar';
  if(modal){modal.classList.remove('task-modal-wide');modal.classList.add('enviar-modal-only');}
  const eid=escAttr(refId),tid=escAttr(taskId);
  const atajoCtx=typeof sstFileCtxKeyTramiteAtajoFirmado==='function'?sstFileCtxKeyTramiteAtajoFirmado(refId,taskId):('tramite-atajo-firmado:'+refId+':'+taskId);
  const atajoPick=typeof sstFilePickBlock==='function'
    ?sstFilePickBlock({inputId:'tramite-atajo-firmado-file',listId:'tramite-atajo-firmado-list',ctxKey:atajoCtx,label:'Seleccionar PDF firmado',accept:'application/pdf,.pdf',btnClass:'btn bsm',getUploadCtx:typeof sstFileUploadCtxForExpTask==='function'?sstFileUploadCtxForExpTask(refId,taskId):null})
    :'';
  body.innerHTML='<div style="font-size:12px;color:var(--tx2);margin-bottom:10px">Pasadizo desde revisión: el documento <strong>ya está firmado</strong>. Suba el PDF firmado (recomendado) o confirme sin archivo; la actividad irá a <strong>Por notificar</strong>.</div>'+
    '<div style="margin-bottom:12px;padding:10px;border:1px dashed #0f766e;border-radius:var(--r);background:#0f766e12">'+
    atajoPick+
    '</div>'+
    '<div class="fx" style="gap:8px;flex-wrap:wrap">'+
    '<button type="button" class="btn bsm bp" id="tramite-atajo-firmado-btn" onclick="tramiteAtajoFirmadoConfirmar(\''+eid+'\',\''+tid+'\',false)">⬆ Cargar y pasar a Por notificar</button>'+
    '<button type="button" class="btn bsm" style="background:#15803d;color:#fff;border-color:#15803d" onclick="tramiteAtajoFirmadoConfirmar(\''+eid+'\',\''+tid+'\',true)">✓ Ya firmado (sin PDF) → Por notificar</button>'+
    '<button type="button" class="btn bsm" onclick="tramiteAtajoFirmadoConfirmar(\''+eid+'\',\''+tid+'\',false,true)">📬 Cargar y notificar ahora</button>'+
    '<button type="button" class="btn bsm" onclick="closeTaskModal()">Cancelar</button></div>';
  window._tramiteAtajoFirmadoFile=null;
  if(typeof sstFileStagingReset==='function')sstFileStagingReset(atajoCtx);
  if(typeof sstFileInitPick==='function')sstFileInitPick('tramite-atajo-firmado-file');
  ov.classList.add('on');
  window._taskModalCtx={expId:refId,taskId,mode:'tramiteAtajoFirmado'};
}
/**
 * Panel lateral: cargar documento firmado.
 * VITAL/encargado: tras elegir PDF → acordeón (1) notificar por correo · (2) asignar quién notifica.
 */
function renderAtajoFirmadoDocsAnexosHtml(e,t,expId,taskId,esPqrs,ctxKey){
  ctxKey=ctxKey||(typeof sstFileCtxKeyTramiteAtajoFirmado==='function'
    ?sstFileCtxKeyTramiteAtajoFirmado(expId,taskId)
    :('tramite-atajo-firmado:'+expId+':'+taskId));
  const docs=typeof collectDocsParaNotificacionCorreo==='function'?collectDocsParaNotificacionCorreo(e,t):[];
  const anexos=docs.filter(function(d){
    if(!d||d.excluido_notif)return false;
    return d._notif_rol==='anexo'
      ||(typeof _pqrsDocEsAnexoRespuesta==='function'&&_pqrsDocEsAnexoRespuesta(d))
      ||(typeof soporteEsAnexoEntrega==='function'&&soporteEsAnexoEntrega(d));
  });
  const eid=escAttr(expId),tid=escAttr(taskId);
  const it=typeof sstFileGetMainItem==='function'?sstFileGetMainItem(ctxKey):null;
  const listo=!!(it&&(it.blob||it.blobUrl||it.state==='uploaded'||it.state==='uploading'||it.nombre));
  let h='<div id="atajo-firmado-docs-box" data-atajo-ctx="'+escAttr(ctxKey)+'" data-atajo-exp="'+eid+'" data-atajo-task="'+tid+'" data-atajo-pqrs="'+(esPqrs?'1':'0')+'" style="margin:8px 0 12px;padding:8px 10px;background:var(--sf);border:1px solid var(--bd);border-radius:var(--r)">';
  h+='<div style="font-size:12px;font-weight:600;margin-bottom:6px">Documentos para notificar</div>';
  if(listo){
    const lbl=String(it.nombre||'Documento firmado.pdf').trim();
    const canPrev=!!(it.blobUrl||it.previewLink||it.driveLink||it.blob);
    const previewBtn=canPrev
      ?('<button type="button" class="btn bsm bic act-ico" onclick="sstFilePreview(\''+jsStr(ctxKey)+'\',\''+jsStr(it.id)+'\')" title="Ver documento">🔍</button>')
      :'';
    const delBtn='<button type="button" class="btn bsm bic act-ico bd2" onclick="atajoFirmadoQuitarPdfFirmado(\''+jsStr(ctxKey)+'\')" title="Quitar documento">🗑</button>';
    h+='<div class="sst-file-row" style="margin-bottom:6px">'+
      '<span class="sst-file-row-name" title="'+escAttr(lbl)+'">📄 '+escAttr(lbl)+'</span>'+
      '<span class="sst-file-row-ok" title="Cargado">✓</span>'+
      '<div class="sst-file-row-actions">'+previewBtn+delBtn+'</div></div>';
  }
  if(anexos.length){
    h+='<div style="font-size:11px;font-weight:600;margin:8px 0 4px;color:var(--tx2)">Anexos aprobados ('+anexos.length+')</div>';
    anexos.forEach(function(d,i){
      const n=d.anexo_n||(typeof _pqrsAnexoNumero==='function'?_pqrsAnexoNumero(d,anexos):0)||(i+1);
      const lbl=String(d.label||d.nombre||('Anexo '+n)).trim();
      const url=String(d.driveLink||d.previewLink||d.url||d.preview||'').trim();
      const key=String(d.id||d.soporteId||d.fileId||d.driveFileId||d.driveLink||lbl||i).trim();
      const keyJs=jsStr(key);
      const previewBtn=url
        ?('<button type="button" class="btn bsm bic act-ico" onclick="atajoFirmadoVerDoc(\''+escAttr(url)+'\',\''+escAttr(lbl)+'\')" title="Ver anexo">🔍</button>')
        :'';
      const delBtn='<button type="button" class="btn bsm bic act-ico bd2" onclick="atajoFirmadoQuitarAnexo(\''+eid+'\',\''+tid+'\','+(esPqrs?'true':'false')+',\''+keyJs+'\')" title="Quitar anexo">🗑</button>';
      h+='<div class="sst-file-row" style="margin-bottom:4px" data-atajo-anx="'+escAttr(key)+'">'+
        '<span class="sst-file-row-name" title="'+escAttr(lbl)+'">📎 '+escAttr(lbl)+'</span>'+
        '<span class="sst-file-row-ok" title="Aprobado">✓</span>'+
        '<div class="sst-file-row-actions">'+previewBtn+delBtn+'</div></div>';
    });
  }else if(listo){
    h+='<div style="font-size:11px;color:var(--tx3);margin-top:4px">Sin anexos en la última entrega aprobada.</div>';
  }
  h+='</div>';
  return h;
}
function atajoFirmadoRefreshDocsBox(){
  const box=document.getElementById('atajo-firmado-docs-box');
  if(!box)return;
  const expId=String(box.getAttribute('data-atajo-exp')||'').trim();
  const taskId=String(box.getAttribute('data-atajo-task')||'').trim();
  const ctxKey=String(box.getAttribute('data-atajo-ctx')||'').trim();
  const esPqrs=box.getAttribute('data-atajo-pqrs')==='1';
  const e=typeof getExpById==='function'?getExpById(expId):null;
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  const wrap=document.createElement('div');
  wrap.innerHTML=renderAtajoFirmadoDocsAnexosHtml(e,t,expId,taskId,esPqrs,ctxKey);
  if(wrap.firstChild)box.replaceWith(wrap.firstChild);
}
function atajoFirmadoQuitarPdfFirmado(ctxKey){
  ctxKey=String(ctxKey||'').trim();
  const it=typeof sstFileGetMainItem==='function'?sstFileGetMainItem(ctxKey):null;
  if(it&&typeof sstFileRemove==='function'){
    sstFileRemove(ctxKey,it.id,'tramite-atajo-firmado-list');
  }
  window._tramiteAtajoFirmadoFile=null;
  const inp=document.getElementById('tramite-atajo-firmado-file');
  if(inp)inp.value='';
  atajoFirmadoRefreshDocsBox();
  const post=document.getElementById('task-atajo-firmado-post');
  if(post)post.style.display='none';
}
function atajoFirmadoVerDoc(url,nombre){
  url=String(url||'').trim();
  if(!url){notif('No hay enlace para ver el documento','warn');return;}
  if(typeof openPqrsDocViewer==='function')openPqrsDocViewer(url,nombre||'Documento');
  else window.open(url,'_blank','noopener');
}
function atajoFirmadoDocKey(d){
  if(!d)return'';
  return String(d.id||d.soporteId||d.fileId||d.driveFileId||d.driveLink||d.previewLink||d.url||d.nombre||d.label||'').trim();
}
function atajoFirmadoQuitarAnexo(expId,taskId,esPqrs,docKey){
  docKey=String(docKey||'').trim();
  if(!docKey)return;
  const e=typeof getExpById==='function'?getExpById(expId):null;
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  let changed=false;
  if(esPqrs&&e&&typeof getPqrsWorkflow==='function'&&typeof setPqrsWorkflow==='function'){
    const wf=getPqrsWorkflow(e);
    const docs=Array.isArray(wf.documentos)?wf.documentos.slice():[];
    docs.forEach(function(d){
      if(!d)return;
      if(atajoFirmadoDocKey(d)===docKey||String(d.driveLink||'')===docKey||String(d.fileId||d.driveFileId||'')===docKey){
        d.excluido_notif=true;changed=true;
      }
    });
    if(changed)setPqrsWorkflow(e,{documentos:docs});
  }
  if(t&&Array.isArray(t.soportes)){
    t.soportes.forEach(function(s){
      if(!s)return;
      const k=atajoFirmadoDocKey(s);
      if(k===docKey||String(s.id||'')===docKey){
        s.excluido_notif=true;changed=true;
      }
    });
    if(changed&&e&&!e._sin_expediente&&typeof persistExpedienteGranular==='function')persistExpedienteGranular(e,false);
    else if(changed&&typeof persistExpLocal==='function')persistExpLocal();
  }
  atajoFirmadoRefreshDocsBox();
  notif('Anexo quitado de la notificación','ok');
}
window.renderAtajoFirmadoDocsAnexosHtml=renderAtajoFirmadoDocsAnexosHtml;
window.atajoFirmadoRefreshDocsBox=atajoFirmadoRefreshDocsBox;
window.atajoFirmadoQuitarPdfFirmado=atajoFirmadoQuitarPdfFirmado;
window.atajoFirmadoVerDoc=atajoFirmadoVerDoc;
window.atajoFirmadoQuitarAnexo=atajoFirmadoQuitarAnexo;

function renderTaskReviewAtajoFirmadoHtml(expId,taskId,t,opts){
  opts=opts||{};
  const standalone=!!opts.standalone;
  const refId=t&&t.sinExpediente?(t.codigo||expId):expId;
  const eid=jsStr(refId),tid=jsStr(taskId);
  const e=tramiteFirmaExpCtx(t,expId);
  const esPqrs=typeof expPqrsBloqueaFlujoTramite==='function'&&expPqrsBloqueaFlujoTramite(e,t);
  const ctx=window._taskModalCtx||{};
  // Director: PDF + quién notifica. Encargado/VITAL: acordeones correo / asignar (también en ventana standalone).
  const esDirRev=!!ctx.directorRevisarPorFirmar||(!standalone&&typeof esDirectorDsDeguv==='function'&&esDirectorDsDeguv());
  const enPorRevisar=!esDirRev&&typeof atajoFirmadoEnPorRevisar==='function'&&atajoFirmadoEnPorRevisar(t,e,refId);
  const ctxKey=typeof sstFileCtxKeyTramiteAtajoFirmado==='function'?sstFileCtxKeyTramiteAtajoFirmado(refId,taskId):('tramite-atajo-firmado:'+refId+':'+taskId);
  const pick=typeof sstFilePickBlock==='function'
    ?sstFilePickBlock({inputId:'tramite-atajo-firmado-file',listId:'tramite-atajo-firmado-list',ctxKey:ctxKey,label:enPorRevisar?'Seleccionar documento':'Seleccionar PDF firmado',accept:enPorRevisar?'':'application/pdf,.pdf',btnClass:'btn bsm bp',getUploadCtx:typeof sstFileUploadCtxForExpTask==='function'?sstFileUploadCtxForExpTask(refId,taskId):null})
    :'';
  const wf=esPqrs&&typeof getPqrsWorkflow==='function'?getPqrsWorkflow(e):(typeof getTaskFirmaWf==='function'?getTaskFirmaWf(t):{});
  const canalRaw=String(wf.canal||'').trim().toLowerCase();
  const notifCorreoFlag=wf.notif_correo_entrega===true||(t&&t.notifCorreoEntrega===true)
    ||canalRaw==='correo'||(typeof PQRS_WF_CANAL!=='undefined'&&canalRaw===PQRS_WF_CANAL.CORREO);
  const notifNoCorreoFlag=wf.notif_correo_entrega===false||(t&&t.notifCorreoEntrega===false)
    ||['presencial','fisica','whatsapp','aviso'].indexOf(canalRaw)>=0;
  const esCorreo=notifCorreoFlag||(!notifNoCorreoFlag&&(canalRaw===''||!!String(wf.email_to||wf.cuerpo||wf.email_body||'').trim()));
  const emailTo=String(wf.email_to||'').trim();
  const emailCc=String(wf.email_cc||'').trim();
  const emailBcc=String(wf.email_bcc||'').trim();
  const emailSubj=String(wf.email_subject||wf.asunto||'').trim();
  const cuerpo=String(wf.cuerpo||wf.email_body||'').trim();
  const tieneDatosCorreo=!!(emailTo||emailCc||emailBcc||emailSubj||cuerpo);
  const destDef=emailTo;
  const sugAtajo=typeof htmlCorreosSugeridosNotificacion==='function'?htmlCorreosSugeridosNotificacion(e&&!e._sin_expediente?e:null,t):'';
  const asuntoDef=emailSubj||((t&&(t.actividad||t.desc))?('Notificación — '+(t.actividad||t.desc)+(e&&e._exp?' — '+e._exp:'')):'Documento firmado');
  let selNotif='';
  if(typeof _pqrsOpcionesNotificadorHtml==='function'&&e){
    selNotif=_pqrsOpcionesNotificadorHtml(e,wf,wf.notificar_por||wf.notificar_por_propuesto||wf.entregado_por||'',{
      modo:'firma',id:'tramite-atajo-notif-por-sel',todosResponsables:true,deptoId:e._depto||(t&&t.depto),
      canal:'presencial',sinLabel:true,sinHint:true
    });
  }
  const docsHtml=renderAtajoFirmadoDocsAnexosHtml(e,t,esPqrs?(e._exp||refId):refId,taskId,esPqrs,ctxKey);
  const pqrsExp=escAttr(esPqrs?(e._exp||refId):refId);
  const confCargar='cargarFirmadoDesdeRail(\''+pqrsExp+'\',\''+tid+'\','+(esPqrs?'true':'false')+',false)';
  const confNotif='cargarFirmadoDesdeRail(\''+pqrsExp+'\',\''+tid+'\','+(esPqrs?'true':'false')+',true)';
  const confOtro='cargarFirmadoDesdeRail(\''+pqrsExp+'\',\''+tid+'\','+(esPqrs?'true':'false')+',\'otro\')';
  const confSinNotif='cargarFirmadoDesdeRail(\''+pqrsExp+'\',\''+tid+'\','+(esPqrs?'true':'false')+',\'sinNotif\')';
  const accHtml=typeof renderTaskReviewAprobarAccHtml==='function'?renderTaskReviewAprobarAccHtml:function(n,tit,body,open){
    return '<div class="task-decision-acc'+(open?' is-open':'')+'"><button type="button" class="task-decision-acc-hdr" onclick="taskReviewToggleAprobarAcc(this)"><span class="task-decision-acc-arrow">▸</span><span class="task-decision-acc-tit">'+n+'. '+tit+'</span></button><div class="task-decision-acc-body">'+body+'</div></div>';
  };
  const closeBtn=standalone?'':('<button type="button" class="btn bsm bd2" style="margin-bottom:10px" onclick="taskReviewCloseSidePanel()">← Cerrar</button>');
  const wrapOpen='<div class="'+(standalone?'task-review-atajo-firmado':'task-review-decision-side task-review-side-scroll task-review-atajo-firmado')+'">';
  const esOfiSinResp=typeof atajoFirmadoEsVistaOficinaSinResponsables==='function'&&atajoFirmadoEsVistaOficinaSinResponsables();
  const hoyStr=typeof hoy==='function'?hoy():'';

  if(esDirRev){
    return wrapOpen+closeBtn+
      '<div style="font-size:12px;font-weight:600;margin-bottom:8px;color:var(--bl)">📤 Cargar documento firmado</div>'+
      '<div class="sst-file-pick-row" style="margin-bottom:12px">'+pick+'</div>'+
      docsHtml+
      (selNotif?'<div class="fld" style="margin:12px 0"><label>Quién notificará</label>'+selNotif+'</div>':'')+
      '<div id="task-atajo-firmado-post" class="task-atajo-firmado-post" style="display:none">'+
      '<button type="button" class="btn bsm bp" id="tramite-atajo-firmado-btn" onclick="'+confCargar+'">📤 Cargar y pasar para notificar</button>'+
      '</div></div>';
  }

  const modoAtajo=typeof pqrsModoNotifDeWf==='function'?pqrsModoNotifDeWf(wf):'';
  const modosChk=typeof htmlChkModosNotifCorreo==='function'?htmlChkModosNotifCorreo('tramite-atajo',modoAtajo):'';
  const emailBlock=
    sugAtajo+
    modosChk+
    '<div class="fld" style="margin-bottom:6px"><label>Para <span class="req-star">*</span></label>'+
    '<input type="text" id="tramite-atajo-email-to" class="sst-email-chips" value="'+escAttr(destDef)+'" style="width:100%;box-sizing:border-box"></div>'+
    '<div class="fld" style="margin-bottom:6px"><label>Cc <span style="font-weight:400;color:var(--tx3)">(opcional)</span></label>'+
    '<input type="text" id="tramite-atajo-email-cc" class="sst-email-chips" value="'+escAttr(emailCc)+'" style="width:100%;box-sizing:border-box"></div>'+
    '<div class="fld" style="margin-bottom:6px"><label>Cco <span style="font-weight:400;color:var(--tx3)">(opcional)</span></label>'+
    '<input type="text" id="tramite-atajo-email-bcc" class="sst-email-chips" value="'+escAttr(emailBcc)+'" style="width:100%;box-sizing:border-box"></div>'+
    '<div class="fld" style="margin-bottom:6px"><label>Asunto</label>'+
    '<input type="text" id="tramite-atajo-email-subject" value="'+escAttr(asuntoDef)+'" style="width:100%;box-sizing:border-box"></div>'+
    '<div class="fld" style="margin-bottom:8px">'+(typeof htmlCorreoPulirLabelRow==='function'
      ?htmlCorreoPulirLabelRow('Cuerpo del correo','tramite-atajo-email-cuerpo')
      :'<label>Cuerpo del correo</label>')+
    '<textarea spellcheck="true" id="tramite-atajo-email-cuerpo" style="min-height:110px;width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r);font-size:12px;box-sizing:border-box;font-family:\'DM Sans\',sans-serif;white-space:pre-wrap">'+escAttr(cuerpo)+'</textarea></div>'+
    '<button type="button" class="btn bsm bp" id="tramite-atajo-firmado-btn" style="background:#185fa5;border-color:#185fa5;width:100%" onclick="'+confNotif+'">📬 Cargar y notificar ahora</button>';

  const asignarBlock=
    '<div class="fld" style="margin-bottom:8px"><label>Quién notificará</label>'+(selNotif||'<div style="font-size:11px;color:var(--rd)">No hay opciones de notificador</div>')+'</div>'+
    '<button type="button" class="btn bsm bp" style="background:#0d5c2e;border-color:#0d5c2e;width:100%" onclick="'+confCargar+'">📤 Cargar y pasar a Por notificar</button>';

  // Oficinas: sin asignar responsables → «Notificado por otro medio» (cierra como atendida)
  const otroMedioBlock=
    '<div style="font-size:11px;color:var(--tx2);margin-bottom:8px">No se enviará correo. Elija el medio y se dará por <strong>atendida</strong>.</div>'+
    '<div class="fx" style="gap:5px;flex-wrap:wrap;margin-bottom:8px" id="tramite-atajo-otro-canal-btns">'+
      '<button type="button" class="btn bsm canal-resp-btn on" data-val="presencial" onclick="atajoFirmadoSetOtroCanal(\'presencial\')">🤝 Presencial</button>'+
      '<button type="button" class="btn bsm canal-resp-btn" data-val="whatsapp" onclick="atajoFirmadoSetOtroCanal(\'whatsapp\')">💬 WhatsApp</button>'+
      '<button type="button" class="btn bsm canal-resp-btn" data-val="aviso" onclick="atajoFirmadoSetOtroCanal(\'aviso\')">📌 Por aviso</button>'+
    '</div>'+
    '<input type="hidden" id="tramite-atajo-otro-canal" value="presencial">'+
    '<div class="fld" style="margin-bottom:8px"><label>Fecha de notificación<span class="req-star">*</span></label>'+
      '<input type="date" id="tramite-atajo-otro-fecha" value="'+escAttr(hoyStr)+'"></div>'+
    '<div class="fld" style="margin-bottom:8px"><label>Observación <span style="font-weight:400;color:var(--tx3)">(opcional)</span></label>'+
      '<textarea id="tramite-atajo-otro-obs" placeholder="Ej. Entregado en ventanilla / enviado por WhatsApp…" style="min-height:56px;width:100%;padding:6px;border:1px solid var(--bd);border-radius:var(--r);font-size:12px;box-sizing:border-box"></textarea></div>'+
    '<button type="button" class="btn bsm bp" style="background:#0f766e;border-color:#0f766e;width:100%" onclick="'+confOtro+'">✓ Cargar y dar por atendida</button>';

  // VITAL / encargado NCA: firma sin notificación ciudadana
  const sinNotifBlock=
    '<div style="font-size:11px;color:var(--tx2);margin-bottom:8px">Para actividades que requieren impresión y firma del Director <strong>sin notificar</strong> al ciudadano. Se carga el PDF firmado y la actividad queda <strong>atendida</strong>. El responsable recibirá aviso en la campanita.</div>'+
    '<button type="button" class="btn bsm bp" style="background:#15803d;border-color:#15803d;width:100%" onclick="'+confSinNotif+'">✓ Cargar y dar por atendida (sin notificar)</button>';

  // Por revisar: reemplaza el principal del responsable (anexos se mantienen) y sigue a Por firmar (X Imprimir)
  const confImprimir='cargarDocPasarImprimir(\''+pqrsExp+'\',\''+tid+'\','+(esPqrs?'true':'false')+')';
  const imprimirBlock=
    '<div style="font-size:11px;color:var(--tx2);margin-bottom:8px">Reemplaza el documento principal del responsable (los <strong>anexos se mantienen</strong>) y pasa a <strong>Por firmar</strong> (X Imprimir) para impresión, firma y notificación.</div>'+
    '<button type="button" class="btn bsm bp" id="tramite-atajo-imprimir-btn" style="background:#7c3aed;border-color:#7c3aed;width:100%" onclick="'+confImprimir+'">🖨️ Cargar y pasar para Imprimir</button>';
  const n0=enPorRevisar?1:0;
  const postAcc=
    (enPorRevisar?accHtml(1,'Cargar y pasar para Imprimir',imprimirBlock,false):'')+
    accHtml(n0+1,'Notificar por correo ahora',emailBlock,false)+
    (esOfiSinResp
      ?accHtml(n0+2,'Notificado por otro medio',otroMedioBlock,false)
      :(accHtml(n0+2,'Asignar quién notificará',asignarBlock,false)
        +accHtml(n0+3,'Notificar por presencial, aviso u otro medio',otroMedioBlock,false)
        +accHtml(n0+4,'Cargar y dar por atendida (sin notificar)',sinNotifBlock,false)));

  const hintRev=enPorRevisar
    ?'<div style="font-size:11px;color:var(--tx2);margin-bottom:8px">Cargue el documento (cualquier formato). Reemplaza al enviado por el responsable; los anexos se mantienen. Páselo para <strong>Imprimir</strong> o, si ya tiene VoBo / firma, elija cómo se notifica (queda como <strong>versión final aprobada</strong>, sin pasar por firma del Director).</div>'
    :'';
  return wrapOpen+closeBtn+
    '<div style="font-size:12px;font-weight:600;margin-bottom:8px;color:var(--bl)">'+(enPorRevisar?'📤 Cargar documento':'📤 Cargar documento firmado')+'</div>'+
    hintRev+
    '<div class="sst-file-pick-row" style="margin-bottom:12px">'+pick+'</div>'+
    docsHtml+
    '<div id="task-atajo-firmado-post" class="task-atajo-firmado-post"'+(enPorRevisar?' data-siempre="1"':'')+' style="display:none;margin-top:10px">'+postAcc+'</div></div>';
}
/** Actividad aún en «Por revisar» (entrega sin decisión del encargado). */
function atajoFirmadoEnPorRevisar(t,e,refId){
  if(!t)return false;
  if(e&&!e._sin_expediente&&typeof esPqrsSecretaria==='function'&&esPqrsSecretaria(e)
    &&typeof pqrsEnRevisionNca==='function'&&pqrsEnRevisionNca(e))return true;
  if(typeof actividadCuentaComoPorRevisar==='function')
    return !!actividadCuentaComoPorRevisar(Object.assign({},t,{exp:t.exp||refId,codigo:t.codigo||refId}));
  return false;
}
window.atajoFirmadoEnPorRevisar=atajoFirmadoEnPorRevisar;
/** Oficinas DEGUV / Secretaría (sin NCA): no asignan responsables notificados. */
function atajoFirmadoEsVistaOficinaSinResponsables(){
  if(typeof esNcaDeguv==='function'&&esNcaDeguv())return false;
  if(typeof esOficinaPqrsNca==='function'&&esOficinaPqrsNca())return false;
  if(typeof esCargoVital==='function'&&esCargoVital())return false;
  if(typeof esDirectorDsDeguv==='function'&&esDirectorDsDeguv())return false;
  if(typeof esVistaActividadesDepto==='function'&&esVistaActividadesDepto()
    &&!(typeof esModoOficinaDeguv==='function'&&esModoOficinaDeguv())
    &&!(typeof esSecretaria==='function'&&esSecretaria()))
    return false;
  if(typeof esOficinaPqrsBasica==='function'&&esOficinaPqrsBasica())return true;
  if(typeof esModoOficinaDeguv==='function'&&esModoOficinaDeguv())return true;
  if(typeof esSecretaria==='function'&&esSecretaria())return true;
  return false;
}
function atajoFirmadoSetOtroCanal(val){
  val=String(val||'presencial').trim().toLowerCase();
  if(val!=='presencial'&&val!=='whatsapp'&&val!=='aviso')val='presencial';
  const hid=document.getElementById('tramite-atajo-otro-canal');
  if(hid)hid.value=val;
  document.querySelectorAll('#tramite-atajo-otro-canal-btns .canal-resp-btn').forEach(function(b){
    b.classList.toggle('on',b.getAttribute('data-val')===val);
  });
}
window.atajoFirmadoEsVistaOficinaSinResponsables=atajoFirmadoEsVistaOficinaSinResponsables;
window.atajoFirmadoSetOtroCanal=atajoFirmadoSetOtroCanal;
/** Guarda Para/Cc/Cco/asunto/cuerpo digitados en el panel atajo (si existen). */
function atajoFirmadoPersistEmailFields(expId,taskId,esPqrs){
  const toEl=document.getElementById('tramite-atajo-email-to');
  if(!toEl)return;
  const patch={
    email_to:String(toEl.value||'').trim(),
    email_cc:String((document.getElementById('tramite-atajo-email-cc')||{}).value||'').trim(),
    email_bcc:String((document.getElementById('tramite-atajo-email-bcc')||{}).value||'').trim(),
    email_subject:String((document.getElementById('tramite-atajo-email-subject')||{}).value||'').trim(),
    cuerpo:String((document.getElementById('tramite-atajo-email-cuerpo')||{}).value||'').trim(),
    email_body:String((document.getElementById('tramite-atajo-email-cuerpo')||{}).value||'').trim(),
    canal:'correo',
    notif_correo_entrega:true
  };
  const modoAtajo=typeof pqrsModoNotifLeer==='function'?pqrsModoNotifLeer('tramite-atajo'):'';
  if(typeof pqrsPatchModoCorreo==='function'&&(document.getElementById('tramite-atajo-notif-traslado')||document.getElementById('tramite-atajo-notif-interna')||document.getElementById('tramite-atajo-notif-entidad'))){
    pqrsPatchModoCorreo(patch,modoAtajo);
  }
  if(esPqrs){
    const e=typeof getExpById==='function'?getExpById(expId):null;
    if(e&&typeof setPqrsWorkflow==='function')setPqrsWorkflow(e,patch);
    return;
  }
  if(typeof setTaskFirmaWf==='function')setTaskFirmaWf(expId,taskId,patch);
}
/** Persiste quién notificará (opción 2 NCA/VITAL). El medio lo reporta el responsable al notificar. */
function atajoFirmadoPersistAsignarFields(expId,taskId,esPqrs){
  const notifPor=String((document.getElementById('tramite-atajo-notif-por-sel')||{}).value||'').trim();
  const patch={
    notif_correo_entrega:false
  };
  if(notifPor){
    patch.notificar_por=notifPor;
    patch.notificar_por_propuesto=notifPor;
  }
  if(esPqrs){
    const e=typeof getExpById==='function'?getExpById(expId):null;
    if(e&&typeof setPqrsWorkflow==='function')setPqrsWorkflow(e,patch);
    return;
  }
  if(typeof setTaskFirmaWf==='function')setTaskFirmaWf(expId,taskId,patch);
}
/** Persiste canal/fecha/obs de «Notificado por otro medio» (oficinas). */
function atajoFirmadoPersistOtroMedioFields(expId,taskId,esPqrs){
  let canal=String((document.getElementById('tramite-atajo-otro-canal')||{}).value||'presencial').trim().toLowerCase();
  if(canal!=='presencial'&&canal!=='whatsapp'&&canal!=='aviso')canal='presencial';
  const fecha=String((document.getElementById('tramite-atajo-otro-fecha')||{}).value||'').trim()
    ||(typeof hoy==='function'?hoy():'');
  const obs=String((document.getElementById('tramite-atajo-otro-obs')||{}).value||'').trim();
  const patch={
    canal:canal,
    notif_correo_entrega:false,
    notificar_por:'',
    notificacion:{
      canal:canal,
      fecha:fecha,
      obs:obs,
      por:typeof taskComentarioAutor==='function'?taskComentarioAutor():'',
      en:new Date().toISOString(),
      atajo_otro_medio:true
    }
  };
  if(esPqrs){
    const e=typeof getExpById==='function'?getExpById(expId):null;
    if(e&&typeof setPqrsWorkflow==='function')setPqrsWorkflow(e,patch);
    return{canal:canal,fecha:fecha,obs:obs};
  }
  if(typeof setTaskFirmaWf==='function')setTaskFirmaWf(expId,taskId,patch);
  return{canal:canal,fecha:fecha,obs:obs};
}
/** Tras cargar PDF firmado: cierra PQRSD o Documento/comunicado como atendida (otro medio). */
async function atajoFirmadoCerrarComoAtendidaOtroMedio(expId,taskId,esPqrs,datos){
  datos=datos||{};
  const canal=String(datos.canal||'presencial').trim()||'presencial';
  const fecha=String(datos.fecha||'').trim()||(typeof hoy==='function'?hoy():'');
  const obs=String(datos.obs||'').trim();
  const por=typeof taskComentarioAutor==='function'?taskComentarioAutor()
    :(typeof responsableActivo!=='undefined'?responsableActivo:'');
  const medioLbl=typeof medioNotificacionRespLabel==='function'?medioNotificacionRespLabel(canal):canal;
  if(esPqrs){
    const e=typeof getExpById==='function'?getExpById(expId):null;
    if(!e){notif('PQRSD no encontrada','err');return false;}
    const wf=typeof getPqrsWorkflow==='function'?getPqrsWorkflow(e):{};
    const anexosOk=typeof _pqrsAnexosVigentesKeep==='function'
      ?_pqrsAnexosVigentesKeep(wf.documentos)
      :((wf.documentos||[]).filter(function(d){return d&&(d.es_anexo||d.tipo==='anexo_respuesta')&&!d.corr_descartado&&!(typeof _pqrsDocEsPorCorregir==='function'&&_pqrsDocEsPorCorregir(d));}));
    const otros=(wf.documentos||[]).filter(function(d){
      if(!d)return false;
      if(d.es_anexo||d.tipo==='anexo_respuesta')return false;
      return true;
    }).map(function(d){return Object.assign({},d,{driveEstado:'cerrado'});});
    const docs=otros.concat(anexosOk);
    if(typeof setPqrsWorkflow==='function'){
      setPqrsWorkflow(e,{
        fase:typeof PQRS_WF!=='undefined'?PQRS_WF.CERRADA:'cerrada_atendida',
        canal:canal,
        documentos:docs,
        notif_correo_entrega:false,
        notificacion:{canal:canal,fecha:fecha,obs:obs,por:por,en:new Date().toISOString(),atajo_otro_medio:true},
        cerrado_por:por,
        cerrado_en:new Date().toISOString(),
        fecha_respuesta:wf.fecha_respuesta||fecha
      });
    }
    e._pqrs_respuesta_medio=canal;
    e._medio_notificacion=canal;
    if(!Array.isArray(e._pqrs_historial))e._pqrs_historial=[];
    e._pqrs_historial.push({ts:Date.now(),
      tipo:'notif_otro_medio_atajo',
      fecha:fecha,
      nota:'Oficio firmado notificado por '+medioLbl+(obs?' · '+obs:'')+' — '+por,
      oficina:e._pqrs_oficina||'',
      por:por
    });
    if(typeof _pqrsAplicarCierrePqrsYLimpiarDocs==='function')
      await _pqrsAplicarCierrePqrsYLimpiarDocs(e,fecha,'PQRSD cerrada — notificada por '+medioLbl);
    if(typeof persistExpedienteGranular==='function')persistExpedienteGranular(e);
    notif('✅ Notificado por '+medioLbl+' — PQRSD atendida','ok');
    return true;
  }
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  const refId=(t&&t.sinExpediente)?(t.codigo||expId):expId;
  if(typeof finalizarTramiteTrasPublicar==='function')
    await finalizarTramiteTrasPublicar(refId,taskId,{via:'notificacion',canal:canal,destinos:[]});
  if(typeof setTaskFirmaWf==='function'){
    setTaskFirmaWf(refId,taskId,{
      canal:canal,
      notif_correo_entrega:false,
      notificacion:{canal:canal,fecha:fecha,obs:obs,por:por,en:new Date().toISOString(),atajo_otro_medio:true}
    });
  }
  notif('✅ Notificado por '+medioLbl+' — actividad atendida','ok');
  return true;
}
window.atajoFirmadoPersistOtroMedioFields=atajoFirmadoPersistOtroMedioFields;
window.atajoFirmadoCerrarComoAtendidaOtroMedio=atajoFirmadoCerrarComoAtendidaOtroMedio;
/** Quién debe recibir la campanita al cerrar firmado sin notificar. */
function atajoFirmadoDestinatarioAviso(t,e){
  let quien='';
  if(t&&typeof getUltimoReportadoPor==='function')quien=String(getUltimoReportadoPor(t)||'').trim();
  if(!quien&&t)quien=String(t.responsable||'').trim();
  if(!quien&&t&&typeof getTaskResponsables==='function'){
    const rs=getTaskResponsables(t)||[];
    for(let i=0;i<rs.length;i++){
      if(String(rs[i]||'').trim()){quien=String(rs[i]).trim();break;}
    }
  }
  if(!quien&&e){
    const wf=typeof getPqrsWorkflow==='function'?getPqrsWorkflow(e):{};
    quien=String(wf.entregado_por||'').trim();
  }
  return quien;
}
/**
 * Cierra como atendida sin notificación ciudadana (impresión/firma sin notificar).
 * Deja historial para campanita del responsable que entregó el documento.
 */
async function atajoFirmadoCerrarComoAtendidaSinNotif(expId,taskId,esPqrs){
  const por=typeof taskComentarioAutor==='function'?taskComentarioAutor()
    :(typeof responsableActivo!=='undefined'?responsableActivo:'');
  const fecha=typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10);
  if(esPqrs){
    const e=typeof getExpById==='function'?getExpById(expId):null;
    if(!e){notif('PQRSD no encontrada','err');return false;}
    const tAct=(typeof getPqrsTaskActiva==='function'?getPqrsTaskActiva(e):null)
      ||(e.tasks||[]).find(function(x){return x&&!x.eliminada&&typeof taskEsAtenderPqrs==='function'&&taskEsAtenderPqrs(x,e);})
      ||null;
    const para=atajoFirmadoDestinatarioAviso(tAct,e);
    const wf=typeof getPqrsWorkflow==='function'?getPqrsWorkflow(e):{};
    const anexosOk=typeof _pqrsAnexosVigentesKeep==='function'
      ?_pqrsAnexosVigentesKeep(wf.documentos)
      :((wf.documentos||[]).filter(function(d){return d&&(d.es_anexo||d.tipo==='anexo_respuesta')&&!d.corr_descartado&&!(typeof _pqrsDocEsPorCorregir==='function'&&_pqrsDocEsPorCorregir(d));}));
    const otros=(wf.documentos||[]).filter(function(d){
      if(!d)return false;
      if(d.es_anexo||d.tipo==='anexo_respuesta')return false;
      return true;
    }).map(function(d){return Object.assign({},d,{driveEstado:'cerrado'});});
    const docs=otros.concat(anexosOk);
    if(typeof setPqrsWorkflow==='function'){
      setPqrsWorkflow(e,{
        fase:typeof PQRS_WF!=='undefined'?PQRS_WF.CERRADA:'cerrada_atendida',
        canal:'',
        documentos:docs,
        notif_correo_entrega:false,
        notificar_por:'',
        notif_sin_plazo:true,
        notif_vence:'',
        notificacion:{canal:'',fecha:fecha,obs:'Sin notificación ciudadana',por:por,en:new Date().toISOString(),sin_notif:true},
        cerrado_por:por,
        cerrado_en:new Date().toISOString(),
        fecha_respuesta:wf.fecha_respuesta||fecha
      });
    }
    if(!Array.isArray(e._pqrs_historial))e._pqrs_historial=[];
    e._pqrs_historial.push({ts:Date.now(),
      tipo:'firmado_atendida_sin_notif',
      fecha:fecha,
      nota:'Oficio firmado cargado — PQRSD atendida (sin notificar)'+(para?' · Aviso a '+para:''),
      oficina:e._pqrs_oficina||'',
      por:por,
      para:para
    });
    if(tAct){
      const ref=e._exp||expId;
      const tid=String(tAct.id||taskId||'');
      if(typeof mutateTask==='function'&&tid){
        mutateTask(ref,tid,function(tk){
          if(!Array.isArray(tk.historial))tk.historial=[];
          tk.historial.push({
            tipo:'firmado_atendida_sin_notif',
            fecha:fecha,
            por:por,
            para:para,
            nota:'Documento firmado cargado — actividad atendida (sin notificar al ciudadano)'
          });
          if(typeof syncTaskAggregateState==='function')syncTaskAggregateState(tk);
        });
      }
    }
    if(typeof _pqrsAplicarCierrePqrsYLimpiarDocs==='function')
      await _pqrsAplicarCierrePqrsYLimpiarDocs(e,fecha,'PQRSD cerrada — firmada sin notificación ciudadana');
    if(typeof persistExpedienteGranular==='function')persistExpedienteGranular(e);
    notif('✅ Documento firmado — PQRSD atendida (sin notificar)','ok');
    if(typeof renderBandejaDepto==='function')renderBandejaDepto();
    return true;
  }
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  const refId=(t&&t.sinExpediente)?(t.codigo||expId):expId;
  const para=atajoFirmadoDestinatarioAviso(t,null);
  if(typeof finalizarTramiteTrasPublicar==='function')
    await finalizarTramiteTrasPublicar(refId,taskId,{via:'sin_notif',canal:'',destinos:[]});
  if(typeof mutateTask==='function'){
    mutateTask(refId,taskId,function(tk){
      const prev=typeof getTaskFirmaWf==='function'?getTaskFirmaWf(tk):(tk.firmaWf||{});
      tk.firmaWf=Object.assign({},prev,{
        fase:(typeof PQRS_WF!=='undefined'?PQRS_WF.CERRADA:'cerrada_atendida'),
        notif_correo_entrega:false,
        notificar_por:'',
        notificacion:{canal:'',fecha:fecha,obs:'Sin notificación ciudadana',por:por,en:new Date().toISOString(),sin_notif:true}
      });
      if(!Array.isArray(tk.historial))tk.historial=[];
      tk.historial.push({
        tipo:'firmado_atendida_sin_notif',
        fecha:fecha,
        por:por,
        para:para,
        nota:'Documento firmado cargado — actividad atendida (sin notificar al ciudadano)'
      });
      if(typeof syncTaskAggregateState==='function')syncTaskAggregateState(tk);
    });
  }
  if(typeof driveRenombrarSoporteActivoExp==='function'){
    try{await driveRenombrarSoporteActivoExp(refId,taskId,'aprobado');}catch(errR){console.warn(errR);}
  }
  notif('✅ Documento firmado — actividad atendida (sin notificar)','ok');
  if(typeof renderBandejaDepto==='function')renderBandejaDepto();
  return true;
}
window.atajoFirmadoDestinatarioAviso=atajoFirmadoDestinatarioAviso;
window.atajoFirmadoCerrarComoAtendidaSinNotif=atajoFirmadoCerrarComoAtendidaSinNotif;
/** Tras cargar firmado con opción correo: envía y cierra sin abrir otra ventana. */
async function tramiteAtajoEnviarCorreoDirecto(refId,taskId){
  const t=typeof getTaskAny==='function'?getTaskAny(refId,taskId):null;
  if(!t){notif('Actividad no encontrada','err');return false;}
  const e=typeof tramiteFirmaExpCtx==='function'?tramiteFirmaExpCtx(t,refId):null;
  const wf=typeof getTaskFirmaWf==='function'?getTaskFirmaWf(t):(t.firmaWf||{});
  const toRaw=String(wf.email_to||'').trim();
  const modoCorreo=typeof pqrsModoCorreoNotif==='function'?pqrsModoCorreoNotif(wf,{}):(wf.traslado_competencia||wf.comunicacion_interna?'traslado':'');
  const esEntidad=modoCorreo==='resp_entidad';
  const esInterna=modoCorreo==='resp_interna';
  const esTraslado=modoCorreo==='traslado';
  const asuntoBase=String(wf.email_subject||wf.asunto||'').trim();
  const asunto=asuntoBase||(esTraslado
    ?('Traslado por competencia — '+(t.actividad||t.desc||refId))
    :(esEntidad
      ?('Comunicación — '+(t.actividad||t.desc||refId))
      :(esInterna
        ?('Comunicación interna — '+(t.actividad||t.desc||refId))
        :('Documento firmado — '+(t.actividad||t.desc||refId)))));
  const cuerpo=typeof pqrsCuerpoSegunModoCorreo==='function'
    ?pqrsCuerpoSegunModoCorreo(String(wf.cuerpo||wf.email_body||'').trim(),modoCorreo)
    :String(wf.cuerpo||wf.email_body||'').trim();
  const destinos=toRaw.split(/[,;]+/).map(function(s){return s.trim().toLowerCase();}).filter(Boolean);
  if(!destinos.length){notif('Indique al menos un correo destino','err');return false;}
  if(!cuerpo){notif('Indique el mensaje','err');return false;}
  const pack=typeof tramiteHtmlCuerpoNotifConDocs==='function'?tramiteHtmlCuerpoNotifConDocs(e,t,cuerpo,{modo:modoCorreo,interna:esInterna,entidad:esEntidad}):null;
  const htmlBody=(pack&&pack.htmlBody)||('<div style="font-family:sans-serif;font-size:14px;line-height:1.5;white-space:pre-wrap">'+escAttr(cuerpo).replace(/\n/g,'<br>')+'</div>');
  const docsConLink=(pack&&pack.docsConLink)||[];
  const emailCc=String(wf.email_cc||'').trim();
  const emailBcc=String(wf.email_bcc||'').trim();
  try{
    if(typeof sstSolicitarGmailParaAdjuntar==='function'){
      const okG=await sstSolicitarGmailParaAdjuntar();
      if(!okG)return false;
    }
    if(typeof sstCargaShow==='function')sstCargaShow({title:'Enviando correo',message:esTraslado?'Enviando traslado por competencia…':(esInterna?'Enviando comunicación interna…':(esEntidad?'Enviando comunicación…':'Notificando al solicitante…')),pct:40});
    const por=typeof taskComentarioAutor==='function'?taskComentarioAutor():(typeof responsableActivo!=='undefined'?responsableActivo:'');
    if(typeof pqrsEnviarCorreoCiudadano!=='function'){
      notif('No hay envío de correo disponible','err');return false;
    }
    const ofiId=(e&&e._depto)||t.depto||(typeof deptoActivo!=='undefined'?deptoActivo:'guaviare');
    const adjuntos=[];
    if((esTraslado||esInterna||esEntidad)&&typeof pqrsDriveDocToFile==='function'){
      for(let di=0;di<docsConLink.length;di++){
        try{
          const f=await pqrsDriveDocToFile(docsConLink[di],e&&e._exp);
          if(!f)continue;
          const key=String(f.name||'').toLowerCase();
          if(adjuntos.some(function(x){return String(x.name||'').toLowerCase()===key;}))continue;
          adjuntos.push(f);
        }catch(errOfi){console.warn('oficio entidad/interno:',errOfi);}
      }
    }
    let sent=null;
    try{
      sent=await pqrsEnviarCorreoCiudadano(destinos,asunto,htmlBody,true,adjuntos,{cc:emailCc,bcc:emailBcc,expediente:e&&!e._sin_expediente?e:null,oficinaId:ofiId});
    }catch(errSend){
      const msg=String(errSend&&errSend.message||errSend||'');
      if(esTraslado&&/failed to fetch|network|tiempo agotado|respondió a tiempo/i.test(msg))throw errSend;
      if(/failed to fetch|network|tiempo agotado|respondió a tiempo/i.test(msg)){
        if(typeof sstCargaProgress==='function')sstCargaProgress(70,'Reintentando envío…');
        await new Promise(function(r){setTimeout(r,600);});
        sent=await pqrsEnviarCorreoCiudadano(destinos,asunto,htmlBody,true,esTraslado?adjuntos:[],{cc:emailCc,bcc:emailBcc,expediente:e&&!e._sin_expediente?e:null,oficinaId:ofiId});
      }else throw errSend;
    }
    if(!tramiteCorreoQuedoEnEnviados(sent))
      throw new Error('El correo no quedó registrado en Enviados. Verifique Gmail e intente de nuevo.');
    if(typeof sstCargaProgress==='function')sstCargaProgress(85,'Registrando soporte de envío…');
    if(typeof registrarSoporteEnvioCorreoNotif==='function')
      await registrarSoporteEnvioCorreoNotif(e&&!e._sin_expediente?e:null,t,refId,{
        para:destinos.join(', '),cc:emailCc,asunto:asunto,cuerpo:cuerpo,por:por,
        cuenta:(sent&&(sent.cuenta||sent.from))||'',
        enviadoEn:new Date().toISOString(),
        documentos:docsConLink,skipAttach:true
      },[]);
    if(typeof setTaskFirmaWf==='function')setTaskFirmaWf(refId,taskId,{
      canal:'correo',
      email_enviado_en:new Date().toISOString(),
      gmail_message_id:sent.messageId||sent.id||'',
      notificacion:{
        canal:'correo',
        fecha:(typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10)),
        por:por,
        en:new Date().toISOString(),
        a:destinos.join(', ')
      }
    });
    if(t&&t.soportes&&typeof mutateTask==='function'){
      mutateTask(refId,taskId,function(tk){tk.soportes=(t.soportes||[]).slice();});
    }
    await finalizarTramiteTrasPublicar(refId,taskId,{via:'notificacion',destinos:destinos,canal:'correo'});
    if(typeof sstCargaDone==='function'&&window._confirmRadicacionLoading)sstCargaDone({holdMs:200});
    notif('📬 Notificado por correo y actividad cerrada','ok');
    closeTaskModal();
    if(typeof renderActividades==='function')renderActividades();
    if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
    return true;
  }catch(err){
    if(typeof sstCargaHide==='function')sstCargaHide();
    notif('No se pudo enviar el correo: '+String(err.message||err).slice(0,100),'err');
    return false;
  }
}
/** PQRSD: tras cargar firmado con correo en el atajo, notifica y cierra sin otra ventana. */
async function pqrsAtajoEnviarCorreoDirecto(expId){
  const e=typeof getExpById==='function'?getExpById(expId):(typeof exps!=='undefined'?exps.find(function(x){return String(x._exp||'').trim()===String(expId||'').trim();}):null);
  if(!e||typeof pqrsPuedeNotificarOficio!=='function'||!pqrsPuedeNotificarOficio(e)){
    notif('No puede notificar esta PQRSD','err');return false;
  }
  const wf=typeof getPqrsWorkflow==='function'?getPqrsWorkflow(e):{};
  const toRaw=String(wf.email_to||'').trim();
  const destinos=toRaw.split(/[,;]+/).map(function(s){return s.trim().toLowerCase();}).filter(function(s){return s.includes('@');});
  const asuntoBase=String(wf.email_subject||wf.asunto||'').trim();
  let asunto=asuntoBase||('Respuesta a su solicitud '+(e._tipo_solicitud||'PQRSD')+' — '+expId);
  const modoCorreo=typeof pqrsModoCorreoNotif==='function'?pqrsModoCorreoNotif(wf,{}):'';
  const esTraslado=modoCorreo==='traslado';
  const esInterna=modoCorreo==='resp_interna';
  const esEntidad=modoCorreo==='resp_entidad';
  if(esTraslado&&(!asuntoBase||/^Respuesta a su/i.test(asunto)||/^Notificación —/i.test(asunto)))
    asunto=typeof asuntoCorreoTraslado==='function'?asuntoCorreoTraslado(e,asuntoBase,'entidad'):('Traslado por competencia — '+(e._tipo_solicitud||'PQRSD')+' — '+expId);
  else if((esInterna||esEntidad)&&(!asuntoBase||/^Respuesta a su/i.test(asunto)||/^Notificación —/i.test(asunto)))
    asunto=(esInterna?'Comunicación interna — ':'Comunicación — ')+(e._tipo_solicitud||'PQRSD')+' — '+expId;
  let cuerpo=typeof pqrsCuerpoSegunModoCorreo==='function'
    ?pqrsCuerpoSegunModoCorreo(String(wf.cuerpo||e._pqrs_respuesta_nota||'').trim(),modoCorreo)
    :String(wf.cuerpo||e._pqrs_respuesta_nota||'').trim();
  if(!cuerpo&&typeof pqrsPlantillaOficioFirmado==='function')cuerpo=pqrsPlantillaOficioFirmado(expId,wf.oficio)||'';
  if(!destinos.length){notif('Indique al menos un correo en Para','err');return false;}
  if(!cuerpo){notif('Indique el mensaje','err');return false;}
  const ccRaw=String(wf.email_cc||'').trim();
  const bccRaw=String(wf.email_bcc||'').trim();
  const por=typeof responsableActivo!=='undefined'?responsableActivo:(typeof rolSesion!=='undefined'?rolSesion:'');
  try{
    if(typeof sstSolicitarGmailParaAdjuntar==='function'){
      const okG=await sstSolicitarGmailParaAdjuntar();
      if(!okG)return false;
    }
    const optsInt={modo:modoCorreo};
    if(typeof sstCargaShow==='function')sstCargaShow({title:'Enviando correo',message:esTraslado?'Enviando traslado por competencia…':(esInterna?'Enviando comunicación interna…':(esEntidad?'Enviando comunicación…':'Notificando al solicitante…')),pct:40});
    // Renombrar a AP en Drive antes del correo: el enlace debe verse igual que el archivo.
    const wfMail=typeof getPqrsWorkflow==='function'?getPqrsWorkflow(e):wf;
    if(typeof _pqrsRenombrarDocsDriveWf==='function'&&wfMail){
      try{await _pqrsRenombrarDocsDriveWf(wfMail,'atendido');}catch(errNom){console.warn('renombrar antes del correo:',errNom);}
    }
    const docsAdj=(wfMail&&wfMail.documentos)||wf.documentos||[];
    const tAct=typeof getPqrsTaskActiva==='function'?getPqrsTaskActiva(e):null;
    let html=typeof pqrsCorreoHtmlRespuesta==='function'?pqrsCorreoHtmlRespuesta(e,cuerpo,docsAdj,optsInt):('<p>'+escAttr(cuerpo)+'</p>');
    let adjuntos=[];
    if(esTraslado&&typeof pqrsArmarEnvioTrasladoInterno==='function'){
      const pack=await pqrsArmarEnvioTrasladoInterno(e,cuerpo,docsAdj,{});
      if(pack&&pack.html)html=pack.html;
      (pack&&pack.origenFiles||[]).forEach(function(f){
        if(!f)return;
        const key=String(f.name||'').toLowerCase();
        if(adjuntos.some(function(x){return String(x.name||'').toLowerCase()===key;}))return;
        adjuntos.push(f);
      });
    }
    if((esTraslado||esInterna||esEntidad)&&typeof pqrsDriveDocToFile==='function'){
      for(let di=0;di<docsAdj.length;di++){
        const d=docsAdj[di];
        if(!d||d.tipo==='soporte_notificacion'||d.tipo==='soporte_respuesta'||d.tipo==='link')continue;
        if(!(d.fileId||d.driveFileId||d.driveLink||d.previewLink||d.url))continue;
        try{
          const f=await pqrsDriveDocToFile(d,e._exp);
          if(!f)continue;
          const key=String(f.name||'').toLowerCase();
          if(adjuntos.some(function(x){return String(x.name||'').toLowerCase()===key;}))continue;
          adjuntos.push(f);
        }catch(errOfi){console.warn('oficio traslado pqrs:',errOfi);}
      }
    }
    if(typeof pqrsEnviarCorreoCiudadano!=='function'){notif('No hay envío de correo disponible','err');return false;}
    let sent=null;
    try{
      sent=await pqrsEnviarCorreoCiudadano(destinos,asunto,html,true,adjuntos,{cc:ccRaw,bcc:bccRaw,expediente:e,oficinaId:e._pqrs_oficina});
    }catch(errSend){
      const msg=String(errSend&&errSend.message||errSend||'');
      if((esTraslado||esInterna||esEntidad)&&/failed to fetch|network|tiempo agotado|respondió a tiempo/i.test(msg))throw errSend;
      if(/failed to fetch|network|tiempo agotado|respondió a tiempo/i.test(msg)){
        await new Promise(function(r){setTimeout(r,600);});
        sent=await pqrsEnviarCorreoCiudadano(destinos,asunto,html,true,[],{cc:ccRaw,bcc:bccRaw,expediente:e,oficinaId:e._pqrs_oficina});
      }else throw errSend;
    }
    if(typeof tramiteCorreoQuedoEnEnviados==='function'&&!tramiteCorreoQuedoEnEnviados(sent))
      throw new Error('El correo no quedó registrado en Enviados. Verifique Gmail e intente de nuevo.');
    if(typeof registrarSoporteEnvioCorreoNotif==='function')
      await registrarSoporteEnvioCorreoNotif(e,tAct,expId,{
        para:destinos.join(', '),cc:ccRaw,asunto:asunto,cuerpo:cuerpo,por:por,
        cuenta:(sent&&(sent.cuenta||sent.from))||'',
        enviadoEn:new Date().toISOString(),
        documentos:docsAdj,skipAttach:true
      },[]);
    if(typeof registrarNotificacionCiudadanoPqrs==='function'){
      const ofiLbl=typeof labelOficina==='function'?labelOficina(e._pqrs_oficina||''):(e._pqrs_oficina||'oficina');
      registrarNotificacionCiudadanoPqrs(e,{tipo:'respuesta',medio:'correo',enviado:true,a:destinos.join(', ')+(ccRaw?' · Cc: '+ccRaw:''),cuenta_emisora:(sent&&sent.cuenta)||'oficina',gmail_message_id:(sent&&sent.messageId)||'',por:por,histTipo:'notificacion_correo',histNota:'Oficio firmado notificado por correo ('+ofiLbl+') a '+destinos.join(', ')});
    }
    setPqrsWorkflow(e,{fase:PQRS_WF.CERRADA,cerrado_por:por,cerrado_en:new Date().toISOString(),canal:PQRS_WF_CANAL.CORREO,cuerpo:cuerpo,email_to:toRaw,email_cc:ccRaw,email_bcc:bccRaw,documentos:docsAdj});
    if(typeof _pqrsAplicarCierrePqrsYLimpiarDocs==='function')
      await _pqrsAplicarCierrePqrsYLimpiarDocs(e,wf.fecha_respuesta||hoy(),'PQRSD cerrada — oficio notificado por correo');
    if(typeof persistExpedienteGranularAsync==='function')await persistExpedienteGranularAsync(e);
    else if(typeof persistExpedienteGranular==='function')await persistExpedienteGranular(e);
    if(typeof sstCargaDone==='function'&&window._confirmRadicacionLoading)sstCargaDone({holdMs:200});
    closeTaskModal();
    if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
    if(typeof renderActividades==='function')renderActividades();
    notif('📬 Notificado por correo y PQRSD cerrada','ok');
    return true;
  }catch(err){
    if(typeof sstCargaHide==='function')sstCargaHide();
    notif('No se pudo enviar el correo: '+String(err.message||err).slice(0,100),'err');
    return false;
  }
}
window.tramiteAtajoEnviarCorreoDirecto=tramiteAtajoEnviarCorreoDirecto;
window.pqrsAtajoEnviarCorreoDirecto=pqrsAtajoEnviarCorreoDirecto;

/** Carga PDF firmado desde el panel del rail (Director / VITAL / encargado / oficinas). */
async function cargarFirmadoDesdeRail(expId,taskId,esPqrs,abrirNotif){
  expId=String(expId||'').trim();
  taskId=String(taskId||'').trim();
  const modoOtro=abrirNotif==='otro'||abrirNotif===2;
  const modoSinNotif=abrirNotif==='sinNotif'||abrirNotif==='atendida';
  abrirNotif=!!abrirNotif&&!modoOtro&&!modoSinNotif;
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  const refId=(t&&t.sinExpediente)?(t.codigo||expId):expId;
  const file=typeof tramiteAtajoFirmadoGetPdfBlob==='function'?tramiteAtajoFirmadoGetPdfBlob(refId,taskId):null;
  if(!file){notif('Seleccione el documento firmado','err');return;}
  let datosOtro=null;
  if(modoOtro){
    const canal=String((document.getElementById('tramite-atajo-otro-canal')||{}).value||'presencial').trim();
    const fecha=String((document.getElementById('tramite-atajo-otro-fecha')||{}).value||'').trim();
    if(!fecha){notif('Indique la fecha de notificación','err');return;}
    datosOtro=atajoFirmadoPersistOtroMedioFields(esPqrs?expId:refId,taskId,!!esPqrs)||{canal:canal,fecha:fecha,obs:''};
  }else if(modoSinNotif){
    // Sin campos adicionales: solo PDF firmado → atendida
  }else if(abrirNotif){
    if(typeof pqrsExigirModoNotifCorreo==='function'&&!pqrsExigirModoNotifCorreo('tramite-atajo'))return;
    const maloA=typeof sstEmailChipsConfirmarPendientes==='function'
      ?sstEmailChipsConfirmarPendientes(['tramite-atajo-email-to','tramite-atajo-email-cc','tramite-atajo-email-bcc']):'';
    if(maloA){notif('Correo no válido en '+maloA+'. Corríjalo o quítelo antes de enviar.','err');return;}
    const to=String((document.getElementById('tramite-atajo-email-to')||{}).value||'').trim();
    if(!to){notif('Indique al menos un correo en «Para»','err');return;}
    const cuerpo=String((document.getElementById('tramite-atajo-email-cuerpo')||{}).value||'').trim();
    if(!cuerpo){notif('Indique el cuerpo del correo','err');return;}
    atajoFirmadoPersistEmailFields(esPqrs?expId:refId,taskId,!!esPqrs);
  }else{
    const notifPor=String((document.getElementById('tramite-atajo-notif-por-sel')||{}).value||'').trim();
    if(!notifPor&&document.getElementById('tramite-atajo-notif-por-sel')){
      notif('Seleccione quién notificará','err');return;
    }
    atajoFirmadoPersistAsignarFields(esPqrs?expId:refId,taskId,!!esPqrs);
  }
  const btns=document.querySelectorAll('#task-atajo-firmado-post .btn.bp, #tramite-atajo-firmado-btn');
  btns.forEach(function(b){b.disabled=true;});
  const btn=document.getElementById('tramite-atajo-firmado-btn')||btns[0];
  const btnLbl=modoSinNotif?'✓ Cargar y dar por atendida (sin notificar)':(modoOtro?'✓ Cargar y dar por atendida':(abrirNotif?'📬 Cargar y notificar ahora':'📤 Cargar y pasar a Por notificar'));
  if(btn)btn.textContent='Procesando…';
  try{
    if(esPqrs&&typeof pqrsDirectorConfirmarFirmado==='function'){
      window._directorSignedFile=file;
      const ok=await pqrsDirectorConfirmarFirmado(expId,true);
      if(ok===false){
        btns.forEach(function(b){b.disabled=false;});
        if(btn)btn.textContent=btnLbl;
        return;
      }
      if(modoSinNotif){
        await atajoFirmadoCerrarComoAtendidaSinNotif(expId,taskId,true);
        closeTaskModal();
        if(typeof renderActividades==='function')renderActividades();
        if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
        return;
      }
      if(modoOtro){
        await atajoFirmadoCerrarComoAtendidaOtroMedio(expId,taskId,true,datosOtro);
        closeTaskModal();
        if(typeof renderActividades==='function')renderActividades();
        if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
        return;
      }
      if(abrirNotif){
        const okMail=typeof pqrsAtajoEnviarCorreoDirecto==='function'?await pqrsAtajoEnviarCorreoDirecto(expId):false;
        if(!okMail){
          btns.forEach(function(b){b.disabled=false;});
          if(btn)btn.textContent='📬 Cargar y notificar ahora';
        }
        return;
      }
      closeTaskModal();
      if(typeof renderActividades==='function')renderActividades();
      if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
      return;
    }
    if(modoSinNotif){
      await tramiteAtajoFirmadoConfirmar(refId,taskId,false,false,{keepOpen:true,cerrarSinNotif:true});
      return;
    }
    if(modoOtro){
      await tramiteAtajoFirmadoConfirmar(refId,taskId,false,false,{keepOpen:true,cerrarOtroMedio:true,otroMedio:datosOtro});
      return;
    }
    await tramiteAtajoFirmadoConfirmar(refId,taskId,false,abrirNotif,{keepOpen:false});
  }catch(err){
    notif('Error: '+String(err.message||err).slice(0,100),'err');
    btns.forEach(function(b){b.disabled=false;});
    if(btn)btn.textContent=btnLbl;
  }
}
window.cargarFirmadoDesdeRail=cargarFirmadoDesdeRail;
/** Soportes principales de la entrega vigente (sin anexos, radicación, notificados, envío ni versiones por corregir). */
function atajoSoportesPrincipalesReemplazo(t){
  return ((t&&t.soportes)||[]).filter(function(s){
    if(!s||s.activo===false)return false;
    if(typeof soporteEsAnexoEntrega==='function'&&soporteEsAnexoEntrega(s))return false;
    if(typeof soporteEsPorCorregir==='function'&&soporteEsPorCorregir(s))return false;
    if(typeof soporteEsDocRadicacion==='function'&&soporteEsDocRadicacion(s))return false;
    if(typeof soporteEsDocumentoNotificado==='function'&&soporteEsDocumentoNotificado(s))return false;
    if(typeof esSoporteEnvioCorreoItem==='function'&&esSoporteEnvioCorreoItem(s))return false;
    return true;
  });
}
/** PQRSD: documento(s) principal(es) de la última entrega en revisión (sin anexos ni versiones por corregir). */
function atajoPqrsDocsPrincipalesReemplazo(wf){
  const cands=((wf&&wf.documentos)||[]).filter(function(d){
    if(!d)return false;
    if(typeof _pqrsDocEsRevisionActual==='function'&&!_pqrsDocEsRevisionActual(d))return false;
    if(typeof _pqrsDocEsAnexoRespuesta==='function'&&_pqrsDocEsAnexoRespuesta(d))return false;
    if(typeof soporteEsDocRadicacion==='function'&&soporteEsDocRadicacion(d))return false;
    if(typeof soporteEsDocumentoNotificado==='function'&&soporteEsDocumentoNotificado(d))return false;
    return true;
  });
  const maxN=cands.reduce(function(m,d){return Math.max(m,Number(d.entrega_n)||0);},0);
  return cands.filter(function(d){return (Number(d.entrega_n)||0)===maxN;});
}
/** Por revisar: el encargado carga su documento, reemplaza el principal del responsable (anexos se mantienen) y pasa a Imprimir. */
async function cargarDocPasarImprimir(expId,taskId,esPqrs){
  expId=String(expId||'').trim();
  taskId=String(taskId||'').trim();
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  if(!t){notif('Actividad no encontrada','err');return false;}
  const refId=t.sinExpediente?(t.codigo||expId):expId;
  const ctxKey=typeof sstFileCtxKeyTramiteAtajoFirmado==='function'?sstFileCtxKeyTramiteAtajoFirmado(refId,taskId):('tramite-atajo-firmado:'+refId+':'+taskId);
  const staged=typeof sstFileGetMainItem==='function'?sstFileGetMainItem(ctxKey):null;
  if(staged&&staged.state==='uploading'){notif('Espere a que termine de subir el documento','warn');return false;}
  const yaSubido=staged&&staged.state==='uploaded'&&staged.uploaded?staged.uploaded:null;
  const file=tramiteAtajoFirmadoGetPdfBlob(refId,taskId);
  if(!file&&!yaSubido){notif('Seleccione el documento','err');return false;}
  const e=esPqrs?(typeof getExpById==='function'?getExpById(expId):null):tramiteFirmaExpCtx(t,refId);
  if(esPqrs&&!e){notif('PQRSD no encontrada','err');return false;}
  const btn=document.getElementById('tramite-atajo-imprimir-btn');
  const restaurar=function(){if(btn){btn.disabled=false;btn.textContent='🖨️ Cargar y pasar para Imprimir';}};
  if(btn){btn.disabled=true;btn.textContent='Procesando…';}
  try{
    let res=yaSubido;
    if(!res){
      if(typeof sstSolicitarGmailParaAdjuntar==='function'&&!(await sstSolicitarGmailParaAdjuntar())){restaurar();return false;}
      if(typeof sstCargaShow==='function')sstCargaShow({title:'Cargando documento',message:'Subiendo documento…',sub:file.name||'',pct:20});
      const mime=file.type||'application/octet-stream';
      if(esPqrs){
        res=await driveUploadPqrsExpediente(file,file.name||'documento',mime,e,{label:'Respuesta',uploadTarget:'respuesta'});
      }else if(typeof driveUploadExpedienteActividad==='function'){
        const autorUp=typeof taskComentarioAutor==='function'?taskComentarioAutor():'';
        res=await driveUploadExpedienteActividad(file,file.name||'documento',mime,e,t,autorUp,'revision');
      }else{
        res=await tramiteUploadPdfFirmado(file,t,e,refId);
      }
    }
    const fid=String((res&&(res.fileId||res.driveFileId))||'').trim();
    if(!fid)throw new Error('No se pudo subir el documento');
    const link=res.driveLink||res.previewLink||'';
    const prev=res.previewLink||res.driveLink||'';
    const nomArch=res.driveFilename||res.nombre||(file&&file.name)||(staged&&staged.nombre)||'documento';
    const autor=typeof taskComentarioAutor==='function'?taskComentarioAutor():'';
    const borrar=[];
    const pushFid=function(x){
      const f=String((x&&(x.driveFileId||x.fileId))||'').trim();
      if(f&&f!==fid&&x.driveInstitutional!==false&&borrar.indexOf(f)<0)borrar.push(f);
    };
    const sopQuitar=atajoSoportesPrincipalesReemplazo(t);
    sopQuitar.forEach(pushFid);
    // Conservar el lote de la entrega: sin loteEntrega, «Por firmar» (soloAprobados) solo deja anexos
    let loteKeep=String((sopQuitar[0]&&sopQuitar[0].loteEntrega)||'').trim();
    if(!loteKeep){
      const anexL=((t.soportes||[]).filter(function(s){
        if(!s||!s.loteEntrega)return false;
        return typeof soporteEsAnexoEntrega==='function'?soporteEsAnexoEntrega(s):(s.es_anexo===true||s.tipo==='anexo_respuesta');
      }));
      if(anexL.length)loteKeep=String(anexL[anexL.length-1].loteEntrega||'').trim();
    }
    if(esPqrs){
      const wf=getPqrsWorkflow(e);
      const docsQuitar=atajoPqrsDocsPrincipalesReemplazo(wf);
      docsQuitar.forEach(pushFid);
      const ref0=docsQuitar[0]||{};
      const docNuevo={
        nombre:ref0.nombre||'Documento de respuesta',
        driveLink:link,previewLink:prev,fileId:fid,driveFileId:fid,
        tipo:ref0.tipo&&ref0.tipo!=='link'?ref0.tipo:'drive',
        es_anexo:false,driveFilename:nomArch,driveEstado:'revision',
        cargado_por_encargado:autor||true
      };
      if(ref0.entrega_n)docNuevo.entrega_n=ref0.entrega_n;
      setPqrsWorkflow(e,{documentos:(wf.documentos||[]).filter(function(d){return docsQuitar.indexOf(d)<0;}).concat([docNuevo])});
    }
    const sopKeys=sopQuitar.map(function(s){return String(s.id||s.driveFileId||s.fileId||s.url||'');}).filter(Boolean);
    mutateTask(refId,taskId,function(tk){
      if(!Array.isArray(tk.soportes))tk.soportes=[];
      tk.soportes=tk.soportes.filter(function(s){
        if(!s)return false;
        if(sopQuitar.indexOf(s)>=0)return false;
        const k=String(s.id||s.driveFileId||s.fileId||s.url||'');
        if(k&&sopKeys.indexOf(k)>=0)return false;
        const f=String(s.driveFileId||s.fileId||'').trim();
        return !(f&&borrar.indexOf(f)>=0);
      });
      const nuevo={
        id:'sop_'+Date.now(),
        nombre:nomArch,
        label:'Documento principal',
        driveFileId:fid,
        driveFilename:nomArch,
        driveLink:link,
        previewLink:prev,
        url:link,
        preview:prev,
        driveInstitutional:true,
        driveEstado:'revision',
        tipo:'drive',
        es_anexo:false,
        es_proyeccion:true,
        activo:true,
        cargado_por_encargado:autor||true,
        por:autor,
        fecha:new Date().toISOString(),
        version:tk.soportes.length+1
      };
      if(loteKeep)nuevo.loteEntrega=loteKeep;
      tk.soportes.push(nuevo);
      if(res.folderId&&!tk._drive_folder_id){
        tk._drive_folder_id=res.folderId;
        tk._drive_folder_link=res.folderLink||'';
      }
      if(Array.isArray(tk.historial))tk.historial.push({tipo:'soporte',fecha:typeof hoy==='function'?hoy():'',url:link,por:autor,nota:'Encargado reemplazó el documento principal (anexos se mantienen) → Imprimir'});
    });
    if(typeof sstFileStagingReset==='function')sstFileStagingReset(ctxKey);
    if(borrar.length&&typeof driveDeleteInstitutional==='function'){
      for(let i=0;i<borrar.length;i++){
        try{await driveDeleteInstitutional(borrar[i]);}catch(errDel){console.warn('cargarDocPasarImprimir borrar:',errDel);}
      }
    }
    if(typeof _taskReviewDecidirImprimirRun==='function')await _taskReviewDecidirImprimirRun(expId,taskId);
    else if(esPqrs&&typeof ncaAprobarOficioFirmado==='function')await ncaAprobarOficioFirmado(expId,{omitNotificadorEnAprobacion:true,mantenerPaletaPorRevisar:true});
    else await tramiteLibreParaImprimir(expId,taskId,{keepOpen:false,omitNotificadorEnAprobacion:true,mantenerPaletaPorRevisar:true});
    return true;
  }catch(err){
    if(typeof sstCargaHide==='function')sstCargaHide();
    notif('Error: '+String(err.message||err).slice(0,100),'err');
    restaurar();
    return false;
  }
}
window.cargarDocPasarImprimir=cargarDocPasarImprimir;
window.atajoSoportesPrincipalesReemplazo=atajoSoportesPrincipalesReemplazo;
window.atajoPqrsDocsPrincipalesReemplazo=atajoPqrsDocsPrincipalesReemplazo;
window.atajoFirmadoPersistEmailFields=atajoFirmadoPersistEmailFields;
window.atajoFirmadoPersistAsignarFields=atajoFirmadoPersistAsignarFields;
/** @deprecated use cargarFirmadoDesdeRail */
async function directorCargarFirmadoDesdeRail(expId,taskId,esPqrs){
  return cargarFirmadoDesdeRail(expId,taskId,esPqrs,false);
}
window.directorCargarFirmadoDesdeRail=directorCargarFirmadoDesdeRail;
function initTaskReviewAtajoFirmadoSide(expId,taskId,t,opts){
  opts=opts||{};
  const refId=t&&t.sinExpediente?(t.codigo||expId):expId;
  const ctxKey=typeof sstFileCtxKeyTramiteAtajoFirmado==='function'?sstFileCtxKeyTramiteAtajoFirmado(refId,taskId):('tramite-atajo-firmado:'+refId+':'+taskId);
  if(typeof sstFileStagingReset==='function')sstFileStagingReset(ctxKey);
  if(typeof sstFileInitPick==='function')sstFileInitPick('tramite-atajo-firmado-file');
  const listEl=document.getElementById('tramite-atajo-firmado-list');
  if(listEl)listEl.style.display='none';
  const syncPost=function(){
    const post=document.getElementById('task-atajo-firmado-post');
    const it=typeof sstFileGetMainItem==='function'?sstFileGetMainItem(ctxKey):null;
    const listo=!!(it&&(it.blob||it.blobUrl||it.state==='uploaded'||it.state==='uploading'||it.nombre));
    if(post){
      post.style.display=(listo||post.getAttribute('data-siempre')==='1')?'':'none';
      // Acordeones cerrados al cargar
      post.querySelectorAll('.task-decision-acc.is-open').forEach(function(el){el.classList.remove('is-open');});
    }
    if(typeof atajoFirmadoRefreshDocsBox==='function')atajoFirmadoRefreshDocsBox();
    if(listEl)listEl.style.display='none';
  };
  if(listEl){
    const obs=new MutationObserver(syncPost);
    obs.observe(listEl,{childList:true,subtree:true,characterData:true});
    window._taskReviewAtajoObs=obs;
  }
  syncPost();
  if(opts.autoPick&&typeof sstFilePickByInputId==='function'){
    setTimeout(function(){sstFilePickByInputId('tramite-atajo-firmado-file');},120);
  }
}
function tramiteAtajoFirmadoDesdeRevision(expId,taskId){
  if(typeof openCargarFirmadoPorFirmar==='function'){
    openCargarFirmadoPorFirmar(expId,taskId);
    return;
  }
  if(typeof taskModalIsReviewOpen==='function'&&taskModalIsReviewOpen()&&typeof taskReviewAbrirAtajoFirmado==='function'){
    taskReviewAbrirAtajoFirmado(expId,taskId);
    return;
  }
  openTramiteAtajoFirmadoModal(expId,taskId);
}
function tramiteAtajoFirmadoGetPdfBlob(refId,taskId){
  const ctxKey=typeof sstFileCtxKeyTramiteAtajoFirmado==='function'?sstFileCtxKeyTramiteAtajoFirmado(refId,taskId):('tramite-atajo-firmado:'+refId+':'+taskId);
  if(typeof sstFileGetMainBlob==='function'){
    const b=sstFileGetMainBlob(ctxKey);
    if(b)return b;
  }
  return window._tramiteAtajoFirmadoFile||null;
}
function tramiteAtajoFirmadoPickPdf(){
  (typeof sstSolicitarGmailParaAdjuntar==='function'?sstSolicitarGmailParaAdjuntar():Promise.resolve(true)).then(function(ok){
    if(!ok)return;
    const inp=document.getElementById('tramite-atajo-firmado-file');
    if(inp)inp.click();
  });
}
function tramiteAtajoFirmadoOnPdf(inp){
  const f=inp&&inp.files&&inp.files[0];
  window._tramiteAtajoFirmadoFile=f||null;
  const box=document.getElementById('tramite-atajo-firmado-list');
  if(!box)return;
  if(!f){box.innerHTML='';return;}
  box.innerHTML='<div class="fx" style="gap:6px;align-items:center;font-size:12px;padding:4px 6px;background:var(--sf2);border-radius:var(--r)">📎 '+escAttr(f.name)+
    '<button type="button" class="btn bsm bd2" onclick="window._tramiteAtajoFirmadoFile=null;var i=document.getElementById(\'tramite-atajo-firmado-file\');if(i)i.value=\'\';document.getElementById(\'tramite-atajo-firmado-list\').innerHTML=\'\'">✕</button></div>';
}
/**
 * Sube PDF firmado usando el token de la cuenta conectada (oficina/NCA o Secretaría).
 * Trámites → carpeta EXP-…; libres → carpeta ACT-…; no exige Secretaría en línea.
 */
async function tramiteUploadPdfFirmado(file,t,e,refId){
  if(!file)return null;
  const autor=typeof taskComentarioAutor==='function'?taskComentarioAutor():'';
  const ctx=e||tramiteFirmaExpCtx(t,refId)||{_exp:refId,_sin_expediente:!!(t&&t.sinExpediente)};
  const mime=file.type||'application/octet-stream';
  if(typeof driveUploadExpedienteActividad==='function'){
    return await driveUploadExpedienteActividad(file,file.name||'firmado.pdf',mime,ctx,t,autor,'por_notificar');
  }
  const folderId=ctx._drive_folder_id||(t&&t._drive_folder_id)||'';
  if(folderId&&typeof driveUploadInstitutional==='function'){
    return await driveUploadInstitutional(
      file,
      'por_notificar-'+(file.name||'firmado.pdf'),
      mime,
      'respuesta_aprobada',
      refId,
      (ctx._pn_nombre||ctx._exp)||refId,
      ctx._fecha||'',
      {expediente:ctx,uploadTarget:'respuesta',folderId:folderId,folderLink:ctx._drive_folder_link||''}
    );
  }
  throw new Error('No se pudo subir: conecte su Gmail/Drive de oficina (no requiere Secretaría) o use «Ya firmado (sin PDF)».');
}

async function tramiteAtajoFirmadoConfirmar(expId,taskId,sinPdf,abrirNotif,opts){
  opts=opts||{};
  const keepOpen=!!opts.keepOpen;
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  if(!t){notif('Actividad no encontrada','err');return;}
  const e=tramiteFirmaExpCtx(t,expId);
  if(typeof expPqrsBloqueaFlujoTramite==='function'&&expPqrsBloqueaFlujoTramite(e,t)){notif('Use el flujo PQRSD','err');return;}
  const refId=t.sinExpediente?(t.codigo||expId):expId;
  const file=tramiteAtajoFirmadoGetPdfBlob(refId,taskId);
  if(!sinPdf&&!file){notif('Seleccione el PDF firmado o use «Cerrar sin PDF»','err');return;}
  if(typeof liberarPorCorregirParaAprobacion==='function')liberarPorCorregirParaAprobacion(t.sinExpediente?(t.codigo||expId):expId,taskId);
  let notifPor='';
  const sel=document.getElementById('tramite-atajo-notif-por-sel')||document.getElementById('tramite-notif-por-sel')||document.getElementById('pqrs-notif-por-sel');
  if(sel)notifPor=String(sel.value||'').trim();
  // Por defecto el proyectista (no VITAL/encargado): si le asignan notificar, debe ver Por notificar.
  if(!notifPor&&typeof tramiteResolverNotificarPor==='function')
    notifPor=tramiteResolverNotificarPor(t,'');
  const btn=document.getElementById('tramite-atajo-firmado-btn');
  if(btn){btn.disabled=true;btn.textContent='Procesando…';}
  try{
    let pdfLink='';
    const ctxKey=typeof sstFileCtxKeyTramiteAtajoFirmado==='function'?sstFileCtxKeyTramiteAtajoFirmado(refId,taskId):('tramite-atajo-firmado:'+refId+':'+taskId);
    const staged=typeof sstFileGetMainItem==='function'?sstFileGetMainItem(ctxKey):null;
    const yaSubido=staged&&staged.state==='uploaded'&&staged.uploaded;
    if(!sinPdf){
      let res=null;
      if(yaSubido)res=staged.uploaded;
      else if(file){
        if(typeof sstSolicitarGmailParaAdjuntar==='function'){
          const okG=await sstSolicitarGmailParaAdjuntar();
          if(!okG){
            if(btn){btn.disabled=false;btn.textContent='⬆ Cargar y pasar a Por notificar';}
            return;
          }
        }
        if(typeof sstCargaShow==='function')sstCargaShow({title:'Cargando PDF firmado',message:'Subiendo documento…',sub:file.name||'PDF',pct:20});
        res=await tramiteUploadPdfFirmado(file,t,e,refId);
      }
      if(res){
        pdfLink=res.driveLink||res.previewLink||'';
        if(res.fileId||res.driveFileId){
          mutateTask(refId,taskId,function(tk){
            if(!Array.isArray(tk.soportes))tk.soportes=[];
            tk.soportes.push({
              id:'sop_'+Date.now(),
              nombre:res.nombre||(file&&file.name)||staged.nombre||'firmado.pdf',
              label:res.nombre||(file&&file.name)||staged.nombre||'Documento firmado',
              driveFileId:res.fileId||res.driveFileId,
              driveLink:res.driveLink||'',
              previewLink:res.previewLink||res.driveLink||'',
              url:res.driveLink||res.previewLink||'',
              preview:res.previewLink||res.driveLink||'',
              driveInstitutional:true,
              driveEstado:'por_notificar',
              activo:true,
              por:typeof taskComentarioAutor==='function'?taskComentarioAutor():'',
              en:new Date().toISOString()
            });
            if(res.folderId&&!tk._drive_folder_id){
              tk._drive_folder_id=res.folderId;
              tk._drive_folder_link=res.folderLink||'';
            }
          });
        }
      }
    }
    if(typeof driveRenombrarSoporteActivoExp==='function'){
      try{await driveRenombrarSoporteActivoExp(refId,taskId,'por_notificar');}catch(errR){console.warn(errR);}
    }
    const inicio=typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10);
    const wfPrev=getTaskFirmaWf(t);
    // Opción 1 (notificar por correo ahora): sin plazo. Opción 2 (asignar quién notificará): siempre con plazo 5 días y notificar_por, aunque sea el encargado/VITAL.
    const sinPlazo=!!abrirNotif;
    let vence='';
    if(!sinPlazo){
      if(typeof addDiasHabiles==='function')vence=addDiasHabiles(inicio,5);
      else if(typeof addDiasHabilesCO==='function')vence=addDiasHabilesCO(inicio,5);
      else{
        const d=new Date(inicio+'T12:00:00');d.setDate(d.getDate()+5);vence=d.toISOString().slice(0,10);
      }
    }
    const quienNotif=typeof tramiteResolverNotificarPor==='function'
      ?tramiteResolverNotificarPor(t,notifPor)
      :String(notifPor||wfPrev.notificar_por||wfPrev.notificar_por_propuesto||'').trim();
    const cerrarOtro=!!opts.cerrarOtroMedio;
    const cerrarSinNotif=!!opts.cerrarSinNotif;
    const cerrarAtendida=cerrarOtro||cerrarSinNotif;
    const otroDatos=opts.otroMedio||{};
    const canalOtro=String(otroDatos.canal||wfPrev.canal||'presencial').trim()||'presencial';
    const faseDest=cerrarAtendida
      ?(typeof PQRS_WF!=='undefined'?PQRS_WF.CERRADA:'cerrada_atendida')
      :(abrirNotif
        ?(wfPrev.fase||(typeof PQRS_WF!=='undefined'?PQRS_WF.POR_FIRMAR:'por_firmar'))
        :(typeof PQRS_WF!=='undefined'?PQRS_WF.PENDIENTE_NOTIF:'pendiente_notificacion'));
    const paraAviso=cerrarSinNotif?(typeof atajoFirmadoDestinatarioAviso==='function'?atajoFirmadoDestinatarioAviso(t,e):''):'';
    const ok=mutateTask(refId,taskId,function(tk){
      tk.requiereFirma=true;
      const prev=getTaskFirmaWf(tk);
      const quienN=typeof tramiteResolverNotificarPor==='function'?tramiteResolverNotificarPor(tk,quienNotif):quienNotif;
      tk.firmaWf=Object.assign({},prev,{
        fase:faseDest,
        // Al pasar a Por notificar siempre designar (proyectista si no eligieron otro).
        notificar_por:cerrarAtendida?'':(abrirNotif?(prev.notificar_por||quienN||''):quienN),
        notificar_por_propuesto:cerrarAtendida?'':(quienN||prev.notificar_por_propuesto||''),
        canal:cerrarSinNotif?'':(cerrarOtro?canalOtro:(abrirNotif||sinPlazo?'correo':(prev.canal&&String(prev.canal).toLowerCase()!=='correo'?prev.canal:''))),
        notif_correo_entrega:cerrarAtendida?false:!!(abrirNotif||sinPlazo),
        firma_fisica:{por:taskComentarioAutor(),en:new Date().toISOString(),atajo_revision:true},
        firma_director:{
          por:taskComentarioAutor(),
          en:new Date().toISOString(),
          modo:pdfLink?'digital':'fisico',
          pdfLink:pdfLink||'',
          atajo_desde_revision:true
        },
        notif_inicio:cerrarAtendida?'':inicio,
        notif_vence:cerrarAtendida?'':vence,
        notif_plazo_dias:cerrarAtendida||sinPlazo?0:5,
        notif_sin_plazo:cerrarAtendida?true:!!sinPlazo,
        enviado_firma_en:prev.enviado_firma_en||new Date().toISOString(),
        enviado_firma_por:prev.enviado_firma_por||(typeof taskComentarioAutor==='function'?taskComentarioAutor():'')
      });
      if(cerrarSinNotif){
        tk.fechaAtendida=inicio;
        tk.estado='Atendida';
        tk.verificadoPor=(typeof taskComentarioAutor==='function'?taskComentarioAutor():'')+' · firmado sin notificar';
        tk.firmaWf.notificacion={
          canal:'',
          fecha:inicio,
          obs:'Sin notificación ciudadana',
          por:typeof taskComentarioAutor==='function'?taskComentarioAutor():'',
          en:new Date().toISOString(),
          sin_notif:true
        };
        (tk.asignados||[]).forEach(function(a){
          if(a&&a.estado!=='atendido'){
            a.estado='atendido';
            a.fechaAtendida=inicio;
            if(!a.fechaReportada)a.fechaReportada=inicio;
          }
        });
      }else if(cerrarOtro){
        const fechaC=String(otroDatos.fecha||inicio).trim()||inicio;
        tk.fechaAtendida=fechaC;
        tk.estado='Atendida';
        tk.verificadoPor=(typeof taskComentarioAutor==='function'?taskComentarioAutor():'')+' · notificado otro medio';
        tk.firmaWf.notificacion={
          canal:canalOtro,
          fecha:fechaC,
          obs:String(otroDatos.obs||'').trim(),
          por:typeof taskComentarioAutor==='function'?taskComentarioAutor():'',
          en:new Date().toISOString(),
          atajo_otro_medio:true
        };
      }
      if(tk.estado==='Por verificar')tk.estado=cerrarAtendida?'Atendida':'En ejecución';
      if(!Array.isArray(tk.historial))tk.historial=[];
      tk.historial.push({
        tipo:cerrarSinNotif?'firmado_atendida_sin_notif':(cerrarOtro?'atajo_firmado_otro_medio':'atajo_firmado_revision'),
        fecha:inicio,
        ts:Date.now(),
        por:taskComentarioAutor(),
        para:cerrarSinNotif?paraAviso:'',
        nota:cerrarSinNotif
          ?('Documento firmado cargado — actividad atendida (sin notificar)'+(paraAviso?' · Aviso a '+paraAviso:''))
          :(cerrarOtro
            ?('Documento firmado · notificado por '+(typeof medioNotificacionRespLabel==='function'?medioNotificacionRespLabel(canalOtro):canalOtro)+' → Atendida')
            :(pdfLink
              ?('Documento firmado cargado → Por notificar'+(pdfLink?' · '+pdfLink:''))
              :'Ya firmado (sin PDF) → Por notificar'))
      });
      if(!cerrarAtendida&&!abrirNotif&&typeof tramiteSincronizarParticipacionPostAprobacionFirma==='function')
        tramiteSincronizarParticipacionPostAprobacionFirma(tk);
      if(typeof syncTaskAggregateState==='function')syncTaskAggregateState(tk);
    });
    if(!abrirNotif&&typeof sstCargaDone==='function'&&window._confirmRadicacionLoading)sstCargaDone({holdMs:200});
    window._tramiteAtajoFirmadoFile=null;
    if(!ok){notif('No se pudo actualizar la actividad','err');return;}
    if(cerrarSinNotif){
      if(typeof driveRenombrarSoporteActivoExp==='function'){
        try{await driveRenombrarSoporteActivoExp(refId,taskId,'aprobado');}catch(errR2){console.warn(errR2);}
      }
      notif('✅ Documento firmado — actividad atendida (sin notificar)','ok');
      closeTaskModal();
      if(typeof renderActividades==='function')renderActividades();
      if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
      if(typeof renderBandejaDepto==='function')renderBandejaDepto();
      return;
    }
    if(cerrarOtro){
      if(typeof driveRenombrarSoporteActivoExp==='function'){
        try{await driveRenombrarSoporteActivoExp(refId,taskId,'aprobado');}catch(errR2){console.warn(errR2);}
      }
      const ml=typeof medioNotificacionRespLabel==='function'?medioNotificacionRespLabel(canalOtro):canalOtro;
      notif('✅ Notificado por '+ml+' — actividad atendida','ok');
      closeTaskModal();
      if(typeof renderActividades==='function')renderActividades();
      if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
      return;
    }
    if(!abrirNotif){
      try{if(typeof setActFiltro==='function')setActFiltro('pornotif');}catch(eF){}
    }
    if(typeof renderActividades==='function')renderActividades();
    if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
    if(abrirNotif){
      const okMail=await tramiteAtajoEnviarCorreoDirecto(refId,taskId);
      if(!okMail&&btn){btn.disabled=false;btn.textContent='📬 Cargar y notificar ahora';}
      return;
    }else if(keepOpen&&typeof taskReviewRefreshModal==='function'){
      const ctxA=window._taskModalCtx||{};
      // Director: no reabrir el modal de actividad (biblioteca / co-ejecutores)
      if(ctxA.directorRevisarPorFirmar||(typeof esDirectorDsDeguv==='function'&&esDirectorDsDeguv())){
        closeTaskModal();
      }else if(ctxA.mode==='cargarFirmadoStandalone'){
        closeTaskModal();
      }else{
        taskReviewCloseSidePanel();
        taskReviewRefreshModal(refId,taskId,'doc');
      }
    }else{
      closeTaskModal();
    }
  }catch(err){
    if(typeof sstCargaHide==='function')sstCargaHide();
    notif('Error: '+String(err.message||err).slice(0,120),'err');
    if(btn){btn.disabled=false;btn.textContent='⬆ Cargar y pasar a Por notificar';}
  }
}
window.tramiteUploadPdfFirmado=tramiteUploadPdfFirmado;
window.openTramiteAtajoFirmadoModal=openTramiteAtajoFirmadoModal;
window.tramiteAtajoFirmadoDesdeRevision=tramiteAtajoFirmadoDesdeRevision;
window.tramiteAtajoFirmadoPickPdf=tramiteAtajoFirmadoPickPdf;
window.tramiteAtajoFirmadoOnPdf=tramiteAtajoFirmadoOnPdf;
window.tramiteAtajoFirmadoConfirmar=tramiteAtajoFirmadoConfirmar;
window.renderTaskReviewAtajoFirmadoHtml=renderTaskReviewAtajoFirmadoHtml;
window.initTaskReviewAtajoFirmadoSide=initTaskReviewAtajoFirmadoSide;
window.tramiteFirmaOficinaId=tramiteFirmaOficinaId;
window.puedeEntregarOficinaParaFirma=puedeEntregarOficinaParaFirma;
window.tramitePuedeGestionarComoOficina=tramitePuedeGestionarComoOficina;
window.filterTramiteFirmaRowsPorOficina=filterTramiteFirmaRowsPorOficina;
window.openEntregaOficinaFirmaModal=openEntregaOficinaFirmaModal;
window.submitEntregaOficinaFirma=submitEntregaOficinaFirma;
window.entregaOfiFirmaUploadCtx=entregaOfiFirmaUploadCtx;
window.syncEntregaOfiFirmaFileLabel=syncEntregaOfiFirmaFileLabel;

function genCodigoActOficinaFirma(ofi){
  ofi=String(ofi||'').trim()||'oficina';
  const of=typeof OFICINAS_DEGUV!=='undefined'?OFICINAS_DEGUV.find(function(o){return o.id===ofi;}):null;
  const pref='ACT-'+(of&&of.codigo?of.codigo:'OFI');
  const n=(typeof actividadesLibres!=='undefined'?actividadesLibres:[]).filter(function(a){
    return a&&!a.eliminada&&String(a.oficina||'')===ofi&&a.origen==='oficina_firma';
  }).length+1;
  return pref+'-'+String(n).padStart(4,'0');
}

/** Modal oficinas: Documento/comunicado (ACT) o migrar/crear PQRSD con respuesta. */
function openEntregaOficinaFirmaModal(){
  if(!puedeEntregarOficinaParaFirma()){
    notif('Solo oficinas RN, OAP, Admin o Secretaría pueden registrar documentos / comunicados','err');
    return;
  }
  const ofi=typeof getPqrsOficinaActiva==='function'?getPqrsOficinaActiva():(typeof deptoActivo!=='undefined'?deptoActivo:'');
  const ofiLbl=typeof labelOficina==='function'?labelOficina(ofi):(ofi||'Oficina');
  const ov=document.getElementById('task-modal-overlay');
  const tit=document.getElementById('task-modal-title');
  const body=document.getElementById('task-modal-body');
  const modal=ov?ov.querySelector('.task-modal'):null;
  if(!ov||!body)return;
  if(tit)tit.textContent='Documento / comunicado · '+ofiLbl;
  if(modal){
    modal.classList.remove('task-modal-wide','task-modal-review','task-modal-resp-ver','task-modal-review-wa-side','task-modal-archivos','task-modal-chat');
    modal.classList.add('enviar-modal-only','task-modal-wide');
  }
  const notifDef=typeof pqrsDefaultNotificadorOficina==='function'?pqrsDefaultNotificadorOficina(ofi):'';
  const hoyStr=typeof hoy==='function'?hoy():'';
  const TIPO_MSG=typeof PQRS_WF_TIPO!=='undefined'?PQRS_WF_TIPO.MENSAJE:'mensaje';
  const TIPO_OFI=typeof PQRS_WF_TIPO!=='undefined'?PQRS_WF_TIPO.OFICIO:'oficio_firmado';
  const altaPqrsHtml=typeof htmlEntregaRespPqrsAltaBox==='function'?htmlEntregaRespPqrsAltaBox():'';
  body.innerHTML=
    '<div class="fx" style="gap:14px;flex-wrap:wrap;margin-bottom:10px">'+
      '<label style="font-size:12px;display:flex;align-items:center;gap:6px;cursor:pointer"><input type="radio" name="ofi-doc-modo" id="ofi-doc-modo-libre" checked onchange="ofiDocModoChange()"> Documento / comunicado</label>'+
      '<label style="font-size:12px;display:flex;align-items:center;gap:6px;cursor:pointer"><input type="radio" name="ofi-doc-modo" id="ofi-doc-modo-pqrs" onchange="ofiDocModoChange()"> PQRSD (buscar o crear)</label>'+
    '</div>'+
    '<div id="ofi-doc-libre-wrap">'+
    '<div style="margin-bottom:10px;padding:10px;background:var(--bll);border:1px solid var(--bl);border-radius:var(--r)">'+
      '<div style="font-size:12px;font-weight:600;margin-bottom:8px;color:var(--bl)">📋 Tipo de salida</div>'+
      '<div class="fx" style="gap:5px;flex-wrap:wrap;margin-bottom:10px" id="ofi-doc-tipo-btns">'+
        '<button type="button" class="btn bsm tipo-resp-btn" data-val="'+escAttr(TIPO_MSG)+'" onclick="ofiDocSetTipo(\''+jsStr(TIPO_MSG)+'\')">Mensaje por correo</button>'+
        '<button type="button" class="btn bsm tipo-resp-btn" data-val="'+escAttr(TIPO_OFI)+'" onclick="ofiDocSetTipo(\''+jsStr(TIPO_OFI)+'\')">📄 Oficio firmado</button>'+
      '</div>'+
      '<input type="hidden" id="ofi-doc-tipo" value="">'+
      '<div id="ofi-doc-tipo-hint" style="font-size:12px;color:var(--tx2);margin-bottom:8px;padding:8px 10px;background:var(--sf);border:1px solid var(--bd);border-radius:var(--r)">Seleccione el tipo de salida.</div>'+
      '<div id="ofi-doc-detalles" style="display:none">'+
        '<div class="fld" id="ofi-doc-asunto-row" style="margin-bottom:8px"><label>Asunto / descripción <span style="color:var(--rd)">*</span></label>'+
          '<input type="text" id="ofi-doc-asunto" placeholder="Ej. Invitación, remisión a entidad, comunicado…" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r);box-sizing:border-box"></div>'+
        '<div class="fg" style="margin-bottom:8px">'+
          '<div class="fld" id="ofi-doc-fecha-row"><label>Fecha <span class="req-star">*</span></label><input type="date" id="ofi-doc-fecha" value="'+escAttr(hoyStr)+'"></div>'+
          '<div class="fld" id="ofi-doc-oficio-row" style="display:none"><label>N° de oficio <span class="req-star">*</span></label>'+
            '<input type="text" id="ofi-doc-oficio" placeholder="OFI-2026-…" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r);box-sizing:border-box"></div>'+
        '</div>'+
        '<div id="ofi-doc-destino-wrap" style="display:none;margin-bottom:10px;padding:8px 10px;background:var(--sf);border:1px solid var(--bd);border-radius:var(--r)">'+
          '<div style="font-size:12px;font-weight:600;margin-bottom:6px">Destino del oficio</div>'+
          '<div class="fx" style="gap:5px;flex-wrap:wrap" id="ofi-doc-destino-btns">'+
            '<button type="button" class="btn bsm tipo-resp-btn on" data-val="firma" onclick="ofiDocSetDestino(\'firma\')">✍️ Enviar a firma del Director</button>'+
            '<button type="button" class="btn bsm tipo-resp-btn" data-val="listo" onclick="ofiDocSetDestino(\'listo\')">✓ Ya firmado / notificar ahora</button>'+
          '</div>'+
          '<input type="hidden" id="ofi-doc-destino" value="firma">'+
        '</div>'+
        '<div id="ofi-doc-notif-correo-wrap" style="display:none;margin-bottom:10px;padding:8px 10px;background:var(--sf);border:1px solid var(--bd);border-radius:var(--r)">'+
          '<label style="display:flex;align-items:flex-start;gap:8px;font-size:12px;font-weight:600;cursor:pointer;margin:0">'+
            '<input type="checkbox" id="ofi-doc-notif-correo" onchange="ofiDocRefreshUi()" style="margin-top:2px;width:15px;height:15px;accent-color:var(--bl);flex-shrink:0">'+
            '<span>Se notificará por correo electrónico</span></label>'+
        '</div>'+
        '<div id="ofi-doc-otro-medio-wrap" style="display:none;margin-bottom:10px;padding:8px 10px;background:var(--sf);border:1px solid var(--bd);border-radius:var(--r)">'+
          '<div style="font-size:12px;font-weight:600;margin-bottom:4px">Notificado por otro medio</div>'+
          '<div style="font-size:11px;color:var(--tx2);margin-bottom:8px">No se enviará correo. La actividad quedará <strong>atendida</strong>.</div>'+
          '<div class="fx" style="gap:5px;flex-wrap:wrap;margin-bottom:8px" id="ofi-doc-canal-btns">'+
            '<button type="button" class="btn bsm canal-resp-btn on" data-val="presencial" onclick="ofiDocSetCanal(\'presencial\')">🤝 Presencial</button>'+
            '<button type="button" class="btn bsm canal-resp-btn" data-val="whatsapp" onclick="ofiDocSetCanal(\'whatsapp\')">💬 WhatsApp</button>'+
            '<button type="button" class="btn bsm canal-resp-btn" data-val="aviso" onclick="ofiDocSetCanal(\'aviso\')">📌 Por aviso</button>'+
          '</div>'+
          '<input type="hidden" id="ofi-doc-canal" value="presencial">'+
          '<div class="fld" style="margin-bottom:8px"><label>Fecha de notificación<span class="req-star">*</span></label>'+
            '<input type="date" id="ofi-doc-notif-fecha" value="'+escAttr(hoyStr)+'"></div>'+
          '<div class="fld" style="margin-bottom:0"><label>Observación <span style="font-weight:400;color:var(--tx3)">(opcional)</span></label>'+
            '<textarea id="ofi-doc-notif-obs" placeholder="Ej. Entregado en ventanilla…" style="min-height:56px;width:100%;padding:6px;border:1px solid var(--bd);border-radius:var(--r);font-size:12px;box-sizing:border-box"></textarea></div>'+
        '</div>'+
        '<div id="ofi-doc-email-compose" style="display:none;margin-bottom:10px;padding:8px;background:var(--sf);border:1px solid var(--bd);border-radius:var(--r)">'+
          '<div style="font-size:12px;font-weight:600;margin-bottom:6px;color:var(--bl)">📧 Destinatarios del correo</div>'+
          '<div class="fld" style="margin-bottom:8px"><label>Para <span class="req-star">*</span></label>'+
            '<input type="text" id="ofi-doc-email-to" class="sst-email-chips" placeholder="destinatario@ejemplo.com" style="width:100%;box-sizing:border-box"></div>'+
          '<div class="fld" style="margin-bottom:8px"><label>Con copia (Cc) <span style="font-weight:400;color:var(--tx3)">(opcional)</span></label>'+
            '<input type="text" id="ofi-doc-email-cc" class="sst-email-chips" placeholder="copia@ejemplo.com" style="width:100%;box-sizing:border-box;margin-top:4px"></div>'+
          '<div class="fld" style="margin-bottom:8px"><label>Con copia oculta (Cco) <span style="font-weight:400;color:var(--tx3)">(opcional)</span></label>'+
            '<input type="text" id="ofi-doc-email-bcc" class="sst-email-chips" placeholder="oculto@ejemplo.com" style="width:100%;box-sizing:border-box;margin-top:4px"></div>'+
          '<div class="fld" style="margin-bottom:8px"><label>Asunto del correo <span class="req-star">*</span></label>'+
            '<input type="text" id="ofi-doc-email-subject" placeholder="Asunto que verá el destinatario" style="width:100%;box-sizing:border-box;margin-top:4px"></div>'+
        '</div>'+
        '<div class="fld" id="ofi-doc-cuerpo-wrap" style="margin-bottom:10px">'+(typeof htmlCorreoPulirLabelRow==='function'
            ?htmlCorreoPulirLabelRow('Mensaje <span class="req-star">*</span>','ofi-doc-cuerpo','ofi-doc-cuerpo-label')
            :'<label id="ofi-doc-cuerpo-label" style="font-size:11px;font-weight:600">Mensaje <span class="req-star">*</span></label>')+
          '<textarea spellcheck="true" id="ofi-doc-cuerpo" placeholder="Texto del mensaje o cuerpo del correo…" style="min-height:140px;padding:8px;border:1px solid var(--bd);border-radius:var(--r);font-size:13px;font-family:\'DM Sans\',sans-serif;width:100%;margin-top:4px;line-height:1.45;box-sizing:border-box"></textarea></div>'+
        '<div id="ofi-doc-adj-wrap" style="margin-bottom:10px">'+
          '<label style="font-size:11px;font-weight:600;color:var(--tx3)" id="ofi-doc-adj-label">Documentos</label>'+
          '<div class="sst-file-pick-row" style="margin-top:6px">'+
            '<button type="button" class="btn bsm" onclick="sstFilePickByInputId(\'entrega-ofi-firma-file\')">📎 Seleccionar archivo</button>'+
            '<button type="button" class="btn bsm" onclick="sstFilePickByInputId(\'entrega-ofi-firma-anexos\')">Anexos +</button>'+
            '<input type="file" id="entrega-ofi-firma-file" style="display:none" onchange="sstFileOnPickByInputId(this)">'+
            '<input type="file" id="entrega-ofi-firma-anexos" multiple style="display:none" onchange="sstFileOnPickByInputId(this)">'+
          '</div>'+
          '<div style="font-size:11px;font-weight:600;color:var(--tx3);margin-top:6px;margin-bottom:2px" id="ofi-doc-main-lbl">Principal</div>'+
          '<div id="entrega-ofi-firma-file-list" class="sst-file-slot-list"></div>'+
          '<div style="font-size:11px;font-weight:600;color:var(--tx3);margin-top:6px;margin-bottom:2px" id="ofi-doc-anexos-lbl">Anexos</div>'+
          '<div id="entrega-ofi-firma-anexos-list" class="sst-file-slot-list"></div>'+
        '</div>'+
        '<div class="fld" id="ofi-doc-notif-por-wrap" style="margin-bottom:12px;display:none"><label>Quién notificará <span style="font-weight:400;color:var(--tx3)">(tras firma)</span></label>'+
          '<input type="text" id="entrega-ofi-firma-notif" value="'+escAttr(notifDef)+'" placeholder="Encargado de la oficina" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r);box-sizing:border-box"></div>'+
      '</div>'+
    '</div></div>'+
    '<div id="ofi-doc-pqrs-wrap" style="display:none">'+
      '<div class="fld" style="margin-bottom:8px"><label>Buscar PQRSD</label>'+
        '<div style="position:relative">'+
          '<input type="text" id="ofi-doc-pqrs-exp" placeholder="Digite N° PQRSD o interesado…" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)" '+
            'oninput="ofiDocPqrsExpInput(this)" onfocus="ofiDocPqrsFiltrarSug(this)" onblur="setTimeout(function(){var p=document.getElementById(\'ofi-doc-pqrs-sug\');if(p)p.style.display=\'none\';},180)">'+
          '<div id="ofi-doc-pqrs-sug" class="entrega-resp-sug" style="display:none"></div>'+
        '</div>'+
        '<div id="ofi-doc-pqrs-hint" style="font-size:11px;color:var(--tx3);margin-top:4px">Si el número no existe, elija crear PQRSD en la lista.</div>'+
      '</div>'+
      '<div id="ofi-doc-pqrs-alta-box" style="display:none;margin-bottom:10px;padding:10px;border:1px solid #d4c7f0;border-radius:var(--r);background:#faf8ff">'+altaPqrsHtml+'</div>'+
      '<div id="ofi-doc-pqrs-entrega-host" style="display:none"></div>'+
      '<textarea id="enviar-cmt-opcional" placeholder="Comentario u observaciones (opcional)…" style="display:none;min-height:56px;padding:6px;border:1px solid var(--bd);border-radius:var(--r);font-size:12px;width:100%;margin-bottom:8px"></textarea>'+
    '</div>'+
    '<div class="fx" style="gap:8px;flex-wrap:wrap">'+
      '<button type="button" class="btn bsm bp" id="entrega-ofi-firma-btn" onclick="submitEntregaOficinaFirmaOrPqrs()">📤 Registrar</button>'+
      '<button type="button" class="btn bsm" onclick="closeTaskModal()">Cancelar</button>'+
    '</div>';
  ov.classList.add('on');
  window._taskModalCtx={mode:'entregaOficinaFirma',oficina:ofi};
  window._ofiDocPqrsCrear=false;
  window._ofiDocPqrsExpId='';
  window._entregaOfiFirmaCodigo=typeof genCodigoActOficinaFirma==='function'?genCodigoActOficinaFirma(ofi):('ACT-'+Date.now());
  const ctxKeyOfi='entrega-ofi-firma:'+ofi;
  if(typeof sstFileStagingReset==='function')sstFileStagingReset(ctxKeyOfi);
  const getCtx=typeof entregaOfiFirmaUploadCtx==='function'?entregaOfiFirmaUploadCtx:null;
  if(typeof sstFileRegisterPick==='function'){
    sstFileRegisterPick('entrega-ofi-firma-file',{ctxKey:ctxKeyOfi,listId:'entrega-ofi-firma-file-list',multi:false,getUploadCtx:getCtx});
    sstFileRegisterPick('entrega-ofi-firma-anexos',{ctxKey:ctxKeyOfi,listId:'entrega-ofi-firma-anexos-list',multi:true,getUploadCtx:getCtx});
  }
  if(typeof sstFileRegisterList==='function'){
    sstFileRegisterList('entrega-ofi-firma-file-list',ctxKeyOfi,'main');
    sstFileRegisterList('entrega-ofi-firma-anexos-list',ctxKeyOfi,'anexos');
  }
  if(typeof sstFileInitPick==='function'){
    sstFileInitPick('entrega-ofi-firma-file');
    sstFileInitPick('entrega-ofi-firma-anexos');
  }
  ofiDocRefreshUi();
  ofiDocModoChange();
  setTimeout(function(){const a=document.getElementById('ofi-doc-asunto');if(a)a.focus();},80);
}
function ofiDocModoChange(){
  const pqrs=!!((document.getElementById('ofi-doc-modo-pqrs')||{}).checked);
  const libreW=document.getElementById('ofi-doc-libre-wrap');
  const pqrsW=document.getElementById('ofi-doc-pqrs-wrap');
  const btn=document.getElementById('entrega-ofi-firma-btn');
  const cmt=document.getElementById('enviar-cmt-opcional');
  if(libreW)libreW.style.display=pqrs?'none':'';
  if(pqrsW)pqrsW.style.display=pqrs?'':'none';
  if(cmt)cmt.style.display=pqrs?'':'none';
  if(btn)btn.textContent=pqrs?'📤 Crear y atender PQRSD':'📤 Registrar';
  if(pqrs){
    ofiDocPqrsFijarOficinaActiva();
    if(typeof initEntregaRespPqrsAltaUi==='function')initEntregaRespPqrsAltaUi();
    ofiDocPqrsFijarOficinaActiva();
  }
}
function ofiDocPqrsExpInput(inp){
  window._ofiDocPqrsCrear=false;
  const alta=document.getElementById('ofi-doc-pqrs-alta-box');
  if(alta)alta.style.display='none';
  ofiDocPqrsFiltrarSug(inp);
}
function ofiDocPqrsFiltrarSug(inp){
  const portal=document.getElementById('ofi-doc-pqrs-sug');
  if(!portal||!inp)return;
  const q=String(inp.value||'').trim();
  const list=(typeof buscarExpedientesEntregaResp==='function'?buscarExpedientesEntregaResp(q,12):[]).filter(function(e){
    return e&&((typeof esPqrsSecretaria==='function'&&esPqrsSecretaria(e))||(typeof esTramitePqrs==='function'&&esTramitePqrs(e._tramite)));
  });
  const ql=q.toLowerCase();
  const exact=q&&typeof getExpById==='function'?getExpById(q):null;
  const hasExact=!!(exact&&((typeof esPqrsSecretaria==='function'&&esPqrsSecretaria(exact))||(typeof esTramitePqrs==='function'&&esTramitePqrs(exact._tramite))))
    ||list.some(function(e){return String(e._exp||'').trim().toLowerCase()===ql;});
  let html=list.map(function(e){
    const nom=typeof getNom==='function'?getNom(e):'';
    return '<button type="button" class="entrega-resp-sug-btn" onmousedown="event.preventDefault();ofiDocPqrsPickExp(\''+
      String(e._exp||'').replace(/\\/g,'\\\\').replace(/'/g,"\\'")+'\')">'+
      '<span style="color:#6d3fa8;font-weight:600">PQRSD</span> · <strong>'+escAttr(e._exp)+'</strong> · '+escAttr(nom)+'</button>';
  }).join('');
  if(q.length>=2&&!hasExact){
    const qEsc=String(q).replace(/\\/g,'\\\\').replace(/'/g,"\\'");
    html+='<button type="button" class="entrega-resp-sug-btn" onmousedown="event.preventDefault();ofiDocPqrsPickCrear(\''+qEsc+'\')">'+
      '<span style="color:#6d3fa8;font-weight:600">✚ Crear PQRSD</span> · <strong>'+escAttr(q)+'</strong></button>';
  }
  if(!html){portal.style.display='none';portal.innerHTML='';return;}
  portal.innerHTML=html;
  portal.style.display='block';
}
function ofiDocPqrsPickExp(expNum){
  window._ofiDocPqrsCrear=false;
  window._ofiDocPqrsExpId=String(expNum||'').trim();
  const inp=document.getElementById('ofi-doc-pqrs-exp');
  if(inp)inp.value=expNum;
  const portal=document.getElementById('ofi-doc-pqrs-sug');
  if(portal){portal.style.display='none';portal.innerHTML='';}
  const alta=document.getElementById('ofi-doc-pqrs-alta-box');
  if(alta)alta.style.display='none';
  const e=typeof getExpById==='function'?getExpById(expNum):null;
  const hint=document.getElementById('ofi-doc-pqrs-hint');
  if(hint&&e){
    hint.innerHTML='Seleccionada: <strong>'+escAttr(e._exp)+'</strong> · '+escAttr(typeof getNom==='function'?getNom(e):'');
  }
  ofiDocPqrsShowEntrega(e);
}
function ofiDocPqrsPickCrear(expNum){
  window._ofiDocPqrsCrear=true;
  window._ofiDocPqrsExpId=String(expNum||'').trim();
  const inp=document.getElementById('ofi-doc-pqrs-exp');
  if(inp)inp.value=expNum;
  const portal=document.getElementById('ofi-doc-pqrs-sug');
  if(portal){portal.style.display='none';portal.innerHTML='';}
  const alta=document.getElementById('ofi-doc-pqrs-alta-box');
  if(alta)alta.style.display='';
  const numEl=document.getElementById('er-pqrs-exp');
  if(numEl)numEl.value=expNum;
  ofiDocPqrsFijarOficinaActiva();
  if(typeof initEntregaRespPqrsAltaUi==='function')initEntregaRespPqrsAltaUi();
  ofiDocPqrsFijarOficinaActiva();
  const hint=document.getElementById('ofi-doc-pqrs-hint');
  if(hint)hint.textContent='';
  ofiDocPqrsShowEntrega(null);
  ofiDocPqrsBindAltaCorreoPrefill();
}
function ofiDocPqrsCorreoDesdeAltaOExp(e){
  const ids=['er-pqrs-pn-correo','er-pqrs-pj-correo','er-pqrs-pj-ofi-correo','er-pqrs-anon-correo'];
  for(let i=0;i<ids.length;i++){
    const v=String((document.getElementById(ids[i])||{}).value||'').trim().toLowerCase();
    if(v&&v.includes('@'))return v;
  }
  if(e){
    const cands=[
      e._pn_correo,e._qd_correo,e._pj_correo,e._pj_ofi_correo,
      e._pqrs_anon_correo
    ];
    for(let j=0;j<cands.length;j++){
      const v=String(cands[j]||'').trim().toLowerCase();
      if(v&&v.includes('@'))return v;
    }
    if(typeof pqrsCorreoCiudadano==='function'){
      const c=String(pqrsCorreoCiudadano(e)||'').trim().toLowerCase();
      if(c&&c.includes('@'))return c;
    }
  }
  return'';
}
function ofiDocPqrsPrefillEmailTo(e,force){
  const toEl=document.getElementById('pqrs-entrega-email-to');
  if(!toEl)return;
  const cur=String(toEl.value||'').trim().toLowerCase();
  const mail=ofiDocPqrsCorreoDesdeAltaOExp(e);
  if(!mail)return;
  const prevAuto=String(window._ofiDocEmailPrefill||'').trim().toLowerCase();
  // Vacío, o sigue siendo el auto-precargado (usuario aún no lo cambió a otro)
  if(force||!cur||(prevAuto&&cur===prevAuto)){
    toEl.value=mail;
    window._ofiDocEmailPrefill=mail;
    if(typeof sstEmailChipsRefresh==='function')sstEmailChipsRefresh(toEl);
  }
}
function ofiDocPqrsBindAltaCorreoPrefill(){
  const ids=['er-pqrs-pn-correo','er-pqrs-pj-correo','er-pqrs-pj-ofi-correo','er-pqrs-anon-correo'];
  ids.forEach(function(id){
    const el=document.getElementById(id);
    if(!el||el._ofiPrefillBound)return;
    el._ofiPrefillBound=true;
    el.addEventListener('input',function(){
      ofiDocPqrsPrefillEmailTo(null,false);
    });
    el.addEventListener('change',function(){
      ofiDocPqrsPrefillEmailTo(null,false);
    });
  });
}
function ofiDocPqrsFijarOficinaActiva(){
  const ofi=typeof getPqrsOficinaActiva==='function'?getPqrsOficinaActiva():'';
  const ofiSel=document.getElementById('er-pqrs-oficina');
  if(ofiSel&&ofi)ofiSel.value=ofi;
  const fld=document.getElementById('er-pqrs-oficina-fld');
  if(fld)fld.style.display='none';
  else if(ofiSel){
    const wrap=ofiSel.closest?ofiSel.closest('.fld'):null;
    if(wrap)wrap.style.display='none';
  }
}
function ofiDocPqrsShowEntrega(e,hostId){
  const host=document.getElementById(hostId||'ofi-doc-pqrs-entrega-host');
  if(!host)return;
  host.style.display='';
  const stub=e||{_exp:window._ofiDocPqrsExpId||window._actLibrePqrsExpId||'',_tipo_solicitud:'solicitud PQRSD'};
  // Precargar correo del alta en el stub para renderPqrsEntregaCamposHtml
  const mailPref=ofiDocPqrsCorreoDesdeAltaOExp(e);
  if(mailPref&&!stub._pn_correo&&!stub._qd_correo){
    stub._pn_correo=mailPref;
    stub._qd_correo=mailPref;
  }
  if(mailPref){
    stub._pqrs_workflow=stub._pqrs_workflow||{};
    try{
      const wf=typeof stub._pqrs_workflow==='string'?JSON.parse(stub._pqrs_workflow):(stub._pqrs_workflow||{});
      if(!wf.email_to)wf.email_to=mailPref;
      stub._pqrs_workflow=wf;
    }catch(errW){}
  }
  host.innerHTML=typeof renderPqrsEntregaCamposHtml==='function'?renderPqrsEntregaCamposHtml(stub,{modo:'responsable'}):'';
  ofiDocPqrsPrefillEmailTo(e||stub,true);
  const ctxKey=typeof entregaRespFileCtxKey==='function'?entregaRespFileCtxKey():'entrega-resp';
  if(typeof sstFileStagingReset==='function')sstFileStagingReset(ctxKey);
  // Si la PQRSD aún no existe (alta nueva), no subir a Drive hasta el submit
  const getCtx=function(){
    const id=String(window._ofiDocPqrsExpId||window._actLibrePqrsExpId||'').trim();
    const ex=(e&&e._exp)?e:(typeof getExpById==='function'?getExpById(id):null);
    if(!ex||(typeof esPqrsSecretaria==='function'&&!esPqrsSecretaria(ex)))return null;
    return{esPqrs:true,expId:String(ex._exp||id).trim(),e:ex,eDrive:ex,t:{id:'_staging_',actividad:'Respuesta PQRSD'},driveEstado:'cerrado'};
  };
  if(typeof sstFileRegisterPick==='function'){
    sstFileRegisterPick('enviar-adj-file',{ctxKey:ctxKey,listId:'pqrs-entrega-att-list',multi:false,getUploadCtx:getCtx});
    sstFileRegisterPick('enviar-anexos-file',{ctxKey:ctxKey,listId:'pqrs-entrega-anexos-list',multi:true,getUploadCtx:getCtx});
  }
  if(typeof sstFileRegisterList==='function'){
    sstFileRegisterList('pqrs-entrega-att-list',ctxKey,'main');
    sstFileRegisterList('pqrs-entrega-anexos-list',ctxKey,'anexos');
  }
  if(typeof pqrsEntregaRefreshUi==='function')pqrsEntregaRefreshUi();
  ofiDocPqrsPrefillEmailTo(e||stub,true);
  ofiDocPqrsBindAltaCorreoPrefill();
  if(typeof sstInitEmailChipsIn==='function')sstInitEmailChipsIn(host);
  ofiDocPqrsPrefillEmailTo(e||stub,true);
  // Al marcar «notificar por correo» / mensaje, volver a precargar si Para quedó vacío
  const notifCb=document.getElementById('pqrs-entrega-notif-correo');
  if(notifCb&&!notifCb._ofiPrefillBound){
    notifCb._ofiPrefillBound=true;
    notifCb.addEventListener('change',function(){
      setTimeout(function(){ofiDocPqrsPrefillEmailTo(e||stub,true);},30);
    });
  }
  document.querySelectorAll('#pqrs-resp-tipo-btns .tipo-resp-btn').forEach(function(b){
    if(b._ofiPrefillBound)return;
    b._ofiPrefillBound=true;
    b.addEventListener('click',function(){
      setTimeout(function(){ofiDocPqrsPrefillEmailTo(e||stub,true);},40);
    });
  });
}
function submitEntregaOficinaFirmaOrPqrs(){
  if(!!((document.getElementById('ofi-doc-modo-pqrs')||{}).checked))
    return submitEntregaOficinaPqrsMigracion();
  return submitEntregaOficinaFirma();
}
async function submitEntregaOficinaPqrsMigracion(){
  if(!puedeEntregarOficinaParaFirma()){notif('No autorizado','err');return;}
  const btn=document.getElementById('entrega-ofi-firma-btn');
  const btnLbl=btn?btn.textContent:'';
  if(btn){btn.disabled=true;btn.textContent='Procesando…';}
  const restoreBtn=function(){
    if(!btn||!document.getElementById('entrega-ofi-firma-btn'))return;
    btn.disabled=false;
    btn.textContent=btnLbl||'📤 Crear y atender PQRSD';
  };
  let altaCreadaEnEsteIntento=false;
  let eMigr=null;
  let pqMigr=null;
  let correoOkMigr=false;
  let tMigr=null;
  let expIdMigr='';
  try{
    const ofi=typeof getPqrsOficinaActiva==='function'?getPqrsOficinaActiva():'';
    let crear=!!window._ofiDocPqrsCrear;
    let e=null;
    let expId=String(window._ofiDocPqrsExpId||(document.getElementById('ofi-doc-pqrs-exp')||{}).value||'').trim();

    if(crear){
      if(typeof collectEntregaRespPqrsAlta!=='function'||typeof validateEntregaRespPqrsAlta!=='function'||typeof crearStubPqrsEntregaResp!=='function'){
        notif('No se pudo cargar el formulario de alta PQRSD','err');restoreBtn();return;
      }
      const datos=collectEntregaRespPqrsAlta();
      if(!datos.oficina)datos.oficina=ofi;
      ofiDocPqrsFijarOficinaActiva();
      if(!datos.oficina)datos.oficina=String((document.getElementById('er-pqrs-oficina')||{}).value||ofi||'').trim();
      const err=validateEntregaRespPqrsAlta(datos);
      if(err){notif(err,'err');restoreBtn();return;}
      expId=String(datos.expId||expId).trim();

      // Precargar Para desde el alta y validar la respuesta ANTES de crear el expediente
      ofiDocPqrsPrefillEmailTo(null,true);
      const stubPrev={
        _exp:expId,
        _tipo_solicitud:datos.tipo||'Petición',
        _alta_por_oficina:true,
        _pn_correo:(datos.pn&&datos.pn.correo)||'',
        _qd_correo:(datos.pn&&datos.pn.correo)||(datos.pj&&(datos.pj.correo||datos.pj.ofiCorreo))||datos.anonCorreo||'',
        _pj_correo:(datos.pj&&datos.pj.correo)||'',
        _pj_ofi_correo:(datos.pj&&datos.pj.ofiCorreo)||''
      };
      const pqPrev=typeof collectPqrsEntregaDatos==='function'?collectPqrsEntregaDatos(expId,stubPrev):null;
      if(!pqPrev){restoreBtn();return;}

      const ya=typeof getExpById==='function'?getExpById(expId):null;
      if(ya&&typeof esPqrsSecretaria==='function'&&esPqrsSecretaria(ya)){
        e=ya;
        crear=false;
        window._ofiDocPqrsCrear=false;
      }else{
        e=crearStubPqrsEntregaResp(datos,{
          origen:'oficina',
          skipRevisionAlta:true,
          por:typeof labelOficina==='function'?labelOficina(ofi):ofi
        });
        if(!e){restoreBtn();return;}
        altaCreadaEnEsteIntento=true;
        expId=e._exp;
        window._ofiDocPqrsCrear=false;
        window._ofiDocPqrsExpId=expId;
      }
    }else{
      if(!expId){notif('Busque y seleccione una PQRSD, o créela','err');restoreBtn();return;}
      e=typeof getExpById==='function'?getExpById(expId):null;
      if(!e){notif('PQRSD no encontrada','err');restoreBtn();return;}
      if(typeof esPqrsSecretaria==='function'&&!esPqrsSecretaria(e)){notif('El registro seleccionado no es una PQRSD','err');restoreBtn();return;}
    }

    if(typeof pqrsEstaCerrada==='function'&&pqrsEstaCerrada(e)){
      notif('La PQRSD ya está atendida','err');restoreBtn();return;
    }

    // Validar respuesta (tras create, con expediente real)
    ofiDocPqrsPrefillEmailTo(e,true);
    const pq=typeof collectPqrsEntregaDatos==='function'?collectPqrsEntregaDatos(expId,e):null;
    if(!pq){restoreBtn();return;}
    eMigr=e;pqMigr=pq;expIdMigr=expId;

    try{
      if((ofi==='guaviare'||e._pqrs_oficina==='guaviare')&&typeof ensureTareaPqrsNca==='function')ensureTareaPqrsNca(e);
      else if(ofi&&typeof ensureTareaPqrsOficina==='function')ensureTareaPqrsOficina(e,ofi);
      else if(e._pqrs_oficina&&e._pqrs_oficina!=='guaviare'&&typeof ensureTareaPqrsOficina==='function')
        ensureTareaPqrsOficina(e,e._pqrs_oficina);
    }catch(errT){console.warn('ensure tarea pqrs migracion:',errT);}

    let t=typeof getPqrsAtencionTask==='function'?getPqrsAtencionTask(e):null;
    if(!t&&typeof getPqrsTaskActiva==='function')t=getPqrsTaskActiva(e);
    if(!t||!t.id){
      if(!Array.isArray(e.tasks))e.tasks=[];
      t={
        id:typeof genTaskId==='function'?genTaskId():('tk_'+Date.now()),
        actividad:typeof pqrsActividadNombreDefault==='function'?pqrsActividadNombreDefault():'Oficio de respuesta',
        desc:'Oficio de respuesta',
        responsable:typeof labelOficina==='function'?labelOficina(ofi||e._pqrs_oficina):'',
        responsables:[],
        estado:'En ejecución',
        comentarios:[],historial:[],soportes:[],notasDoc:[]
      };
      if(typeof normalizeTask==='function')t=normalizeTask(t);
      e.tasks.push(t);
    }
    if(typeof persistExpedienteGranular==='function')persistExpedienteGranular(e,false);
    tMigr=t;

    const cmt=String((document.getElementById('enviar-cmt-opcional')||{}).value||'').trim();
    const adj=typeof collectEnviarAdjuntos==='function'?collectEnviarAdjuntos():{links:[],files:[],anexos:[],preUploaded:[]};
    const allUpload=[].concat(adj.files||[],adj.anexos||[]);
    const preUploaded=adj.preUploaded||[];
    let driveArchivos=preUploaded.slice();

    if(allUpload.length){
      if(typeof sstSolicitarGmailParaAdjuntar==='function'){
        const okG=await sstSolicitarGmailParaAdjuntar();
        if(!okG){
          notif('Conecte Gmail/Drive para subir los documentos y complete el envío','err');
          if(altaCreadaEnEsteIntento&&typeof pqrsRollbackAltaIncompleta==='function'){
            await pqrsRollbackAltaIncompleta(e,'sin Gmail al subir');
            window._ofiDocPqrsCrear=true;
          }
          restoreBtn();
          return;
        }
      }
      if(typeof sstCargaShow==='function'){
        sstCargaShow({
          title:'Crear y atender PQRSD',
          message:'Subiendo a carpeta PQRSD institucional…',
          pct:10,
          sub:allUpload[0]&&allUpload[0].nombre||expId
        });
      }
      try{
        let anexoSeq=0;
        for(let i=0;i<allUpload.length;i++){
          const f=allUpload[i];
          let pref=f.nombre;
          if(f.esAnexo){
            anexoSeq++;
            pref='anexo-'+anexoSeq+'-'+(f.nombre||'doc');
          }
          if(typeof sstCargaProgress==='function')
            sstCargaProgress(Math.round(10+((i/allUpload.length)*80)),'Subiendo «'+(f.nombre||'archivo')+'»…');
          if(typeof driveUploadPqrsExpediente!=='function')
            throw new Error('Subida Drive no disponible');
          const up=await driveUploadPqrsExpediente(f.blob,pref,f.tipo,e,{
            label:f.esAnexo?('Anexo '+anexoSeq):'Respuesta',
            uploadTarget:'respuesta',
            esAnexo:!!f.esAnexo,
            anexoN:f.esAnexo?anexoSeq:null
          });
          if(up){
            if(!up.driveFileId&&up.fileId)up.driveFileId=up.fileId;
            up.esAnexo=!!f.esAnexo;
            if(f.esAnexo){
              up.tipo='anexo_respuesta';
              up.es_anexo=true;
              up.anexo_n=anexoSeq;
              up.nombre='Anexo '+anexoSeq;
            }else{
              up.nombre=up.nombre||(pq.tipo===(typeof PQRS_WF_TIPO!=='undefined'?PQRS_WF_TIPO.OFICIO:'oficio_firmado')?'Oficio firmado':'Documento de respuesta');
            }
            up.driveEstado='cerrado';
            up.localBlob=f.blob;
            up.localNombre=f.nombre||up.nombre;
            up.localMime=f.tipo||'';
            driveArchivos.push(up);
          }
        }
        if(typeof sstCargaProgress==='function')sstCargaProgress(95,'Registrando respuesta…');
      }catch(errUp){
        console.warn('submitEntregaOficinaPqrsMigracion upload:',errUp);
        // Si hay correo por enviar, continuar con adjuntos locales (no dejar Por ejecutar tras correo).
        const TIPO_MSG_UP=typeof PQRS_WF_TIPO!=='undefined'?PQRS_WF_TIPO.MENSAJE:'mensaje';
        const TIPO_OFI_UP=typeof PQRS_WF_TIPO!=='undefined'?PQRS_WF_TIPO.OFICIO:'oficio_firmado';
        const puedeSeguirCorreo=(pq.tipo===TIPO_MSG_UP)||(pq.tipo===TIPO_OFI_UP&&typeof pqrsEsCanalCorreo==='function'&&pqrsEsCanalCorreo(pq.canal));
        if(puedeSeguirCorreo&&allUpload.length){
          let anexoSeqL=0;
          allUpload.forEach(function(f){
            if(!f||!f.blob)return;
            if(f.esAnexo)anexoSeqL++;
            driveArchivos.push({
              driveLink:'',previewLink:'',fileId:'',
              esAnexo:!!f.esAnexo,
              tipo:f.esAnexo?'anexo_respuesta':'drive',
              es_anexo:!!f.esAnexo,
              anexo_n:f.esAnexo?anexoSeqL:null,
              nombre:f.esAnexo?('Anexo '+anexoSeqL):(f.nombre||'Documento'),
              driveEstado:'cerrado',
              localBlob:f.blob,
              localNombre:f.nombre||'Documento',
              localMime:f.tipo||''
            });
          });
          if(typeof notif==='function')
            notif('No se pudo subir a Drive ahora; el correo llevará los archivos adjuntos y se cerrará como atendida.','warn');
        }else{
          if(typeof sstCargaHide==='function')sstCargaHide();
          if(altaCreadaEnEsteIntento&&typeof pqrsRollbackAltaIncompleta==='function'){
            await pqrsRollbackAltaIncompleta(e,'falló subida Drive');
            window._ofiDocPqrsCrear=true;
          }
          if(typeof alertErrorDriveAdjunto==='function')alertErrorDriveAdjunto(errUp);
          else notif('No se pudo subir el archivo: '+String(errUp.message||errUp).slice(0,90),'err');
          restoreBtn();
          return;
        }
      }
    }

    const adjDocumentos=typeof _pqrsBuildAdjDocumentosEntrega==='function'
      ?_pqrsBuildAdjDocumentosEntrega(pq,driveArchivos,{driveEstado:'cerrado'})
      :(function(){
        const out=[];
        driveArchivos.forEach(function(da){
          if(!da||!(da.driveLink||da.localBlob))return;
          const esAnexo=!!(da.esAnexo||da.tipo==='anexo_respuesta');
          out.push({
            nombre:esAnexo?('Anexo '+(da.anexo_n||da.nombre||'')):(pq.tipo===(typeof PQRS_WF_TIPO!=='undefined'?PQRS_WF_TIPO.OFICIO:'oficio_firmado')?'Oficio firmado':'Documento de respuesta'),
            driveLink:da.driveLink||'',previewLink:da.previewLink||da.driveLink||'',
            fileId:da.fileId||da.driveFileId||'',tipo:esAnexo?'anexo_respuesta':(pq.tipo===(typeof PQRS_WF_TIPO!=='undefined'?PQRS_WF_TIPO.OFICIO:'oficio_firmado')?'oficio_firmado':'drive'),
            es_anexo:esAnexo,anexo_n:esAnexo?(da.anexo_n||null):null,driveFilename:da.driveFilename||da.nombre||'',
            driveEstado:'cerrado',localBlob:da.localBlob||null,localNombre:da.localNombre||da.nombre||'',localMime:da.localMime||''
          });
        });
        return out;
      })();

    // Mensaje / oficio con correo: notificar ANTES de cerrar
    const TIPO_MSG=typeof PQRS_WF_TIPO!=='undefined'?PQRS_WF_TIPO.MENSAJE:'mensaje';
    const TIPO_OFI_SEND=typeof PQRS_WF_TIPO!=='undefined'?PQRS_WF_TIPO.OFICIO:'oficio_firmado';
    const necesitaCorreo=(pq.tipo===TIPO_MSG)||(pq.tipo===TIPO_OFI_SEND&&typeof pqrsEsCanalCorreo==='function'&&pqrsEsCanalCorreo(pq.canal));
    let correoEnviadoMigracion=false;
    if(necesitaCorreo){
      try{
        if(typeof sstCargaProgress==='function'&&document.getElementById('confirm-prec-overlay')&&document.getElementById('confirm-prec-overlay').classList.contains('on')){
          sstCargaProgress(96,'Enviando respuesta al ciudadano…');
        }else if(typeof sstCargaShow==='function'){
          sstCargaShow({title:'Notificando por correo',message:'Enviando respuesta al ciudadano…',pct:96,sub:expId});
        }
        if(typeof pqrsEntregaDirectaEnviarCorreoSiAplica!=='function')
          throw new Error('Envío de correo no disponible');
        await pqrsEntregaDirectaEnviarCorreoSiAplica(e,pq,adjDocumentos,{
          registrarHist:true,t:t,allUpload:allUpload,progBase:96
        });
        correoEnviadoMigracion=true;
        correoOkMigr=true;
      }catch(errMail){
        console.warn('submitEntregaOficinaPqrsMigracion correo:',errMail);
        if(typeof sstCargaHide==='function')sstCargaHide();
        if(altaCreadaEnEsteIntento&&typeof pqrsRollbackAltaIncompleta==='function'){
          await pqrsRollbackAltaIncompleta(e,String(errMail&&errMail.message||errMail||'').slice(0,80));
          window._ofiDocPqrsCrear=true;
          window._ofiDocPqrsExpId=expId;
          notif('No se pudo enviar el correo: '+String(errMail.message||errMail).slice(0,110)+'. Se revirtieron los datos de alta; puede reintentar con el mismo número.','err');
        }else{
          notif('No se pudo enviar el correo: '+String(errMail.message||errMail).slice(0,110)+'. Puede reintentar la atención desde Por ejecutar.','err');
          if(typeof persistExpedienteGranular==='function')persistExpedienteGranular(e,false);
          if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
        }
        restoreBtn();
        return;
      }
    }

    if(typeof aplicarPqrsEntregaDirecta==='function')aplicarPqrsEntregaDirecta(e,pq,adjDocumentos,t.id,cmt);
    // Forzar estado atendida y documentos de cierre (oficio/anexos) visibles en consulta
    e._pqrs_estado_oficina='cerrado';
    e._estado='Atendido';
    if(typeof setPqrsWorkflow==='function'){
      const faseCerrada=typeof PQRS_WF!=='undefined'?PQRS_WF.CERRADA:'cerrada';
      const wfCur=typeof getPqrsWorkflow==='function'?getPqrsWorkflow(e):{};
      const docsWf=Array.isArray(wfCur.documentos)?wfCur.documentos:[];
      const docsAdjClean=(adjDocumentos||[]).map(function(d){
        return typeof _pqrsSanitizeDocParaWf==='function'?_pqrsSanitizeDocParaWf(d):d;
      }).filter(function(d){return d&&(d.driveLink||d.fileId||d.driveFileId||d.previewLink||d.url);});
      const docsFinal=docsWf.length?docsWf:(docsAdjClean.length?docsAdjClean:[]);
      setPqrsWorkflow(e,{
        fase:faseCerrada,
        fecha_respuesta:pq.fechaResp||(typeof hoy==='function'?hoy():''),
        documentos:docsFinal
      });
    }
    if(typeof _pqrsAplicarCierrePqrs==='function')
      _pqrsAplicarCierrePqrs(e,pq.fechaResp||(typeof hoy==='function'?hoy():''),'PQRSD cerrada — crear y atender oficina');
    if(typeof finalizarTareasPqrsAlCerrar==='function')
      finalizarTareasPqrsAlCerrar(e,'PQRSD cerrada — crear y atender oficina');
    // Persistir soportes de la tarea (incl. PDF de envío) tras el cierre
    try{
      if(t&&Array.isArray(t.soportes)&&t.soportes.length&&typeof mutateTask==='function'){
        const sops=t.soportes.slice();
        mutateTask(expId,t.id,function(tk){
          if(!Array.isArray(tk.soportes))tk.soportes=[];
          sops.forEach(function(s){
            if(!s)return;
            const key=String(s.driveLink||s.url||s.fileId||s.driveFileId||'');
            if(!key)return;
            if(tk.soportes.some(function(x){return String((x&&(x.driveLink||x.url||x.fileId||x.driveFileId))||'')===key;}))return;
            tk.soportes.push(s);
          });
        });
      }
    }catch(errSops){console.warn('migracion soportes envio:',errSops);}

    try{
      if(typeof mutateTask==='function'){
        mutateTask(expId,t.id,function(tk){
          if(typeof normalizeTask==='function')normalizeTask(tk);
          const hoyStr=typeof hoy==='function'?hoy():'';
          tk.fechaReportada=hoyStr;
          tk.fechaAtendida=hoyStr;
          tk.estado='Atendida';
          tk.verificadoPor=(typeof taskComentarioAutor==='function'?taskComentarioAutor():'')+' · crear y atender oficina';
          if(!Array.isArray(tk.historial))tk.historial=[];
          tk.historial.push({tipo:'entrega_directa_pqrs',fecha:hoyStr,ts:Date.now(),por:typeof taskComentarioAutor==='function'?taskComentarioAutor():'',nota:cmt||('Crear y atender · '+pq.tipo)});
        });
      }else{
        t.fechaAtendida=typeof hoy==='function'?hoy():'';
        t.estado='Atendida';
      }
    }catch(errM){console.warn('migracion task:',errM);}

    if(typeof persistExpedienteGranular==='function')persistExpedienteGranular(e,false);
    if(typeof sstCargaDone==='function')sstCargaDone({holdMs:200});
    else if(typeof sstCargaHide==='function')sstCargaHide();
    if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
    if(typeof renderSecretariaPqrs==='function')renderSecretariaPqrs();
    if(typeof renderActividades==='function')renderActividades();

    const TIPO_OFI=typeof PQRS_WF_TIPO!=='undefined'?PQRS_WF_TIPO.OFICIO:'oficio_firmado';
    const TIPO_INFO=typeof PQRS_WF_TIPO!=='undefined'?PQRS_WF_TIPO.INFORMATIVA:'informativa';
    let msgOk='✅ PQRSD '+expId+' atendida';
    if(pq.tipo===TIPO_INFO)msgOk='ℹ️ PQRSD '+expId+' informativa cerrada';
    else if(pq.tipo===TIPO_OFI){
      msgOk=(pq.canal&&typeof pqrsEsCanalCorreo==='function'&&pqrsEsCanalCorreo(pq.canal))
        ?('📬 Oficio notificado por correo — PQRSD '+expId+' atendida')
        :(pq.canal&&typeof pqrsEsCanalCorreo==='function'&&!pqrsEsCanalCorreo(pq.canal)
          ?('✅ Oficio notificado — PQRSD '+expId+' atendida')
          :('✅ Oficio registrado — PQRSD '+expId+' atendida'));
    }else if(pq.tipo===TIPO_MSG||necesitaCorreo){
      msgOk='📬 Mensaje enviado por correo — PQRSD '+expId+' atendida';
    }
    notif(msgOk,'ok');
    if(typeof closeTaskModal==='function')closeTaskModal();
  }catch(err){
    console.warn('submitEntregaOficinaPqrsMigracion:',err);
    if(typeof sstCargaHide==='function')sstCargaHide();
    if(correoOkMigr&&eMigr&&pqMigr){
      try{
        if(typeof aplicarPqrsEntregaDirecta==='function')aplicarPqrsEntregaDirecta(eMigr,pqMigr,[],tMigr&&tMigr.id,'');
        eMigr._pqrs_estado_oficina='cerrado';
        eMigr._estado='Atendido';
        if(typeof _pqrsAplicarCierrePqrs==='function')
          _pqrsAplicarCierrePqrs(eMigr,pqMigr.fechaResp||(typeof hoy==='function'?hoy():''),'PQRSD cerrada — correo enviado (cierre de recuperación)');
        if(typeof persistExpedienteGranular==='function')persistExpedienteGranular(eMigr,false);
        if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
        notif('Correo enviado — PQRSD '+(expIdMigr||'')+' atendida. Aviso: '+String(err.message||err).slice(0,80),'warn');
        if(typeof closeTaskModal==='function')closeTaskModal();
        restoreBtn();
        return;
      }catch(errRec){console.warn('recuperacion cierre migracion:',errRec);}
    }
    notif('No se pudo completar: '+String(err.message||err).slice(0,120),'err');
    restoreBtn();
  }
}
window.ofiDocModoChange=ofiDocModoChange;
window.ofiDocPqrsExpInput=ofiDocPqrsExpInput;
window.ofiDocPqrsFiltrarSug=ofiDocPqrsFiltrarSug;
window.ofiDocPqrsPickExp=ofiDocPqrsPickExp;
window.ofiDocPqrsPickCrear=ofiDocPqrsPickCrear;
window.submitEntregaOficinaFirmaOrPqrs=submitEntregaOficinaFirmaOrPqrs;
window.submitEntregaOficinaPqrsMigracion=submitEntregaOficinaPqrsMigracion;
function ofiDocSetTipo(val){
  const hid=document.getElementById('ofi-doc-tipo');
  if(hid)hid.value=String(val||'');
  document.querySelectorAll('#ofi-doc-tipo-btns .tipo-resp-btn').forEach(function(b){
    b.classList.toggle('on',b.getAttribute('data-val')===String(val||''));
  });
  ofiDocRefreshUi();
}
function ofiDocSetDestino(val){
  val=String(val||'firma').trim()==='listo'?'listo':'firma';
  const hid=document.getElementById('ofi-doc-destino');
  if(hid)hid.value=val;
  document.querySelectorAll('#ofi-doc-destino-btns .tipo-resp-btn').forEach(function(b){
    b.classList.toggle('on',b.getAttribute('data-val')===val);
  });
  ofiDocRefreshUi();
}
function ofiDocSetCanal(val){
  val=String(val||'presencial').trim().toLowerCase();
  if(val!=='presencial'&&val!=='whatsapp'&&val!=='aviso')val='presencial';
  const hid=document.getElementById('ofi-doc-canal');
  if(hid)hid.value=val;
  document.querySelectorAll('#ofi-doc-canal-btns .canal-resp-btn').forEach(function(b){
    b.classList.toggle('on',b.getAttribute('data-val')===val);
  });
}
function ofiDocRefreshUi(){
  const TIPO_MSG=typeof PQRS_WF_TIPO!=='undefined'?PQRS_WF_TIPO.MENSAJE:'mensaje';
  const TIPO_OFI=typeof PQRS_WF_TIPO!=='undefined'?PQRS_WF_TIPO.OFICIO:'oficio_firmado';
  const tipo=String((document.getElementById('ofi-doc-tipo')||{}).value||'').trim();
  const destino=String((document.getElementById('ofi-doc-destino')||{}).value||'firma').trim()||'firma';
  const notifCorreo=!!((document.getElementById('ofi-doc-notif-correo')||{}).checked);
  const detalles=document.getElementById('ofi-doc-detalles');
  const hint=document.getElementById('ofi-doc-tipo-hint');
  const isMsg=tipo===TIPO_MSG;
  const isOfi=tipo===TIPO_OFI;
  if(!tipo){
    if(detalles)detalles.style.display='none';
    if(hint)hint.style.display='';
    const btn0=document.getElementById('entrega-ofi-firma-btn');
    if(btn0)btn0.textContent='📤 Registrar';
    return;
  }
  if(hint)hint.style.display='none';
  if(detalles)detalles.style.display='';
  const oficioRow=document.getElementById('ofi-doc-oficio-row');
  const destWrap=document.getElementById('ofi-doc-destino-wrap');
  const notifCorreoWrap=document.getElementById('ofi-doc-notif-correo-wrap');
  const otroWrap=document.getElementById('ofi-doc-otro-medio-wrap');
  const emailCompose=document.getElementById('ofi-doc-email-compose');
  const cuerpoWrap=document.getElementById('ofi-doc-cuerpo-wrap');
  const cuerpoLbl=document.getElementById('ofi-doc-cuerpo-label');
  const adjLabel=document.getElementById('ofi-doc-adj-label');
  const notifPorWrap=document.getElementById('ofi-doc-notif-por-wrap');
  const btn=document.getElementById('entrega-ofi-firma-btn');
  if(oficioRow)oficioRow.style.display=isOfi?'':'none';
  if(destWrap)destWrap.style.display=isOfi?'':'none';
  const fechaRow=document.getElementById('ofi-doc-fecha-row');
  if(fechaRow)fechaRow.style.display=isMsg?'none':'';
  const asuntoRow=document.getElementById('ofi-doc-asunto-row');
  if(asuntoRow)asuntoRow.style.display=isMsg?'none':'';
  if(isMsg){
    const fEl=document.getElementById('ofi-doc-fecha');
    if(fEl&&typeof hoy==='function')fEl.value=hoy();
  }
  const showListo=isOfi&&destino==='listo';
  const showFirma=isOfi&&destino==='firma';
  const showEmail=isMsg||(showListo&&notifCorreo);
  const showOtro=showListo&&!notifCorreo;
  if(notifCorreoWrap)notifCorreoWrap.style.display=showListo?'':'none';
  if(otroWrap)otroWrap.style.display=showOtro?'':'none';
  if(emailCompose)emailCompose.style.display=showEmail?'':'none';
  if(cuerpoWrap)cuerpoWrap.style.display=(isMsg||showEmail||showOtro)?'':'none';
  if(cuerpoLbl){
    if(showOtro)cuerpoLbl.innerHTML='Nota <span style="font-weight:400;color:var(--tx3)">(opcional)</span>';
    else if(showEmail||isMsg)cuerpoLbl.innerHTML='Mensaje / cuerpo del correo <span class="req-star">*</span>';
    else cuerpoLbl.innerHTML='Nota <span style="font-weight:400;color:var(--tx3)">(opcional)</span>';
  }
  if(adjLabel)adjLabel.textContent=isOfi?'Documento del oficio + anexos':'Documentos / anexos';
  const mainLbl=document.getElementById('ofi-doc-main-lbl');
  const anexosLbl=document.getElementById('ofi-doc-anexos-lbl');
  if(mainLbl)mainLbl.textContent=isOfi?'Principal (obligatorio)':'Principal (opcional)';
  if(anexosLbl)anexosLbl.textContent=isMsg?'Anexos (pueden ir solos)':'Anexos (opcional)';
  if(notifPorWrap)notifPorWrap.style.display=showFirma?'':'none';
  if(btn){
    if(isMsg)btn.textContent='📤 Enviar mensaje y atender';
    else if(showFirma)btn.textContent='✍️ Enviar a firma del Director';
    else if(showEmail)btn.textContent='📤 Notificar por correo y atender';
    else btn.textContent='✓ Dar por atendida';
  }
  // Oficio: precargar asunto de correo desde descripción (mensaje simple solo usa asunto del correo)
  const subjEl=document.getElementById('ofi-doc-email-subject');
  const asunto=String((document.getElementById('ofi-doc-asunto')||{}).value||'').trim();
  if(subjEl&&showEmail&&!isMsg&&!String(subjEl.value||'').trim()&&asunto)subjEl.value=asunto;
}
window.ofiDocSetTipo=ofiDocSetTipo;
window.ofiDocSetDestino=ofiDocSetDestino;
window.ofiDocSetCanal=ofiDocSetCanal;
window.ofiDocRefreshUi=ofiDocRefreshUi;
function entregaOfiFirmaUploadCtx(){
  const ofi=(typeof getPqrsOficinaActiva==='function'?getPqrsOficinaActiva():'')||(window._taskModalCtx&&window._taskModalCtx.oficina)||'';
  const cod=window._entregaOfiFirmaCodigo||(typeof genCodigoActOficinaFirma==='function'?genCodigoActOficinaFirma(ofi):('ACT-'+Date.now()));
  window._entregaOfiFirmaCodigo=cod;
  const eDrive={
    _exp:cod,
    _fecha:typeof hoy==='function'?hoy():'',
    _depto:'guaviare',
    _sin_expediente:true,
    _pn_nombre:'Sin expediente'
  };
  const t={id:'_staging_',actividad:'Documento / comunicado',codigo:cod,depto:'guaviare',oficina:ofi,sinExpediente:true};
  return{esPqrs:false,expId:cod,e:null,eDrive:eDrive,t:t};
}
function syncEntregaOfiFirmaFileLabel(inp){
  const nm=document.getElementById('entrega-ofi-firma-file-name');
  if(!nm||!inp)return;
  const f=inp.files&&inp.files[0];
  nm.textContent=f?(f.name||'Archivo seleccionado'):'Sin archivo seleccionado';
}
async function submitEntregaOficinaFirma(){
  if(!puedeEntregarOficinaParaFirma()){notif('No autorizado','err');return;}
  const ofi=typeof getPqrsOficinaActiva==='function'?getPqrsOficinaActiva():(typeof deptoActivo!=='undefined'?deptoActivo:'');
  if(!ofi||ofi==='ds_deguv'){notif('Oficina no válida','err');return;}
  const TIPO_MSG=typeof PQRS_WF_TIPO!=='undefined'?PQRS_WF_TIPO.MENSAJE:'mensaje';
  const TIPO_OFI=typeof PQRS_WF_TIPO!=='undefined'?PQRS_WF_TIPO.OFICIO:'oficio_firmado';
  const tipo=String((document.getElementById('ofi-doc-tipo')||{}).value||'').trim();
  if(!tipo){notif('Seleccione el tipo de salida (mensaje por correo u oficio firmado)','err');return;}
  const destino=String((document.getElementById('ofi-doc-destino')||{}).value||'firma').trim()||'firma';
  const notifCorreo=!!((document.getElementById('ofi-doc-notif-correo')||{}).checked);
  const asuntoDesc=String((document.getElementById('ofi-doc-asunto')||{}).value||'').trim();
  let fecha=String((document.getElementById('ofi-doc-fecha')||{}).value||'').trim()||(typeof hoy==='function'?hoy():'');
  const oficio=String((document.getElementById('ofi-doc-oficio')||{}).value||'').trim();
  const cuerpo=String((document.getElementById('ofi-doc-cuerpo')||{}).value||'').trim();
  let notifPor=String((document.getElementById('entrega-ofi-firma-notif')||{}).value||'').trim();
  const emailTo=String((document.getElementById('ofi-doc-email-to')||{}).value||'').trim();
  const emailCc=String((document.getElementById('ofi-doc-email-cc')||{}).value||'').trim();
  const emailBcc=String((document.getElementById('ofi-doc-email-bcc')||{}).value||'').trim();
  const emailSubject=String((document.getElementById('ofi-doc-email-subject')||{}).value||'').trim();
  const canalOtro=String((document.getElementById('ofi-doc-canal')||{}).value||'presencial').trim()||'presencial';
  const notifFecha=String((document.getElementById('ofi-doc-notif-fecha')||{}).value||'').trim()||fecha;
  const notifObs=String((document.getElementById('ofi-doc-notif-obs')||{}).value||'').trim();
  const fileInp=document.getElementById('entrega-ofi-firma-file');
  const ctxKey='entrega-ofi-firma:'+ofi;
  const staged=typeof sstFileCollect==='function'?sstFileCollect(ctxKey):null;
  const itFile=typeof sstFileGetMainItem==='function'?sstFileGetMainItem(ctxKey):null;
  const file=(itFile&&itFile.blob)||(fileInp&&fileInp.files&&fileInp.files[0])
    ||(staged&&staged.files&&staged.files[0]&&staged.files[0].blob)||null;
  const anexosStaged=(staged&&staged.anexos)||[];
  const preUploaded=(staged&&staged.preUploaded)||[];
  const hasMain=!!(file||itFile||preUploaded.some(function(u){return u&&!u.esAnexo;}));
  const isMsg=tipo===TIPO_MSG;
  const isOfi=tipo===TIPO_OFI;
  // Mensaje simple: el asunto del correo es el único asunto (también nombra la actividad)
  const asunto=isMsg?emailSubject:(asuntoDesc||emailSubject);
  if(isMsg&&!emailSubject){notif('Indique el asunto del correo','err');return;}
  if(!isMsg&&!asuntoDesc){notif('Indique el asunto o descripción','err');return;}
  // Mensaje: fecha automática = día de envío
  if(isMsg&&!fecha&&typeof hoy==='function')fecha=hoy();
  if(!isMsg&&!fecha){notif('Indique la fecha','err');return;}
  if(!fecha&&typeof hoy==='function')fecha=hoy();
  const modoFirma=isOfi&&destino==='firma';
  const modoListo=isOfi&&destino==='listo';
  const modoEmail=isMsg||(modoListo&&notifCorreo);
  const modoOtro=modoListo&&!notifCorreo;
  if(isOfi&&!oficio){notif('Para oficio firmado debe diligenciar el N° de oficio','err');return;}
  if((modoFirma||modoListo)&&!hasMain){notif('Adjunte el documento principal del oficio','err');return;}
  // Mensaje simple: puede ir solo con anexos (sin principal)
  if(modoEmail){
    const toList=emailTo.split(/[,;]+/).map(function(s){return s.trim().toLowerCase();}).filter(function(s){return s&&s.includes('@');});
    if(!toList.length){notif('Indique al menos un correo en «Para»','err');return;}
    if(!cuerpo){notif('Escriba el mensaje / cuerpo del correo','err');return;}
    if(!emailSubject){notif('Indique el asunto del correo','err');return;}
  }
  if(modoOtro&&!notifFecha){notif('Indique la fecha de notificación','err');return;}
  if(!notifPor&&typeof pqrsDefaultNotificadorOficina==='function')notifPor=pqrsDefaultNotificadorOficina(ofi);
  const btn=document.getElementById('entrega-ofi-firma-btn');
  if(btn){btn.disabled=true;btn.textContent='Procesando…';}
  let createdId='';
  let correoEnviado=false;
  try{
    const cod=window._entregaOfiFirmaCodigo||genCodigoActOficinaFirma(ofi);
    const autor=typeof taskComentarioAutor==='function'?taskComentarioAutor():(typeof labelOficina==='function'?labelOficina(ofi):ofi);
    const hoyStr=typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10);
    const actNom=oficio?('Oficio '+oficio+' — '+asunto):asunto;
    const faseCerrada=typeof PQRS_WF!=='undefined'?PQRS_WF.CERRADA:'cerrada_atendida';
    const faseFirma=typeof PQRS_WF!=='undefined'?PQRS_WF.POR_FIRMAR:'por_firmar';
    const canalFinal=modoEmail?(typeof PQRS_WF_CANAL!=='undefined'?PQRS_WF_CANAL.CORREO:'correo')
      :(modoOtro?canalOtro:(typeof PQRS_WF_CANAL!=='undefined'?PQRS_WF_CANAL.CORREO:'correo'));
    if(typeof sstCargaShow==='function')sstCargaShow({
      title:'Documento / comunicado',
      message:modoFirma?'Subiendo y enviando a firma…':(modoEmail?'Preparando envío…':'Registrando…'),
      pct:15,sub:(file&&file.name)||asunto
    });
    let t={
      id:typeof genTaskId==='function'?genTaskId():('tk_'+Date.now()),
      actividad:actNom,
      detalle:oficio?('Oficio '+oficio):'',
      desc:actNom,
      responsable:autor,
      responsables:[autor],
      asignados:[{nombre:autor,fechaReportada:hoyStr,fechaAtendida:modoFirma?'':hoyStr,estado:modoFirma?'pendiente':'atendida'}],
      depto:'guaviare',
      oficina:ofi,
      codigo:cod,
      sinExpediente:true,
      origen:'oficina_firma',
      requiereFirma:!!modoFirma,
      fechaReportada:fecha||hoyStr,
      fechaAtendida:modoFirma?'':(notifFecha||hoyStr),
      estado:modoFirma?'En ejecución':'Atendida',
      comentarios:[],
      historial:[{
        tipo:'oficina_doc_comunicado',
        fecha:hoyStr,
        por:autor,
        nota:modoFirma
          ?'Documento enviado a firma del Director'
          :(modoEmail
            ?((isMsg?'Mensaje por correo':'Oficio')+' notificado por correo')
            :('Notificado por '+(typeof medioNotificacionRespLabel==='function'?medioNotificacionRespLabel(canalOtro):canalOtro)+(notifObs?' · '+notifObs:'')))
      }],
      soportes:[],
      notasDoc:[],
      _pending_fs_sync:true,
      _pending_fs_at:Date.now()
    };
    t=typeof normalizeActLibre==='function'?normalizeActLibre(t):t;
    t.oficina=ofi;
    t.origen='oficina_firma';
    t.depto='guaviare';
    t.codigo=cod;
    createdId=t.id;
    if(!Array.isArray(actividadesLibres))actividadesLibres=[];
    actividadesLibres.push(t);
    const ctx=tramiteFirmaExpCtx(t,cod);
    const driveEstado=modoFirma?'por_firmar':'cerrado';
    async function uploadOne(blobOrItem,nombre,tipoMime,esAnexo,anexoN){
      let up=null;
      const blob=blobOrItem&&blobOrItem.blob?blobOrItem.blob:blobOrItem;
      const nm=nombre||(blob&&blob.name)||(esAnexo?('Anexo '+(anexoN||'')):'Documento');
      const tp=tipoMime||(blob&&blob.type)||'application/pdf';
      if(blobOrItem&&blobOrItem.state==='uploaded'&&blobOrItem.uploaded)up=blobOrItem.uploaded;
      else if(blobOrItem&&blobOrItem.driveLink&&!blob)up=blobOrItem;
      else if(blob&&typeof driveUploadExpedienteActividad==='function'){
        try{
          up=await driveUploadExpedienteActividad(blob,nm,tp,ctx,t,autor,driveEstado,{
            esAnexo:!!esAnexo,
            anexoN:esAnexo?(anexoN||null):null
          });
        }catch(errUp){
          console.warn('ofi-doc uploadOne Drive:',errUp);
          up=null;
        }
      }
      const sop={
        id:'sop_'+Date.now()+'_'+Math.random().toString(36).slice(2,6),
        url:(up&&(up.driveLink||up.url))||'',
        preview:(up&&(up.previewLink||up.driveLink||up.url))||'',
        label:nm,
        nombre:nm,
        fecha:new Date().toISOString(),
        autor:autor,
        version:1,
        activo:true,
        local:!up,
        driveFileId:(up&&(up.driveFileId||up.fileId))||'',
        driveFilename:(up&&(up.driveFilename||up.nombre))||'',
        driveEstado:driveEstado,
        driveInstitutional:!!up,
        tipo:tp,
        es_anexo:!!esAnexo,
        esAnexo:!!esAnexo,
        anexo_n:esAnexo?(anexoN||null):null,
        // Conservar blob para adjuntar al correo sin re-descargar de Drive
        localBlob:blob||null,
        localNombre:nm,
        localMime:tp||''
      };
      if(!sop.url&&blob&&typeof FileReader!=='undefined'){
        await new Promise(function(resolve){
          const fr=new FileReader();
          fr.onload=function(){sop.url=fr.result;sop.preview=fr.result;sop.local=true;resolve();};
          fr.onerror=function(){resolve();};
          fr.readAsDataURL(blob);
        });
      }
      return sop;
    }
    const soportes=[];
    // Principal
    if(itFile||file){
      const sopMain=await uploadOne(itFile||file,(file&&file.name)||(itFile&&itFile.nombre)||'Documento',(file&&file.type)||(itFile&&itFile.tipo)||'',false,null);
      if(!sopMain.url&&(modoFirma||modoListo)){
        const ix=actividadesLibres.findIndex(function(x){return x&&x.id===t.id;});
        if(ix>=0)actividadesLibres.splice(ix,1);
        if(typeof actLibreMarcarQuitada==='function')actLibreMarcarQuitada(t.id);
        throw new Error('No se pudo adjuntar el documento principal. Conecte Gmail/Drive e intente de nuevo.');
      }
      if(sopMain.url)soportes.push(sopMain);
    }else{
      preUploaded.filter(function(u){return u&&!u.esAnexo;}).forEach(function(u){
        const blobMain=(itFile&&itFile.blob)||(typeof sstFileStagingCtx==='function'&&sstFileStagingCtx(ctxKey)&&sstFileStagingCtx(ctxKey).main&&sstFileStagingCtx(ctxKey).main.blob)||null;
        soportes.push({
          id:'sop_'+Date.now()+'_'+Math.random().toString(36).slice(2,6),
          url:u.driveLink||u.url||'',
          preview:u.previewLink||u.driveLink||u.url||'',
          label:u.nombre||u.driveFilename||'Documento',
          nombre:u.nombre||u.driveFilename||'Documento',
          fecha:new Date().toISOString(),
          autor:autor,version:1,activo:true,local:false,
          driveFileId:u.driveFileId||u.fileId||'',
          driveFilename:u.driveFilename||u.nombre||'',
          driveEstado:driveEstado,driveInstitutional:true,
          tipo:u.tipo||'',es_anexo:false,esAnexo:false,
          localBlob:blobMain||null,
          localNombre:u.nombre||u.driveFilename||'Documento',
          localMime:u.tipo||''
        });
      });
    }
    if(t._drive_folder_id||(ctx&&ctx._drive_folder_id)){
      t._drive_folder_id=t._drive_folder_id||ctx._drive_folder_id;
      t._drive_folder_link=t._drive_folder_link||ctx._drive_folder_link||'';
    }
    // Anexos
    let anexoIdx=0;
    for(let i=0;i<anexosStaged.length;i++){
      const an=anexosStaged[i];
      anexoIdx++;
      const sopAn=await uploadOne(an,an.nombre||('Anexo '+anexoIdx),an.tipo||'',true,anexoIdx);
      if(sopAn.url)soportes.push(sopAn);
    }
    preUploaded.filter(function(u){return u&&u.esAnexo;}).forEach(function(u){
      anexoIdx++;
      soportes.push({
        id:'sop_'+Date.now()+'_'+Math.random().toString(36).slice(2,6),
        url:u.driveLink||u.url||'',
        preview:u.previewLink||u.driveLink||u.url||'',
        label:u.nombre||u.driveFilename||('Anexo '+anexoIdx),
        nombre:u.nombre||u.driveFilename||('Anexo '+anexoIdx),
        fecha:new Date().toISOString(),
        autor:autor,version:1,activo:true,local:false,
        driveFileId:u.driveFileId||u.fileId||'',
        driveFilename:u.driveFilename||u.nombre||'',
        driveEstado:driveEstado,driveInstitutional:true,
        tipo:u.tipo||'',es_anexo:true,esAnexo:true,anexo_n:anexoIdx
      });
    });
    t.soportes=soportes;
    if(modoFirma){
      t.firmaWf={
        fase:faseFirma,
        tipo:TIPO_OFI,
        doc_comunicado_oficina:true,
        notificar_por:notifPor||'',
        notificar_por_propuesto:notifPor||'',
        canal:'correo',
        oficio:oficio||'',
        cuerpo:cuerpo||'',
        enviado_firma_en:new Date().toISOString(),
        enviado_firma_por:autor,
        listo_firma:{por:autor,en:new Date().toISOString(),atajo_digital:true,oficina:ofi},
        documentos:(t.soportes||[]).map(function(sop){
          const esAn=!!(sop.es_anexo||sop.esAnexo);
          return{
            nombre:sop.nombre||(esAn?'Anexo':'Documento para firma'),
            driveLink:sop.url,
            previewLink:sop.preview||sop.url,
            fileId:sop.driveFileId||'',
            tipo:esAn?'anexo_respuesta':'oficio_firma',
            es_anexo:esAn,
            anexo_n:sop.anexo_n||null,
            driveEstado:'por_firmar'
          };
        })
      };
    }else{
      t.firmaWf={
        fase:faseCerrada,
        tipo:isMsg?TIPO_MSG:TIPO_OFI,
        doc_comunicado_oficina:true,
        canal:canalFinal,
        oficio:oficio||'',
        cuerpo:cuerpo||'',
        email_to:modoEmail?emailTo:'',
        email_cc:modoEmail?emailCc:'',
        email_bcc:modoEmail?emailBcc:'',
        email_subject:modoEmail?emailSubject:'',
        notif_correo_entrega:!!modoEmail,
        notificacion:{
          canal:canalFinal,
          fecha:notifFecha||fecha,
          obs:notifObs||'',
          por:autor,
          en:new Date().toISOString(),
          a:modoEmail?emailTo:''
        },
        cerrado_por:autor,
        cerrado_en:new Date().toISOString(),
        documentos:(t.soportes||[]).map(function(sop){
          const esAn=!!(sop.es_anexo||sop.esAnexo);
          return{
            nombre:sop.nombre||(esAn?'Anexo':'Documento'),
            driveLink:sop.url,
            previewLink:sop.preview||sop.url,
            fileId:sop.driveFileId||'',
            tipo:esAn?'anexo_respuesta':(isMsg?'mensaje':'oficio_firmado'),
            es_anexo:esAn,
            anexo_n:sop.anexo_n||null,
            driveEstado:'cerrado'
          };
        })
      };
      t.estado='Atendida';
      t.fechaAtendida=notifFecha||hoyStr;
      t.verificadoPor=autor+' · documento/comunicado oficina';
    }
    if(modoEmail&&typeof pqrsEnviarCorreoCiudadano==='function'){
      if(typeof sstCargaProgress==='function')sstCargaProgress(70,'Enviando correo…');
      const destinos=emailTo.split(/[,;]+/).map(function(s){return s.trim().toLowerCase();}).filter(function(s){return s&&s.includes('@');});
      let htmlBody=(cuerpo||'').replace(/\n/g,'<br>');
      const docsMail=(t.soportes||[]).filter(function(s){return s&&(s.url||s.preview);}).map(function(s){
        return{nombre:s.nombre||s.label||'Documento',driveLink:s.url||s.preview,previewLink:s.preview||s.url,fileId:s.driveFileId||''};
      });
      const tieneLinksDrive=docsMail.some(function(d){
        return d.driveLink&&!String(d.driveLink).startsWith('data:');
      });
      if(docsMail.length){
        htmlBody+='<hr><p style="font-size:12px"><strong>Documentos:</strong></p><ul>';
        docsMail.forEach(function(d){
          if(d.driveLink&&!String(d.driveLink).startsWith('data:'))
            htmlBody+='<li><a href="'+escAttr(d.driveLink)+'">'+escAttr(d.nombre)+'</a></li>';
          else htmlBody+='<li>'+escAttr(d.nombre)+'</li>';
        });
        htmlBody+='</ul>';
      }
      // Si ya hay links Drive en el cuerpo, NO adjuntar binarios (MIME grande → timeout).
      // Antes el flujo enviaba solo HTML+links y funcionaba; los adjuntos File son opcionales.
      let adjuntos=[];
      if(!tieneLinksDrive){
        const pushBlob=function(blob,nombre,mime){
          if(!blob)return;
          try{
            adjuntos.push(blob instanceof File?blob:new File([blob],nombre||'documento.pdf',{type:mime||blob.type||'application/pdf'}));
          }catch(errF){console.warn('ofi-doc File:',errF);}
        };
        (t.soportes||[]).forEach(function(s){
          if(s)pushBlob(s.localBlob,s.nombre||s.localNombre,s.tipo||s.localMime);
        });
        if(typeof sstFileStagingCtx==='function'){
          const stg=sstFileStagingCtx(ctxKey);
          if(stg&&stg.main&&stg.main.blob)pushBlob(stg.main.blob,stg.main.nombre,stg.main.tipo);
          (stg&&stg.anexos||[]).forEach(function(a){if(a&&a.blob)pushBlob(a.blob,a.nombre,a.tipo);});
        }
      }
      const sent=await pqrsEnviarCorreoCiudadano(destinos,emailSubject||asunto,htmlBody,true,adjuntos,{
        cc:emailCc,bcc:emailBcc,oficinaId:ofi
      });
      if(!sent)throw new Error('No se pudo enviar el correo. Verifique la cuenta de la oficina.');
      correoEnviado=true;
      const enviadoEn=new Date().toISOString();
      if(!t.firmaWf||typeof t.firmaWf!=='object')t.firmaWf={};
      t.firmaWf.email_enviado_en=enviadoEn;
      if(!t.firmaWf.notificacion||typeof t.firmaWf.notificacion!=='object')t.firmaWf.notificacion={};
      t.firmaWf.notificacion.en=enviadoEn;
      if(typeof sstCargaProgress==='function')sstCargaProgress(90,'Guardando actividad…');
    }
    // Quitar blobs / data-URL enormes antes de Firestore
    (t.soportes||[]).forEach(function(s){
      if(!s)return;
      delete s.localBlob;
      delete s.localNombre;
      delete s.localMime;
      if(s.url&&String(s.url).indexOf('data:')===0&&s.driveFileId)s.url=s.preview||'';
      if(s.preview&&String(s.preview).indexOf('data:')===0&&s.driveFileId)s.preview=s.url||'';
    });
    if(typeof persistActividadesLibresFirestore==='function'){
      try{await persistActividadesLibresFirestore();}catch(errP){console.warn('persist act libre oficina:',errP);}
    }else if(typeof persistExpLocal==='function')persistExpLocal();
    else if(typeof saveLS==='function')saveLS();
    if(typeof sstCargaDone==='function')sstCargaDone({holdMs:200});
    closeTaskModal();
    if(modoFirma){
      notif('✍️ Documento '+cod+' enviado a «Por firmar» (Director)'+(notifPor?' · Notificará: '+notifPor:''),'ok');
      window._pqrsOfiFiltro='por_firmar';
    }else if(modoEmail){
      notif('✅ '+(isMsg?'Mensaje':'Oficio')+' enviado por correo — actividad '+cod+' atendida','ok');
      window._pqrsOfiFiltro='cerr';
    }else{
      const ml=typeof medioNotificacionRespLabel==='function'?medioNotificacionRespLabel(canalOtro):canalOtro;
      notif('✅ Notificado por '+ml+' — actividad '+cod+' atendida','ok');
      window._pqrsOfiFiltro='cerr';
    }
    if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
    if(typeof renderActividades==='function')renderActividades();
  }catch(err){
    // Si el correo ya salió, no borrar la actividad (quedaría «por ejecutar» sin registro).
    if(correoEnviado&&createdId&&Array.isArray(actividadesLibres)){
      const act=actividadesLibres.find(function(x){return x&&x.id===createdId;});
      if(act){
        act.estado='Atendida';
        act.fechaAtendida=act.fechaAtendida||(typeof hoy==='function'?hoy():'');
        try{
          if(typeof persistActividadesLibresFirestore==='function')persistActividadesLibresFirestore();
          else if(typeof persistExpLocal==='function')persistExpLocal();
        }catch(errP2){}
      }
      if(typeof sstCargaHide==='function')sstCargaHide();
      notif('Correo enviado y actividad atendida. Aviso: '+String(err.message||err).slice(0,100),'warn');
      if(typeof closeTaskModal==='function')closeTaskModal();
      if(typeof renderPqrsOficinaInbox==='function')renderPqrsOficinaInbox();
      if(typeof renderActividades==='function')renderActividades();
      return;
    }
    if(createdId&&Array.isArray(actividadesLibres)){
      const ix=actividadesLibres.findIndex(function(x){return x&&x.id===createdId;});
      if(ix>=0)actividadesLibres.splice(ix,1);
      if(typeof actLibreMarcarQuitada==='function')actLibreMarcarQuitada(createdId);
    }
    if(typeof sstCargaHide==='function')sstCargaHide();
    notif('Error: '+String(err.message||err).slice(0,160),'err');
    if(btn){btn.disabled=false;ofiDocRefreshUi();}
  }
}

