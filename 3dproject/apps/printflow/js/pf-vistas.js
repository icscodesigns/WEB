/* =============================================================================
   PrintFlow · Armazón y vistas nuevas
   -----------------------------------------------------------------------------
   · Pestañas (nav.pf-tabs > button.pf-tab[data-v]) y título de la vista.
   · Pestaña Facturación: contenedor que monta window.PFFacturacion (js/pf-facturacion.js).
   · Pedidos → «Facturar»: el mismo paquete que 3DCalc dejaba para 3DBilling
     ({docType, client, lines}) va a PFFacturacion.importLines y se abre la pestaña.
   · Dashboard: paneles nuevos (tareas de hoy desde el Calendario, solicitudes web y
     timeline de los pedidos pendientes y activos). Nada de facturación en el Dashboard.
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
  if(!(window.PFFacturacion&&typeof window.PFFacturacion.importLines==='function')){ toast3('La facturación no está disponible ahora','#FF6B8A'); if(view==='ord')renderOrders(); return; }
  go('fac');   /* primero se monta la pestaña (con su api) y después se añaden las líneas */
  try{ window.PFFacturacion.importLines(payload,pfFacApi); }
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
/* Filas como las de «Actividad reciente» (.ri) y barras como las de 3DCalc (.hbars .hb): mismas clases ya estilizadas. */
var _PF_RI_IC='<div class="ic"><svg width="16" height="16" viewBox="0 0 22 22" fill="none"><path d="M6 2h8l3 3v15H6z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg></div>';
function _pfRi(o,sub,right,badge){
  return '<div class="ri pf-dash-it" role="button" tabindex="0" onclick="openOrder(\''+o.id+'\')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();openOrder(\''+o.id+'\');}" style="cursor:pointer">'+_PF_RI_IC
    +'<div style="flex:1;min-width:0"><div class="who">'+esc(o.cliente||'—')+' <span style="color:var(--t3);font-weight:400;font-size:11.5px">#'+esc(o.number||'')+'</span></div><div class="desc">'+sub+'</div></div>'
    +'<div style="text-align:right">'+right+(badge||'')+'</div></div>'; }
function _pfStat(l,v,s){ return '<div class="dstat"><span class="dstat-l">'+l+'</span><span class="dstat-v">'+v+'</span><span class="dstat-s">'+s+'</span></div>'; }
function _pfDashWeb(){
  var all=pfWebOrders().slice().sort(function(a,b){ return (toTs(b.web_creado||b.created_at)||0)-(toTs(a.web_creado||a.created_at)||0); });
  var nuevas=all.filter(function(o){ return o.web_nuevo; }).length, rev=all.filter(function(o){ return o.web_revisar&&ordLive(o); }).length;
  var ws=_pfWebStatus();
  var list=all.slice(0,4).map(function(o){
    var tag=o.web_nuevo?'<span class="stbadge" style="color:#4D9FFF">Nueva</span>':(o.web_revisar&&ordLive(o)?'<span class="stbadge" style="color:#F4B740">Revisar</span>':'<span class="stbadge" style="color:'+estColor(o.estado)+'">'+esc(ordState(o))+'</span>');
    return _pfRi(o,'Web #'+esc(o.web_localizador)+' · '+esc(o.descripcion||'sin descripción'),'<div style="font-weight:700;font-size:13px">'+eur(o.precio_final)+'</div>',tag); }).join('');
  return '<section class="pf-card pf-dash-web" aria-label="Solicitudes web"><div class="pf-card-h">Solicitudes web</div>'
    +'<div class="dpan-g pf-dash-kpis">'+_pfStat('Nuevas',nuevas,'sin abrir')+_pfStat('Por revisar',rev,'precio o datos a revisar')+_pfStat('Recibidas',all.length,'en total')+'</div>'
    +'<div class="pf-dash-list dash-recent">'+(list||'<div class="empty">Aún no ha llegado ninguna solicitud de la web.</div>')+'</div>'
    +'<div class="note pf-dash-foot pf-dash-foot--'+ws[0]+'"><span class="pf-dash-dot" aria-hidden="true"></span>'+esc(ws[1])+'</div></section>';
}
/* Fecha de entrega según el calendario (la misma que muestra Pedidos): «23/12/2026» o, con tarifa por elegir, «23/12 · ⚡21/12». */
function _pfDueInfo(o){ var d=null; try{ d=ordDelivDks(o); }catch(e){} if(!d||!d.std)return null;
  var hoy=todayISO(), t=(d.std===hoy)?'hoy':_fmtDMY(d.std);
  if(d.urg)t=(d.std===hoy?'hoy':_fmtDMY(d.std).slice(0,5))+' · ⚡'+(d.urg===hoy?'hoy':_fmtDMY(d.urg).slice(0,5));
  return {dk:d.std,txt:t,late:d.std<hoy,today:d.std===hoy}; }
