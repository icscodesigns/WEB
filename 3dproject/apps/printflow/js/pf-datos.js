/* =============================================================================
   PrintFlow · Datos
   -----------------------------------------------------------------------------
   · Estado propio: appState 'printflow_app' en la nube (users/{uid}/appState) y, sin
     sesión, la copia local 'dp3_printflow_app'. NUNCA se usa la clave 'printflow'
     (es de la app «Facturación», la antigua PrintFlow de proyectos y tareas).
   · Clonado inicial: la primera vez que se abre con sesión (no hay 'printflow_app'),
     se copia el estado de 3DCalc ('3dcalc' / dp3_3dcalc) y el de 3DBilling
     ('billing' / dp3_billing → S.billing). Después las apps son independientes.
   · «Volver a importar desde 3DCalc y 3DBilling» (Configuración › General y datos).
   · Modo local (sin sesión de Firebase): guardado en localStorage y Configuración
     confirmable sin contraseña (no hay cuenta con la que comprobarla).
   Se carga después del script principal de printflow.html y antes del arranque.
   ========================================================================== */
var PF_LOCAL=false;
var PF_TRACK_DEF=['Aceptado','En producción','Post-procesado','Listo para entregar','Entregado'];

/* Campos propios de PrintFlow que pueden faltar en un estado clonado o antiguo. */
function pfNormalize(st){
  if(!st||typeof st!=='object')return st;
  if(!st.billing||typeof st.billing!=='object'||Array.isArray(st.billing))st.billing={};
  var sg=st.seguimiento;
  if(!sg||typeof sg!=='object')sg=st.seguimiento={};
  var ops=Array.isArray(sg.opciones)?sg.opciones.map(function(x){ return String(x==null?'':x).trim(); }).filter(Boolean):[];
  sg.opciones=ops.length?ops:PF_TRACK_DEF.slice();
  (st.orders||[]).forEach(function(o){ if(o&&typeof o==='object'&&o.seguimiento==null)o.seguimiento=''; });
  return st;
}
/* migNames se llama cada vez que se sustituye el estado (nube, confirmación de Configuración…):
   se normalizan también los campos de PrintFlow. */
var _pfMigNames0=migNames;
migNames=function(st){ _pfMigNames0(st); pfNormalize(st); migWebCodes(st); };
pfNormalize(S);

/* Guardado: con sesión, en la nube como 3DCalc (appState 'printflow_app'); en modo local, en el navegador. */
var _pfCloudPush0=cloudPush;
cloudPush=function(){
  if(_cfgDirty){ _saveHeld=true; return; }
  if(PF_LOCAL){
    try{ localStorage.setItem(SK,JSON.stringify(S)); localStorage.setItem(SK+'_ts',String(Date.now())); return Promise.resolve(true); }
    catch(e){ console.warn('[PrintFlow] no se pudo guardar en el navegador:',e&&(e.message||e)); try{ toast3('No se pudo guardar en este navegador (¿sin espacio?)','#FF6B8A'); }catch(x){} return Promise.resolve(false); }
  }
  return _pfCloudPush0();
};

/* ── Documentos de Facturación: unir sin perder ───────────────────────────────
   Añade a «dst» los documentos de «src» que no tenga (por id) y respeta los borrados
   (billing.deleted). Devuelve cuántos ha añadido. Nunca quita un documento no borrado. */
function pfMergeDocs(dst,src){
  if(!dst||!src||typeof src!=='object') return 0;
  var del=Object.assign({},src.deleted||{},dst.deleted||{});
  if(!Array.isArray(dst.receipts))dst.receipts=[]; if(!Array.isArray(dst.presets))dst.presets=[];
  dst.receipts=dst.receipts.filter(function(r){ return r&&!del[r.id]; });
  var have={}, n=0; dst.receipts.forEach(function(r){ have[r.id]=1; });
  (Array.isArray(src.receipts)?src.receipts:[]).forEach(function(r){ if(r&&r.id&&!have[r.id]&&!del[r.id]){ dst.receipts.push(_pfCopy(r)); have[r.id]=1; n++; } });
  (Array.isArray(src.presets)?src.presets:[]).forEach(function(p){ if(p&&!dst.presets.some(function(x){ return x.id===p.id; })&&(src.receipts||[]).some(function(r){ return r&&r.presetId===p.id; })) dst.presets.push(_pfCopy(p)); });
  if(Object.keys(del).length)dst.deleted=del;
  if(n)dst.receipts.sort(function(a,b){ return (b.created||0)-(a.created||0); });
  return n;
}
window.pfMergeDocs=pfMergeDocs;

