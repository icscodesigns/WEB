/* =============================================================================
   PrintFlow · Armazón y vistas nuevas
   -----------------------------------------------------------------------------
   · Pestañas (nav.pf-tabs > button.pf-tab[data-v]) y título del documento (el de la vista es su .h1).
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
  try{ document.title=(PF_VIEWS[tab]?PF_VIEWS[tab]+' · ':'')+'PrintFlow — SILAB3D'; }catch(e){}
  pfTabReveal(); try{ pfInfoClose(); }catch(e){}
  try{ window.scrollTo(0,0); var m=document.querySelector('.pf-main'); if(m)m.scrollTop=0; }catch(e){}
}

/* Pestaña activa siempre entera a la vista cuando la barra se desplaza en horizontal (móvil):
   se centra en la barra (lejos del degradado de los bordes) sin mover la página, y se repite
   cuando terminan de asentarse el ancho de la pestaña activa y el ajuste (scroll-snap) de la barra. */
var _pfTabRT=0;
function _pfTabCenter(smooth){
  var n=document.getElementById('nav'), a=n&&n.querySelector('.pf-tab.is-active'); if(!a||n.scrollWidth<=n.clientWidth+1)return;
  var nr=n.getBoundingClientRect(), ar=a.getBoundingClientRect();
  var to=Math.max(0,Math.min(n.scrollWidth-n.clientWidth,Math.round(n.scrollLeft+(ar.left-nr.left)-(nr.width-ar.width)/2)));
  if(Math.abs(to-n.scrollLeft)<1)return;
  var red=false; try{ red=window.matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){}
  try{ n.scrollTo({left:to,behavior:(smooth&&!red)?'smooth':'auto'}); }catch(e){ n.scrollLeft=to; }
}
function pfTabReveal(){
  try{ _pfTabCenter(true); requestAnimationFrame(function(){ _pfTabCenter(true); });
    clearTimeout(_pfTabRT); _pfTabRT=setTimeout(function(){ _pfTabCenter(true); },360); }catch(e){}
}
window.addEventListener('resize',function(){ clearTimeout(_pfTabRT); _pfTabRT=setTimeout(function(){ _pfTabCenter(false); },150); });


/* ── Icono de información (.pf-info) ───────────────────────────────────────────
   Botón «i» con aria-label que abre un cuadro flotante con la explicación (se abre con clic, Intro o Espacio; con el ratón
   también al pasar por encima). El cuadro es UNO solo, colgado de <body> y con position:fixed: así ningún panel con
   desplazamiento o filtro lo recorta, y se coloca dentro de la pantalla (debajo o encima del botón, sin salirse por los lados;
   si no cabe entero, se desplaza por dentro). Se anima solo con opacity/transform. Esc o un clic fuera lo cierran y el foco
   vuelve al botón.  pfInfoHTML(titulo, htmlCuerpo, etiquetaAria [, textoPastilla]) devuelve el botón con su contenido. */
