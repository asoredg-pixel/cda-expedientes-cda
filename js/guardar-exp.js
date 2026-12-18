// =============================================================================
// guardar-exp.js — GUARDAR EXPEDIENTE
// Dependencias de runtime resueltas desde el scope global.
// Cargar antes del script principal de index.html.
// =============================================================================
// GUARDAR EXPEDIENTE
// ================================================================
/** Avance de una tarea: el save del formulario no debe retroceder cierre/firma/aprobación. */
function taskFormSaveAvanceRank(t){
  if(!t)return 0;
  if(t.eliminada)return 40;
  const f=String((t.firmaWf&&t.firmaWf.fase)||'').trim();
  if(f&&typeof faseFlujoFirmaRank==='function'){
    const r=faseFlujoFirmaRank(f);
    if(r>0)return 20+r;
  }else if(f)return 22;
  if(String(t.estado||'')==='Atendida'||!!String(t.fechaAtendida||'').trim())return 18;
  if(t._firma_proyeccion_atendida||t._pqrs_proyeccion_atendida)return 17;
  if(t.ultimaRevisionDepto&&String(t.ultimaRevisionDepto.tipo||'')==='aprobada')return 17;
  // Ciclo revisión par activo (solicitud/corrección/devolución): mismo piso.
  // Quién gana lo decide taskRevisionParUltimoTs / rank en mergeTasksForSave
  // (así un form viejo en solicitud no pisa devolución ni al revés PAF-00080-26).
  if(typeof taskRevisionParMergeRank==='function'){
    const rp=taskRevisionParMergeRank(t);
    if(rp>=1)return 12;
  }
  if(String(t.estado||'')==='Por corregir'
    ||(t.asignados||[]).some(function(a){return a&&a.estado==='por_corregir';}))return 8;
  if(String(t.estado||'')==='Por verificar'||!!String(t.fechaReportada||'').trim())return 5;
  return 1;
}
window.taskFormSaveAvanceRank=taskFormSaveAvanceRank;
function mergeTasksForSave(formTasks,prevTasks){
  const prevList=(prevTasks||[]).map(normalizeTask).filter(Boolean);
  const prevMap={};
  prevList.forEach(t=>{if(t&&t.id)prevMap[String(t.id)]=t;});
  const claimed=new Set();
  function adoptarPrev(ft){
    if(!ft)return null;
    if(ft.id&&prevMap[String(ft.id)])return prevMap[String(ft.id)];
    if(ft.soportes&&ft.soportes.length)return null;
    const act=String(ft.actividad||ft.desc||'').trim().toLowerCase();
    const resp=String(ft.responsable||(ft.responsables&&ft.responsables[0])||'').trim().toLowerCase();
    if(!act)return null;
    const cands=prevList.filter(function(p){
      if(!p||!p.id||claimed.has(String(p.id)))return false;
      if(String(p.actividad||p.desc||'').trim().toLowerCase()!==act)return false;
      const pr=String(p.responsable||(p.responsables&&p.responsables[0])||'').trim().toLowerCase();
      if(resp&&pr&&resp!==pr)return false;
      return !!((p.soportes&&p.soportes.length)||p.fechaReportada);
    });
    return cands.length===1?cands[0]:null;
  }
  const formIds=new Set();
  const merged=(formTasks||[]).map(ft=>{
    const p0=adoptarPrev(ft);
    if(p0){
      claimed.add(String(p0.id));
      ft=Object.assign({},ft,{id:p0.id});
    }
    if(ft&&ft.id)formIds.add(String(ft.id));
    const p=p0||(ft&&ft.id?prevMap[String(ft.id)]:null);
    if(!p)return ft;
    // Revisión par: gana el traslado revisionPar más reciente (ts). Sin ts/empate → rank
    // (reentrega frente a eco en devolución). Evita que un Guardar con form viejo en
    // solicitud pise una devolución fresca del profesional (y el caso inverso PAF-00080-26).
    const preferPrevRevPar=function(){
      return normalizeTask({
        ...ft,...p,
        responsables:(p.responsables&&p.responsables.length)?p.responsables:(ft.responsables||[]),
        asignados:(p.asignados&&p.asignados.length)?p.asignados:(ft.asignados||[]),
        entregaModo:p.entregaModo||ft.entregaModo||'individual',
        comentarios:(p.comentarios&&p.comentarios.length)>=(ft.comentarios&&ft.comentarios.length||0)?(p.comentarios||[]):(ft.comentarios||p.comentarios||[]),
        historial:(p.historial&&p.historial.length)>=(ft.historial&&ft.historial.length||0)?(p.historial||[]):(ft.historial||p.historial||[]),
        soportes:(p.soportes&&p.soportes.length)?p.soportes:(ft.soportes||[]),
        notasDoc:(p.notasDoc&&p.notasDoc.length)?p.notasDoc:(ft.notasDoc||[]),
        fechaReportada:p.fechaReportada||ft.fechaReportada,
        fechaAtendida:p.fechaAtendida||ft.fechaAtendida,
        estado:p.estado||ft.estado,
        verificadoPor:p.verificadoPor||ft.verificadoPor,
        autoAsignadaPorResponsable:!!(p.autoAsignadaPorResponsable||ft.autoAsignadaPorResponsable),
        origen:p.origen||ft.origen||'',
        ultimaRevisionDepto:p.ultimaRevisionDepto||ft.ultimaRevisionDepto||null,
        requiereFirma:p.requiereFirma!=null?p.requiereFirma:ft.requiereFirma,
        firmaWf:p.firmaWf||ft.firmaWf||null,
        _firma_proyeccion_atendida:!!(p._firma_proyeccion_atendida||ft._firma_proyeccion_atendida),
        _pqrs_proyeccion_atendida:!!(p._pqrs_proyeccion_atendida||ft._pqrs_proyeccion_atendida),
        publicado:p.publicado!=null?p.publicado:ft.publicado,
        bibliotecaRepoIds:(p.bibliotecaRepoIds&&p.bibliotecaRepoIds.length)?p.bibliotecaRepoIds:(ft.bibliotecaRepoIds||[])
      });
    };
    const preferFormRevPar=function(){
      return normalizeTask({
        ...p,...ft,
        responsables:(ft.responsables&&ft.responsables.length)?ft.responsables:(p.responsables||[]),
        asignados:(ft.asignados&&ft.asignados.length)?ft.asignados:(p.asignados||[]),
        entregaModo:ft.entregaModo||p.entregaModo||'individual',
        comentarios:(ft.comentarios&&ft.comentarios.length)?ft.comentarios:(p.comentarios||[]),
        historial:(ft.historial&&ft.historial.length)?ft.historial:(p.historial||[]),
        soportes:(ft.soportes&&ft.soportes.length)?ft.soportes:(p.soportes||[]),
        notasDoc:(ft.notasDoc&&ft.notasDoc.length)?ft.notasDoc:(p.notasDoc||[]),
        fechaReportada:ft.fechaReportada!=null&&ft.fechaReportada!==''?ft.fechaReportada:p.fechaReportada,
        fechaAtendida:ft.fechaAtendida||p.fechaAtendida,
        estado:ft.estado||p.estado,
        verificadoPor:ft.verificadoPor||p.verificadoPor,
        autoAsignadaPorResponsable:!!(ft.autoAsignadaPorResponsable||p.autoAsignadaPorResponsable),
        origen:ft.origen||p.origen||'',
        ultimaRevisionDepto:ft.ultimaRevisionDepto||p.ultimaRevisionDepto||null,
        requiereFirma:ft.requiereFirma!=null?ft.requiereFirma:p.requiereFirma,
        firmaWf:ft.firmaWf||p.firmaWf||null,
        _firma_proyeccion_atendida:!!(ft._firma_proyeccion_atendida||p._firma_proyeccion_atendida),
        _pqrs_proyeccion_atendida:!!(ft._pqrs_proyeccion_atendida||p._pqrs_proyeccion_atendida),
        publicado:ft.publicado!=null?ft.publicado:p.publicado,
        bibliotecaRepoIds:(ft.bibliotecaRepoIds&&ft.bibliotecaRepoIds.length)?ft.bibliotecaRepoIds:(p.bibliotecaRepoIds||[])
      });
    };
    if(typeof taskRevisionParUltimoTs==='function'){
      const fts=taskRevisionParUltimoTs(ft)||0;
      const pts=taskRevisionParUltimoTs(p)||0;
      if(fts!==pts&&(fts>0||pts>0)){
        if(pts>fts)return preferPrevRevPar();
        if(fts>pts)return preferFormRevPar();
      }
    }
    if(typeof taskRevisionParMergeRank==='function'){
      const frp=taskRevisionParMergeRank(ft);
      const prp=taskRevisionParMergeRank(p);
      if(prp>frp&&prp>0)return preferPrevRevPar();
    }
    // Rail ✏️ (editar+asignar) deja el form con «Por verificar»; si el encargado ya aprobó,
    // un Guardar sección pisaba Atendida y la actividad volvía a Por revisar (concepto vía profesional).
    if(taskFormSaveAvanceRank(p)>taskFormSaveAvanceRank(ft)){
      return normalizeTask({
        ...ft,...p,
        responsables:(ft.responsables&&ft.responsables.length)?ft.responsables:(p.responsables||[]),
        asignados:(p.asignados&&p.asignados.length)?p.asignados:(ft.asignados||[]),
        entregaModo:p.entregaModo||ft.entregaModo||'individual',
        comentarios:(p.comentarios&&p.comentarios.length)>=(ft.comentarios&&ft.comentarios.length||0)?(p.comentarios||[]):(ft.comentarios||p.comentarios||[]),
        historial:(p.historial&&p.historial.length)>=(ft.historial&&ft.historial.length||0)?(p.historial||[]):(ft.historial||p.historial||[]),
        soportes:(p.soportes&&p.soportes.length)?p.soportes:(ft.soportes||[]),
        notasDoc:(p.notasDoc&&p.notasDoc.length)?p.notasDoc:(ft.notasDoc||[]),
        fechaReportada:p.fechaReportada||ft.fechaReportada,
        fechaAtendida:p.fechaAtendida||ft.fechaAtendida,
        estado:p.estado||ft.estado,
        verificadoPor:p.verificadoPor||ft.verificadoPor,
        autoAsignadaPorResponsable:!!(p.autoAsignadaPorResponsable||ft.autoAsignadaPorResponsable),
        origen:p.origen||ft.origen||'',
        ultimaRevisionDepto:p.ultimaRevisionDepto||ft.ultimaRevisionDepto||null,
        requiereFirma:p.requiereFirma!=null?p.requiereFirma:ft.requiereFirma,
        firmaWf:p.firmaWf||ft.firmaWf||null,
        _firma_proyeccion_atendida:!!(p._firma_proyeccion_atendida||ft._firma_proyeccion_atendida),
        _pqrs_proyeccion_atendida:!!(p._pqrs_proyeccion_atendida||ft._pqrs_proyeccion_atendida),
        publicado:p.publicado!=null?p.publicado:ft.publicado,
        bibliotecaRepoIds:(p.bibliotecaRepoIds&&p.bibliotecaRepoIds.length)?p.bibliotecaRepoIds:(ft.bibliotecaRepoIds||[])
      });
    }
    return normalizeTask({
      ...p,...ft,
      responsables:(ft.responsables&&ft.responsables.length)?ft.responsables:(p.responsables||[]),
      asignados:(ft.asignados&&ft.asignados.length)?ft.asignados:(p.asignados||[]),
      entregaModo:ft.entregaModo||p.entregaModo||'individual',
      comentarios:(ft.comentarios&&ft.comentarios.length)?ft.comentarios:(p.comentarios||[]),
      historial:(ft.historial&&ft.historial.length)?ft.historial:(p.historial||[]),
      soportes:(ft.soportes&&ft.soportes.length)?ft.soportes:(p.soportes||[]),
      notasDoc:(ft.notasDoc&&ft.notasDoc.length)?ft.notasDoc:(p.notasDoc||[]),
      fechaReportada:p.fechaReportada||ft.fechaReportada,
      fechaAtendida:p.fechaAtendida||ft.fechaAtendida,
      verificadoPor:p.verificadoPor||ft.verificadoPor,
      autoAsignadaPorResponsable:!!(ft.autoAsignadaPorResponsable||p.autoAsignadaPorResponsable),
      origen:ft.origen||p.origen||'',
      ultimaRevisionDepto:ft.ultimaRevisionDepto||p.ultimaRevisionDepto||null,
      requiereFirma:ft.requiereFirma!=null?ft.requiereFirma:p.requiereFirma,
      firmaWf:ft.firmaWf||p.firmaWf||null,
      _firma_proyeccion_atendida:!!(ft._firma_proyeccion_atendida||p._firma_proyeccion_atendida),
      _pqrs_proyeccion_atendida:!!(ft._pqrs_proyeccion_atendida||p._pqrs_proyeccion_atendida),
      publicado:ft.publicado!=null?ft.publicado:p.publicado,
      bibliotecaRepoIds:(ft.bibliotecaRepoIds&&ft.bibliotecaRepoIds.length)?ft.bibliotecaRepoIds:(p.bibliotecaRepoIds||[])
    });
  });
  prevList.forEach(p=>{
    if(!p.id||formIds.has(String(p.id)))return;
    // Conservar eliminadas y entregas autoasignadas por responsable que aún no están en el formulario abierto
    if(p.eliminada||p.autoAsignadaPorResponsable||p.origen==='responsable'||p.fechaReportada||(p.soportes&&p.soportes.length)||String(p.estado||'')==='Atendida'||String(p.fechaAtendida||'').trim())
      merged.push(p);
  });
  return merged;
}
window.mergeTasksForSave=mergeTasksForSave;
/** En una PQRSD el responsable solo actualiza facturas y pago; el radicado no se reescribe. */
function aplicarContableSobreExpediente(prev,data){
  if(!prev||!data)return prev;
  ['_facturas_extra','_acuerdo_pago','_acuerdo_dia','_acuerdo_solicitud','_acuerdo_notificacion','_acuerdo_corte','_fac_sol_eval','_fac_sol_eval_ref','_fac_sol_pub','_fac_sol_pub_ref','_fac_sol_venc','_fac_sol_pago','_fac_tra_enabled','_fac_tra_res','_fac_tra_res_ref','_fac_tra_pub','_fac_tra_pub_ref','_fac_tra_venc','_fac_tra_pago','_persuasivo_fecha','_persuasivo_venc','_coactivo_traslado','_enviar_coactivo'].forEach(function(k){
    if(data[k]!==undefined)prev[k]=data[k];
  });
  return prev;
}
/** Al corregir el N° de expediente, los vínculos siguen al número nuevo (no queda el anterior suelto). */
function migrarReferenciasNumeroExpediente(prevId,nextId){
  const a=String(prevId||'').trim();
  const b=String(nextId||'').trim();
  if(!a||!b||a===b)return;
  const aLc=a.toLowerCase();
  (typeof exps!=='undefined'?exps:[]).forEach(function(e){
    if(!e)return;
    let arr=[];
    try{arr=JSON.parse(e._expedientes_asociados||'[]');}catch(err){arr=[];}
    if(!Array.isArray(arr)||!arr.length)return;
    let ch=false;
    const seen={};
    const next=[];
    arr.forEach(function(n){
      let v=String(n||'').trim();
      if(!v)return;
      if(v.toLowerCase()===aLc){v=b;ch=true;}
      const k=v.toLowerCase();
      if(seen[k]){ch=true;return;}
      seen[k]=true;
      next.push(v);
    });
    if(ch)e._expedientes_asociados=JSON.stringify(next);
  });
}
function prevTasksForExp(expId){
  const prevExp=exps.find(x=>x._exp===expId);
  return prevExp&&prevExp.tasks?prevExp.tasks:[];
}
function getTasksSafe(prevTasks){
  const cont=getTkCont();
  const form=getTasks();
  const prev=(prevTasks||[]).map(normalizeTask).filter(t=>!t.eliminada||t.actividad||t.detalle);
  if(!form.length&&prev.length&&(!cont||!cont.querySelector('.tkr-wrap')))return prev;
  return form;
}
function getTaskReviewFormRoot(){
  const w=document.getElementById('task-review-form-wrap');
  return (w&&w.querySelector('.tk-cont'))?w:null;
}
function getFormRootSel(){
  if(getTaskReviewFormRoot())return'#task-review-form-wrap';
  return window._conPanelEditMode?'#con-side-form-wrap':'#form-area';
}
function getFormRootId(){
  if(getTaskReviewFormRoot())return'task-review-form-wrap';
  return window._conPanelEditMode?'con-side-form-wrap':'form-area';
}
function getTkCont(){
  const root=document.querySelector(getFormRootSel());
  if(root){
    const c=root.querySelector('.tk-cont');
    if(c)return c;
  }
  return document.querySelector('#task-review-form-wrap .tk-cont')
    ||document.querySelector('#con-side-form-wrap .tk-cont')
    ||document.querySelector('#form-area .tk-cont')
    ||document.querySelector('.tk-cont');
}
function forEachActiveTkRow(fn){
  const cont=getTkCont();
  if(!cont)return;
  cont.querySelectorAll('.tkr-wrap').forEach(fn);
}
function isFormExpVisible(expId){
  if(!expId)return false;
  if(editId===expId)return true;
  const ctx=window._taskModalCtx;
  if(getTaskReviewFormRoot()&&ctx&&String(ctx.expId||'')===String(expId))return true;
  return !!(window._conPanelEditMode&&window._conPanelActive===expId&&document.getElementById('con-side-panel')&&document.getElementById('con-side-panel').classList.contains('on'));
}
function syncTkRowsFromExp(expId,taskId){
  const e=getExpById(expId);
  if(!e||!isFormExpVisible(expId))return;
  forEachActiveTkRow(row=>{
    const m=readTaskMeta(row);
    if(taskId&&m.id!==taskId)return;
    const t=getTaskFromExp(e,m.id);
    if(t)persistTaskToRow(row,t);
  });
}
function refreshFormularioExp(expId){
  const e=getExpById(expId);
  if(!e||!isFormExpVisible(expId))return;
  setCfgPtr(e._depto||getDeptoOperativo());
  renderFormulario(e._tramite,e,getFormRootId());
}
function captureFormSectionState(){
  const container=document.querySelector(getFormRootSel());
  if(!container)return[];
  return Array.from(container.querySelectorAll('details.form-section')).filter(d=>d.open).map(d=>{
    const s=d.querySelector('summary');
    return s?s.textContent.replace(/\s+/g,' ').trim():'';
  }).filter(Boolean);
}
function restoreFormSectionState(labels){
  if(!labels||!labels.length)return;
  const container=document.querySelector(getFormRootSel());
  if(!container)return;
  container.querySelectorAll('details.form-section').forEach(d=>{
    const s=d.querySelector('summary');
    const lbl=s?s.textContent.replace(/\s+/g,' ').trim():'';
    if(labels.includes(lbl))d.open=true;
  });
}
function syncFormularioTrasGuardar(tid,expId,openSecs){
  editId=expId;
  const rootSel=getFormRootSel();
  const lbl=document.querySelector(rootSel+' > .slbl');
  if(lbl)lbl.textContent='Editando: '+expId;
  document.querySelectorAll(rootSel+' .section-save .btn').forEach(b=>{b.innerHTML='💾 Actualizar sección';});
  const mainBtn=document.querySelector(rootSel+' > .ar .btn.bp');
  if(mainBtn)mainBtn.innerHTML='💾 Actualizar';
  restoreFormSectionState(openSecs);
}
function guardarExpDesdePanel(){guardarExp(true);}
function puedeEditarExpPanel(){return !esSoloLectura()&&!esJurisdiccional();}
function abrirConsultaExpPanelDesdeAct(expId,taskId){
  expId=String(expId||'').trim();
  taskId=String(taskId||'').trim();
  if(!expId){notif('Indique el número de expediente','err');return;}
  window._conPanelTaskId=taskId||null;
  window._conPanelOpenArchivos=false;
  const e=exps.find(x=>String(x._exp||'').trim()===expId);
  if(!e){notif('Expediente «'+expId+'» no encontrado','err');return;}
  const t=taskId?getTaskAny(expId,taskId):null;
  const esPqrsNcaAct=e&&t&&taskEsAtenderPqrs(t,e)&&esOficinaPqrsNca();
  const puedeContablePqrs=typeof responsablePuedeEditarContableEnPqrs==='function'&&responsablePuedeEditarContableEnPqrs();
  const pqrsRead=esPqrsSecretaria(e)&&(esModoResponsable()||esModoOficinaDeguv())&&!puedeContablePqrs;
  window._conPanelPqrsNcaEdit=!!(esPqrsNcaAct&&!esVistaActividadesDepto());
  const editDept=esVistaActividadesDepto()&&puedeEditarExpPanel();
  let edit=false;
  if(esModoResponsable()||(typeof esModoContratista==='function'&&esModoContratista())){
    edit=puedeEditarExpPanel()&&!pqrsRead;
  }else{
    edit=editDept||(esPqrsNcaAct?puedeEditarExpPanel():false)||(!pqrsRead&&esVistaActividadesDepto()&&puedeEditarExpPanel());
  }
  abrirConsultaExpPanel(expId,{allowSingle:true,edit:!!edit});
}
/** Desde columna Ref. en Actividades: panel del expediente (edición si el responsable tiene facultades). */
function abrirConsultaRefDesdeActividad(expId,taskId){
  expId=String(expId||'').trim();
  taskId=String(taskId||'').trim();
  const t=taskId&&typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  if(t&&t.sinExpediente){
    if(typeof abrirConsultaActLibreDesdeAct==='function')abrirConsultaActLibreDesdeAct(expId,taskId);
    else notif('No se pudo abrir la actividad','err');
    return;
  }
  if(!expId){notif('Referencia no disponible','err');return;}
  window._conPanelTaskId=taskId||null;
  window._conPanelOpenArchivos=false;
  window._conPanelActLibre=null;
  window._conPanelActLibreReadOnly=false;
  const e=exps.find(x=>String(x._exp||'').trim()===expId);
  if(!e){notif('Expediente «'+expId+'» no encontrado','err');return;}
  window._conPanelPqrsNcaEdit=false;
  const edit=typeof puedeEditarExpPanel==='function'&&puedeEditarExpPanel();
  abrirConsultaExpPanel(expId,{allowSingle:true,edit:!!edit,desdeActividades:true});
}
function guardarExp(stayOnForm){
  try{guardarExpCore(stayOnForm);}
  catch(err){
    console.error('guardarExp',err);
    notif('Error al guardar: '+(err&&err.message?err.message:'revise los datos'),'err');
  }
}
function contablePaletaPuedeGuardar(){
  return !!(window._contablePaletaEdit&&typeof esCargoContable==='function'&&esCargoContable()&&editId);
}
function guardarExpCore(stayOnForm){
  if(esSoloLectura()&&!contablePaletaPuedeGuardar()){notif((typeof esMantenimientoActivo==='function'&&esMantenimientoActivo())?'Modo mantenimiento: solo consulta':'En este modo no puede modificar expedientes','err');return;}
  let tid=(document.getElementById('r_tramite')||{}).value||'';
  if(!tid&&editId){const exT=exps.find(x=>x._exp===editId);if(exT)tid=exT._tramite||'';}
  if(!tid){notif('Seleccione un tipo de trámite','err');return;}
  const deptoSave=getDeptoOperativo();
  const prevEditRec=editId?exps.find(x=>x._exp===editId):null;
  if(esTramitePqrs(tid)&&!(prevEditRec&&esPqrsSecretaria(prevEditRec))){
    confirmPrecaucion({
      title:'PQRSD solo por Secretaría',
      message:'Las PQRSD se radican únicamente desde el módulo de Secretaría DEGUV, no desde el registro de trámites del departamento.',
      confirmLabel:'Entendido',
      tone:'warn'
    },function(){});
    return;
  }
  // PQRSD suele no estar en tramites del depto (solo Secretaría); el formulario ya usa ensureTramPqrsCfg.
  let t=getTram(tid,deptoSave);
  if(!t&&prevEditRec)t=getTram(tid,prevEditRec);
  if(!t&&(esTramitePqrs(tid)||(prevEditRec&&typeof esPqrsSecretaria==='function'&&esPqrsSecretaria(prevEditRec)))){
    t=typeof ensureTramPqrsCfg==='function'
      ?ensureTramPqrsCfg((prevEditRec&&prevEditRec._depto)||deptoSave||'guaviare')
      :(typeof PQRS_TRAM_VIRTUAL!=='undefined'?PQRS_TRAM_VIRTUAL:null);
  }
  if(!t){notif('Tipo de trámite no encontrado en la configuración del departamento','err');return;}
  let expId=gv('fld__exp');
  // Panel: si quedó un fld__exp fantasma en #form-area, priorizar el del panel / editId
  if(window._conPanelEditMode&&editId){
    const wrap=document.getElementById('con-side-form-wrap');
    const el=wrap&&wrap.querySelector('#fld__exp');
    const fromPanel=el?String(el.value||'').trim():'';
    expId=fromPanel||String(editId);
  }
  // Solo Información contable (paleta / PQRSD): no hay fld__exp en el formulario.
  if(!expId&&editId)expId=String(editId);
  if(!editId)expId=String(expId||'').trim().toUpperCase();
  if(!expId){notif('Complete N° Expediente','err');return;}
  if(!editId&&window._guardarExpYaTraido!==expId){
    const enMem=(exps||[]).some(function(x){return String(x&&x._exp||'').trim().toUpperCase()===expId;});
    if(!enMem&&typeof traerExpedienteSiFalta==='function'){
      window._guardarExpYaTraido=expId;
      Promise.resolve(traerExpedienteSiFalta(expId)).then(function(){guardarExpCore(stayOnForm);}).catch(function(){guardarExpCore(stayOnForm);});
      return;
    }
  }
  if(window._guardarExpYaTraido===expId)window._guardarExpYaTraido='';
  const fechaCollect=collectFechasEstado();
  if(!fechaCollect._fecha&&(stayOnForm||window._conPanelPqrsContableOnly||contablePaletaPuedeGuardar())){
    const prev=exps.find(x=>x._exp===(editId||expId));
    const vis=document.getElementById('fld__fecha_estado');
    fechaCollect._fecha=(prev&&prev._fecha)||(vis&&vis.value)||hoy();
    const feO=JSON.parse(fechaCollect._fechas_estado||'{}');
    if(!feO.Solicitud)feO.Solicitud=fechaCollect._fecha;
    fechaCollect._fechas_estado=JSON.stringify(feO);
  }
  const fecha=fechaCollect._fecha;
  if(!fecha){notif('Complete la fecha de Solicitud en Control del trámite','err');return;}
  syncExpAsociados();
  const prevRec=exps.find(x=>x._exp===(editId||expId));
  const prevT=prevRec&&prevRec.tasks?prevRec.tasks:[];
  const formTasksPre=typeof getTasksSafe==='function'?getTasksSafe(prevT):[];
  if(typeof taskSincronizarNotificadorTrasCambioResponsables==='function'){
    formTasksPre.forEach(function(ft){
      const p=prevT.find(function(x){return x&&x.id===ft.id;});
      if(!p)return;
      const prevRs=typeof getTaskResponsables==='function'?getTaskResponsables(p):[];
      const newRs=typeof getTaskResponsables==='function'?getTaskResponsables(ft):[];
      taskSincronizarNotificadorTrasCambioResponsables(expId,ft,prevRs,newRs);
    });
  }
  const prevAsoc=prevRec?getExpAsociadosDirectos(prevRec):[];
  if(document.getElementById('fld__usar_exp_asociados')&&document.getElementById('fld__usar_exp_asociados').checked){
    const asoc=expedientesAsociadosData(gv('fld__expedientes_asociados'));
    const bad=validarExpedientesAsociados(asoc,expId,deptoSave);
    if(bad.length){
      const msgExtra=!expAsocDeptoAceptaPqrsEnLista(deptoSave)?' Las PQRSD solo se asocian en expedientes de Guaviare.':'';
      notif('Solo puede asociar expedientes ya registrados en el sistema.'+msgExtra+' No válidos: '+bad.join(', '),'err');
      return;
    }
  }
  const esPqrs=esTramitePqrs(tid);
  const esSanc=esTramiteSancionatorio(tid);
  const esCaso=esPqrs||esSanc;
  const subclasesCfg=(typeof getTramSubclases==='function')?getTramSubclases(t):(Array.isArray(t.subclases)?t.subclases:[]);
  if(!stayOnForm&&responsablePuedeEditarSec('control')&&subclasesCfg.length){
    const sub=gv('fld__subclase');
    if(!String(sub||'').trim()){
      const lbl=(typeof getTramSubclaseLabel==='function')?getTramSubclaseLabel(t):(t.subclaseLabel||'Clase / tipo');
      notif('Seleccione '+lbl,'err');
      return;
    }
  }
  if(!stayOnForm){
    if(responsablePuedeEditarSec('persona')){
      if(!esCaso){
        const tipoPersona=gv('fld__tipo_persona')||'natural';
        if(tipoPersona==='natural'&&!validarEmailCampo('fld__pn_correo','Correo de persona natural'))return;
        if(tipoPersona==='juridica'&&(!validarEmailCampo('fld__pj_rep_correo','Correo del representante legal')||!validarEmailCampo('fld__pj_correo','Correo de la empresa')))return;
        if(document.getElementById('fld__est_com')&&document.getElementById('fld__est_com').checked){
          if(!validarEmailCampo('fld__pn_correo','Correo de persona natural'))return;
          if(document.getElementById('fld__ec_correo')&&String(gv('fld__ec_correo')||'').trim()&&!validarEmailCampo('fld__ec_correo','Correo del establecimiento'))return;
        }
        if(document.getElementById('fld__apoderado')&&document.getElementById('fld__apoderado').checked&&!validarEmailCampo('fld__apo_correo','Correo del apoderado'))return;
      }else if(!(document.getElementById('fld__qd_anonimo')&&document.getElementById('fld__qd_anonimo').checked)&&!validarEmailCampo('fld__qd_correo','Correo del quejoso'))return;
    }
  }
  onContableChange();
  // Unicidad N° factura / N° concepto (igual que N° oficio)
  if(!stayOnForm){
    const expExcl=editId||expId;
    if(typeof syncFacturasExtra==='function')syncFacturasExtra();
    if(typeof syncConceptosSeg==='function')syncConceptosSeg();
    const facsChk=typeof facturasData==='function'?facturasData(gv('fld__facturas_extra')):[];
    const seenFac={};
    for(let i=0;i<facsChk.length;i++){
      const ref=facsChk[i]&&facsChk[i].ref;
      const key=typeof normContableRefNum==='function'?normContableRefNum(ref):String(ref||'').trim().toUpperCase();
      if(!key)continue;
      if(seenFac[key]){
        if(typeof confirmPrecaucion==='function'){
          confirmPrecaucion({title:'N° de factura no válido',message:'El N° de factura «'+String(ref).trim()+'» está repetido en este expediente.',confirmLabel:'Entendido',hideCancel:true,tone:'warn'},function(){});
        }else notif('N° de factura repetido en el expediente','err');
        return;
      }
      seenFac[key]=true;
      if(typeof validarNumeroFacturaDisponible==='function'&&!validarNumeroFacturaDisponible(ref,expExcl,i))return;
    }
    const consChk=typeof conceptosSegData==='function'?conceptosSegData(gv('fld__conceptos_seg')):[];
    const seenCon={};
    for(let i=0;i<consChk.length;i++){
      const con=consChk[i]&&consChk[i].concepto;
      const key=typeof normContableRefNum==='function'?normContableRefNum(con):String(con||'').trim().toUpperCase();
      if(!key)continue;
      if(seenCon[key]){
        if(typeof confirmPrecaucion==='function'){
          confirmPrecaucion({title:'N° de concepto no válido',message:'El N° de concepto «'+String(con).trim()+'» está repetido en este expediente.',confirmLabel:'Entendido',hideCancel:true,tone:'warn'},function(){});
        }else notif('N° de concepto repetido en el expediente','err');
        return;
      }
      seenCon[key]=true;
      if(typeof validarNumeroConceptoDisponible==='function'&&!validarNumeroConceptoDisponible(con,expExcl,i))return;
    }
    const seenReq={};
    for(let i=0;i<consChk.length;i++){
      const req=consChk[i]&&consChk[i].reqNum;
      const key=typeof normContableRefNum==='function'?normContableRefNum(req):String(req||'').trim().toUpperCase();
      if(!key)continue;
      if(seenReq[key]){
        if(typeof confirmPrecaucion==='function'){
          confirmPrecaucion({title:'N° de requerimiento no válido',message:'El N° de requerimiento «'+String(req).trim()+'» está repetido en este expediente.',confirmLabel:'Entendido',hideCancel:true,tone:'warn'},function(){});
        }else notif('N° de requerimiento repetido en el expediente','err');
        return;
      }
      seenReq[key]=true;
      if(typeof validarNumeroRequerimientoDisponible==='function'&&!validarNumeroRequerimientoDisponible(req,expExcl,i))return;
    }
  }
  if(!stayOnForm&&responsablePuedeEditarSec('campos')){
    for(const c of (t.campos||[])){
      if(esSecSolicitante(c.seccion)||esSecInfoTecnica(c.seccion))continue;
      if(c.requerido){const el=document.getElementById('fld_'+c.id);if(!el||!el.value.trim()){notif('Campo requerido: '+c.label,'err');return;}}
    }
  }
  if(!stayOnForm&&responsablePuedeEditarSec('info_tec')&&!validarInfoTecnicaExp(deptoSave))return;
  const camposVals={};
  (t.campos||[]).forEach(c=>{
    if(esSecInfoTecnica(c.seccion))return;
    const el=document.getElementById('fld_'+c.id);
    if(el)camposVals['f_'+c.id]=c.tipo==='checkbox'?el.checked:el.value.trim();
  });
  let data={
    _depto:deptoSave,_tramite:tid,_exp:expId,
    _usar_etapa:false,
    _etapa:'',_estado:gv('fld__estado')||'Solicitud',
    _instructor:'',...fechaCollect,
    _resolucion:gv('fld__resolucion'),
    _fecha_res:document.getElementById('fld__fecha_res')?document.getElementById('fld__fecha_res').value:'',
    _medida_prev:false,_suspendido:false,_sancionatorio:false,_exp_sancionatorio:'',
    _etapa_seg:'',
    _fecha_seg:getFechaEstado({...fechaCollect,_fechas_estado:fechaCollect._fechas_estado},'Seguimiento')||'',
    _obs_seg:'',
    ...collectDetalleNotas(),
    _es_pqrs:!!esPqrs,_es_queja:!!esPqrs,
    _tipo_solicitud:esPqrs?gv('fld__tipo_solicitud'):'',
    // Conducta/caso: ya no hay campo en interesado; usar Infracción (_subclase) del control del trámite
    _tipo_sancionatorio:esSanc?(gv('fld__subclase')||gv('fld__tipo_sancionatorio')||''):'',
    _subclase:gv('fld__subclase')||'',
    _usar_exp_asociados:document.getElementById('fld__usar_exp_asociados')?document.getElementById('fld__usar_exp_asociados').checked:false,
    _expedientes_asociados:gv('fld__expedientes_asociados')||'[]',
    _qd_anonimo:document.getElementById('fld__qd_anonimo')?document.getElementById('fld__qd_anonimo').checked:false,
    _qd_nombre:gv('fld__qd_nombre'),_qd_identificacion:(typeof formatIdentDisplay==='function'?formatIdentDisplay(gv('fld__qd_identificacion')):gv('fld__qd_identificacion')),_qd_correo:gv('fld__qd_correo'),_qd_telefono:gv('fld__qd_telefono'),...getDir('qd'),
    _pi_tipo_persona:gv('fld__pi_tipo_persona')||'natural',
    _pi_nombre:gv('fld__pi_nombre'),_pi_identificacion:(typeof formatIdentDisplay==='function'?formatIdentDisplay(gv('fld__pi_identificacion')):gv('fld__pi_identificacion')),_pi_correo:gv('fld__pi_correo'),_pi_telefono:gv('fld__pi_telefono'),...getDir('pi'),
    _pi_rep_nombre:gv('fld__pi_rep_nombre'),_pi_rep_identificacion:(typeof formatIdentDisplay==='function'?formatIdentDisplay(gv('fld__pi_rep_identificacion')):gv('fld__pi_rep_identificacion')),_pi_rep_correo:gv('fld__pi_rep_correo'),_pi_rep_telefono:gv('fld__pi_rep_telefono'),
    _pi_empresa:gv('fld__pi_empresa'),_pi_nit:(typeof formatNitDisplay==='function'?formatNitDisplay(gv('fld__pi_nit')):gv('fld__pi_nit')),_pi_correo_emp:gv('fld__pi_correo_emp'),_pi_telefono_emp:gv('fld__pi_telefono_emp'),...getDir('pi_emp'),
    _tipo_persona:gv('fld__tipo_persona')||'natural',
    _pn_nombre:gv('fld__pn_nombre'),_pn_identificacion:(typeof formatIdentDisplay==='function'?formatIdentDisplay(gv('fld__pn_identificacion')):gv('fld__pn_identificacion')),_pn_correo:gv('fld__pn_correo'),_pn_telefono:gv('fld__pn_telefono'),
    ...getDir('pn'),
    _est_com:document.getElementById('fld__est_com')?document.getElementById('fld__est_com').checked:false,
    _ec_nombre:gv('fld__ec_nombre'),_ec_telefono:gv('fld__ec_telefono'),_ec_correo:gv('fld__ec_correo'),...getDir('ec'),
    _pj_rep_nombre:gv('fld__pj_rep_nombre'),_pj_rep_identificacion:(typeof formatIdentDisplay==='function'?formatIdentDisplay(gv('fld__pj_rep_identificacion')):gv('fld__pj_rep_identificacion')),_pj_rep_correo:gv('fld__pj_rep_correo'),_pj_rep_telefono:gv('fld__pj_rep_telefono'),
    _pj_empresa:gv('fld__pj_empresa'),_pj_nit:(typeof formatNitDisplay==='function'?formatNitDisplay(gv('fld__pj_nit')):gv('fld__pj_nit')),_pj_correo:gv('fld__pj_correo'),_pj_telefono:gv('fld__pj_telefono'),...getDir('pj'),
    _apoderado:document.getElementById('fld__apoderado')?document.getElementById('fld__apoderado').checked:false,
    _apo_nombre:gv('fld__apo_nombre'),_apo_identificacion:(typeof formatIdentDisplay==='function'?formatIdentDisplay(gv('fld__apo_identificacion')):gv('fld__apo_identificacion')),_apo_correo:gv('fld__apo_correo'),_apo_telefono:gv('fld__apo_telefono'),...getDir('apo'),
    _autorizado:document.getElementById('fld__autorizado')?document.getElementById('fld__autorizado').checked:false,
    _aut_nombre:gv('fld__aut_nombre'),_aut_identificacion:(typeof formatIdentDisplay==='function'?formatIdentDisplay(gv('fld__aut_identificacion')):gv('fld__aut_identificacion')),_aut_correo:gv('fld__aut_correo'),_aut_telefono:gv('fld__aut_telefono'),...getDir('aut'),
    _medio_notificacion:gv('fld__medio_notificacion')||'',
    tasks:mergeTasksForSave(formTasksPre,prevT),    ...collectContable(),...collectActosAdmin(),...collectConceptosSeg(),...collectInfoTecnicaExp(),...camposVals
  };
  if(document.getElementById('infractores-list')&&typeof collectPresuntosInfractores==='function'){
    let infrEarly=collectPresuntosInfractores();
    if(!esTramiteSancionatorio(data._tramite))infrEarly=infrEarly.slice(0,1);
    data._presuntos_infractores=JSON.stringify(infrEarly||[]);
    const f0=(infrEarly&&infrEarly[0])||{};
    if(f0._pi_tipo_persona){
      data._pi_tipo_persona=f0._pi_tipo_persona||'natural';
      ['_pi_nombre','_pi_identificacion','_pi_correo','_pi_telefono','_pi_rep_nombre','_pi_rep_identificacion','_pi_rep_correo','_pi_rep_telefono','_pi_empresa','_pi_nit','_pi_correo_emp','_pi_telefono_emp'].forEach(function(k){data[k]=f0[k]||'';});
      ['dep','mun','vereda','predio','barrio','direccion'].forEach(function(k){
        data['_pi_'+k]=f0['_pi_'+k]||'';
        data['_pi_emp_'+k]=f0['_pi_emp_'+k]||'';
      });
    }
  }
  if(stayOnForm){
    const prevRec=exps.find(x=>x._exp===(editId||expId));
    if(prevRec){
      data._depto=prevRec._depto||deptoSave;
    }
  }
  const actosArr=actosAdminData(data._actos_admin);
  const conceptosArr=conceptosSegData(data._conceptos_seg);
  if(!stayOnForm&&responsablePuedeEditarSec('seguimiento')){
    for(const c of conceptosArr){
      if(c.reqCumplido&&!c.reqFechaCump){notif('Indique la fecha de cumplimiento del requerimiento','err');return;}
    }
  }
  Object.assign(data,mergeExpedienteFlags(actosArr,conceptosArr));
  if(!stayOnForm)applyAutoEstadoFromActos(data,actosArr);
  syncFechasEstadoConEstado(data);
  if(!stayOnForm){
    if(esModoCasoEspecial(data)){
    data._tipo_persona='natural';
    data._pn_nombre='';data._pn_identificacion='';data._pn_correo='';data._pn_telefono='';limpiarDirData(data,'pn');
    data._est_com=false;data._ec_nombre='';data._ec_telefono='';data._ec_correo='';limpiarDirData(data,'ec');
    data._pj_rep_nombre='';data._pj_rep_identificacion='';data._pj_rep_correo='';data._pj_rep_telefono='';
    data._pj_empresa='';data._pj_nit='';data._pj_correo='';data._pj_telefono='';limpiarDirData(data,'pj');
    if(!data._apoderado){data._apo_nombre='';data._apo_identificacion='';data._apo_correo='';data._apo_telefono='';limpiarDirData(data,'apo');}
    if(!data._autorizado){data._aut_nombre='';data._aut_identificacion='';data._aut_correo='';data._aut_telefono='';limpiarDirData(data,'aut');}
    if(data._qd_anonimo){
      data._qd_nombre='';data._qd_identificacion='';data._qd_correo='';data._qd_telefono='';limpiarDirData(data,'qd');
    }
    let infrArr=(typeof collectPresuntosInfractores==='function')?collectPresuntosInfractores():[];
    if(!esTramiteSancionatorio(data._tramite))infrArr=infrArr.slice(0,1);
    infrArr=(infrArr||[]).map(function(row){
      row=Object.assign({},row);
      if(row._pi_tipo_persona==='juridica'){
        row._pi_nombre='';row._pi_identificacion='';row._pi_correo='';row._pi_telefono='';
        ['dep','mun','vereda','predio','barrio','direccion'].forEach(function(k){row['_pi_'+k]='';});
      }else{
        row._pi_rep_nombre='';row._pi_rep_identificacion='';row._pi_rep_correo='';row._pi_rep_telefono='';
        row._pi_empresa='';row._pi_nit='';row._pi_correo_emp='';row._pi_telefono_emp='';
        ['dep','mun','vereda','predio','barrio','direccion'].forEach(function(k){row['_pi_emp_'+k]='';});
      }
      return row;
    });
    if(!infrArr.length)infrArr=[{_pi_tipo_persona:'natural'}];
    data._presuntos_infractores=JSON.stringify(infrArr);
    const first=infrArr[0]||{};
    data._pi_tipo_persona=first._pi_tipo_persona||'natural';
    data._pi_nombre=first._pi_nombre||'';data._pi_identificacion=first._pi_identificacion||'';
    data._pi_correo=first._pi_correo||'';data._pi_telefono=first._pi_telefono||'';
    data._pi_rep_nombre=first._pi_rep_nombre||'';data._pi_rep_identificacion=first._pi_rep_identificacion||'';
    data._pi_rep_correo=first._pi_rep_correo||'';data._pi_rep_telefono=first._pi_rep_telefono||'';
    data._pi_empresa=first._pi_empresa||'';data._pi_nit=first._pi_nit||'';
    data._pi_correo_emp=first._pi_correo_emp||'';data._pi_telefono_emp=first._pi_telefono_emp||'';
    ['dep','mun','vereda','predio','barrio','direccion'].forEach(function(k){
      data['_pi_'+k]=first['_pi_'+k]||'';
      data['_pi_emp_'+k]=first['_pi_emp_'+k]||'';
    });
  }else{
    data._qd_anonimo=false;data._qd_nombre='';data._qd_identificacion='';data._qd_correo='';data._qd_telefono='';limpiarDirData(data,'qd');
    data._pi_tipo_persona='natural';data._pi_nombre='';data._pi_identificacion='';data._pi_correo='';data._pi_telefono='';limpiarDirData(data,'pi');
    data._pi_rep_nombre='';data._pi_rep_identificacion='';data._pi_rep_correo='';data._pi_rep_telefono='';
    data._pi_empresa='';data._pi_nit='';data._pi_correo_emp='';data._pi_telefono_emp='';limpiarDirData(data,'pi_emp');
    data._presuntos_infractores='[]';
    if(data._tipo_persona==='juridica'){
      data._pn_nombre='';data._pn_identificacion='';data._pn_correo='';data._pn_telefono='';limpiarDirData(data,'pn');
      data._est_com=false;data._ec_nombre='';data._ec_telefono='';data._ec_correo='';limpiarDirData(data,'ec');
    }else{
      data._pj_rep_nombre='';data._pj_rep_identificacion='';data._pj_rep_correo='';data._pj_rep_telefono='';
      data._pj_empresa='';data._pj_nit='';data._pj_correo='';data._pj_telefono='';limpiarDirData(data,'pj');
    }
    if(!data._apoderado){data._apo_nombre='';data._apo_identificacion='';data._apo_correo='';data._apo_telefono='';limpiarDirData(data,'apo');}
    if(!data._autorizado){data._aut_nombre='';data._aut_identificacion='';data._aut_correo='';data._aut_telefono='';limpiarDirData(data,'aut');}
    if(!esTramitePqrs(data._tramite))data._tipo_solicitud='';
    if(!esTramiteSancionatorio(data._tramite))data._tipo_sancionatorio='';
    }
  }
  // Limpiar subclase si el trámite ya no tiene opciones configuradas
  {
    const tramLive=typeof getTram==='function'?getTram(data._tramite,data):t;
    const subs=(typeof getTramSubclases==='function')?getTramSubclases(tramLive):(tramLive&&Array.isArray(tramLive.subclases)?tramLive.subclases:[]);
    if(!subs.length)data._subclase='';
    else if(data._subclase&&!subs.some(function(s){return String(s)===String(data._subclase);})){
      // conserva valor legacy aunque se haya renombrado la lista
    }
  }
  if(!data._sancionatorio)data._exp_sancionatorio='';
  let idx=editId?exps.findIndex(e=>e._exp===editId):-1;
  if(idx<0)idx=exps.findIndex(e=>e._exp===expId);
  const prevEnPapelera=idx>=0&&typeof expEstaEnPapelera==='function'&&expEstaEnPapelera(exps[idx]);
  if(prevEnPapelera&&!editId)idx=-1;
  if((esModoResponsable()||(typeof esModoContratista==='function'&&esModoContratista()))&&responsableActivo){
    const secs=getRegSeccionesResponsableActivo();
    if(idx<0&&!(secs&&secs.includes('control'))){
      notif('No tiene permiso para crear nuevos expedientes','err');
      return;
    }
    if(idx>=0){
      data=mergeExpDataPorSecciones(data,exps[idx]||{},secs);
    }
  }
  const prevExpId=idx>=0?String((exps[idx]&&exps[idx]._exp)||'').trim():'';
  const numeroCambio=!!(prevExpId&&String(expId||'').trim()!==prevExpId);
  if(idx>=0){
    const prev=exps[idx]||{};
    const dup=expNumeroDuplicado(expId,{excludeExp:prev._exp});
    if(dup){alertRegistroDuplicado(expId,'expediente',dup);return;}
    data._depto=prev._depto||deptoSave;
    if(Array.isArray(prev._docs_tramite))data._docs_tramite=prev._docs_tramite;
    if(prev._pqrs_informativa)data._pqrs_informativa=prev._pqrs_informativa;
    if(prev._pqrs_matriz_fila)data._pqrs_matriz_fila=prev._pqrs_matriz_fila;
    if(prev._pqrs_matriz_hoja)data._pqrs_matriz_hoja=prev._pqrs_matriz_hoja;
    // Conservar metadatos de alta por responsable
    if(prev._alta_por_responsable)data._alta_por_responsable=prev._alta_por_responsable;
    if(prev._alta_por)data._alta_por=prev._alta_por;
    if(prev._alta_fecha)data._alta_fecha=prev._alta_fecha;
    if(prev._pendiente_revision_alta!==undefined)data._pendiente_revision_alta=prev._pendiente_revision_alta;
    if(prev._alta_revisada_en)data._alta_revisada_en=prev._alta_revisada_en;
    if(prev._alta_revisada_por)data._alta_revisada_por=prev._alta_revisada_por;
    if(prev._biblioteca_repo_ids!=null)data._biblioteca_repo_ids=prev._biblioteca_repo_ids;
    const prevEstado=prev._estado||'';
    if(window._conPanelPqrsContableOnly){
      aplicarContableSobreExpediente(prev,data);
      exps[idx]=prev;
      editId=prev._exp||expId;
      logAudit('Actualizó información contable de PQRSD ['+(prev._exp||expId)+']','pqrsd',prev._exp||expId);
    }else{
    exps[idx]={...data,historial:rebuildHistorial(data,prev.historial)};
    editId=expId;
    if(numeroCambio){
      migrarReferenciasNumeroExpediente(prevExpId,expId);
      if(window._conPanelActive===prevExpId)window._conPanelActive=expId;
      logAudit('Corrigió N° de expediente '+prevExpId+' → '+expId,'expedientes',expId);
    }
    const esPqrsExp=esPqrsSecretaria(data)||esTramitePqrs(data._tramite);
    if(esPqrsExp)logAudit('Editó PQRSD ['+expId+']','pqrsd',expId);
    else logAudit('Editó expediente ['+expId+']','expedientes',expId);
    if(prevEstado&&data._estado&&prevEstado!==data._estado){
      logAudit('Cambió estado de '+prevEstado+' a '+data._estado+' en ['+expId+']','expedientes',expId);
    }
    }
  }else{
    const dup=expNumeroDuplicado(expId);
    if(dup){alertRegistroDuplicado(expId,'expediente',dup);return;}
    const prevPap=(exps||[]).find(function(x){return String(x&&x._exp||'').trim()===String(expId||'').trim();});
    const altaSobrePapelera=!!(prevPap&&typeof expEstaEnPapelera==='function'&&expEstaEnPapelera(prevPap));
    if(altaSobrePapelera){
      if(typeof papeleraReactivarParaAlta==='function')papeleraReactivarParaAlta(data,prevPap);
      else{data._eliminado=false;data._eliminado_en='';data._eliminado_por='';data._eliminado_motivo='';}
      const ixP=exps.findIndex(function(x){return String(x&&x._exp||'').trim()===String(expId||'').trim();});
      const rec={...data,historial:rebuildHistorial(data,prevPap.historial||[])};
      if(ixP>=0)exps[ixP]=rec;else exps.push(rec);
    }else{
      exps.push({...data,historial:rebuildHistorial(data,[])});
    }
    editId=expId;
    const esPqrsExp=esPqrsSecretaria(data)||esTramitePqrs(data._tramite);
    if(esPqrsExp)logAudit('Creó PQRSD ['+expId+']','pqrsd',expId);
    else logAudit(altaSobrePapelera?('Creó de nuevo expediente ['+expId+']'):('Creó expediente ['+expId+']'),'expedientes',expId);
  }
  if(!window._conPanelPqrsContableOnly){
    upsertPersonaCatalog(data);
    const nuevosAsoc=data._usar_exp_asociados?expedientesAsociadosData(data._expedientes_asociados):[];
    aplicarAsociadosBidireccional(expId,nuevosAsoc,prevAsoc);
  }
  if(window._conPanelActive===expId||editId===expId){
    liberarExpLock(expId);
    detenerRenovacionExpLock();
  }
  const savedExp=exps.find(x=>String(x._exp||'').trim()===String(expId||'').trim());
  if(savedExp&&typeof maybeClearPendienteRevisionAltaOnSave==='function'){
    if(maybeClearPendienteRevisionAltaOnSave(savedExp)){
      // flags already set on object in exps array
    }
  }
  try{
    _saveLSLocal();
    checkLocalStorageCapacityAfterSave();
  }catch(e){
    if(isQuotaExceededError(e)){
      showStorageFullBanner();
      console.error('QuotaExceededError: almacenamiento local lleno; los datos NO se guardaron.',e);
    }else{
      console.error('Error al guardar en localStorage:',e);
    }
    return;
  }
  if(savedExp){
    updateSyncIndicator('syncing');
    Promise.all([
      saveExpedienteDoc(deptoActivo,savedExp),
      saveGlobalFirestore()
    ]).then(function(results){
      const ok=results.every(r=>r!==false);
      updateSyncIndicator(ok?'synced':'error');
      if(ok&&numeroCambio&&typeof deleteExpedienteDoc==='function'){
        deleteExpedienteDoc(savedExp._depto||deptoActivo,{_exp:prevExpId,_depto:savedExp._depto}).then(function(){
          if(typeof purgeExpFromLocalStorageCache==='function')purgeExpFromLocalStorageCache(prevExpId);
          if(typeof removeExpLocalBackup==='function')removeExpLocalBackup(prevExpId);
        });
      }
    }).catch(function(){
      updateSyncIndicator('error');
    });
  }
  renderTabla();
  if(document.getElementById('pg-con').classList.contains('on'))renderConsulta();
  if(document.getElementById('pg-cons').classList.contains('on'))renderConsolidado();
  if(stayOnForm){
    const openSecs=captureFormSectionState();
    notif('Cambios guardados exitosamente','ok');
    if(window._conPanelEditMode&&document.getElementById('con-side-panel')&&document.getElementById('con-side-panel').classList.contains('on')){
      renderConSidePanel();
      if(document.getElementById('pg-act')&&document.getElementById('pg-act').classList.contains('on'))renderActividades();
    }else{
      syncFormularioTrasGuardar(tid,expId,openSecs);
    }
    renderBandejaDepto();
  }else{
    limpiarForm();
    notif('Expediente guardado','ok');
  }
}
function nuevoExp(){
  if(esSoloLectura()){notif('En este modo solo puede consultar','err');return;}
  if(typeof puedeCrearExpedienteRegistro==='function'?!puedeCrearExpedienteRegistro():(esModoResponsable()&&!responsablePuedeEditarSec('control'))){
    notif('No tiene permiso para crear nuevos expedientes','err');
    return;
  }
  limpiarForm();showTab('reg');window.scrollTo(0,0);
}
function limpiarForm(){
  editId=null;
  const el=document.getElementById('r_tramite');if(el)el.value='';
  document.getElementById('form-area').innerHTML='<div style="text-align:center;padding:2rem;color:var(--tx3);background:var(--sf);border:1px dashed var(--bd);border-radius:var(--rl)">Seleccione un tipo de trámite</div>';
  tkSeq=0;
}
function editarExp(expId){
  expId=String(expId||'').trim();
  if(!expId){notif('Indique el número de expediente','err');return;}
  if(abrirPqrsBasicoSiAplica(expId))return;
  if(esSoloLectura()){
    if(esModoResponsable()&&responsableActivo&&!responsablePuedeVerRegistro())verCon(expId);
    else if(esModoResponsable())notif('Seleccione su nombre y verifique que tenga secciones habilitadas en Configuración','err');
    else notif('En este modo no puede editar expedientes','err');
    return;
  }
  const e=exps.find(x=>String(x._exp||'').trim()===expId);
  if(!e){notif('Expediente «'+expId+'» no encontrado','err');return;}
  window._conPanelPqrsNcaEdit=!!(e&&esPqrsSecretaria(e)&&esOficinaPqrsNca()&&!esVistaActividadesDepto());
  abrirConsultaExpPanel(expId,{allowSingle:true,edit:true});
}
/** ✏️ desde Actividades: misma ventana que Registro (encargado o responsable con secciones editables). */
function editarExpDesdeAct(expId,taskId){
  const esResp=typeof esModoResponsable==='function'&&esModoResponsable()
    ||(typeof esModoContratista==='function'&&esModoContratista());
  if(esResp){
    if(typeof puedeEditarExpPanel!=='function'||!puedeEditarExpPanel()){
      notif('No tiene permiso para editar en Registro. Verifique secciones habilitadas en Configuración','err');
      return;
    }
  }else if(typeof puedeGestionarActividadesDepto==='function'&&!puedeGestionarActividadesDepto()
    &&(typeof puedeEditarExpPanel!=='function'||!puedeEditarExpPanel())){
    notif('No tiene permiso para editar','err');
    return;
  }
  if(typeof taskModalIsReviewOpen==='function'&&taskModalIsReviewOpen()&&typeof reviewPanelPrepOpen==='function')reviewPanelPrepOpen();
  window._conPanelTaskId=String(taskId||'').trim()||null;
  window._conPanelOpenArchivos=false;
  editarExp(expId);
  if(typeof taskModalIsReviewOpen==='function'&&taskModalIsReviewOpen()&&typeof reviewPanelElevateConSide==='function')
    setTimeout(reviewPanelElevateConSide,80);
}
function eliminarExp(expId){
  const e=exps.find(x=>x._exp===expId);
  if(e&&esPqrsSecretaria(e)&&!esSecretaria()&&!esAdministrador()){notif('Solo Secretaría o el administrador pueden eliminar PQRSD','err');return;}
  if(esUsuarioContratista()){notif('No puede eliminar expedientes','err');return;}
  if(esSoloLectura()){notif('En este modo no puede eliminar expedientes','err');return;}
  confirmPrecaucion({
    title:'⚠️ Eliminar expediente → papelera',
    message:'El expediente pasará a la papelera por hasta 90 días (Configuración → Papelera). Se renombrarán documentos en Drive; puede restaurarlo después. Indique el motivo:',
    detail:expId+(e?' · '+getNom(e):''),
    prompt:'Motivo de anulación (obligatorio)',
    promptPlaceholder:'Ej. Duplicado, radicado erróneo, anulado…',
    confirmLabel:'Mover a papelera',
    tone:'delete'
  },async function(motivo){
    motivo=String(motivo||'').trim();
    if(!motivo){notif('Indique el motivo de anulación','err');return;}
    if(typeof softDeleteExpediente==='function'){
      const r=await softDeleteExpediente(expId,motivo);
      if(!r||!r.ok){
        if(r&&r.err==='pqrs')notif('Solo Secretaría o el administrador pueden eliminar PQRSD','err');
        else notif('No se pudo mover el expediente a la papelera','err');
        return;
      }
    }else{
      const expRef=e||{_exp:expId,_depto:(e&&e._depto)||'guaviare'};
      const res=await persistExpedienteDelete(expRef);
      if(!res||!res.ok){notif('No se pudo eliminar en Firebase.','err');return;}
      exps=exps.filter(x=>String(x._exp||'').trim()!==String(expId||'').trim());
      if(e&&esPqrsSecretaria(e))logAudit('Eliminó PQRSD ['+expId+']','pqrsd',expId);
      else logAudit('Eliminó expediente ['+expId+']','expedientes',expId);
    }
    if(editId===expId){editId=null;showTab('reg');}
    renderTabla();
    if(typeof renderActividades==='function')renderActividades();
    notif('Expediente movido a la papelera','ok');
  });
}
function verCon(expId){
  const id=String(expId||'').trim();
  if(abrirPqrsBasicoSiAplica(id))return;
  const e=exps.find(x=>String(x._exp||'').trim()===id);
  if(!e){notif('Expediente «'+id+'» no encontrado','err');showTab('con');return;}
  if(e._depto&&deptoActivo!=='jurisdiccional'&&deptoActivo!=='responsables'&&e._depto!==deptoActivo)cambiarDeptoActivo(e._depto);
  document.getElementById('q-txt').value=id;
  ['q-est','q-tram','q-inst','q-fl','q-act'].forEach(sid=>{const el=document.getElementById(sid);if(el)el.value='';});
  showTab('con');
}

// ================================================================