/* ── Clonado desde 3DCalc y 3DBilling ─────────────────────────────────────── */
function _pfLS(k){ try{ var v=JSON.parse(localStorage.getItem(k)); return (v&&typeof v==='object')?v:null; }catch(e){ return null; } }
function _pfCopy(v){ return JSON.parse(JSON.stringify(v)); }
/* Estado de PrintFlow a partir del de 3DCalc (copia profunda; lo que falte, con los valores por defecto). */
function pfStateFromCalc(calc){
  var d=defData(); if(!calc||typeof calc!=='object')return d;
  var st=_pfCopy(calc);
  Object.keys(d).forEach(function(k){ if(st[k]===undefined)st[k]=d[k]; });
  if(!st.global_config||typeof st.global_config!=='object')st.global_config=d.global_config;
  if(!st.calc_state||typeof st.calc_state!=='object')st.calc_state=d.calc_state;
  return st;
}
/* mode 'cloud': lee appState '3dcalc' y 'billing' de la cuenta (si falla la lectura, NO se clona: se rechaza
   para no dejar un PrintFlow vacío guardado). mode 'local': solo lo que haya en este navegador. */
function pfCloneFromSources(mode){
  var DC=window.DPCloud, cloud=(mode==='cloud')&&DC&&DC.loadState&&DC.currentUser&&DC.currentUser();
  var pc=cloud?Promise.resolve(DC.loadState('3dcalc')):Promise.resolve(null);
  var pb=cloud?Promise.resolve(DC.loadState('billing')):Promise.resolve(null);
  return Promise.all([pc,pb]).then(function(r){
    var calc=r[0]||_pfLS('dp3_3dcalc'), bill=r[1]||_pfLS('dp3_billing');
    var st=pfStateFromCalc(calc);
    st.billing=bill?_pfCopy(bill):{};
    st.seguimiento={opciones:PF_TRACK_DEF.slice()};
    st.pf_origen={at:Date.now(),calc:!!calc,billing:!!bill,modo:mode,pedidos:(calc&&Array.isArray(calc.orders))?calc.orders.length:0};
    pfNormalize(st);
    return {state:st,info:{calc:!!calc,billing:!!bill,pedidos:st.pf_origen.pedidos}};
  });
}
/* Primer arranque con sesión: si el servidor confirma que no hay 'printflow_app', se clona. */
function pfFirstCloudState(){
  return Promise.resolve(window.DPCloud.loadState(PF_KEY)).then(function(data){
    if(data&&typeof data==='object')return {state:data,cloned:false};
    return pfCloneFromSources('cloud').then(function(r){ return {state:r.state,cloned:true,info:r.info}; });
  });
}
function pfCloneToast(info){ if(!info)return;
  var t=[]; if(info.calc)t.push('3DCalc ('+info.pedidos+' pedido'+(info.pedidos===1?'':'s')+')'); if(info.billing)t.push('3DBilling');
  toast3(t.length?('Datos importados de '+t.join(' y ')):'Sin datos previos de 3DCalc ni 3DBilling','#4D9FFF'); }

/* ── «Volver a importar desde 3DCalc y 3DBilling» ─────────────────────────── */
function pfReimportAsk(){
  if(_cfgDirty){ toast3('Primero confirma o descarta los cambios pendientes de Configuración','#F4B740'); return; }
  openModal('<div class="mtit">Volver a importar desde 3DCalc y 3DBilling</div>'
    +'<p class="pf-sub" style="line-height:1.6">Se <b>sustituirán</b> los datos de PrintFlow (pedidos, calculadora, calendario, catálogo, plantillas y configuración) por los que tengan ahora 3DCalc y 3DBilling. Esta acción no se puede deshacer.</p>'
    +'<p class="pf-sub" style="line-height:1.6">Se conservan: los documentos de Facturación (se añaden los de 3DBilling que falten), las opciones del desplegable de seguimiento, la etapa de seguimiento de los pedidos que sigan existiendo y las solicitudes web recibidas en PrintFlow que no estén en 3DCalc.</p>'
    +'<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:14px"><button type="button" class="btn ghost pf-btn pf-btn--ghost" onclick="closeModal()">Cancelar</button><button type="button" class="btn danger pf-btn" id="pfReimpOk" onclick="pfReimport()">Sí, importar y sobrescribir</button></div>'); }