function _pfKeyOpen(id){ return ' tabindex="0" onclick="openOrder(\''+id+'\')" onkeydown="if(event.target===this&&(event.key===\'Enter\'||event.key===\' \')){event.preventDefault();openOrder(\''+id+'\');}"'; }

/* ── Tareas de hoy (desde el Calendario) ──────────────────────────────────────
   Lo mismo que la celda de HOY del Calendario: fases de diseño, testado e impresión
   programadas hoy y las entregas al cliente de hoy, con la fecha de entrega de cada
   pedido. Si hoy no hay nada, se muestra el próximo día con tareas. */
var PF_TODAY_MAX=6;
function pfCalTaskMap(){
  var map={}, sched={}; try{ sched=scheduleOrders(); _ordSc=sched; }catch(e){ _ordSc=null; return map; }   /* _ordSc: la misma programación sirve a ordDelivDks */
  function add(k,o){ var a=(map[k]=map[k]||{}); return a[o.id]=a[o.id]||{o:o,ph:[],deliv:false,last:false}; }
  (S.orders||[]).forEach(function(o){ var sc=sched[o.id]; if(!sc||ordState(o)==='Finalizado')return;
    (sc.design||[]).forEach(function(k){ var it=add(k,o); if(it.ph.indexOf('d')<0)it.ph.push('d'); });
    (sc.test||[]).forEach(function(k){ var it=add(k,o); if(it.ph.indexOf('t')<0)it.ph.push('t'); });
    (sc.print||[]).forEach(function(k){ var it=add(k,o); if(it.ph.indexOf('i')<0)it.ph.push('i'); });
    var u=_ultimoDiaImpresion(sc); if(u){ var uk=_dk(u); if(map[uk]&&map[uk][o.id])map[uk][o.id].last=true; var e=_entregaDesdeFin(u); if(e)add(_dk(e),o).deliv=true; }
  });
  return map;
}
function _pfDayItems(map,dk){ var m=map[dk]||{}, out=Object.keys(m).map(function(k){ return m[k]; });
  return out.sort(function(a,b){ return (b.deliv-a.deliv)||((b.o.urgencia_nivel==='Urgente')-(a.o.urgencia_nivel==='Urgente'))||String(a.o.cliente||'').localeCompare(String(b.o.cliente||''),'es'); }); }
function _pfTodayIt(it,dk){ var o=it.o, hoy=todayISO(), due=_pfDueInfo(o), st=ordState(o);
  var fases=it.ph.map(function(p){ return PH_LBL[p]+(p==='i'&&it.last?' (última)':''); });
  if(it.deliv)fases.unshift(dk===hoy?'Entrega al cliente hoy':'Entrega al cliente');
  var dueH=due?('<span class="pf-today-due'+(due.late?' is-late':'')+(due.today?' is-today':'')+'" title="Fecha de entrega según el calendario">Entrega '+esc(due.txt)+'</span>'):'';
  return '<li class="pf-today-it" role="button" style="--oc:'+orderColor(o)+'"'+_pfKeyOpen(o.id)+' aria-label="'+escA((o.cliente||'Pedido')+' · '+fases.join(', ')+(due?' · entrega '+due.txt:''))+'">'
    +'<span class="pf-today-t">'+esc(o.cliente||o.number||'Pedido')+(o.urgencia_nivel==='Urgente'?' <span title="Urgente">⚡</span>':'')+'</span>'
    +'<span class="pf-today-d">'+esc(fases.join(' · '))+' · <span title="'+escA(o.descripcion||'')+'">#'+esc(o.number||'')+(o.descripcion?(' '+esc(o.descripcion)):'')+'</span></span>'
    +dueH+_pfChip(st)+'</li>'; }
