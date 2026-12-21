/* =============================================================================
   PrintFlow · Seguimiento de pedidos (sustituye a 3DTracker)
   -----------------------------------------------------------------------------
   · Cada pedido ACTIVO lleva un desplegable (.pf-track) con la etapa de seguimiento
     (o.seguimiento). Las opciones se editan en Configuración › Pedidos y seguimiento
     (S.seguimiento.opciones; por defecto: Aceptado, En producción, Post-procesado,
     Listo para entregar, Entregado). Solo los pedidos Activos muestran seguimiento.
   · Ficha pública: orders/{código S3D-… (o 3DP-… en pedidos antiguos)} (lo que lee silab3d.com/pedidos/): calc_status
     (pendiente/activo/finalizado/rechazado) + subcolección steps con una etapa por opción
     (status 'done' hasta la elegida). El documento público NO lleva el email del cliente
     (customer_email:''; se borra también si un documento antiguo lo tenía).
   · Regla: cuando el seguimiento llega a la ÚLTIMA opción («Entregado») y el pedido está
     pagado, pasa a Finalizado (y su ficha pública muestra todas las etapas completadas).
   · Compatibilidad: se escribe calc_src:'3dtracker' (+ calc_app:'printflow') para que 3DCalc,
     si sigue abierto en paralelo con los mismos pedidos clonados, ADOPTE el estado publicado
     desde PrintFlow (como hacía con los cambios de 3DTracker) en vez de pisarlo.
   Se mantienen los nombres trackerLink/trackerEnsure/syncTracker/trackerPull porque el
   código heredado de 3DCalc los llama al guardar, duplicar, importar solicitudes web, etc.
   ========================================================================== */
var _trkDocs=null, _trkMk={};   /* _trkMk: fichas que ya se intentó crear en esta sesión */
var _pfPubQ={};                 /* cola por código: las escrituras de un mismo pedido van en orden */

function pfTrackOpts(){ var sg=S&&S.seguimiento, a=(sg&&Array.isArray(sg.opciones))?sg.opciones.filter(function(x){ return String(x||'').trim(); }):[]; return a.length?a:PF_TRACK_DEF.slice(); }
function pfTrackIdx(o){ return o&&o.seguimiento?pfTrackOpts().indexOf(o.seguimiento):-1; }
function pfTrackDelivered(o){ var ops=pfTrackOpts(), i=pfTrackIdx(o); return (i>=0&&i===ops.length-1)||(!!o&&o.seguimiento==='Entregado'); }
function _pfPaid(o){ return num(o.precio_final)>0 && num(o.importe_pagado)>=num(o.precio_final); }

/* Categoría del pedido tal y como la lee el portal del cliente. */
function trackerStateOf(o){
  if(!o)return null;
  var e=ordState(o);
  if(e==='Finalizado')return 'finalizado';
  if(e==='Rechazado')return 'rechazado';
  if(e==='Activo')return 'activo';
  return 'pendiente';
}

/* ── Interfaz ─────────────────────────────────────────────────────────────── */
function _pfTrackSelect(o,ctx){
  var ops=pfTrackOpts(), cur=o.seguimiento||'', i=ops.indexOf(cur), n=ops.length;
  var h=(cur&&i<0)?('<option value="'+escA(cur)+'" selected>'+esc(cur)+' (ya no está en la lista)</option>'):'';
  if(!cur)h+='<option value="" selected disabled>Elegir etapa…</option>';
  h+=ops.map(function(x,j){ return '<option value="'+escA(x)+'"'+(x===cur?' selected':'')+'>'+(j+1)+'. '+esc(x)+'</option>'; }).join('');
  var pct=(i>=0&&n)?Math.round((i+1)/n*100):0;
  return '<select class="selx pf-select pf-track'+(pfTrackDelivered(o)?' pf-track--done':'')+'" data-step="'+(i+1)+'" data-steps="'+n+'" style="--p:'+pct+'%" aria-label="Seguimiento del pedido #'+escA(o.number||'')+' (visible para el cliente)" title="Seguimiento visible para el cliente en silab3d.com/pedidos" onclick="event.stopPropagation()" onchange="pfSetTrack(\''+o.id+'\',this.value,\''+ctx+'\')">'+h+'</select>';
}
/* Celda de la fila de Pedidos: el desplegable solo en los Activos (en los demás, un hueco para alinear). */
function pfTrackCellHTML(o){
  if(!o||ordState(o)!=='Activo')return '<span class="ord-trk-c ord-trk-ph" aria-hidden="true"></span>';
  return '<span class="ord-trk-c" onclick="event.stopPropagation()">'+_pfTrackSelect(o,'row')+'</span>';
}
/* Bloque de la ventana del pedido. */
function pfTrackModalHTML(o){
  if(!o)return '';
  var code=o.order_code||o.number||'', st=ordState(o);
  var url='https://silab3d.com/pedidos/?code='+encodeURIComponent(code);
  var pub=PF_LOCAL?'<span class="od-trk-note">Sin sesión: el seguimiento no se publica hasta que entres con tu cuenta.</span>'
    :'<a class="od-trk-link" href="'+escA(url)+'" target="_blank" rel="noopener">Ver como cliente ↗</a>';
  if(st==='Activo')
    return '<div class="od-trk"><div class="od-trk-h"><span class="od-trk-t">Seguimiento para el cliente</span><span class="od-trk-code">'+esc(code)+'</span></div>'
      +_pfTrackSelect(o,'modal')
      +'<div class="od-trk-f"><span class="od-trk-note">'+(pfTrackDelivered(o)?(_pfPaid(o)?'Entregado y pagado.':'Entregado: pasará a Finalizado cuando esté pagado.'):'La última etapa equivale a «entregado»: con el pedido pagado, pasa a Finalizado.')+'</span>'+pub+'</div></div>';
  if(st==='Finalizado')return '<div class="od-trk od-trk--off"><span class="od-trk-note">Pedido finalizado: el cliente ve su seguimiento completado.</span>'+(PF_LOCAL?'':'<a class="od-trk-link" href="'+escA(url)+'" target="_blank" rel="noopener">Ver como cliente ↗</a>')+'</div>';
  if(st==='Pendiente')return '<div class="od-trk od-trk--off"><span class="od-trk-note">El desplegable de seguimiento aparece cuando el pedido pasa a Activo.</span></div>';
  return '';
}

