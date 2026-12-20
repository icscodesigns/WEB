/* =============================================================================
   PrintFlow · Configuración agrupada por la pestaña a la que afecta
   -----------------------------------------------------------------------------
   Grupos (cfgGrp):
     flow  Cómo funciona     · diagrama del flujo (.pf-flow / .pf-flow-node / .pf-flow-arrow)
     calc  Calculadora        · global, empresas, impresoras, materiales, utilitarios, tarifas, fórmula
     ord   Pedidos y seguimiento · opciones del desplegable de seguimiento
     fac   Facturación        · ajustes de PFFacturacion.renderSettings (cabecera, logo, datos…)
     pdf   PDF y marca        · las Plantillas de 3DCalc (PDF cliente, PDF interno, marca)
     gen   General y datos    · color de la app, origen de los datos y reimportación
   Los grupos calc y gen son los apartados de 3DCalc que se confirman con la contraseña (vista
   interna 'cfg'); «PDF y marca» usa la vista interna 'plantillas' (se guarda sola, como en 3DCalc).
   El seguimiento vive en S.seguimiento y la facturación en S.billing: se guardan al momento.
   ========================================================================== */
var cfgGrp='flow';
var PF_CFG_GROUPS=[
  ['flow','Cómo funciona','Diagrama del funcionamiento de PrintFlow de un vistazo.'],
  ['calc','Calculadora','Parámetros de cálculo, empresas, impresoras, materiales, utilitarios y tarifas. Los cambios quedan pendientes hasta que los confirmes con la contraseña de tu cuenta.'],
  ['ord','Pedidos y seguimiento','Etapas del desplegable de seguimiento de los pedidos activos (el cliente las ve en la página de seguimiento de la web).'],
  ['fac','Facturación','Cabecera, logo, datos del emisor y textos de los recibos y presupuestos.'],
  ['pdf','PDF y marca','Frases, textos y presets de los PDF de cliente e interno, y la marca que los encabeza.'],
  ['gen','General y datos','Color de marca, origen de los datos y reimportación desde 3DCalc y 3DBilling.']
];
function _pfGrp(k){ for(var i=0;i<PF_CFG_GROUPS.length;i++)if(PF_CFG_GROUPS[i][0]===k)return PF_CFG_GROUPS[i]; return PF_CFG_GROUPS[0]; }
function pfCfgHeadHTML(g){
  var G=_pfGrp(g);
  return '<div class="h1" role="heading" aria-level="1">Configuración</div><div class="h-sub">'+esc(G[2])+'</div>'
    +'<div class="pf-cfg-nav" role="tablist" aria-label="Grupos de configuración">'+PF_CFG_GROUPS.map(function(x){ var on=(x[0]===g);
      return '<button type="button" role="tab" aria-selected="'+on+'" class="pf-btn pf-btn--ghost pf-cfg-tab'+(on?' is-active':'')+'" data-g="'+x[0]+'" onclick="pfCfgGo(\''+x[0]+'\')">'+esc(x[1])+'</button>'; }).join('')+'</div>';
}
function pfCfgGo(g){
  if(g==='pdf'){ go('plantillas'); return; }
  cfgGrp=g;
  if(view!=='cfg'){ go('cfg'); return; }
  renderCfg(); _vIn();
}
/* Lo llama renderCfg (printflow.html) con las piezas de siempre ya montadas. */
function pfCfgRender(P){
  var g=(cfgGrp==='pdf')?'flow':cfgGrp, ro=P.ro, sec=P.sec, body='';
  var roNote=ro?'<div class="od-warn" style="margin-bottom:14px">Configuración en solo lectura: para modificarla hace falta una sesión con correo y contraseña de Firebase (no un invitado), porque cada cambio se confirma con la contraseña.</div>':'';
  if(g==='flow')body=pfFlowHTML()+pfFlowNowHTML();
  else if(g==='calc')body=roNote
     +sec('c_global','Configuración global',P.glob)
     +sec('c_emp','Empresas',P.empT)
     +sec('c_pr','Impresoras',P.prT)
     +sec('c_ft','Tipos de material',P.ftT)
     +sec('c_ut','Utilitarios',P.utT)
     +sec('c_par','Parámetros complementarios · tarifas',tarifasPanelHTML())
     +foldHTML('c_fx','Fórmula de cálculo','',formulaCard())
     +'<div style="margin:16px 0"><button class="btn ghost" onclick="resetCfg()"'+(ro?' disabled':'')+'>Restablecer valores por defecto</button></div>';
  else if(g==='ord')body=pfTrackCfgHTML();
  else if(g==='fac')body='<div class="pf-fac-cfg" id="pfFacCfg"></div>';
  else if(g==='gen')body=roNote+sec('c_brand','Color de marca',P.brandT)+pfDataCardHTML();
  var bar=(ro||!(g==='calc'||g==='gen'||_cfgDirty))?'':'<div class="cfg-bar'+(_cfgDirty?' dirty':'')+'" id="cfgBar"><span class="cfg-bar-t">'+(_cfgDirty?'Hay cambios pendientes: aún no se han guardado.':'Sin cambios pendientes.')+'</span><button type="button" class="btn" onclick="cfgAsk(null)"'+(_cfgDirty?'':' disabled')+'>Confirmar cambios</button></div>';
  document.getElementById('view').innerHTML=pfCfgHeadHTML(g)+'<section class="pf-cfg-group" data-g="'+g+'">'+body+'</section>'+bar;
  if(g==='fac'){
    var el=document.getElementById('pfFacCfg');
    if(window.PFFacturacion&&typeof window.PFFacturacion.renderSettings==='function'){
      try{ window.PFFacturacion.renderSettings(el,pfFacApi); }catch(e){ console.error('[PrintFlow] ajustes de Facturación:',e); _pfFacMissing(el,'Han fallado los ajustes de facturación: '+(e&&e.message||e)); }
    } else _pfFacMissing(el,'No se ha podido cargar el módulo de facturación. Recarga la página (Ctrl+Shift+R).');
  }
}