function _pfNextDay(map,dk){ return Object.keys(map).filter(function(k){ return k>dk&&Object.keys(map[k]).length; }).sort()[0]||''; }
function _pfDayLbl(dk){ var t=_fmtFin(_fromDk(dk)); return t.charAt(0).toUpperCase()+t.slice(1); }
function pfDashOpenDay(dk){ go('cal'); try{ var d=_fromDk(dk); calMonth={y:d.getFullYear(),m:d.getMonth()}; renderCalendar(); calDayInfo(dk); }catch(e){} }
function _pfDashToday(){
  var hoy=todayISO(), map=pfCalTaskMap(), items=_pfDayItems(map,hoy), d=_fromDk(hoy);
  var cond=(_isSun(d)?['<span class="cd-tag cd-dom">Domingo · solo urgentes</span>']:[]).concat(_daySpecial(hoy).map(function(t){ return '<span class="cd-tag cd-'+t+'">'+esc(CDLBL[t]||t)+'</span>'; }));
  var body, dkFoot=hoy, more=0;
  if(items.length){
    more=Math.max(0,items.length-PF_TODAY_MAX);
    body='<ul class="pf-today" aria-label="Tareas de hoy">'+items.slice(0,PF_TODAY_MAX).map(function(it){ return _pfTodayIt(it,hoy); }).join('')+'</ul>';
    /* Con pocas tareas hoy, el hueco se aprovecha con el siguiente día con tareas (sin espacio muerto). */
    var room=Math.floor(PF_TODAY_MAX/2)-items.length+1, nx=_pfNextDay(map,hoy);
    if(room>0&&nx){ var nl=_pfDayItems(map,nx).slice(0,room);
      body+='<p class="pf-sub pf-today-nexth">Siguiente: '+esc(_pfDayLbl(nx))+'</p><ul class="pf-today pf-today--next" aria-label="Tareas del '+escA(_pfDayLbl(nx))+'">'+nl.map(function(it){ return _pfTodayIt(it,nx); }).join('')+'</ul>'; }
  } else {
    var next=_pfNextDay(map,hoy);
    if(next){ var ni=_pfDayItems(map,next); dkFoot=next; more=Math.max(0,ni.length-PF_TODAY_MAX);
      body='<div class="empty pf-today-empty">Hoy no hay nada programado en el calendario. Próximo día con tareas: <b>'+esc(_pfDayLbl(next))+'</b>.</div>'
        +'<ul class="pf-today pf-today--next" aria-label="Tareas del '+escA(_pfDayLbl(next))+'">'+ni.slice(0,PF_TODAY_MAX).map(function(it){ return _pfTodayIt(it,next); }).join('')+'</ul>';
    } else body='<div class="empty pf-today-empty">No hay nada programado en el calendario. Activa un pedido con «Tiempo de producción» para planificar su diseño, testado e impresión.</div>';
  }
  return '<section class="pf-card pf-dash-today" aria-label="Tareas de hoy"><div class="pf-card-h">Tareas de hoy'+(items.length?(' <span class="pf-badge">'+items.length+'</span>'):'')+'</div>'
    +'<p class="pf-sub">'+esc(_pfDayLbl(hoy))+(cond.length?(' '+cond.join(' ')):'')+'</p>'+body
    +'<div class="pf-dash-foot"><button type="button" class="btn ghost pf-btn pf-btn--ghost" onclick="pfDashOpenDay(\''+dkFoot+'\')">'+(more?('Ver '+more+' más en el calendario'):(dkFoot===hoy?'Ver el día en el calendario':'Ver ese día en el calendario'))+'</button></div></section>';
}

/* ── Pedidos activos: timeline del paso actual ────────────────────────────────
   Activos: etapas del desplegable de seguimiento (Configuración › Pedidos y seguimiento),
   con su fecha de entrega si la tienen. Pendientes: su punto en el proceso previo a la
   aceptación. Sustituye a «Próximas entregas» y «Seguimiento de los activos». */