/* Cambio de etapa desde el desplegable (fila o ventana del pedido). */
function pfSetTrack(id,val,ctx){
  var o=getOrder(id); if(!o||!val)return;
  if(o.seguimiento===val)return;
  o.seguimiento=val; o.seguimiento_at=Date.now();
  var antes=ordState(o);
  pfAutoFinish(o);
  save(); updateOrdBadge();
  trackerLink(o);
  if(antes===ordState(o))toast3('Seguimiento: '+val+(PF_LOCAL?' (sin publicar: no hay sesión)':' · visible para el cliente'),'#4D9FFF');   /* si ha pasado a Finalizado, ya avisa pfAutoFinish */
  if(ED()&&EDIT.id===id)reopenOrder(id); else if(view==='ord')renderOrders(); else if(view==='dash')renderDash();
}
/* Al pasar a Activo, el seguimiento empieza en la primera opción. */
function pfTrackOnState(o){
  if(!o)return;
  if(ordState(o)==='Activo'&&!o.seguimiento){ o.seguimiento=pfTrackOpts()[0]; o.seguimiento_at=Date.now(); }
}
/* Regla «entregado y pagado → Finalizado» (se llama desde autoArchive: al cobrar, al cambiar el precio o la etapa). */
function pfAutoFinish(o){
  if(!o||o.archived||ordState(o)!=='Activo')return false;
  if(!(pfTrackDelivered(o)&&_pfPaid(o)))return false;
  o.estado='Finalizado'; o.status_updated_at=Date.now(); o.notif_snooze_until=0;
  try{ cajonSync(o); }catch(e){}
  setTimeout(function(){ try{ trackerLink(o); }catch(e){} },0);
  try{ toast3('Entregado y pagado: pedido #'+(o.number||'')+' finalizado','#34D399'); }catch(e){}
  return true;
}

/* ── Publicación en orders/{código} ───────────────────────────────────────── */
function pfCanPublish(){
  if(PF_LOCAL)return false;
  var DC=window.DPCloud; if(!(DC&&DC.updateOrder&&DC.createOrder&&DC.getOrderByCode&&DC.currentUser))return false;
  var u=null; try{ u=DC.currentUser(); }catch(e){}
  return !!(u&&!u.isAnonymous);   /* las fichas llevan owner = cuenta real (las reglas de Firestore lo exigen) */
}
function _pfCode(o){ return o&&(o.order_code||o.number)||''; }
/* Como mucho PF_PUB_MAX publicaciones a la vez (la primera sesión puede tener que limpiar muchas fichas antiguas). */
var PF_PUB_MAX=4, _pfPubN=0, _pfPubW=[];
function _pfSlot(fn){ return new Promise(function(res,rej){
  function run(){ _pfPubN++; Promise.resolve().then(fn).then(res,rej).then(function(){ _pfPubN--; var nx=_pfPubW.shift(); if(nx)nx(); }); }
  if(_pfPubN<PF_PUB_MAX)run(); else _pfPubW.push(run); }); }
