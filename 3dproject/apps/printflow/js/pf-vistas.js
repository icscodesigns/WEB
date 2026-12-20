/* =============================================================================
   PrintFlow · Armazón y vistas nuevas
   -----------------------------------------------------------------------------
   · Pestañas (nav.pf-tabs > button.pf-tab[data-v]) y título de la vista.
   · Pestaña Facturación: contenedor que monta window.PFFacturacion (js/pf-facturacion.js).
   · Pedidos → «Facturar»: el mismo paquete que 3DCalc dejaba para 3DBilling
     ({docType, client, lines}) va a PFFacturacion.importLines y se abre la pestaña.
   · Dashboard: paneles nuevos (solicitudes web, próximas entregas, seguimiento de
     los activos). Nada de facturación en el Dashboard.
   ========================================================================== */
var PF_VIEWS={dash:'Dashboard',ord:'Pedidos',cal:'Calendario',calc:'Calculadora',fac:'Facturación',cat:'Catálogo',cfg:'Configuración'};
function pfTabOf(v){ return (v==='plantillas')?'cfg':v; }
function pfNavSync(){
  var tab=pfTabOf(view);
  [].forEach.call(document.querySelectorAll('#nav .pf-tab'),function(b){
    var on=(b.getAttribute('data-v')===tab); b.classList.toggle('is-active',on);
    if(on)b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current'); });
  var t=document.getElementById('vtitle'); if(t)t.textContent=PF_VIEWS[tab]||'';
  try{ document.title=(PF_VIEWS[tab]?PF_VIEWS[tab]+' · ':'')+'PrintFlow — SILAB3D'; }catch(e){}
  try{ var a=document.querySelector('#nav .pf-tab.is-active'); if(a&&a.scrollIntoView)a.scrollIntoView({block:'nearest',inline:'nearest'}); }catch(e){}
  try{ window.scrollTo(0,0); var m=document.querySelector('.pf-main'); if(m)m.scrollTop=0; }catch(e){}
}

/* ── Facturación ──────────────────────────────────────────────────────────── */
var pfFacApi={
  getBilling:function(){ if(!S.billing||typeof S.billing!=='object'||Array.isArray(S.billing))S.billing={}; return S.billing; },
  setBilling:function(obj){ S.billing=(obj&&typeof obj==='object'&&!Array.isArray(obj))?obj:{}; },
  save:function(){ save(); },
  toast:function(msg,color){ toast3(msg,color); },
  theme:function(){ return document.documentElement.getAttribute('data-theme')==='light'?'light':'dark'; }
};
function _pfFacMissing(el,txt){ el.innerHTML='<div class="pf-card"><div class="pf-card-h">Facturación no disponible</div><p class="pf-sub">'+esc(txt)+'</p></div>'; }
function renderFac(){
  var v=document.getElementById('view'); if(!v)return;
  v.innerHTML='<div class="pf-fac-host" id="pfFacHost"></div>';
  var el=document.getElementById('pfFacHost');
  if(!(window.PFFacturacion&&typeof window.PFFacturacion.mount==='function')){ _pfFacMissing(el,'No se ha podido cargar el módulo de facturación. Recarga la página (Ctrl+Shift+R).'); return; }
  try{ window.PFFacturacion.mount(el,pfFacApi); }
  catch(e){ console.error('[PrintFlow] Facturación:',e); _pfFacMissing(el,'Ha fallado la carga de la facturación: '+(e&&e.message||e)); }
}
/* Pedidos marcados → pestaña Facturación (antes: sessionStorage «dp3-billing-import» + abrir 3DBilling). */
function pfSendToFacturacion(payload,n){
  if(!(window.PFFacturacion&&typeof window.PFFacturacion.importLines==='function')){ toast3('La facturación no está disponible ahora','#FF6B8A'); renderOrders(); return; }
  go('fac');   /* primero se monta la pestaña (con su api) y después se añaden las líneas */
  try{ window.PFFacturacion.importLines(payload); }
  catch(e){ console.error('[PrintFlow] importLines:',e); toast3('No se pudieron llevar los pedidos a Facturación','#FF6B8A'); return; }
  toast3(n+(n===1?' pedido llevado':' pedidos llevados')+' a Facturación','#F4B740');
}

/* ── Dashboard: paneles nuevos ────────────────────────────────────────────── */
function pfWebOrders(){ return (S.orders||[]).filter(function(o){ return o&&o.web_localizador; }); }
function pfDashBadge(){ var b=document.getElementById('dashBadge'); if(!b)return;
  var n=pfWebOrders().filter(function(o){ return o.web_nuevo; }).length;
  b.textContent=n?String(n):''; b.hidden=!n; b.setAttribute('aria-label',n+(n===1?' solicitud web nueva':' solicitudes web nuevas')); }
function _pfWebStatus(){
  if(PF_LOCAL)return ['off','Sin sesión: las solicitudes de la web no se reciben en este navegador.'];
  if(_webUnsub)return ['on','Recibiendo solicitudes de la web en directo.'];
  var u=null; try{ u=_webUser(); }catch(e){}
  if(!u)return ['off','Para recibir solicitudes de la web hace falta la sesión de tu cuenta (no la de invitado).'];
  return ['wait','Conectando con las solicitudes de la web…'];
}
function _pfChip(st){ var k={Pendiente:'pendiente',Activo:'activo',Finalizado:'finalizado',Rechazado:'rechazado'}[st]||'pendiente'; return '<span class="pf-chip pf-chip--'+k+'">'+esc(st)+'</span>'; }
function _pfDashWeb(){
  var all=pfWebOrders().slice().sort(function(a,b){ return (toTs(b.web_creado||b.created_at)||0)-(toTs(a.web_creado||a.created_at)||0); });
  var nuevas=all.filter(function(o){ return o.web_nuevo; }).length, rev=all.filter(function(o){ return o.web_revisar&&ordLive(o); }).length;
  var ws=_pfWebStatus();
  var list=all.slice(0,4).map(function(o){
    return '<button type="button" class="pf-dash-it" onclick="openOrder(\''+o.id+'\')"><span class="pf-dash-it-m"><span class="pf-dash-it-t">'+esc(o.cliente||'Sin nombre')+(o.web_nuevo?' <span class="pf-chip pf-chip--activo">Nueva</span>':'')+(o.web_revisar&&ordLive(o)?' <span class="pf-chip pf-chip--pendiente">Revisar</span>':'')+'</span><span class="pf-dash-it-s">#'+esc(o.web_localizador)+' · '+esc(o.descripcion||'sin descripción')+'</span></span><span class="pf-dash-it-v">'+eur(o.precio_final)+'</span></button>'; }).join('');
  return '<section class="pf-card pf-dash-web" aria-label="Solicitudes web"><div class="pf-card-h">Solicitudes web</div>'
    +'<div class="pf-dash-kpis"><div class="pf-dash-kpi"><span class="pf-dash-kv">'+nuevas+'</span><span class="pf-dash-kl">nueva'+(nuevas===1?'':'s')+'</span></div><div class="pf-dash-kpi"><span class="pf-dash-kv">'+rev+'</span><span class="pf-dash-kl">por revisar</span></div><div class="pf-dash-kpi"><span class="pf-dash-kv">'+all.length+'</span><span class="pf-dash-kl">recibidas</span></div></div>'
    +'<div class="pf-dash-list">'+(list||'<div class="empty">Aún no ha llegado ninguna solicitud de la web.</div>')+'</div>'
    +'<div class="pf-dash-foot pf-dash-foot--'+ws[0]+'"><span class="pf-dash-dot" aria-hidden="true"></span>'+esc(ws[1])+'</div></section>';
}
function _pfDashDeliv(){
  var rows=[];
  try{ _ordSc=null; (S.orders||[]).forEach(function(o){ if(!o||ordState(o)!=='Activo')return; var d=ordDelivDks(o); if(d&&d.std)rows.push({o:o,dk:d.std,urg:d.urg}); }); }catch(e){}
  rows.sort(function(a,b){ return String(a.dk).localeCompare(String(b.dk)); });
  var hoy=todayISO();
  var list=rows.slice(0,5).map(function(r){ var o=r.o, late=r.dk<hoy;
    return '<button type="button" class="pf-dash-it" onclick="openOrder(\''+o.id+'\')"><span class="pf-dash-date'+(late?' is-late':'')+'">'+esc(_fmtDMY(r.dk).slice(0,5))+'</span><span class="pf-dash-it-m"><span class="pf-dash-it-t">'+esc(o.cliente||('Pedido #'+(o.number||'')))+'</span><span class="pf-dash-it-s">'+esc(o.descripcion||'')+'</span></span><span class="pf-dash-it-v">'+(o.seguimiento?esc(o.seguimiento):'<span class="pf-sub">sin etapa</span>')+'</span></button>'; }).join('');
  return '<section class="pf-card pf-dash-deliv" aria-label="Próximas entregas"><div class="pf-card-h">Próximas entregas</div>'
    +'<div class="pf-dash-list">'+(list||'<div class="empty">No hay pedidos activos con entrega programada en el calendario.</div>')+'</div>'
    +'<div class="pf-dash-foot"><button type="button" class="pf-btn pf-btn--ghost" onclick="go(\'cal\')">Abrir el calendario</button></div></section>';
}
function _pfDashTrack(){
  var ops=pfTrackOpts(), act=(S.orders||[]).filter(function(o){ return o&&ordLive(o)&&ordState(o)==='Activo'; });
  var cnt=ops.map(function(){ return 0; }), sin=0;
  act.forEach(function(o){ var i=pfTrackIdx(o); if(i>=0)cnt[i]++; else sin++; });
  var max=Math.max.apply(null,cnt.concat([sin,1]));
  var bars=ops.map(function(x,i){ return '<div class="pf-dash-bar"><span class="pf-dash-bl">'+(i+1)+'. '+esc(x)+'</span><span class="pf-dash-bt"><i style="width:'+Math.round(cnt[i]/max*100)+'%"></i></span><span class="pf-dash-bv">'+cnt[i]+'</span></div>'; }).join('')
    +(sin?'<div class="pf-dash-bar pf-dash-bar--sin"><span class="pf-dash-bl">Sin etapa elegida</span><span class="pf-dash-bt"><i style="width:'+Math.round(sin/max*100)+'%"></i></span><span class="pf-dash-bv">'+sin+'</span></div>':'');
  return '<section class="pf-card pf-dash-track" aria-label="Seguimiento de los pedidos activos"><div class="pf-card-h">Seguimiento de los activos <span class="pf-badge">'+act.length+'</span></div>'
    +'<div class="pf-dash-bars">'+bars+'</div>'
    +'<div class="pf-dash-foot"><button type="button" class="pf-btn pf-btn--ghost" onclick="go(\'ord\')">Ir a Pedidos</button></div></section>';
}
function pfDashExtraHTML(){
  return (PF_LOCAL?'<div class="od-warn pf-local-note">Estás usando PrintFlow <b>sin sesión</b>: los datos se guardan solo en este navegador y no se publican seguimientos ni se reciben solicitudes web.</div>':'')
    +'<div class="pf-grid pf-dash-new">'+_pfDashWeb()+_pfDashDeliv()+_pfDashTrack()+'</div>';
}