var PF_PRE_STEPS=['Solicitud','Revisión','Presupuesto','Aceptación'], PF_TL_MAX=6, pfTlAll=false;
function _pfPreIdx(o){ return o.web_nuevo?0:(o.web_revisar?1:2); }
function _pfTlRow(o){
  var st=ordState(o), act=(st==='Activo'), steps=act?pfTrackOpts():PF_PRE_STEPS, cur=act?pfTrackIdx(o):_pfPreIdx(o);
  var lis=steps.map(function(x,i){ var c=(i<cur)?' is-done':(i===cur?' is-current':'');
    return '<li class="pf-tl-step'+c+'"'+(i===cur?' aria-current="step"':'')+' title="'+escA((i+1)+'. '+x)+'"><span class="pf-tl-lbl">'+esc(x)+'</span></li>'; }).join('');
  var now=(cur>=0)?(steps[cur]+' ('+(cur+1)+' de '+steps.length+')'):'sin etapa elegida';
  var due=act?_pfDueInfo(o):null;
  var dueH=due?('<span class="pf-tl-due'+(due.late?' is-late':'')+(due.today?' is-today':'')+'" title="Fecha de entrega según el calendario">Entrega '+esc(due.txt)+(due.late?' · con retraso':'')+'</span>'):'';
  return '<div class="pf-tl-row" role="listitem" data-st="'+(act?'activo':'pendiente')+'"'+(cur<0?' data-nostep="1"':'')+' style="--oc:'+orderColor(o)+'" onclick="openOrder(\''+o.id+'\')">'
    +'<div class="pf-tl-head"><button type="button" class="pf-tl-code" onclick="event.stopPropagation();openOrder(\''+o.id+'\')" title="Abrir el pedido">'+esc(o.order_code||o.number||'—')+'</button>'
    +'<span class="pf-tl-cli" title="'+escA((o.cliente||'')+(o.descripcion?(' · '+o.descripcion):''))+'">'+esc(o.cliente||'—')+(o.descripcion?(' · '+esc(o.descripcion)):'')+'</span>'
    +_pfChip(st)+dueH+'</div>'
    +'<ol class="pf-tl-steps" aria-label="'+escA('Paso actual: '+now)+'">'+lis+'</ol></div>';
}
function pfTlToggle(){ pfTlAll=!pfTlAll; if(view==='dash')renderDash(); }
function _pfDashTl(){
  var live=(S.orders||[]).filter(function(o){ return o&&!o.archived&&(ordState(o)==='Activo'||ordState(o)==='Pendiente'); });
  var act=live.filter(function(o){ return ordState(o)==='Activo'; }), pen=live.filter(function(o){ return ordState(o)==='Pendiente'; });
  var dk={}; act.forEach(function(o){ var d=_pfDueInfo(o); dk[o.id]=d?d.dk:'9999'; });
  act.sort(function(a,b){ return String(dk[a.id]).localeCompare(String(dk[b.id]))||((toTs(a.created_at)||0)-(toTs(b.created_at)||0)); });
  pen.sort(function(a,b){ return (_pfPreIdx(a)-_pfPreIdx(b))||((toTs(b.created_at)||0)-(toTs(a.created_at)||0)); });
  var all=act.concat(pen), shown=pfTlAll?all:all.slice(0,PF_TL_MAX);
  var foot='<div class="pf-dash-foot">'+(all.length>PF_TL_MAX?('<button type="button" class="btn ghost pf-btn pf-btn--ghost" onclick="pfTlToggle()" aria-expanded="'+(pfTlAll?'true':'false')+'">'+(pfTlAll?'Ver menos':('Ver todos ('+all.length+')'))+'</button>'):'')
    +'<button type="button" class="btn ghost pf-btn pf-btn--ghost" onclick="go(\'ord\')">Ir a Pedidos</button></div>';
  return '<section class="pf-card pf-dash-tl" aria-label="Pedidos activos"><div class="pf-card-h">Pedidos activos <span class="pf-badge">'+all.length+'</span></div>'
    +'<p class="pf-sub">'+act.length+(act.length===1?' activo':' activos')+' · '+pen.length+(pen.length===1?' pendiente':' pendientes')+' · paso actual de cada pedido</p>'
    +(shown.length?('<div class="pf-tl" role="list">'+shown.map(_pfTlRow).join('')+'</div>'):'<div class="empty">No hay pedidos pendientes ni activos.</div>')
    +foot+'</section>';
}
function pfDashExtraHTML(){
  return (PF_LOCAL?'<div class="od-warn pf-local-note">Estás usando PrintFlow <b>sin sesión</b>: los datos se guardan solo en este navegador y no se publican seguimientos ni se reciben solicitudes web.</div>':'')
    +'<div class="pf-grid pf-dash-new">'+_pfDashToday()+_pfDashWeb()+'</div>'
    +'<div class="pf-grid pf-dash-tlg">'+_pfDashTl()+'</div>';
}