function _pfEnqueue(code,fn){ var g=function(){ return _pfSlot(fn); }; var p=(_pfPubQ[code]||Promise.resolve()).then(g,g); _pfPubQ[code]=p.catch(function(){}); return p; }
/* Campos del documento público (sin email). */
function _pfDocFields(o){
  var st=trackerStateOf(o);
  var f={ calc_status:st, calc_synced_at:Date.now(), calc_src:'3dtracker', calc_app:'printflow', archived:!!o.archived,
          customer_email:'', seguimiento:(st==='activo'?(o.seguimiento||''):(st==='finalizado'?'completado':'')) };
  if(st==='activo'&&!o.tracker_activated_at){ o.tracker_activated_at=Date.now(); f.activated_at=new Date().toISOString(); }
  if(o.archived)f.archived_at=(o.archived_at||Date.now());
  return f;
}
/* Crea la ficha si no existe y la pone al día; con steps=true también las etapas. */
function _pfPublish(o,steps){
  var code=_pfCode(o); if(!code||!pfCanPublish())return Promise.resolve(false);
  var DC=window.DPCloud;
  return _pfEnqueue(code,function(){
    return Promise.resolve(DC.getOrderByCode(code)).then(function(ex){
      var mk=ex?Promise.resolve():DC.createOrder({order_code:code,customer_name:o.cliente||'',customer_email:'',description:o.descripcion||''});
      return Promise.resolve(mk).then(function(){
        return DC.updateOrder(code,_pfDocFields(o));
      }).then(function(){
        if(!o.tracked){ o.tracked=true; save(); }
        return steps?_pfSyncSteps(o,code,(ex&&ex.order_steps)||[]):true;
      });
    });
  }).then(function(){ return true; },function(e){ console.warn('[PrintFlow] no se pudo publicar el seguimiento de '+code+':',e&&(e.message||e)); return false; });
}
/* Etapas públicas = opciones del desplegable, completadas hasta la elegida (todas si está Finalizado).
   Pendientes y rechazados no tocan las etapas; un activo sin etapa elegida tampoco (conserva las que tuviera). */
function _pfSyncSteps(o,code,cur){
  var st=ordState(o), ops=pfTrackOpts(), idx=pfTrackIdx(o), DC=window.DPCloud;
  if(st==='Finalizado')idx=ops.length-1;
  else if(st!=='Activo'||idx<0)return Promise.resolve(true);
  var want=ops.map(function(n,i){ return {step_name:n,order_index:i,status:(i<=idx?'done':'pending')}; });
  function sorted(a){ return (a||[]).slice().sort(function(x,y){ return (num(x.order_index)-num(y.order_index))||String(x.id).localeCompare(String(y.id)); }); }
  var have=sorted(cur), adds=[];
  for(var i=have.length;i<want.length;i++)adds.push(DC.addStep(code,{step_name:want[i].step_name,order_index:i}));
  return Promise.all(adds).then(function(){ return adds.length?DC.getOrderByCode(code):null; }).then(function(ex){
    if(ex)have=sorted(ex.order_steps);
    var ops2=[];
    have.forEach(function(s,i){
      if(i>=want.length){ ops2.push(DC.deleteStep(code,s.id)); return; }
      var w=want[i];
      if(s.step_name!==w.step_name||num(s.order_index)!==w.order_index||s.status!==w.status)ops2.push(DC.updateStep(code,s.id,w));
    });
    return Promise.all(ops2);
  });
}

/* Nombres heredados de 3DCalc ─────────────────────────────────────────────── */
/* Tras cambiar el estado o la etapa: ficha + etapas. */
function trackerLink(o){ try{ if(o)_pfPublish(o,true); }catch(e){} }
/* Al guardar, duplicar o importar un pedido: crea su ficha pública (devuelve una promesa, como antes). */
function trackerEnsure(o){ if(!_pfCode(o))return Promise.reject(new Error('sin código')); if(!pfCanPublish())return Promise.reject(new Error('sin sesión')); return _pfPublish(o,true); }
/* Solo la categoría (sin etapas). */
function syncTracker(o){ try{ if(o)_pfPublish(o,false); }catch(e){} }
/* Reparación con la escucha de orders/: PrintFlow manda. Crea las fichas que falten y corrige la categoría,
   el archivado o un email que se hubiera quedado en un documento antiguo. No adopta cambios hechos fuera. */
function trackerPull(docs){
  try{
    if(!loaded||!Array.isArray(docs)||!Array.isArray(S.orders)||!pfCanPublish())return;
    var by={}; docs.forEach(function(d){ if(d&&d.id)by[d.id]=d; });
    S.orders.forEach(function(o){
      if(!o)return; var code=_pfCode(o); if(!code)return;
      var d=by[code];
      if(o.number_prev){ if(by[o.number_prev]){ try{ window.DPCloud.deleteOrder(o.number_prev).then(function(){ delete o.number_prev; save(); },function(){}); }catch(e){} } else if(!_trkMk['prev:'+o.number_prev]){ delete o.number_prev; save(); } }  /* pedido web renumerado a su localizador: se retira la ficha pública con el código antiguo */
      if(!d){ if(!o.tracker_purged_at&&!_trkMk[code]){ _trkMk[code]=1; _pfPublish(o,true); } return; }
      if(d.calc_status!==trackerStateOf(o)||!!d.archived!==!!o.archived||(d.customer_email&&String(d.customer_email).length)||(ordState(o)==='Activo'&&o.seguimiento&&d.seguimiento!==o.seguimiento))
        _pfPublish(o,ordState(o)==='Activo'&&!!o.seguimiento);   /* las etapas, solo de los activos con etapa elegida */
    });
  }catch(e){}
}