var _pfInfoBtn=null, _pfInfoId=0, _pfInfoHT=0;
function pfInfoHTML(title,body,label,pill){
  var id='pfi'+(++_pfInfoId), lb=escA(label||('Información: '+title));
  return '<span class="pf-info"><button type="button" class="pf-info-btn'+(pill?' pf-info-pill':'')+'" aria-label="'+lb+'" aria-haspopup="dialog" aria-expanded="false" aria-controls="pfInfoPop" data-pfi="'+id+'" onclick="pfInfoToggle(this)">'
    +(pill?('<span class="pf-info-dot" aria-hidden="true"></span><span class="pf-info-t">'+esc(pill)+'</span>'):'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 11v6"/><path d="M12 7h.01"/></svg>')
    +'</button><template class="pf-info-c"><div class="pf-info-h">'+title+'</div><div class="pf-info-b">'+body+'</div></template></span>';
}
function _pfInfoEl(){
  var e=document.getElementById('pfInfoPop');
  if(!e){ e=document.createElement('div'); e.id='pfInfoPop'; e.className='pf-info-pop'; e.setAttribute('role','dialog'); e.tabIndex=-1; document.body.appendChild(e); }
  return e;
}
function pfInfoPlace(){
  var b=_pfInfoBtn, e=document.getElementById('pfInfoPop'); if(!b||!e)return;
  if(!b.isConnected){ pfInfoClose(); return; }
  var vw=document.documentElement.clientWidth, vh=window.innerHeight, M=12, r=b.getBoundingClientRect();
  e.style.maxHeight=(vh-2*M)+'px';
  var w=e.offsetWidth, h=e.offsetHeight;
  var left=Math.max(M,Math.min(r.left+r.width/2-w/2,vw-M-w));
  var below=vh-M-r.bottom-8, above=r.top-M-8, top, org;
  if(h<=below){ top=r.bottom+8; org='top'; }
  else if(h<=above){ top=r.top-8-h; org='bottom'; }
  else { top=Math.max(M,Math.min(vh-M-h,r.bottom+8)); org=(below>=above)?'top':'bottom'; }
  e.style.left=Math.round(left)+'px'; e.style.top=Math.round(top)+'px';
  e.style.transformOrigin=(Math.round(r.left+r.width/2-left))+'px '+(org==='top'?'0':'100%');
}
function pfInfoToggle(btn,hover){
  if(_pfInfoBtn===btn){ if(!hover)pfInfoClose(true); return; }
  pfInfoClose();
  var t=btn.parentNode.querySelector('template.pf-info-c'); if(!t)return;
  var e=_pfInfoEl(); e.innerHTML=t.innerHTML; e.setAttribute('aria-label',btn.getAttribute('aria-label')||'Información');
  _pfInfoBtn=btn; btn.setAttribute('aria-expanded','true');
  e.classList.remove('is-open'); e.style.left='0px'; e.style.top='0px'; pfInfoPlace();
  requestAnimationFrame(function(){ if(_pfInfoBtn!==btn)return; pfInfoPlace(); e.classList.add('is-open'); if(!hover){ try{ e.focus({preventScroll:true}); }catch(x){} } });
}
function pfInfoClose(refocus){
  var b=_pfInfoBtn, e=document.getElementById('pfInfoPop'); _pfInfoBtn=null;
  if(e)e.classList.remove('is-open');
  if(b){ b.setAttribute('aria-expanded','false'); if(refocus&&b.isConnected){ try{ b.focus({preventScroll:true}); }catch(x){} } }
}
document.addEventListener('pointerdown',function(ev){ if(!_pfInfoBtn)return; var t=ev.target; if(t&&t.closest&&(t.closest('#pfInfoPop')||t.closest('.pf-info-btn')))return; pfInfoClose(); },true);
document.addEventListener('keydown',function(ev){ if(_pfInfoBtn&&ev.key==='Escape'){ ev.preventDefault(); pfInfoClose(true); } });
window.addEventListener('resize',function(){ if(_pfInfoBtn)pfInfoPlace(); });
window.addEventListener('scroll',function(){ if(_pfInfoBtn)pfInfoPlace(); },true);
/* Ratón: se abre al pasar por encima y se cierra al salir (salvo que se haya abierto con clic/teclado). */
document.addEventListener('mouseover',function(ev){ var b=ev.target&&ev.target.closest&&ev.target.closest('.pf-info-btn'); if(!b||_pfInfoBtn===b)return;
  try{ if(!window.matchMedia('(hover:hover) and (pointer:fine)').matches)return; }catch(x){ return; }
  clearTimeout(_pfInfoHT); pfInfoToggle(b,true); b._hov=true; });
document.addEventListener('mouseout',function(ev){ var b=ev.target&&ev.target.closest&&ev.target.closest('.pf-info-btn'); if(!b||!b._hov)return;
  var to=ev.relatedTarget; if(to&&to.closest&&(to.closest('#pfInfoPop')||to.closest('.pf-info-btn')))return;
  _pfInfoHT=setTimeout(function(){ if(_pfInfoBtn===b&&b._hov){ b._hov=false; pfInfoClose(); } },160); });
