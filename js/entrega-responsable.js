// =============================================================================
// entrega-responsable.js — Entrega / auto-asignación de actividad por responsable
// Grupo A: convive con la asignación del encargado. Si el responsable inicia,
// la actividad queda en el expediente (Registro/Consulta) y en Por verificar.
// =============================================================================

function puedeEntregarComoResponsable(){
  if(typeof esJurisdiccional==='function'&&esJurisdiccional())return false;
  const modoResp=typeof esModoResponsable==='function'&&esModoResponsable();
  const modoCont=typeof esModoContratista==='function'&&esModoContratista();
  if(!modoResp&&!modoCont)return false;
  // Sesión Google vinculada: fijar nombre si aún no está en responsableActivo
  if(!String(responsableActivo||'').trim()
    &&typeof esResponsableIdentidadFija==='function'&&esResponsableIdentidadFija()
    &&typeof fijarResponsableSesion==='function'){
    fijarResponsableSesion();
  }
  return !!String(responsableActivo||'').trim();
}
/** @deprecated Ya no restringe actividades: el contable ve lo mismo que otros responsables.
 *  La UI especial de Cobro persuasivo solo aparece al elegir esa actividad. */
function entregaRespSoloCobroPersuasivo(){
  return false;
}

function buscarExpedientesEntregaResp(q,lim){
  const ql=String(q||'').trim().toLowerCase();
  if(ql.length<1)return[];
  const depto=typeof getDeptoOperativo==='function'?getDeptoOperativo():deptoActivo;
  const out=[];
  (exps||[]).forEach(function(e){
    if(!e||!e._exp)return;
    if(typeof expEstaEnPapelera==='function'&&expEstaEnPapelera(e))return;
    const esPqrs=(typeof esPqrsSecretaria==='function'&&esPqrsSecretaria(e))
      ||(typeof esTramitePqrs==='function'&&esTramitePqrs(e._tramite));
    const ed=String(e._depto||'').trim();
    const ofi=String(e._pqrs_oficina||'').trim();
    if(!esPqrs){
      if(ed&&depto&&ed!==depto&&ed!=='guaviare')return;
    }
    const num=String(e._exp||'').trim();
    const nom=(typeof getNom==='function'?getNom(e):'').toLowerCase();
    const tramObj=typeof getTram==='function'?getTram(e._tramite,e):null;
    const tram=(tramObj&&tramObj.nombre?tramObj.nombre:'').toLowerCase();
    const ofiLbl=ofi?(typeof labelOficina==='function'?labelOficina(ofi):ofi).toLowerCase():'';
    if(!num.toLowerCase().includes(ql)&&!nom.includes(ql)&&!tram.includes(ql)&&!ofiLbl.includes(ql))return;
    out.push(e);
  });
  return out.slice(0,lim||12);
}
window.buscarExpedientesEntregaResp=buscarExpedientesEntregaResp;

function filtrarExpEntregaRespSug(inp){
  const portal=document.getElementById('entrega-resp-exp-sug');
  if(!portal||!inp)return;
  const q=String(inp.value||'').trim();
  const list=buscarExpedientesEntregaResp(q,12);
  const ql=q.toLowerCase();
  const exact=q&&typeof getExpById==='function'?getExpById(q):null;
  const exactVivo=!!(exact&&!(typeof expEstaEnPapelera==='function'&&expEstaEnPapelera(exact)));
  const hasExact=exactVivo||list.some(function(e){return String(e._exp||'').trim().toLowerCase()===ql;});
  let html=list.map(function(e){
    const tram=typeof getTram==='function'?getTram(e._tramite,e):null;
    const tramNom=tram?tram.nombre:'Trámite';
    const nom=typeof getNom==='function'?getNom(e):'';
    const esPqrs=(typeof esPqrsSecretaria==='function'&&esPqrsSecretaria(e))
      ||(typeof esTramitePqrs==='function'&&esTramitePqrs(e._tramite));
    const tag=esPqrs?'<span style="color:#6d3fa8;font-weight:600">PQRSD</span> · ':'<span style="color:var(--bl)">Trámite</span> · ';
    return '<button type="button" class="entrega-resp-sug-btn" onmousedown="event.preventDefault();pickExpEntregaResp(\''+
      String(e._exp||'').replace(/\\/g,'\\\\').replace(/'/g,"\\'")+'\')">'+
      tag+'<strong>'+escAttr(e._exp)+'</strong> · '+escAttr(tramNom)+' · '+escAttr(nom)+'</button>';
  }).join('');
  // Si digitan un N° que no está en la base → crear expediente o PQRSD (periodo de transición)
  if(q.length>=2&&!hasExact){
    const qEsc=String(q).replace(/\\/g,'\\\\').replace(/'/g,"\\'");
    html+='<button type="button" class="entrega-resp-sug-btn entrega-resp-sug-crear" onmousedown="event.preventDefault();pickCrearExpEntregaResp(\''+qEsc+'\')">'+
      '<span style="color:var(--gn);font-weight:600">✚ Crear expediente (1ª entrega)</span> · <strong>'+escAttr(q)+'</strong>'+
      '<div style="font-size:11px;color:var(--tx3);margin-top:2px;font-weight:400">No está en la base — complete datos de alta del trámite</div></button>';
    html+='<button type="button" class="entrega-resp-sug-btn entrega-resp-sug-crear-pqrs" onmousedown="event.preventDefault();pickCrearPqrsEntregaResp(\''+qEsc+'\')">'+
      '<span style="color:#6d3fa8;font-weight:600">✚ Crear PQRSD (1ª entrega)</span> · <strong>'+escAttr(q)+'</strong>'+
      '<div style="font-size:11px;color:var(--tx3);margin-top:2px;font-weight:400">Ya radicada fuera de la app — complete el formulario como Secretaría</div></button>';
  }
  if(!html){
    portal.style.display='none';
    portal.innerHTML='';
    return;
  }
  portal.innerHTML=html;
  portal.style.display='block';
}

function setEntregaRespModoNuevo(on,tipo){
  window._entregaRespCrearNuevo=!!on;
  window._entregaRespCrearTipo=on?(tipo==='pqrs'?'pqrs':'exp'):'';
  const el=document.getElementById('entrega-resp-modo-nuevo');
  if(el)el.checked=!!on;
  const elP=document.getElementById('entrega-resp-modo-pqrs');
  if(elP)elP.checked=!!(on&&tipo==='pqrs');
}
function isEntregaRespModoNuevo(){
  return !!window._entregaRespCrearNuevo||!!((document.getElementById('entrega-resp-modo-nuevo')||{}).checked);
}
function isEntregaRespModoPqrsNuevo(){
  if(!isEntregaRespModoNuevo())return false;
  return window._entregaRespCrearTipo==='pqrs'||!!((document.getElementById('entrega-resp-modo-pqrs')||{}).checked);
}
function onEntregaRespModoRadioChange(){
  // Si supera criterios solo se avisa: puede guardar borrador; el bloqueo aplica al Entregar
  if(entregaRespEsInforme())informeCriteriosPermiteEntregar();
  const libre=!!((document.getElementById('entrega-resp-modo-libre')||{}).checked);
  setEntregaRespModoNuevo(false);
  if(!libre){
    const hint=document.getElementById('entrega-resp-exp-hint');
    if(hint&&!String((document.getElementById('entrega-resp-exp')||{}).value||'').trim())
      hint.textContent='Si el número no existe, elija crear expediente o PQRSD en la lista.';
  }
  syncEntregaRespModoUi();
}
function onEntregaRespExpInput(inp){
  if(isEntregaRespModoNuevo()){
    setEntregaRespModoNuevo(false);
    const boxNuevo=document.getElementById('entrega-resp-alta-box');
    if(boxNuevo)boxNuevo.style.display='none';
    const boxPqrs=document.getElementById('entrega-resp-alta-pqrs-box');
    if(boxPqrs)boxPqrs.style.display='none';
    const hint=document.getElementById('entrega-resp-exp-hint');
    if(hint)hint.textContent='Si el número no existe, elija crear expediente o PQRSD en la lista.';
  }
  filtrarExpEntregaRespSug(inp);
  clearTimeout(window._entregaRespExpT);
  window._entregaRespExpT=setTimeout(function(){
    const q=String((inp&&inp.value)||'').trim();
    const parece=typeof consultaPareceNumeroDoc==='function'?consultaPareceNumeroDoc(q):false;
    if(!parece||typeof traerExpedienteSiFalta!=='function')return;
    Promise.resolve(traerExpedienteSiFalta(q)).then(function(){
      if(String((inp&&inp.value)||'').trim()!==q)return;
      filtrarExpEntregaRespSug(inp);
    }).catch(function(){});
  },280);
}
window.onEntregaRespModoRadioChange=onEntregaRespModoRadioChange;
window.onEntregaRespExpInput=onEntregaRespExpInput;
window.setEntregaRespModoNuevo=setEntregaRespModoNuevo;
window.isEntregaRespModoPqrsNuevo=isEntregaRespModoPqrsNuevo;

function pickExpEntregaResp(expNum){
  const inp=document.getElementById('entrega-resp-exp');
  if(inp)inp.value=expNum;
  const portal=document.getElementById('entrega-resp-exp-sug');
  if(portal){portal.style.display='none';portal.innerHTML='';}
  const e=typeof getExpById==='function'?getExpById(expNum):null;
  const modoExist=document.getElementById('entrega-resp-modo-existente');
  const modoLibre=document.getElementById('entrega-resp-modo-libre');
  if(modoLibre)modoLibre.checked=false;
  if(modoExist)modoExist.checked=true;
  setEntregaRespModoNuevo(false);
  syncEntregaRespModoUi();
  const hint=document.getElementById('entrega-resp-exp-hint');
  if(hint){
    if(e){
      const tram=typeof getTram==='function'?getTram(e._tramite,e):null;
      const esPqrs=(typeof esPqrsSecretaria==='function'&&esPqrsSecretaria(e))
        ||(typeof esTramitePqrs==='function'&&esTramitePqrs(e._tramite));
      hint.innerHTML='Seleccionado: <strong>'+escAttr(e._exp)+'</strong> · '+
        (esPqrs?'<span style="color:#6d3fa8">PQRSD</span>':'Trámite')+' · '+
        escAttr(tram?tram.nombre:'')+' · '+escAttr(typeof getNom==='function'?getNom(e):'')+
        ' · '+escAttr(e._estado||'')+
        (esPqrs?'<br><span style="color:var(--tx3)">Los archivos irán a la carpeta PQRSD institucional (no a Expedientes).</span>':'');
    }else hint.textContent='';
  }
  syncEntregaRespPqrsUi();
  if(typeof entregaRespRetryFileUpload==='function')entregaRespRetryFileUpload();
}

/** Al no existir el N° en la base: activa el formulario de 1ª entrega con ese número. */
function pickCrearExpEntregaResp(expNum){
  expNum=String(expNum||'').trim();
  const inp=document.getElementById('entrega-resp-exp');
  if(inp)inp.value=expNum;
  const portal=document.getElementById('entrega-resp-exp-sug');
  if(portal){portal.style.display='none';portal.innerHTML='';}
  const modoLibre=document.getElementById('entrega-resp-modo-libre');
  const modoExist=document.getElementById('entrega-resp-modo-existente');
  if(modoLibre)modoLibre.checked=false;
  if(modoExist)modoExist.checked=true;
  setEntregaRespModoNuevo(true,'exp');
  const expNuevo=document.getElementById('entrega-resp-exp-nuevo');
  if(expNuevo)expNuevo.value=expNum;
  syncEntregaRespModoUi();
  const hint=document.getElementById('entrega-resp-exp-hint');
  if(hint)hint.textContent='';
  syncEntregaRespAltaFormPorTramite();
  syncEntregaRespInteresadoUi();
  setTimeout(function(){
    const sel=document.getElementById('entrega-resp-tramite');
    if(sel)sel.focus();
  },60);
}
window.pickCrearExpEntregaResp=pickCrearExpEntregaResp;

/** Alta PQRSD en 1ª entrega (transición: ya radicada fuera de la app). */
function pickCrearPqrsEntregaResp(expNum){
  expNum=String(expNum||'').trim();
  const inp=document.getElementById('entrega-resp-exp');
  if(inp)inp.value=expNum;
  const portal=document.getElementById('entrega-resp-exp-sug');
  if(portal){portal.style.display='none';portal.innerHTML='';}
  const modoLibre=document.getElementById('entrega-resp-modo-libre');
  const modoExist=document.getElementById('entrega-resp-modo-existente');
  if(modoLibre)modoLibre.checked=false;
  if(modoExist)modoExist.checked=true;
  setEntregaRespModoNuevo(true,'pqrs');
  syncEntregaRespModoUi();
  const numEl=document.getElementById('er-pqrs-exp');
  if(numEl)numEl.value=expNum;
  const hint=document.getElementById('entrega-resp-exp-hint');
  if(hint)hint.textContent='';
  initEntregaRespPqrsAltaUi();
  setTimeout(function(){
    const f=document.getElementById('er-pqrs-fecha-solicitud');
    if(f)f.focus();
  },60);
}
window.pickCrearPqrsEntregaResp=pickCrearPqrsEntregaResp;

function defaultOficinaEntregaRespPqrs(){
  const d=typeof getDeptoOperativo==='function'?getDeptoOperativo():(typeof deptoActivo!=='undefined'?deptoActivo:'guaviare');
  if(typeof OFICINAS_DEGUV!=='undefined'&&Array.isArray(OFICINAS_DEGUV)&&OFICINAS_DEGUV.some(function(o){return o&&o.id===d;}))
    return d;
  return 'guaviare';
}
function erPqrsOficinaOptsHtml(sel){
  sel=String(sel||defaultOficinaEntregaRespPqrs());
  if(typeof pqrsOficinasSelectOpts==='function')return pqrsOficinasSelectOpts(sel,true);
  const list=(typeof OFICINAS_DEGUV!=='undefined'&&Array.isArray(OFICINAS_DEGUV))?OFICINAS_DEGUV:[];
  return '<option value="">— Seleccione oficina —</option>'+list.map(function(o){
    return '<option value="'+escAttr(o.id)+'"'+(sel===o.id?' selected':'')+'>'+escAttr(o.nombre)+'</option>';
  }).join('');
}
function erPqrsRemitenteOptsHtml(sel,placeholder){
  sel=String(sel||'');
  const list=(typeof PQRS_OFICINAS_REMITENTES_INTERNAS!=='undefined'&&Array.isArray(PQRS_OFICINAS_REMITENTES_INTERNAS))
    ?PQRS_OFICINAS_REMITENTES_INTERNAS
    :['Dirección General','Secretaría General','NCA DEGUV'];
  const ph=String(placeholder||'— Seleccione oficina remitente —');
  return '<option value="">'+escAttr(ph)+'</option>'+list.map(function(n){
    return '<option value="'+escAttr(n)+'"'+(sel===n?' selected':'')+'>'+escAttr(n)+'</option>';
  }).join('');
}
function htmlEntregaRespPqrsAltaBox(){
  const ofiDef=defaultOficinaEntregaRespPqrs();
  const tipos=['Petición','Queja','Reclamo','Denuncia','Sugerencia','Reunión','Audiencia'];
  const tipoOpts='<option value="">— Seleccionar —</option>'+tipos.map(function(t){return '<option value="'+escAttr(t)+'">'+escAttr(t)+'</option>';}).join('');
  const medioOpts=typeof mediosRecepcionPqrsOptsHtml==='function'
    ?mediosRecepcionPqrsOptsHtml('')
    :'<option value="">— Seleccionar —</option><option>Ventanilla</option><option>Correo</option><option>Teléfono</option><option>Web</option>';
  return '<div style="font-size:12px;font-weight:600;color:#6d3fa8;margin:0 0 8px">✚ Crear PQRSD (1ª entrega)</div>'+
    '<div class="fg" style="margin-bottom:8px">'+
      '<div class="fld"><label>N° PQRSD <span style="color:var(--rd)">*</span></label>'+
        '<input type="text" id="er-pqrs-exp" placeholder="N° radicado (ej. QR260001)" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)"></div>'+
      '<div class="fld"><label>Fecha de solicitud <span style="color:var(--rd)">*</span></label>'+
        '<input type="date" id="er-pqrs-fecha-solicitud" value="" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)"></div>'+
      '<div class="fld"><label>Tipo de solicitud <span style="color:var(--rd)">*</span></label>'+
        '<select id="er-pqrs-tipo" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)">'+tipoOpts+'</select></div>'+
      '<div class="fld"><label>Medio de recepción <span style="color:var(--rd)">*</span></label>'+
        '<select id="er-pqrs-medio" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)" onchange="onErPqrsMedioRecepcionChange()">'+medioOpts+'</select></div>'+
    '</div>'+
    '<label style="display:flex;align-items:center;gap:6px;font-size:12px;margin-bottom:8px"><input type="checkbox" id="er-pqrs-interna" onchange="toggleErPqrsInterna()"> PQRSD interna</label>'+
    '<div id="er-pqrs-interna-block" style="display:none;margin-bottom:8px;padding:8px;background:var(--sf2);border-radius:var(--r);border:1px solid var(--bd)">'+
      '<div class="fld"><label>Oficina remitente <span style="color:var(--rd)">*</span></label>'+
        '<select id="er-pqrs-oficina-remitente" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)">'+erPqrsRemitenteOptsHtml()+'</select></div>'+
    '</div>'+
    '<div class="fld" style="margin-bottom:8px'+(esModoResponsable()?';display:none':'')+'" id="er-pqrs-medio-notif-wrap">'+
      '<label>Medio de notificación de rta.</label>'+
      '<div class="fx" style="gap:6px;flex-wrap:wrap;margin-top:6px" id="er-pqrs-medio-notif-btns"></div>'+
      '<input type="hidden" id="er-pqrs-medio-notif" value="">'+
    '</div>'+
    '<div id="er-pqrs-solicitante-wrap">'+
      '<label style="display:flex;align-items:center;gap:6px;font-size:12px;margin-bottom:8px"><input type="checkbox" id="er-pqrs-anonimo" onchange="toggleErPqrsAnonimo()"> Solicitud anónima</label>'+
      '<div id="er-pqrs-anon-contact-block" style="display:none;margin-bottom:8px;padding:8px;background:var(--sf2);border-radius:var(--r);border:1px solid var(--bd)">'+
        '<div style="font-size:11px;color:var(--tx2);margin-bottom:6px">Datos de contacto opcionales — solo para notificación (no identifican al solicitante)</div>'+
        '<div class="fg">'+
          '<div class="fld"><label>Correo (notificación)</label><input type="email" id="er-pqrs-anon-correo" placeholder="correo@ejemplo.com" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)"></div>'+
          '<div class="fld"><label>Teléfono</label><input type="tel" id="er-pqrs-anon-tel" placeholder="3001234567" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)"></div>'+
        '</div>'+
      '</div>'+
      '<div id="er-pqrs-persona-fields">'+
      '<div class="fg" style="margin-bottom:8px">'+
        '<div class="fld"><label>Tipo de persona <span style="color:var(--rd)">*</span></label>'+
          '<select id="er-pqrs-tipo-persona" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)" onchange="toggleErPqrsPersona()">'+
            '<option value="">— Seleccionar —</option><option value="natural">Persona natural</option><option value="juridica">Persona jurídica</option>'+
          '</select></div>'+
      '</div>'+
      '<div id="er-pqrs-pn-block" style="display:none">'+
        '<div class="fg" style="margin-bottom:8px">'+
          '<div class="fld"><label>Nombre <span style="color:var(--rd)">*</span></label><input type="text" id="er-pqrs-pn-nombre" placeholder="Buscar por nombre…" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)"'+(typeof personSugAttrs==='function'?personSugAttrs('er-pqrs-pn','nombre'):'')+'></div>'+
          '<div class="fld"><label>Identificación</label><input type="text" id="er-pqrs-pn-identificacion" placeholder="Buscar por identificación…" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)"'+(typeof personSugAttrs==='function'?personSugAttrs('er-pqrs-pn','identificacion'):'')+'></div>'+
          '<div class="fld"><label>Correo</label><input type="email" id="er-pqrs-pn-correo" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)"></div>'+
          '<div class="fld"><label>Teléfono</label><input type="tel" id="er-pqrs-pn-telefono" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)"></div>'+
        '</div>'+
      '</div>'+
      '<div id="er-pqrs-pj-block" style="display:none">'+
        '<div class="fg" style="margin-bottom:8px">'+
          '<div class="slbl" style="grid-column:1/-1;margin:0 0 4px">Entidad / empresa</div>'+
          '<div class="fld"><label>Razón social / entidad <span style="color:var(--rd)">*</span></label><input type="text" id="er-pqrs-pj-empresa" placeholder="Buscar por razón social…" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)"'+(typeof personSugAttrs==='function'?personSugAttrs('er-pqrs-pj','empresa'):'')+'></div>'+
          '<div class="fld"><label>NIT</label>'+(typeof htmlNitConDvField==='function'?htmlNitConDvField('er-pqrs-pj-nit',{sugTarget:'er-pqrs-pj',placeholder:'Buscar por NIT…',style:'width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)'}):'<input type="text" id="er-pqrs-pj-nit" placeholder="Buscar por NIT…" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)">')+'</div>'+
          '<div class="fld"><label>Correo entidad</label><input type="email" id="er-pqrs-pj-correo" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)"></div>'+
          '<div class="fld"><label>Teléfono entidad</label><input type="tel" id="er-pqrs-pj-telefono" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)"></div>'+
        '</div>'+
        '<div class="fg" style="margin-bottom:8px">'+
          '<div class="slbl" style="grid-column:1/-1;margin:0 0 4px">Quien radica</div>'+
          '<div class="fld"><label>Quien radica (nombre) <span style="color:var(--rd)">*</span></label><input type="text" id="er-pqrs-pj-ofi-nombre" placeholder="Buscar por nombre…" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)"'+(typeof personSugAttrs==='function'?personSugAttrs('er-pqrs-ofi','nombre'):'')+'></div>'+
          '<div class="fld"><label>Identificación</label><input type="text" id="er-pqrs-pj-ofi-identificacion" placeholder="Buscar por identificación…" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)"'+(typeof personSugAttrs==='function'?personSugAttrs('er-pqrs-ofi','identificacion'):'')+'></div>'+
          '<div class="fld"><label>Correo</label><input type="email" id="er-pqrs-pj-ofi-correo" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)"></div>'+
          '<div class="fld"><label>Teléfono</label><input type="tel" id="er-pqrs-pj-ofi-telefono" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)"></div>'+
        '</div>'+
      '</div>'+
      '</div>'+
    '</div>'+
    '<div class="fld" style="margin-bottom:8px"><label>Asunto / tema <span style="color:var(--rd)">*</span></label>'+
      '<input type="text" id="er-pqrs-asunto" placeholder="Resumen de la solicitud" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)"></div>'+
    '<div class="fld" style="margin-bottom:8px"><label>Detalle (opcional)</label>'+
      '<textarea id="er-pqrs-detalle" placeholder="Descripción adicional…" style="width:100%;min-height:60px;padding:8px;border:1px solid var(--bd);border-radius:var(--r);font-family:\'DM Sans\',sans-serif"></textarea></div>'+
    '<div class="fld" id="er-pqrs-oficina-fld" style="margin-bottom:4px"><label>Oficina <span style="color:var(--rd)">*</span></label>'+
      '<select id="er-pqrs-oficina" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)">'+erPqrsOficinaOptsHtml(ofiDef)+'</select></div>';
}
function setErPqrsMedioNotificacion(val,userPick){
  const hid=document.getElementById('er-pqrs-medio-notif');
  const norm=typeof medioNotificacionNorm==='function'?medioNotificacionNorm(val==='no_indica'?'':val):(val==='no_indica'?'':String(val||''));
  if(hid){
    hid.value=norm;
    if(userPick)hid.dataset.userSet='1';
    else delete hid.dataset.userSet;
  }
  document.querySelectorAll('#er-pqrs-medio-notif-btns .medio-notif-btn').forEach(function(b){
    const bv=b.getAttribute('data-val')||'';
    b.classList.toggle('on',(bv==='no_indica'&&!norm)||bv===norm);
  });
}
function onErPqrsMedioRecepcionChange(){
  const hid=document.getElementById('er-pqrs-medio-notif');
  const medio=(document.getElementById('er-pqrs-medio')||{}).value||'';
  if(!medio){
    if(hid){hid.value='';delete hid.dataset.userSet;}
    document.querySelectorAll('#er-pqrs-medio-notif-btns .medio-notif-btn').forEach(function(b){b.classList.remove('on');});
    return;
  }
  if(hid&&hid.dataset.userSet){
    setErPqrsMedioNotificacion('no_indica',false);
    delete hid.dataset.userSet;
  }else{
    const def=typeof defaultMedioNotifDesdeRecepcion==='function'?defaultMedioNotifDesdeRecepcion(medio):'';
    setErPqrsMedioNotificacion(def||'no_indica',false);
  }
}
function toggleErPqrsInterna(){
  const interna=!!((document.getElementById('er-pqrs-interna')||{}).checked);
  const intBlock=document.getElementById('er-pqrs-interna-block');
  if(intBlock)intBlock.style.display=interna?'':'none';
  const solWrap=document.getElementById('er-pqrs-solicitante-wrap');
  if(solWrap)solWrap.style.display=interna?'none':'';
  const medioNotif=document.getElementById('er-pqrs-medio-notif-wrap');
  if(medioNotif)medioNotif.style.display=(interna||esModoResponsable())?'none':'';
  if(interna){
    const anon=document.getElementById('er-pqrs-anonimo');
    if(anon)anon.checked=false;
    const tp=document.getElementById('er-pqrs-tipo-persona');if(tp)tp.value='';
    setErPqrsMedioNotificacion('no_indica',false);
  }
  toggleErPqrsAnonimo();
}
function toggleErPqrsAnonimo(){
  const interna=!!((document.getElementById('er-pqrs-interna')||{}).checked);
  const anon=interna?false:!!((document.getElementById('er-pqrs-anonimo')||{}).checked);
  const anonBlock=document.getElementById('er-pqrs-anon-contact-block');
  if(anonBlock)anonBlock.style.display=(!interna&&anon)?'':'none';
  const personaFields=document.getElementById('er-pqrs-persona-fields');
  if(personaFields)personaFields.style.display=(!interna&&!anon)?'':'none';
  const tp=document.getElementById('er-pqrs-tipo-persona');
  if(tp){
    tp.disabled=anon||interna;
    if(anon||interna)tp.value='';
  }
  if(anon){
    ['er-pqrs-pn-nombre','er-pqrs-pn-identificacion','er-pqrs-pn-correo','er-pqrs-pn-telefono',
     'er-pqrs-pj-empresa','er-pqrs-pj-nit','er-pqrs-pj-correo','er-pqrs-pj-telefono',
     'er-pqrs-pj-ofi-nombre','er-pqrs-pj-ofi-identificacion','er-pqrs-pj-ofi-correo','er-pqrs-pj-ofi-telefono'].forEach(function(id){
      if(typeof clearUiField==='function')clearUiField(id);
      else{const el=document.getElementById(id);if(el)el.value='';}
    });
  }else{
    const ac=document.getElementById('er-pqrs-anon-correo');if(ac)ac.value='';
    const at=document.getElementById('er-pqrs-anon-tel');if(at)at.value='';
  }
  toggleErPqrsPersona();
}
function toggleErPqrsPersona(){
  const interna=!!((document.getElementById('er-pqrs-interna')||{}).checked);
  const anon=interna?false:!!((document.getElementById('er-pqrs-anonimo')||{}).checked);
  const tp=String((document.getElementById('er-pqrs-tipo-persona')||{}).value||'');
  const pn=document.getElementById('er-pqrs-pn-block');
  const pj=document.getElementById('er-pqrs-pj-block');
  if(pn)pn.style.display=(!interna&&!anon&&tp==='natural')?'':'none';
  if(pj)pj.style.display=(!interna&&!anon&&tp==='juridica')?'':'none';
}
function initEntregaRespPqrsAltaUi(){
  const btns=document.getElementById('er-pqrs-medio-notif-btns');
  if(btns&&typeof htmlMedioNotificacionBtns==='function')
    btns.innerHTML=htmlMedioNotificacionBtns('','er-pqrs','setErPqrsMedioNotificacion');
  toggleErPqrsInterna();
  onErPqrsMedioRecepcionChange();
  if(typeof ofiDocPqrsBindAltaCorreoPrefill==='function')ofiDocPqrsBindAltaCorreoPrefill();
  const expEl=document.getElementById('er-pqrs-exp');
  if(expEl&&!expEl._pqrsPlantillaBound){
    expEl._pqrsPlantillaBound=true;
    const refreshPlantilla=function(){
      if(typeof pqrsAplicarPlantillaSegunTipo!=='function')return;
      const cuerpoEl=document.getElementById('pqrs-entrega-resp-cuerpo');
      if(!cuerpoEl)return;
      if(typeof _pqrsEsPlantillaRespuesta==='function'&&!_pqrsEsPlantillaRespuesta(cuerpoEl.value)&&String(cuerpoEl.value||'').trim())return;
      const tipo=String((document.getElementById('pqrs-resp-tipo')||{}).value||'');
      const notif=!!(document.getElementById('pqrs-entrega-notif-correo')&&document.getElementById('pqrs-entrega-notif-correo').checked);
      const isMensaje=tipo===(typeof PQRS_WF_TIPO!=='undefined'?PQRS_WF_TIPO.MENSAJE:'mensaje');
      if(notif||isMensaje)pqrsAplicarPlantillaSegunTipo(typeof PQRS_WF_TIPO!=='undefined'?PQRS_WF_TIPO.MENSAJE:'mensaje',true);
      else if(tipo)pqrsAplicarPlantillaSegunTipo(tipo,true);
    };
    expEl.addEventListener('input',refreshPlantilla);
    expEl.addEventListener('change',refreshPlantilla);
  }
}
window.setErPqrsMedioNotificacion=setErPqrsMedioNotificacion;
window.onErPqrsMedioRecepcionChange=onErPqrsMedioRecepcionChange;
window.toggleErPqrsInterna=toggleErPqrsInterna;
window.toggleErPqrsAnonimo=toggleErPqrsAnonimo;
window.toggleErPqrsPersona=toggleErPqrsPersona;
window.initEntregaRespPqrsAltaUi=initEntregaRespPqrsAltaUi;
window.htmlEntregaRespPqrsAltaBox=htmlEntregaRespPqrsAltaBox;

function syncEntregaRespModoUi(){
  const nuevo=typeof isEntregaRespModoNuevo==='function'?isEntregaRespModoNuevo():!!((document.getElementById('entrega-resp-modo-nuevo')||{}).checked);
  const pqrsNuevo=typeof isEntregaRespModoPqrsNuevo==='function'?isEntregaRespModoPqrsNuevo():false;
  const libre=!!((document.getElementById('entrega-resp-modo-libre')||{}).checked);
  const informe=entregaRespEsInforme();
  if(libre){
    const deptoLibre=typeof resolveDeptoActLibre==='function'?resolveDeptoActLibre():(typeof getDeptoOperativo==='function'?getDeptoOperativo():(deptoActivo||'guaviare'));
    const deptoOk=(deptoLibre&&deptoLibre!=='responsables')?deptoLibre:'guaviare';
    window._entregaLibreCodigoPreview=typeof genCodigoActLibre==='function'?genCodigoActLibre(deptoOk,{informe:informe}):('ACT-'+Date.now());
  }else window._entregaLibreCodigoPreview='';
  syncEntregaInformeModoUi(informe);
  if(informe)return;
  if(typeof sstFileTryUpload==='function'){
    sstFileTryUpload(entregaRespFileCtxKey(),'entrega-resp-file-list',entregaRespFileUploadCtx);
    sstFileTryUpload(entregaRespFileCtxKey(),'entrega-resp-anexos-list',entregaRespFileUploadCtx);
  }
  const boxNuevo=document.getElementById('entrega-resp-alta-box');
  const boxPqrs=document.getElementById('entrega-resp-alta-pqrs-box');
  const boxExist=document.getElementById('entrega-resp-exist-box');
  const libreHint=document.getElementById('entrega-resp-libre-hint');
  const hint=document.getElementById('entrega-resp-exp-hint');
  if(boxExist)boxExist.style.display=libre?'none':'';
  if(boxNuevo)boxNuevo.style.display=(!libre&&nuevo&&!pqrsNuevo)?'':'none';
  if(boxPqrs)boxPqrs.style.display=(!libre&&pqrsNuevo)?'':'none';
  if(libreHint)libreHint.style.display=libre?'':'none';
  if(libre){
    if(hint)hint.textContent='';
  }
  if(libre){
    const regBox=document.getElementById('entrega-resp-registro-box');
    if(regBox){regBox.style.display='none';regBox.innerHTML='';}
    const pqrsBox=document.getElementById('entrega-resp-pqrs-box');
    if(pqrsBox){pqrsBox.innerHTML='';pqrsBox.style.display='none';}
    const tramFiles=document.getElementById('entrega-resp-tramite-files');
    if(tramFiles){
      if(tramFiles._tramiteFilesHtmlBackup)tramFiles.innerHTML=tramFiles._tramiteFilesHtmlBackup;
      tramFiles.style.display='';
    }
    const regHint=document.getElementById('entrega-resp-reg-hint');
    if(regHint)regHint.textContent='';
    if(typeof syncEntregaRespLibreUi==='function')syncEntregaRespLibreUi();
  }else{
    const libreBox=document.getElementById('entrega-resp-libre-box');
    if(libreBox)libreBox.style.display='none';
    syncEntregaRespPqrsUi();
    if(typeof syncEntregaRespRegistroUi==='function')syncEntregaRespRegistroUi();
  }
}

// ── Entrega de informes de contrato ─────────────────────────────────────────
function entregaRespEsInforme(){
  return !!((document.getElementById('entrega-resp-modo-informe')||{}).checked);
}
function getCorreoInformesContrato(){
  return String((typeof recursosConfig!=='undefined'&&recursosConfig&&recursosConfig.contratosInformesCorreo)||'').trim();
}
function informeIsoAddDays(iso,n){
  const m=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(!m)return'';
  const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]+(n||0)));
  return d.toISOString().slice(0,10);
}
function informeFinDeMes(iso){
  const m=String(iso||'').match(/^(\d{4})-(\d{2})/);
  if(!m)return'';
  return new Date(Date.UTC(+m[1],+m[2],0)).toISOString().slice(0,10);
}
/** Siguiente N° de informe y periodo sugerido: desde el día siguiente al último periodo (o inicio) hasta fin de mes, sin pasar el fin del contrato. */
function informeContratoSiguiente(informes,inicio,fin){
  const arr=(informes||[]).filter(Boolean);
  const n=arr.reduce(function(m,x){return Math.max(m,parseInt(x.n,10)||0);},0)+1;
  const ultHasta=arr.map(function(x){return String(x.hasta||'');}).filter(Boolean).sort().pop()||'';
  let desde=ultHasta?informeIsoAddDays(ultHasta,1):String(inicio||'');
  if(fin&&desde&&desde>fin)desde=String(fin);
  let hasta=desde?informeFinDeMes(desde):'';
  if(fin&&hasta&&hasta>fin)hasta=String(fin);
  return{n:n,desde:desde,hasta:hasta};
}
/** Contratos del responsable deducidos de sus informes ya entregados. */
function informeContratosDeResponsable(lista,resp){
  const rn=agendaNorm(resp);
  const map={};
  (lista||[]).forEach(function(t){
    if(!t||t.eliminada||!t.informeContrato)return;
    if(agendaNorm(t.responsable)!==rn)return;
    const ic=t.informeContrato;
    const k=String(ic.numero||'').trim();
    if(!k)return;
    const c=map[k]||(map[k]={numero:k,inicio:'',fin:'',informes:[],_maxN:-1});
    c.informes.push({n:ic.n,desde:ic.desde||'',hasta:ic.hasta||'',taskId:t.id});
    // Fechas de contrato: las de la entrega con mayor N° (permite corregir en 2ª/3ª entrega)
    const nn=parseInt(ic.n,10)||0;
    if(nn>=c._maxN){
      c._maxN=nn;
      if(ic.inicio)c.inicio=String(ic.inicio);
      if(ic.fin)c.fin=String(ic.fin);
    }
  });
  return Object.keys(map).map(function(k){
    const c=map[k];
    delete c._maxN;
    return c;
  }).sort(function(a,b){return String(b.inicio).localeCompare(String(a.inicio));});
}
function validarInformeContrato(d,contratos){
  if(!d||!d.numero)return'Indique el N° de contrato';
  if(!d.inicio||!d.fin)return'Indique la fecha de inicio y la fecha final del contrato';
  const anioIni=parseInt(String(d.inicio).slice(0,4),10)||0;
  if(anioIni<2015||anioIni>2100)return'La fecha de inicio del contrato tiene un año inválido. Use el año completo (ej. 2026).';
  if(d.inicio>d.fin)return'La fecha final del contrato no puede ser anterior a la de inicio';
  if(!(d.n>=1))return'Indique el N° de informe';
  if(!d.desde||!d.hasta)return'Indique el periodo del informe (desde y hasta)';
  if(d.desde>d.hasta)return'El periodo del informe es inválido: «desde» es posterior a «hasta»';
  if(d.desde<d.inicio||d.hasta>d.fin)return'El periodo del informe debe estar dentro de las fechas del contrato. Corrija las fechas del contrato o el periodo del informe.';
  const c=(contratos||[]).find(function(x){return agendaNorm(x.numero)===agendaNorm(d.numero);});
  if(c&&c.informes.some(function(i){return (parseInt(i.n,10)||0)===d.n;}))return'Ya entregó el informe N° '+d.n+' de este contrato';
  return'';
}
function entregaInformeContratosActuales(){
  const list=informeContratosDeResponsable(typeof actividadesLibres!=='undefined'?actividadesLibres:[],responsableActivo);
  informeBorradoresDeResponsable(window._informesBorradores,responsableActivo).forEach(function(b){
    if(!list.some(function(c){return agendaNorm(c.numero)===agendaNorm(b.numero);}))list.push({numero:b.numero,inicio:b.inicio||'',fin:b.fin||'',informes:[]});
  });
  return list;
}
function htmlEntregaInformeBox(){
  const contratos=entregaInformeContratosActuales();
  const inp='width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)';
  const req=' <span style="color:var(--rd)">*</span>';
  let opts=contratos.map(function(c){
    return'<option value="'+escAttr(c.numero)+'">Contrato '+escAttr(c.numero)+' ('+fmtF(c.inicio)+' – '+fmtF(c.fin)+')</option>';
  }).join('');
  opts+='<option value="__nuevo__">➕ Nuevo contrato</option>';
  return'<div style="padding:10px;border:1px solid var(--bd);border-radius:var(--r);background:var(--sf2)">'+
    '<div style="font-size:12px;font-weight:700;margin-bottom:8px">📑 Informe de contrato</div>'+
    '<div class="fld" style="margin-bottom:8px"><label>Contrato'+req+'</label>'+
      '<select id="entrega-inf-contrato" style="'+inp+'" onchange="entregaInformeOnContratoChange()">'+opts+'</select></div>'+
    '<div id="entrega-inf-numero-box" class="fld" style="margin-bottom:8px">'+
      '<label>N° de contrato'+req+'</label><input type="text" id="entrega-inf-numero" placeholder="Ej. 045-2026" style="'+inp+'"></div>'+
    '<div class="fg" style="margin-bottom:8px">'+
      '<div class="fld"><label>Fecha inicio del contrato'+req+'</label><input type="date" id="entrega-inf-inicio" style="'+inp+'" onchange="entregaInformeAplicarSugerencia()"></div>'+
      '<div class="fld"><label>Fecha final del contrato'+req+'</label><input type="date" id="entrega-inf-fin" style="'+inp+'" onchange="entregaInformeAplicarSugerencia()"></div>'+
    '</div>'+
    '<div class="fg" style="margin-bottom:6px">'+
      '<div class="fld"><label>N° de informe'+req+'</label><input type="number" min="1" step="1" id="entrega-inf-n" style="'+inp+'"></div>'+
      '<div class="fld"><label>Periodo desde'+req+'</label><input type="date" id="entrega-inf-desde" style="'+inp+'"></div>'+
      '<div class="fld"><label>Periodo hasta'+req+'</label><input type="date" id="entrega-inf-hasta" style="'+inp+'"></div>'+
    '</div>'+
    '<div id="entrega-inf-borrador"></div>'+
    '<div style="font-size:11px;color:var(--tx3)">En cada entrega puede <strong>ver y corregir</strong> las fechas del contrato (inicio y final). '+
      'El periodo del informe (desde–hasta) debe quedar <strong>dentro</strong> de esas fechas; si quedó mal en una entrega anterior, ajuste aquí las fechas del contrato y el periodo. '+
      'Cargue los soportes con «📎 Soportes +» y «💾 Guardar borrador»; al final adjunte el informe con «📄 Cargar informe» y pulse Entregar. '+
      'Se guardan en Recursos › Contratos. Queda <strong>Por revisar</strong>; al aprobarse se remite por correo a la oficina interna.</div>'+
  '</div>';
}
function entregaInformeAplicarSugerencia(){
  const v=String((document.getElementById('entrega-inf-contrato')||{}).value||'');
  const c=entregaInformeContratosActuales().find(function(x){return x.numero===v;});
  const inicio=String((document.getElementById('entrega-inf-inicio')||{}).value||'');
  const fin=String((document.getElementById('entrega-inf-fin')||{}).value||'');
  const s=informeContratoSiguiente(c?c.informes:[],inicio,fin);
  const set=function(id,val){const el=document.getElementById(id);if(el&&!el.disabled)el.value=val;};
  set('entrega-inf-n',s.n);
  set('entrega-inf-desde',s.desde);
  set('entrega-inf-hasta',s.hasta);
}
function entregaInformeOnContratoChange(){
  const v=String((document.getElementById('entrega-inf-contrato')||{}).value||'');
  const c=entregaInformeContratosActuales().find(function(x){return x.numero===v;});
  // N° solo al crear contrato nuevo; las fechas del contrato siempre visibles y editables
  const numBox=document.getElementById('entrega-inf-numero-box');
  if(numBox)numBox.style.display=c?'none':'';
  const set=function(id,val){const el=document.getElementById(id);if(el){el.value=val;el.disabled=false;}};
  set('entrega-inf-numero',c?c.numero:'');
  set('entrega-inf-inicio',c?c.inicio:'');
  set('entrega-inf-fin',c?c.fin:'');
  entregaInformeAplicarSugerencia();
  informeBorradorAplicarUi();
}
/** 0026-09-14 → 2026-09-14 (año de 2 dígitos mal guardado por el input date). */
function informeIsoAnioOk(iso){
  const m=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(!m)return String(iso||'');
  let y=m[1];
  if(/^00\d{2}$/.test(y))y='20'+y.slice(2);
  return y+'-'+m[2]+'-'+m[3];
}
function collectEntregaInforme(){
  const gv=function(id){return String((document.getElementById(id)||{}).value||'').trim();};
  const inicio=informeIsoAnioOk(gv('entrega-inf-inicio'));
  return{
    numero:gv('entrega-inf-numero'),
    contratista:String(responsableActivo||'').trim(),
    inicio:inicio,
    fin:informeIsoAnioOk(gv('entrega-inf-fin')),
    anio:inicio.slice(0,4),
    n:parseInt(gv('entrega-inf-n'),10)||0,
    desde:informeIsoAnioOk(gv('entrega-inf-desde')),
    hasta:informeIsoAnioOk(gv('entrega-inf-hasta'))
  };
}
function syncEntregaInformeModoUi(informe){
  const box=document.getElementById('entrega-resp-informe-box');
  const setTxt=function(id,txt){const el=document.getElementById(id);if(el)el.textContent=txt;};
  if(informe){
    ['entrega-resp-exist-box','entrega-resp-alta-box','entrega-resp-alta-pqrs-box','entrega-resp-libre-hint','entrega-resp-libre-box','entrega-resp-actividad-wrap','entrega-resp-oficio-wrap'].forEach(function(id){
      const el=document.getElementById(id);
      if(el)el.style.display='none';
    });
    ['entrega-resp-registro-box','entrega-resp-notif-correo-box','entrega-resp-pqrs-box'].forEach(function(id){
      const el=document.getElementById(id);
      if(el){el.style.display='none';el.innerHTML='';}
    });
    const tramFiles=document.getElementById('entrega-resp-tramite-files');
    if(tramFiles){
      if(tramFiles._tramiteFilesHtmlBackup&&!document.getElementById('entrega-resp-file-list'))tramFiles.innerHTML=tramFiles._tramiteFilesHtmlBackup;
      tramFiles.style.display='';
    }
    const cmtEl=document.getElementById('enviar-cmt-opcional');
    if(cmtEl)cmtEl.style.display='';
    if(box){
      if(!box.innerHTML){
        box.innerHTML=htmlEntregaInformeBox();
        entregaInformeOnContratoChange();
        informeBorradorFetchAll().then(function(){
          if(!entregaRespEsInforme())return;
          const sel=document.getElementById('entrega-inf-contrato');
          const faltan=!!sel&&entregaInformeContratosActuales().some(function(c){
            return !Array.from(sel.options).some(function(o){return o.value===c.numero;});
          });
          if(faltan){box.innerHTML=htmlEntregaInformeBox();entregaInformeOnContratoChange();}
          else informeBorradorAplicarUi();
        });
      }else informeBorradorAplicarUi();
      box.style.display='';
    }
  }else{
    if(box)box.style.display='none';
    const actWrap=document.getElementById('entrega-resp-actividad-wrap');
    if(actWrap)actWrap.style.display='';
    informeBorradorQuitarDeStaging();
  }
  const btnBor=document.getElementById('entrega-resp-btn-borrador');
  if(btnBor)btnBor.style.display=informe?'':'none';
  setTxt('entrega-resp-btn-main',informe?'📄 Cargar informe':'📎 Seleccionar archivo');
  setTxt('entrega-resp-btn-anexos',informe?'📎 Soportes +':'Anexos +');
  const btnAnx=document.getElementById('entrega-resp-btn-anexos');
  if(btnAnx)btnAnx.setAttribute('onclick',informe?'entregaInformeElegirActividad()':'sstFilePickAnexosBtn()');
  setTxt('entrega-resp-lbl-main',informe?'Informe':'Principal');
  setTxt('entrega-resp-lbl-anexos',informe?'Soportes del contrato / actividades':'Anexos');
}
/** INF pendiente del mismo contrato/informe/periodo/responsable (evitar duplicar al re-entregar). */
function findTaskInformeContratoReusable(inf,resp){
  if(!inf||!resp)return null;
  const rn=agendaNorm(resp);
  const nn=agendaNorm(inf.numero);
  const nInf=parseInt(inf.n,10)||0;
  const desde=String(inf.desde||'');
  const hasta=String(inf.hasta||'');
  let best=null,bestRank=-1;
  (typeof actividadesLibres!=='undefined'?actividadesLibres:[]).forEach(function(t){
    if(!t||t.eliminada||!t.informeContrato)return;
    const asg=typeof taskUsuarioEsAsignado==='function'?taskUsuarioEsAsignado(t,resp):(agendaNorm(t.responsable||'')===rn);
    if(!asg)return;
    const ic=t.informeContrato;
    if(agendaNorm(ic.numero)!==nn)return;
    if((parseInt(ic.n,10)||0)!==nInf)return;
    if(String(ic.desde||'')!==desde||String(ic.hasta||'')!==hasta)return;
    const est=typeof estadoTask==='function'?estadoTask(t):String(t.estado||'');
    // Reusar solo si aún no la cerró el encargado
    if(est==='Atendida')return;
    if(typeof taskFirmaWfActiva==='function'&&taskFirmaWfActiva(t))return;
    let rank=0;
    if(est==='Por verificar')rank=3;
    else if(est==='Por corregir')rank=2;
    else if(est==='En ejecución'||est==='Vencida')rank=1;
    else return;
    if(rank>bestRank){best=t;bestRank=rank;}
  });
  return best;
}
/** Crea o reutiliza la actividad libre «Informe de contrato» del responsable. */
function ensureTaskInformeContrato(){
  if(!responsableActivo){notif('Seleccione su nombre como responsable','err');return null;}
  const inf=collectEntregaInforme();
  const err=validarInformeContrato(inf,entregaInformeContratosActuales());
  if(err){notif(err,'err');return null;}
  const reused=findTaskInformeContratoReusable(inf,responsableActivo);
  if(reused){
    if(typeof normalizeActLibre==='function')normalizeActLibre(reused);
    reused.informeContrato=Object.assign({},reused.informeContrato||{},inf);
    window._pendingActLibreEntrega={id:reused.id,codigo:reused.codigo,t:reused};
    return{e:null,t:reused,expId:reused.codigo,taskId:reused.id,createdStub:false,createdTask:false,reused:true,registroTipo:'',esPqrs:false,sinExpediente:true};
  }
  const deptoLibre=typeof resolveDeptoActLibre==='function'
    ?resolveDeptoActLibre()
    :(typeof getDeptoOperativo==='function'?getDeptoOperativo():(deptoActivo||'guaviare'));
  const deptoOk=(deptoLibre&&deptoLibre!=='responsables')?deptoLibre:'guaviare';
  const cod=typeof genCodigoActLibre==='function'?genCodigoActLibre(deptoOk,{informe:true}):('INF-'+Date.now());
  const per=fmtF(inf.desde)+' a '+fmtF(inf.hasta);
  const detalle='Contrato N° '+inf.numero+' · Informe N° '+inf.n+' · Periodo '+per;
  let t=buildTaskEntregaResponsable('Informe de contrato',detalle,responsableActivo);
  t=typeof normalizeActLibre==='function'?normalizeActLibre(Object.assign(t,{
    depto:deptoOk,
    codigo:cod,
    sinExpediente:true,
    autoAsignadaPorResponsable:true,
    origen:'responsable'
  })):Object.assign(t,{depto:deptoOk,codigo:cod,sinExpediente:true});
  t.informeContrato=inf;
  t.notifCorreoEntrega=true;
  t.firmaWf=Object.assign({},t.firmaWf||{},{
    canal:'correo',
    notif_correo_entrega:true,
    email_to:getCorreoInformesContrato(),
    email_subject:'Informe N° '+inf.n+' — Contrato N° '+inf.numero+' — '+responsableActivo,
    cuerpo:'Cordial saludo,\n\nSe remite el informe N° '+inf.n+' del contrato N° '+inf.numero+', correspondiente al periodo '+per+
      ', presentado por '+responsableActivo+', junto con sus soportes, para su conocimiento y trámite correspondiente.'
  });
  t.firmaWf.email_body=t.firmaWf.cuerpo;
  if(!Array.isArray(actividadesLibres))actividadesLibres=[];
  t._pending_fs_sync=true;
  t._pending_fs_at=Date.now();
  actividadesLibres.push(t);
  if(typeof persistExpLocal==='function')persistExpLocal();
  window._pendingActLibreEntrega={id:t.id,codigo:t.codigo,t:t};
  return{e:null,t:t,expId:t.codigo,taskId:t.id,createdStub:false,createdTask:true,reused:false,registroTipo:'',esPqrs:false,sinExpediente:true};
}
/** Actividades del contrato (N° y nombre) ya usadas en soportes de informes anteriores. */
function informeActividadesDeContrato(lista,resp,numero){
  const rn=agendaNorm(resp),nn=agendaNorm(numero);
  const map={};
  const add=function(a){
    const n=parseInt(a&&a.n,10);
    if(!n||map[n])return;
    map[n]={n:n,nombre:String(a.nombre||'').trim()};
  };
  (lista||[]).forEach(function(t){
    if(!t||t.eliminada||!t.informeContrato)return;
    if(agendaNorm(t.responsable)!==rn||agendaNorm(t.informeContrato.numero)!==nn)return;
    (t.informeContrato.actividades||[]).forEach(add);
    (t.soportes||[]).forEach(function(s){if(s&&s.informe_act)add(s.informe_act);});
  });
  return Object.keys(map).map(function(k){return map[k];}).sort(function(a,b){return a.n-b.n;});
}
/** Ventana: ¿a qué actividad del contrato corresponde el soporte? Luego abre el selector de archivos. */
function entregaInformeElegirActividad(expId,taskId){
  window._informeActPendiente=null;
  let numero='',resp=responsableActivo||'';
  if(taskId){
    const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
    if(t&&t.informeContrato){numero=t.informeContrato.numero;resp=t.responsable||resp;}
  }else{
    numero=String((document.getElementById('entrega-inf-numero')||{}).value||'').trim();
  }
  if(!numero){notif('Indique primero el N° de contrato','err');return;}
  window._informeActsSesion=window._informeActsSesion||{};
  const bor=taskId?null:informeBorradorActual();
  const ses=(window._informeActsSesion[agendaNorm(numero)]||[]).concat(((bor&&bor.soportes)||[]).filter(function(s){return s&&s.informeAct;}).map(function(s){return{n:parseInt(s.informeAct.n,10)||0,nombre:String(s.informeAct.nombre||'')};}));
  const acts=informeActividadesDeContrato(typeof actividadesLibres!=='undefined'?actividadesLibres:[],resp,numero);
  ses.forEach(function(a){if(!acts.some(function(x){return x.n===a.n;}))acts.push(a);});
  acts.sort(function(a,b){return a.n-b.n;});
  window._informeActsElegibles=acts;
  let ov=document.getElementById('informe-act-overlay');
  if(!ov){
    ov=document.createElement('div');
    ov.id='informe-act-overlay';
    ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px';
    document.body.appendChild(ov);
  }
  const inp='width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)';
  const opts=acts.map(function(a,i){return'<option value="'+i+'">Act '+a.n+' — '+escAttr(a.nombre)+'</option>';}).join('')+
    '<option value="__nueva__"'+(acts.length?'':' selected')+'>➕ Nueva actividad</option>';
  ov.innerHTML='<div style="background:var(--sf,#fff);color:var(--tx);border-radius:10px;max-width:440px;width:100%;padding:16px;box-shadow:0 10px 30px rgba(0,0,0,.25)">'+
    '<div style="font-size:14px;font-weight:700;margin-bottom:4px">📎 Soporte de actividad</div>'+
    '<div style="font-size:12px;color:var(--tx2);margin-bottom:10px">¿A qué actividad del contrato N° '+escAttr(numero)+' corresponde el soporte?</div>'+
    '<div class="fld" style="margin-bottom:8px"><label>Actividad</label><select id="informe-act-sel" style="'+inp+'" onchange="document.getElementById(\'informe-act-nueva\').style.display=this.value===\'__nueva__\'?\'\':\'none\'">'+opts+'</select></div>'+
    '<div id="informe-act-nueva" class="fg" style="'+(acts.length?'display:none;':'')+'margin-bottom:8px">'+
      '<div class="fld"><label>N° de actividad</label><input type="number" min="1" step="1" id="informe-act-n" style="'+inp+'"></div>'+
      '<div class="fld"><label>Nombre de la actividad</label><input type="text" id="informe-act-nombre" placeholder="Como figura en el contrato" style="'+inp+'"></div>'+
    '</div>'+
    '<div class="fx" style="gap:8px;justify-content:flex-end;margin-top:12px">'+
      '<button type="button" class="btn bsm" onclick="document.getElementById(\'informe-act-overlay\').style.display=\'none\'">Cancelar</button>'+
      '<button type="button" class="btn bsm bp" onclick="entregaInformeConfirmarActividad(\''+escAttr(jsStr(numero))+'\')">Elegir archivos</button>'+
    '</div></div>';
  ov.style.display='flex';
}
function entregaInformeConfirmarActividad(numero){
  const v=String((document.getElementById('informe-act-sel')||{}).value||'');
  const acts=window._informeActsElegibles||[];
  let act=null;
  if(v==='__nueva__'){
    const n=parseInt(String((document.getElementById('informe-act-n')||{}).value||''),10);
    const nombre=String((document.getElementById('informe-act-nombre')||{}).value||'').trim();
    if(!(n>=1)){notif('Indique el N° de la actividad','err');return;}
    if(!nombre){notif('Indique el nombre de la actividad','err');return;}
    if(acts.some(function(a){return a.n===n;})){notif('La actividad '+n+' ya existe: elíjala en la lista','err');return;}
    act={n:n,nombre:nombre};
    const k=agendaNorm(numero);
    window._informeActsSesion=window._informeActsSesion||{};
    (window._informeActsSesion[k]=window._informeActsSesion[k]||[]).push(act);
  }else{
    act=acts[parseInt(v,10)]||null;
  }
  if(!act)return;
  window._informeActPendiente={n:act.n,nombre:act.nombre};
  const ov=document.getElementById('informe-act-overlay');
  if(ov)ov.style.display='none';
  if(typeof sstFilePickAnexosBtn==='function')sstFilePickAnexosBtn();
}
window.entregaInformeElegirActividad=entregaInformeElegirActividad;
window.entregaInformeConfirmarActividad=entregaInformeConfirmarActividad;
// ── Borrador de informe: soportes ya en Drive, registro en sistema/global.informesBorradores ──
function informeBorradorKey(resp,numero){
  const s=function(x){return String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');};
  return'b_'+s(resp)+'__'+s(numero);
}
function informeBorradoresDeResponsable(map,resp){
  const rn=agendaNorm(resp);
  return Object.keys(map||{}).map(function(k){return map[k];}).filter(function(b){return b&&b.numero&&agendaNorm(b.responsable)===rn;});
}
function informeBorradorActual(){
  const numero=String((document.getElementById('entrega-inf-numero')||{}).value||'').trim();
  if(!numero||!responsableActivo)return null;
  return (window._informesBorradores||{})[informeBorradorKey(responsableActivo,numero)]||null;
}
async function informeBorradorFetchAll(){
  const db=window._db;
  if(!db||!window._fsGetDoc||!window._fsDoc)return window._informesBorradores||{};
  try{
    const snap=await window._fsGetDoc(window._fsDoc(db,'sistema','global'));
    const g=snap&&snap.exists()?(snap.data()||{}):{};
    window._informesBorradores=(g.informesBorradores&&typeof g.informesBorradores==='object')?g.informesBorradores:{};
  }catch(err){console.warn('informeBorradorFetchAll:',err);}
  return window._informesBorradores||{};
}
/** b=null elimina el borrador. Solo escribe la clave de este borrador (merge). */
async function informeBorradorPersistir(key,b){
  const db=window._db;
  if(!db||!window._fsSetDoc||!window._fsDoc)throw new Error('Sin conexión a la base de datos');
  if(typeof ensureFirestoreAuthReady==='function'){
    const a=await ensureFirestoreAuthReady();
    if(!a||!a.ok)throw new Error('Sesión no disponible');
  }
  let val;
  if(b===null){
    if(!window._fsDeleteField)throw new Error('Sin soporte para eliminar');
    val=window._fsDeleteField();
  }else val=typeof _fsStripUndefinedDeep==='function'?_fsStripUndefinedDeep(b):b;
  const pay={informesBorradores:{}};
  pay.informesBorradores[key]=val;
  await window._fsSetDoc(window._fsDoc(db,'sistema','global'),pay,{merge:true});
  window._informesBorradores=window._informesBorradores||{};
  if(b===null)delete window._informesBorradores[key];
  else window._informesBorradores[key]=b;
}
/** Ítem de staging «ya en Drive» a partir de un soporte del borrador. */
function informeBorradorItem(s){
  const act={n:parseInt(s.informeAct&&s.informeAct.n,10)||0,nombre:String((s.informeAct&&s.informeAct.nombre)||'')};
  const k=parseInt(s.k,10)||1;
  const fid=String(s.driveFileId||'');
  const lbl='Act '+act.n+' — '+act.nombre+' · soporte '+k;
  const link=String(s.driveLink||'');
  const prev=String(s.previewLink||link);
  return{
    id:'sf_b_'+fid,nombre:s.nombre||s.driveFilename||lbl,blob:null,blobUrl:'',tipo:s.tipo||'',esAnexo:true,
    state:'uploaded',pct:100,driveFileId:fid,driveLink:link,previewLink:prev,driveFilename:s.driveFilename||'',error:'',
    informeAct:act,informeSoporteK:k,borrador:true,
    uploaded:{fileId:fid,driveFileId:fid,driveLink:link,previewLink:prev,driveFilename:s.driveFilename||'',nombre:lbl,labelAnexo:lbl,
      informeAct:act,informeSoporteK:k,driveEstado:'revision',driveInstitutional:true,tipo:'anexo_respuesta',es_anexo:true}
  };
}
function informeBorradorQuitarDeStaging(){
  if(typeof sstFileStagingCtx!=='function')return;
  const ck=entregaRespFileCtxKey();
  const ctx=sstFileStagingCtx(ck);
  const antes=(ctx.anexos||[]).length;
  ctx.anexos=(ctx.anexos||[]).filter(function(a){return a&&!a.borrador;});
  if(ctx.anexos.length!==antes&&typeof sstFileRefreshCtxLists==='function')sstFileRefreshCtxLists(ck,'entrega-resp-anexos-list');
}
function informeBorradorBannerUi(){
  const el=document.getElementById('entrega-inf-borrador');
  if(!el)return;
  const b=informeBorradorActual();
  if(!b){el.innerHTML='';return;}
  const n=(b.soportes||[]).length;
  const f=String(b.actualizado||'').slice(0,10);
  el.innerHTML='<div style="margin:2px 0 8px;padding:8px 10px;border:1px solid #b6d4fe;background:#f0f7ff;border-radius:var(--r);font-size:12px">'+
    '💾 <strong>Borrador del informe N° '+escAttr(String(b.n||''))+'</strong>'+(f?' · guardado '+fmtF(f):'')+' · '+n+' soporte'+(n===1?'':'s')+
    '. Siga agregando soportes y guárdelos; al tener todo, adjunte el informe y pulse Entregar.'+
    '<div style="margin-top:6px"><button type="button" class="btn bsm bd2" onclick="descartarBorradorInforme()">🗑 Descartar borrador</button></div></div>';
}
/** Carga en el formulario el borrador del contrato elegido (periodo fijo y soportes ya en Drive). */
function informeBorradorAplicarUi(){
  if(typeof sstFileStagingCtx!=='function')return;
  const ck=entregaRespFileCtxKey();
  const ctx=sstFileStagingCtx(ck);
  ctx.anexos=(ctx.anexos||[]).filter(function(a){return a&&!a.borrador;});
  const b=entregaRespEsInforme()?informeBorradorActual():null;
  // Con borrador se fija N°/periodo del informe; las fechas del contrato siguen editables
  ['entrega-inf-n','entrega-inf-desde','entrega-inf-hasta'].forEach(function(id){
    const el=document.getElementById(id);
    if(el)el.disabled=!!b;
  });
  ['entrega-inf-inicio','entrega-inf-fin'].forEach(function(id){
    const el=document.getElementById(id);
    if(el)el.disabled=false;
  });
  if(b){
    const set=function(id,val){const el=document.getElementById(id);if(el)el.value=val;};
    set('entrega-inf-n',b.n);
    set('entrega-inf-desde',b.desde||'');
    set('entrega-inf-hasta',b.hasta||'');
    if(b.inicio)set('entrega-inf-inicio',b.inicio);
    if(b.fin)set('entrega-inf-fin',b.fin);
    (b.soportes||[]).forEach(function(s){if(s&&s.driveFileId)ctx.anexos.push(informeBorradorItem(s));});
    ctx.anexos.sort(function(x,y){
      const ax=(x&&x.informeAct&&parseInt(x.informeAct.n,10))||0,ay=(y&&y.informeAct&&parseInt(y.informeAct.n,10))||0;
      return ax-ay||((x&&x.informeSoporteK)||0)-((y&&y.informeSoporteK)||0);
    });
  }
  if(typeof sstFileRefreshCtxLists==='function')sstFileRefreshCtxLists(ck,'entrega-resp-anexos-list');
  informeBorradorBannerUi();
}
async function informeBorradorGuardarDesdeStaging(key,inf,prev){
  const ctx=sstFileStagingCtx(entregaRespFileCtxKey());
  const sop=(ctx.anexos||[]).filter(function(a){return a&&a.borrador&&a.driveFileId;}).map(function(a){
    return{driveFileId:a.driveFileId,driveLink:a.driveLink||'',previewLink:a.previewLink||'',driveFilename:a.driveFilename||'',
      nombre:a.nombre||'',tipo:a.tipo||'',informeAct:{n:a.informeAct.n,nombre:a.informeAct.nombre},k:a.informeSoporteK||1};
  });
  const ahora=new Date().toISOString();
  const b=sop.length?{
    key:key,responsable:String(responsableActivo||'').trim(),numero:inf.numero,contratista:inf.contratista||String(responsableActivo||'').trim(),
    inicio:inf.inicio||'',fin:inf.fin||'',anio:inf.anio||String(inf.inicio||'').slice(0,4),n:inf.n,desde:inf.desde||'',hasta:inf.hasta||'',
    creado:(prev&&prev.creado)||ahora,actualizado:ahora,soportes:sop
  }:null;
  await informeBorradorPersistir(key,b);
}
async function guardarBorradorInforme(){
  if(!entregaRespEsInforme())return;
  if(!responsableActivo){notif('Seleccione su nombre como responsable','err');return;}
  const inf=collectEntregaInforme();
  const errInf=validarInformeContrato(inf,entregaInformeContratosActuales());
  if(errInf){notif(errInf,'err');return;}
  const ck=entregaRespFileCtxKey();
  const ctx=sstFileStagingCtx(ck);
  const nuevos=(ctx.anexos||[]).filter(function(a){return a&&!a.borrador&&a.blob;});
  if(nuevos.some(function(a){return !a.informeAct;})){
    notif('Cada soporte debe indicar su actividad: quítelo y cárguelo de nuevo con «📎 Soportes +»','err');
    return;
  }
  if(!nuevos.length){notif('Agregue soportes con «📎 Soportes +» para guardarlos en el borrador','err');return;}
  const okAuth=typeof sstSolicitarGmailParaAdjuntar==='function'?await sstSolicitarGmailParaAdjuntar():true;
  if(!okAuth){notif('Conecte Gmail/Drive para guardar el borrador','err');return;}
  const key=informeBorradorKey(responsableActivo,inf.numero);
  const prev=(window._informesBorradores||{})[key]||null;
  const eDrive={_exp:'INFORME',_fecha:typeof hoy==='function'?hoy():'',_depto:'guaviare',_sin_expediente:true,_pn_nombre:'Sin expediente',
    _contrato_informe:inf,_drive_folder_id:'',_drive_folder_link:''};
  const kMax={};
  (ctx.anexos||[]).forEach(function(a){
    if(a&&a.borrador&&a.informeAct){const kn=String(a.informeAct.n);kMax[kn]=Math.max(kMax[kn]||0,parseInt(a.informeSoporteK,10)||0);}
  });
  if(typeof sstCargaShow==='function')sstCargaShow({title:'Guardando borrador',message:'Subiendo soportes a Drive…',sub:'0 de '+nuevos.length+' archivos',pct:0});
  let subidos=0,errUp=null;
  for(let i=0;i<nuevos.length;i++){
    const it=nuevos[i];
    const kn=String(it.informeAct.n);
    const k=(kMax[kn]||0)+1;
    if(typeof sstCargaProgress==='function')sstCargaProgress(Math.round((i/nuevos.length)*90),'Subiendo «'+(it.nombre||'archivo')+'» ('+(i+1)+' de '+nuevos.length+')…');
    try{
      const up=await driveUploadExpedienteActividad(it.blob,it.nombre,it.tipo,eDrive,{id:'_borrador_'},responsableActivo,'revision',
        {esAnexo:true,informeAct:it.informeAct,informeSoporteK:k});
      kMax[kn]=k;
      const b=informeBorradorItem({driveFileId:up.driveFileId||up.fileId,driveLink:up.driveLink,previewLink:up.previewLink,
        driveFilename:up.driveFilename||up.nombre,nombre:it.nombre,tipo:it.tipo,informeAct:it.informeAct,k:k});
      Object.assign(it,{state:'uploaded',pct:100,driveFileId:b.driveFileId,driveLink:b.driveLink,previewLink:b.previewLink,
        driveFilename:b.driveFilename,informeSoporteK:k,uploaded:b.uploaded,borrador:true});
      subidos++;
    }catch(err){errUp=err;console.warn('guardarBorradorInforme drive:',err);break;}
  }
  if(subidos){
    if(typeof sstCargaProgress==='function')sstCargaProgress(95,'Guardando borrador…');
    try{await informeBorradorGuardarDesdeStaging(key,inf,prev);}
    catch(errFs){
      console.warn('guardarBorradorInforme firestore:',errFs);
      if(typeof sstCargaHide==='function')sstCargaHide();
      notif('Los soportes quedaron en Drive, pero no se pudo guardar el borrador. Intente de nuevo.','err');
      return;
    }
  }
  if(typeof sstCargaDone==='function')sstCargaDone({holdMs:220});
  else if(typeof sstCargaHide==='function')sstCargaHide();
  const sel=document.getElementById('entrega-inf-contrato');
  if(sel&&!Array.from(sel.options).some(function(o){return o.value===inf.numero;})){
    const box=document.getElementById('entrega-resp-informe-box');
    if(box){box.innerHTML=htmlEntregaInformeBox();const s2=document.getElementById('entrega-inf-contrato');if(s2)s2.value=inf.numero;}
    entregaInformeOnContratoChange();
  }else informeBorradorAplicarUi();
  if(errUp)notif('Se guardaron '+subidos+' de '+nuevos.length+' soportes. No se pudo subir «'+(nuevos[subidos].nombre||'archivo')+'»: '+String(errUp.message||errUp).slice(0,90),'err');
  else notif('💾 Borrador guardado ('+subidos+' soporte'+(subidos===1?'':'s')+' nuevo'+(subidos===1?'':'s')+')'+(ctx.main?'. El informe se sube al pulsar Entregar.':''),'ok');
}
/** Tras quitar un soporte del borrador (ya eliminado de Drive): actualizar el registro. */
function informeBorradorOnQuitar(){
  const b=informeBorradorActual();
  if(!b)return;
  informeBorradorGuardarDesdeStaging(b.key||informeBorradorKey(responsableActivo,b.numero),b,b)
    .then(function(){informeBorradorAplicarUi();})
    .catch(function(err){console.warn('informeBorradorOnQuitar:',err);notif('No se pudo actualizar el borrador','err');});
}
async function descartarBorradorInforme(){
  const b=informeBorradorActual();
  if(!b)return;
  const n=(b.soportes||[]).length;
  if(!confirm('¿Descartar el borrador del informe N° '+b.n+'? Se eliminarán de Drive sus '+n+' soporte'+(n===1?'':'s')+'.'))return;
  const okAuth=typeof sstSolicitarGmailParaAdjuntar==='function'?await sstSolicitarGmailParaAdjuntar():true;
  if(!okAuth){notif('Conecte Gmail/Drive para descartar el borrador','err');return;}
  for(const s of (b.soportes||[])){
    if(s&&s.driveFileId&&typeof driveDeleteInstitutional==='function'){
      try{await driveDeleteInstitutional(s.driveFileId);}catch(err){console.warn('descartar borrador drive:',err);}
    }
  }
  try{await informeBorradorPersistir(b.key||informeBorradorKey(responsableActivo,b.numero),null);}
  catch(err){console.warn('descartarBorradorInforme:',err);notif('No se pudo descartar el borrador','err');return;}
  informeBorradorAplicarUi();
  entregaInformeAplicarSugerencia();
  notif('Borrador descartado','ok');
}
/** Al entregar el informe, sus soportes pasan a la actividad: el registro del borrador ya no aplica. */
function informeBorradorCerrarTrasEntrega(t){
  if(!t||!t.informeContrato||!t.informeContrato.numero)return;
  const key=informeBorradorKey(responsableActivo||t.responsable,t.informeContrato.numero);
  informeBorradorPersistir(key,null).catch(function(err){console.warn('informeBorradorCerrarTrasEntrega:',err);});
}
window.guardarBorradorInforme=guardarBorradorInforme;
window.descartarBorradorInforme=descartarBorradorInforme;
window.informeBorradorOnQuitar=informeBorradorOnQuitar;
window.informeBorradorCerrarTrasEntrega=informeBorradorCerrarTrasEntrega;
// ── Corrección de informe (Por corregir): la nueva entrega parte de los archivos de la última entrega ──
/** Informe en Por corregir o «corregir aún sin revisión» (Por verificar): precargar última entrega. */
function informeCorreccionAplica(t){
  if(!t||!t.informeContrato||typeof estadoTask!=='function')return false;
  if(estadoTask(t)==='Por corregir')return true;
  return typeof taskPuedeCorregirSinRevision==='function'&&taskPuedeCorregirSinRevision(t);
}
function htmlInformeCorreccionResumen(t){
  const ic=(t&&t.informeContrato)||{};
  const precarga=typeof entregaCorreccionAplica==='function'?entregaCorreccionAplica(t):informeCorreccionAplica(t);
  return'<div style="padding:10px;border:1px solid var(--bd);border-radius:var(--r);background:var(--sf2);margin-bottom:10px">'+
    '<div style="font-size:12px;font-weight:700;margin-bottom:4px">📑 Informe de contrato</div>'+
    '<div style="font-size:12px">Contrato N° <strong>'+escAttr(String(ic.numero||''))+'</strong> · Informe N° <strong>'+escAttr(String(ic.n||''))+'</strong> · Periodo '+fmtF(ic.desde)+' a '+fmtF(ic.hasta)+'</div>'+
    (precarga
      ?'<div style="font-size:11px;color:var(--tx3);margin-top:6px">Se cargaron los archivos de la última entrega. Quite (🗑) los que deba corregir —se eliminan de Drive—, '+
        'agregue soportes con «📎 Soportes +» o reemplace el informe con «📄 Cargar informe», y pulse Enviar nueva entrega.</div>'
      :'')+
  '</div>';
}
/** Actividad a reentregar: Por corregir, o Por verificar antes de que el encargado revise (corrección voluntaria). */
function entregaCorreccionAplica(t){
  if(!t||t.eliminada||typeof estadoTask!=='function')return false;
  if(estadoTask(t)==='Por corregir')return true;
  return typeof taskPuedeCorregirSinRevision==='function'&&taskPuedeCorregirSinRevision(t);
}
/** ¿Cuenta como anexo de entrega (informe / PQRSD / trámite / act. libre)? */
function entregaCorreccionEsAnexo(s){
  return !!(s&&(s.informe_act||s.es_anexo===true||s.tipo==='anexo_respuesta'
    ||(typeof soporteEsAnexoEntrega==='function'&&soporteEsAnexoEntrega(s))
    ||(typeof _pqrsDocEsAnexoRespuesta==='function'&&_pqrsDocEsAnexoRespuesta(s))));
}
/** PQRSD: documentos del workflow como soportes de precarga (lote = entrega_n). */
function entregaCorreccionSoportesDesdePqrsWf(t){
  if(!t||typeof getExpById!=='function'||typeof getPqrsWorkflow!=='function')return[];
  if(typeof taskEsAtenderPqrs!=='function')return[];
  const e=getExpById(t.exp||t.codigo);
  if(!e||!taskEsAtenderPqrs(t,e))return[];
  const wf=getPqrsWorkflow(e)||{};
  return (wf.documentos||[]).filter(function(d){
    if(!d||!(d.fileId||d.driveFileId||d.driveLink||d.url))return false;
    if(d.corr_descartado||d.anexo_quitado_correccion||d.excluido_notif)return false;
    if(d.tipo==='soporte_notificacion'||d.tipo==='soporte_respuesta'||d.tipo==='notificacion_soporte')return false;
    if(d.tipo==='oficio_firmado'||d.notificado===true)return false;
    if(typeof soporteEsDocRadicacion==='function'&&soporteEsDocRadicacion(d))return false;
    if(typeof soporteEsDocumentoNotificado==='function'&&soporteEsDocumentoNotificado(d))return false;
    if(typeof soporteEsDocumentoFirmado==='function'&&soporteEsDocumentoFirmado(d))return false;
    if(typeof esSoporteEnvioCorreoItem==='function'&&esSoporteEnvioCorreoItem(d))return false;
    return true;
  }).map(function(d,i){
    const fid=String(d.fileId||d.driveFileId||'');
    const link=String(d.driveLink||d.url||d.previewLink||'');
    const esAn=entregaCorreccionEsAnexo(d);
    const nEnt=Number(d.entrega_n)||0;
    return{
      id:d.id||('pqrs_corr_'+fid+'_'+i),
      driveFileId:fid,fileId:fid,
      driveLink:link,url:link,
      previewLink:String(d.previewLink||d.preview||link),
      preview:String(d.preview||d.previewLink||link),
      driveFilename:String(d.driveFilename||d.nombre||''),
      label:String(d.nombre||d.label||d.driveFilename||''),
      mime:d.mime||'',
      es_anexo:esAn,
      tipo:esAn?'anexo_respuesta':(d.tipo||'drive'),
      anexo_n:d.anexo_n||null,
      loteEntrega:nEnt?('wf_ent_'+String(nEnt).padStart(4,'0')):(d.loteEntrega||''),
      driveEstado:d.driveEstado||'',
      version_historial:!!d.version_historial
    };
  });
}
/** Archivos de la última entrega (informe, trámite, act. sin expediente o PQRSD).
 *  Si en una reentrega solo se regeneró el principal, los anexos pueden seguir en un lote /
 *  entrega_n anterior (visibles en @): se reincorporan a «Nueva entrega». */
function entregaCorreccionSoportesPrevios(t){
  const filtroBase=function(s){
    if(!s||!(s.driveFileId||s.fileId||s.driveLink||s.url)||s.corr_descartado)return false;
    if(s.anexo_quitado_correccion)return false;
    if(s.tipo==='soporte_notificacion'||s.tipo==='soporte_respuesta'||s.tipo==='notificacion_soporte')return false;
    if(typeof soporteEsDocRadicacion==='function'&&soporteEsDocRadicacion(s))return false;
    if(typeof soporteEsDocumentoNotificado==='function'&&soporteEsDocumentoNotificado(s))return false;
    if(typeof soporteEsDocumentoFirmado==='function'&&soporteEsDocumentoFirmado(s))return false;
    if(typeof esSoporteEnvioCorreoItem==='function'&&esSoporteEnvioCorreoItem(s))return false;
    return !!(s.driveFileId||s.fileId);
  };
  const seenFid=new Set();
  const cand=[];
  function addCand(s){
    if(!filtroBase(s))return;
    const fid=String(s.driveFileId||s.fileId||'').toLowerCase();
    if(fid){
      if(seenFid.has(fid))return;
      seenFid.add(fid);
    }
    cand.push(s);
  }
  ((t&&t.soportes)||[]).forEach(addCand);
  // PQRSD: wf.documentos es fuente de verdad (anexos de entrega_n previa si solo se regeneró el oficio)
  entregaCorreccionSoportesDesdePqrsWf(t).forEach(addCand);
  const esAnexo=entregaCorreccionEsAnexo;
  const loteRank=function(l){
    const m=String(l||'').match(/(\d+)$/);
    return m?parseInt(m[1],10):0;
  };
  const mains=cand.filter(function(s){return !esAnexo(s);});
  const anexos=cand.filter(esAnexo);
  // Lote / entrega más reciente (lot_200, L2, wf_ent_0002…); no reactivar un principal de entrega anterior
  let maxRank=0;
  cand.forEach(function(s){const r=loteRank(s&&s.loteEntrega);if(r>maxRank)maxRank=r;});
  let lastMain=null;
  if(mains.length){
    const delUlt=maxRank
      ?mains.filter(function(s){return loteRank(s.loteEntrega)===maxRank;})
      :mains.slice();
    if(delUlt.length)lastMain=delUlt[delUlt.length-1];
  }
  const loteMain=lastMain&&lastMain.loteEntrega?String(lastMain.loteEntrega):'';
  let anexosUsar=loteMain
    ?anexos.filter(function(a){return String(a.loteEntrega||'')===loteMain;})
    :[];
  // 2ª+ corrección: principal nuevo en el último lote; anexos pueden quedar en el anterior
  if(!anexosUsar.length&&anexos.length){
    let maxA=0;
    anexos.forEach(function(a){const r=loteRank(a.loteEntrega);if(r>maxA)maxA=r;});
    if(maxA)anexosUsar=anexos.filter(function(a){return loteRank(a.loteEntrega)===maxA;});
    else anexosUsar=anexos.slice();
  }
  const seen=new Set();
  const out=[];
  function push(s){
    if(!s)return;
    const fid=String(s.driveFileId||s.fileId||'');
    if(fid){
      if(seen.has(fid))return;
      seen.add(fid);
    }
    out.push(s);
  }
  push(lastMain);
  anexosUsar.forEach(push);
  if(out.length)return out;
  return typeof getSoportesUltimaEntrega==='function'?getSoportesUltimaEntrega({soportes:cand}):cand;
}
/** Ítem de staging «ya en Drive» a partir de un soporte de la entrega devuelta. */
function informeCorreccionItem(s,expId,taskId){
  const fid=String(s.driveFileId||s.fileId||'');
  const link=String(s.driveLink||s.url||'');
  const prev=String(s.previewLink||s.preview||link);
  // Al devolver, Drive lo renombró «Por corregir …»: el archivo conservado vuelve a la entrega vigente
  const fname=String(s.driveFilename||'').replace(/^(acorregir|por corregir)[-_ ]+/i,'');
  const base={fileId:fid,driveFileId:fid,driveLink:link,previewLink:prev,driveFilename:fname,driveEstado:'revision',driveInstitutional:true};
  const it={
    id:'sf_c_'+fid,blob:null,blobUrl:'',tipo:s.mime||'',state:'uploaded',pct:100,
    driveFileId:fid,driveLink:link,previewLink:prev,driveFilename:fname,error:'',
    corrPrev:{expId:expId,taskId:taskId,soporteId:s.id||''}
  };
  if(s.informe_act){
    const act={n:parseInt(s.informe_act.n,10)||0,nombre:String(s.informe_act.nombre||'')};
    const m=String(s.label||'').match(/soporte (\d+)/i)||fname.match(/soporte (\d+)/i);
    const k=m?parseInt(m[1],10):1;
    const lbl='Act '+act.n+' — '+act.nombre+' · soporte '+k;
    return Object.assign(it,{nombre:fname||('soporte '+k),esAnexo:true,informeAct:act,informeSoporteK:k,
      uploaded:Object.assign(base,{nombre:lbl,labelAnexo:lbl,informeAct:act,informeSoporteK:k,tipo:'anexo_respuesta',es_anexo:true,anexo_n:s.anexo_n||null})});
  }
  if(typeof soporteEsAnexoEntrega==='function'&&soporteEsAnexoEntrega(s)){
    const lblA=String(s.label||'').replace(/\s*·\s*por corregir/i,'').trim()||('Anexo '+(s.anexo_n||''));
    return Object.assign(it,{nombre:fname||lblA,esAnexo:true,
      uploaded:Object.assign(base,{nombre:lblA,labelAnexo:lblA,tipo:'anexo_respuesta',es_anexo:true,anexo_n:s.anexo_n||null})});
  }
  return Object.assign(it,{nombre:fname||'Documento principal',esAnexo:false,
    uploaded:Object.assign(base,{nombre:'Documento principal',labelPrincipal:'Documento principal',tipo:'drive'})});
}
/** Precarga documento principal y anexos de la entrega devuelta en la ventana de nueva entrega.
 *  opts.ctxKey / opts.anexosListId: ventana PQRSD (por defecto, la de actividad). */
function informeCorreccionPrecargar(expId,taskId,opts){
  opts=opts||{};
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  if(!entregaCorreccionAplica(t)||typeof sstFileStagingCtx!=='function')return;
  const ck=opts.ctxKey||(typeof sstFileEnviarCtxKey==='function'?sstFileEnviarCtxKey(expId,taskId):'');
  if(!ck)return;
  const ctx=sstFileStagingCtx(ck);
  if(!Array.isArray(ctx.anexos))ctx.anexos=[];
  entregaCorreccionSoportesPrevios(t).forEach(function(s){
    const it=informeCorreccionItem(s,expId,taskId);
    if(it.esAnexo)ctx.anexos.push(it);
    else if(!ctx.main)ctx.main=it;
  });
  ctx.anexos.sort(function(x,y){
    const ax=(x&&x.informeAct&&parseInt(x.informeAct.n,10))||0,ay=(y&&y.informeAct&&parseInt(y.informeAct.n,10))||0;
    return ax-ay||((x&&x.informeSoporteK)||0)-((y&&y.informeSoporteK)||0);
  });
  if(typeof sstFileRefreshCtxLists==='function')sstFileRefreshCtxLists(ck,opts.anexosListId||'enviar-anexos-list');
}
/** Al quitar un documento de la entrega devuelta, queda «por corregir» para el encargado.
 *  No se borra de Drive hasta que el encargado apruebe la última entrega.
 *  También marca el mismo archivo en wf.documentos (PQRSD) para que no vuelva al firmar/notificar. */
function informeCorreccionOnQuitar(it){
  const c=it&&it.corrPrev;
  const fid=String((it&&(it.driveFileId||it.fileId))||'').trim();
  if(!c||!fid||typeof mutateTask!=='function')return;
  mutateTask(c.expId,c.taskId,function(t){
    (t.soportes||[]).forEach(function(s){
      if(!s||String(s.driveFileId||s.fileId||'')!==fid)return;
      s.corr_descartado=true;
      s.activo=false;
      s.driveEstado='acorregir';
      s.version_historial=true;
      if(s.label&&!/por corregir/i.test(String(s.label||'')))
        s.label=String(s.label)+' · por corregir';
    });
    const e=typeof getExpById==='function'?getExpById(c.expId):null;
    if(e&&typeof getPqrsWorkflow==='function'){
      const wf=getPqrsWorkflow(e)||{};
      let changed=false;
      (wf.documentos||[]).forEach(function(d){
        if(!d||String(d.fileId||d.driveFileId||'')!==fid)return;
        d.corr_descartado=true;
        d.driveEstado='acorregir';
        d.version_historial=true;
        d.conservar_version=true;
        if(d.nombre&&!/por corregir/i.test(String(d.nombre||'')))
          d.nombre=String(d.nombre)+' · por corregir';
        changed=true;
      });
      if(changed&&typeof setPqrsWorkflow==='function')setPqrsWorkflow(e,{documentos:wf.documentos||[]});
    }
  });
}
/** Tras traslado en revisión: precarga la entrega del responsable anterior (como anexos/principal ya en Drive). */
function entregaTrasladoAnexosPrecargar(expId,taskId,opts){
  opts=opts||{};
  const t=typeof getTaskAny==='function'?getTaskAny(expId,taskId):null;
  if(!t||t.eliminada)return;
  if(typeof entregaCorreccionAplica==='function'&&entregaCorreccionAplica(t))return;
  if(typeof estadoTask==='function'&&estadoTask(t)==='Por corregir')return;
  const e=typeof getExpById==='function'?getExpById(expId):null;
  const items=typeof getAnexosTrasladoEntrega==='function'?getAnexosTrasladoEntrega(e,t)
    :((e&&e._pqrs_anexos_traslado_entrega)||(t.anexosTrasladoEntrega)||[]);
  if(!items.length||typeof sstFileStagingCtx!=='function')return;
  const ck=opts.ctxKey||(typeof sstFileEnviarCtxKey==='function'?sstFileEnviarCtxKey(expId,taskId):'');
  if(!ck)return;
  const ctx=sstFileStagingCtx(ck);
  if(!Array.isArray(ctx.anexos))ctx.anexos=[];
  items.forEach(function(a){
    if(!a)return;
    const fid=String(a.driveFileId||a.fileId||'');
    const link=String(a.url||a.preview||'');
    if(!fid&&!link)return;
    // Evitar duplicar si ya está en staging (p. ej. corrección)
    const ya=function(it){
      return it&&((fid&&String(it.driveFileId||'')===fid)||(link&&String(it.driveLink||it.previewLink||'')===link));
    };
    if(ya(ctx.main)||(ctx.anexos||[]).some(ya))return;
    const fname=String(a.label||'').replace(/^Entrega anterior\s*·\s*/i,'');
    const base={fileId:fid,driveFileId:fid,driveLink:link,previewLink:String(a.preview||link),driveFilename:fname,driveEstado:'revision',driveInstitutional:true};
    const it={
      id:'sf_tr_'+(fid||Math.random().toString(36).slice(2,8)),blob:null,blobUrl:'',tipo:a.mime||'',state:'uploaded',pct:100,
      driveFileId:fid,driveLink:link,previewLink:String(a.preview||link),driveFilename:fname,error:'',
      trasladoPrev:{expId:expId,taskId:taskId}
    };
    if(a.esPrincipal&&!ctx.main){
      ctx.main=Object.assign(it,{nombre:fname||'Documento principal',esAnexo:false,
        uploaded:Object.assign(base,{nombre:'Documento principal',labelPrincipal:'Documento principal',tipo:'drive'})});
    }else{
      const lblA=fname||('Anexo');
      ctx.anexos.push(Object.assign(it,{nombre:lblA,esAnexo:true,
        uploaded:Object.assign(base,{nombre:lblA,labelAnexo:lblA,tipo:'anexo_respuesta',es_anexo:true,anexo_n:a.anexo_n||null})}));
    }
  });
  if(typeof sstFileRefreshCtxLists==='function'){
    sstFileRefreshCtxLists(ck,opts.anexosListId||'enviar-anexos-list');
    if(opts.mainListId&&typeof sstFileRenderList==='function')sstFileRenderList(opts.mainListId,ck);
  }else if(typeof sstFileRenderList==='function'){
    if(opts.mainListId)sstFileRenderList(opts.mainListId,ck);
    if(opts.anexosListId)sstFileRenderList(opts.anexosListId,ck);
  }
}
window.entregaCorreccionAplica=entregaCorreccionAplica;
window.entregaCorreccionEsAnexo=entregaCorreccionEsAnexo;
window.entregaCorreccionSoportesDesdePqrsWf=entregaCorreccionSoportesDesdePqrsWf;
window.entregaCorreccionSoportesPrevios=entregaCorreccionSoportesPrevios;
window.informeCorreccionAplica=informeCorreccionAplica;
window.htmlInformeCorreccionResumen=htmlInformeCorreccionResumen;
window.informeCorreccionPrecargar=informeCorreccionPrecargar;
window.informeCorreccionOnQuitar=informeCorreccionOnQuitar;
window.entregaTrasladoAnexosPrecargar=entregaTrasladoAnexosPrecargar;
/** Máximos configurados por el administrador (null = sin límite). */
function getCriteriosInformes(){
  const c=(typeof recursosConfig!=='undefined'&&recursosConfig&&recursosConfig.criteriosInformes)||{};
  const n=function(v){
    if(v==null||v==='')return null;
    const x=parseInt(v,10);
    return isNaN(x)||x<0?null:x;
  };
  return{maxPrior:n(c.maxPrioritarias),maxUrgVenc:n(c.maxUrgVenc)};
}
/** Una actividad prioritaria y vencida cuenta en ambos criterios. Bloquea solo si supera el máximo. */
function informeCriteriosEvaluar(cands,crit,esPrior,esUrgVenc){
  const prior=[],urg=[];
  (cands||[]).forEach(function(t){
    if(!t||t.eliminada||t.informeContrato)return;
    if(esPrior(t))prior.push(t);
    if(esUrgVenc(t))urg.push(t);
  });
  const c=crit||{};
  const exPrior=c.maxPrior!=null&&prior.length>c.maxPrior?prior.length-c.maxPrior:0;
  const exUrg=c.maxUrgVenc!=null&&urg.length>c.maxUrgVenc?urg.length-c.maxUrgVenc:0;
  return{prior:prior,urg:urg,exPrior:exPrior,exUrg:exUrg,bloquea:exPrior>0||exUrg>0};
}
/** Actividades del responsable en Por ejecutar, Prioritarias, Por revisar y Por corregir. */
function informeCriteriosCandidatas(){
  if(typeof getTareasResponsableActivo!=='function'||typeof filtrarActividadesPorEstado!=='function')return[];
  const list=getTareasResponsableActivo();
  let out=[];
  ['pend','prior','porver','porcorr'].forEach(function(f){
    try{out=mergeActividadLists(out,filtrarActividadesPorEstado(list,f));}catch(err){console.warn('criterios informe:',f,err);}
  });
  return out;
}
function informeCriteriosResponsableActual(){
  const crit=getCriteriosInformes();
  if(crit.maxPrior==null&&crit.maxUrgVenc==null)return{bloquea:false,prior:[],urg:[],exPrior:0,exUrg:0,crit:crit};
  const r=informeCriteriosEvaluar(informeCriteriosCandidatas(),crit,
    function(t){
      return !!t.prioritaria&&!(typeof taskPrioridadMarcadoresResueltos==='function'&&taskPrioridadMarcadoresResueltos(t));
    },
    function(t){
      return (typeof taskEsPrioridadCriticaVencimiento==='function'&&taskEsPrioridadCriticaVencimiento(t))
        ||(typeof taskActividadVencida==='function'&&taskActividadVencida(t))
        ||(typeof esNotifAsignadaVencida==='function'&&esNotifAsignadaVencida(t));
    });
  r.crit=crit;
  return r;
}
function cerrarBloqueoInformeCriterios(){
  const ov=document.getElementById('informe-crit-overlay');
  if(ov)ov.style.display='none';
}
function mostrarBloqueoInformeCriterios(r){
  let ov=document.getElementById('informe-crit-overlay');
  if(!ov){
    ov=document.createElement('div');
    ov.id='informe-crit-overlay';
    ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px';
    ov.onclick=function(ev){if(ev.target===ov)cerrarBloqueoInformeCriterios();};
    document.body.appendChild(ov);
  }
  const filas=function(arr){
    return'<ul style="margin:6px 0 0;padding-left:18px;font-size:12px;line-height:1.5">'+arr.map(function(t){
      const ref=t.exp||t.codigo||'';
      const est=typeof estadoTaskLabel==='function'?estadoTaskLabel(t):(t.estado||'');
      const v=typeof taskVenceEfectivo==='function'?(taskVenceEfectivo(t)||t.vence):t.vence;
      return'<li><strong>'+escAttr(ref)+'</strong> — '+escAttr(t.actividad||t.desc||'Actividad')+
        ' <span style="color:var(--tx3)">· '+escAttr(est)+(v?' · vence '+fmtF(v):'')+'</span></li>';
    }).join('')+'</ul>';
  };
  const bloque=function(tit,arr,max,exceso){
    return'<div style="margin-top:12px;padding:8px 10px;border:1px solid #f5c2c7;background:#fff5f5;border-radius:var(--r)">'+
      '<div style="font-size:12px"><strong>'+tit+':</strong> tiene <strong>'+arr.length+'</strong> y el máximo permitido es <strong>'+max+'</strong>. '+
      'Atienda al menos <strong>'+exceso+'</strong> para poder entregar el informe.</div>'+filas(arr)+'</div>';
  };
  let h='<div style="background:var(--sf,#fff);color:var(--tx);border-radius:10px;max-width:560px;width:100%;max-height:80vh;overflow:auto;padding:16px;box-shadow:0 10px 30px rgba(0,0,0,.25)">';
  h+='<div style="font-size:14px;font-weight:700">⛔ Aún no puede entregar el informe</div>';
  h+='<div style="font-size:12px;color:var(--tx2);margin-top:4px">Supera el máximo de actividades pendientes definido para entregar informes de contrato.</div>';
  if(r.exPrior>0)h+=bloque('Prioritarias ⚡',r.prior,r.crit.maxPrior,r.exPrior);
  if(r.exUrg>0)h+=bloque('Urgentes 🔥 y vencidas',r.urg,r.crit.maxUrgVenc,r.exUrg);
  h+='<div style="font-size:12px;color:var(--tx2);margin-top:10px">Mientras tanto puede seguir cargando soportes con «💾 Guardar borrador».</div>';
  h+='<div style="text-align:right;margin-top:14px"><button type="button" class="btn bsm bp" onclick="cerrarBloqueoInformeCriterios()">Entendido</button></div></div>';
  ov.innerHTML=h;
  ov.style.display='flex';
}
/** true si puede entregar; si no, muestra la ventana con las actividades a atender. */
function informeCriteriosPermiteEntregar(){
  let r=null;
  try{r=informeCriteriosResponsableActual();}catch(err){console.warn('criterios informe:',err);return true;}
  if(!r||!r.bloquea)return true;
  mostrarBloqueoInformeCriterios(r);
  return false;
}
window.cerrarBloqueoInformeCriterios=cerrarBloqueoInformeCriterios;
window.informeCriteriosPermiteEntregar=informeCriteriosPermiteEntregar;
window.entregaRespEsInforme=entregaRespEsInforme;
window.getCorreoInformesContrato=getCorreoInformesContrato;
window.informeContratoSiguiente=informeContratoSiguiente;
window.entregaInformeOnContratoChange=entregaInformeOnContratoChange;
window.entregaInformeAplicarSugerencia=entregaInformeAplicarSugerencia;

function entregaRespEsFlujoPqrs(){
  if(entregaRespEsInforme())return false;
  const pqrsNuevo=typeof isEntregaRespModoPqrsNuevo==='function'?isEntregaRespModoPqrsNuevo():false;
  if(pqrsNuevo)return true;
  const libre=!!((document.getElementById('entrega-resp-modo-libre')||{}).checked);
  if(libre)return false;
  const nuevo=typeof isEntregaRespModoNuevo==='function'?isEntregaRespModoNuevo():false;
  const expNum=String((document.getElementById('entrega-resp-exp')||{}).value||'').trim();
  const e=!nuevo&&!pqrsNuevo&&expNum&&typeof getExpById==='function'?getExpById(expNum):null;
  return !!(e&&((typeof esPqrsSecretaria==='function'&&esPqrsSecretaria(e))
    ||(typeof esTramitePqrs==='function'&&esTramitePqrs(e._tramite))));
}

/** Muestra campos PQRSD (respuesta + Drive PQRSD) al crear o entregar sobre PQRSD. */
function syncEntregaRespPqrsUi(){
  const nuevo=typeof isEntregaRespModoNuevo==='function'?isEntregaRespModoNuevo():!!((document.getElementById('entrega-resp-modo-nuevo')||{}).checked);
  const pqrsNuevo=typeof isEntregaRespModoPqrsNuevo==='function'?isEntregaRespModoPqrsNuevo():false;
  const expNum=String((document.getElementById('entrega-resp-exp')||{}).value||'').trim();
  const e=!nuevo&&!pqrsNuevo&&expNum&&typeof getExpById==='function'?getExpById(expNum):null;
  const esPqrsExistente=!!(e&&((typeof esPqrsSecretaria==='function'&&esPqrsSecretaria(e))
    ||(typeof esTramitePqrs==='function'&&esTramitePqrs(e._tramite))));
  const esPqrsFlujo=esPqrsExistente||pqrsNuevo;
  const box=document.getElementById('entrega-resp-pqrs-box');
  const tramFiles=document.getElementById('entrega-resp-tramite-files');
  if(tramFiles&&!tramFiles._tramiteFilesHtmlBackup)
    tramFiles._tramiteFilesHtmlBackup=tramFiles.innerHTML;
  if(box){
    if(esPqrsFlujo&&typeof renderPqrsEntregaCamposHtml==='function'){
      if(tramFiles){tramFiles.innerHTML='';tramFiles.style.display='none';}
      const eRender=esPqrsExistente?e:{_tipo_solicitud:'solicitud PQRSD'};
      box.innerHTML=renderPqrsEntregaCamposHtml(eRender,{modo:'responsable'});
      box.style.display='';
      setTimeout(function(){
        if(typeof initPqrsEntregaArchivosPick==='function')initPqrsEntregaArchivosPick();
        if(typeof pqrsEntregaRefreshUi==='function')pqrsEntregaRefreshUi();
        if(typeof pqrsEntregaPrefillDesdeAlta==='function')pqrsEntregaPrefillDesdeAlta();
        else if(typeof ofiDocPqrsBindAltaCorreoPrefill==='function')ofiDocPqrsBindAltaCorreoPrefill();
        if(typeof syncEntregaRespRegistroUi==='function')syncEntregaRespRegistroUi();
        const cmtEl=document.getElementById('enviar-cmt-opcional');
        if(cmtEl)cmtEl.style.display='none';
      },40);
    }else{
      box.innerHTML='';
      box.style.display='none';
      const cmtEl2=document.getElementById('enviar-cmt-opcional');
      if(cmtEl2)cmtEl2.style.display='';
      if(tramFiles){
        if(tramFiles._tramiteFilesHtmlBackup)tramFiles.innerHTML=tramFiles._tramiteFilesHtmlBackup;
        tramFiles.style.display='';
      }
    }
  }
  if(typeof syncEntregaRespNotifCorreoUi==='function')syncEntregaRespNotifCorreoUi();
}

function entregaRespMunOptsHtml(dep,sel){
  if(typeof munOpts==='function')return munOpts(dep||(typeof nombreDeptoOperativo==='function'?nombreDeptoOperativo():''),sel||'');
  return '<option value="">— Municipio —</option>';
}

function htmlEntregaRespDir(prefix,ev){
  ev=ev||{};
  const depFijo=typeof nombreDeptoOperativo==='function'?nombreDeptoOperativo():'Guaviare';
  const mun=ev['_'+prefix+'_mun']||'';
  return '<input type="hidden" id="entrega-int-'+prefix+'-dep" value="'+escAttr(depFijo)+'">'+
    '<div class="fld"><label>Municipio</label><select id="entrega-int-'+prefix+'-mun" style="width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)">'+entregaRespMunOptsHtml(depFijo,mun)+'</select></div>'+
    '<div class="fld"><label>Vereda</label><input type="text" id="entrega-int-'+prefix+'-vereda" value="'+escAttr(ev['_'+prefix+'_vereda']||'')+'" style="width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)"></div>'+
    '<div class="fld"><label>Predio</label><input type="text" id="entrega-int-'+prefix+'-predio" value="'+escAttr(ev['_'+prefix+'_predio']||'')+'" style="width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)"></div>'+
    '<div class="fld"><label>Barrio</label><input type="text" id="entrega-int-'+prefix+'-barrio" value="'+escAttr(ev['_'+prefix+'_barrio']||'')+'" style="width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)"></div>'+
    '<div class="fld"><label>Dirección</label><input type="text" id="entrega-int-'+prefix+'-direccion" value="'+escAttr(ev['_'+prefix+'_direccion']||'')+'" style="width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)"></div>';
}

function syncEntregaRespAltaFormPorTramite(){
  const host=document.getElementById('entrega-resp-persona-host');
  if(!host)return;
  const tid=String((document.getElementById('entrega-resp-tramite')||{}).value||'').trim();
  host.innerHTML=htmlEntregaRespInteresadoBox(tid);
  syncEntregaRespInteresadoUi();
  if(typeof syncEntregaRespInfractoresUi==='function')syncEntregaRespInfractoresUi();
}

function htmlEntregaRespApoAut(ev){
  ev=ev||{};
  const inpStyle='width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)';
  return '<div style="margin-top:10px">'+
    '<label style="display:flex;align-items:center;gap:7px;font-size:12px;cursor:pointer;font-weight:500"><input type="checkbox" id="entrega-int-apoderado" onchange="syncEntregaRespInteresadoUi()" style="width:15px;height:15px;accent-color:var(--pu)"> Tiene apoderado <span style="font-weight:400;color:var(--tx2)">(abogado)</span></label>'+
    '<div id="entrega-int-apo-box" style="display:none;margin-top:8px"><div class="slbl" style="margin-bottom:6px;font-size:11px">Apoderado</div><div class="fg">'+
    '<div class="fld"><label>Nombre</label><input type="text" id="entrega-int-apo-nombre" placeholder="Buscar por nombre…" style="'+inpStyle+'"'+(typeof personSugAttrs==='function'?personSugAttrs('er-apo','nombre'):'')+'></div>'+
    '<div class="fld"><label>Identificación</label><input type="text" id="entrega-int-apo-identificacion" placeholder="Buscar por identificación…" style="'+inpStyle+'"'+(typeof personSugAttrs==='function'?personSugAttrs('er-apo','identificacion'):'')+'></div>'+
    '<div class="fld"><label>Correo</label><input type="email" id="entrega-int-apo-correo" style="'+inpStyle+'"></div>'+
    '<div class="fld"><label>Teléfono</label><input type="tel" id="entrega-int-apo-telefono" style="'+inpStyle+'"></div>'+
    htmlEntregaRespDir('apo',ev)+
    '</div></div>'+
    '<label style="display:flex;align-items:center;gap:7px;font-size:12px;cursor:pointer;font-weight:500;margin-top:10px"><input type="checkbox" id="entrega-int-autorizado" onchange="syncEntregaRespInteresadoUi()" style="width:15px;height:15px;accent-color:var(--bl)"> Tiene autorizado</label>'+
    '<div id="entrega-int-aut-box" style="display:none;margin-top:8px"><div class="slbl" style="margin-bottom:6px;font-size:11px">Autorizado</div><div class="fg">'+
    '<div class="fld"><label>Nombre</label><input type="text" id="entrega-int-aut-nombre" placeholder="Buscar por nombre…" style="'+inpStyle+'"'+(typeof personSugAttrs==='function'?personSugAttrs('er-aut','nombre'):'')+'></div>'+
    '<div class="fld"><label>Identificación</label><input type="text" id="entrega-int-aut-identificacion" placeholder="Buscar por identificación…" style="'+inpStyle+'"'+(typeof personSugAttrs==='function'?personSugAttrs('er-aut','identificacion'):'')+'></div>'+
    '<div class="fld"><label>Correo</label><input type="email" id="entrega-int-aut-correo" style="'+inpStyle+'"></div>'+
    '<div class="fld"><label>Teléfono</label><input type="tel" id="entrega-int-aut-telefono" style="'+inpStyle+'"></div>'+
    htmlEntregaRespDir('aut',ev)+
    '</div></div></div>';
}

function htmlEntregaRespInfractorCard(idx,pi){
  pi=pi||{};
  const inpStyle='width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)';
  const tipo=pi._pi_tipo_persona||pi.tipo||'natural';
  const pref='entrega-inf-'+idx;
  const dirNat={}; const dirEmp={};
  ['dep','mun','vereda','predio','barrio','direccion'].forEach(function(k){
    dirNat['_inf'+idx+'_'+k]=pi['_pi_'+k]||'';
    dirEmp['_infemp'+idx+'_'+k]=pi['_pi_emp_'+k]||'';
  });
  return '<div class="entrega-inf-card" data-inf-idx="'+idx+'" style="margin-top:10px;padding:10px;border:1px dashed var(--bd);border-radius:var(--r);background:var(--sf2)">'+
    '<div class="fx" style="justify-content:space-between;align-items:center;margin-bottom:6px">'+
      '<div class="slbl" style="margin:0;font-size:11px">Presunto infractor '+(idx+1)+'</div>'+
      (idx>0?'<button type="button" class="btn bsm bd2" onclick="entregaRespQuitarInfractor('+idx+')">Quitar</button>':'')+
    '</div>'+
    '<div class="fg"><div class="fld"><label>Tipo de persona</label><select id="'+pref+'-tipo" onchange="syncEntregaRespInfractorCard('+idx+')" style="'+inpStyle+'">'+
      '<option value="natural"'+(tipo==='natural'?' selected':'')+'>Persona natural</option>'+
      '<option value="juridica"'+(tipo==='juridica'?' selected':'')+'>Persona jurídica</option></select></div></div>'+
    '<div id="'+pref+'-natural" style="'+(tipo==='juridica'?'display:none':'')+'"><div class="fg">'+
      '<div class="fld"><label>Nombre</label><input type="text" id="'+pref+'-nombre" value="'+escAttr(pi._pi_nombre||pi.nombre||'')+'" style="'+inpStyle+'"></div>'+
      '<div class="fld"><label>Identificación</label><input type="text" id="'+pref+'-identificacion" value="'+escAttr(pi._pi_identificacion||pi.identificacion||'')+'" style="'+inpStyle+'"></div>'+
      '<div class="fld"><label>Correo</label><input type="email" id="'+pref+'-correo" value="'+escAttr(pi._pi_correo||pi.correo||'')+'" style="'+inpStyle+'"></div>'+
      '<div class="fld"><label>Teléfono</label><input type="tel" id="'+pref+'-telefono" value="'+escAttr(pi._pi_telefono||pi.telefono||'')+'" style="'+inpStyle+'"></div>'+
      htmlEntregaRespDir('inf'+idx,dirNat)+
    '</div></div>'+
    '<div id="'+pref+'-juridica" style="'+(tipo==='juridica'?'':'display:none')+'">'+
      '<div class="slbl" style="margin:.4rem 0;font-size:11px">Representante legal</div><div class="fg">'+
      '<div class="fld"><label>Nombre representante</label><input type="text" id="'+pref+'-rep-nombre" value="'+escAttr(pi._pi_rep_nombre||'')+'" style="'+inpStyle+'"></div>'+
      '<div class="fld"><label>Identificación</label><input type="text" id="'+pref+'-rep-identificacion" value="'+escAttr(pi._pi_rep_identificacion||'')+'" style="'+inpStyle+'"></div>'+
      '<div class="fld"><label>Correo</label><input type="email" id="'+pref+'-rep-correo" value="'+escAttr(pi._pi_rep_correo||'')+'" style="'+inpStyle+'"></div>'+
      '<div class="fld"><label>Teléfono</label><input type="tel" id="'+pref+'-rep-telefono" value="'+escAttr(pi._pi_rep_telefono||'')+'" style="'+inpStyle+'"></div>'+
      '</div><div class="slbl" style="margin:.4rem 0;font-size:11px">Empresa / entidad</div><div class="fg">'+
      '<div class="fld"><label>Razón social</label><input type="text" id="'+pref+'-empresa" value="'+escAttr(pi._pi_empresa||'')+'" style="'+inpStyle+'"></div>'+
      '<div class="fld"><label>NIT</label>'+(typeof htmlNitConDvField==='function'?htmlNitConDvField(pref+'-nit',{value:pi._pi_nit||'',placeholder:'NIT',style:inpStyle}):'<input type="text" id="'+pref+'-nit" value="'+escAttr(pi._pi_nit||'')+'" style="'+inpStyle+'">')+'</div>'+
      '<div class="fld"><label>Correo empresa</label><input type="email" id="'+pref+'-correo-emp" value="'+escAttr(pi._pi_correo_emp||'')+'" style="'+inpStyle+'"></div>'+
      '<div class="fld"><label>Teléfono empresa</label><input type="tel" id="'+pref+'-telefono-emp" value="'+escAttr(pi._pi_telefono_emp||'')+'" style="'+inpStyle+'"></div>'+
      htmlEntregaRespDir('infemp'+idx,dirEmp)+
    '</div></div></div>';
}

function htmlEntregaRespInteresadoBox(tramiteId){
  const tid=String(tramiteId||(document.getElementById('entrega-resp-tramite')||{}).value||'').trim();
  const esSanc=typeof esTramiteSancionatorio==='function'&&esTramiteSancionatorio(tid);
  const depto=typeof getDeptoOperativo==='function'?getDeptoOperativo():deptoActivo;
  const inpStyle='width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)';
  let h='<div style="margin-top:10px;padding:10px;border:1px solid var(--bd);border-radius:var(--r);background:var(--sf)">';
  h+='<div style="font-size:12px;font-weight:600;margin-bottom:8px;color:var(--bl)">Datos de Registro'+(tid?' · '+(typeof getTram==='function'&&getTram(tid)?escAttr(getTram(tid).nombre):escAttr(tid)):'')+'</div>';
  if(!tid){
    h+='<div style="font-size:12px;color:var(--tx3)">Seleccione el tipo de trámite para ver los campos a diligenciar (igual que en Registro).</div></div>';
    return h;
  }
  const tramObj=typeof getTram==='function'?getTram(tid):null;
  const subclases=(typeof getTramSubclases==='function')?getTramSubclases(tramObj):(tramObj&&Array.isArray(tramObj.subclases)?tramObj.subclases:[]);
  if(subclases.length){
    const lbl=(typeof getTramSubclaseLabel==='function')?getTramSubclaseLabel(tramObj):(tramObj&&tramObj.subclaseLabel)||'Clase / tipo';
    h+='<div class="fld" style="margin-bottom:8px"><label>'+escAttr(lbl)+' <span style="color:var(--rd)">*</span></label><select id="entrega-int-subclase" style="'+inpStyle+'">'+
      '<option value="">— Seleccione —</option>'+
      subclases.map(function(s){return '<option value="'+escAttr(s)+'">'+escAttr(s)+'</option>';}).join('')+
      '</select></div>';
  }
  if(esSanc){
    h+='<label style="display:flex;align-items:center;gap:7px;font-size:12px;cursor:pointer;font-weight:500;margin-bottom:8px"><input type="checkbox" id="entrega-int-qd-anonimo" onchange="syncEntregaRespInteresadoUi()" style="width:15px;height:15px;accent-color:var(--pu)"> Actúa como anónimo</label>';
    h+='<div id="entrega-int-qd-box"><div class="slbl" style="margin:.4rem 0 .35rem;font-size:11px">Quejoso / denunciante</div><div class="fg">'+
      '<div class="fld"><label>Nombre</label><input type="text" id="entrega-int-qd-nombre" placeholder="Buscar por nombre…" style="'+inpStyle+'"'+(typeof personSugAttrs==='function'?personSugAttrs('er-qd','nombre'):'')+'></div>'+
      '<div class="fld"><label>Identificación</label><input type="text" id="entrega-int-qd-identificacion" placeholder="Buscar por identificación…" style="'+inpStyle+'"'+(typeof personSugAttrs==='function'?personSugAttrs('er-qd','identificacion'):'')+'></div>'+
      '<div class="fld"><label>Correo</label><input type="email" id="entrega-int-qd-correo" style="'+inpStyle+'"></div>'+
      '<div class="fld"><label>Teléfono</label><input type="tel" id="entrega-int-qd-telefono" style="'+inpStyle+'"></div>'+
      htmlEntregaRespDir('qd',{})+
      '</div></div>';
    h+='<div id="entrega-int-infractores-wrap"><div class="fx" style="justify-content:space-between;align-items:center;gap:8px;margin-top:8px;flex-wrap:wrap">'+
      '<div class="slbl" style="margin:0;font-size:11px">Presuntos infractores</div>'+
      '<button type="button" class="btn bsm bp" onclick="entregaRespAddInfractor()">+ Añadir infractor</button></div>'+
      '<div id="entrega-int-infractores-list">'+htmlEntregaRespInfractorCard(0,{})+'</div></div>';
  }else{
    h+='<div class="fg"><div class="fld"><label>Tipo de persona</label><select id="entrega-int-tipo" onchange="syncEntregaRespInteresadoUi()" style="'+inpStyle+'"><option value="natural">Persona natural</option><option value="juridica">Persona jurídica</option></select></div></div>';
    h+='<div id="entrega-int-natural"><div class="slbl" style="margin:.4rem 0 .35rem;font-size:11px">Persona natural</div><div class="fg">'+
      '<div class="fld"><label>Nombre <span style="color:var(--rd)">*</span></label><input type="text" id="entrega-int-pn-nombre" placeholder="Buscar por nombre…" style="'+inpStyle+'"'+(typeof personSugAttrs==='function'?personSugAttrs('er-pn','nombre'):'')+'></div>'+
      '<div class="fld"><label>Identificación</label><input type="text" id="entrega-int-pn-identificacion" placeholder="Buscar por identificación…" style="'+inpStyle+'"'+(typeof personSugAttrs==='function'?personSugAttrs('er-pn','identificacion'):'')+'></div>'+
      '<div class="fld"><label>Correo</label><input type="email" id="entrega-int-pn-correo" style="'+inpStyle+'"></div>'+
      '<div class="fld"><label>Teléfono</label><input type="tel" id="entrega-int-pn-telefono" style="'+inpStyle+'"></div>'+
      htmlEntregaRespDir('pn',{})+
      '</div>'+
      '<label style="display:flex;align-items:center;gap:7px;font-size:12px;cursor:pointer;margin-top:8px"><input type="checkbox" id="entrega-int-est-com" onchange="syncEntregaRespInteresadoUi()" style="width:15px;height:15px;accent-color:var(--bl)"> Tiene establecimiento comercial</label>'+
      '<div id="entrega-int-ec" style="display:none;margin-top:8px"><div class="slbl" style="margin-bottom:6px;font-size:11px">Establecimiento comercial</div><div class="fg">'+
      '<div class="fld"><label>Nombre del negocio</label><input type="text" id="entrega-int-ec-nombre" style="'+inpStyle+'"></div>'+
      '<div class="fld"><label>Teléfono</label><input type="tel" id="entrega-int-ec-telefono" style="'+inpStyle+'"></div>'+
      '<div class="fld"><label>Correo</label><input type="email" id="entrega-int-ec-correo" style="'+inpStyle+'"></div>'+
      htmlEntregaRespDir('ec',{})+
      '</div></div></div>';
    h+='<div id="entrega-int-juridica" style="display:none"><div class="slbl" style="margin:.4rem 0 .35rem;font-size:11px">Representante legal</div><div class="fg">'+
      '<div class="fld"><label>Nombre representante</label><input type="text" id="entrega-int-pj-rep-nombre" placeholder="Buscar por nombre…" style="'+inpStyle+'"'+(typeof personSugAttrs==='function'?personSugAttrs('er-pj','rep_nombre'):'')+'></div>'+
      '<div class="fld"><label>Identificación</label><input type="text" id="entrega-int-pj-rep-identificacion" placeholder="Buscar por identificación…" style="'+inpStyle+'"'+(typeof personSugAttrs==='function'?personSugAttrs('er-pj','rep_identificacion'):'')+'></div>'+
      '<div class="fld"><label>Correo</label><input type="email" id="entrega-int-pj-rep-correo" style="'+inpStyle+'"></div>'+
      '<div class="fld"><label>Teléfono</label><input type="tel" id="entrega-int-pj-rep-telefono" style="'+inpStyle+'"></div>'+
      '</div><div class="slbl" style="margin:.5rem 0 .35rem;font-size:11px">Empresa</div><div class="fg">'+
      '<div class="fld"><label>Nombre / razón social <span style="color:var(--rd)">*</span></label><input type="text" id="entrega-int-pj-empresa" placeholder="Buscar por razón social…" style="'+inpStyle+'"'+(typeof personSugAttrs==='function'?personSugAttrs('er-pj','empresa'):'')+'></div>'+
      '<div class="fld"><label>NIT</label>'+(typeof htmlNitConDvField==='function'?htmlNitConDvField('entrega-int-pj-nit',{sugTarget:'er-pj',placeholder:'Buscar por NIT…',style:inpStyle}):'<input type="text" id="entrega-int-pj-nit" placeholder="Buscar por NIT…" style="'+inpStyle+'"'+(typeof personSugAttrs==='function'?personSugAttrs('er-pj','nit'):'')+'>')+'</div>'+
      '<div class="fld"><label>Correo</label><input type="email" id="entrega-int-pj-correo" style="'+inpStyle+'"></div>'+
      '<div class="fld"><label>Teléfono</label><input type="tel" id="entrega-int-pj-telefono" style="'+inpStyle+'"></div>'+
      htmlEntregaRespDir('pj',{})+
      '</div></div>';
  }
  h+=htmlEntregaRespApoAut({});
  if(!esModoResponsable())h+='<div class="fld" style="margin-top:10px"><label>Medio de notificación</label>'+
    '<select id="entrega-int-medio-notif" style="'+inpStyle+'">'+
    '<option value="">— No indica —</option>'+
    '<option value="correo">Correo</option>'+
    '<option value="fisica">Física / presencial</option>'+
    '<option value="whatsapp">WhatsApp</option>'+
    '<option value="aviso">Aviso</option>'+
    '<option value="otro">Otro</option></select></div>';
  h+='<div style="font-size:10px;color:var(--tx3);margin-top:8px">El encargado revisará y podrá corregir estos datos en Registro antes de confirmar el expediente.</div></div>';
  return h;
}

function _personSugLibrePortalId(field){
  if(field==='empresa')return'entrega-libre-int-empresa-sug';
  if(field==='dirigido')return'entrega-libre-int-dirigido-sug';
  return'entrega-libre-int-nombre-sug';
}

function entregaLibreEsComunicacionInterna(){
  return !!((document.getElementById('entrega-libre-com-interna')||{}).checked);
}

function entregaLibreIntTipo(){
  if(entregaLibreEsComunicacionInterna())return'interna';
  const r=document.querySelector('input[name="entrega-libre-int-tipo"]:checked');
  return r&&r.value==='juridica'?'juridica':'natural';
}

function syncEntregaLibreInteresadoUi(){
  const interna=entregaLibreEsComunicacionInterna();
  const tipoWrap=document.getElementById('entrega-libre-tipo-wrap');
  const intBox=document.getElementById('entrega-libre-int-box');
  const natBox=document.getElementById('entrega-libre-nat-box');
  const jurBox=document.getElementById('entrega-libre-jur-box');
  if(tipoWrap)tipoWrap.style.display=interna?'none':'';
  if(intBox)intBox.style.display=interna?'':'none';
  if(interna){
    if(natBox)natBox.style.display='none';
    if(jurBox)jurBox.style.display='none';
    hidePersonasSugLibre();
    setEntregaLibrePersonaRef(null);
    window._entregaLibreTipoPrev='interna';
    return;
  }
  const jur=entregaLibreIntTipo()==='juridica';
  if(natBox)natBox.style.display=jur?'none':'';
  if(jurBox)jurBox.style.display=jur?'':'none';
  hidePersonasSugLibre();
  if(window._entregaLibreTipoPrev&&window._entregaLibreTipoPrev!==entregaLibreIntTipo()){
    setEntregaLibrePersonaRef(null);
  }
  window._entregaLibreTipoPrev=entregaLibreIntTipo();
}

function toggleEntregaLibreComunicacionInterna(){
  syncEntregaLibreInteresadoUi();
  entregaLibreCorreoOnInput();
}

function entregaLibreCorreoOnInput(){
  const cb=document.getElementById('entrega-notif-correo');
  if(!(cb&&cb.checked))return;
  const toEl=document.getElementById('entrega-notif-email-to');
  if(!toEl||String(toEl.value||'').trim())return;
  if(typeof entregaNotifCorreosDefault==='function'){
    toEl.value=entregaNotifCorreosDefault(null,{sinExpediente:true})||'';
    if(typeof sstEmailChipsRefresh==='function')sstEmailChipsRefresh(toEl);
  }
}

function setEntregaLibreIntTipo(tipo){
  const val=tipo==='juridica'?'juridica':'natural';
  const r=document.querySelector('input[name="entrega-libre-int-tipo"][value="'+val+'"]');
  if(r)r.checked=true;
  syncEntregaLibreInteresadoUi();
}

function hidePersonasSugLibre(field){
  if(field){
    const portal=document.getElementById(_personSugLibrePortalId(field));
    if(portal){portal.style.display='none';portal.innerHTML='';}
    return;
  }
  hidePersonasSugLibre('nombre');
  hidePersonasSugLibre('empresa');
  hidePersonasSugLibre('dirigido');
}

function setEntregaLibrePersonaRef(p){
  const id=p&&p.id?String(p.id):'';
  window._entregaLibrePersonaId=id;
  const hid=document.getElementById('entrega-libre-int-persona-id');
  if(hid)hid.value=id;
}

function onEntregaLibreNombreInput(inp){
  if(entregaLibreIntTipo()!=='natural')return;
  filtrarPersonasSugLibre(inp,'nombre','nat');
  const refId=window._entregaLibrePersonaId||_entregaLibreIntVal('entrega-libre-int-persona-id');
  if(!refId||typeof personas==='undefined'||!Array.isArray(personas))return;
  const p=personas.find(function(x){return x.id===refId;});
  if(!p){setEntregaLibrePersonaRef(null);return;}
  const typed=String(inp.value||'').trim().toLowerCase();
  const orig=String(typeof personaNombreNatural==='function'?personaNombreNatural(p):(p.pn_nombre||'')).trim().toLowerCase();
  if(typed&&orig&&typed!==orig)setEntregaLibrePersonaRef(null);
}

function onEntregaLibreNombreBlur(){
  if(entregaLibreIntTipo()!=='natural')return;
  hidePersonasSugLibre('nombre');
  const inp=document.getElementById('entrega-libre-int-nombre');
  if(!inp||typeof buscarPersonas!=='function'||typeof aplicarPersonaCatalog!=='function')return;
  const q=String(inp.value||'').trim();
  if(q.length<2)return;
  const ql=q.toLowerCase();
  const list=buscarPersonas(q,'libre-nat','nombre',12);
  const exact=list.filter(function(p){
    return String(typeof personaNombreNatural==='function'?personaNombreNatural(p):(p.pn_nombre||'')).trim().toLowerCase()===ql;
  });
  if(exact.length!==1)return;
  aplicarPersonaCatalog(exact[0],'libre-nat');
  setEntregaLibrePersonaRef(exact[0]);
}

function filtrarPersonasSugLibre(inp,field,mode){
  const portal=document.getElementById(_personSugLibrePortalId(field));
  if(!portal||!inp)return;
  const q=String(inp.value||'').trim();
  let list=[];
  if(mode==='jur-emp'||field==='empresa'){
    list=typeof buscarPersonas==='function'?buscarPersonas(q,'libre-jur','empresa',12):[];
  }else if(mode==='jur-rep'||field==='dirigido'){
    list=typeof buscarPersonas==='function'?buscarPersonas(q,'libre-jur','rep_nombre',12):[];
  }else{
    list=typeof buscarPersonas==='function'?buscarPersonas(q,'libre-nat','nombre',12):[];
  }
  window._personSugLibreList=list;
  window._personSugLibrePickMode=mode||field||'nat';
  if(!list.length){
    portal.style.display='none';
    portal.innerHTML='';
    return;
  }
  const sugField=field==='empresa'?'empresa':(field==='dirigido'?'rep_nombre':'nombre');
  portal.innerHTML=list.map(function(p,i){
    const lbl=typeof personaEtiquetaSugLibre==='function'?personaEtiquetaSugLibre(p,sugField):'';
    return '<button type="button" class="entrega-resp-sug-btn" onmousedown="event.preventDefault();pickPersonaEntregaLibre('+i+')"><strong>'+escAttr(lbl)+'</strong></button>';
  }).join('');
  portal.style.display='block';
}

function pickPersonaEntregaLibre(idx){
  const p=(window._personSugLibreList||[])[idx];
  if(!p||typeof aplicarPersonaCatalog!=='function')return;
  const mode=window._personSugLibrePickMode||'nat';
  if(mode==='jur-emp'||mode==='empresa')aplicarPersonaCatalog(p,'libre-jur-emp');
  else if(mode==='jur-rep'||mode==='dirigido')aplicarPersonaCatalog(p,'libre-jur-rep');
  else aplicarPersonaCatalog(p,'libre-nat');
  if(mode!=='jur-rep'&&mode!=='dirigido')setEntregaLibrePersonaRef(p);
  hidePersonasSugLibre();
}

function htmlEntregaLibreInteresadoBox(){
  const inpStyle='width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)';
  const sugNom=' oninput="onEntregaLibreNombreInput(this)" onfocus="filtrarPersonasSugLibre(this,\'nombre\',\'nat\')" onblur="setTimeout(function(){onEntregaLibreNombreBlur();},180)"';
  const sugEmp=' oninput="filtrarPersonasSugLibre(this,\'empresa\',\'jur-emp\')" onfocus="filtrarPersonasSugLibre(this,\'empresa\',\'jur-emp\')" onblur="setTimeout(function(){hidePersonasSugLibre(\'empresa\');},180)"';
  const sugDir=' oninput="filtrarPersonasSugLibre(this,\'dirigido\',\'jur-rep\')" onfocus="filtrarPersonasSugLibre(this,\'dirigido\',\'jur-rep\')" onblur="setTimeout(function(){hidePersonasSugLibre(\'dirigido\');},180)"';
  return '<div style="margin-top:4px;padding:10px;border:1px solid var(--bd);border-radius:var(--r);background:var(--sf)">'+
    '<input type="hidden" id="entrega-libre-int-persona-id" value="">'+
    '<div style="font-size:12px;font-weight:600;margin-bottom:8px;color:var(--bl)">Datos del interesado (a quien se oficia)</div>'+
    '<label style="display:flex;align-items:center;gap:6px;font-size:12px;margin-bottom:10px;cursor:pointer">'+
      '<input type="checkbox" id="entrega-libre-com-interna" onchange="toggleEntregaLibreComunicacionInterna()"> Comunicación interna</label>'+
    '<div id="entrega-libre-int-box" style="display:none;margin-bottom:10px;padding:8px;background:var(--sf2);border-radius:var(--r);border:1px solid var(--bd)">'+
      '<div class="fg">'+
        '<div class="fld" style="grid-column:1/-1"><label>Oficina a quien va dirigido <span style="color:var(--rd)">*</span></label>'+
          '<select id="entrega-libre-int-oficina" style="'+inpStyle+'">'+
            erPqrsRemitenteOptsHtml('','— Seleccione oficina destino —')+'</select></div>'+
        '<div class="fld" style="grid-column:1/-1"><label>Nombre de la persona <span style="color:var(--rd)">*</span></label>'+
          '<input type="text" id="entrega-libre-int-dirigido-i" placeholder="A quien se dirige la comunicación" style="'+inpStyle+'"></div>'+
      '</div></div>'+
    '<div id="entrega-libre-tipo-wrap" class="fx" style="gap:14px;flex-wrap:wrap;margin-bottom:10px">'+
      '<label style="font-size:12px;display:flex;align-items:center;gap:6px;cursor:pointer"><input type="radio" name="entrega-libre-int-tipo" value="natural" checked onchange="syncEntregaLibreInteresadoUi()"> Persona natural</label>'+
      '<label style="font-size:12px;display:flex;align-items:center;gap:6px;cursor:pointer"><input type="radio" name="entrega-libre-int-tipo" value="juridica" onchange="syncEntregaLibreInteresadoUi()"> Persona jurídica</label>'+
    '</div>'+
    '<div id="entrega-libre-nat-box"><div class="fg">'+
      '<div class="fld"><label>Nombre <span style="color:var(--rd)">*</span></label><div style="position:relative">'+
        '<input type="text" id="entrega-libre-int-nombre"'+sugNom+' placeholder="Buscar por nombre…" style="'+inpStyle+'">'+
        '<div id="entrega-libre-int-nombre-sug" class="entrega-resp-sug" style="display:none"></div></div></div>'+
      '<div class="fld"><label>Correo</label><input type="email" id="entrega-libre-int-correo" style="'+inpStyle+'" oninput="entregaLibreCorreoOnInput()"></div>'+
      '<div class="fld"><label>Teléfono</label><input type="tel" id="entrega-libre-int-telefono" style="'+inpStyle+'"></div>'+
    '</div></div>'+
    '<div id="entrega-libre-jur-box" style="display:none">'+
      '<div class="slbl" style="margin-bottom:6px">Entidad / empresa</div><div class="fg">'+
        '<div class="fld" style="grid-column:1/-1"><label>Razón social <span style="color:var(--rd)">*</span></label><div style="position:relative">'+
          '<input type="text" id="entrega-libre-int-empresa"'+sugEmp+' placeholder="Buscar entidad…" style="'+inpStyle+'">'+
          '<div id="entrega-libre-int-empresa-sug" class="entrega-resp-sug" style="display:none"></div></div></div>'+
        '<div class="fld"><label>NIT</label>'+(typeof htmlNitConDvField==='function'?htmlNitConDvField('entrega-libre-int-nit',{style:inpStyle,placeholder:'NIT'}):'<input type="text" id="entrega-libre-int-nit" style="'+inpStyle+'">')+'</div>'+
        '<div class="fld"><label>Correo</label><input type="email" id="entrega-libre-int-correo-j" style="'+inpStyle+'" oninput="entregaLibreCorreoOnInput()"></div>'+
        '<div class="fld"><label>Teléfono</label><input type="tel" id="entrega-libre-int-telefono-j" style="'+inpStyle+'"></div>'+
      '</div>'+
      '<div class="slbl" style="margin:10px 0 6px">Persona a quien va dirigido el oficio</div><div class="fg">'+
        '<div class="fld" style="grid-column:1/-1"><label>Nombre <span style="color:var(--rd)">*</span></label><div style="position:relative">'+
          '<input type="text" id="entrega-libre-int-dirigido"'+sugDir+' placeholder="Buscar por nombre…" style="'+inpStyle+'">'+
          '<div id="entrega-libre-int-dirigido-sug" class="entrega-resp-sug" style="display:none"></div></div></div>'+
      '</div></div>'+
    '</div></div>';
}

function _entregaLibreIntVal(id){
  const el=document.getElementById(id);
  return el?String(el.value||'').trim():'';
}

function collectEntregaLibreInteresado(){
  if(entregaLibreEsComunicacionInterna()){
    const oficina=_entregaLibreIntVal('entrega-libre-int-oficina');
    const dirigido=_entregaLibreIntVal('entrega-libre-int-dirigido-i');
    return{
      _comunicacion_interna:true,
      _oficina_dirigida:oficina,
      _tipo_persona:'interna',
      _pn_nombre:dirigido,
      _pn_correo:'',
      _pn_telefono:'',
      _persona_catalog_id:''
    };
  }
  const personaId=_entregaLibreIntVal('entrega-libre-int-persona-id')||window._entregaLibrePersonaId||'';
  if(entregaLibreIntTipo()==='juridica'){
    const empresa=_entregaLibreIntVal('entrega-libre-int-empresa');
    const nit=_entregaLibreIntVal('entrega-libre-int-nit');
    const correo=_entregaLibreIntVal('entrega-libre-int-correo-j');
    const telefono=_entregaLibreIntVal('entrega-libre-int-telefono-j');
    const dirigido=_entregaLibreIntVal('entrega-libre-int-dirigido');
    return{
      _comunicacion_interna:false,
      _oficina_dirigida:'',
      _tipo_persona:'juridica',
      _pj_empresa:empresa,
      _pj_nit:typeof formatNitDisplay==='function'?formatNitDisplay(nit):nit,
      _pj_correo:correo,
      _pj_telefono:telefono,
      _pj_rep_nombre:dirigido,
      _persona_catalog_id:personaId
    };
  }
  const nombre=_entregaLibreIntVal('entrega-libre-int-nombre');
  const correo=_entregaLibreIntVal('entrega-libre-int-correo');
  const telefono=_entregaLibreIntVal('entrega-libre-int-telefono');
  return{
    _comunicacion_interna:false,
    _oficina_dirigida:'',
    _tipo_persona:'natural',
    _pn_nombre:nombre,
    _pn_correo:correo,
    _pn_telefono:telefono,
    _persona_catalog_id:personaId
  };
}

function validateEntregaLibreInteresado(datos){
  if(!datos)return'Indique los datos del interesado';
  if(datos._comunicacion_interna||datos._tipo_persona==='interna'){
    if(!String(datos._oficina_dirigida||'').trim())return'Seleccione la oficina a quien va dirigido';
    if(!String(datos._pn_nombre||'').trim())return'Indique el nombre de la persona a quien se dirige';
    return'';
  }
  if(datos._tipo_persona==='juridica'){
    if(!datos._pj_empresa)return'Indique la razón social de la entidad';
    if(!datos._pj_rep_nombre)return'Indique a quien va dirigido el oficio';
    return'';
  }
  if(!datos._pn_nombre)return'Indique el nombre del interesado';
  return'';
}

function applyEntregaLibreInteresadoToTask(t,datos){
  if(!t||!datos)return;
  Object.keys(datos).forEach(function(k){t[k]=datos[k];});
  if(datos._comunicacion_interna||datos._tipo_persona==='interna'){
    const ofi=String(datos._oficina_dirigida||'').trim();
    const nom=String(datos._pn_nombre||'').trim();
    t._comunicacion_interna=true;
    t._oficina_dirigida=ofi;
    t.interesadoNombre=ofi?(nom?(ofi+' · '+nom):ofi):nom;
    t.interesadoCorreo='';
    return;
  }
  t._comunicacion_interna=false;
  t._oficina_dirigida='';
  if(datos._tipo_persona==='juridica'){
    const emp=String(datos._pj_empresa||'').trim();
    const rep=String(datos._pj_rep_nombre||'').trim();
    t.interesadoNombre=emp?(rep?(emp+' · '+rep):emp):rep;
    t.interesadoCorreo=String(datos._pj_correo||'').trim();
    return;
  }
  t.interesadoNombre=String(datos._pn_nombre||'').trim();
  t.interesadoCorreo=String(datos._pn_correo||'').trim();
}

function resolveActividadRequiereOficio(nombreAct,deptoId){
  const nom=actividadPredBaseNombre(nombreAct);
  if(!nom)return false;
  const cfgAct=typeof getCfgActividadesPred==='function'?getCfgActividadesPred(deptoId):(typeof cfgFor==='function'?cfgFor(deptoId):null);
  const map=cfgAct&&cfgAct.actOficioMap;
  if(!map||typeof map!=='object')return false;
  if(map[nom])return true;
  const raw=String(nombreAct||'').trim();
  if(raw&&raw!==nom&&map[raw])return true;
  const low=nom.toLowerCase();
  return Object.keys(map).some(function(k){
    return String(k||'').trim().toLowerCase()===low&&!!map[k];
  });
}

function entregaRespClearOficioError(){
  const err=document.getElementById('entrega-resp-oficio-err');
  if(err){err.style.display='none';err.textContent='';}
}

function entregaRespOnOficioBlur(){
  const oficio=String((document.getElementById('entrega-resp-oficio')||{}).value||'').trim();
  if(!oficio||oficio.length<3)return;
  const libre=!!((document.getElementById('entrega-resp-modo-libre')||{}).checked);
  const excl=libre?(window._entregaLibreCodigoPreview||''):String((document.getElementById('entrega-resp-exp')||{}).value||'').trim();
  if(typeof validarNumeroOficioDisponible==='function')validarNumeroOficioDisponible(oficio,excl);
}

function validateEntregaRespOficioRequerido(actividad,excludeId){
  const pqrsTipoEl=document.getElementById('pqrs-resp-tipo');
  if(pqrsTipoEl){
    const tipo=String(pqrsTipoEl.value||'').trim();
    if(typeof PQRS_WF_TIPO!=='undefined'&&tipo!==PQRS_WF_TIPO.OFICIO)return true;
    if(tipo&&tipo!=='oficio')return true;
  }
  if(!resolveActividadRequiereOficio(actividad))return true;
  // Oficio de requerimiento: el N° va en su propio formulario
  if(esActividadOficioRequerimiento(actividad)&&document.getElementById('entrega-ofi-req-oficio'))return true;
  const pqrsOfi=document.getElementById('pqrs-entrega-resp-oficio');
  const oficio=pqrsOfi
    ?String(pqrsOfi.value||'').trim()
    :String((document.getElementById('entrega-resp-oficio')||{}).value||'').trim();
  if(!oficio){
    notif('Indique el N° de oficio','err');
    const el=document.getElementById('entrega-resp-oficio');
    if(el&&!pqrsOfi)el.focus();
    return false;
  }
  if(typeof validarNumeroOficioDisponible==='function'){
    return validarNumeroOficioDisponible(oficio,excludeId);
  }
  return true;
}

function applyEntregaRespOficioToTask(t,actividad){
  if(!t||!resolveActividadRequiereOficio(actividad))return;
  const pqrsOfi=document.getElementById('pqrs-entrega-resp-oficio');
  const oficio=pqrsOfi
    ?String(pqrsOfi.value||'').trim()
    :String((document.getElementById('entrega-resp-oficio')||{}).value||'').trim();
  if(oficio){
    t.oficio=oficio;
    t.nro_oficio=oficio;
    t._oficio=oficio;
    t.oficioPendienteAprobacion=true;
  }
}

function syncEntregaRespOficioUi(){
  const wrap=document.getElementById('entrega-resp-oficio-wrap');
  const act=String((document.getElementById('entrega-resp-actividad')||{}).value||'').trim();
  const esPqrs=!!document.getElementById('pqrs-entrega-resp-oficio');
  // Evitar duplicar N° oficio solo si el bloque de Oficio de requerimiento ya está en el DOM
  const ofiReqUi=!!document.getElementById('entrega-ofi-req-oficio');
  const show=resolveActividadRequiereOficio(act)&&!esPqrs&&!ofiReqUi;
  if(wrap){
    wrap.style.display=show?'':'none';
    const req=document.getElementById('entrega-resp-oficio-req');
    if(req)req.style.display=show?'':'none';
  }
  // Asterisco / «(si aplica)» del N° oficio en bloque Respuesta al ciudadano
  if(esPqrs&&typeof pqrsEntregaRefreshUi==='function')pqrsEntregaRefreshUi();
}

function syncEntregaRespLibreUi(){
  const libre=!!((document.getElementById('entrega-resp-modo-libre')||{}).checked);
  const box=document.getElementById('entrega-resp-libre-box');
  if(box)box.style.display=libre?'':'none';
  if(libre&&typeof syncEntregaLibreInteresadoUi==='function')syncEntregaLibreInteresadoUi();
  syncEntregaRespOficioUi();
  if(typeof syncEntregaRespNotifCorreoUi==='function')syncEntregaRespNotifCorreoUi();
}

function syncEntregaRespInfractorCard(idx){
  const pref='entrega-inf-'+idx;
  const tipo=String((document.getElementById(pref+'-tipo')||{}).value||'natural');
  const nat=document.getElementById(pref+'-natural');
  const jur=document.getElementById(pref+'-juridica');
  if(nat)nat.style.display=tipo==='juridica'?'none':'';
  if(jur)jur.style.display=tipo==='juridica'?'':'none';
}
function syncEntregaRespInfractoresUi(){
  document.querySelectorAll('.entrega-inf-card').forEach(function(card){
    const idx=Number(card.getAttribute('data-inf-idx')||0);
    syncEntregaRespInfractorCard(idx);
  });
}
function entregaRespAddInfractor(){
  const list=document.getElementById('entrega-int-infractores-list');
  if(!list)return;
  const n=list.querySelectorAll('.entrega-inf-card').length;
  list.insertAdjacentHTML('beforeend',htmlEntregaRespInfractorCard(n,{}));
  syncEntregaRespInfractorCard(n);
}
function entregaRespQuitarInfractor(idx){
  const card=document.querySelector('.entrega-inf-card[data-inf-idx="'+idx+'"]');
  if(card)card.remove();
  // Reindex visually by rebuilding from collected data
  const datos=collectEntregaRespInfractores();
  const list=document.getElementById('entrega-int-infractores-list');
  if(!list)return;
  if(!datos.length)datos.push({});
  list.innerHTML=datos.map(function(pi,i){return htmlEntregaRespInfractorCard(i,pi);}).join('');
  syncEntregaRespInfractoresUi();
}

function syncEntregaRespInteresadoUi(){
  const tipo=String((document.getElementById('entrega-int-tipo')||{}).value||'natural');
  const nat=document.getElementById('entrega-int-natural');
  const jur=document.getElementById('entrega-int-juridica');
  if(nat)nat.style.display=tipo==='juridica'?'none':'';
  if(jur)jur.style.display=tipo==='juridica'?'':'none';
  const est=!!((document.getElementById('entrega-int-est-com')||{}).checked);
  const ec=document.getElementById('entrega-int-ec');
  if(ec)ec.style.display=(tipo!=='juridica'&&est)?'':'none';
  const apo=!!((document.getElementById('entrega-int-apoderado')||{}).checked);
  const apoBox=document.getElementById('entrega-int-apo-box');
  if(apoBox)apoBox.style.display=apo?'':'none';
  const aut=!!((document.getElementById('entrega-int-autorizado')||{}).checked);
  const autBox=document.getElementById('entrega-int-aut-box');
  if(autBox)autBox.style.display=aut?'':'none';
  const anon=!!((document.getElementById('entrega-int-qd-anonimo')||{}).checked);
  const qdBox=document.getElementById('entrega-int-qd-box');
  if(qdBox)qdBox.style.display=anon?'none':'';
  syncEntregaRespInfractoresUi();
}

function _entregaIntVal(id){
  return String((document.getElementById(id)||{}).value||'').trim();
}
function _entregaIntDir(prefix){
  const o={};
  ['dep','mun','vereda','predio','barrio','direccion'].forEach(function(k){
    o['_'+prefix+'_'+k]=_entregaIntVal('entrega-int-'+prefix+'-'+k);
  });
  return o;
}

function collectEntregaRespInfractores(){
  const cards=document.querySelectorAll('.entrega-inf-card');
  const out=[];
  cards.forEach(function(card){
    const idx=Number(card.getAttribute('data-inf-idx')||0);
    const pref='entrega-inf-'+idx;
    const tipo=_entregaIntVal(pref+'-tipo')||'natural';
    const row={_pi_tipo_persona:tipo};
    if(tipo==='juridica'){
      Object.assign(row,{
        _pi_rep_nombre:_entregaIntVal(pref+'-rep-nombre'),
        _pi_rep_identificacion:_entregaIntVal(pref+'-rep-identificacion'),
        _pi_rep_correo:_entregaIntVal(pref+'-rep-correo'),
        _pi_rep_telefono:_entregaIntVal(pref+'-rep-telefono'),
        _pi_empresa:_entregaIntVal(pref+'-empresa'),
        _pi_nit:_entregaIntVal(pref+'-nit'),
        _pi_correo_emp:_entregaIntVal(pref+'-correo-emp'),
        _pi_telefono_emp:_entregaIntVal(pref+'-telefono-emp')
      },_entregaIntDir('infemp'+idx));
      // map emp dir to _pi_emp_*
      ['dep','mun','vereda','predio','barrio','direccion'].forEach(function(k){
        row['_pi_emp_'+k]=row['_infemp'+idx+'_'+k]||'';
        delete row['_infemp'+idx+'_'+k];
      });
    }else{
      Object.assign(row,{
        _pi_nombre:_entregaIntVal(pref+'-nombre'),
        _pi_identificacion:_entregaIntVal(pref+'-identificacion'),
        _pi_correo:_entregaIntVal(pref+'-correo'),
        _pi_telefono:_entregaIntVal(pref+'-telefono')
      },_entregaIntDir('inf'+idx));
      ['dep','mun','vereda','predio','barrio','direccion'].forEach(function(k){
        row['_pi_'+k]=row['_inf'+idx+'_'+k]||'';
        delete row['_inf'+idx+'_'+k];
      });
    }
    const has=tipo==='juridica'?(row._pi_empresa||row._pi_nit||row._pi_rep_nombre):(row._pi_nombre||row._pi_identificacion);
    if(has||idx===0)out.push(row);
  });
  return out;
}

function collectEntregaRespInteresado(){
  const tid=String((document.getElementById('entrega-resp-tramite')||{}).value||'').trim();
  const esSanc=typeof esTramiteSancionatorio==='function'&&esTramiteSancionatorio(tid);
  const out={
    _apoderado:!!((document.getElementById('entrega-int-apoderado')||{}).checked),
    _autorizado:!!((document.getElementById('entrega-int-autorizado')||{}).checked),
    _subclase:_entregaIntVal('entrega-int-subclase')||''
  };
  // Sin selector (responsable): no pisar el medio de notificación de un expediente existente
  if(document.getElementById('entrega-int-medio-notif'))out._medio_notificacion=_entregaIntVal('entrega-int-medio-notif')||'';
  if(out._apoderado){
    Object.assign(out,{
      _apo_nombre:_entregaIntVal('entrega-int-apo-nombre'),
      _apo_identificacion:_entregaIntVal('entrega-int-apo-identificacion'),
      _apo_correo:_entregaIntVal('entrega-int-apo-correo'),
      _apo_telefono:_entregaIntVal('entrega-int-apo-telefono')
    },_entregaIntDir('apo'));
  }
  if(out._autorizado){
    Object.assign(out,{
      _aut_nombre:_entregaIntVal('entrega-int-aut-nombre'),
      _aut_identificacion:_entregaIntVal('entrega-int-aut-identificacion'),
      _aut_correo:_entregaIntVal('entrega-int-aut-correo'),
      _aut_telefono:_entregaIntVal('entrega-int-aut-telefono')
    },_entregaIntDir('aut'));
  }
  if(esSanc){
    out._qd_anonimo=!!((document.getElementById('entrega-int-qd-anonimo')||{}).checked);
    if(!out._qd_anonimo){
      Object.assign(out,{
        _qd_nombre:_entregaIntVal('entrega-int-qd-nombre'),
        _qd_identificacion:_entregaIntVal('entrega-int-qd-identificacion'),
        _qd_correo:_entregaIntVal('entrega-int-qd-correo'),
        _qd_telefono:_entregaIntVal('entrega-int-qd-telefono')
      },_entregaIntDir('qd'));
    }
    const infr=collectEntregaRespInfractores();
    out._presuntos_infractores=JSON.stringify(infr);
    if(infr[0])Object.assign(out,infr[0]);
    out._tipo_persona='natural';
    out._est_com=false;
  }else{
    const tipo=_entregaIntVal('entrega-int-tipo')||'natural';
    out._tipo_persona=tipo;
    out._est_com=false;
    if(tipo==='juridica'){
      Object.assign(out,{
        _pj_rep_nombre:_entregaIntVal('entrega-int-pj-rep-nombre'),
        _pj_rep_identificacion:typeof formatIdentDisplay==='function'?formatIdentDisplay(_entregaIntVal('entrega-int-pj-rep-identificacion')):_entregaIntVal('entrega-int-pj-rep-identificacion'),
        _pj_rep_correo:_entregaIntVal('entrega-int-pj-rep-correo'),
        _pj_rep_telefono:_entregaIntVal('entrega-int-pj-rep-telefono'),
        _pj_empresa:_entregaIntVal('entrega-int-pj-empresa'),
        _pj_nit:typeof formatNitDisplay==='function'?formatNitDisplay(_entregaIntVal('entrega-int-pj-nit')):_entregaIntVal('entrega-int-pj-nit'),
        _pj_correo:_entregaIntVal('entrega-int-pj-correo'),
        _pj_telefono:_entregaIntVal('entrega-int-pj-telefono')
      },_entregaIntDir('pj'));
    }else{
      Object.assign(out,{
        _pn_nombre:_entregaIntVal('entrega-int-pn-nombre'),
        _pn_identificacion:typeof formatIdentDisplay==='function'?formatIdentDisplay(_entregaIntVal('entrega-int-pn-identificacion')):_entregaIntVal('entrega-int-pn-identificacion'),
        _pn_correo:_entregaIntVal('entrega-int-pn-correo'),
        _pn_telefono:_entregaIntVal('entrega-int-pn-telefono'),
        _est_com:!!((document.getElementById('entrega-int-est-com')||{}).checked)
      },_entregaIntDir('pn'));
      if(out._est_com){
        Object.assign(out,{
          _ec_nombre:_entregaIntVal('entrega-int-ec-nombre'),
          _ec_telefono:_entregaIntVal('entrega-int-ec-telefono'),
          _ec_correo:_entregaIntVal('entrega-int-ec-correo')
        },_entregaIntDir('ec'));
      }
    }
  }
  return out;
}

function applyEntregaRespInteresadoToExp(e,datos){
  if(!e||!datos)return;
  Object.keys(datos).forEach(function(k){e[k]=datos[k];});
}

function validateEntregaRespInteresado(datos){
  if(!datos)return'Sin datos del interesado';
  const tid=String((document.getElementById('entrega-resp-tramite')||{}).value||'').trim();
  const esSanc=typeof esTramiteSancionatorio==='function'&&esTramiteSancionatorio(tid);
  const tramObj=typeof getTram==='function'?getTram(tid):null;
  const subclases=(typeof getTramSubclases==='function')?getTramSubclases(tramObj):(tramObj&&Array.isArray(tramObj.subclases)?tramObj.subclases:[]);
  if(subclases.length&&!String(datos._subclase||'').trim()){
    const lbl=(typeof getTramSubclaseLabel==='function')?getTramSubclaseLabel(tramObj):(tramObj&&tramObj.subclaseLabel)||'Clase / tipo';
    return'Seleccione '+lbl;
  }
  if(esSanc){
    // Quejoso / denunciante es opcional (puede no existir o diligenciarse después en Registro)
    try{
      const arr=typeof datos._presuntos_infractores==='string'?JSON.parse(datos._presuntos_infractores||'[]'):(datos._presuntos_infractores||[]);
      const first=arr[0]||{};
      const ok=first._pi_tipo_persona==='juridica'?(first._pi_empresa||first._pi_rep_nombre):(first._pi_nombre);
      if(!ok)return'Indique al menos un presunto infractor';
    }catch(err){
      if(!datos._pi_nombre&&!datos._pi_empresa)return'Indique al menos un presunto infractor';
    }
    return'';
  }
  if(datos._tipo_persona==='juridica'){
    if(!datos._pj_empresa)return'Indique el nombre / razón social del interesado';
  }else if(!datos._pn_nombre){
    return'Indique el nombre del interesado';
  }
  return'';
}

function tramitesEntregaRespOptsHtml(){
  const depto=typeof getDeptoOperativo==='function'?getDeptoOperativo():deptoActivo;
  const cfg=typeof cfgFor==='function'?cfgFor(depto):{};
  const list=(cfg.tramites||[]).filter(function(t){
    if(!t||!t.id)return false;
    if(typeof esTramitePqrs==='function'&&esTramitePqrs(t.id))return false;
    return true;
  });
  if(!list.length)return '<option value="">— Sin trámites configurados —</option>';
  return '<option value="">— Seleccione trámite —</option>'+list.map(function(t){
    return '<option value="'+escAttr(t.id)+'">'+escAttr(t.nombre||t.id)+'</option>';
  }).join('');
}

function entregaRespFileCtxKey(){return'entrega-resp';}
function entregaRespFileUploadCtx(){return typeof resolveEntregaUploadContext==='function'?resolveEntregaUploadContext():null;}
function resolveEntregaUploadContext(){
  // Informe de contrato: la carpeta depende de N° contrato/informe/periodo; se sube al entregar.
  if(entregaRespEsInforme())return null;
  const actividad=String((document.getElementById('entrega-resp-actividad')||{}).value||'').trim()||'Entrega';
  const libre=!!((document.getElementById('entrega-resp-modo-libre')||{}).checked);
  const nuevo=typeof isEntregaRespModoNuevo==='function'?isEntregaRespModoNuevo():!!((document.getElementById('entrega-resp-modo-nuevo')||{}).checked);
  const pqrsNuevo=typeof isEntregaRespModoPqrsNuevo==='function'?isEntregaRespModoPqrsNuevo():false;
  const stubTask={id:'_staging_',actividad:actividad,detalle:''};
  if(libre){
    const cod=String(window._entregaLibreCodigoPreview||'').trim();
    if(!cod)return null;
    const depto=typeof resolveDeptoActLibre==='function'?resolveDeptoActLibre():(typeof getDeptoOperativo==='function'?getDeptoOperativo():(deptoActivo||'guaviare'));
    const deptoOk=(depto&&depto!=='responsables')?depto:'guaviare';
    const eDrive={
      _exp:cod,_fecha:typeof hoy==='function'?hoy():'',_depto:deptoOk,_sin_expediente:true,
      _pn_nombre:'Sin expediente',_drive_folder_id:'',_drive_folder_link:''
    };
  const t=Object.assign({},stubTask,{sinExpediente:true,codigo:cod,depto:deptoOk});
    return{esPqrs:false,esLibre:true,expId:cod,e:null,eDrive:eDrive,t:t};
  }
  if(nuevo&&pqrsNuevo){
    const expId=String((document.getElementById('er-pqrs-exp')||{}).value||(document.getElementById('entrega-resp-exp')||{}).value||'').trim();
    if(!expId)return null;
    let e=typeof getExpById==='function'?getExpById(expId):null;
    if(!e){
      const tramId=typeof getTramPqrsId==='function'?getTramPqrsId('guaviare'):'pqrs';
      e={_exp:expId,_tramite:tramId,_depto:'guaviare',_fecha:typeof hoy==='function'?hoy():'',_es_pqrs:true,_radicado_secretaria:true,_pqrs_oficina:String((document.getElementById('er-pqrs-oficina')||{}).value||defaultOficinaEntregaRespPqrs())};
    }
    return{esPqrs:true,expId:expId,e:e,eDrive:e,t:stubTask};
  }
  if(nuevo){
    const expId=String((document.getElementById('entrega-resp-exp-nuevo')||{}).value||'').trim();
    const tid=String((document.getElementById('entrega-resp-tramite')||{}).value||'').trim();
    if(!expId||!tid)return null;
    let e=typeof getExpById==='function'?getExpById(expId):null;
    if(!e)e={_exp:expId,_tramite:tid,_depto:typeof getDeptoOperativo==='function'?getDeptoOperativo():(deptoActivo||'guaviare'),_fecha:typeof hoy==='function'?hoy():''};
    return{esPqrs:false,expId:expId,e:e,eDrive:e,t:stubTask};
  }
  const expId=String((document.getElementById('entrega-resp-exp')||{}).value||'').trim();
  if(!expId)return null;
  const e=typeof getExpById==='function'?getExpById(expId):null;
  if(!e)return null;
  const esPqrs=typeof esPqrsSecretaria==='function'&&esPqrsSecretaria(e);
  return{esPqrs:!!esPqrs,expId:expId,e:e,eDrive:e,t:stubTask};
}
function entregaRespOnMainFileChange(inp){
  if(typeof sstFileOnMainPick!=='function'){syncEntregaRespFileLabel(inp,'entrega-resp-file-name');return;}
  sstFileOnMainPick(inp,{ctxKey:entregaRespFileCtxKey(),listId:'entrega-resp-file-list',getUploadCtx:entregaRespFileUploadCtx});
}
function entregaRespOnAnexosFileChange(inp){
  if(typeof sstFileOnAnexosPick!=='function'){syncEntregaRespFileLabel(inp,'entrega-resp-anexos-name',true);return;}
  sstFileOnAnexosPick(inp,{ctxKey:entregaRespFileCtxKey(),listId:'entrega-resp-anexos-list',getUploadCtx:entregaRespFileUploadCtx});
}
function entregaRespRetryFileUpload(){
  if(typeof sstFileTryUpload!=='function')return;
  sstFileTryUpload(entregaRespFileCtxKey(),'entrega-resp-file-list',entregaRespFileUploadCtx);
  sstFileTryUpload(entregaRespFileCtxKey(),'entrega-resp-anexos-list',entregaRespFileUploadCtx);
}

function openEntregaResponsableModal(){
  if(!puedeEntregarComoResponsable()){
    notif('Seleccione su nombre como responsable para entregar un documento','err');
    return;
  }
  const ov=document.getElementById('task-modal-overlay');
  const tit=document.getElementById('task-modal-title');
  const body=document.getElementById('task-modal-body');
  const modal=ov?ov.querySelector('.task-modal'):null;
  if(!ov||!body)return;
  if(tit)tit.textContent='Entregar documento · '+responsableActivo;
  window._entregaLibrePersonaId='';
  window._entregaRespCrearNuevo=false;
  window._entregaRespCrearTipo='';
  if(modal){
    modal.classList.add('task-modal-wide');
    modal.classList.add('enviar-modal-only');
    modal.classList.add('entrega-resp-modal');
  }
  body.innerHTML=
    '<div class="fx" style="gap:14px;flex-wrap:wrap;margin-bottom:10px">'+
      '<label style="font-size:12px;display:flex;align-items:center;gap:6px;cursor:pointer"><input type="radio" name="entrega-resp-modo" id="entrega-resp-modo-existente" checked onchange="onEntregaRespModoRadioChange()"> Expediente / PQRSD</label>'+
      '<label style="font-size:12px;display:flex;align-items:center;gap:6px;cursor:pointer"><input type="radio" name="entrega-resp-modo" id="entrega-resp-modo-libre" onchange="onEntregaRespModoRadioChange()"> Actividad sin expediente</label>'+
      '<label style="font-size:12px;display:flex;align-items:center;gap:6px;cursor:pointer"><input type="radio" name="entrega-resp-modo" id="entrega-resp-modo-informe" onchange="onEntregaRespModoRadioChange()"> Entrega de informes</label>'+
      '<input type="checkbox" id="entrega-resp-modo-nuevo" style="display:none" tabindex="-1" aria-hidden="true">'+
      '<input type="checkbox" id="entrega-resp-modo-pqrs" style="display:none" tabindex="-1" aria-hidden="true">'+
    '</div>'+
    '<div id="entrega-resp-exist-box">'+
      '<div class="fld" style="margin-bottom:8px"><label>Buscar expediente / PQRSD</label>'+
        '<div style="position:relative">'+
          '<input type="text" id="entrega-resp-exp" placeholder="Digite N° expediente, PQRSD o interesado…" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)" '+
            'oninput="onEntregaRespExpInput(this)" onfocus="filtrarExpEntregaRespSug(this)" onblur="setTimeout(function(){var p=document.getElementById(\'entrega-resp-exp-sug\');if(p)p.style.display=\'none\';},180)">'+
          '<div id="entrega-resp-exp-sug" class="entrega-resp-sug" style="display:none"></div>'+
        '</div>'+
        '<div id="entrega-resp-exp-hint" style="font-size:11px;color:var(--tx3);margin-top:4px">Si el número no existe, elija crear expediente o PQRSD en la lista.</div>'+
      '</div>'+
    '</div>'+
    '<div id="entrega-resp-alta-box" style="display:none">'+
      '<div style="font-size:12px;font-weight:600;color:var(--gn);margin:4px 0 8px">✚ Crear expediente (1ª entrega)</div>'+
      '<div class="fg" style="margin-bottom:4px">'+
        '<div class="fld"><label>N° expediente <span style="color:var(--rd)">*</span></label>'+
          '<input type="text" id="entrega-resp-exp-nuevo" oninput="expNumMayusInput(this)" placeholder="Número del expediente (p. ej. el de VITAL)" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)"></div>'+
        '<div class="fld"><label>Tipo de trámite <span style="color:var(--rd)">*</span></label>'+
          '<select id="entrega-resp-tramite" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)" onchange="syncEntregaRespAltaFormPorTramite()">'+tramitesEntregaRespOptsHtml()+'</select></div>'+
      '</div>'+
      '<div id="entrega-resp-persona-host">'+htmlEntregaRespInteresadoBox()+'</div>'+
    '</div>'+
    '<div id="entrega-resp-alta-pqrs-box" style="display:none;margin-bottom:10px;padding:10px;border:1px solid #d4c7f0;border-radius:var(--r);background:#faf8ff">'+
      htmlEntregaRespPqrsAltaBox()+
    '</div>'+
    '<div id="entrega-resp-libre-hint" style="display:none"></div>'+
    '<div id="entrega-resp-libre-box" style="display:none;margin-bottom:10px">'+htmlEntregaLibreInteresadoBox()+'</div>'+
    '<div id="entrega-resp-informe-box" style="display:none;margin-bottom:10px"></div>'+
    '<div id="entrega-resp-actividad-wrap" class="fld" style="margin-bottom:8px;margin-top:10px"><label>Actividad predeterminada <span style="color:var(--rd)">*</span></label>'+
      '<div style="position:relative">'+
        '<input type="text" id="entrega-resp-actividad" placeholder="Escriba para buscar y elija de la lista…" autocomplete="off" '+
          'oninput="filtrarActEntregaRespSug(this)" onfocus="filtrarActEntregaRespSug(this)" '+
          'onblur="setTimeout(function(){var p=document.getElementById(\'entrega-resp-act-sug\');if(p)p.style.display=\'none\';},200)" '+
          'style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)">'+
        '<div id="entrega-resp-act-sug" class="entrega-resp-sug" style="display:none"></div>'+
      '</div>'+
      '<div id="entrega-resp-reg-hint" style="font-size:11px;color:var(--tx3);margin-top:4px"></div></div>'+
    '<div id="entrega-resp-oficio-wrap" style="display:none;margin-bottom:10px">'+
      '<div class="fld"><label>N° de oficio <span id="entrega-resp-oficio-req" style="color:var(--rd)">*</span></label>'+
        '<input type="text" id="entrega-resp-oficio" placeholder="Ej. DSGV-E261485" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)" oninput="entregaRespClearOficioError();entregaNotifRefreshCuerpoDesdeRegistro()" onblur="entregaRespOnOficioBlur()">'+
        '<div id="entrega-resp-oficio-err" style="display:none;font-size:11px;color:var(--rd);margin-top:4px"></div>'+
      '</div></div>'+
    '<div id="entrega-resp-registro-box" style="display:none;margin-bottom:10px;padding:10px;border:1px solid var(--bd);border-radius:var(--r);background:var(--sf2)"></div>'+
    '<div id="entrega-resp-notif-correo-box" style="display:none;margin-bottom:10px"></div>'+
    '<div id="entrega-resp-pqrs-box" style="display:none;margin-bottom:10px"></div>'+
    '<div id="entrega-resp-tramite-files">'+
    '<div class="fld" style="margin-bottom:10px">'+
      '<div class="sst-file-pick-row">'+
        '<button type="button" class="btn bsm" id="entrega-resp-btn-main" onclick="sstFilePickMainBtn()">📎 Seleccionar archivo</button>'+
        '<button type="button" class="btn bsm" id="entrega-resp-btn-anexos" onclick="sstFilePickAnexosBtn()">Anexos +</button>'+
        '<input type="file" id="enviar-adj-file" style="display:none" onchange="entregaRespOnMainFileChange(this)">'+
        '<input type="file" id="enviar-anexos-file" multiple style="display:none" onchange="entregaRespOnAnexosFileChange(this)">'+
      '</div>'+
      '<div id="entrega-resp-lbl-main" style="font-size:11px;font-weight:600;color:var(--tx3);margin-top:6px;margin-bottom:2px">Principal</div>'+
      '<div id="entrega-resp-file-list" class="sst-file-slot-list"></div>'+
      '<div id="entrega-resp-lbl-anexos" style="font-size:11px;font-weight:600;color:var(--tx3);margin-top:6px;margin-bottom:2px">Anexos</div>'+
      '<div id="entrega-resp-anexos-list" class="sst-file-slot-list"></div>'+
    '</div></div>'+
    '<input type="hidden" id="enviar-requiere-link" value="0">'+
    '<input type="hidden" id="enviar-modo-nueva" value="0">'+
    '<input type="hidden" id="enviar-modo-traslado" value="0">'+
    '<div id="enviar-adjuntos-rows" style="display:none"></div>'+
    '<div id="entrega-rev-prof-host"></div>'+
    '<div class="fx" style="gap:8px">'+
      '<button type="button" class="btn bsm bp" onclick="submitEntregaResponsable()">📤 Entregar a revisión</button>'+
      '<button type="button" class="btn bsm" id="entrega-resp-btn-borrador" style="display:none" onclick="guardarBorradorInforme()">💾 Guardar borrador</button>'+
      '<button type="button" class="btn bsm" onclick="closeTaskModal()">Cancelar</button>'+
    '</div>';
  ov.classList.add('on');
  window._taskModalCtx={mode:'entregaResponsable',noCloseOnOutside:true};
  if(typeof sstFileStagingReset==='function')sstFileStagingReset(entregaRespFileCtxKey());
  if(typeof sstFileRegisterList==='function'){
    sstFileRegisterList('entrega-resp-file-list',entregaRespFileCtxKey(),'main');
    sstFileRegisterList('entrega-resp-anexos-list',entregaRespFileCtxKey(),'anexos');
  }
  syncEntregaRespModoUi();
  syncEntregaRespAltaFormPorTramite();
  syncEntregaRespInteresadoUi();
  syncEntregaRespRegistroUi();
  syncEntregaRespLibreUi();
  syncEntregaRespPqrsUi();
  if(typeof sstFileRenderList==='function'){
    sstFileRenderList('entrega-resp-file-list',entregaRespFileCtxKey());
    sstFileRenderList('entrega-resp-anexos-list',entregaRespFileCtxKey());
  }
  setTimeout(function(){
    const libre=!!((document.getElementById('entrega-resp-modo-libre')||{}).checked);
    const nuevo=!!((document.getElementById('entrega-resp-modo-nuevo')||{}).checked);
    const exp=document.getElementById('entrega-resp-exp');
    const nom=document.getElementById('entrega-libre-int-nombre');
    if(!libre&&!nuevo&&exp)exp.focus();
    else if(libre&&nom)nom.focus();
    const actSug=document.getElementById('entrega-resp-act-sug');
    if(actSug){actSug.style.display='none';actSug.innerHTML='';}
  },80);
}

function syncEntregaRespFileLabel(inp,labelId,multi){
  const nm=document.getElementById(labelId);
  if(!nm||!inp)return;
  const files=inp.files?Array.from(inp.files):[];
  if(!files.length){nm.textContent=multi?'Sin anexos':'Sin archivo seleccionado';return;}
  if(multi)nm.textContent=files.length===1?(files[0].name||'1 archivo'):(files.length+' archivos seleccionados');
  else nm.textContent=files[0].name||'Archivo seleccionado';
}

function listActividadesPredEntregaResp(){
  const depto=typeof getDeptoOperativo==='function'?getDeptoOperativo():deptoActivo;
  const cfgAct=typeof getCfgActividadesPred==='function'?getCfgActividadesPred(depto):(typeof cfgFor==='function'?cfgFor(depto):null);
  return (cfgAct&&cfgAct.actividadesPred)||[];
}

function actividadPredEntregaExiste(nombre){
  const nom=String(nombre||'').trim().toLowerCase();
  if(!nom)return false;
  return listActividadesPredEntregaResp().some(function(a){return String(a||'').trim().toLowerCase()===nom;});
}

function msgActividadPredNoExiste(){
  return 'Esa actividad predeterminada no está configurada. Contacte al administrador para que la agregue en Configuración → Actividades predeterminadas.';
}

function filtrarActEntregaRespSug(inp){
  const portal=document.getElementById('entrega-resp-act-sug');
  if(!portal||!inp)return;
  const q=String(inp.value||'').trim().toLowerCase();
  const words=q.split(/\s+/).filter(Boolean);
  if(!words.length){
    portal.style.display='none';
    portal.innerHTML='';
    syncEntregaRespRegistroUi();
    return;
  }
  const base=listActividadesPredEntregaResp();
  if(!base.length){
    portal.style.display='block';
    portal.innerHTML='<div style="padding:8px 10px;font-size:12px;color:var(--or)">No hay actividades predeterminadas configuradas. Contacte al administrador.</div>';
    syncEntregaRespRegistroUi();
    return;
  }
  const acts=base.filter(function(a){
    const s=String(a||'').toLowerCase();
    return !words.length||words.every(function(w){return s.includes(w);});
  }).slice(0,20);
  if(!acts.length){
    portal.style.display=q?'block':'none';
    portal.innerHTML=q?'<div style="padding:8px 10px;font-size:12px;color:var(--or)">No hay coincidencias. Si la actividad no existe en la lista, contacte al administrador para que la configure.</div>':'';
    syncEntregaRespRegistroUi();
    return;
  }
  portal.innerHTML=acts.map(function(a){
    return '<button type="button" class="entrega-resp-sug-btn" onmousedown="event.preventDefault();pickActEntregaResp(\''+
      String(a).replace(/\\/g,'\\\\').replace(/'/g,"\\'")+'\')">'+escAttr(a)+'</button>';
  }).join('');
  portal.style.display='block';
  syncEntregaRespRegistroUi();
  syncEntregaRespLibreUi();
}

function pickActEntregaResp(val){
  const inp=document.getElementById('entrega-resp-actividad');
  if(inp)inp.value=val||'';
  const portal=document.getElementById('entrega-resp-act-sug');
  if(portal){portal.style.display='none';portal.innerHTML='';}
  syncEntregaRespRegistroUi();
  syncEntregaRespLibreUi();
}

/** Quita prefijo «Atender PQRSD — …» para mapear la actividad predeterminada real. */
function actividadPredBaseNombre(nombreAct){
  const nom=String(nombreAct||'').trim();
  if(!nom)return'';
  const m=nom.match(/^Atender PQRSD\s*[—–\-]\s*(.+)$/i);
  return m?String(m[1]||'').trim():nom;
}
/** Tipo de Registro asociado a la actividad (concepto | factura | acto | ninguno | ''). */
function resolveActividadRegistroTipo(nombreAct,deptoId){
  const nom=actividadPredBaseNombre(nombreAct);
  if(!nom)return'';
  const cfgAct=typeof getCfgActividadesPred==='function'?getCfgActividadesPred(deptoId):(typeof cfgFor==='function'?cfgFor(deptoId):null);
  const map=(cfgAct&&cfgAct.actRegistroMap)||{};
  if(map[nom]!=null&&map[nom]!=='')return String(map[nom]);
  // Clave exacta con prefijo PQRSD (por si quedó guardada así en config)
  const raw=String(nombreAct||'').trim();
  if(raw&&raw!==nom&&map[raw]!=null&&map[raw]!=='')return String(map[raw]);
  const s=nom.toLowerCase();
  if(/concepto/.test(s))return'concepto';
  if(/factura|liquidaci[oó]n|tasa|multa|tcaf/.test(s))return'factura';
  if(/acto|resoluci[oó]n|auto de|proyectar acto/.test(s))return'acto';
  return'';
}
function resolveActividadConceptoTipo(nombreAct,deptoId){
  const nom=String(nombreAct||'').trim();
  if(!nom)return'';
  const cfgAct=typeof cfgFor==='function'?cfgFor(deptoId||getDeptoOperativo()):{};
  const map=(cfgAct&&cfgAct.actConceptoTipoMap)||{};
  return map[nom]?String(map[nom]):'';
}
function syncEntregaRespNotifCorreoUi(){
  const box=document.getElementById('entrega-resp-notif-correo-box');
  if(!box)return;
  if(entregaRespEsInforme()){box.style.display='none';box.innerHTML='';return;}
  const pqrsNuevo=typeof isEntregaRespModoPqrsNuevo==='function'?isEntregaRespModoPqrsNuevo():false;
  const esPqrs=pqrsNuevo||(typeof entregaRespEsFlujoPqrs==='function'&&entregaRespEsFlujoPqrs());
  if(esPqrs){box.style.display='none';box.innerHTML='';return;}
  const act=String((document.getElementById('entrega-resp-actividad')||{}).value||'').trim();
  const libre=!!((document.getElementById('entrega-resp-modo-libre')||{}).checked);
  // Con expediente, Oficio de requerimiento trae su propio checkbox; en libre usamos el genérico
  if(!libre&&typeof esActividadOficioRequerimiento==='function'&&esActividadOficioRequerimiento(act)){
    box.style.display='none';box.innerHTML='';
    return;
  }
  const nuevo=typeof isEntregaRespModoNuevo==='function'?isEntregaRespModoNuevo():!!((document.getElementById('entrega-resp-modo-nuevo')||{}).checked);
  const expNum=String((document.getElementById('entrega-resp-exp')||{}).value||'').trim();
  const eSel=!libre&&!nuevo&&expNum&&typeof getExpById==='function'?getExpById(expNum):null;
  const prevChecked=!!(document.getElementById('entrega-notif-correo')&&document.getElementById('entrega-notif-correo').checked);
  const prevTo=String((document.getElementById('entrega-notif-email-to')||{}).value||'');
  const prevCc=String((document.getElementById('entrega-notif-email-cc')||{}).value||'');
  const prevBcc=String((document.getElementById('entrega-notif-email-bcc')||{}).value||'');
  const prevSubj=String((document.getElementById('entrega-notif-email-subject')||{}).value||'');
  const prevCuerpo=String((document.getElementById('entrega-notif-email-cuerpo')||{}).value||'');
  const keep=!!document.getElementById('entrega-notif-email-compose');
  if(typeof htmlEntregaNotifCorreoCheck==='function'){
    box.innerHTML=htmlEntregaNotifCorreoCheck({
      id:'entrega-notif-correo',
      checked:keep?prevChecked:false,
      e:eSel,
      t:null,
      actividad:act,
      sinExpediente:libre,
      expId:libre?'':(nuevo?String((document.getElementById('entrega-resp-exp-nuevo')||{}).value||'').trim():expNum),
      emailTo:keep?prevTo:undefined,
      emailCc:keep?prevCc:undefined,
      emailBcc:keep?prevBcc:undefined,
      emailSubject:keep?prevSubj:undefined,
      cuerpo:keep?prevCuerpo:undefined
    });
  }else{
    box.innerHTML='<label style="display:flex;align-items:flex-start;gap:8px;font-size:12px;font-weight:600;cursor:pointer;margin:0"><input type="checkbox" id="entrega-notif-correo" style="margin-top:2px;width:15px;height:15px;accent-color:var(--bl);flex-shrink:0"><span>Se notificará por correo electrónico</span></label>';
  }
  box.style.display='';
}
function syncEntregaRespRegistroUi(){
  const act=String((document.getElementById('entrega-resp-actividad')||{}).value||'').trim();
  const box=document.getElementById('entrega-resp-registro-box');
  const hint=document.getElementById('entrega-resp-reg-hint');
  const libre=!!((document.getElementById('entrega-resp-modo-libre')||{}).checked);
  const revProfHost=document.getElementById('entrega-rev-prof-host');
  if(revProfHost)revProfHost.innerHTML='';
  if(libre){
    if(hint)hint.textContent='';
    if(box){box.style.display='none';box.innerHTML='';}
    syncEntregaRespOficioUi();
    syncEntregaRespNotifCorreoUi();
    return;
  }
  const expNum=String((document.getElementById('entrega-resp-exp')||{}).value||'').trim();
  const nuevo=typeof isEntregaRespModoNuevo==='function'?isEntregaRespModoNuevo():!!((document.getElementById('entrega-resp-modo-nuevo')||{}).checked);
  const pqrsNuevo=typeof isEntregaRespModoPqrsNuevo==='function'?isEntregaRespModoPqrsNuevo():false;
  // Expediente o PQRSD (nueva/existente): mismo mini-form según tipo Registro de la actividad
  const eSel=!nuevo&&!pqrsNuevo&&expNum&&typeof getExpById==='function'?getExpById(expNum):null;
  const tipo=resolveActividadRegistroTipo(act);
  const depto=typeof getDeptoOperativo==='function'?getDeptoOperativo():deptoActivo;
  const cfgAct=typeof cfgFor==='function'?cfgFor(depto):{};
  const inp='width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)';
  if(hint){
    if(!act)hint.textContent='';
    else if(!actividadPredEntregaExiste(act))hint.innerHTML='<span style="color:var(--or)">Esta actividad no está en la lista predeterminada. Contacte al administrador para configurarla.</span>';
    else if(esActividadOficioRequerimiento(act))hint.textContent='Oficio de requerimiento: N° oficio, N° requerimiento y días para cumplir.';
    else if(tipo==='concepto')hint.textContent='Apartado Registro: Información técnica / conceptos.';
    else if(tipo==='factura')hint.textContent='Apartado Registro: Información contable (Evaluación, TCAF, etc.).';
    else if(tipo==='acto')hint.textContent='Apartado Registro: Normatividad legal / actos administrativos.';
    else if(tipo==='ninguno')hint.textContent='Solo actividad (sin datos de Registro asociados).';
    else hint.textContent='Sin mapeo a Registro — el administrador puede configurarlo en Actividades predeterminadas.';
  }
  syncEntregaRespOficioUi();
  if(!box){syncEntregaRespNotifCorreoUi();return;}
  const esPqrsFlujo=pqrsNuevo||(typeof entregaRespEsFlujoPqrs==='function'&&entregaRespEsFlujoPqrs());
  if(esActividadOficioRequerimiento(act)&&actividadPredEntregaExiste(act)){
    // En PQRSD el N° oficio / respuesta van en «Respuesta al ciudadano»
    if(esPqrsFlujo){
      box.style.display='none';box.innerHTML='';
      syncEntregaRespNotifCorreoUi();
      return;
    }
    box.style.display='';
    const tExist=eSel?((eSel.tasks||[]).map(function(x){return typeof normalizeTask==='function'?normalizeTask(x):x;}).find(function(x){
      return x&&!x.eliminada&&esActividadOficioRequerimiento(x.actividad||'');
    })||{conceptoReqId:''}):{conceptoReqId:''};
    box.innerHTML=htmlEntregaOficioRequerimientoBlock(eSel,tExist);
    syncEntregaRespNotifCorreoUi();
    return;
  }
  if(typeof esActividadCobroPersuasivo==='function'&&esActividadCobroPersuasivo(act)&&actividadPredEntregaExiste(act)){
    if(esPqrsFlujo){
      box.style.display='none';box.innerHTML='';
      if(hint)hint.textContent='Cobro persuasivo no aplica a una PQRSD.';
      syncEntregaRespNotifCorreoUi();
      return;
    }
    box.style.display='';
    box.innerHTML=htmlEntregaCobroPersuasivoBlock(eSel);
    if(hint)hint.textContent='Cobro persuasivo: facturas vencidas de este expediente, N° de oficio y fecha límite de pago.';
    syncEntregaRespNotifCorreoUi();
    return;
  }
  if(!act||!actividadPredEntregaExiste(act)||!tipo||tipo==='ninguno'){
    box.style.display='none';box.innerHTML='';
    syncEntregaRespNotifCorreoUi();
    return;
  }
  box.style.display='';
  const hoyStr=typeof hoy==='function'?hoy():'';
  if(tipo==='concepto'){
    box.innerHTML=typeof htmlEntregaRegConceptoBlock==='function'?htmlEntregaRegConceptoBlock(eSel,{actividad:act}):'';
    if(revProfHost)revProfHost.innerHTML=htmlEntregaRevProfesionalBlock(eSel,null);
    setTimeout(function(){
      if(typeof coordSyncEntregaReview==='function')coordSyncEntregaReview('entrega-reg-concepto-coord');
    },0);
  }else if(tipo==='factura'){
    box.innerHTML=typeof htmlEntregaRegFacturaBlock==='function'?htmlEntregaRegFacturaBlock():'';
    if(typeof entregaFacSyncRemoveBtns==='function')entregaFacSyncRemoveBtns();
  }else if(tipo==='acto'){
    box.innerHTML=typeof htmlEntregaRegActoBlock==='function'?htmlEntregaRegActoBlock():'';
  }
  syncEntregaRespNotifCorreoUi();
}
function htmlEntregaRegActoBlock(){
  const inp='width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)';
  const hoyStr=typeof hoy==='function'?hoy():'';
  const depto=typeof getDeptoOperativo==='function'?getDeptoOperativo():deptoActivo;
  const cfgAct=typeof cfgFor==='function'?cfgFor(depto):{};
  const actos=(cfgAct.tiposActoAdmin||[]).map(function(t){
    const n=t.nombre||t;
    return '<option value="'+escAttr(n)+'">'+escAttr(n)+'</option>';
  }).join('');
  return '<div style="font-size:12px;font-weight:600;margin-bottom:8px;color:var(--bl)">Normatividad legal · Acto / resolución</div>'+
    '<div class="fg">'+
    '<div class="fld"><label>Tipo de acto <span style="color:var(--rd)">*</span></label><select id="entrega-reg-acto-tipo" onchange="entregaNotifRefreshCuerpoDesdeRegistro()" style="'+inp+'"><option value="">— Seleccione —</option>'+actos+'</select></div>'+
    '<div class="fld"><label>N° acto administrativo <span style="color:var(--rd)">*</span></label><input type="text" id="entrega-reg-acto-num" placeholder="Número" style="'+inp+'" oninput="entregaNotifRefreshCuerpoDesdeRegistro()" onblur="entregaRegActoNumBlur()"></div>'+
    '<div class="fld"><label>Fecha del acto</label><input type="date" id="entrega-reg-acto-fecha" value="'+hoyStr+'" style="'+inp+'"></div>'+
    '</div>';
}
function _entregaFacTiposOptionsHtml(){
  const depto=typeof getDeptoOperativo==='function'?getDeptoOperativo():(typeof deptoActivo!=='undefined'?deptoActivo:'guaviare');
  const cfgAct=typeof cfgFor==='function'?cfgFor(depto):{};
  return (cfgAct.tiposFactura||['Evaluación','Publicación','Seguimiento','TCAF','Multa','Visita adicional','Tasa retributiva'])
    .map(function(t){return '<option value="'+escAttr(t)+'">'+escAttr(t)+'</option>';}).join('');
}
function htmlEntregaFacRow(uid){
  uid=String(uid||('f'+Date.now().toString(36)));
  const inp='width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)';
  const tipos=_entregaFacTiposOptionsHtml();
  const idBase='entrega-reg-fac-'+uid;
  const moneyHtml=typeof moneyInputHtml==='function'
    ?moneyInputHtml('entrega-reg-fac-valor','','',idBase+'-valor')
    :'<input type="text" id="'+escAttr(idBase+'-valor')+'" class="entrega-reg-fac-valor" style="'+inp+'">';
  return '<div class="entrega-fac-row" data-fac-uid="'+escAttr(uid)+'" style="margin-bottom:10px;padding:8px;border:1px solid var(--bd);border-radius:var(--r);background:var(--sf2)">'+
    '<div class="fx" style="justify-content:space-between;align-items:center;margin-bottom:6px">'+
    '<div style="font-size:11px;font-weight:600;color:var(--tx2)">Factura</div>'+
    '<button type="button" class="btn bsm bic" title="Quitar factura" onclick="entregaFacRemoveRow(this)">✕</button></div>'+
    '<div class="fg">'+
    '<div class="fld"><label>Tipo de factura <span style="color:var(--rd)">*</span></label><select class="entrega-reg-fac-tipo" id="'+escAttr(idBase+'-tipo')+'" style="'+inp+'"><option value="">— Seleccione (Evaluación, TCAF…) —</option>'+tipos+'</select></div>'+
    '<div class="fld"><label>Valor (pesos)</label>'+moneyHtml+'</div>'+
    '<div class="fld"><label>Referencia / N°</label><input type="text" class="entrega-reg-fac-ref" id="'+escAttr(idBase+'-ref')+'" placeholder="N° / ref." style="'+inp+'" oninput="entregaNotifRefreshCuerpoDesdeRegistro()"></div>'+
    '<div class="fld"><label>Fecha vencimiento</label><input type="date" class="entrega-reg-fac-venc" id="'+escAttr(idBase+'-venc')+'" style="'+inp+'"></div>'+
    '<div class="fld"><label>Fecha pago (si ya pagó)</label><input type="date" class="entrega-reg-fac-pago" id="'+escAttr(idBase+'-pago')+'" style="'+inp+'"></div>'+
    '</div></div>';
}
function htmlEntregaRegFacturaBlock(){
  return '<div style="font-size:12px;font-weight:600;margin-bottom:6px;color:var(--bl)">Información contable · Factura</div>'+
    '<div style="font-size:10px;color:var(--tx3);margin-bottom:8px">Puede registrar varias facturas. Un solo PDF con todas unidas basta en Documento.</div>'+
    '<div id="entrega-fac-rows">'+htmlEntregaFacRow('1')+'</div>'+
    '<button type="button" class="btn bsm" style="margin-top:2px" onclick="entregaFacAddRow()">+ Añadir factura</button>';
}
function entregaFacAddRow(){
  const wrap=document.getElementById('entrega-fac-rows');
  if(!wrap)return;
  const uid=Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,5);
  const tmp=document.createElement('div');
  tmp.innerHTML=htmlEntregaFacRow(uid);
  wrap.appendChild(tmp.firstElementChild);
  entregaFacSyncRemoveBtns();
  if(typeof entregaNotifRefreshCuerpoDesdeRegistro==='function')entregaNotifRefreshCuerpoDesdeRegistro();
}
function entregaFacRemoveRow(btn){
  const wrap=document.getElementById('entrega-fac-rows');
  if(!wrap)return;
  const row=btn&&btn.closest?btn.closest('.entrega-fac-row'):null;
  if(!row)return;
  if(wrap.querySelectorAll('.entrega-fac-row').length<=1){
    row.querySelectorAll('input,select').forEach(function(el){if(el)el.value='';});
    if(typeof entregaNotifRefreshCuerpoDesdeRegistro==='function')entregaNotifRefreshCuerpoDesdeRegistro();
    return;
  }
  row.remove();
  entregaFacSyncRemoveBtns();
  if(typeof entregaNotifRefreshCuerpoDesdeRegistro==='function')entregaNotifRefreshCuerpoDesdeRegistro();
}
function entregaFacSyncRemoveBtns(){
  const wrap=document.getElementById('entrega-fac-rows');
  if(!wrap)return;
  const rows=wrap.querySelectorAll('.entrega-fac-row');
  rows.forEach(function(row){
    const btn=row.querySelector('button[onclick*="entregaFacRemoveRow"]');
    if(btn)btn.style.visibility=rows.length>1?'':'hidden';
  });
}
function collectEntregaFacRefsUi(){
  const refs=[];
  document.querySelectorAll('#entrega-fac-rows .entrega-fac-row, .entrega-fac-row').forEach(function(row){
    const ref=String((row.querySelector('.entrega-reg-fac-ref')||{}).value||'').trim();
    if(ref)refs.push(ref);
  });
  // Compat: campo único legacy
  if(!refs.length){
    const legacy=String((document.getElementById('entrega-reg-fac-ref')||{}).value||'').trim();
    if(legacy)refs.push(legacy);
  }
  return refs;
}
function collectEntregaFacItemsUi(){
  const rows=document.querySelectorAll('#entrega-fac-rows .entrega-fac-row');
  const items=[];
  if(rows.length){
    rows.forEach(function(row){
      const tipo=String((row.querySelector('.entrega-reg-fac-tipo')||{}).value||'').trim();
      const valorEl=row.querySelector('.entrega-reg-fac-valor')||row.querySelector('input[id$="-valor"]');
      const valorRaw=typeof moneyRaw==='function'
        ?moneyRaw(String((valorEl||{}).value||''))
        :String((valorEl||{}).value||'').trim();
      const ref=String((row.querySelector('.entrega-reg-fac-ref')||{}).value||'').trim();
      const venc=String((row.querySelector('.entrega-reg-fac-venc')||{}).value||'');
      const pago=String((row.querySelector('.entrega-reg-fac-pago')||{}).value||'');
      if(!tipo&&!ref&&!valorRaw&&!venc&&!pago)return;
      items.push({tipo:tipo,valor:valorRaw,ref:ref,venc:venc,pago:pago,persVenc:'',coacFecha:'',acuerdoPago:false});
    });
    return items;
  }
  // Compat legacy ids
  if(document.getElementById('entrega-reg-fac-tipo')||document.getElementById('entrega-reg-fac-ref')){
    const valorRaw=typeof moneyRaw==='function'
      ?moneyRaw(String((document.getElementById('entrega-reg-fac-valor')||{}).value||''))
      :String((document.getElementById('entrega-reg-fac-valor')||{}).value||'').trim();
    items.push({
      tipo:String((document.getElementById('entrega-reg-fac-tipo')||{}).value||'').trim(),
      valor:valorRaw,
      ref:String((document.getElementById('entrega-reg-fac-ref')||{}).value||'').trim(),
      venc:String((document.getElementById('entrega-reg-fac-venc')||{}).value||''),
      pago:String((document.getElementById('entrega-reg-fac-pago')||{}).value||''),
      persVenc:'',coacFecha:'',acuerdoPago:false
    });
  }
  return items;
}
function entregaRegActoNumBlur(){
  const num=String((document.getElementById('entrega-reg-acto-num')||{}).value||'').trim();
  if(!num)return;
  const expNum=String((document.getElementById('entrega-resp-exp')||{}).value||'').trim()
    ||String((window._taskModalCtx||{}).expId||'').trim();
  if(typeof validarNumeroActoDisponible==='function')validarNumeroActoDisponible(num,expNum);
}
function entregaRegConceptoNumBlur(){
  const el=document.getElementById('entrega-reg-concepto');
  const num=String((el||{}).value||'').trim();
  if(!num)return;
  if(el&&el.getAttribute('data-prefill')&&el.getAttribute('data-prefill')===num)return;
  if(typeof validarNumeroConceptoDisponible==='function')validarNumeroConceptoDisponible(num,null,null);
}
/** Actualiza el cuerpo/asunto del correo de notificación según lo digitado/seleccionado. */
function entregaNotifRefreshCuerpoDesdeRegistro(){
  const cuerpoEl=document.getElementById('entrega-notif-email-cuerpo');
  const subjEl=document.getElementById('entrega-notif-email-subject');
  if(!cuerpoEl&&!subjEl)return;
  const act=String((document.getElementById('entrega-resp-actividad')||{}).value||'').trim();
  const libre=!!((document.getElementById('entrega-resp-modo-libre')||{}).checked);
  const nuevo=!!((document.getElementById('entrega-resp-modo-nuevo')||{}).checked);
  const expNum=String((document.getElementById('entrega-resp-exp')||{}).value||'').trim();
  const expNuevo=String((document.getElementById('entrega-resp-exp-nuevo')||{}).value||'').trim();
  const e=(!libre&&!nuevo&&expNum&&typeof getExpById==='function')?getExpById(expNum):null;
  const stubT={
    actividad:act,
    desc:act,
    sinExpediente:libre,
    actoNumero:String((document.getElementById('entrega-reg-acto-num')||{}).value||'').trim(),
    actoTipo:String((document.getElementById('entrega-reg-acto-tipo')||{}).value||'').trim(),
    concepto:String((document.getElementById('entrega-reg-concepto')||{}).value||'').trim(),
    oficio:String((document.getElementById('entrega-resp-oficio')||{}).value||'').trim()
      ||String((document.getElementById('entrega-ofi-req-oficio')||{}).value||'').trim(),
    oficioNumero:String((document.getElementById('entrega-ofi-req-oficio')||{}).value||'').trim(),
    nro_oficio:String((document.getElementById('entrega-resp-oficio')||{}).value||'').trim(),
    facturaRefs:(typeof collectEntregaFacRefsUi==='function'?collectEntregaFacRefsUi():[]).join(', ')
  };
  if(stubT.facturaRefs)stubT.facturaRef=stubT.facturaRefs.split(',')[0].trim();
  if(cuerpoEl&&typeof taskReviewCuerpoNotifPredeterminado==='function')
    cuerpoEl.value=taskReviewCuerpoNotifPredeterminado(e,stubT)||'';
  if(subjEl){
    const expLbl=libre?'':(nuevo?expNuevo:expNum);
    const tipoLbl=stubT.actoTipo||act||'actividad';
    const numDoc=stubT.actoNumero||stubT.concepto||stubT.oficio||stubT.facturaRefs||'';
    const cur=String(subjEl.value||'');
    if(!cur||/^Notificación\s*—/i.test(cur)){
      subjEl.value=typeof asuntoNotificacionActividad==='function'
        ?asuntoNotificacionActividad(tipoLbl,numDoc,expLbl)
        :('Notificación — '+tipoLbl+(numDoc?' No. '+numDoc:'')+(expLbl?' — '+expLbl:''));
    }
  }
  const pqrsCuerpo=document.getElementById('pqrs-entrega-resp-cuerpo');
  if(pqrsCuerpo&&typeof pqrsAplicarPlantillaSegunTipo==='function'){
    const still=typeof _pqrsEsPlantillaRespuesta==='function'?_pqrsEsPlantillaRespuesta(pqrsCuerpo.value):!String(pqrsCuerpo.value||'').trim();
    if(still){
      const tipo=String((document.getElementById('pqrs-resp-tipo')||{}).value||'');
      const notif=!!(document.getElementById('pqrs-entrega-notif-correo')&&document.getElementById('pqrs-entrega-notif-correo').checked);
      const isMensaje=tipo===(typeof PQRS_WF_TIPO!=='undefined'?PQRS_WF_TIPO.MENSAJE:'mensaje');
      if(notif||isMensaje)pqrsAplicarPlantillaSegunTipo(typeof PQRS_WF_TIPO!=='undefined'?PQRS_WF_TIPO.MENSAJE:'mensaje',true);
      else if(tipo)pqrsAplicarPlantillaSegunTipo(tipo,true);
    }
  }
}
function syncEntregaRespConceptoCumpleUi(){
  const cumple=String((document.getElementById('entrega-reg-concepto-cumple')||{}).value||'si');
  const aplicaWrap=document.getElementById('entrega-reg-concepto-aplica-wrap');
  if(aplicaWrap)aplicaWrap.style.display=cumple==='no'?'':'none';
  if(cumple!=='no'){
    const sel=document.getElementById('entrega-reg-concepto-aplica-req');
    if(sel)sel.value='si';
  }
  const hint=document.getElementById('entrega-reg-concepto-req-hint');
  if(hint){
    const aplica=String((document.getElementById('entrega-reg-concepto-aplica-req')||{}).value||'si');
    hint.style.display=(cumple==='no'&&aplica!=='no')?'':'none';
  }
}
function getExpCoordenadasGuardadas(e){
  if(!e)return '';
  const tramId=typeof resolveExpTramiteId==='function'?resolveExpTramiteId(e):(e._tramite||'');
  const cat=typeof getInfoTecCatalogForTramite==='function'?getInfoTecCatalogForTramite(e,tramId):[];
  const def=(cat||[]).find(function(c){return c&&c.tipo==='coordenadas';});
  const campoId=def?def.id:'coord_entrega';
  const items=typeof infoTecnicaExpData==='function'?infoTecnicaExpData(e._info_tecnica_items):[];
  const it=items.find(function(i){return i&&i.campoId===campoId;});
  if(it&&it.valor)return String(it.valor).trim();
  const g=e['g_'+campoId];
  if(g)return String(g).trim();
  return '';
}
function coordJsonEqual(a,b){
  if(!a&&!b)return true;
  if(!a||!b)return false;
  try{
    const da=typeof coordData==='function'?coordData(a):JSON.parse(a);
    const db=typeof coordData==='function'?coordData(b):JSON.parse(b);
    return JSON.stringify(da)===JSON.stringify(db);
  }catch(err){return String(a).trim()===String(b).trim();}
}
function renderEntregaConceptoCoordBlock(e,coordId){
  coordId=coordId||'entrega-reg-concepto-coord';
  const saved=e?getExpCoordenadasGuardadas(e):'';
  const hasSaved=!!saved;
  let h='';
  if(hasSaved){
    const fmt=typeof fmtCoord==='function'?fmtCoord(saved):saved;
    h+='<div id="entrega-coord-review-banner" class="entrega-coord-review-banner" style="grid-column:1/-1;margin-bottom:6px">'+
      '<div style="font-size:11px;color:var(--tx2);margin-bottom:4px">Coordenadas registradas — verifique si siguen siendo las mismas:</div>'+
      '<div style="font-size:12px;font-weight:500;color:var(--tx)">'+escAttr(fmt)+'</div></div>';
  }
  h+='<div class="fld entrega-coord-field" style="grid-column:1/-1;margin-top:6px">'+
    '<label>Coordenadas'+(hasSaved?' (verificar o actualizar)':' (opcional)')+'</label>'+
    (typeof coordHtml==='function'?coordHtml(coordId,hasSaved?saved:'',{compact:true}):'')+
    '</div>';
  if(hasSaved){
    h+='<div id="entrega-coord-cambio-wrap" class="fld" style="display:none;grid-column:1/-1;margin-top:6px">'+
      '<label>Nota de cambio de coordenadas <span style="color:var(--rd)">*</span></label>'+
      '<textarea id="entrega-coord-cambio-nota" rows="2" placeholder="Indique por qué cambian las coordenadas (obligatorio si modifica los valores registrados)…" style="width:100%;padding:6px;border:1px solid var(--bd);border-radius:var(--r);font-size:12px"></textarea></div>'+
      '<input type="hidden" id="entrega-coord-baseline" value=\''+escAttr(saved)+'\'>';
  }
  return h;
}
/** Responsables del depto con cargo «Profesional» en Usuarios autorizados (sin uno mismo ni el encargado). */
function getProfesionalesRevisionDepto(deptoId){
  const d=deptoId||(typeof getDeptoOperativo==='function'?getDeptoOperativo():deptoActivo)||'guaviare';
  const yo=typeof agendaNorm==='function'?agendaNorm(responsableActivo||''):String(responsableActivo||'').toLowerCase();
  const cache=typeof _usuariosCache!=='undefined'&&Array.isArray(_usuariosCache)?_usuariosCache:[];
  const esProf=function(u){return u&&u.activo!==false&&String(u.cargo||'').trim().toLowerCase()==='profesional';};
  const enc=typeof getEncargadoDepto==='function'?agendaNorm(getEncargadoDepto(d)||''):'';
  const ins=typeof getInstructoresActivos==='function'?getInstructoresActivos(d):[];
  const out=[];
  ins.forEach(function(i){
    if(typeof instructorEsAsignableActividad==='function'&&!instructorEsAsignableActividad(i))return;
    const nom=String(i.nombre||'').trim();
    if(!nom||agendaNorm(nom)===yo||(enc&&agendaNorm(nom)===enc))return;
    const em=String(i.email||'').trim().toLowerCase();
    const u=em&&typeof getUsuarioAutorizadoByEmail==='function'
      ?getUsuarioAutorizadoByEmail(em)
      :cache.find(function(x){return x&&agendaNorm(x.nombre||'')===agendaNorm(nom);});
    if(esProf(u)&&out.indexOf(nom)<0)out.push(nom);
  });
  return out;
}
function htmlEntregaRevProfesionalBlock(e,t){
  if(!(typeof esModoResponsable==='function'&&esModoResponsable()))return'';
  // El profesional entrega directo al encargado
  if(typeof esCargoProfesional==='function'&&esCargoProfesional())return'';
  if(t){
    if(typeof taskEsMultiAsignada==='function'&&taskEsMultiAsignada(t))return'';
    if(typeof taskRevisionParCtx==='function'&&taskRevisionParCtx(t,e))return'';
  }
  const depto=(e&&e._depto)||(t&&t.depto)||'';
  const profs=getProfesionalesRevisionDepto(depto);
  if(!profs.length&&typeof ensureUsuariosFirestoreCache==='function'){
    ensureUsuariosFirestoreCache().then(function(){
      const box=document.getElementById('entrega-rev-prof-sel-box');
      if(box)box.innerHTML=htmlEntregaRevProfesionalSel(getProfesionalesRevisionDepto(depto));
    }).catch(function(){});
  }
  return '<div class="fld" style="margin:4px 0 10px">'+
    '<label style="display:flex;align-items:center;gap:6px;font-weight:600;cursor:pointer"><input type="checkbox" id="entrega-rev-prof-chk" onchange="var w=document.getElementById(\'entrega-rev-prof-sel-wrap\');if(w)w.style.display=this.checked?\'\':\'none\'"> Aplica revisión de profesional</label>'+
    '<div id="entrega-rev-prof-sel-wrap" style="display:none;margin-top:6px"><div id="entrega-rev-prof-sel-box">'+htmlEntregaRevProfesionalSel(profs)+'</div>'+
    '<div style="font-size:11px;color:var(--tx3);margin-top:4px">La entrega pasa al Por ejecutar del profesional (no a Por revisar del encargado).</div></div>'+
    '</div>';
}
function htmlEntregaRevProfesionalSel(profs){
  const inp='width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)';
  return profs.length
    ?'<select id="entrega-rev-prof-sel" style="'+inp+'"><option value="">— Seleccione profesional —</option>'+
      profs.map(function(n){return '<option value="'+escAttr(n)+'">'+escAttr(n)+'</option>';}).join('')+'</select>'
    :'<div style="font-size:11px;color:var(--or);font-weight:600">No hay profesionales configurados — solicite al administrador (Usuarios autorizados · Cargo especial «Profesional»).</div>';
}
/** N° de referencia diligenciado en la entrega (oficio, concepto, acto, factura), o ''. */
function entregaRefDiligenciadaLabel(){
  const val=function(id){return String((document.getElementById(id)||{}).value||'').trim();};
  if(val('entrega-resp-oficio')||val('entrega-ofi-req-oficio'))return'N° de oficio';
  if(val('entrega-reg-concepto'))return'N° de concepto';
  if(val('entrega-reg-acto-num'))return'N° de acto administrativo';
  const facs=document.querySelectorAll?Array.from(document.querySelectorAll('.entrega-reg-fac-ref')):[];
  if(facs.some(function(el){return String(el.value||'').trim();}))return'N° de factura';
  return'';
}
/** Adjunto opcional, salvo que se haya diligenciado un N° de referencia (PQRSD tiene su propia validación). */
function entregaValidarAdjuntoPorReferencia(adj){
  if(document.getElementById('pqrs-entrega-campos'))return true;
  const a=adj||{};
  if((a.links&&a.links.length)||(a.files&&a.files.length)||(a.anexos&&a.anexos.length)||(a.preUploaded&&a.preUploaded.length))return true;
  const ref=entregaRefDiligenciadaLabel();
  if(!ref)return true;
  notif('Diligenció '+ref+': adjunte el documento de la entrega','err');
  return false;
}
/** Profesional elegido en la entrega (casilla marcada), o '' si no aplica. */
function entregaRevProfesionalDestino(){
  const chk=document.getElementById('entrega-rev-prof-chk');
  if(!chk||!chk.checked)return'';
  const sel=document.getElementById('entrega-rev-prof-sel');
  return String(sel&&sel.value||'').trim();
}
/** Concepto pendiente de aprobación registrado por esta misma actividad (reentrega / revisión profesional). */
function conceptoPendienteDeTarea(e,t){
  if(!e||!t||!t.id)return null;
  const arr=typeof conceptosSegData==='function'?conceptosSegData(e._conceptos_seg):[];
  const tid=String(t.id);
  for(let i=arr.length-1;i>=0;i--){
    const c=arr[i];
    if(c&&c.pendienteAprobacion&&String(c.taskId||'')===tid)return c;
  }
  return null;
}
function htmlEntregaRegConceptoBlock(e,opts){
  opts=opts||{};
  const inp='width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)';
  const hoyStr=typeof hoy==='function'?hoy():'';
  const depto=typeof getDeptoOperativo==='function'?getDeptoOperativo():deptoActivo;
  const tipos=typeof getTiposConceptoCfg==='function'?getTiposConceptoCfg(depto):['Concepto técnico','Informe técnico','Otro'];
  const pre=opts.t?conceptoPendienteDeTarea(e,opts.t):null;
  const p=pre||{};
  const defTipo=p.tipoConcepto||opts.tipoConcepto||resolveActividadConceptoTipo(opts.actividad||'',depto)||'';
  const tipoOpts=tipos.map(function(t){
    return '<option value="'+escAttr(t)+'"'+(defTipo===t?' selected':'')+'>'+escAttr(t)+'</option>';
  }).join('');
  const cumple=p.cumple||'si';
  const optSel=function(v,cur){return v===cur?' selected':'';};
  const coordBlock=typeof renderEntregaConceptoCoordBlock==='function'?renderEntregaConceptoCoordBlock(e,'entrega-reg-concepto-coord'):'';
  return '<div style="font-size:12px;font-weight:600;margin-bottom:8px;color:var(--bl)">Información técnica · Concepto</div>'+
    '<div class="fg">'+
    '<div class="fld"><label>Tipo de concepto <span style="color:var(--rd)">*</span></label><select id="entrega-reg-concepto-tipo" style="'+inp+'"><option value="">— Seleccione —</option>'+tipoOpts+'</select></div>'+
    '<div class="fld"><label>N° concepto técnico <span style="color:var(--rd)">*</span></label><input type="text" id="entrega-reg-concepto" placeholder="N° concepto" value="'+escAttr(p.concepto||'')+'"'+(p.concepto?' data-prefill="'+escAttr(p.concepto)+'"':'')+' style="'+inp+'" oninput="entregaNotifRefreshCuerpoDesdeRegistro()" onblur="entregaRegConceptoNumBlur()"></div>'+
    '<div class="fld"><label>Fecha elaboración</label><input type="date" id="entrega-reg-concepto-fecha" value="'+escAttr(p.fecha||hoyStr)+'" style="'+inp+'"></div>'+
    '<div class="fld"><label>¿Cumple?</label><select id="entrega-reg-concepto-cumple" onchange="syncEntregaRespConceptoCumpleUi()" style="'+inp+'"><option value="si"'+optSel('si',cumple)+'>Cumple</option><option value="no"'+optSel('no',cumple)+'>No cumple</option><option value="na"'+optSel('na',cumple)+'>No aplica</option></select></div>'+
    '<div class="fld" id="entrega-reg-concepto-aplica-wrap" style="display:'+(cumple==='no'?'':'none')+'"><label>¿Aplica requerimiento?</label><select id="entrega-reg-concepto-aplica-req" onchange="syncEntregaRespConceptoCumpleUi()" style="'+inp+'"><option value="si">Sí</option><option value="no"'+(pre&&cumple==='no'&&!p.aplicaReq?' selected':'')+'>No</option></select></div>'+
    '<div class="fld" style="grid-column:1/-1"><label>Observaciones / recomendaciones</label><textarea id="entrega-reg-concepto-obs" style="min-height:55px;'+inp+'">'+(typeof escTextarea==='function'?escTextarea(p.observaciones||''):escAttr(p.observaciones||''))+'</textarea></div>'+
    coordBlock+
    '</div>'+
    '<div id="entrega-reg-concepto-req-hint" style="display:none"></div>';
}
function coordSyncEntregaReview(id){
  if(String(id||'')!=='entrega-reg-concepto-coord')return;
  const baseEl=document.getElementById('entrega-coord-baseline');
  const wrap=document.getElementById('entrega-coord-cambio-wrap');
  if(!baseEl||!wrap)return;
  const hid=document.getElementById(id);
  const cur=hid?String(hid.value||'').trim():'';
  const base=String(baseEl.value||'').trim();
  const changed=!!base&&(!cur||!coordJsonEqual(cur,base));
  wrap.style.display=changed?'':'none';
  if(!changed){
    const nota=document.getElementById('entrega-coord-cambio-nota');
    if(nota)nota.value='';
  }
}
function syncEntregaRespActoVencUi(){
  // La fecha de vencimiento del acto ya no se pide en la entrega a revisión;
  // se diligencia al notificar (correo / presencial / WhatsApp / aviso).
}
function collectEntregaRespRegistroPayload(actividad){
  const tipo=resolveActividadRegistroTipo(actividad);
  if(!tipo||tipo==='ninguno')return null;
  if(tipo==='concepto'){
    if(!document.getElementById('entrega-reg-concepto'))return null;
    const cumple=String((document.getElementById('entrega-reg-concepto-cumple')||{}).value||'si');
    const coordEl=document.getElementById('entrega-reg-concepto-coord');
    if(coordEl&&typeof coordSync==='function'){
      try{coordSync('entrega-reg-concepto-coord',null,true);}catch(err){}
    }
    const coordenadas=coordEl?String(coordEl.value||'').trim():'';
    const tipoConcepto=String((document.getElementById('entrega-reg-concepto-tipo')||{}).value||'').trim();
    if(!tipoConcepto){
      notif('Seleccione el tipo de concepto','err');
      return false;
    }
    const conceptoNum=String((document.getElementById('entrega-reg-concepto')||{}).value||'').trim();
    if(!conceptoNum){
      notif('Indique el N° de concepto técnico','err');
      return false;
    }
    const revChk=document.getElementById('entrega-rev-prof-chk');
    if(revChk&&revChk.checked&&!entregaRevProfesionalDestino()){
      notif('Seleccione el profesional que revisará el concepto','err');
      return false;
    }
    const baseline=String((document.getElementById('entrega-coord-baseline')||{}).value||'').trim();
    let coordCambioNota='';
    let coordAnterior='';
    if(baseline&&(!coordenadas||!coordJsonEqual(coordenadas,baseline))){
      coordCambioNota=String((document.getElementById('entrega-coord-cambio-nota')||{}).value||'').trim();
      if(!coordCambioNota){
        notif('Indique el motivo del cambio de coordenadas','err');
        return false;
      }
      coordAnterior=baseline;
    }
    const aplicaReq=cumple==='no'&&String((document.getElementById('entrega-reg-concepto-aplica-req')||{}).value||'si')!=='no';
    const conceptoReqId=aplicaReq?('cr_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,6)):'';
    const presentadoPor=String(
      (typeof responsableActivo!=='undefined'&&responsableActivo)
      ||(typeof taskComentarioAutor==='function'?taskComentarioAutor():'')
      ||''
    ).trim();
    return{tipo:'concepto',item:{
      tipoConcepto:tipoConcepto,
      fecha:String((document.getElementById('entrega-reg-concepto-fecha')||{}).value||(typeof hoy==='function'?hoy():'')),
      concepto:conceptoNum,
      observaciones:String((document.getElementById('entrega-reg-concepto-obs')||{}).value||'').trim(),
      cumple:cumple,
      aplicaReq:aplicaReq,
      conceptoReqId:conceptoReqId,
      presentadoPor:presentadoPor,
      coordenadas:coordenadas,
      coordCambioNota:coordCambioNota,
      coordAnterior:coordAnterior,
      reqOficio:'',
      reqNum:'',
      reqNotif:'',
      reqDias:'',
      reqVence:'',
      reqMedio:'',
      reqCumplido:false,reqFechaCump:'',trasladoSan:false,expSan:'',
      pendienteAprobacion:true
    }};
  }
  if(tipo==='factura'){
    if(!document.querySelector('.entrega-fac-row')&&!document.getElementById('entrega-reg-fac-tipo'))return null;
    const items=typeof collectEntregaFacItemsUi==='function'?collectEntregaFacItemsUi():[];
    if(!items.length){
      notif('Diligencie al menos una factura (tipo obligatorio)','err');
      return false;
    }
    for(let i=0;i<items.length;i++){
      if(!items[i].tipo){
        notif('Seleccione el tipo de factura en la fila '+(i+1)+' (Evaluación, TCAF, etc.)','err');
        return false;
      }
    }
    return{tipo:'factura',item:items[0],items:items};
  }
  if(tipo==='acto'){
    if(!document.getElementById('entrega-reg-acto-tipo'))return null;
    const tipoActo=String((document.getElementById('entrega-reg-acto-tipo')||{}).value||'').trim();
    const numero=String((document.getElementById('entrega-reg-acto-num')||{}).value||'').trim();
    if(!tipoActo){notif('Seleccione el tipo de acto / resolución','err');return false;}
    if(!numero){notif('Indique el N° de acto administrativo','err');return false;}
    return{tipo:'acto',item:{
      actoAdminId:'aa_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,6),
      tipo:tipoActo,
      numero:numero,
      fecha:String((document.getElementById('entrega-reg-acto-fecha')||{}).value||(typeof hoy==='function'?hoy():'')),
      vencimiento:'',
      prorrogas:[],trasladoSan:false,expSan:'',archivoNum:'',archivoFecha:'',
      pendienteAprobacion:true
    }};
  }
  return null;
}
function appendRegistroDesdeEntrega(e,payload,taskOpt){
  if(!e||!payload||(!payload.item&&!(payload.items&&payload.items.length)))return false;
  const item=payload.item||(payload.items&&payload.items[0])||null;
  const t=taskOpt||null;
  const tid=t?String(t.id||'').trim():String((window._taskModalCtx||{}).taskId||'').trim();
  if(item&&tid)item.taskId=tid;
  if(payload.tipo==='concepto'){
    const arr=typeof conceptosSegData==='function'?conceptosSegData(e._conceptos_seg):[];
    if(!item.concepto&&!item.observaciones&&!item.coordenadas&&!item.tipoConcepto)return false;
    if(item.pendienteAprobacion!==false)item.pendienteAprobacion=true;
    arr.push(item);
    e._conceptos_seg=JSON.stringify(arr);
    if(t){
      t.concepto=item.concepto||'';
      t.conceptoTipo=item.tipoConcepto||'';
      if(item.conceptoReqId)t.conceptoReqId=item.conceptoReqId;
    }
    if(item.coordenadas){
      const coordOpts={};
      if(item.coordCambioNota){
        coordOpts.notaCambio=item.coordCambioNota;
        coordOpts.coordAnterior=item.coordAnterior||'';
        coordOpts.coordAnteriorFmt=typeof fmtCoord==='function'?fmtCoord(item.coordAnterior):'';
      }
      appendCoordEntregaAInfoTecnica(e,item.coordenadas,coordOpts);
    }
    if(item.aplicaReq&&item.conceptoReqId){
      ensureOficioRequerimientoTask(e,item,t);
    }
    return true;
  }
  if(payload.tipo==='factura'){
    const items=Array.isArray(payload.items)&&payload.items.length
      ?payload.items
      :(payload.item?[payload.item]:[]);
    if(!items.length)return false;
    const arr=typeof facturasData==='function'?facturasData(e._facturas_extra):[];
    const refs=[];
    items.forEach(function(it){
      if(!it||(!it.tipo&&!it.ref&&!it.valor))return;
      const copy=Object.assign({},it);
      if(tid)copy.taskId=tid;
      if(copy.pendienteAprobacion!==false)copy.pendienteAprobacion=true;
      arr.push(copy);
      if(copy.ref)refs.push(String(copy.ref).trim());
    });
    e._facturas_extra=JSON.stringify(arr);
    if(t){
      t.facturaRefs=refs.join(', ');
      t.facturaRef=refs[0]||'';
    }
    return true;
  }
  if(payload.tipo==='acto'){
    const arr=typeof actosAdminData==='function'?actosAdminData(e._actos_admin):[];
    const clean=typeof cleanActoForStore==='function'?cleanActoForStore(item):Object.assign({},item);
    if(!clean.tipo&&!clean.numero)return false;
    if(!clean.actoAdminId)clean.actoAdminId='aa_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,6);
    clean.vencimiento=clean.vencimiento||'';
    if(clean.pendienteAprobacion!==false)clean.pendienteAprobacion=true;
    if(tid)clean.taskId=tid;
    arr.push(clean);
    e._actos_admin=JSON.stringify(arr);
    // No fijar _resolucion hasta aprobar la entrega
    try{
      const ctx=window._taskModalCtx||{};
      let tk=t;
      if(!tk&&ctx.taskId&&typeof getTaskFromExp==='function')tk=getTaskFromExp(e,ctx.taskId);
      if(!tk&&e.tasks&&e.tasks.length)tk=e.tasks[e.tasks.length-1];
      if(tk){
        tk.actoAdminId=clean.actoAdminId;
        tk.esActoAdmin=true;
        tk.actoNumero=clean.numero||'';
        tk.actoTipo=clean.tipo||'';
      }
    }catch(errLink){}
    return true;
  }
  return false;
}
/** Al devolver para corregir o eliminar entrega: quita N° pendientes (acto/concepto/factura/oficio/req)
 *  vinculados a la tarea para que se puedan volver a digitar.
 *  opts.forceAll — al eliminar la entrega, libera todos los registros de esa tarea (no solo pendienteAprobacion). */
function retirarRegistroPendienteDeEntrega(e,t,opts){
  if(!t)return false;
  opts=opts||{};
  const forceAll=!!opts.forceAll;
  const tid=String(t.id||'').trim();
  let changed=false;
  ['oficio','nro_oficio','_oficio','oficioNumero'].forEach(function(k){
    if(t[k]){t[k]='';changed=true;}
  });
  if(t.oficioPendienteAprobacion){delete t.oficioPendienteAprobacion;changed=true;}
  if(t.concepto){t.concepto='';changed=true;}
  if(t.conceptoTipo){t.conceptoTipo='';changed=true;}
  // Oficio de requerimiento: el vínculo con el concepto es de la actividad (la reentrega lo necesita).
  const esOfiReq=!!t.esOficioRequerimiento||esActividadOficioRequerimiento(t.actividad||t.desc||'');
  if(t.conceptoReqId&&!esOfiReq){delete t.conceptoReqId;changed=true;}
  if(esOfiReq&&t.reqNum){t.reqNum='';changed=true;}
  if(t.actoNumero){t.actoNumero='';changed=true;}
  if(t.actoTipo){t.actoTipo='';changed=true;}
  if(!e){
    if(t.actoAdminId){delete t.actoAdminId;changed=true;}
    if(t.esActoAdmin){delete t.esActoAdmin;changed=true;}
    return changed;
  }
  try{
    const arr=typeof actosAdminData==='function'?actosAdminData(e._actos_admin):[];
    const actoId=String(t.actoAdminId||'').trim();
    const removed=[];
    const next=arr.filter(function(a){
      if(!a)return false;
      const byId=actoId&&String(a.actoAdminId||'')===actoId;
      const byTask=tid&&String(a.taskId||'')===tid;
      if(byId||byTask){removed.push(a);return false;}
      return true;
    });
    if(next.length!==arr.length){
      e._actos_admin=JSON.stringify(next);
      changed=true;
      const remNums=removed.map(function(a){return String(a.numero||'').trim();}).filter(Boolean);
      if(e._resolucion&&remNums.indexOf(String(e._resolucion).trim())>=0){
        let lastOk=null;
        for(let i=next.length-1;i>=0;i--){
          if(next[i]&&next[i].numero&&!next[i].pendienteAprobacion){lastOk=next[i];break;}
        }
        if(lastOk){e._resolucion=lastOk.numero;e._fecha_res=lastOk.fecha||'';}
        else{e._resolucion='';e._fecha_res='';}
      }
    }
  }catch(err){}
  if(t.actoAdminId){delete t.actoAdminId;changed=true;}
  if(t.esActoAdmin){delete t.esActoAdmin;changed=true;}
  try{
    const carr=typeof conceptosSegData==='function'?conceptosSegData(e._conceptos_seg):[];
    let cChanged=false;
    const nextC=[];
    for(let i=0;i<carr.length;i++){
      const c=carr[i];
      if(!c)continue;
      if(tid&&String(c.taskId||'')===tid&&(forceAll||c.pendienteAprobacion)){cChanged=true;continue;}
      if(esOfiReq&&t.conceptoReqId&&String(c.conceptoReqId||'')===String(t.conceptoReqId)){
        if((forceAll||c.reqPendienteAprobacion)&&!c.reqNotif&&(c.reqOficio||c.reqNum||c.reqPendienteAprobacion)){
          c.reqOficio='';c.reqNum='';c.reqDias='';c.reqMedio='';c.reqNotif='';c.reqVence='';
          delete c.reqPendienteAprobacion;
          cChanged=true;
        }
      }
      nextC.push(c);
    }
    if(cChanged){e._conceptos_seg=JSON.stringify(nextC);changed=true;}
  }catch(err){}
  try{
    const farr=typeof facturasData==='function'?facturasData(e._facturas_extra):[];
    let fChanged=false;
    const nextF=[];
    for(let i=0;i<farr.length;i++){
      const f=farr[i];
      if(!f)continue;
      const byTask=tid&&String(f.taskId||'')===tid;
      const byPers=tid&&String(f.persTaskId||'')===tid;
      if(!byTask&&!byPers){nextF.push(f);continue;}
      const liberar=forceAll||!!f.pendienteAprobacion||byPers;
      if(!liberar){nextF.push(f);continue;}
      // Mora preexistente vinculada al persuasivo: conservar la factura y solo desvincular.
      if(byPers&&String(f.venc||'').trim()){
        delete f.persOficio;delete f.persTaskId;delete f.persGrupoId;
        delete f.persExp;delete f.persVenc;delete f.persPagoValor;
        if(byTask)delete f.taskId;
        delete f.pendienteAprobacion;
        fChanged=true;
        nextF.push(f);
        continue;
      }
      // Factura digitalizada en la entrega (o persuasivo sin venc): se elimina para reusar el N°.
      fChanged=true;
    }
    if(fChanged){e._facturas_extra=JSON.stringify(nextF);changed=true;}
  }catch(err){}
  return changed;
}
/** Al aprobar la entrega: confirma N° pendientes (ya no se liberan al devolver). */
function confirmarRegistroPendienteDeEntrega(e,t){
  if(!t)return false;
  const tid=String(t.id||'').trim();
  let changed=false;
  if(t.oficioPendienteAprobacion){delete t.oficioPendienteAprobacion;changed=true;}
  if(!e)return changed;
  try{
    const arr=typeof actosAdminData==='function'?actosAdminData(e._actos_admin):[];
    let aChanged=false;
    arr.forEach(function(a){
      if(!a)return;
      const linked=(tid&&String(a.taskId||'')===tid)||(t.actoAdminId&&String(a.actoAdminId||'')===String(t.actoAdminId));
      if(linked&&a.pendienteAprobacion){
        delete a.pendienteAprobacion;
        aChanged=true;
        if(a.numero&&!e._resolucion){e._resolucion=a.numero;e._fecha_res=a.fecha||'';}
      }
    });
    if(aChanged){e._actos_admin=JSON.stringify(arr);changed=true;}
  }catch(err){}
  try{
    const carr=typeof conceptosSegData==='function'?conceptosSegData(e._conceptos_seg):[];
    let cChanged=false;
    carr.forEach(function(c){
      if(!c)return;
      if(tid&&String(c.taskId||'')===tid&&c.pendienteAprobacion){delete c.pendienteAprobacion;cChanged=true;}
      if(t.conceptoReqId&&String(c.conceptoReqId||'')===String(t.conceptoReqId)&&c.reqPendienteAprobacion){
        delete c.reqPendienteAprobacion;cChanged=true;
      }
    });
    if(cChanged){e._conceptos_seg=JSON.stringify(carr);changed=true;}
  }catch(err){}
  try{
    const farr=typeof facturasData==='function'?facturasData(e._facturas_extra):[];
    let fChanged=false;
    farr.forEach(function(f){
      if(!f)return;
      const linked=tid&&(String(f.taskId||'')===tid||String(f.persTaskId||'')===tid);
      if(linked&&f.pendienteAprobacion){delete f.pendienteAprobacion;fChanged=true;}
    });
    if(fChanged){e._facturas_extra=JSON.stringify(farr);changed=true;}
  }catch(err){}
  return changed;
}

const ACT_OFICIO_REQUERIMIENTO='Oficio de requerimiento';
function esActividadOficioRequerimiento(nombreAct){
  return /^oficio\s+de\s+requerimiento$/i.test(String(nombreAct||'').trim());
}
function findConceptoByReqId(e,conceptoReqId){
  const id=String(conceptoReqId||'').trim();
  if(!e||!id)return null;
  const arr=typeof conceptosSegData==='function'?conceptosSegData(e._conceptos_seg):[];
  for(let i=0;i<arr.length;i++){
    if(arr[i]&&String(arr[i].conceptoReqId||'')===id)return{item:arr[i],index:i,arr:arr};
  }
  return null;
}
/**
 * Destinatario del Oficio de requerimiento:
 * 1) quien presentó el concepto (presentadoPor),
 * 2) técnico del ciclo revisión par (responsable→profesional→NCA),
 * 3) quien entrega ahora (entrega directa al NCA).
 */
function destOficioRequerimientoConcepto(e,conceptoItem,taskOpt){
  const presentado=String((conceptoItem&&conceptoItem.presentadoPor)||'').trim();
  if(presentado)return presentado;
  const tid=String((conceptoItem&&conceptoItem.taskId)||(taskOpt&&taskOpt.id)||'').trim();
  let tConcepto=taskOpt||null;
  if(!tConcepto&&e&&tid){
    tConcepto=(e.tasks||[]).map(function(x){return typeof normalizeTask==='function'?normalizeTask(x):x;})
      .find(function(x){return x&&!x.eliminada&&String(x.id||'')===tid;})||null;
  }
  if(tConcepto){
    const ctx=typeof taskRevisionParCtx==='function'?taskRevisionParCtx(tConcepto,e)
      :(typeof taskRevisionParNombresDesdeHistorial==='function'?taskRevisionParNombresDesdeHistorial(tConcepto):null);
    const tec=String((ctx&&ctx.tecnico)||'').trim();
    if(tec)return tec;
  }
  return String(
    (typeof responsableActivo!=='undefined'&&responsableActivo)
    ||(typeof taskComentarioAutor==='function'?taskComentarioAutor():'')
    ||''
  ).trim();
}
window.destOficioRequerimientoConcepto=destOficioRequerimientoConcepto;
function ensureOficioRequerimientoTask(e,conceptoItem,taskOpt){
  if(!e||!conceptoItem||!conceptoItem.conceptoReqId)return null;
  e.tasks=Array.isArray(e.tasks)?e.tasks:[];
  const reqId=String(conceptoItem.conceptoReqId);
  // Destino primero (presentadoPor → técnico revpar → quien entrega); luego fijar presentadoPor
  // si faltaba, para no atribuir el concepto al profesional que solo reenvía.
  const responsable=destOficioRequerimientoConcepto(e,conceptoItem,taskOpt||null);
  if(!responsable)return null;
  if(!String(conceptoItem.presentadoPor||'').trim())conceptoItem.presentadoPor=responsable;
  const eq=typeof agendaNorm==='function'
    ?function(a,b){return agendaNorm(a)===agendaNorm(b);}
    :function(a,b){return String(a||'').trim().toLowerCase()===String(b||'').trim().toLowerCase();};
  const existing=e.tasks.map(function(t){return typeof normalizeTask==='function'?normalizeTask(t):t;}).find(function(t){
    return t&&!t.eliminada&&String(t.conceptoReqId||'')===reqId&&esActividadOficioRequerimiento(t.actividad||t.desc||'');
  });
  if(existing){
    // Realinear si quedó en el profesional (reentrega) y aún no se ha ejecutado.
    const est=typeof estadoTask==='function'?estadoTask(existing):String(existing.estado||'');
    const pendiente=!String(existing.fechaReportada||'').trim()
      &&!String(existing.fechaAtendida||'').trim()
      &&est!=='Atendida'&&est!=='Por verificar'&&est!=='Por corregir';
    if(pendiente&&!eq(existing.responsable,responsable)){
      existing.responsable=responsable;
      existing.responsables=[responsable];
      existing.asignados=[{nombre:responsable,fechaReportada:'',fechaAtendida:'',estado:'pendiente'}];
      if(!Array.isArray(existing.historial))existing.historial=[];
      existing.historial.push({
        tipo:'auto_oficio_requerimiento_realineado',
        fecha:typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10),
        ts:Date.now(),
        por:'sistema',
        a:responsable,
        nota:'Oficio reasignado a quien presentó el concepto (no al revisor profesional)'
      });
      if(typeof syncTaskAggregateState==='function')syncTaskAggregateState(existing);
      if(typeof logAudit==='function')logAudit('Oficio de requerimiento realineado ['+e._exp+'] → '+responsable,'expedientes',e._exp);
    }
    return existing;
  }
  const hoyStr=typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10);
  const vence=typeof calcVenceConUnidad==='function'?calcVenceConUnidad(hoyStr,1,'dias'):hoyStr;
  const detalle=conceptoItem.concepto?('Concepto '+conceptoItem.concepto):(conceptoItem.tipoConcepto||'');
  const t={
    id:typeof genTaskId==='function'?genTaskId():('tk_'+Date.now()),
    actividad:ACT_OFICIO_REQUERIMIENTO,
    detalle:detalle,
    desc:ACT_OFICIO_REQUERIMIENTO+(detalle?' — '+detalle:''),
    responsable:responsable,
    responsables:[responsable],
    asignados:[{nombre:responsable,fechaReportada:'',fechaAtendida:'',estado:'pendiente'}],
    entregaModo:'individual',
    plazoDias:'1',
    plazoUnidad:'dias',
    vence:vence,
    fechaAtendida:'',
    fechaReportada:'',
    estado:'En ejecución',
    prioritaria:true,
    eliminada:false,
    comentarios:[],
    historial:[{
      tipo:'auto_oficio_requerimiento',
      fecha:hoyStr,
      por:responsable,
      nota:'Creada automáticamente al registrar concepto que no cumple y aplica requerimiento'
    }],
    soportes:[],
    notasDoc:[],
    conceptoReqId:reqId,
    esOficioRequerimiento:true,
    origen:'auto_concepto_req'
  };
  const nt=typeof normalizeTask==='function'?normalizeTask(t):t;
  e.tasks.push(nt);
  if(typeof logAudit==='function')logAudit('Oficio de requerimiento autoasignado ['+e._exp+'] a '+responsable,'expedientes',e._exp);
  return nt;
}
function htmlEntregaOficioRequerimientoBlock(e,t){
  const inp='width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)';
  const hit=e&&t?findConceptoByReqId(e,t.conceptoReqId):null;
  const c=hit?hit.item:{};
  const notifCorreo=String(c.reqMedio||'')==='correo'
    ||!!(t&&(t.notifCorreoEntrega||(t.firmaWf&&t.firmaWf.notif_correo_entrega)));
  const notifHtml=typeof htmlEntregaNotifCorreoCheck==='function'
    ?htmlEntregaNotifCorreoCheck({
      id:'entrega-notif-correo',
      checked:notifCorreo,
      e:e,
      t:t,
      actividad:String((t&&(t.actividad||t.desc))||'Oficio de requerimiento').trim()
    })
    :'<label style="display:flex;align-items:flex-start;gap:8px;font-size:12px;font-weight:600;cursor:pointer;margin:0"><input type="checkbox" id="entrega-notif-correo"'+(notifCorreo?' checked':'')+' onchange="entregaNotifCorreoToggleUi(\'entrega-notif-correo\')" style="margin-top:2px;width:15px;height:15px;accent-color:var(--bl);flex-shrink:0"><span>Se notificará por correo electrónico</span></label>';
  return '<div style="font-size:12px;font-weight:600;margin-bottom:8px;color:var(--or)">Oficio de requerimiento</div>'+
    '<input type="hidden" id="entrega-ofi-req-concepto-id" value="'+escAttr(t&&t.conceptoReqId||c.conceptoReqId||'')+'">'+
    '<div class="fg">'+
    '<div class="fld"><label>N° de oficio <span style="color:var(--rd)">*</span></label><input type="text" id="entrega-ofi-req-oficio" value="'+escAttr(c.reqOficio||'')+'" placeholder="Ej. DSGV-E261485" style="'+inp+'" oninput="entregaNotifRefreshCuerpoDesdeRegistro()"></div>'+
    '<div class="fld"><label>N° requerimiento <span style="color:var(--rd)">*</span></label><input type="text" id="entrega-ofi-req-num" value="'+escAttr(c.reqNum||(t&&t.reqNum)||'')+'" placeholder="N° requerimiento" style="'+inp+'" oninput="entregaNotifRefreshCuerpoDesdeRegistro()"></div>'+
    '<div class="fld"><label>Días hábiles para cumplir <span style="color:var(--rd)">*</span></label><input type="number" id="entrega-ofi-req-dias" min="1" value="'+escAttr(c.reqDias||(t&&t.terminoCumplPropuesto&&t.terminoCumplPropuesto.dias)||'')+'" placeholder="Ej. 10" style="'+inp+'"></div>'+
    '</div>'+
    '<div style="margin-top:10px">'+notifHtml+'</div>';
}
function syncEntregaOfiReqMedioUi(){
  // Compat: el medio inmediato ya no se captura en la entrega (solo checkbox de correo).
}
function collectEntregaOficioRequerimientoPayload(){
  if(!document.getElementById('entrega-ofi-req-num')&&!document.getElementById('entrega-ofi-req-oficio'))return null;
  const oficio=String((document.getElementById('entrega-ofi-req-oficio')||{}).value||'').trim();
  const reqNum=String((document.getElementById('entrega-ofi-req-num')||{}).value||'').trim();
  const dias=String((document.getElementById('entrega-ofi-req-dias')||{}).value||'').trim();
  const notifCorreo=typeof entregaNotifCorreoCheckedFromUi==='function'
    ?!!entregaNotifCorreoCheckedFromUi()
    :!!(document.getElementById('entrega-notif-correo')&&document.getElementById('entrega-notif-correo').checked);
  const medio=notifCorreo?'correo':'';
  const conceptoReqId=String((document.getElementById('entrega-ofi-req-concepto-id')||{}).value||'').trim();
  if(!oficio){notif('Indique el N° de oficio','err');return false;}
  if(!reqNum){notif('Indique el N° de requerimiento','err');return false;}
  if(!dias||isNaN(Number(dias))||Number(dias)<1){notif('Indique los días para cumplir (mínimo 1)','err');return false;}
  return{
    tipo:'oficio_requerimiento',
    item:{
      conceptoReqId:conceptoReqId,
      reqOficio:oficio,
      reqNum:reqNum,
      reqDias:dias,
      reqMedio:medio,
      reqNotif:'',
      reqVence:''
    }
  };
}
function applyEntregaOficioRequerimiento(e,t,item){
  if(!e||!item)return false;
  const reqId=String(item.conceptoReqId||(t&&t.conceptoReqId)||'').trim();
  const hit=findConceptoByReqId(e,reqId);
  if(!hit)return applyEntregaOficioRequerimientoSinConcepto(e,t,item);
  if(typeof validarNumeroRequerimientoDisponible==='function'){
    if(!validarNumeroRequerimientoDisponible(item.reqNum,e._exp,hit.index))return false;
  }
  if(typeof validarNumeroOficioDisponible==='function'&&item.reqOficio){
    if(!validarNumeroOficioDisponible(item.reqOficio,e._exp))return false;
  }
  hit.item.reqOficio=item.reqOficio;
  hit.item.reqNum=item.reqNum;
  hit.item.reqDias=item.reqDias;
  hit.item.reqMedio=item.reqMedio||'';
  hit.item.aplicaReq=true;
  hit.item.reqPendienteAprobacion=true;
  if(!hit.item.reqNotif)hit.item.reqUnidad='habiles';
  if(item.reqNotif){
    hit.item.reqNotif=item.reqNotif;
    hit.item.reqVence=item.reqVence||(typeof calcReqVence==='function'?calcReqVence(item.reqNotif,item.reqDias,hit.item.reqUnidad):'');
  }
  e._conceptos_seg=JSON.stringify(hit.arr);
  if(t){
    t.conceptoReqId=reqId;
    t.esOficioRequerimiento=true;
    if(item.reqOficio){
      t.oficioNumero=item.reqOficio;
      t.oficio=item.reqOficio;
      t.nro_oficio=item.reqOficio;
      t._oficio=item.reqOficio;
      t.oficioPendienteAprobacion=true;
    }
  }
  return true;
}
/**
 * Requerimiento sin concepto (autoentrega o vínculo perdido): los datos quedan en la actividad y
 * los días como término propuesto; el término corre al aprobar / notificar (requerimientos.js).
 */
function applyEntregaOficioRequerimientoSinConcepto(e,t,item){
  if(!t){
    notif('No se encontró la actividad del oficio de requerimiento; recargue e intente de nuevo','err');
    return false;
  }
  if(typeof validarNumeroRequerimientoDisponible==='function'){
    if(!validarNumeroRequerimientoDisponible(item.reqNum,null,null))return false;
  }
  if(typeof validarNumeroOficioDisponible==='function'&&item.reqOficio){
    if(!validarNumeroOficioDisponible(item.reqOficio,e._exp))return false;
  }
  t.esOficioRequerimiento=true;
  t.reqNum=item.reqNum;
  t.reqMedio=item.reqMedio||'';
  const dias=parseInt(item.reqDias,10)||0;
  if(dias>0)t.terminoCumplPropuesto={dias:dias};
  if(item.reqOficio){
    t.oficioNumero=item.reqOficio;
    t.oficio=item.reqOficio;
    t.nro_oficio=item.reqOficio;
    t._oficio=item.reqOficio;
    t.oficioPendienteAprobacion=true;
  }
  return true;
}
function applyConceptoReqDesdeNotificacion(e,t,fechaNotif,canal){
  if(!e||!t||!esActividadOficioRequerimiento(t.actividad||t.desc||''))return false;
  const hit=findConceptoByReqId(e,t.conceptoReqId);
  if(!hit||!hit.item)return false;
  if(hit.item.reqNotif)return true;
  const fecha=String(fechaNotif||(typeof hoy==='function'?hoy():'')).trim();
  if(!fecha)return false;
  hit.item.reqNotif=fecha;
  hit.item.reqMedio=canal||hit.item.reqMedio||'correo';
  if(!hit.item.reqUnidad)hit.item.reqUnidad='habiles';
  hit.item.reqVence=typeof calcReqVence==='function'?calcReqVence(fecha,hit.item.reqDias,hit.item.reqUnidad):'';
  e._conceptos_seg=JSON.stringify(hit.arr);
  if(typeof persistExpedienteGranular==='function')persistExpedienteGranular(e,false);
  else if(typeof persistExpLocal==='function')persistExpLocal();
  return true;
}

function findActoByAdminId(e,actoAdminId){
  const id=String(actoAdminId||'').trim();
  if(!e||!id)return null;
  const arr=typeof actosAdminData==='function'?actosAdminData(e._actos_admin):[];
  for(let i=0;i<arr.length;i++){
    if(arr[i]&&String(arr[i].actoAdminId||'')===id)return{item:arr[i],index:i,arr:arr};
  }
  return null;
}
function taskTieneActoAdminPendienteVenc(e,t){
  if(!t)return false;
  if(t.actoAdminId||t.esActoAdmin)return true;
  const act=String(t.actividad||t.desc||'').trim();
  if(typeof resolveActividadRegistroTipo==='function'&&resolveActividadRegistroTipo(act)==='acto')return true;
  return false;
}
function resolveActoParaNotificacion(e,t){
  if(!e||!t)return null;
  let hit=findActoByAdminId(e,t.actoAdminId);
  if(hit)return hit;
  const arr=typeof actosAdminData==='function'?actosAdminData(e._actos_admin):[];
  if(!arr.length)return null;
  // Preferir el último acto sin vencimiento; si no, el último
  for(let i=arr.length-1;i>=0;i--){
    if(arr[i]&&!String(arr[i].vencimiento||'').trim())return{item:arr[i],index:i,arr:arr};
  }
  return{item:arr[arr.length-1],index:arr.length-1,arr:arr};
}
function htmlTramiteNotifActoVencBlock(e,t){
  if(!taskTieneActoAdminPendienteVenc(e,t))return'';
  const hit=resolveActoParaNotificacion(e,t);
  const a=hit?hit.item:{};
  const tieneCfg=typeof getTipoActo==='function'&&a.tipo?!!(getTipoActo(a.tipo)||{}).tieneVencimiento:true;
  const defSi=!!(a.vencimiento||tieneCfg);
  const venc=String(a.vencimiento||'');
  return '<div id="tramite-notif-acto-venc-box" style="margin-bottom:10px;padding:10px;border:1px solid var(--bd);border-radius:var(--r);background:var(--sf);border-left:3px solid var(--bl)">'+
    '<div style="font-size:12px;font-weight:600;margin-bottom:6px;color:var(--bl)">Acto / resolución · Vencimiento</div>'+
    '<input type="hidden" id="tramite-notif-acto-id" value="'+escAttr(a.actoAdminId||t.actoAdminId||'')+'">'+
    '<div class="fld" style="margin-bottom:8px"><label>¿El acto administrativo cuenta con fecha de vencimiento? <span class="req-star">*</span></label>'+
    '<select id="tramite-notif-acto-tiene-venc" onchange="syncTramiteNotifActoVencUi()" style="width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)">'+
    '<option value="si"'+(defSi?' selected':'')+'>Sí</option>'+
    '<option value="no"'+(defSi?'':' selected')+'>No</option>'+
    '</select></div>'+
    '<div class="fld" id="tramite-notif-acto-venc-wrap" style="'+(defSi?'':'display:none')+'"><label>Fecha de vencimiento <span class="req-star">*</span></label>'+
    '<input type="date" id="tramite-notif-acto-venc" value="'+escAttr(venc)+'" style="width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)">'+
    '<div style="font-size:11px;color:var(--tx2);margin-top:4px">A partir de esta fecha se calcula la vigencia; si vence, el expediente mostrará el flag de resolución vencida. También puede modificarse en Registro → Normatividad.</div></div>'+
    '</div>';
}
function syncTramiteNotifActoVencUi(){
  const tiene=String((document.getElementById('tramite-notif-acto-tiene-venc')||{}).value||'no');
  const wrap=document.getElementById('tramite-notif-acto-venc-wrap');
  if(wrap)wrap.style.display=tiene==='si'?'':'none';
  if(tiene!=='si'){
    const f=document.getElementById('tramite-notif-acto-venc');
    if(f)f.value='';
  }
}
function collectTramiteNotifActoVencimiento(){
  if(!document.getElementById('tramite-notif-acto-tiene-venc'))return null;
  const tiene=String((document.getElementById('tramite-notif-acto-tiene-venc')||{}).value||'no');
  const actoAdminId=String((document.getElementById('tramite-notif-acto-id')||{}).value||'').trim();
  if(tiene!=='si')return{actoAdminId:actoAdminId,tieneVencimiento:false,vencimiento:''};
  const venc=String((document.getElementById('tramite-notif-acto-venc')||{}).value||'').trim();
  if(!venc){
    notif('Indique la fecha de vencimiento del acto administrativo','err');
    return false;
  }
  return{actoAdminId:actoAdminId,tieneVencimiento:true,vencimiento:venc};
}
function applyActoVencimientoDesdeNotificacion(e,t,payload){
  if(!e||payload===false)return false;
  if(!payload)return true;
  const hit=resolveActoParaNotificacion(e,t)||findActoByAdminId(e,payload.actoAdminId);
  if(!hit||!hit.item){
    if(payload.tieneVencimiento){notif('No se encontró el acto administrativo para guardar el vencimiento','err');return false;}
    return true;
  }
  if(payload.tieneVencimiento)hit.item.vencimiento=payload.vencimiento;
  else hit.item.vencimiento='';
  if(!hit.item.actoAdminId&&payload.actoAdminId)hit.item.actoAdminId=payload.actoAdminId;
  e._actos_admin=JSON.stringify(hit.arr);
  if(t){
    t.actoAdminId=hit.item.actoAdminId||t.actoAdminId||'';
    t.esActoAdmin=true;
  }
  if(typeof persistExpedienteGranular==='function')persistExpedienteGranular(e,false);
  else if(typeof persistExpLocal==='function')persistExpLocal();
  return true;
}

/** Guarda coordenadas de la entrega en información técnica (campo coordenadas del catálogo o g_coord_entrega). */
function appendCoordEntregaAInfoTecnica(e,coordJson,opts){
  opts=opts||{};
  if(!e||!coordJson)return;
  const tramId=typeof resolveExpTramiteId==='function'?resolveExpTramiteId(e):(e._tramite||'');
  const cat=typeof getInfoTecCatalogForTramite==='function'
    ?getInfoTecCatalogForTramite(e,tramId)
    :(typeof getInfoTecCatalog==='function'?getInfoTecCatalog(e):[]);
  const def=(cat||[]).find(function(c){return c&&c.tipo==='coordenadas';});
  const campoId=def?def.id:'coord_entrega';
  const items=typeof infoTecnicaExpData==='function'?infoTecnicaExpData(e._info_tecnica_items):[];
  const idx=items.findIndex(function(it){return it&&it.campoId===campoId;});
  if(idx>=0)items[idx].valor=coordJson;
  else items.push({campoId:campoId,valor:coordJson});
  e._info_tecnica_items=JSON.stringify(items);
  e['g_'+campoId]=coordJson;
  if(opts.notaCambio){
    const autor=typeof responsableActivo!=='undefined'&&responsableActivo?responsableActivo:(typeof taskComentarioAutor==='function'?taskComentarioAutor():'');
    const fecha=typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10);
    const txt='Cambio de coordenadas: '+opts.notaCambio+(opts.coordAnteriorFmt?' · Anterior: '+opts.coordAnteriorFmt:'');
    if(typeof detalleNotasData==='function'){
      const notas=detalleNotasData(e._detalle_notas);
      notas.push({texto:txt,autor:autor,fecha:fecha});
      e._detalle_notas=JSON.stringify(notas);
    }
    if(typeof logAudit==='function')logAudit('Coordenadas actualizadas ['+e._exp+']: '+opts.notaCambio,'expedientes',e._exp);
  }
}

function validateAndAppendEntregaRegistro(e,regPayload,taskOpt){
  if(!e||!regPayload||regPayload===false)return false;
  if(regPayload.tipo==='oficio_requerimiento'){
    return applyEntregaOficioRequerimiento(e,taskOpt||null,regPayload.item);
  }
  if(regPayload.tipo==='factura'){
    const facItems=Array.isArray(regPayload.items)&&regPayload.items.length
      ?regPayload.items
      :(regPayload.item?[regPayload.item]:[]);
    if(!facItems.length||!facItems.some(function(it){return it&&it.tipo;})){
      notif('Seleccione el tipo de factura (Evaluación, TCAF, etc.)','err');
      return false;
    }
    // Reentrega / corrección: quita las de esta actividad (taskId) para reutilizar el N°.
    // No borra por persTaskId: esas son moras del persuasivo y solo se desvinculan al devolver.
    const tidFac=taskOpt&&taskOpt.id?String(taskOpt.id):'';
    if(tidFac&&typeof facturasData==='function'){
      const arrF=facturasData(e._facturas_extra);
      const nextF=arrF.filter(function(f){
        if(!f)return false;
        if(String(f.taskId||'')!==tidFac)return true;
        // Mora con vencimiento vinculada al persuasivo: no eliminar aquí.
        if(String(f.persTaskId||'')===tidFac&&String(f.venc||'').trim())return true;
        return false;
      });
      if(nextF.length!==arrF.length)e._facturas_extra=JSON.stringify(nextF);
    }
    for(let i=0;i<facItems.length;i++){
      if(!facItems[i].tipo){
        notif('Seleccione el tipo de factura en la fila '+(i+1),'err');
        return false;
      }
      if(facItems[i].ref&&typeof validarNumeroFacturaDisponible==='function'){
        if(!validarNumeroFacturaDisponible(facItems[i].ref,e._exp,null,tidFac||null))return false;
      }
    }
    const seen={};
    for(let j=0;j<facItems.length;j++){
      const r=String(facItems[j].ref||'').trim().toLowerCase();
      if(!r)continue;
      if(seen[r]){notif('Referencia de factura duplicada en la entrega: '+facItems[j].ref,'err');return false;}
      seen[r]=true;
    }
  }
  if(regPayload.tipo==='acto'&&!regPayload.item.tipo){
    notif('Seleccione el tipo de acto / resolución','err');
    return false;
  }
  if(regPayload.tipo==='acto'&&!regPayload.item.numero){
    notif('Indique el N° de acto administrativo','err');
    return false;
  }
  // Reentrega de la misma actividad (revisión técnico ↔ profesional): reemplaza el concepto pendiente.
  let conceptosPrev=null;
  if(regPayload.tipo==='concepto'&&taskOpt&&taskOpt.id&&typeof conceptosSegData==='function'){
    const tid=String(taskOpt.id);
    const arr=conceptosSegData(e._conceptos_seg);
    let prevReqId='';
    let prevPresentado='';
    const next=arr.filter(function(c){
      if(c&&c.pendienteAprobacion&&String(c.taskId||'')===tid){
        if(c.aplicaReq&&c.conceptoReqId)prevReqId=String(c.conceptoReqId);
        if(c.presentadoPor)prevPresentado=String(c.presentadoPor||'').trim();
        return false;
      }
      return true;
    });
    if(next.length!==arr.length){
      conceptosPrev=e._conceptos_seg;
      e._conceptos_seg=JSON.stringify(next);
      if(prevReqId&&regPayload.item.aplicaReq)regPayload.item.conceptoReqId=prevReqId;
      // Conservar quién presentó el concepto (no el profesional que reenvía al NCA).
      if(prevPresentado&&regPayload.item)regPayload.item.presentadoPor=prevPresentado;
    }
  }
  if(regPayload.tipo==='concepto'&&regPayload.item.concepto&&typeof validarNumeroConceptoDisponible==='function'){
    if(!validarNumeroConceptoDisponible(regPayload.item.concepto,null,null)){
      if(conceptosPrev!==null)e._conceptos_seg=conceptosPrev;
      return false;
    }
  }
  if(regPayload.tipo==='acto'&&regPayload.item.numero){
    if(typeof validarNumeroActoDisponible==='function'){
      if(!validarNumeroActoDisponible(regPayload.item.numero,e._exp))return false;
    }else if(typeof validarNumeroOficioDisponible==='function'){
      if(!validarNumeroOficioDisponible(regPayload.item.numero,e._exp))return false;
    }
  }
  appendRegistroDesdeEntrega(e,regPayload,taskOpt||null);
  return true;
}

function trySaveEntregaRegistroFromPanel(e,actividad){
  if(!e||!actividad)return true;
  if(esActividadOficioRequerimiento(actividad)&&document.getElementById('entrega-ofi-req-oficio')){
    const payload=collectEntregaOficioRequerimientoPayload();
    if(payload===false)return false;
    if(!payload)return true;
    const ctx=window._taskModalCtx||{};
    let t=null;
    if(ctx.taskId&&typeof getTaskFromExp==='function')t=getTaskFromExp(e,ctx.taskId);
    if(!t){
      t=(e.tasks||[]).map(function(x){return typeof normalizeTask==='function'?normalizeTask(x):x;}).find(function(x){
        return x&&!x.eliminada&&esActividadOficioRequerimiento(x.actividad||'')&&
          (!payload.item.conceptoReqId||String(x.conceptoReqId||'')===String(payload.item.conceptoReqId||''));
      })||null;
    }
    return applyEntregaOficioRequerimiento(e,t,payload.item);
  }
  if(!document.getElementById('entrega-reg-concepto')&&!document.getElementById('entrega-reg-acto-tipo')
    &&!document.querySelector('.entrega-fac-row')&&!document.getElementById('entrega-reg-fac-tipo'))return true;
  const regPayload=collectEntregaRespRegistroPayload(actividad);
  if(regPayload===false)return false;
  if(!regPayload)return true;
  const ctx=window._taskModalCtx||{};
  let t=null;
  if(ctx.taskId&&typeof getTaskFromExp==='function')t=getTaskFromExp(e,ctx.taskId);
  const ok=validateAndAppendEntregaRegistro(e,regPayload,t);
  if(ok&&regPayload.tipo==='acto'&&regPayload.item&&regPayload.item.actoAdminId&&t){
    t.actoAdminId=regPayload.item.actoAdminId;
    t.esActoAdmin=true;
    t.actoNumero=regPayload.item.numero||'';
    t.actoTipo=regPayload.item.tipo||'';
  }
  return ok;
}

/** true si la actividad ya no debe reutilizarse en 📤 Entregar documento (nueva entrega = nueva actividad). */
function taskEntregaRespNoReutilizar(t,e){
  if(!t||t.eliminada)return true;
  const est=typeof estadoTask==='function'?estadoTask(t):(t.estado||'');
  if(est==='Atendida'||est==='Eliminada')return true;
  // Misma actividad puede repetirse (visitas, etc.): no reusar si ya fue enviada / revisada / en firma
  if(est==='Por verificar')return true;
  if(typeof taskFirmaWfActiva==='function'&&taskFirmaWfActiva(t))return true;
  if(typeof taskEnFlujoFirmaTramite==='function'&&taskEnFlujoFirmaTramite(t))return true;
  if(t._firma_proyeccion_atendida||t._pqrs_proyeccion_atendida)return true;
  const rev=t.ultimaRevisionDepto;
  if(rev&&(rev.tipo==='aprobada'||rev.tipo==='firma'||rev.tipo==='ok'))return true;
  if(e&&typeof taskCuentaComoRevisadaEncargado==='function'&&taskCuentaComoRevisadaEncargado(t,e))return true;
  if(e&&typeof taskEsAtenderPqrs==='function'&&taskEsAtenderPqrs(t,e)){
    if(typeof pqrsFasePostAprobacionProyeccion==='function'&&pqrsFasePostAprobacionProyeccion(e))return true;
    if(typeof pqrsEnFlujoFirmaNotif==='function'&&pqrsEnFlujoFirmaNotif(e))return true;
  }
  return false;
}
window.taskEntregaRespNoReutilizar=taskEntregaRespNoReutilizar;

function findTaskEntregaRespDedupe(e,actividad,responsable){
  if(!e||!actividad||!responsable)return null;
  const actN=String(actividad).trim().toLowerCase();
  const respN=typeof agendaNorm==='function'?agendaNorm(responsable):String(responsable).toLowerCase();
  const eq=typeof agendaNorm==='function'
    ?function(a,b){return agendaNorm(a)===agendaNorm(b);}
    :function(a,b){return String(a||'').trim().toLowerCase()===String(b||'').trim().toLowerCase();};
  return (e.tasks||[]).map(function(t){return typeof normalizeTask==='function'?normalizeTask(t):t;}).find(function(t){
    if(!t||t.eliminada)return false;
    if(typeof taskEntregaRespNoReutilizar==='function'&&taskEntregaRespNoReutilizar(t,e))return false;
    const est=typeof estadoTask==='function'?estadoTask(t):t.estado;
    // Solo reutilizar deuda abierta aún no enviada / por corregir (no pisar entregas ya hechas)
    if(est&&!['En ejecución','Vencida','Por corregir','Parcial'].includes(est))return false;
    const sameAct=String(t.actividad||t.desc||'').trim().toLowerCase()===actN
      ||String(t.actividad||'').trim().toLowerCase()===actN;
    if(!sameAct)return false;
    if(typeof taskUsuarioEsAsignado==='function'&&taskUsuarioEsAsignado(t,responsable))return true;
    // Concepto en Por corregir tras devolución del profesional: reutilizar aunque el
    // responsable del historial/asignado no coincida al 100% con el login (mismo ciclo).
    if(est==='Por corregir'&&typeof taskRevisionParCtx==='function'){
      const ctx=taskRevisionParCtx(t,e);
      if(ctx&&ctx.fase==='tecnico'&&eq(ctx.tecnico,responsable))return true;
    }
    return (typeof agendaNorm==='function'?agendaNorm(t.responsable):String(t.responsable||'').toLowerCase())===respN;
  })||null;
}

function buildTaskEntregaResponsable(actividad,detalle,responsable){
  const id=typeof genTaskId==='function'?genTaskId():('tk_'+Date.now());
  const plazoMeta=typeof getPlazoEntregaResponsable==='function'?getPlazoEntregaResponsable():{dias:5,unidad:'habiles',vence:''};
  const t={
    id:id,
    actividad:String(actividad||'').trim(),
    detalle:String(detalle||'').trim(),
    desc:'',
    responsable:responsable,
    responsables:[responsable],
    asignados:[{nombre:responsable,fechaReportada:'',fechaAtendida:'',estado:'pendiente'}],
    entregaModo:'individual',
    plazoDias:String(plazoMeta.dias||''),
    plazoUnidad:plazoMeta.unidad||'habiles',
    vence:plazoMeta.vence||'',
    fechaAtendida:'',
    fechaReportada:'',
    estado:'En ejecución',
    prioritaria:false,
    eliminada:false,
    comentarios:[],
    historial:[{
      tipo:'autoasignacion_responsable',
      fecha:typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10),
      ts:Date.now(),
      por:responsable,
      nota:'Actividad sin expediente creada por el responsable al entregar (mismo flujo que asignación del encargado)'
    }],
    soportes:[],
    notasDoc:[],
    autoAsignadaPorResponsable:true,
    origen:'responsable'
  };
  t.desc=t.actividad+(t.detalle?' - '+t.detalle:'');
  return typeof normalizeTask==='function'?normalizeTask(t):t;
}

function collectEntregaRespPqrsAlta(){
  const gv=function(id){return String((document.getElementById(id)||{}).value||'').trim();};
  const interna=!!((document.getElementById('er-pqrs-interna')||{}).checked);
  const anon=interna?false:!!((document.getElementById('er-pqrs-anonimo')||{}).checked);
  const tipoPersonaRaw=(interna||anon)?'':gv('er-pqrs-tipo-persona');
  const data={
    expId:gv('er-pqrs-exp')||gv('entrega-resp-exp'),
    fechaSol:gv('er-pqrs-fecha-solicitud'),
    tipo:gv('er-pqrs-tipo'),
    medio:typeof normMedioRecepcionPqrs==='function'?normMedioRecepcionPqrs(gv('er-pqrs-medio')):gv('er-pqrs-medio'),
    interna:interna,
    anonimo:anon,
    anonCorreo:anon?gv('er-pqrs-anon-correo').toLowerCase():'',
    anonTel:anon?gv('er-pqrs-anon-tel'):'',
    oficinaRemitente:interna?gv('er-pqrs-oficina-remitente'):'',
    medioNotif:(interna||esModoResponsable())?'':(typeof medioNotificacionNorm==='function'?medioNotificacionNorm(gv('er-pqrs-medio-notif')):gv('er-pqrs-medio-notif')),
    tipoPersona:tipoPersonaRaw,
    asunto:gv('er-pqrs-asunto'),
    detalle:gv('er-pqrs-detalle'),
    oficina:gv('er-pqrs-oficina'),
    pn:{nombre:gv('er-pqrs-pn-nombre'),ident:gv('er-pqrs-pn-identificacion'),correo:gv('er-pqrs-pn-correo'),tel:gv('er-pqrs-pn-telefono')},
    pj:{
      empresa:gv('er-pqrs-pj-empresa'),nit:gv('er-pqrs-pj-nit'),correo:gv('er-pqrs-pj-correo'),tel:gv('er-pqrs-pj-telefono'),
      ofiNombre:gv('er-pqrs-pj-ofi-nombre'),ofiIdent:gv('er-pqrs-pj-ofi-identificacion'),ofiCorreo:gv('er-pqrs-pj-ofi-correo'),ofiTel:gv('er-pqrs-pj-ofi-telefono')
    }
  };
  return data;
}
function validateEntregaRespPqrsAlta(d){
  if(!d||!d.expId)return'Indique el número de PQRSD';
  if(String(d.expId).trim().length<2)return'Indique un número de PQRSD válido';
  if(!d.fechaSol)return'Seleccione la fecha de solicitud (obligatoria)';
  if(!d.tipo)return'Seleccione el tipo de solicitud';
  if(!d.medio)return'Seleccione el medio de recepción';
  if(d.interna){
    if(!d.oficinaRemitente)return'Seleccione la oficina remitente';
  }else if(!d.anonimo){
    if(!d.tipoPersona)return'Seleccione el tipo de persona';
    if(d.tipoPersona==='natural'&&!d.pn.nombre)return'Indique el nombre del solicitante';
    if(d.tipoPersona==='juridica'){
      if(!d.pj.empresa)return'Indique la razón social o entidad';
      if(!d.pj.ofiNombre)return'Indique el nombre de quien radica la solicitud';
    }
  }
  if(!d.asunto)return'Indique el asunto / tema';
  if(!d.oficina)return'Seleccione la oficina';
  return'';
}
function crearStubPqrsEntregaResp(datos,opts){
  datos=datos||{};
  opts=opts||{};
  const expId=String(datos.expId||'').trim();
  const hoyStr=typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10);
  const fechaSol=String(datos.fechaSol||'').trim();
  const fecha=hoyStr;
  if(!expId){notif('Indique el número de PQRSD','err');return null;}
  if(!fechaSol){notif('Seleccione la fecha de solicitud','err');return null;}
  if(typeof getExpById==='function'&&getExpById(expId)){
    // Permitir reintento tras alta previa incompleta (crear + atender)
    if(opts.reuseIfExists){
      const ex=getExpById(expId);
      if(ex&&(typeof esPqrsSecretaria!=='function'||esPqrsSecretaria(ex)))return ex;
    }
    notif('Ya existe un registro con ese número — use la búsqueda de existente','err');
    return null;
  }
  if(typeof expNumeroDuplicado==='function'&&expNumeroDuplicado(expId)){
    notif('Número de PQRSD duplicado','err');
    return null;
  }
  const tramId=typeof getTramPqrsId==='function'?getTramPqrsId('guaviare'):'pqrs';
  const interna=!!datos.interna;
  const anon=!!datos.anonimo&&!interna;
  const oficina=String(datos.oficina||defaultOficinaEntregaRespPqrs()).trim();
  const tipoPersona=(interna||anon)?'natural':(datos.tipoPersona||'natural');
  const medio=datos.medio||'Ventanilla';
  const tipo=datos.tipo||'Petición';
  const asunto=datos.asunto||'';
  const detalle=datos.detalle||'';
  let nombre='',ident='',correo='',tel='';
  const pjFields={};
  if(interna){
    nombre=datos.oficinaRemitente||'';
  }else if(anon){
    correo=String(datos.anonCorreo||'').trim().toLowerCase();
    tel=String(datos.anonTel||'').trim();
  }else if(tipoPersona==='juridica'){
    pjFields._tipo_persona='juridica';
    pjFields._pj_empresa=datos.pj&&datos.pj.empresa||'';
    pjFields._pj_nit=typeof formatNitDisplay==='function'?formatNitDisplay(datos.pj&&datos.pj.nit||''):(datos.pj&&datos.pj.nit||'');
    pjFields._pj_correo=datos.pj&&datos.pj.correo||'';
    pjFields._pj_telefono=datos.pj&&datos.pj.tel||'';
    pjFields._qd_nombre=datos.pj&&datos.pj.ofiNombre||'';
    pjFields._qd_identificacion=typeof formatIdentDisplay==='function'?formatIdentDisplay(datos.pj&&datos.pj.ofiIdent||''):(datos.pj&&datos.pj.ofiIdent||'');
    pjFields._qd_correo=datos.pj&&datos.pj.ofiCorreo||'';
    pjFields._qd_telefono=datos.pj&&datos.pj.ofiTel||'';
    nombre=pjFields._pj_empresa||pjFields._qd_nombre;
    ident=pjFields._pj_nit||pjFields._qd_identificacion;
    correo=pjFields._pj_correo||pjFields._qd_correo;
    tel=pjFields._pj_telefono||pjFields._qd_telefono;
  }else{
    nombre=datos.pn&&datos.pn.nombre||'';
    ident=typeof formatIdentDisplay==='function'?formatIdentDisplay(datos.pn&&datos.pn.ident||''):(datos.pn&&datos.pn.ident||'');
    correo=datos.pn&&datos.pn.correo||'';
    tel=datos.pn&&datos.pn.tel||'';
  }
  const origenAlta=String(opts.origen||'responsable').trim()||'responsable';
  const por=opts.por||responsableActivo||(typeof labelOficina==='function'?labelOficina(oficina):'')||rolSesion||'Usuario';
  const origenLbl=origenAlta==='oficina'?'oficina':(origenAlta==='nca'?'encargado NCA':'responsable');
  const detNotas=detalle?JSON.stringify([{texto:detalle,autor:por,fecha:fecha}]):'[]';
  const hist=[
    {ts:Date.now(),tipo:'radicacion',fecha:fecha,nota:(interna?'Radicado interno (oficina remitente: '+(datos.oficinaRemitente||'')+'). ':(anon?'Solicitud anónima. ':''))+'Radicado',oficina:''},
    {ts:Date.now(),tipo:'traslado_oficina',fecha:fecha,nota:'Asignada a oficina competente',oficina:oficina,oficinaAnterior:'secretaria',por:por}
  ];
  const tipoRadicacion=typeof tipoRadicacionDesdeMedioPqrs==='function'?tipoRadicacionDesdeMedioPqrs(medio):(medio==='Ventanilla'?'radicacion_ventanilla':'radicacion_otro');
  const skipRevAlta=!!opts.skipRevisionAlta||origenAlta==='oficina'||origenAlta==='nca';
  const raw={
    _depto:'guaviare',_tramite:tramId,_exp:expId,_estado:'En trámite',_fecha:fecha,_fecha_solicitud:fechaSol,_pqrs_fecha_termino:'',
    _fechas_estado:JSON.stringify({Solicitud:fechaSol,'En trámite':fecha}),
    _es_pqrs:true,_es_queja:true,_tipo_solicitud:tipo,
    _tipo_persona:tipoPersona,
    _pqrs_interna:!!interna,
    _pqrs_oficina_remitente:interna?(datos.oficinaRemitente||''):'',
    _medio_notificacion:datos.medioNotif||'',_pqrs_prioritaria:false,
    _qd_anonimo:!!anon,
    _qd_nombre:interna?(datos.oficinaRemitente||''):(anon?'':nombre),
    _qd_identificacion:interna||anon?'':ident,
    _qd_correo:interna?'':correo,
    _qd_telefono:interna?'':tel,
    _pn_nombre:interna?(datos.oficinaRemitente||''):(tipoPersona==='natural'&&!anon?nombre:''),
    _pn_identificacion:tipoPersona==='natural'&&!interna&&!anon?ident:'',
    _pn_correo:tipoPersona==='natural'&&!interna&&!anon?correo:'',
    _pn_telefono:tipoPersona==='natural'&&!interna&&!anon?tel:'',
    ...pjFields,
    f_f1:asunto,f_f2:medio,
    _detalle_notas:detNotas,_detalle_general:detalle,
    _radicado_secretaria:true,_pqrs_oficina:oficina,
    _pqrs_pendiente_traslado:false,
    _pqrs_traslado_fecha:fecha,_pqrs_traslado_por:por,
    _pqrs_estado_oficina:'asignado',_pqrs_responsable_oficina:por,
    _pqrs_solicitud_link:'',_pqrs_solicitud_archivo:'',_pqrs_detalle:detalle,
    _pqrs_drive_folder_link:'',_pqrs_drive_folder_id:'',
    _pqrs_drive_solicitud_folder_id:'',_pqrs_drive_respuesta_folder_id:'',_pqrs_drive_path_label:'',
    _pqrs_historial:hist,tasks:[],
    _gmail_message_id:null,_pqrs_gmail_attachments:null,_gmail_email_data:null,
    _pqrs_workflow:JSON.stringify({fase:typeof PQRS_WF!=='undefined'?PQRS_WF.SIN_RESPUESTA:'sin_respuesta',tipo_radicacion:tipoRadicacion}),
    _alta_por_responsable:origenAlta==='responsable',
    _alta_por_oficina:origenAlta==='oficina',
    _alta_por_nca:origenAlta==='nca',
    _alta_por:por,
    _alta_fecha:fecha,
    _pendiente_revision_alta:!skipRevAlta,
    _alta_revisada_en:skipRevAlta?fecha:'',
    _alta_revisada_por:skipRevAlta?por:''
  };
  const data=typeof normalizePqrsOficinaFields==='function'?normalizePqrsOficinaFields(raw):raw;
  if(!Array.isArray(exps))exps=[];
  exps.push(data);
  if(typeof mergeExpIntoExpsCache==='function')mergeExpIntoExpsCache(data);
  if(!interna&&!anon&&typeof upsertPersonaCatalog==='function')upsertPersonaCatalog(data);
  if(typeof persistExpedienteGranular==='function')persistExpedienteGranular(data,false);
  else if(typeof persistExpLocal==='function')persistExpLocal();
  if(typeof logAudit==='function')logAudit('Alta PQRSD por '+origenLbl+' ['+expId+']','pqrsd',expId);
  return data;
}
window.crearStubPqrsEntregaResp=crearStubPqrsEntregaResp;
window.collectEntregaRespPqrsAlta=collectEntregaRespPqrsAlta;
window.validateEntregaRespPqrsAlta=validateEntregaRespPqrsAlta;

function crearStubExpedienteEntregaResp(opts){
  opts=opts||{};
  const expId=String(opts.expId||'').trim().toUpperCase();
  const tid=String(opts.tramiteId||'').trim();
  const interesadoDatos=opts.interesadoDatos||null;
  const depto=typeof getDeptoOperativo==='function'?getDeptoOperativo():(deptoActivo||'guaviare');
  const hoyStr=typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10);
  if(!expId){notif('Indique el número de expediente','err');return null;}
  if(!tid){notif('Seleccione el tipo de trámite','err');return null;}
  if(typeof esTramitePqrs==='function'&&esTramitePqrs(tid)){
    notif('Las PQRSD solo las radica Secretaría. Busque una PQRSD existente para entregar el documento.','err');
    return null;
  }
  let yaExp=typeof getExpById==='function'?getExpById(expId):null;
  if(!yaExp)yaExp=(exps||[]).find(function(x){return String(x&&x._exp||'').trim().toUpperCase()===expId;})||null;
  const yaPapelera=!!(yaExp&&typeof expEstaEnPapelera==='function'&&expEstaEnPapelera(yaExp));
  if(yaExp&&!yaPapelera){notif('Ya existe un expediente con ese número — use modo «existente»','err');return null;}
  if(!yaPapelera&&typeof expNumeroDuplicado==='function'&&expNumeroDuplicado(expId)){
    notif('Número de expediente duplicado','err');
    return null;
  }
  const porEnc=!!opts.porEncargado;
  const altaPor=String(opts.por||responsableActivo||'').trim();
  const fe={Solicitud:hoyStr,'En trámite':hoyStr};
  const data={
    _depto:depto,
    _tramite:tid,
    _exp:expId,
    _estado:'En trámite',
    _fecha:hoyStr,
    _fechas_estado:JSON.stringify(fe),
    _usar_etapa:false,
    _etapa:'',
    _instructor:'',
    _alta_por_responsable:!porEnc,
    _alta_por:altaPor,
    _alta_fecha:hoyStr,
    _pendiente_revision_alta:!porEnc,
    _alta_revisada_en:porEnc?hoyStr:'',
    _alta_revisada_por:porEnc?altaPor:'',
    _tipo_persona:'natural',
    _pn_nombre:'',
    _pn_identificacion:'',
    _pn_correo:'',
    _pn_telefono:'',
    _est_com:false,
    _facturas_extra:'[]',
    _actos_admin:'[]',
    _conceptos_seg:'[]',
    _expedientes_asociados:'[]',
    _info_tecnica_items:'[]',
    tasks:[],
    historial:[{
      estado:'En trámite',
      fecha:hoyStr,
      nota:porEnc?('Alta por encargado ('+altaPor+') al asignar actividad'):('Alta por responsable ('+(responsableActivo||'')+') al entregar primera actividad')
    }]
  };
  if(interesadoDatos)applyEntregaRespInteresadoToExp(data,interesadoDatos);
  if(typeof syncFechasEstadoConEstado==='function')syncFechasEstadoConEstado(data);
  if(yaPapelera&&yaExp){
    // Mismo número: se recrea la ficha y se conserva la carpeta Drive para seguir viendo los documentos.
    if(typeof papeleraReactivarParaAlta==='function')papeleraReactivarParaAlta(data,yaExp);
    else{
      data._drive_folder_id=yaExp._drive_folder_id||'';
      data._drive_folder_link=yaExp._drive_folder_link||'';
      data.tasks=Array.isArray(yaExp.tasks)?yaExp.tasks:[];
      data._eliminado=false;data._eliminado_en='';data._eliminado_por='';data._eliminado_motivo='';
    }
    const ix=(exps||[]).findIndex(function(x){return String(x&&x._exp||'').trim().toLowerCase()===expId.toLowerCase();});
    if(ix>=0)exps[ix]=data;
    else{
      if(!Array.isArray(exps))exps=[];
      exps.push(data);
    }
  }else{
    if(!Array.isArray(exps))exps=[];
    exps.push(data);
  }
  if(typeof persistExpedienteGranular==='function')persistExpedienteGranular(data,false);
  else if(typeof persistExpLocal==='function')persistExpLocal();
  if(typeof logAudit==='function')logAudit((porEnc?'Alta expediente por encargado [':'Alta expediente por responsable [')+expId+']','expedientes',expId);
  return data;
}

function facturasVencidasCobroPersuasivo(e){
  const h=typeof hoy==='function'?hoy():'';
  const facs=e&&typeof facturasData==='function'?facturasData(e._facturas_extra):[];
  const out=[];
  (facs||[]).forEach(function(f,i){
    if(!f||f.pago||f.acuerdoPago||f.pendienteAprobacion)return;
    if(!f.venc||!h||!(String(f.venc)<h))return;
    out.push({f:f,i:i});
  });
  return out;
}
function htmlEntregaPersNuevaRow(uid){
  uid=String(uid||('n'+Date.now().toString(36)));
  const inp='width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)';
  const tipos=_entregaFacTiposOptionsHtml();
  const idBase='entrega-pers-nueva-'+uid;
  const moneyHtml=typeof moneyInputHtml==='function'
    ?moneyInputHtml('entrega-pers-nueva-valor','','',idBase+'-valor')
    :'<input type="text" id="'+escAttr(idBase+'-valor')+'" class="entrega-pers-nueva-valor" style="'+inp+'">';
  return '<div class="entrega-pers-nueva-row" data-pers-nueva="'+escAttr(uid)+'" style="margin-bottom:8px;padding:8px;border:1px dashed var(--bd);border-radius:var(--r);background:#fff">'+
    '<div class="fx" style="justify-content:space-between;align-items:center;margin-bottom:6px">'+
    '<div style="font-size:11px;font-weight:600;color:var(--tx2)">Factura nueva</div>'+
    '<button type="button" class="btn bsm bic" title="Quitar" onclick="entregaPersNuevaRemoveRow(this)">✕</button></div>'+
    '<div class="fg">'+
    '<div class="fld"><label>Tipo de factura <span style="color:var(--rd)">*</span></label><select class="entrega-pers-nueva-tipo" id="'+escAttr(idBase+'-tipo')+'" style="'+inp+'"><option value="">— Seleccione —</option>'+tipos+'</select></div>'+
    '<div class="fld"><label>Valor del cobro persuasivo <span style="color:var(--rd)">*</span></label>'+moneyHtml+'</div>'+
    '<div class="fld"><label>Referencia / N° <span style="color:var(--rd)">*</span></label><input type="text" class="entrega-pers-nueva-ref" id="'+escAttr(idBase+'-ref')+'" placeholder="N° / ref." style="'+inp+'"></div>'+
    '</div>'+
    '<div style="font-size:10px;color:var(--tx3);margin-top:4px">Sin vencimiento propio: la fecha límite del oficio (abajo) define cuándo vuelve a Vencimientos si no pagan.</div></div>';
}
function entregaPersNuevaAddRow(){
  const wrap=document.getElementById('entrega-pers-nuevas');
  if(!wrap)return;
  const uid=Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,5);
  const tmp=document.createElement('div');
  tmp.innerHTML=htmlEntregaPersNuevaRow(uid);
  wrap.appendChild(tmp.firstElementChild);
  entregaPersNuevaSyncRemove();
}
function entregaPersNuevaRemoveRow(btn){
  const wrap=document.getElementById('entrega-pers-nuevas');
  if(!wrap)return;
  const row=btn&&btn.closest?btn.closest('.entrega-pers-nueva-row'):null;
  if(!row)return;
  if(wrap.querySelectorAll('.entrega-pers-nueva-row').length<=1){
    row.querySelectorAll('input,select').forEach(function(el){if(el)el.value='';});
    return;
  }
  row.remove();
  entregaPersNuevaSyncRemove();
}
function entregaPersNuevaSyncRemove(){
  const wrap=document.getElementById('entrega-pers-nuevas');
  if(!wrap)return;
  const rows=wrap.querySelectorAll('.entrega-pers-nueva-row');
  rows.forEach(function(row){
    const b=row.querySelector('button[onclick*="entregaPersNuevaRemoveRow"]');
    if(b)b.style.visibility=rows.length>1?'':'hidden';
  });
}
function collectEntregaPersNuevasUi(){
  const out=[];
  document.querySelectorAll('#entrega-pers-nuevas .entrega-pers-nueva-row').forEach(function(row){
    const tipo=String((row.querySelector('.entrega-pers-nueva-tipo')||{}).value||'').trim();
    const valorEl=row.querySelector('.entrega-pers-nueva-valor')||row.querySelector('input[id$="-valor"]');
    const valorRaw=typeof moneyRaw==='function'
      ?moneyRaw(String((valorEl||{}).value||''))
      :String((valorEl||{}).value||'').trim();
    const ref=String((row.querySelector('.entrega-pers-nueva-ref')||{}).value||'').trim();
    if(!tipo&&!ref&&!valorRaw)return;
    out.push({tipo:tipo,valor:valorRaw,ref:ref});
  });
  return out;
}
function htmlEntregaCobroPersuasivoBlock(e){
  const inp='width:100%;padding:7px;border:1px solid var(--bd);border-radius:var(--r)';
  const lista=facturasVencidasCobroPersuasivo(e);
  const pre=window._persCarteraPrefill||null;
  const preExp=pre&&String(pre.exp||'')===String((e&&e._exp)||'');
  let facsHtml;
  if(!e)facsHtml='<div style="font-size:12px;color:var(--tx3)">Seleccione el expediente para ver las facturas vencidas o digitalizar una nueva.</div>';
  else if(!lista.length)facsHtml='<div style="font-size:12px;color:var(--tx3)">No hay facturas vencidas registradas. Digitalice abajo la factura del cobro (transición).</div>';
  else{
    facsHtml=lista.map(function(o){
      const f=o.f;
      const sig=typeof _reqPalFacSig==='function'?_reqPalFacSig(f):[f.tipo,f.ref,f.venc,f.valor].map(function(v){return String(v||'');}).join('|');
      const marcada=!!(preExp&&pre.sig&&pre.sig===sig)||lista.length===1;
      const valor=f.valor&&typeof moneyFmt==='function'?' · $'+moneyFmt(f.valor):'';
      const lim=f.persVenc?' · límite actual '+(typeof fmtF==='function'?fmtF(f.persVenc):f.persVenc):'';
      return '<label style="display:flex;gap:8px;align-items:flex-start;font-size:12px;margin:4px 0;cursor:pointer"><input type="checkbox" value="'+o.i+'"'+(marcada?' checked':'')+' style="margin-top:2px"><span>'+escAttr((f.tipo||'Factura')+(f.ref?' · '+f.ref:''))+' · vence '+(typeof fmtF==='function'?fmtF(f.venc):f.venc)+valor+lim+(f.persOficio?' · oficio '+escAttr(f.persOficio):'')+'</span></label>';
    }).join('');
  }
  return '<div style="font-size:12px;font-weight:600;margin-bottom:8px;color:var(--rd)">Cobro persuasivo</div>'+
    '<div style="font-size:11px;font-weight:600;margin-bottom:4px;color:var(--tx2)">Facturas vencidas en el expediente</div>'+
    '<div id="entrega-pers-facs" style="margin-bottom:10px">'+facsHtml+'</div>'+
    '<div style="font-size:11px;font-weight:600;margin-bottom:4px;color:var(--tx2)">Digitalizar factura (sin registro previo)</div>'+
    '<div style="font-size:10px;color:var(--tx3);margin-bottom:6px">Para oficios adelantados en la transición: tipo, valor, referencia. La fecha límite es la del oficio (abajo).</div>'+
    '<div id="entrega-pers-nuevas">'+htmlEntregaPersNuevaRow('1')+'</div>'+
    '<button type="button" class="btn bsm" style="margin:0 0 10px" onclick="entregaPersNuevaAddRow()">+ Añadir otra factura nueva</button>'+
    '<div class="fg">'+
    '<div class="fld"><label>N° de oficio <span style="color:var(--rd)">*</span></label><input type="text" id="entrega-pers-oficio" placeholder="Ej. DSGV-E261485" style="'+inp+'"></div>'+
    '<div class="fld"><label>Fecha límite de pago <span style="color:var(--rd)">*</span></label><input type="date" id="entrega-pers-vence" style="'+inp+'"></div>'+
    '</div>'+
    '<div style="font-size:11px;color:var(--tx3);margin-top:6px">Marque vencidas y/o digitalice nuevas. Sale de Vencimientos y sigue el flujo normal. Vuelve a Vencimientos si se vence esta fecha y no hay pago.</div>';
}
function collectEntregaCobroPersuasivoPayload(){
  if(!document.getElementById('entrega-pers-oficio')){
    notif('Seleccione el expediente y complete el Cobro persuasivo','err');
    return false;
  }
  const oficio=String((document.getElementById('entrega-pers-oficio')||{}).value||'').trim();
  const vence=String((document.getElementById('entrega-pers-vence')||{}).value||'').trim();
  const boxes=document.querySelectorAll('#entrega-pers-facs input[type="checkbox"]:checked');
  const idxs=[];
  Array.prototype.forEach.call(boxes||[],function(b){
    const n=parseInt(b.value,10);
    if(!isNaN(n))idxs.push(n);
  });
  const nuevas=collectEntregaPersNuevasUi();
  const nuevasOk=[];
  for(let i=0;i<nuevas.length;i++){
    const n=nuevas[i];
    if(!n.tipo){notif('Indique el tipo de cada factura digitalizada','err');return false;}
    if(!n.ref){notif('Indique la referencia de cada factura digitalizada','err');return false;}
    if(!n.valor){notif('Indique el valor del cobro persuasivo de cada factura digitalizada','err');return false;}
    nuevasOk.push(n);
  }
  if(!idxs.length&&!nuevasOk.length){
    notif('Marque al menos una factura vencida o digitalice una factura nueva','err');
    return false;
  }
  if(!oficio){notif('Indique el N° de oficio','err');return false;}
  if(!/^\d{4}-\d{2}-\d{2}$/.test(vence)){notif('Indique la fecha límite de pago del persuasivo','err');return false;}
  return{tipo:'cobro_persuasivo',item:{oficio:oficio,vence:vence,idxs:idxs,nuevas:nuevasOk}};
}
function applyEntregaCobroPersuasivo(e,t,item){
  if(!e||!t||!item)return false;
  const oficio=String(item.oficio||'').trim();
  const vence=String(item.vence||'').trim();
  const idxs=Array.isArray(item.idxs)?item.idxs:[];
  const nuevas=Array.isArray(item.nuevas)?item.nuevas:[];
  if(!oficio||!/^\d{4}-\d{2}-\d{2}$/.test(vence)||(!idxs.length&&!nuevas.length))return false;
  if(typeof validarNumeroOficioDisponible==='function'&&!validarNumeroOficioDisponible(oficio,e._exp))return false;
  const facs=typeof facturasData==='function'?facturasData(e._facturas_extra):[];
  const grupo=String(t.id||'');
  const normRef=function(r){return typeof normContableRefNum==='function'?normContableRefNum(r):String(r||'').trim().toUpperCase();}
  for(let ni=0;ni<nuevas.length;ni++){
    const nv=nuevas[ni];
    if(!nv||!nv.ref)continue;
    if(typeof validarNumeroFacturaDisponible==='function'
      &&!validarNumeroFacturaDisponible(nv.ref,e._exp,null,grupo))return false;
  }
  let n=0;
  const patch=function(f){
    f.persOficio=oficio;
    f.persTaskId=grupo;
    f.persGrupoId=grupo;
    f.persExp=String(e._exp||'');
    f.persVenc=vence;
    f.taskId=grupo;
    f.pendienteAprobacion=true;
  };
  idxs.forEach(function(i){
    const f=facs[i];
    if(!f||f.pago||f.acuerdoPago)return;
    patch(f);
    n++;
  });
  nuevas.forEach(function(nv){
    if(!nv||!nv.tipo||!nv.ref)return;
    const needle=normRef(nv.ref);
    let f=facs.find(function(x){
      return x&&needle&&normRef(x.ref)===needle
        &&(String(x.persTaskId||'')===grupo||String(x.taskId||'')===grupo);
    });
    if(f){
      f.tipo=String(nv.tipo||'').trim();
      f.valor=String(nv.valor||'').trim();
      f.ref=String(nv.ref||'').trim();
      if(!f.venc)f.venc='';
    }else{
      f={
        tipo:String(nv.tipo||'').trim(),
        valor:String(nv.valor||'').trim(),
        ref:String(nv.ref||'').trim(),
        venc:'',
        pago:'',
        persVenc:vence,
        coacFecha:'',
        acuerdoPago:false
      };
      facs.push(f);
    }
    patch(f);
    n++;
  });
  if(!n){notif('Ninguna factura se pudo vincular al cobro persuasivo','err');return false;}
  e._facturas_extra=JSON.stringify(facs);
  t.oficio=oficio;
  t.nro_oficio=oficio;
  t._oficio=oficio;
  t.oficioPendienteAprobacion=true;
  t.esCobroPersuasivo=true;
  t.persGrupoId=grupo;
  t.persExp=String(e._exp||'');
  if(!Array.isArray(t.historial))t.historial=[];
  t.historial.push({tipo:'cobro_persuasivo',fecha:typeof hoy==='function'?hoy():'',ts:Date.now(),por:typeof responsableActivo!=='undefined'?responsableActivo:'',nota:'Cobro persuasivo '+oficio+' · límite '+vence+' · '+n+' factura(s)'+(nuevas.length?' · '+nuevas.length+' digitalizada(s)':'')});
  window._persCarteraPrefill=null;
  return true;
}
function ensureExpTaskEntregaResponsable(){
  if(entregaRespEsInforme())return ensureTaskInformeContrato();
  const nuevo=typeof isEntregaRespModoNuevo==='function'?isEntregaRespModoNuevo():!!((document.getElementById('entrega-resp-modo-nuevo')||{}).checked);
  const libre=!!((document.getElementById('entrega-resp-modo-libre')||{}).checked);
  const pqrsNuevo=typeof isEntregaRespModoPqrsNuevo==='function'?isEntregaRespModoPqrsNuevo():false;
  const actividad=String((document.getElementById('entrega-resp-actividad')||{}).value||'').trim();
  const detalle='';
  if(!actividad){notif('Indique la actividad predeterminada','err');return null;}
  if(!actividadPredEntregaExiste(actividad)){
    notif(msgActividadPredNoExiste(),'err');
    return null;
  }
  const actFinalCheck=actividad;
  if(!responsableActivo){notif('Seleccione su nombre como responsable','err');return null;}

  // Sin expediente: actividad libre autoasignada al responsable
  if(libre){
    if(typeof esActividadCobroPersuasivo==='function'&&esActividadCobroPersuasivo(actFinalCheck)){
      notif('Cobro persuasivo se entrega sobre un expediente, no como actividad libre','err');
      return null;
    }
    const interesadoDatos=collectEntregaLibreInteresado();
    const errInt=validateEntregaLibreInteresado(interesadoDatos);
    if(errInt){notif(errInt,'err');return null;}
    const deptoLibre=typeof resolveDeptoActLibre==='function'
      ?resolveDeptoActLibre()
      :(typeof getDeptoOperativo==='function'?getDeptoOperativo():(deptoActivo||'guaviare'));
    const deptoOk=(deptoLibre&&deptoLibre!=='responsables')?deptoLibre:'guaviare';
    const cod=typeof genCodigoActLibre==='function'?genCodigoActLibre(deptoOk):('ACT-'+Date.now());
    if(!validateEntregaRespOficioRequerido(actFinalCheck,cod))return null;
    let t=buildTaskEntregaResponsable(actFinalCheck,detalle,responsableActivo);
    t=typeof normalizeActLibre==='function'?normalizeActLibre(Object.assign(t,{
      depto:deptoOk,
      codigo:cod,
      sinExpediente:true,
      autoAsignadaPorResponsable:true,
      origen:'responsable'
    })):Object.assign(t,{depto:deptoOk,codigo:cod,sinExpediente:true});
    applyEntregaLibreInteresadoToTask(t,interesadoDatos);
    applyEntregaRespOficioToTask(t,actFinalCheck);
    if(typeof upsertPersonaEntregaLibre==='function')upsertPersonaEntregaLibre(interesadoDatos,cod,deptoOk);
    if(!Array.isArray(actividadesLibres))actividadesLibres=[];
    t._pending_fs_sync=true;
    t._pending_fs_at=Date.now();
    actividadesLibres.push(t);
    // Solo local aquí: el envío a verificación persistirá en Firestore.
    // Evita que un snapshot remoto antiguo pise la actividad antes de subir el archivo.
    if(typeof persistExpLocal==='function')persistExpLocal();
    window._pendingActLibreEntrega={id:t.id,codigo:t.codigo,t:t};
    return{e:null,t:t,expId:t.codigo,taskId:t.id,createdStub:false,createdTask:true,registroTipo:'',esPqrs:false,sinExpediente:true};
  }

  let e=null;
  let createdStub=false;
  let interesadoDatos=null;
  if(nuevo&&pqrsNuevo){
    const pqrsDatos=collectEntregaRespPqrsAlta();
    const errPqrs=validateEntregaRespPqrsAlta(pqrsDatos);
    if(errPqrs){notif(errPqrs,'err');return null;}
    const existing=typeof getExpById==='function'?getExpById(pqrsDatos.expId):null;
    if(existing){
      e=existing;
      if(!e._alta_por_responsable){
        e._alta_por_responsable=true;
        e._pendiente_revision_alta=true;
        e._alta_por=responsableActivo||'';
        e._alta_fecha=typeof hoy==='function'?hoy():'';
      }
      notif('La PQRSD ya existía — se vinculará la entrega','warn');
    }else{
      e=crearStubPqrsEntregaResp(pqrsDatos);
      if(!e)return null;
      createdStub=true;
    }
  }else if(nuevo){
    const expNuevo=String((document.getElementById('entrega-resp-exp-nuevo')||{}).value||'').trim();
    const tid=String((document.getElementById('entrega-resp-tramite')||{}).value||'').trim();
    interesadoDatos=collectEntregaRespInteresado();
    const errInt=validateEntregaRespInteresado(interesadoDatos);
    if(errInt){notif(errInt,'err');return null;}
    const existing=typeof getExpById==='function'?getExpById(expNuevo):null;
    const existingPapelera=!!(existing&&typeof expEstaEnPapelera==='function'&&expEstaEnPapelera(existing));
    if(existing&&!existingPapelera){
      e=existing;
      applyEntregaRespInteresadoToExp(e,interesadoDatos);
      if(!e._alta_por_responsable){
        e._alta_por_responsable=true;
        e._pendiente_revision_alta=true;
        e._alta_por=responsableActivo||'';
        e._alta_fecha=typeof hoy==='function'?hoy():'';
      }
      notif('El expediente ya existía — se actualizarán datos del interesado y se vinculará la entrega','warn');
    }else{
      e=crearStubExpedienteEntregaResp({expId:expNuevo,tramiteId:tid,interesadoDatos:interesadoDatos});
      if(!e)return null;
      createdStub=true;
    }
  }else{
    const expNum=String((document.getElementById('entrega-resp-exp')||{}).value||'').trim();
    if(!expNum){notif('Busque y seleccione el expediente o PQRSD','err');return null;}
    e=typeof getExpById==='function'?getExpById(expNum):null;
    if(e&&typeof expEstaEnPapelera==='function'&&expEstaEnPapelera(e))e=null;
    if(!e){notif('No encontrado. Digite el N° y elija crear expediente o PQRSD en la lista, o use «Actividad sin expediente».','err');return null;}
  }

  const esPqrs=typeof esPqrsSecretaria==='function'&&esPqrsSecretaria(e);
  let actFinal=actFinalCheck;
  if(esPqrs){
    const act=String(actFinal||'').trim();
    if(!act.startsWith('Atender PQRSD')&&!/^Oficio de respuesta\b/i.test(act))
      actFinal='Atender PQRSD'+(act?' — '+act:'');
  }

  e.tasks=Array.isArray(e.tasks)?e.tasks:[];
  let t=findTaskEntregaRespDedupe(e,actFinal,responsableActivo);
  if(!t&&esPqrs){
    t=(e.tasks||[]).map(function(x){return typeof normalizeTask==='function'?normalizeTask(x):x;}).find(function(x){
      if(!x||x.eliminada)return false;
      if(typeof taskEsAtenderPqrs==='function'&&!taskEsAtenderPqrs(x,e))return false;
      if(typeof taskEntregaRespNoReutilizar==='function'&&taskEntregaRespNoReutilizar(x,e))return false;
      const est=typeof estadoTask==='function'?estadoTask(x):x.estado;
      if(est&&!['En ejecución','Vencida','Por corregir','Parcial'].includes(est))return false;
      if(typeof taskUsuarioEsAsignado==='function')return taskUsuarioEsAsignado(x,responsableActivo);
      return true;
    })||null;
  }
  let createdTask=false;
  if(!t){
    t=buildTaskEntregaResponsable(actFinal,detalle,responsableActivo);
    e.tasks.push(t);
    createdTask=true;
  }else{
    if(detalle&&!t.detalle)t.detalle=detalle;
    t.autoAsignadaPorResponsable=!!(t.autoAsignadaPorResponsable||t.origen==='responsable');
    if(typeof ensureAsignado==='function')ensureAsignado(t,responsableActivo);
  }
  t.desc=(t.actividad||'')+(t.detalle?' - '+t.detalle:'');
  if(!validateEntregaRespOficioRequerido(actFinalCheck,e._exp))return null;
  applyEntregaRespOficioToTask(t,actFinalCheck);
  let regPayload=null;
  // Oficio de requerimiento: formulario propio solo en expediente (en PQRSD va Respuesta al ciudadano)
  if(esActividadOficioRequerimiento(actFinalCheck)){
    if(!esPqrs)regPayload=collectEntregaOficioRequerimientoPayload();
  }else if(typeof esActividadCobroPersuasivo==='function'&&esActividadCobroPersuasivo(actFinalCheck)){
    if(esPqrs){notif('Cobro persuasivo no aplica a una PQRSD','err');return null;}
    regPayload=collectEntregaCobroPersuasivoPayload();
  }else{
    regPayload=collectEntregaRespRegistroPayload(actFinalCheck);
  }
  if(regPayload===false)return null;
  if(regPayload){
    if(regPayload.tipo==='oficio_requerimiento'){
      if(!applyEntregaOficioRequerimiento(e,t,regPayload.item))return null;
    }else if(regPayload.tipo==='cobro_persuasivo'){
      if(!applyEntregaCobroPersuasivo(e,t,regPayload.item))return null;
    }else if(!validateAndAppendEntregaRegistro(e,regPayload,t))return null;
    if(regPayload.tipo==='acto'&&regPayload.item&&regPayload.item.actoAdminId){
      t.actoAdminId=regPayload.item.actoAdminId;
      t.esActoAdmin=true;
      t.actoNumero=regPayload.item.numero||'';
      t.actoTipo=regPayload.item.tipo||'';
    }
  }
  if(typeof persistExpedienteGranular==='function')persistExpedienteGranular(e,false);
  else if(typeof persistExpLocal==='function')persistExpLocal();
  if(createdTask&&typeof isFormExpVisible==='function'&&isFormExpVisible(e._exp)&&typeof syncTkRowsFromExp==='function'){
    try{syncTkRowsFromExp(e._exp,t.id);}catch(err){}
  }
  return{e:e,t:t,expId:e._exp,taskId:t.id,createdStub:createdStub,createdTask:createdTask,registroTipo:regPayload?regPayload.tipo:'',esPqrs:esPqrs,sinExpediente:false};
}

function submitEntregaResponsable(){
  if(!puedeEntregarComoResponsable()){notif('No puede entregar en esta sesión','err');return;}
  const adj=typeof collectEnviarAdjuntos==='function'?collectEnviarAdjuntos():{links:[],files:[],anexos:[],preUploaded:[]};
  if(!entregaValidarAdjuntoPorReferencia(adj))return;
  if(entregaRespEsInforme()&&!informeCriteriosPermiteEntregar())return;
  if(entregaRespEsInforme()&&(adj.anexos||[]).some(function(a){return a&&!a.informeAct;})){
    notif('Cada soporte debe indicar su actividad: quítelo y cárguelo de nuevo con «📎 Soportes +»','err');
    return;
  }
  if(entregaRespEsInforme()&&!((adj.files&&adj.files.length)||(adj.preUploaded||[]).some(function(u){return u&&!u.esAnexo;}))){
    notif('Cargue el informe (documento principal)','err');
    return;
  }
  const seguirEntrega=function(){
  const pack=ensureExpTaskEntregaResponsable();
  if(!pack)return;
  // INF reutilizado sin anexos en staging: traer los de la entrega ya registrada (mismo Por revisar)
  if(pack.reused&&entregaRespEsInforme()&&typeof informeCorreccionPrecargar==='function'&&typeof sstFileStagingCtx==='function'){
    const ck=typeof entregaRespFileCtxKey==='function'?entregaRespFileCtxKey():'entrega-resp';
    const ctx=sstFileStagingCtx(ck);
    if(!(ctx.anexos||[]).length)
      informeCorreccionPrecargar(pack.expId,pack.taskId,{ctxKey:ck,anexosListId:'entrega-resp-anexos-list'});
  }
  // Reutilizar el envío a verificación (Drive + Por verificar). La paleta «Por revisar»
  // solo se activa al terminar OK (ver enviarTaskPorVerificar / entregaResponsable).
  if(typeof submitEnviarSoporteVerificacion==='function'){
    window._taskModalCtx={expId:pack.expId,taskId:pack.taskId,mode:'enviar',entregaResponsable:true,actLibre:!!pack.sinExpediente,noCloseOnOutside:true,revProfesional:entregaRevProfesionalDestino()};
    if(pack.sinExpediente&&pack.t){
      window._pendingActLibreEntrega={id:pack.taskId,codigo:pack.expId,t:pack.t};
    }
    submitEnviarSoporteVerificacion(pack.expId,pack.taskId);
    return;
  }
  notif('No se pudo completar el envío a verificación','err');
  };
  const libre=!!((document.getElementById('entrega-resp-modo-libre')||{}).checked);
  const informe=typeof entregaRespEsInforme==='function'&&entregaRespEsInforme();
  const expAlta=String((document.getElementById('entrega-resp-exp-nuevo')||{}).value||(document.getElementById('entrega-resp-exp')||{}).value||'').trim();
  if(!libre&&!informe&&expAlta&&typeof traerExpedienteSiFalta==='function'){
    Promise.resolve(traerExpedienteSiFalta(expAlta)).then(seguirEntrega).catch(seguirEntrega);
    return;
  }
  seguirEntrega();
}

function updateActRespActionsUi(){
  const bar=document.getElementById('act-resp-actions');
  const modoResp=(typeof esModoResponsable==='function'&&esModoResponsable())
    ||(typeof esModoContratista==='function'&&esModoContratista());
  const juris=typeof esJurisdiccional==='function'&&esJurisdiccional();
  const show=puedeEntregarComoResponsable();
  if(!bar)return;
  bar.style.display=(modoResp&&!juris)?'flex':'none';
  const hint=document.getElementById('act-resp-entrega-hint');
  if(hint)hint.style.display=show?'none':'';
  const btn=document.getElementById('btn-entrega-resp');
  if(btn)btn.style.display=show?'':'none';
}

window.puedeEntregarComoResponsable=puedeEntregarComoResponsable;
window.openEntregaResponsableModal=openEntregaResponsableModal;
window.submitEntregaResponsable=submitEntregaResponsable;
window.filtrarExpEntregaRespSug=filtrarExpEntregaRespSug;
window.pickExpEntregaResp=pickExpEntregaResp;
window.syncEntregaRespModoUi=syncEntregaRespModoUi;
window.entregaRespEsFlujoPqrs=entregaRespEsFlujoPqrs;
window.syncEntregaRespPqrsUi=syncEntregaRespPqrsUi;
window.updateActRespActionsUi=updateActRespActionsUi;
window.syncEntregaRespRegistroUi=syncEntregaRespRegistroUi;
window.syncEntregaRespNotifCorreoUi=syncEntregaRespNotifCorreoUi;
window.syncEntregaRespConceptoCumpleUi=syncEntregaRespConceptoCumpleUi;
window.htmlEntregaRegConceptoBlock=htmlEntregaRegConceptoBlock;
window.getProfesionalesRevisionDepto=getProfesionalesRevisionDepto;
window.entregaRevProfesionalDestino=entregaRevProfesionalDestino;
window.entregaValidarAdjuntoPorReferencia=entregaValidarAdjuntoPorReferencia;
window.htmlEntregaRegActoBlock=htmlEntregaRegActoBlock;
window.htmlEntregaRegFacturaBlock=htmlEntregaRegFacturaBlock;
window.entregaFacAddRow=entregaFacAddRow;
window.entregaFacRemoveRow=entregaFacRemoveRow;
window.entregaFacSyncRemoveBtns=entregaFacSyncRemoveBtns;
window.collectEntregaFacRefsUi=collectEntregaFacRefsUi;
window.collectEntregaFacItemsUi=collectEntregaFacItemsUi;
window.entregaRegActoNumBlur=entregaRegActoNumBlur;
window.entregaRegConceptoNumBlur=entregaRegConceptoNumBlur;
window.entregaNotifRefreshCuerpoDesdeRegistro=entregaNotifRefreshCuerpoDesdeRegistro;
window.retirarRegistroPendienteDeEntrega=retirarRegistroPendienteDeEntrega;
window.confirmarRegistroPendienteDeEntrega=confirmarRegistroPendienteDeEntrega;
window.htmlEntregaOficioRequerimientoBlock=htmlEntregaOficioRequerimientoBlock;
window.syncEntregaOfiReqMedioUi=syncEntregaOfiReqMedioUi;
window.esActividadOficioRequerimiento=esActividadOficioRequerimiento;
window.entregaRespSoloCobroPersuasivo=entregaRespSoloCobroPersuasivo;
window.facturasVencidasCobroPersuasivo=facturasVencidasCobroPersuasivo;
window.htmlEntregaCobroPersuasivoBlock=htmlEntregaCobroPersuasivoBlock;
window.htmlEntregaPersNuevaRow=htmlEntregaPersNuevaRow;
window.entregaPersNuevaAddRow=entregaPersNuevaAddRow;
window.entregaPersNuevaRemoveRow=entregaPersNuevaRemoveRow;
window.collectEntregaCobroPersuasivoPayload=collectEntregaCobroPersuasivoPayload;
window.applyEntregaCobroPersuasivo=applyEntregaCobroPersuasivo;
window.applyConceptoReqDesdeNotificacion=applyConceptoReqDesdeNotificacion;
window.ensureOficioRequerimientoTask=ensureOficioRequerimientoTask;
window.htmlTramiteNotifActoVencBlock=htmlTramiteNotifActoVencBlock;
window.syncTramiteNotifActoVencUi=syncTramiteNotifActoVencUi;
window.collectTramiteNotifActoVencimiento=collectTramiteNotifActoVencimiento;
window.applyActoVencimientoDesdeNotificacion=applyActoVencimientoDesdeNotificacion;
window.coordSyncEntregaReview=coordSyncEntregaReview;
window.trySaveEntregaRegistroFromPanel=trySaveEntregaRegistroFromPanel;
window.resolveActividadRegistroTipo=resolveActividadRegistroTipo;
window.filtrarActEntregaRespSug=filtrarActEntregaRespSug;
window.pickActEntregaResp=pickActEntregaResp;
window.filtrarPersonasSugLibre=filtrarPersonasSugLibre;
window.pickPersonaEntregaLibre=pickPersonaEntregaLibre;
window.hidePersonasSugLibre=hidePersonasSugLibre;
window.setEntregaLibrePersonaRef=setEntregaLibrePersonaRef;
window.onEntregaLibreNombreInput=onEntregaLibreNombreInput;
window.onEntregaLibreNombreBlur=onEntregaLibreNombreBlur;
window.syncEntregaRespFileLabel=syncEntregaRespFileLabel;
window.entregaRespFileCtxKey=entregaRespFileCtxKey;
window.entregaRespFileUploadCtx=entregaRespFileUploadCtx;
window.resolveEntregaUploadContext=resolveEntregaUploadContext;
window.entregaRespOnMainFileChange=entregaRespOnMainFileChange;
window.entregaRespOnAnexosFileChange=entregaRespOnAnexosFileChange;
window.entregaRespRetryFileUpload=entregaRespRetryFileUpload;
window.syncEntregaRespInteresadoUi=syncEntregaRespInteresadoUi;
window.syncEntregaRespAltaFormPorTramite=syncEntregaRespAltaFormPorTramite;
window.syncEntregaRespLibreUi=syncEntregaRespLibreUi;
window.syncEntregaLibreInteresadoUi=syncEntregaLibreInteresadoUi;
window.toggleEntregaLibreComunicacionInterna=toggleEntregaLibreComunicacionInterna;
window.entregaLibreEsComunicacionInterna=entregaLibreEsComunicacionInterna;
window.entregaLibreCorreoOnInput=entregaLibreCorreoOnInput;
window.setEntregaLibreIntTipo=setEntregaLibreIntTipo;
window.entregaLibreIntTipo=entregaLibreIntTipo;
window.syncEntregaRespOficioUi=syncEntregaRespOficioUi;
window.resolveActividadRequiereOficio=resolveActividadRequiereOficio;
window.entregaRespOnOficioBlur=entregaRespOnOficioBlur;
window.entregaRespClearOficioError=entregaRespClearOficioError;
window.syncEntregaRespInfractorCard=syncEntregaRespInfractorCard;
window.entregaRespAddInfractor=entregaRespAddInfractor;
window.entregaRespQuitarInfractor=entregaRespQuitarInfractor;
window.syncEntregaRespActoVencUi=syncEntregaRespActoVencUi;

/** Expediente creado por responsable y aún pendiente de revisión/corrección del encargado. */
function expPendienteRevisionAlta(e){
  if(!e)return false;
  if(e._pendiente_revision_alta===false)return false;
  if(e._pendiente_revision_alta===true)return true;
  return !!(e._alta_por_responsable&&!e._alta_revisada_en);
}
function puedeRevisarAltaExpediente(e){
  if(!e||!expPendienteRevisionAlta(e))return false;
  if(typeof esJurisdiccional==='function'&&esJurisdiccional())return false;
  if(typeof esModoResponsable==='function'&&esModoResponsable()&&!(typeof esVistaActividadesDepto==='function'&&esVistaActividadesDepto()))return false;
  if(typeof esVistaActividadesDepto==='function'&&esVistaActividadesDepto())return true;
  if(typeof esAdministrador==='function'&&esAdministrador())return true;
  if(typeof esNcaDeguv==='function'&&esNcaDeguv())return true;
  return !(typeof esModoResponsable==='function'&&esModoResponsable());
}
function expAltaResponsableBadgeHtml(e){
  // Etiqueta «Alta por revisar» desactivada: no es necesaria en la UI
  return'';
}
function resumenAltaEntregaHtml(e){
  if(!e)return'';
  const bits=[];
  const nom=typeof getNom==='function'?getNom(e):'';
  if(nom)bits.push('<strong>Interesado:</strong> '+escAttr(nom));
  if(e._tipo_persona==='juridica'&&e._pj_nit)bits.push('NIT '+escAttr(typeof formatNitDisplay==='function'?formatNitDisplay(e._pj_nit):e._pj_nit));
  else if(e._pn_identificacion)bits.push('ID '+escAttr(typeof formatIdentDisplay==='function'?formatIdentDisplay(e._pn_identificacion):e._pn_identificacion));
  if(e._pn_correo||e._pj_correo)bits.push(escAttr(e._pn_correo||e._pj_correo));
  try{
    const concepts=typeof conceptosSegData==='function'?conceptosSegData(e._conceptos_seg):[];
    if(concepts.length){
      const c=concepts[concepts.length-1];
      bits.push('<strong>Concepto:</strong> '+(c.concepto?escAttr(c.concepto):'—')+(c.cumple==='no'?' · No cumple':c.cumple==='na'?' · No aplica':''));
    }
    const facs=typeof facturasData==='function'?facturasData(e._facturas_extra):[];
    if(facs.length){
      const f=facs[facs.length-1];
      bits.push('<strong>Factura:</strong> '+escAttr(f.tipo||'—')+(f.ref?' · '+escAttr(f.ref):'')+(f.valor?' · $'+escAttr(String(f.valor)):''));
    }
    const actos=typeof actosAdminData==='function'?actosAdminData(e._actos_admin):[];
    if(actos.length){
      const a=actos[actos.length-1];
      bits.push('<strong>Acto:</strong> '+escAttr(a.tipo||'—')+(a.numero?' · '+escAttr(a.numero):''));
    }
  }catch(err){}
  if(!bits.length)return'';
  return '<div style="margin-top:6px;font-size:11px;color:#9a3412">'+bits.join(' · ')+'</div>';
}
function renderAltaResponsableBannerHtml(e,opts){
  opts=opts||{};
  if(!e||!e._alta_por_responsable)return'';
  const pend=expPendienteRevisionAlta(e);
  // Tras aprobar alta o documento: no seguir mostrando el aviso en el flujo
  if(!pend)return'';
  const por=escAttr(e._alta_por||'responsable');
  const fecha=escAttr(typeof fmtF==='function'?fmtF(e._alta_fecha||''):(e._alta_fecha||''));
  const can=puedeRevisarAltaExpediente(e);
  const esPqrs=typeof esPqrsSecretaria==='function'&&esPqrsSecretaria(e);
  let btns='';
  if(can&&opts.expId){
    const tid=opts.taskId?String(opts.taskId):'';
    const editLbl=esPqrs?'✏️ Revisar / editar datos PQRSD':'✏️ Revisar / editar datos de Registro';
    btns='<div class="fx" style="gap:6px;flex-wrap:wrap;margin-top:8px">'+
      '<button type="button" class="btn bsm bp" onclick="abrirCorregirAltaDesdeRevision(\''+escAttr(opts.expId)+'\''+(tid?',\''+escAttr(tid)+'\'':'')+')">'+editLbl+'</button>'+
      '<button type="button" class="btn bsm" onclick="marcarAltaExpedienteRevisada(\''+escAttr(opts.expId)+'\')">✓ Marcar alta revisada</button>'+
      (esPqrs?'<button type="button" class="btn bsm bd2" onclick="eliminarPqrs(\''+escAttr(opts.expId)+'\')">🗑 Eliminar PQRSD</button>':'')+
      '</div>';
  }
  const tit=esPqrs
    ?'<strong>⏳ Alta PQRSD por responsable — revise datos y el documento</strong><br>'+
      'Creada por <strong>'+por+'</strong>'+(fecha?' el '+fecha:'')+'. Verifique solicitante, asunto, oficina y el soporte; puede editar o eliminar la PQRSD, y luego aprobar el documento.'
    :'<strong>⏳ Alta por responsable — revise datos de Registro y el documento</strong><br>'+
      'Creado por <strong>'+por+'</strong>'+(fecha?' el '+fecha:'')+'. Verifique interesado, concepto/factura/acto y el soporte; puede editar los campos en Registro y luego aprobar el documento.';
  return '<div class="alta-resp-banner" style="padding:8px 10px;margin-bottom:10px;border-radius:var(--r);background:#fff7ed;border:1px solid #fdba74;font-size:12px;color:#9a3412;line-height:1.45">'+
    tit+
    resumenAltaEntregaHtml(e)+
    btns+'</div>';
}
function marcarAltaExpedienteRevisada(expId,opts){
  opts=opts||{};
  expId=String(expId||'').trim();
  const e=typeof getExpById==='function'?getExpById(expId):null;
  if(!e){notif('Expediente no encontrado','err');return false;}
  if(!expPendienteRevisionAlta(e)){notif('La alta ya estaba revisada','ok');return true;}
  if(!puedeRevisarAltaExpediente(e)&&!opts.force){notif('Solo el encargado del departamento puede marcar la alta como revisada','err');return false;}
  const quien=opts.por||(typeof taskComentarioAutor==='function'?taskComentarioAutor():'')||responsableActivo||'';
  const fecha=typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10);
  e._pendiente_revision_alta=false;
  e._alta_revisada_en=fecha;
  e._alta_revisada_por=quien;
  if(!Array.isArray(e.historial))e.historial=[];
  e.historial.push({estado:e._estado||'En trámite',fecha:fecha,nota:'Alta por responsable revisada / corregida por '+quien});
  if(typeof persistExpedienteGranular==='function')persistExpedienteGranular(e,false);
  else if(typeof persistExpLocal==='function')persistExpLocal();
  if(typeof refreshTaskViews==='function')refreshTaskViews();
  if(typeof renderConSidePanel==='function'&&document.getElementById('con-side-panel')&&document.getElementById('con-side-panel').classList.contains('on'))
    renderConSidePanel();
  if(!opts.silent)notif('✓ Alta del expediente marcada como revisada','ok');
  const ctx=window._taskModalCtx||{};
  if(ctx.expId&&String(ctx.expId)===expId&&typeof openTaskCommentsModal==='function'&&ctx.taskId)
    openTaskCommentsModal(ctx.expId,ctx.taskId);
  return true;
}
function abrirCorregirAltaDesdeRevision(expId,taskId){
  expId=String(expId||'').trim();
  if(!expId)return;
  const e=typeof getExpById==='function'?getExpById(expId):null;
  if(e&&typeof esPqrsSecretaria==='function'&&esPqrsSecretaria(e)&&typeof openEditPqrsSecretariaModal==='function'){
    if(typeof closeTaskModal==='function')closeTaskModal();
    openEditPqrsSecretariaModal(expId);
    notif('Corrija los datos de la PQRSD y guarde. Al guardar como encargado se marcará la alta como revisada.','ok');
    return;
  }
  if(typeof closeTaskModal==='function')closeTaskModal();
  if(typeof abrirConsultaExpPanel==='function'){
    abrirConsultaExpPanel(expId,{allowSingle:true,edit:true});
    notif('Corrija los datos del expediente y guarde. Al guardar como encargado se marcará la alta como revisada.','ok');
  }else if(typeof editarExp==='function'){
    editarExp(expId);
  }else{
    notif('No se pudo abrir la edición del expediente','err');
  }
}
function maybeClearPendienteRevisionAltaOnSave(exp,opts){
  opts=opts||{};
  if(!exp||!expPendienteRevisionAlta(exp))return false;
  // Solo encargado / depto / admin — no el responsable que creó el stub
  if(typeof esModoResponsable==='function'&&esModoResponsable()&&!(typeof esVistaActividadesDepto==='function'&&esVistaActividadesDepto()))
    return false;
  const quien=opts.por||(typeof taskComentarioAutor==='function'?taskComentarioAutor():'')||'';
  const fecha=typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10);
  exp._pendiente_revision_alta=false;
  exp._alta_revisada_en=fecha;
  exp._alta_revisada_por=quien;
  if(!Array.isArray(exp.historial))exp.historial=[];
  exp.historial.push({estado:exp._estado||'En trámite',fecha:fecha,nota:'Alta por responsable revisada al guardar correcciones · '+quien});
  return true;
}

/** Quita el flag de alta al aprobar el documento o la creación (encargado / flujo firma). */
function clearAltaResponsableAlAprobarDocumento(expId,opts){
  opts=opts||{};
  expId=String(expId||'').trim();
  if(!expId)return false;
  // Actividad sin expediente (ACT-…, informes): no hay alta que cerrar
  if(typeof getExpById!=='function'||!getExpById(expId))return false;
  return marcarAltaExpedienteRevisada(expId,{silent:true,force:!!opts.force,por:opts.por});
}

window.expPendienteRevisionAlta=expPendienteRevisionAlta;
window.puedeRevisarAltaExpediente=puedeRevisarAltaExpediente;
window.expAltaResponsableBadgeHtml=expAltaResponsableBadgeHtml;
window.renderAltaResponsableBannerHtml=renderAltaResponsableBannerHtml;
window.marcarAltaExpedienteRevisada=marcarAltaExpedienteRevisada;
window.abrirCorregirAltaDesdeRevision=abrirCorregirAltaDesdeRevision;
window.maybeClearPendienteRevisionAltaOnSave=maybeClearPendienteRevisionAltaOnSave;
window.clearAltaResponsableAlAprobarDocumento=clearAltaResponsableAlAprobarDocumento;

// =============================================================================
// Vincular actividad sin expediente → expediente / PQRSD (revisión encargado)
// =============================================================================

function renderActLibreVincularHtml(expId,taskId){
  const tid=escAttr(taskId);
  return '<div id="act-libre-vinc-box" style="margin-bottom:10px;padding:10px;background:var(--sf);border:1px solid var(--bd);border-radius:var(--r)">'+
    '<div style="font-size:12px;font-weight:600;color:var(--bl);margin-bottom:6px">🖇️ Asociar a expediente / PQRSD</div>'+
    '<div style="font-size:11px;color:var(--tx3);margin-bottom:8px">La entrega queda vinculada al radicado. Los archivos en carpeta <strong>ACT-…</strong> se <strong>mueven</strong> a la carpeta Drive del expediente o PQRSD y la carpeta temporal se elimina. Puede asociar a un <strong>expediente o PQRSD existente</strong>, o <strong>crear un expediente</strong> (las PQRSD solo las radica Secretaría).</div>'+
    '<div class="fx" style="gap:12px;flex-wrap:wrap;margin-bottom:8px">'+
      '<label style="font-size:12px;display:flex;align-items:center;gap:6px;cursor:pointer"><input type="radio" name="act-libre-vinc-modo" id="act-libre-vinc-existente" checked onchange="syncActLibreVincularUi()"> Existente</label>'+
      '<label style="font-size:12px;display:flex;align-items:center;gap:6px;cursor:pointer"><input type="radio" name="act-libre-vinc-modo" id="act-libre-vinc-nuevo" onchange="syncActLibreVincularUi()"> Crear expediente</label>'+
    '</div>'+
    '<div id="act-libre-vinc-exist-box">'+
      '<div class="fld" style="margin-bottom:6px"><label>Buscar expediente / PQRSD</label>'+
        '<div style="position:relative">'+
          '<input type="text" id="act-libre-vinc-exp" placeholder="N° expediente, PQRSD o interesado…" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)" '+
            'oninput="filtrarExpActLibreVincSug(this)" onfocus="filtrarExpActLibreVincSug(this)" onblur="setTimeout(function(){var p=document.getElementById(\'act-libre-vinc-sug\');if(p)p.style.display=\'none\';},180)">'+
          '<div id="act-libre-vinc-sug" class="entrega-resp-sug" style="display:none"></div>'+
        '</div>'+
        '<div id="act-libre-vinc-hint" style="font-size:11px;color:var(--tx3);margin-top:4px"></div>'+
      '</div>'+
    '</div>'+
    '<div id="act-libre-vinc-nuevo-box" style="display:none">'+
      '<div style="font-size:11px;color:var(--tx3);margin-bottom:8px">Alta de <strong>trámite</strong> únicamente. Para PQRSD use «Existente» (radicada por Secretaría).</div>'+
      '<div class="fg" style="margin-bottom:4px">'+
        '<div class="fld"><label>N° expediente <span style="color:var(--rd)">*</span></label>'+
          '<input type="text" id="act-libre-vinc-exp-nuevo" oninput="expNumMayusInput(this)" placeholder="Número del expediente" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)"></div>'+
        '<div class="fld"><label>Tipo de trámite <span style="color:var(--rd)">*</span></label>'+
          '<select id="act-libre-vinc-tramite" style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r)">'+tramitesEntregaRespOptsHtml()+'</select></div>'+
      '</div>'+
      htmlEntregaRespInteresadoBox()+
    '</div>'+
    '<div class="fx" style="gap:8px;margin-top:10px">'+
      '<button type="button" class="btn bsm bp" onclick="submitVincularActLibre(\''+tid+'\')">🖇️ Vincular actividad</button>'+
    '</div>'+
  '</div>';
}

function syncActLibreVincularUi(){
  const nuevo=!!((document.getElementById('act-libre-vinc-nuevo')||{}).checked);
  const boxEx=document.getElementById('act-libre-vinc-exist-box');
  const boxNu=document.getElementById('act-libre-vinc-nuevo-box');
  if(boxEx)boxEx.style.display=nuevo?'none':'';
  if(boxNu)boxNu.style.display=nuevo?'':'none';
  if(nuevo&&typeof syncEntregaRespInteresadoUi==='function')syncEntregaRespInteresadoUi();
}

function filtrarExpActLibreVincSug(inp){
  const portal=document.getElementById('act-libre-vinc-sug');
  if(!portal||!inp)return;
  const list=typeof buscarExpedientesEntregaResp==='function'?buscarExpedientesEntregaResp(inp.value,12):[];
  if(!list.length){portal.style.display='none';portal.innerHTML='';return;}
  portal.innerHTML=list.map(function(e){
    const tram=typeof getTram==='function'?getTram(e._tramite,e):null;
    const tramNom=tram?tram.nombre:'Trámite';
    const nom=typeof getNom==='function'?getNom(e):'';
    const esPqrs=(typeof esPqrsSecretaria==='function'&&esPqrsSecretaria(e))
      ||(typeof esTramitePqrs==='function'&&esTramitePqrs(e._tramite));
    const tag=esPqrs?'<span style="color:#6d3fa8;font-weight:600">PQRSD</span> · ':'<span style="color:var(--bl)">Trámite</span> · ';
    return '<button type="button" class="entrega-resp-sug-btn" onmousedown="event.preventDefault();pickExpActLibreVinc(\''+
      String(e._exp||'').replace(/\\/g,'\\\\').replace(/'/g,"\\'")+'\')">'+
      tag+'<strong>'+escAttr(e._exp)+'</strong> · '+escAttr(tramNom)+' · '+escAttr(nom)+'</button>';
  }).join('');
  portal.style.display='block';
}

function pickExpActLibreVinc(expNum){
  const inp=document.getElementById('act-libre-vinc-exp');
  if(inp)inp.value=expNum;
  const portal=document.getElementById('act-libre-vinc-sug');
  if(portal){portal.style.display='none';portal.innerHTML='';}
  const hint=document.getElementById('act-libre-vinc-hint');
  const e=typeof getExpById==='function'?getExpById(expNum):null;
  if(hint){
    if(e){
      const tram=typeof getTram==='function'?getTram(e._tramite,e):null;
      const esPqrs=(typeof esPqrsSecretaria==='function'&&esPqrsSecretaria(e))
        ||(typeof esTramitePqrs==='function'&&esTramitePqrs(e._tramite));
      hint.innerHTML='Seleccionado: <strong>'+escAttr(e._exp)+'</strong> · '+
        (esPqrs?'<span style="color:#6d3fa8">PQRSD</span>':'Trámite')+' · '+
        escAttr(tram?tram.nombre:'')+' · '+escAttr(typeof getNom==='function'?getNom(e):'');
    }else hint.textContent='No encontrado — cree un expediente abajo o verifique el número.';
  }
}

function crearStubExpedienteDesdeRevisionLibre(opts){
  opts=opts||{};
  const expId=String(opts.expId||'').trim().toUpperCase();
  const tid=String(opts.tramiteId||'').trim();
  const interesadoDatos=opts.interesadoDatos||null;
  const depto=typeof getDeptoOperativo==='function'?getDeptoOperativo():(deptoActivo||'guaviare');
  const hoyStr=typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10);
  const por=typeof taskComentarioAutor==='function'?taskComentarioAutor():'';
  if(!expId){notif('Indique el número de expediente','err');return null;}
  if(!tid){notif('Seleccione el tipo de trámite','err');return null;}
  if(typeof esTramitePqrs==='function'&&esTramitePqrs(tid)){
    notif('Las PQRSD solo las radica Secretaría. Asocie a una PQRSD existente.','err');
    return null;
  }
  let yaExpLibre=typeof getExpById==='function'?getExpById(expId):null;
  if(!yaExpLibre)yaExpLibre=(exps||[]).find(function(x){return String(x&&x._exp||'').trim().toUpperCase()===expId;})||null;
  const yaPapeleraLibre=!!(yaExpLibre&&typeof expEstaEnPapelera==='function'&&expEstaEnPapelera(yaExpLibre));
  if(yaExpLibre&&!yaPapeleraLibre){notif('Ya existe un expediente con ese número — use «Existente»','err');return null;}
  if(!yaPapeleraLibre&&typeof expNumeroDuplicado==='function'&&expNumeroDuplicado(expId)){
    notif('Número de expediente duplicado','err');
    return null;
  }
  const fe={Solicitud:hoyStr,'En trámite':hoyStr};
  const data={
    _depto:depto,
    _tramite:tid,
    _exp:expId,
    _estado:'En trámite',
    _fecha:hoyStr,
    _fechas_estado:JSON.stringify(fe),
    _usar_etapa:false,
    _etapa:'',
    _instructor:'',
    _alta_por_responsable:false,
    _pendiente_revision_alta:false,
    _tipo_persona:'natural',
    _pn_nombre:'',
    _pn_identificacion:'',
    _pn_correo:'',
    _pn_telefono:'',
    _est_com:false,
    _facturas_extra:'[]',
    _actos_admin:'[]',
    _conceptos_seg:'[]',
    _expedientes_asociados:'[]',
    _info_tecnica_items:'[]',
    tasks:[],
    historial:[{
      estado:'En trámite',
      fecha:hoyStr,
      nota:'Alta por encargado al vincular actividad sin expediente · '+(por||'')
    }]
  };
  if(interesadoDatos&&typeof applyEntregaRespInteresadoToExp==='function')
    applyEntregaRespInteresadoToExp(data,interesadoDatos);
  if(typeof syncFechasEstadoConEstado==='function')syncFechasEstadoConEstado(data);
  if(yaPapeleraLibre&&yaExpLibre){
    if(typeof papeleraReactivarParaAlta==='function')papeleraReactivarParaAlta(data,yaExpLibre);
    else{data._eliminado=false;data._eliminado_en='';data._eliminado_por='';data._eliminado_motivo='';}
    const ixL=(exps||[]).findIndex(function(x){return String(x&&x._exp||'').trim().toLowerCase()===expId.toLowerCase();});
    if(ixL>=0)exps[ixL]=data;
    else{
      if(!Array.isArray(exps))exps=[];
      exps.push(data);
    }
  }else{
    if(!Array.isArray(exps))exps=[];
    exps.push(data);
  }
  if(typeof persistExpedienteGranular==='function')persistExpedienteGranular(data,false);
  else if(typeof persistExpLocal==='function')persistExpLocal();
  if(typeof logAudit==='function')logAudit('Alta expediente al vincular act. libre ['+expId+']','expedientes',expId);
  return data;
}

/** Mueve la actividad libre al expediente (conserva soportes, estado, historial). */
function vincularActLibreAExpediente(taskId,e){
  if(!e||!e._exp)return null;
  const lib=typeof getActLibreById==='function'?getActLibreById(taskId):null;
  if(!lib||lib.eliminada){notif('Actividad sin expediente no encontrada','err');return null;}
  const codLibre=lib.codigo||'';
  const esPqrs=(typeof esPqrsSecretaria==='function'&&esPqrsSecretaria(e))
    ||(typeof esTramitePqrs==='function'&&esTramitePqrs(e._tramite));
  const por=typeof taskComentarioAutor==='function'?taskComentarioAutor():'';
  const hoyStr=typeof hoy==='function'?hoy():new Date().toISOString().slice(0,10);

  // Clonar tarea y limpiar flags de libre
  let t=typeof normalizeTask==='function'?normalizeTask(Object.assign({},lib)):Object.assign({},lib);
  t.sinExpediente=false;
  t.codigoLibreOrigen=codLibre;
  delete t.codigo;
  delete t.depto; // el depto queda en el expediente
  if(!Array.isArray(t.historial))t.historial=[];
  t.historial.push({
    tipo:'vinculo_expediente',
    fecha:hoyStr,
    por:por,
    nota:'Vinculada a '+(esPqrs?'PQRSD':'expediente')+' '+e._exp+(codLibre?' (antes '+codLibre+')':'')
  });

  if(esPqrs){
    const act=String(t.actividad||'').trim();
    if(act&&!act.startsWith('Atender PQRSD')&&!/^Oficio de respuesta\b/i.test(act))
      t.actividad='Atender PQRSD'+(act?' — '+act:'');
    t.desc=(t.actividad||'')+(t.detalle?' - '+t.detalle:'');
  }

  e.tasks=Array.isArray(e.tasks)?e.tasks:[];
  // Evitar id duplicado
  if(e.tasks.some(function(x){return x&&x.id===t.id;})){
    t.id=(typeof genTaskId==='function'?genTaskId():('tk_'+Date.now()));
  }
  e.tasks.push(t);

  // Entrega pendiente → revisión NCA. Si venía de Por firmar, reabre PENDIENTE_REVISION
  // con este task_id (no dejar la nueva actividad cruzada con la firma anterior).
  if(esPqrs&&typeof setPqrsWorkflow==='function'&&typeof PQRS_WF!=='undefined'){
    const est=typeof estadoTask==='function'?estadoTask(t):t.estado;
    const fase=typeof pqrsWorkflowFase==='function'?pqrsWorkflowFase(e):'';
    const cerrada=fase===PQRS_WF.CERRADA||fase===PQRS_WF.REVISION_FINAL;
    if(est==='Por verificar'&&!cerrada){
      const sop=typeof getSoporteActivo==='function'?getSoporteActivo(t):null;
      const docs=[];
      if(sop&&(sop.url||sop.preview||sop.driveLink)){
        docs.push({
          nombre:sop.nombre||sop.label||'Proyección de respuesta',
          driveLink:sop.url||sop.driveLink||'',
          previewLink:sop.preview||sop.url||'',
          fileId:sop.driveFileId||sop.fileId||'',
          tipo:'drive'
        });
      }
      const patch={
        fase:PQRS_WF.PENDIENTE_REVISION,
        entregado_por:t.responsable||por,
        task_id:String(t.id||'').trim(),
        impreso:null,listo_firma:null,firma_director:null,firma_fisica:null,
        revision_nca:null
      };
      if(docs.length)patch.documentos=docs;
      setPqrsWorkflow(e,patch);
    }
  }

  // Quitar de actividades libres
  if(Array.isArray(actividadesLibres)){
    const ix=actividadesLibres.findIndex(function(x){return x&&x.id===taskId;});
    if(ix>=0)actividadesLibres.splice(ix,1);
    if(typeof actLibreMarcarQuitada==='function')actLibreMarcarQuitada(taskId);
  }

  if(typeof persistExpedienteGranular==='function')persistExpedienteGranular(e,false);
  if(typeof saveLS==='function')saveLS();
  else if(typeof persistExpLocal==='function')persistExpLocal();

  if(typeof logAudit==='function')
    logAudit('Actividad libre vinculada a '+e._exp+(codLibre?' ← '+codLibre:''),'actividades',e._exp);

  return{e:e,t:t,expId:e._exp,taskId:t.id,esPqrs:esPqrs};
}

function submitVincularActLibre(taskId){
  if(typeof puedeGestionarActividadesDepto==='function'&&!puedeGestionarActividadesDepto()){
    notif('Solo el encargado del departamento puede vincular la actividad','err');
    return;
  }
  taskId=String(taskId||'').trim();
  if(!taskId){notif('Actividad no indicada','err');return;}
  const lib=typeof getActLibreById==='function'?getActLibreById(taskId):null;
  if(!lib){notif('Actividad sin expediente no encontrada','err');return;}

  const nuevo=!!((document.getElementById('act-libre-vinc-nuevo')||{}).checked);
  let e=null;
  if(nuevo){
    const expNuevo=String((document.getElementById('act-libre-vinc-exp-nuevo')||{}).value||'').trim();
    const tid=String((document.getElementById('act-libre-vinc-tramite')||{}).value||'').trim();
    const interesadoDatos=typeof collectEntregaRespInteresado==='function'?collectEntregaRespInteresado():null;
    if(typeof validateEntregaRespInteresado==='function'){
      const errInt=validateEntregaRespInteresado(interesadoDatos);
      if(errInt){notif(errInt,'err');return;}
    }
    e=crearStubExpedienteDesdeRevisionLibre({expId:expNuevo,tramiteId:tid,interesadoDatos:interesadoDatos});
    if(!e)return;
  }else{
    const expNum=String((document.getElementById('act-libre-vinc-exp')||{}).value||'').trim();
    if(!expNum){notif('Busque y seleccione el expediente o PQRSD','err');return;}
    e=typeof getExpById==='function'?getExpById(expNum):null;
    if(!e){notif('No encontrado. Use «Crear expediente» si es un trámite nuevo (no PQRSD).','err');return;}
  }

  const pack=vincularActLibreAExpediente(taskId,e);
  if(!pack)return;

  const finUi=function(migMsg){
    notif('Actividad vinculada a '+(pack.esPqrs?'PQRSD':'expediente')+' '+pack.expId+(migMsg?' · '+migMsg:''),'ok');
    if(typeof renderActividades==='function')renderActividades();
    if(typeof renderConsulta==='function'&&document.getElementById('pg-con')&&document.getElementById('pg-con').classList.contains('on'))
      renderConsulta();
    if(typeof openTaskCommentsModal==='function')
      openTaskCommentsModal(pack.expId,pack.taskId);
  };

  // Mover archivos ACT-… → carpeta del expediente/PQRSD y eliminar carpeta temporal
  const hasDrive=!!(pack.t&&(pack.t._drive_folder_id||(pack.t.soportes||[]).some(function(s){return s&&(s.driveFileId||s.fileId);})));
  if(hasDrive&&typeof driveMigrateActLibreSoportesAlVincular==='function'){
    (typeof sstSolicitarGmailParaAdjuntar==='function'?sstSolicitarGmailParaAdjuntar():Promise.resolve(true)).then(function(okG){
      if(!okG){finUi('archivos quedan en carpeta ACT (sin Gmail)');return;}
      if(typeof sstCargaShow==='function'){
        sstCargaShow({
          title:'Moviendo documentos',
          message:pack.esPqrs?'Trasladando a carpeta PQRSD…':'Trasladando a carpeta del expediente…',
          sub:'Se eliminará la carpeta temporal ACT si queda vacía',
          pct:20
        });
      }
      driveMigrateActLibreSoportesAlVincular(pack.t,pack.e).then(function(mig){
        if(typeof sstCargaProgress==='function')sstCargaProgress(90,'Guardando…');
        // Persistir task ya sin _drive_folder ACT + carpeta destino en expediente
        const eLive=typeof getExpById==='function'?getExpById(pack.expId):pack.e;
        if(eLive){
          if(mig&&mig.destFolderId&&!pack.esPqrs){
            eLive._drive_folder_id=eLive._drive_folder_id||mig.destFolderId;
            eLive._drive_folder_link=eLive._drive_folder_link||mig.folderLink||'';
          }
          const tk=(eLive.tasks||[]).find(function(x){return x&&x.id===pack.taskId;});
          if(tk){
            if(mig&&(mig.deletedFolder||mig.moved)){
              delete tk._drive_folder_id;
              delete tk._drive_folder_link;
            }
            if(Array.isArray(pack.t.soportes))tk.soportes=pack.t.soportes;
          }
          if(typeof persistExpedienteGranular==='function')persistExpedienteGranular(eLive,false);
          else if(typeof persistExpLocal==='function')persistExpLocal();
        }
        if(typeof sstCargaDone==='function')sstCargaDone({holdMs:200});
        let migMsg='';
        if(mig&&mig.moved)migMsg=mig.moved+' archivo(s) movido(s)'+(mig.deletedFolder?' · carpeta ACT eliminada':'');
        else if(mig&&mig.skipped)migMsg='sin archivos Drive que mover';
        else migMsg='vínculo listo (revise Drive si no se movieron archivos)';
        finUi(migMsg);
      }).catch(function(err){
        console.warn('migrate act libre drive:',err);
        if(typeof sstCargaHide==='function')sstCargaHide();
        finUi('vinculada; no se pudieron mover archivos Drive: '+String(err&&err.message||err).slice(0,60));
      });
    });
    return;
  }
  finUi('');
}

window.renderActLibreVincularHtml=renderActLibreVincularHtml;
window.syncActLibreVincularUi=syncActLibreVincularUi;
window.filtrarExpActLibreVincSug=filtrarExpActLibreVincSug;
window.pickExpActLibreVinc=pickExpActLibreVinc;
window.submitVincularActLibre=submitVincularActLibre;
window.vincularActLibreAExpediente=vincularActLibreAExpediente;