function pfReimport(){
  var b=document.getElementById('pfReimpOk'); if(b){ b.disabled=true; b.textContent='Importando…'; }
  pfCloneFromSources(PF_LOCAL?'local':'cloud').then(function(r){
    var st=r.state, prev=S, seg={}, srcLocs={};
    (prev.orders||[]).forEach(function(o){ if(o&&o.seguimiento)seg[o.id]={v:o.seguimiento,at:o.seguimiento_at||0}; });
    if(prev.seguimiento&&Array.isArray(prev.seguimiento.opciones)&&prev.seguimiento.opciones.length)st.seguimiento=_pfCopy(prev.seguimiento);
    (st.orders||[]).forEach(function(o){ if(!o)return; var k=seg[o.id]; if(k){ o.seguimiento=k.v; o.seguimiento_at=k.at; } if(o.web_localizador)srcLocs[o.web_localizador]=1; });
    /* Las solicitudes web que solo recibió PrintFlow (ya marcadas como importadas en la web) no se pierden. */
    var keep=(prev.orders||[]).filter(function(o){ return o&&o.web_localizador&&!srcLocs[o.web_localizador]; });
    if(keep.length)st.orders=keep.map(_pfCopy).concat(st.orders||[]);
    st.pf_origen=Object.assign({},st.pf_origen||{},{reimportado:Date.now()});
    /* Los documentos hechos en PrintFlow no se sustituyen: se unen con los de 3DBilling. */
    var bill=(prev.billing&&typeof prev.billing==='object')?_pfCopy(prev.billing):{}; pfMergeDocs(bill,st.billing); st.billing=bill;
    S=st; migNames(S); rebuildTarifas(); applyBrand();
    clearTimeout(saveT); cloudPush(); closeModal(); render(); updateOrdBadge();
    toast3('Datos importados de nuevo'+(keep.length?(' · se conservan '+keep.length+' solicitud'+(keep.length===1?'':'es')+' web'):''),'#34D399');
  },function(e){
    console.warn('[PrintFlow] reimportación fallida:',e&&(e.message||e));
    if(b){ b.disabled=false; b.textContent='Sí, importar y sobrescribir'; }
    toast3('No se pudieron leer los datos de 3DCalc o 3DBilling. Inténtalo de nuevo.','#FF6B8A');
  });
}

/* ── Configuración sin sesión (modo local): se confirma sin contraseña ───────── */
var _pfCfgCanEdit0=cfgCanEdit;
cfgCanEdit=function(){ return PF_LOCAL||_pfCfgCanEdit0(); };
var _pfCfgAsk0=cfgAsk;
cfgAsk=function(next){
  if(!PF_LOCAL)return _pfCfgAsk0(next);
  _cfgNext=next||null;
  openModal('<div class="mtit">Confirmar cambios de configuración</div>'
    +'<p style="font-size:13px;color:var(--t2);line-height:1.6;margin:0 0 12px">Estás usando PrintFlow <b>sin sesión</b>: los cambios se guardan solo en este navegador. ¿Aplicarlos?</p>'
    +'<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:12px"><button class="btn ghost" onclick="cfgBack()">Volver a editar</button><button class="btn danger" onclick="cfgDiscard()">Descartar cambios</button><button class="btn" id="cfgOk" onclick="cfgConfirm()">Confirmar</button></div>');
  var m=document.getElementById('modal'); if(m)m.onclick=null;
};
var _pfCfgConfirm0=cfgConfirm;
cfgConfirm=function(){
  if(!PF_LOCAL)return _pfCfgConfirm0();
  _cfgMergeHeld(); _cfgDirty=false; _cfgSnap=null; _cfgHeldRemote=null; _saveHeld=false; save(); toast3('Configuración guardada','#34D399'); _cfgProceed();
};