/* ── Diagrama del funcionamiento ──────────────────────────────────────────── */
var PF_ICO={
  web:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  calc:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2"/>',
  ord:'<path d="M7 3h7l4 4v14H7z"/><path d="M10 10h5M10 14h5"/>',
  pdf:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 14h6M9 17h4"/>',
  trk:'<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  eye:'<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/>',
  ok:'<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>',
  fac:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',
  cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'
};
function _pfIco(k){ return '<svg class="pf-flow-ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+PF_ICO[k]+'</svg>'; }
function _pfNode(ic,t,d,chip,cls){ return '<li class="pf-flow-node'+(cls?' '+cls:'')+'">'+_pfIco(ic)+'<span class="pf-flow-t">'+t+'</span><span class="pf-flow-d">'+d+'</span>'+(chip||'')+'</li>'; }
function _pfArrow(lbl){ return '<li class="pf-flow-arrow" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'+(lbl?'<span class="pf-flow-al">'+lbl+'</span>':'')+'</li>'; }
function pfFlowHTML(){
  var ops=pfTrackOpts();
  var etapas=ops.map(function(x,i){ return '<span class="pf-chip'+(i===ops.length-1?' pf-chip--finalizado':' pf-chip--activo')+'">'+(i+1)+'. '+esc(x)+'</span>'; }).join('<span class="pf-flow-sep" aria-hidden="true">›</span>');
  return '<div class="pf-card pf-flow-card"><div class="pf-card-h">Cómo funciona PrintFlow</div>'
    +'<ol class="pf-flow" aria-label="Flujo de un pedido en PrintFlow">'
      +_pfNode('web','Entrada','Las <b>solicitudes web</b> llegan solas a Pedidos. Los tuyos se crean en la <b>Calculadora</b>.','','pf-flow-node--in')
      +_pfArrow('')
      +_pfNode('ord','Pedido pendiente','Se guarda con su precio y su código. Con tiempo de producción, entra en el <b>Calendario</b>.',_pfChip('Pendiente'))
      +_pfArrow('')
      +_pfNode('pdf','Presupuesto','Envía al cliente el <b>PDF de cliente</b> o un presupuesto de Facturación.','')
      +_pfArrow('acepta')
      +_pfNode('trk','Activo con seguimiento','Al activarlo, el pedido muestra el <b>desplegable de seguimiento</b>.',_pfChip('Activo'))
      +_pfArrow('')
      +_pfNode('eye','El cliente lo ve','Cada etapa se publica en la web, en la página de <b>seguimiento</b>, con su código y sin su email.','')
      +_pfArrow('')
      +_pfNode('ok','Entregado y pagado','En la última etapa y ya cobrado, pasa solo a <b>Finalizado</b>.',_pfChip('Finalizado'))
      +_pfArrow('')
      +_pfNode('fac','Facturación','Marca pedidos y pulsa <b>Facturar</b> para crear el recibo o el presupuesto.','','pf-flow-node--out')
    +'</ol>'
    +'<div class="pf-flow-legend"><div class="pf-flow-lrow"><span class="pf-flow-lt">Etapas del seguimiento</span><span class="pf-flow-chips">'+etapas+'</span><button type="button" class="pf-btn pf-btn--ghost" onclick="pfCfgGo(\'ord\')">Editar etapas</button></div>'
    +'<div class="pf-flow-lrow"><span class="pf-flow-lt">En cualquier momento</span><span class="pf-flow-chips">'+_pfChip('Rechazado')+'<span class="pf-sub">el pedido sale del calendario y el cliente lo ve como no activo.</span></span></div>'
    +'<div class="pf-flow-lrow"><span class="pf-flow-lt">Producción</span><span class="pf-flow-chips">'+_pfIco('cal')+'<span class="pf-sub">El calendario reparte la cola de impresión y calcula la fecha de entrega de cada pedido.</span></span></div></div>'
    +'</div>';
}

/* Debajo del diagrama, los pedidos de verdad en cada punto del flujo (mismas cifras que Pedidos). */
function pfFlowNowHTML(){
  var all=(S.orders||[]).filter(function(o){ return o; }), c={Pendiente:0,Activo:0,Finalizado:0,Rechazado:0};
  all.forEach(function(o){ var st=ordState(o); c[st]=(c[st]||0)+1; });
  var web=all.filter(function(o){ return o.web_localizador; }), nuevas=web.filter(function(o){ return o.web_nuevo; }).length;
  var ops=pfTrackOpts(), act=all.filter(function(o){ return ordState(o)==='Activo'; }), sin=0, per=ops.map(function(){ return 0; });
  act.forEach(function(o){ var i=pfTrackIdx(o); if(i<0)sin++; else per[i]++; });
  var bars=ops.map(function(x,i){ return _pfBar((i+1)+'. '+x,per[i],act.length,estColor(i===ops.length-1?'Finalizado':'Activo')); }).join('')
    +(sin?_pfBar('Sin etapa elegida',sin,act.length,estColor('Pendiente')):'');
  return '<section class="pf-card pf-flow-now" aria-label="Tus pedidos en el flujo ahora"><div class="pf-card-h">Tus pedidos ahora</div>'
    +'<p class="pf-sub">En qué punto del flujo está cada pedido en este momento.</p>'
    +'<div class="dpan-g pf-dash-kpis pf-flow-kpis">'
      +_pfStat('Solicitudes web',web.length,nuevas+(nuevas===1?' nueva sin abrir':' nuevas sin abrir'))
      +_pfStat('Pendientes',c.Pendiente,'por presupuestar o aceptar')
      +_pfStat('Activos',c.Activo,'con seguimiento')
      +_pfStat('Finalizados',c.Finalizado,'entregados y pagados')
      +_pfStat('Rechazados',c.Rechazado,'fuera del flujo')+'</div>'
    +'<p class="pf-sub pf-today-nexth">Activos por etapa del seguimiento</p>'
    +(act.length?'<div class="hbars pf-dash-bars pf-flow-bars">'+bars+'</div>':'<div class="empty pf-flow-none">Ahora no hay pedidos activos: cuando actives uno, aquí verás en qué etapa está.</div>')
    +'<div class="pf-dash-foot"><button type="button" class="btn ghost pf-btn pf-btn--ghost" onclick="go(\'ord\')">Ir a Pedidos</button><button type="button" class="btn ghost pf-btn pf-btn--ghost" onclick="go(\'dash\')">Ver el Dashboard</button></div></section>';
}

/* ── Pedidos y seguimiento: opciones del desplegable ──────────────────────── */
function _pfTrackUse(){ var u={}; (S.orders||[]).forEach(function(o){ if(o&&ordState(o)==='Activo'&&o.seguimiento)u[o.seguimiento]=(u[o.seguimiento]||0)+1; }); return u; }
function pfTrackCfgHTML(){
  var ops=pfTrackOpts(), use=_pfTrackUse(), n=ops.length;
  var rows=ops.map(function(x,i){ var u=use[x]||0;
    return '<div class="emp-row pf-trk-row'+(i===n-1?' is-last':'')+'"><span class="def-pick pf-trk-n" title="'+(i===n-1?'Última etapa: equivale a «entregado»':'Etapa '+(i+1))+'">'+(i+1)+(i===n-1?' · entregado':'')+'</span>'
      +'<input class="inp pf-input" value="'+escA(x)+'" maxlength="60" aria-label="Nombre de la etapa '+(i+1)+'" onchange="pfTrackRename('+i+',this.value)">'
      +(u?'<span class="pf-trk-use" title="Pedidos activos en esta etapa">'+u+' activo'+(u===1?'':'s')+'</span>':'')
      +'<button type="button" class="btn ghost pf-btn pf-btn--ghost pf-icon-btn" title="Subir" aria-label="Subir la etapa '+(i+1)+'" onclick="pfTrackMove('+i+',-1)"'+(i===0?' disabled':'')+'>↑</button>'
      +'<button type="button" class="btn ghost pf-btn pf-btn--ghost pf-icon-btn" title="Bajar" aria-label="Bajar la etapa '+(i+1)+'" onclick="pfTrackMove('+i+',1)"'+(i===n-1?' disabled':'')+'>↓</button>'
      +'<button type="button" class="del" title="Quitar" aria-label="Quitar la etapa '+(i+1)+'" onclick="pfTrackDel('+i+')"'+(n<=1?' disabled':'')+'>✕</button></div>'; }).join('');
  var prev=ops.map(function(x,i){ return '<li class="pf-trk-pv'+(i===0?' is-done':'')+'"><span class="pf-trk-pd" aria-hidden="true"></span>'+esc(x)+'</li>'; }).join('');
  return '<div class="pf-grid pf-trk-grid">'
    +'<div class="pf-card"><div class="pf-card-h">Etapas del desplegable de seguimiento</div>'
      +'<p class="pf-sub">Solo los pedidos <b>activos</b> muestran el desplegable. Cada cambio se publica para el cliente. La <b>última etapa</b> equivale a «entregado»: con el pedido pagado, pasa a Finalizado.</p>'
      +'<div class="emp-list pf-trk-list">'+rows+'</div>'
      +'<div class="emp-row pf-trk-add" style="margin-top:12px"><input class="inp pf-input" id="pfTrkNew" maxlength="60" placeholder="Nueva etapa…" aria-label="Nueva etapa" onkeydown="if(event.key===\'Enter\'){event.preventDefault();pfTrackAdd();}"><button type="button" class="pf-btn pf-btn--primary btn" onclick="pfTrackAdd()">＋ Añadir</button></div>'
      +'<div style="margin-top:12px"><button type="button" class="pf-btn pf-btn--ghost btn ghost" onclick="pfTrackReset()">Restaurar etapas por defecto</button></div></div>'
    +'<div class="pf-card"><div class="pf-card-h">Así lo ve el cliente</div><p class="pf-sub">Así aparece un pedido en su primera etapa en la página de seguimiento de la web.</p><ol class="pf-trk-preview">'+prev+'</ol></div>'
    +'</div>';
}
function _pfTrackSave(msg){ S.seguimiento.opciones=S.seguimiento.opciones.filter(function(x){ return String(x||'').trim(); }); save(); renderCfg(); if(msg)toast3(msg,'#34D399'); }
/* Al renombrar, los pedidos con la etapa anterior pasan a la nueva y se vuelve a publicar su ficha. */
function pfTrackRename(i,v){ var ops=S.seguimiento.opciones, old=ops[i]; v=String(v||'').trim();
  if(!v){ toast3('El nombre no puede estar vacío','#FF6B8A'); renderCfg(); return; }
  if(v===old)return; if(ops.indexOf(v)>=0){ toast3('Ya hay una etapa con ese nombre','#FF6B8A'); renderCfg(); return; }
  ops[i]=v; var n=0;
  (S.orders||[]).forEach(function(o){ if(o&&o.seguimiento===old){ o.seguimiento=v; n++; if(ordState(o)==='Activo')trackerLink(o); } });
  _pfTrackSave('Etapa renombrada'+(n?(' · '+n+' pedido'+(n===1?'':'s')+' actualizado'+(n===1?'':'s')):'')); }
function pfTrackMove(i,d){ var ops=S.seguimiento.opciones, j=i+d; if(j<0||j>=ops.length)return; var t=ops[i]; ops[i]=ops[j]; ops[j]=t; _pfTrackRepublish(); _pfTrackSave(); }
function pfTrackDel(i){ var ops=S.seguimiento.opciones; if(ops.length<=1)return; var x=ops[i], u=_pfTrackUse()[x]||0;
  if(u&&!confirm('Hay '+u+' pedido'+(u===1?'':'s')+' activo'+(u===1?'':'s')+' en «'+x+'». Conservarán esa etapa hasta que les elijas otra. ¿Quitarla de la lista?'))return;
  ops.splice(i,1); _pfTrackRepublish(); _pfTrackSave('Etapa quitada'); }
function pfTrackAdd(){ var el=document.getElementById('pfTrkNew'), v=String(el&&el.value||'').trim(); if(!v){ if(el)el.focus(); return; }
  if(S.seguimiento.opciones.indexOf(v)>=0){ toast3('Ya hay una etapa con ese nombre','#FF6B8A'); return; }
  S.seguimiento.opciones.push(v); _pfTrackRepublish(); _pfTrackSave('Etapa añadida'); setTimeout(function(){ var e=document.getElementById('pfTrkNew'); if(e)e.focus(); },30); }
function pfTrackReset(){ if(!confirm('¿Restaurar las etapas por defecto (Aceptado, En producción, Post-procesado, Listo para entregar, Entregado)?'))return;
  S.seguimiento.opciones=PF_TRACK_DEF.slice(); _pfTrackRepublish(); _pfTrackSave('Etapas restauradas'); }
/* Si cambia la lista, las fichas públicas de los activos se rehacen con las etapas nuevas. */
function _pfTrackRepublish(){ (S.orders||[]).forEach(function(o){ if(o&&ordState(o)==='Activo'&&o.seguimiento)trackerLink(o); }); }

/* ── General y datos ──────────────────────────────────────────────────────── */
function pfDataCardHTML(){
  var og=S.pf_origen||{}, f=function(t){ return t?new Date(t).toLocaleString('es-ES',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—'; };
  var modo=PF_LOCAL?'Sin sesión: los datos se guardan solo en este navegador.':'Con tu cuenta: los datos se guardan en la nube (independientes de 3DCalc y 3DBilling).';
  return '<div class="pf-card pf-data-card"><div class="pf-card-h">Origen de los datos</div>'
    +'<dl class="pf-kv"><div><dt>Almacenamiento</dt><dd>'+esc(modo)+'</dd></div>'
    +'<div><dt>Importado de 3DCalc y 3DBilling</dt><dd>'+esc(f(og.at))+(og.at?(' · '+(og.calc?'3DCalc ✓':'3DCalc sin datos')+' · '+(og.billing?'3DBilling ✓':'3DBilling sin datos')):'')+'</dd></div>'
    +(og.reimportado?'<div><dt>Última reimportación</dt><dd>'+esc(f(og.reimportado))+'</dd></div>':'')
    +'<div><dt>Pedidos</dt><dd>'+(S.orders||[]).length+'</dd></div></dl>'
    +'<p class="pf-sub">PrintFlow se creó como copia de 3DCalc y 3DBilling; desde entonces es independiente. Si lo necesitas, puedes volver a copiar sus datos.</p>'
    +'<button type="button" class="pf-btn btn danger" onclick="pfReimportAsk()">Volver a importar desde 3DCalc y 3DBilling</button></div>';
}