document.addEventListener('click',function(ev){ var b=ev.target&&ev.target.closest&&ev.target.closest('.pf-info-btn'); if(b)b._hov=false; },true);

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
function _pfBar(l,n,tot,col){ return '<div class="hb"><span class="name">'+esc(l)+'</span><span class="track"><i style="width:'+(n&&tot?Math.max(4,Math.round(n*100/tot)):0)+'%;background:'+col+'"></i></span><span class="val">'+n+'</span></div>'; }
function _pfStat(l,v,s){ return '<div class="dstat"><span class="dstat-l">'+l+'</span><span class="dstat-v">'+v+'</span><span class="dstat-s">'+s+'</span></div>'; }
/* Solicitudes web: KPI, la lista completa (con desplazamiento interno, más recientes arriba) y el
   resultado de todas las recibidas (pendientes, aceptadas, finalizadas, rechazadas) para que el panel
   siempre tenga contenido útil. Sin ninguna, explica cómo llegan y enlaza el diagrama. */
var PF_WEB_MAX=20;
function _pfDashWeb(){
  var all=pfWebOrders().slice().sort(function(a,b){ return (toTs(b.web_creado||b.created_at)||0)-(toTs(a.web_creado||a.created_at)||0); });
  var nuevas=all.filter(function(o){ return o.web_nuevo; }).length, rev=all.filter(function(o){ return o.web_revisar&&ordLive(o); }).length;
  var ws=_pfWebStatus(), body;
  if(all.length){
    var list=all.slice(0,PF_WEB_MAX).map(function(o){
      var tag=o.web_nuevo?'<span class="stbadge" style="color:#4D9FFF">Nueva</span>':(o.web_revisar&&ordLive(o)?'<span class="stbadge" style="color:#F4B740">Revisar</span>':'<span class="stbadge" style="color:'+estColor(o.estado)+'">'+esc(ordState(o))+'</span>');
      var ts=toTs(o.web_creado||o.created_at), f=ts?_fmtDMY(new Date(ts)):'';
      return _pfRi(o,'Web #'+esc(o.web_localizador)+(f?(' · '+esc(f)):'')+' · '+esc(o.descripcion||'sin descripción'),'<div style="font-weight:700;font-size:13px">'+eur(o.precio_final)+'</div>',tag); }).join('');
    var c={Pendiente:0,Activo:0,Finalizado:0,Rechazado:0}; all.forEach(function(o){ c[ordState(o)]=(c[ordState(o)]||0)+1; });
    var acc=c.Activo+c.Finalizado, dec=acc+c.Rechazado, pct=dec?Math.round(acc*100/dec):0;
    var bar=function(l,n,col){ return _pfBar(l,n,all.length,col); };
    body='<div class="pf-dash-list dash-recent" aria-label="Solicitudes recibidas">'+list+'</div>'
      +'<div class="pf-web-res"><p class="pf-sub pf-today-nexth">Resultado de las '+all.length+(all.length===1?' solicitud':' solicitudes')+(dec?(' · '+pct+' % aceptadas'):'')+'</p>'
      +'<div class="hbars pf-dash-bars">'+bar('Pendientes',c.Pendiente,estColor('Pendiente'))+bar('Aceptadas',c.Activo,estColor('Activo'))+bar('Finalizadas',c.Finalizado,estColor('Finalizado'))+bar('Rechazadas',c.Rechazado,estColor('Rechazado'))+'</div></div>';
  } else {
    var bz=function(l,k){ return _pfBar(l,0,0,estColor(k)); };
    body='<div class="pf-dash-list dash-recent"><div class="empty">Aún no ha llegado ninguna solicitud de la web.</div></div>'
      +'<div class="pf-web-res"><p class="pf-sub pf-today-nexth">Resultado de las solicitudes</p>'
      +'<div class="hbars pf-dash-bars">'+bz('Pendientes','Pendiente')+bz('Aceptadas','Activo')+bz('Finalizadas','Finalizado')+bz('Rechazadas','Rechazado')+'</div></div>';
  }
  var wl={on:'En directo',off:'Sin conexión',wait:'Conectando'}[ws[0]]||'Sin conexión';
  var winfo=pfInfoHTML('Cómo llegan las solicitudes web','<p class="pf-info-st pf-dash-foot--'+ws[0]+'"><span class="pf-dash-dot" aria-hidden="true"></span><span>'+esc(ws[1])+'</span></p>'
    +'<ol class="pf-how"><li>El cliente envía su solicitud desde <b>silab3d.com</b>.</li><li>Aparece aquí y en Pedidos como <b>Pendiente</b>, marcada como nueva.</li><li>La revisas, envías el presupuesto y, si acepta, la activas.</li></ol>','Cómo llegan las solicitudes web');
  return '<section class="pf-card pf-dash-web" aria-label="Solicitudes web"><div class="pf-card-h"><span class="pf-card-t">Solicitudes web'+(nuevas?(' <span class="pf-badge">'+nuevas+'</span>'):'')+'</span><span class="pf-card-r"><span class="pf-wstat pf-dash-foot--'+ws[0]+'" title="'+escA(ws[1])+'"><span class="pf-dash-dot" aria-hidden="true"></span>'+wl+'</span>'+winfo+'</span></div>'
    +'<div class="dpan-g pf-dash-kpis">'+_pfStat('Nuevas',nuevas,'sin abrir')+_pfStat('Por revisar',rev,'precio o datos')+_pfStat('Recibidas',all.length,'en total')+'</div>'
    +body+'</section>';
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
   pedido. Debajo, como agenda (con desplazamiento interno): los próximos días con tareas
   y los pedidos pendientes o activos que aún no tienen fechas en el calendario. Así el
   panel nunca queda medio vacío. */
var PF_TODAY_MAX=8, PF_AGENDA_MAX=12, PF_AGENDA_DAYS=14, PF_UNPLAN_MAX=8;
function pfCalTaskMap(){
  var map={}, sched={}; try{ sched=scheduleOrders(); _ordSc=sched; }catch(e){ _ordSc=null; return map; }   /* _ordSc: la misma programación sirve a ordDelivDks */
  function add(k,o){ var a=(map[k]=map[k]||{}); return a[o.id]=a[o.id]||{o:o,ph:[],deliv:false,last:false}; }
  (S.orders||[]).forEach(function(o){ var sc=sched[o.id]; if(!sc||ordState(o)==='Finalizado')return;
    (sc.design||[]).forEach(function(k){ var it=add(k,o); if(it.ph.indexOf('d')<0)it.ph.push('d'); });
    (sc.test||[]).forEach(function(k){ var it=add(k,o); if(it.ph.indexOf('t')<0)it.ph.push('t'); });
    (sc.print||[]).forEach(function(k){ var it=add(k,o); if(it.ph.indexOf('i')<0)it.ph.push('i'); });
    var u=_ultimoDiaImpresion(sc); if(u){ var uk=_dk(u); if(map[uk]&&map[uk][o.id])map[uk][o.id].last=true; var e=_entregaDesdeFin(u); if(e)add(_dk(e),o).deliv=true; }
  });
  map.__sched=sched;
  return map;
}
function _pfDayItems(map,dk){ var m=map[dk]||{}, out=Object.keys(m).map(function(k){ return m[k]; });
  return out.sort(function(a,b){ return (b.deliv-a.deliv)||((b.o.urgencia_nivel==='Urgente')-(a.o.urgencia_nivel==='Urgente'))||String(a.o.cliente||'').localeCompare(String(b.o.cliente||''),'es'); }); }
function _pfTodayIt(it,dk){ var o=it.o, hoy=todayISO(), due=_pfDueInfo(o), st=ordState(o);
  var fases=it.ph.map(function(p){ return PH_LBL[p]+(p==='i'&&it.last?' (última)':''); });
  if(it.deliv)fases.unshift(dk===hoy?'Entrega al cliente hoy':'Entrega al cliente');
  if(it.why)fases=[it.why];
  var dueH=due?('<span class="pf-today-due'+(due.late?' is-late':'')+(due.today?' is-today':'')+'" title="Fecha de entrega según el calendario">Entrega '+esc(due.txt)+'</span>'):'';
  return '<li class="pf-today-it" role="button" style="--oc:'+orderColor(o)+'"'+_pfKeyOpen(o.id)+' aria-label="'+escA((o.cliente||'Pedido')+' · '+fases.join(', ')+(due?' · entrega '+due.txt:''))+'">'
    +'<span class="pf-today-t">'+esc(o.cliente||o.number||'Pedido')+(o.urgencia_nivel==='Urgente'?' <span title="Urgente">⚡</span>':'')+'</span>'
    +'<span class="pf-today-d">'+esc(fases.join(' · '))+' · <span title="'+escA(o.descripcion||'')+'">#'+esc(o.number||'')+(o.descripcion?(' '+esc(o.descripcion)):'')+'</span></span>'
    +dueH+_pfChip(st)+'</li>'; }
function _pfDays(map){ return Object.keys(map).filter(function(k){ return k!=='__sched'&&Object.keys(map[k]).length; }).sort(); }
function _pfNextDay(map,dk){ return _pfDays(map).filter(function(k){ return k>dk; })[0]||''; }
function _pfDayLbl(dk){ var t=_fmtFin(_fromDk(dk)); return t.charAt(0).toUpperCase()+t.slice(1); }
function pfDashOpenDay(dk){ go('cal'); try{ var d=_fromDk(dk); calMonth={y:d.getFullYear(),m:d.getMonth()}; renderCalendar(); calDayInfo(dk); }catch(e){} }
/* Pedidos vivos (pendientes o activos) sin fechas en el calendario: sin tiempo de producción o fuera del calendario. */
function _pfUnplanned(map){ var sc=map.__sched||{};
  return (S.orders||[]).filter(function(o){ var st=ordState(o); return o&&!o.archived&&(st==='Activo'||st==='Pendiente')&&!sc[o.id]; })
    .sort(function(a,b){ return ((ordState(a)==='Activo')?0:1)-((ordState(b)==='Activo')?0:1)||((toTs(b.created_at)||0)-(toTs(a.created_at)||0)); })
    .map(function(o){ return {o:o,ph:[],why:(o.prod&&o.cal_off)?'Fuera del calendario':'Sin tiempo de producción'}; }); }
/* Semana del calendario (hoy y los 6 días siguientes): carga de cada día (tareas, entregas y clientes),
   domingos y días especiales. Va siempre al final de la agenda: con pocos pedidos es lo que rellena el
   panel (sus filas se estiran) y con muchos queda al final del desplazamiento. */
var PF_WEEK_DAYS=7, _PF_WD=['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];
function _pfWeek(map,hoy){
  var days=[], max=1, d0=_fromDk(hoy);
  for(var i=0;i<PF_WEEK_DAYS;i++){ var dk=_dk(_addD(d0,i)), its=_pfDayItems(map,dk);
    var nt=its.filter(function(x){ return x.ph.length; }).length, ne=its.filter(function(x){ return x.deliv; }).length;
    days.push({dk:dk,its:its,nt:nt,ne:ne,d:_fromDk(dk),sp:_daySpecial(dk)}); if(nt>max)max=nt; }
  var lis=days.map(function(x,i){
    var sun=_isSun(x.d), vac=x.sp.indexOf('vac')>=0, parts=[];
    if(x.nt)parts.push(x.nt+(x.nt===1?' tarea':' tareas'));
    if(x.ne)parts.push(x.ne+(x.ne===1?' entrega':' entregas'));
    var who=x.its.map(function(it){ return it.o.cliente||it.o.number||''; }).filter(function(s,j,a){ return s&&a.indexOf(s)===j; });
    var c=parts.length?parts[0]:(vac?'Vacaciones':(sun?'Domingo':'Libre'));
    var k=x.nt?String(x.nt):(x.ne?String(x.ne):'–');
    var full=_pfDayLbl(x.dk)+': '+(parts.length?(parts.join(', ')+(who.length?(' ('+who.join(', ')+')'):'')):(vac?'vacaciones, sin producción':(sun?'domingo, solo urgentes':'libre para producir')))
      +(x.sp.filter(function(t){ return t!=='vac'; }).length?(' · '+x.sp.filter(function(t){ return t!=='vac'; }).map(function(t){ return CDLBL[t]||t; }).join(', ')):'');
    var cls='pf-week-day'+(i===0?' is-today':'')+((sun||vac)?' is-off':'')+(x.nt?' has-tasks':'')+(x.ne?' has-deliv':'')+(x.sp.length?' has-special':'');
    return '<li class="'+cls+'" style="--load:'+(x.nt/max).toFixed(2)+'"><button type="button" class="pf-week-btn" onclick="pfDashOpenDay(\''+x.dk+'\')" title="'+escA(full)+'" aria-label="'+escA(full)+'">'
      +'<span class="pf-week-w">'+esc(i===0?'Hoy':_PF_WD[x.d.getDay()])+'</span><span class="pf-week-n">'+x.d.getDate()+'</span>'
      +'<span class="pf-week-bar" aria-hidden="true"><i></i></span>'
      +'<span class="pf-week-k" aria-hidden="true">'+k+'</span><span class="pf-week-c" aria-hidden="true">'+esc(c)+'</span></button></li>'; }).join('');
  return '<p class="pf-sub pf-today-nexth">Próximos '+PF_WEEK_DAYS+' días</p><ol class="pf-week" aria-label="Carga del calendario en los próximos '+PF_WEEK_DAYS+' días">'+lis+'</ol>';
}
function _pfGroup(h,cls,lbl,items,dk){ return '<p class="pf-sub pf-today-nexth">'+h+'</p><ul class="pf-today'+(cls?' '+cls:'')+'" aria-label="'+escA(lbl)+'">'+items.map(function(it){ return _pfTodayIt(it,dk); }).join('')+'</ul>'; }
function _pfDashToday(){
  var hoy=todayISO(), map=pfCalTaskMap(), items=_pfDayItems(map,hoy), d=_fromDk(hoy);
  var cond=(_isSun(d)?['<span class="cd-tag cd-dom">Domingo · solo urgentes</span>']:[]).concat(_daySpecial(hoy).map(function(t){ return '<span class="cd-tag cd-'+t+'">'+esc(CDLBL[t]||t)+'</span>'; }));
  var body='', more=Math.max(0,items.length-PF_TODAY_MAX);
  if(items.length)body+='<ul class="pf-today" aria-label="Tareas de hoy">'+items.slice(0,PF_TODAY_MAX).map(function(it){ return _pfTodayIt(it,hoy); }).join('')+'</ul>';
  else body+='<p class="pf-today-none">Hoy no hay nada programado en el calendario.</p>';
  /* Agenda de los próximos días con tareas (hasta 2 semanas vista). */
  var lim=_dk(_addD(_fromDk(hoy),PF_AGENDA_DAYS)), left=PF_AGENDA_MAX, nDays=0;
  _pfDays(map).filter(function(k){ return k>hoy&&k<=lim; }).forEach(function(k){ if(left<=0)return;
    var li=_pfDayItems(map,k).slice(0,left); left-=li.length; nDays++;
    body+=_pfGroup(esc(_pfDayLbl(k)),'pf-today--next','Tareas del '+_pfDayLbl(k),li,k); });
  var un=_pfUnplanned(map);
  if(un.length)body+=_pfGroup('Sin fechas en el calendario <span class="pf-badge">'+un.length+'</span>','pf-today--unplanned','Pedidos sin fechas en el calendario',un.slice(0,PF_UNPLAN_MAX),hoy);
  if(!items.length&&!nDays&&!un.length)body='<p class="pf-today-none">No hay pedidos pendientes ni activos.</p>';
  var tinfo=pfInfoHTML('Cómo se planifica','<ol class="pf-how"><li>Guarda el pedido desde la <b>Calculadora</b> (o llega solo desde la web).</li><li>En el pedido, indica su <b>tiempo de producción</b>: diseño, testado e impresión.</li><li>El <b>Calendario</b> reparte las fases y calcula su fecha de entrega; las de cada día salen aquí.</li></ol><p class="pf-info-n">Debajo de las tareas, «Próximos 7 días» muestra la carga de cada día del calendario (la barra) y sus entregas.</p>','Cómo se planifican las tareas de hoy');
  var nx=_pfNextDay(map,hoy), dkFoot=items.length?hoy:(nx||hoy);
  return '<section class="pf-card pf-dash-today" aria-label="Tareas de hoy"><div class="pf-card-h"><span class="pf-card-t">Tareas de hoy'+(items.length?(' <span class="pf-badge">'+items.length+'</span>'):'')+'</span><span class="pf-card-r">'+tinfo+'</span></div>'
    +'<p class="pf-sub">'+esc(_pfDayLbl(hoy))+(cond.length?(' '+cond.join(' ')):'')+'</p>'
    +'<div class="pf-today-body">'+body+_pfWeek(map,hoy)+'</div>'
    +'<div class="pf-dash-foot"><button type="button" class="btn ghost pf-btn pf-btn--ghost" onclick="pfDashOpenDay(\''+dkFoot+'\')">'+(more?('Ver '+more+' más en el calendario'):(dkFoot===hoy?'Ver hoy en el calendario':'Ver el próximo día en el calendario'))+'</button></div></section>';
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
  return '<section class="pf-card pf-dash-tl" aria-label="Pedidos activos"><div class="pf-card-h"><span class="pf-card-t">Pedidos activos <span class="pf-badge">'+all.length+'</span></span><span class="pf-card-r"><span class="pf-card-cnt">'+act.length+(act.length===1?' activo':' activos')+' · '+pen.length+(pen.length===1?' pendiente':' pendientes')+'</span>'
      +pfInfoHTML('Paso actual de cada pedido','<p>Cada fila es un pedido y sus puntos son las etapas del seguimiento: las <b>completadas</b> en verde y la <b>actual</b> resaltada. Los activos usan las etapas de Configuración › Pedidos y seguimiento; los pendientes, las del proceso previo (solicitud, revisión, presupuesto, aceptación). Se ordenan por fecha de entrega.</p>','Qué muestra la lista de pedidos activos')+'</span></div>'
    +(shown.length?('<div class="pf-tl" role="list">'+shown.map(_pfTlRow).join('')+'</div>'):'<div class="empty">No hay pedidos pendientes ni activos.</div>')
    +foot+'</section>';
}
function pfDashExtraHTML(){
  return '<div class="pf-grid pf-dash-new">'+_pfDashToday()+_pfDashWeb()+'</div>'
    +'<div class="pf-grid pf-dash-tlg">'+_pfDashTl()+'</div>';
}

/* Aviso «sin sesión» del Dashboard: pastilla compacta junto a la fecha; el detalle va en el icono de información. */
function pfLocalPill(){
  return PF_LOCAL?pfInfoHTML('Estás usando PrintFlow sin sesión','<p>Los datos se guardan solo en este navegador. No se publican seguimientos ni se reciben solicitudes web hasta que inicies sesión con tu cuenta.</p>','Aviso: estás usando PrintFlow sin sesión','Sin sesión'):'';
}
