/* ============================================================================
   Contabilidad · 3DProject
   Fusiona la hoja CONTABILIDAD (gastos e ingresos) y la antigua app Cobros
   (Bizum reenviados por MacroDroid).
   · Estado de la app: Firestore users/{uid}/appState/contabilidad (copia local
     en localStorage para trabajar sin sesión).
   · Bizum: users/{uid}/cobros (los escribe la función push-3dproject). Esta app
     solo añade los campos visto (true/false) y asiento (id de la fila creada).
     Los Bizum anteriores a la primera apertura de la app cuentan como vistos.
   ========================================================================== */
(function(){
'use strict';

/* ───────────── utilidades ───────────── */
var $=function(s,r){return (r||document).querySelector(s);};
var $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));};
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function num(v){ if(typeof v==='number')return isFinite(v)?v:0; var s=String(v==null?'':v).trim().replace(/\s|€/g,''); if(!s)return 0;
  if(s.indexOf(',')>-1){ s=s.replace(/\./g,'').replace(',','.'); } var n=parseFloat(s); return isFinite(n)?n:0; }
function r2(n){return Math.round((Number(n)||0)*100)/100;}
var FMT; try{ FMT=new Intl.NumberFormat('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:'always'}); FMT.format(1000); }catch(e){ FMT=new Intl.NumberFormat('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2}); }
function eur(n){return FMT.format(r2(n))+' €';}
function eurS(n){ n=r2(n); return (n>0?'+':'')+FMT.format(n)+' €'; }
function pad(n){return (n<10?'0':'')+n;}
function iso(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
function hoy(){return iso(new Date());}
function fmtF(s){ if(!s)return ''; var p=String(s).split('-'); return p.length===3?(p[2]+'/'+p[1]+'/'+p[0]):s; }
function fmtTs(t){ return new Date(t).toLocaleString('es-ES',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}); }
function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,8); }
function norm(s){ return String(s==null?'':s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim(); }
var MESES=['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
var MESES_L=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
function ico(n){ return ICONS[n]||''; }
var ICONS={
  up:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M9 7h8v8"/></svg>',
  down:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 7L7 17M15 17H7V9"/></svg>',
  scale:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M5 21h14M4 7h16M7 7l-3 7a3 3 0 0 0 6 0zM17 7l-3 7a3 3 0 0 0 6 0z"/></svg>',
  bell:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0"/></svg>',
  info:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.3"/><path d="M12 11v6"/><circle cx="12" cy="7.6" r=".7" fill="currentColor"/></svg>',
  plus:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  undo:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  dl:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  ul:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V9M7 14l5-5 5 5M5 4h14"/></svg>',
  dup:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  del:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>',
  check:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  book:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3.5" width="18" height="17" rx="2"/><path d="M3 9h18M9 3.5v17"/></svg>',
  back:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/></svg>',
  x:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  search:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
  file:'<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13l2 2 4-4"/></svg>'
};

/* ───────────── tema y armazón (igual que PrintFlow) ───────────── */
function tic(t){return t==='dark'
  ?'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.3"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19"/></svg>'
  :'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';}
function applyTheme(t){ t=(t==='light')?'light':'dark'; document.documentElement.setAttribute('data-theme',t);
  try{localStorage.setItem('dp3-theme',t);}catch(e){} var b=$('#dpThemeBtn'); if(b)b.innerHTML=tic(t);
  if(window.self!==window.top){ try{window.parent.postMessage({__dp3:true,type:'theme',theme:t},'*');}catch(e){} } }
window.dpToggleTheme=function(){ applyTheme((document.documentElement.getAttribute('data-theme')||'dark')==='dark'?'light':'dark'); };
window.dpHome=function(){ if(window.self!==window.top){ try{window.parent.postMessage({__dp3:true,type:'home'},'*');}catch(e){} } else { location.href='../../index.html'; } };
window.addEventListener('message',function(e){ var d=e.data; if(d&&d.__dp3&&d.type==='theme'&&d.theme)applyTheme(d.theme); });
(function(){ var p=null,s=null; try{p=new URLSearchParams(location.search).get('dptheme');}catch(e){} try{s=localStorage.getItem('dp3-theme');}catch(e){} applyTheme(p||s||'dark'); })();

var _toastT=null;
function toast(msg,accion){ var t=$('#toast'); clearTimeout(_toastT); t.innerHTML='<span>'+esc(msg)+'</span>';
  t.style.pointerEvents='none';
  if(accion){ var b=document.createElement('button'); b.type='button'; b.className='pf-btn'; b.textContent=accion.label;
    b.style.cssText='min-height:34px;padding:0 14px;margin-left:12px;font-size:13px';
    b.onclick=function(){ t.classList.remove('show'); accion.fn(); }; t.appendChild(b); t.style.pointerEvents='auto'; }
  t.classList.add('show'); _toastT=setTimeout(function(){ t.classList.remove('show'); t.style.pointerEvents='none'; },accion?6000:2600); }

/* ───────────── estado ───────────── */
var SK='dp3_contabilidad', CK='contabilidad';
var CAT_DEF=['Pedido','Filamento','Utensilios','Complementos','Contrato','IA','Mantenimiento','Web','Marketing','Diseño'];
var MODS=['Ingreso','Gasto'];
function defState(){ return {v:1,movs:[],cfg:{resp:['Iván','Sandra'],cat:CAT_DEF.slice(),defResp:'Iván',defMod:'Ingreso',defCat:'Pedido',bizumResp:'Iván',bizumCat:'Pedido'},cobrosCorte:0,importado:null}; }
var S=defState(), loaded=false, LOCAL=false, myTs=0, _saveT=null, cloudOK=false;
function fixState(st){ var d=defState(); if(!st||typeof st!=='object')return d;
  if(!Array.isArray(st.movs))st.movs=[]; st.cfg=Object.assign(d.cfg,st.cfg||{});
  if(!Array.isArray(st.cfg.resp))st.cfg.resp=d.cfg.resp; if(!Array.isArray(st.cfg.cat))st.cfg.cat=d.cfg.cat;
  if(!st.cobrosCorte)st.cobrosCorte=0; return st; }
function save(){ myTs=Date.now(); try{ localStorage.setItem(SK,JSON.stringify({data:S,updated:myTs})); }catch(e){}
  clearTimeout(_saveT); _saveT=setTimeout(cloudPush,500); }
function cloudPush(){ try{ var D=window.DPCloud; if(cloudOK&&D&&D.currentUser&&D.currentUser()){
  D.saveState(CK,S,myTs).catch(function(e){ console.warn('[Contabilidad] guardado en la nube falló',e&&e.message); toast('No se ha podido guardar en la nube: se reintentará al próximo cambio.'); }); } }catch(e){} }
window.addEventListener('beforeunload',function(){ if(_saveT){ clearTimeout(_saveT); cloudPush(); } });

/* ───────────── Bizum (cobros) ───────────── */
var COB=[], cobEstado='cargando';  // cargando | ok | sinCuenta | error
function cobVisto(c){ if(c.visto===true)return true; if(c.visto===false)return false; return !!S.cobrosCorte&&(Number(c.at)||0)<S.cobrosCorte; }
function cobPend(){ return COB.filter(function(c){ return !cobVisto(c); }); }
function badge(){ var n=cobPend().length, b=$('#movBadge'); b.textContent=n?String(n):''; }
function cobUpd(id,campos){ var c=COB.find(function(x){return x.id===id;}); if(c)Object.assign(c,campos); badge(); if(VIEW==='movs'||VIEW==='dash')render(true);
  if(window.DPCloud&&window.DPCloud.updateCobro) return window.DPCloud.updateCobro(id,campos).catch(function(){ toast('No se ha podido guardar el cambio del Bizum.'); });
  return Promise.resolve(); }

/* ───────────── cálculos ───────────── */
function esIn(m){ return m.m==='Ingreso'; }
function stats(){
  var y=new Date().getFullYear(), ym=y+'-'+pad(new Date().getMonth()+1);
  var r={inT:0,outT:0,inY:0,outY:0,inM:0,outM:0,meses:{},anios:{},primero:null};
  S.movs.forEach(function(m){ var p=num(m.p), k=String(m.f||'').slice(0,7), a=String(m.f||'').slice(0,4);
    if(!/^\d{4}-\d{2}$/.test(k))return;
    if(!r.primero||k<r.primero)r.primero=k;
    var M=r.meses[k]||(r.meses[k]={i:0,g:0}); r.anios[a]=true;
    if(esIn(m)){ r.inT+=p; M.i+=p; if(+a===y)r.inY+=p; if(k===ym)r.inM+=p; }
    else { r.outT+=p; M.g+=p; if(+a===y)r.outY+=p; if(k===ym)r.outM+=p; } });
  // meses transcurridos desde el primer movimiento hasta hoy (ambos incluidos)
  var n=1; if(r.primero){ var p=r.primero.split('-'); n=Math.max(1,(y-(+p[0]))*12+(new Date().getMonth()+1)-(+p[1])+1); }
  r.nMeses=n; r.inMed=r.inT/n; r.outMed=r.outT/n;
  var mY=new Date().getMonth()+1; r.inMedY=r.inY/mY; r.outMedY=r.outY/mY;
  r.y=y; return r; }

/* ───────────── navegación ───────────── */
var VIEW='dash';
try{ var _q=new URLSearchParams(location.search).get('vista'); if(['dash','tabla','movs','cfg'].indexOf(_q)>-1)VIEW=_q; }catch(e){}
$$('#nav .pf-tab').forEach(function(b){ b.addEventListener('click',function(){ go(b.getAttribute('data-v')); window.scrollTo(0,0); }); });
/* La píldora de pestañas se queda fija en su posición natural, bajo la cabecera, aunque se desplace la página. */
function navTop(){ var h=$('.pf-top'); if(h)document.documentElement.style.setProperty('--ct-nav-top',h.offsetHeight+'px'); }
navTop(); window.addEventListener('resize',navTop);
function go(v){ if(v===VIEW){ render(true); return; } VIEW=v; render(); window.scrollTo(0,0); }
function render(quiet){
  $$('#nav .pf-tab').forEach(function(b){ var on=b.getAttribute('data-v')===VIEW; b.classList.toggle('is-active',on); if(on)b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current'); });
  badge();
  if(!loaded)return;
  var el=$('#view'); el.onclick=null;
  if(VIEW==='tabla'&&quiet&&$('#ctT')){ tablaRefrescar(); return; }
  if(VIEW==='dash')el.innerHTML=vDash();
  else if(VIEW==='tabla')el.innerHTML=vTabla();
  else if(VIEW==='movs')el.innerHTML=vMovs();
  else el.innerHTML=vCfg();
  if(!quiet){ el.classList.remove('pf-view--enter'); void el.offsetWidth; el.classList.add('pf-view--enter'); clearTimeout(render.t); render.t=setTimeout(function(){ el.classList.remove('pf-view--enter'); },900); }
  else el.classList.remove('pf-view--enter');
  if(VIEW==='tabla')tablaMontar();
  if(VIEW==='dash')dashMontar();
  if(VIEW==='movs')movsMontar();
  if(VIEW==='cfg')cfgMontar();
}

/* ════════════════ DASHBOARD ════════════════ */
var dashAnio=new Date().getFullYear(), dashModo='graf';
function spark(st,campo){ var y=st.y, max=0, vals=[];
  for(var i=1;i<=12;i++){ var M=st.meses[y+'-'+pad(i)]; var v=M?M[campo]:0; vals.push(v); if(v>max)max=v; }
  var cm=new Date().getMonth();
  return '<div class="ct-spark" aria-hidden="true">'+vals.map(function(v,i){ return '<i class="'+(i===cm?'cur':'')+'" style="height:'+(max?Math.max(4,v/max*100):4)+'%;animation-delay:'+(i*22)+'ms" title="'+MESES_L[i]+': '+eur(v)+'"></i>'; }).join('')+'</div>'+
    '<div class="ct-spark-l" aria-hidden="true">'+MESES.map(function(m){return '<span>'+m.charAt(0)+'</span>';}).join('')+'</div>'; }
function vDash(){
  var st=stats(), bal=st.inT-st.outT, balY=st.inY-st.outY, pend=cobPend();
  var h='<div class="ct-head"><div><h1 class="pf-h1">Dashboard</h1><p class="pf-sub">'+(S.movs.length?S.movs.length+' movimientos en contabilidad desde '+(st.primero?MESES_L[+st.primero.slice(5)-1].toLowerCase()+' de '+st.primero.slice(0,4):'el inicio')+'.':'Todavía no hay datos: importa tu hoja desde Configuración.')+'</p></div></div>';
  h+='<div class="pf-grid" style="--pf-min:250px">';
  h+='<article class="pf-card ct-kpi"><div class="ct-kpi-top ct-in"><span class="ct-ico">'+ico('up')+'</span><h2 class="pf-card-h">Ingresos</h2></div>'+
     '<div><div class="pf-label">Totales</div><div class="ct-big ct-in">'+eur(st.inT)+'</div></div>'+
     '<div class="ct-mini"><div><small>Año '+st.y+'</small><b>'+eur(st.inY)+'</b></div><div><small>Media mensual</small><b>'+eur(st.inMed)+'</b></div></div>'+
     '<div class="ct-in" style="margin-top:auto">'+spark(st,'i')+'</div></article>';
  h+='<article class="pf-card ct-kpi"><div class="ct-kpi-top ct-out"><span class="ct-ico">'+ico('down')+'</span><h2 class="pf-card-h">Gastos</h2></div>'+
     '<div><div class="pf-label">Totales</div><div class="ct-big ct-out">'+eur(st.outT)+'</div></div>'+
     '<div class="ct-mini"><div><small>Año '+st.y+'</small><b>'+eur(st.outY)+'</b></div><div><small>Media mensual</small><b>'+eur(st.outMed)+'</b></div></div>'+
     '<div class="ct-out" style="margin-top:auto">'+spark(st,'g')+'</div></article>';
  var mg=st.inT?Math.round(bal/st.inT*100):0, mgY=st.inY?Math.round(balY/st.inY*100):0;
  h+='<article class="pf-card ct-kpi"><div class="ct-kpi-top" style="color:var(--ac)"><span class="ct-ico">'+ico('scale')+'</span><h2 class="pf-card-h">Balance</h2></div>'+
     '<div><div class="pf-label">Total</div><div class="ct-big'+(bal<0?' ct-neg':'')+'" style="color:var(--ac)">'+eurS(bal)+'</div></div>'+
     '<div class="ct-mini"><div><small>Año '+st.y+'</small><b class="'+(balY<0?'ct-out':'ct-in')+'">'+eurS(balY)+'</b></div><div><small>Margen '+st.y+'</small><b>'+mgY+' %</b></div>'+
     '<div><small>Este mes</small><b class="'+(st.inM-st.outM<0?'ct-out':'ct-in')+'">'+eurS(st.inM-st.outM)+'</b></div><div><small>Margen total</small><b>'+mg+' %</b></div></div></article>';
  h+='<article class="pf-card ct-kpi"><div class="ct-kpi-top ct-pend"><span class="ct-ico">'+ico('bell')+'</span><h2 class="pf-card-h">Pendientes de lectura</h2></div>';
  if(cobEstado!=='ok'){ h+='<p class="pf-empty">'+esc(cobMsg())+'</p>'; }
  else {
    h+='<div><div class="pf-label">Movimientos</div><div class="ct-big ct-pend">'+pend.length+'</div></div>';
    h+='<div class="pf-list pf-card-fill">'+(pend.length?pend.slice(0,3).map(function(c){ return '<div class="pf-item"><span class="pf-ellipsis"><b>'+esc(c.de)+'</b><br><small>'+fmtTs(c.at)+'</small></span><strong class="ct-in ct-num">'+eur(c.importe)+'</strong></div>'; }).join(''):'<p class="pf-empty">Todo leído. Los Bizum nuevos aparecerán aquí.</p>')+'</div>';
    h+='<button type="button" class="pf-btn" data-go="movs"><span>'+(pend.length?'Revisar movimientos':'Ver movimientos')+'</span></button>';
  }
  h+='</article></div>';
  // Desglose por mes
  var anios=Object.keys(st.anios).sort(); if(anios.indexOf(String(st.y))<0)anios.push(String(st.y));
  if(anios.indexOf(String(dashAnio))<0)dashAnio=st.y;
  h+='<article class="pf-card"><div class="ct-sec-h"><h2 class="pf-card-h">Desglose por mes</h2><div class="ct-head-a">'+
     '<div class="ct-seg" role="group" aria-label="Año">'+anios.map(function(a){ return '<button type="button" data-anio="'+a+'" class="'+(+a===dashAnio?'on':'')+'">'+a+'</button>'; }).join('')+'</div>'+
     '<div class="ct-seg" role="group" aria-label="Vista"><button type="button" data-modo="graf" class="'+(dashModo==='graf'?'on':'')+'">Gráfico</button><button type="button" data-modo="tab" class="'+(dashModo==='tab'?'on':'')+'">Tabla</button></div></div></div>';
  h+='<div id="ctDesglose">'+desglose(st)+'</div></article>';
  return h; }
function desglose(st){
  var y=dashAnio, max=0, rows=[], ti=0, tg=0, cur=new Date().getFullYear()===y?new Date().getMonth():-1;
  for(var i=1;i<=12;i++){ var M=st.meses[y+'-'+pad(i)]||{i:0,g:0}; rows.push(M); ti+=M.i; tg+=M.g; max=Math.max(max,M.i,M.g); }
  if(dashModo==='tab'){
    return '<div class="pf-table-wrap" style="border:0"><table class="ct-mtab"><thead><tr><th>Mes</th><th>Ingresos</th><th>Gastos</th><th>Balance</th></tr></thead><tbody>'+
      rows.map(function(M,i){ var b=M.i-M.g; return '<tr><td>'+MESES_L[i]+'</td><td class="ct-in">'+eur(M.i)+'</td><td class="ct-out">'+eur(M.g)+'</td><td class="'+(b<0?'ct-out':'')+'">'+eurS(b)+'</td></tr>'; }).join('')+
      '<tr><td>Total '+y+'</td><td class="ct-in">'+eur(ti)+'</td><td class="ct-out">'+eur(tg)+'</td><td class="'+(ti-tg<0?'ct-out':'')+'">'+eurS(ti-tg)+'</td></tr></tbody></table></div>'; }
  return '<div class="ct-chart" role="img" aria-label="Ingresos y gastos por mes de '+y+'">'+rows.map(function(M,i){ var b=M.i-M.g;
      return '<div class="ct-col'+(i===cur?' is-cur':'')+'" tabindex="0"><div class="ct-bars"><i class="in" style="height:'+(max?Math.max(1,M.i/max*100):1)+'%;animation-delay:'+(i*25)+'ms"></i><i class="out" style="height:'+(max?Math.max(1,M.g/max*100):1)+'%;animation-delay:'+(i*25+40)+'ms"></i></div><small>'+MESES[i]+'</small>'+
        '<div class="ct-tip"><b>'+MESES_L[i]+' '+y+'</b><br><span class="ct-in">Ingresos '+eur(M.i)+'</span><br><span class="ct-out">Gastos '+eur(M.g)+'</span><br>Balance '+eurS(b)+'</div></div>'; }).join('')+'</div>'+
    '<div class="ct-legend"><span><i style="background:var(--ct-in)"></i>Ingresos '+eur(ti)+'</span><span><i style="background:var(--ct-out)"></i>Gastos '+eur(tg)+'</span><span>Balance '+y+': <b style="color:var(--t1)">&nbsp;'+eurS(ti-tg)+'</b></span></div>'; }
function dashMontar(){
  $$('[data-go]').forEach(function(b){ b.onclick=function(){ go(b.getAttribute('data-go')); }; });
  $$('[data-anio]').forEach(function(b){ b.onclick=function(){ dashAnio=+b.getAttribute('data-anio'); $$('[data-anio]').forEach(function(x){x.classList.toggle('on',x===b);}); $('#ctDesglose').innerHTML=desglose(stats()); }; });
  $$('[data-modo]').forEach(function(b){ b.onclick=function(){ dashModo=b.getAttribute('data-modo'); $$('[data-modo]').forEach(function(x){x.classList.toggle('on',x===b);}); $('#ctDesglose').innerHTML=desglose(stats()); }; });
}

/* ════════════════ CONTABILIDAD (tabla) ════════════════ */
var F={q:'',m:'',c:'',r:'',d1:'',d2:''}, SORT={k:'f',dir:-1}, SEL={}, LIMITE=300, UNDO=[];
var COLS=[{k:'f',t:'Fecha',w:'142px'},{k:'r',t:'Responsable',w:'118px'},{k:'m',t:'Modalidad',w:'104px'},{k:'c',t:'Categoría',w:'128px'},{k:'d',t:'Descripción',w:''},{k:'u',t:'Uds.',w:'66px'},{k:'p',t:'Precio',w:'108px'},{k:'n',t:'Comentarios',w:'14%'}];
function pushUndo(etq){ UNDO.push({etq:etq,movs:JSON.stringify(S.movs)}); if(UNDO.length>50)UNDO.shift(); var b=$('#ctUndo'); if(b)b.disabled=false; }
function deshacer(){ var u=UNDO.pop(); if(!u){ toast('No hay nada que deshacer.'); return; } S.movs=JSON.parse(u.movs); save(); render(true); toast('Deshecho: '+u.etq);
  var b=$('#ctUndo'); if(b)b.disabled=!UNDO.length; }
function filtrados(){
  var q=norm(F.q);
  var L=S.movs.filter(function(m){
    if(F.m&&m.m!==F.m)return false; if(F.c&&m.c!==F.c)return false; if(F.r&&m.r!==F.r)return false;
    if(F.d1&&String(m.f)<F.d1)return false; if(F.d2&&String(m.f)>F.d2)return false;
    if(q){ var t=norm([m.d,m.n,m.c,m.r,m.m,fmtF(m.f),FMT.format(num(m.p))].join(' ')); if(q.split(/\s+/).some(function(w){ return t.indexOf(w)<0; }))return false; }
    return true; });
  var k=SORT.k, d=SORT.dir;
  L.sort(function(a,b){ var x=a[k],y=b[k];
    if(k==='p'||k==='u'){ x=num(x); y=num(y); } else { x=norm(x); y=norm(y); }
    if(x<y)return -d; if(x>y)return d; return (a._o||0)-(b._o||0); });
  return L; }
function opts(lista,val,vacio){ var L=lista.slice(); if(val&&L.indexOf(val)<0)L.push(val);
  return (vacio!=null?'<option value="">'+esc(vacio)+'</option>':'')+L.map(function(o){ return '<option'+(o===val?' selected':'')+'>'+esc(o)+'</option>'; }).join(''); }
function celda(m,k,nuevo){ var v=m[k]==null?'':m[k], a=' data-k="'+k+'" aria-label="'+esc(COLS.find(function(c){return c.k===k;}).t)+'"';
  if(k==='f')return '<input class="ct-c" type="date" value="'+esc(v)+'"'+a+'>';
  if(k==='r')return '<select class="ct-c"'+a+'>'+opts(S.cfg.resp,v)+'</select>';
  if(k==='m')return '<select class="ct-c '+(v==='Ingreso'?'m-in':'m-out')+'"'+a+'>'+opts(MODS,v)+'</select>';
  if(k==='c')return '<select class="ct-c"'+a+'>'+opts(S.cfg.cat,v)+'</select>';
  if(k==='u')return '<input class="ct-c" type="number" inputmode="decimal" step="any" min="0" placeholder="Uds." value="'+esc(v)+'"'+a+'>';
  if(k==='p')return '<input class="ct-c ct-eur" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00 €" value="'+(v===''||(nuevo&&!num(v))?'':esc(FMT.format(num(v))+' €'))+'"'+a+'>';
  return '<input class="ct-c" type="text" autocomplete="off" placeholder="'+(k==='d'?(nuevo?'Descripción (Intro para añadir)':'Descripción'):'Comentarios')+'" value="'+esc(v)+'"'+a+(k==='d'?' list="ctDescs"':'')+'>'; }
/* Las filas se pintan como texto ligero (una celda = un div enfocable) y solo la celda que se
   edita se convierte en campo (input/select). Así la tabla se pinta al instante aunque tenga
   cientos de filas: cientos de selects y campos de fecha nativos eran lo que la hacía lenta. */
function vista(m,k){ var v=m[k]==null?'':m[k], t='', cls='ct-c ct-v';
  if(k==='f')t=fmtF(v); else if(k==='p'){ t=FMT.format(num(v))+' €'; cls+=' r'; } else if(k==='u'){ t=v===''?'':String(v).replace('.',','); cls+=' r'; }
  else { t=String(v); if(k==='m')cls+=(v==='Ingreso'?' m-in':' m-out'); }
  return '<div class="'+cls+'" tabindex="0" data-k="'+k+'" aria-label="'+esc(COLS.find(function(c){return c.k===k;}).t)+': '+esc(t||'vacío')+'">'+esc(t)+'</div>'; }
function fila(m){ return '<tr data-id="'+m.id+'"'+(SEL[m.id]?' class="sel"':'')+'><td class="ck"><input type="checkbox" aria-label="Seleccionar fila"'+(SEL[m.id]?' checked':'')+'></td>'+
  COLS.map(function(c){ return '<td data-k="'+c.k+'">'+vista(m,c.k)+'</td>'; }).join('')+
  '<td class="ac"><div><button type="button" class="ct-rb" data-a="dup" title="Duplicar fila (Ctrl+D)" aria-label="Duplicar fila">'+ico('dup')+'</button><button type="button" class="ct-rb del" data-a="del" title="Borrar fila" aria-label="Borrar fila">'+ico('del')+'</button></div></td></tr>'; }
var NUEVO=null;
function nuevoVacio(){ return {f:hoy(),r:S.cfg.defResp||S.cfg.resp[0]||'',m:S.cfg.defMod||'Ingreso',c:S.cfg.defCat||S.cfg.cat[0]||'',d:'',u:1,p:'',n:''}; }
function vTabla(){
  if(!NUEVO)NUEVO=nuevoVacio();
  var h='<div class="ct-head"><div><h1 class="pf-h1">Contabilidad</h1><p class="pf-sub">Edita directamente en cada celda. <span class="ct-kbd">Intro</span> baja a la fila siguiente, <span class="ct-kbd">Ctrl+Z</span> deshace y <span class="ct-kbd">Alt+N</span> va a la fila nueva.</p></div>'+
    '<div class="ct-head-a"><button type="button" class="pf-btn" id="ctUndo"'+(UNDO.length?'':' disabled')+'>'+ico('undo')+'<span>Deshacer</span></button><button type="button" class="pf-btn" id="ctExp">'+ico('dl')+'<span>Exportar Excel</span></button><button type="button" class="pf-btn pf-btn--primary" id="ctNew">'+ico('plus')+'<span>Nueva fila</span></button></div></div>';
  h+='<div class="pf-card" style="margin-bottom:var(--pf-gap)"><div class="ct-tools">'+
    '<label class="ct-search"><span class="pf-sr">Buscar</span>'+ico('search')+'<input class="pf-input" type="search" id="fQ" placeholder="Buscar descripción, comentario, importe…" value="'+esc(F.q)+'"></label>'+
    '<label><span class="pf-sr">Modalidad</span><select class="pf-select" id="fM">'+opts(MODS,F.m,'Ingresos y gastos')+'</select></label>'+
    '<label><span class="pf-sr">Categoría</span><select class="pf-select" id="fC">'+opts(catsUsadas(),F.c,'Todas las categorías')+'</select></label>'+
    '<label><span class="pf-sr">Responsable</span><select class="pf-select" id="fR">'+opts(respUsados(),F.r,'Todos los responsables')+'</select></label>'+
    '<label><span class="pf-sr">Desde</span><input class="pf-input" type="date" id="fD1" value="'+esc(F.d1)+'" title="Desde"></label>'+
    '<label><span class="pf-sr">Hasta</span><input class="pf-input" type="date" id="fD2" value="'+esc(F.d2)+'" title="Hasta"></label>'+
    '</div><div class="ct-bar2"><div class="ct-sum" id="ctSum"></div><div id="ctFx"></div></div><div id="ctSelBar"></div></div>';
  h+='<datalist id="ctDescs"></datalist><div class="ct-tw" id="ctTw"><table class="ct-t" id="ctT"><colgroup><col style="width:44px">'+COLS.map(function(c){ return '<col'+(c.w?' style="width:'+c.w+'"':'')+'>'; }).join('')+'<col style="width:86px"></colgroup>'+
    '<thead><tr><th class="ck"><input type="checkbox" id="ctAll" aria-label="Seleccionar todas las filas visibles"></th>'+COLS.map(function(c){ return '<th data-k="'+c.k+'"><button type="button" data-sort="'+c.k+'">'+c.t+'<span class="ar"></span></button></th>'; }).join('')+'<th><span class="pf-sr">Acciones</span></th></tr></thead>'+
    '<tbody id="ctB"></tbody><tfoot><tr id="ctFoot"></tr></tfoot></table></div>';
  return h; }
function catsUsadas(){ var o={}; S.cfg.cat.forEach(function(c){o[c]=1;}); S.movs.forEach(function(m){ if(m.c)o[m.c]=1; }); return Object.keys(o); }
function respUsados(){ var o={}; S.cfg.resp.forEach(function(c){o[c]=1;}); S.movs.forEach(function(m){ if(m.r)o[m.r]=1; }); return Object.keys(o); }
function filaNueva(){ var m=NUEVO;
  return '<tr class="ct-new" data-id="__new"><td class="ck"><span class="pf-sr">Fila nueva</span>'+ico('plus').replace('width="16" height="16"','width="16" height="16" style="color:var(--ac);vertical-align:middle"')+'</td>'+
    COLS.map(function(c){ return '<td data-k="'+c.k+'">'+celda(m,c.k,true)+'</td>'; }).join('')+
    '<td class="ac"><div><button type="button" class="pf-btn pf-btn--primary" data-a="add" style="min-height:36px;padding:0 12px;font-size:13px">Añadir</button></div></td></tr>'; }
var _vis=[];
function tablaRefrescar(foco){
  var L=filtrados(); _vis=L; var B=$('#ctB'); if(!B)return;
  var mostrar=L.slice(0,LIMITE);
  /* Pintado por tandas: las primeras filas salen ya y el resto se añade en los fotogramas siguientes. */
  var gen=++_genT, PRIMERAS=36;
  B.innerHTML=filaNueva()+mostrar.slice(0,PRIMERAS).map(fila).join('')+'<tr id="ctTail" hidden></tr>'+(L.length>LIMITE?'<tr class="ct-more-row"><td colspan="'+(COLS.length+2)+'"><div class="ct-more"><button type="button" class="pf-btn" id="ctMore">Mostrar '+Math.min(300,L.length-LIMITE)+' filas más ('+(L.length-LIMITE)+' ocultas)</button></div></td></tr>':'')+
    (L.length?'':'<tr><td colspan="'+(COLS.length+2)+'"><p class="pf-empty" style="text-align:center;padding:24px">'+(S.movs.length?'Ningún movimiento coincide con los filtros.':'Aún no hay movimientos. Añade el primero en la fila de arriba o importa tu hoja desde Configuración.')+'</p></td></tr>');
  $$('th[data-k]').forEach(function(th){ var k=th.getAttribute('data-k'); if(k===SORT.k){ th.setAttribute('aria-sort',SORT.dir>0?'ascending':'descending'); th.querySelector('.ar').textContent=SORT.dir>0?'▲':'▼'; } else { th.removeAttribute('aria-sort'); th.querySelector('.ar').textContent='▲'; } });
  var dl=$('#ctDescs'); if(dl){ var o={}; S.movs.forEach(function(m){ if(m.d)o[m.d.trim()]=1; }); dl.innerHTML=Object.keys(o).slice(0,400).map(function(d){return '<option value="'+esc(d)+'">';}).join(''); }
  (function tanda(i){ if(i>=mostrar.length||gen!==_genT)return; var tail=$('#ctTail'); if(!tail)return;
    requestAnimationFrame(function(){ if(gen!==_genT)return; tail.insertAdjacentHTML('beforebegin',mostrar.slice(i,i+120).map(fila).join('')); tanda(i+120); }); })(PRIMERAS);
  totales(); selBar(); filtrosActivos();
  if(foco)enfocar(foco);
}
var _genT=0;
function totales(){ var L=_vis, i=0,g=0; L.forEach(function(m){ if(esIn(m))i+=num(m.p); else g+=num(m.p); });
  var s=$('#ctSum'); if(s)s.innerHTML='<span><b>'+L.length+'</b> de '+S.movs.length+' filas</span><span class="ct-in">Ingresos <b class="ct-in">'+eur(i)+'</b></span><span class="ct-out">Gastos <b class="ct-out">'+eur(g)+'</b></span><span>Balance <b'+(i-g<0?' class="ct-out"':'')+'>'+eurS(i-g)+'</b></span>';
  var f=$('#ctFoot'); if(f)f.innerHTML='<td></td><td colspan="5">'+L.length+' filas'+(L.length!==S.movs.length?' filtradas':'')+'</td><td class="r ct-in" colspan="2">+'+eur(i)+'</td><td class="r"><span class="ct-out">−'+eur(g)+'</span> · '+eurS(i-g)+'</td><td></td>'; }
function filtrosActivos(){ var x=$('#ctFx'); if(!x)return; var on=F.q||F.m||F.c||F.r||F.d1||F.d2;
  x.innerHTML=on?'<button type="button" class="pf-btn pf-btn--ghost" id="fClr" style="min-height:36px">'+ico('x').replace('<svg','<svg width="14" height="14"')+'<span>Quitar filtros</span></button>':'';
  var b=$('#fClr'); if(b)b.onclick=function(){ F={q:'',m:'',c:'',r:'',d1:'',d2:''}; ['fQ','fM','fC','fR','fD1','fD2'].forEach(function(id){ $('#'+id).value=''; }); tablaRefrescar(); }; }
function selIds(){ return Object.keys(SEL).filter(function(k){return SEL[k];}); }
function selBar(){ var n=selIds().length, el=$('#ctSelBar'); if(!el)return;
  var all=$('#ctAll'); if(all){ var vis=_vis.slice(0,LIMITE); all.checked=!!vis.length&&vis.every(function(m){return SEL[m.id];}); all.indeterminate=n>0&&!all.checked; }
  if(!n){ el.innerHTML=''; return; }
  var tot=0; S.movs.forEach(function(m){ if(SEL[m.id])tot+=esIn(m)?num(m.p):-num(m.p); });
  el.innerHTML='<div class="ct-selbar"><b>'+n+' seleccionada'+(n>1?'s':'')+' · '+eurS(tot)+'</b><button type="button" class="pf-btn" id="sDup">'+ico('dup').replace('<svg','<svg width="15" height="15"')+'<span>Duplicar</span></button><button type="button" class="pf-btn pf-btn--danger" id="sDel">'+ico('del').replace('<svg','<svg width="15" height="15"')+'<span>Borrar</span></button><button type="button" class="pf-btn pf-btn--ghost" id="sNo"><span>Quitar selección</span></button></div>';
  $('#sNo').onclick=function(){ SEL={}; $$('#ctB tr.sel').forEach(function(tr){ tr.classList.remove('sel'); var c=tr.querySelector('.ck input'); if(c)c.checked=false; }); selBar(); };
  $('#sDel').onclick=function(){ var ids=selIds(); pushUndo('borrar '+ids.length+' filas'); S.movs=S.movs.filter(function(m){ return !SEL[m.id]; }); SEL={}; save(); tablaRefrescar(); toast(ids.length+' filas borradas',{label:'Deshacer',fn:deshacer}); };
  $('#sDup').onclick=function(){ var ids=selIds(); pushUndo('duplicar '+ids.length+' filas'); var nuevos=[]; S.movs.slice().forEach(function(m){ if(SEL[m.id]){ var c=copia(m); nuevos.push(c.id); S.movs.push(c); } }); SEL={}; save(); tablaRefrescar(); nuevos.forEach(flash); toast(ids.length+' filas duplicadas'); }; }
function copia(m){ var c=Object.assign({},m); c.id=uid(); delete c.src; c._o=Date.now(); return c; }
function flash(id){ var tr=$('#ctB tr[data-id="'+id+'"]'); if(tr){ tr.classList.remove('flash'); void tr.offsetWidth; tr.classList.add('flash'); } }
function enfocar(f){ var tr=$('#ctB tr[data-id="'+f.id+'"]'); if(!tr)return; var el=tr.querySelector('[data-k="'+f.k+'"].ct-c')||tr.querySelector('.ct-c'); if(el){ el.focus({preventScroll:false}); try{ if(el.select&&el.type==='text')el.select(); }catch(e){} } }
function porId(id){ return S.movs.find(function(m){return m.id===id;}); }
function valorDe(el){ var k=el.getAttribute('data-k'), v=el.value; if(k==='p')return v===''?0:r2(num(v)); if(k==='u')return v===''?'':num(v); return k==='d'||k==='n'?v.trim():v; }
function anadirNuevo(){
  var m=Object.assign({},NUEVO); m.d=String(m.d||'').trim();
  if(!m.d&&!num(m.p)){ toast('Escribe al menos una descripción o un precio.'); enfocar({id:'__new',k:'d'}); return; }
  if(!m.f)m.f=hoy(); m.p=r2(num(m.p)); m.id=uid(); m._o=Date.now();
  pushUndo('añadir fila'); S.movs.push(m); save();
  NUEVO={f:m.f,r:m.r,m:m.m,c:m.c,d:'',u:1,p:'',n:''};   // la fila nueva conserva fecha, responsable, modalidad y categoría
  tablaRefrescar({id:'__new',k:'d'}); flash(m.id); toast((m.m==='Ingreso'?'Ingreso':'Gasto')+' añadido: '+eur(m.p)); }
function tablaMontar(){
  tablaRefrescar();
  var T=$('#ctT');
  $('#ctNew').onclick=function(){ var tw=$('#ctTw'); if(tw)tw.scrollTop=0; enfocar({id:'__new',k:'d'}); };
  $('#ctUndo').onclick=deshacer;
  $('#ctExp').onclick=exportar;
  var deb=null;
  $('#fQ').addEventListener('input',function(e){ F.q=e.target.value; clearTimeout(deb); deb=setTimeout(function(){ tablaRefrescar(); },120); });
  [['fM','m'],['fC','c'],['fR','r'],['fD1','d1'],['fD2','d2']].forEach(function(p){ $('#'+p[0]).addEventListener('change',function(e){ F[p[1]]=e.target.value; tablaRefrescar(); }); });
  T.addEventListener('click',function(e){
    var s=e.target.closest('[data-sort]'); if(s){ var k=s.getAttribute('data-sort'); if(SORT.k===k)SORT.dir=-SORT.dir; else { SORT.k=k; SORT.dir=(k==='f'||k==='p'||k==='u')?-1:1; } tablaRefrescar(); return; }
    if(e.target.id==='ctMore'){ LIMITE+=300; tablaRefrescar(); return; }
    var b=e.target.closest('[data-a]'); if(!b)return; var tr=b.closest('tr'), id=tr.getAttribute('data-id'), a=b.getAttribute('data-a');
    if(a==='add'){ anadirNuevo(); return; }
    if(a==='dup'){ var m=porId(id); if(!m)return; pushUndo('duplicar fila'); var c=copia(m); S.movs.push(c); save(); tablaRefrescar(); flash(c.id); toast('Fila duplicada'); }
    if(a==='del'){ var m2=porId(id); if(!m2)return; pushUndo('borrar fila'); tr.style.opacity='0';
      setTimeout(function(){ S.movs=S.movs.filter(function(x){return x.id!==id;}); delete SEL[id]; save(); tablaRefrescar(); },150);
      toast('Fila borrada: '+(m2.d||eur(m2.p)),{label:'Deshacer',fn:deshacer}); }
  });
  T.addEventListener('change',function(e){
    var el=e.target;
    if(el.id==='ctAll'){ _vis.slice(0,LIMITE).forEach(function(m){ SEL[m.id]=el.checked; }); $$('#ctB tr[data-id]').forEach(function(tr){ var id=tr.getAttribute('data-id'); if(id==='__new')return; tr.classList.toggle('sel',!!SEL[id]); var c=tr.querySelector('.ck input'); if(c)c.checked=!!SEL[id]; }); selBar(); return; }
    var tr=el.closest('tr'); if(!tr)return; var id=tr.getAttribute('data-id');
    if(el.matches('.ck input')){ SEL[id]=el.checked; tr.classList.toggle('sel',el.checked); selBar(); return; }
    if(!el.classList.contains('ct-c'))return; var k=el.getAttribute('data-k');
    if(id==='__new'){ NUEVO[k]=valorDe(el); if(k==='m')el.className='ct-c '+(el.value==='Ingreso'?'m-in':'m-out'); return; }
    var m=porId(id); if(!m)return; var v=valorDe(el); if(String(m[k])===String(v))return;
    if(k==='f'&&!v){ el.value=m.f; toast('La fecha no puede quedar vacía.'); return; }
    pushUndo('editar '+COLS.find(function(c){return c.k===k;}).t.toLowerCase()); m[k]=v; save();
    if(k==='m')el.className='ct-c '+(v==='Ingreso'?'m-in':'m-out');
    if(k==='p')el.value=FMT.format(v)+' €';
    totales(); selBar();
  });
  /* Edición: al enfocar una celda de texto (clic, Tab o Intro desde la de arriba) se cambia por su campo. */
  var _ptr=false;
  T.addEventListener('pointerdown',function(e){ if(e.target.closest&&e.target.closest('.ct-v'))_ptr=true; });
  T.addEventListener('focusin',function(e){
    var d=e.target; if(!d.classList||!d.classList.contains('ct-v'))return;
    var tr=d.closest('tr'), m=porId(tr.getAttribute('data-id')), k=d.getAttribute('data-k'); if(!m)return;
    var td=d.parentNode; td.innerHTML=celda(m,k); var ed=td.firstChild, porPuntero=_ptr; _ptr=false;
    ed.focus({preventScroll:true});
    try{ if(ed.type==='text')ed.select(); }catch(x){}
    if(porPuntero&&(ed.tagName==='SELECT'||ed.type==='date')){ try{ ed.showPicker(); }catch(x){} }
  });
  T.addEventListener('focusout',function(e){
    var ed=e.target; if(!ed.classList||!ed.classList.contains('ct-c')||ed.classList.contains('ct-v'))return;
    var tr=ed.closest('tr'); if(!tr||tr.getAttribute('data-id')==='__new')return;
    var td=ed.parentNode, k=ed.getAttribute('data-k');
    // el «change» del campo se procesa antes del blur; después se vuelve a pintar como texto
    setTimeout(function(){ var m=porId(tr.getAttribute('data-id')); if(m&&td.isConnected&&td.firstChild===ed)td.innerHTML=vista(m,k); },0);
  });
  T.addEventListener('input',function(e){ var el=e.target, tr=el.closest('tr'); if(tr&&tr.getAttribute('data-id')==='__new'&&el.classList.contains('ct-c'))NUEVO[el.getAttribute('data-k')]=valorDe(el); });
  T.addEventListener('keydown',function(e){
    var el=e.target; if(!el.classList||!el.classList.contains('ct-c'))return;
    var tr=el.closest('tr'), id=tr.getAttribute('data-id'), k=el.getAttribute('data-k');
    if(e.key==='Enter'&&!e.altKey){
      e.preventDefault();
      if(id==='__new'){ NUEVO[k]=valorDe(el); anadirNuevo(); return; }
      el.dispatchEvent(new Event('change',{bubbles:true}));
      var rows=$$('#ctB tr[data-id]'), i=rows.indexOf(tr), j=i+(e.shiftKey?-1:1);
      if(rows[j]){ var t=rows[j].querySelector('[data-k="'+k+'"].ct-c'); if(t)t.focus(); else el.blur(); } else el.blur();
      return; }
    if(e.key==='Escape'&&id!=='__new'){ var m=porId(id); if(m){ el.value=m[k]==null?'':m[k]; } el.blur(); return; }
    if((e.ctrlKey||e.metaKey)&&(e.key==='d'||e.key==='D')&&id!=='__new'){ e.preventDefault(); el.dispatchEvent(new Event('change',{bubbles:true})); var mm=porId(id); if(!mm)return; pushUndo('duplicar fila'); var c=copia(mm); S.movs.push(c); save(); tablaRefrescar({id:c.id,k:k}); flash(c.id); }
  });
}
document.addEventListener('keydown',function(e){
  if(VIEW!=='tabla'||!$('#ctT'))return;
  var tag=(e.target&&e.target.tagName)||'', enCampo=/INPUT|SELECT|TEXTAREA/.test(tag);
  if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&(e.key==='z'||e.key==='Z')){
    // dentro de un texto en edición, Ctrl+Z deshace la escritura (del navegador); fuera, deshace en la tabla
    if(enCampo&&(e.target.type==='text'||e.target.type==='search'||e.target.type==='number')&&e.target.value!==e.target.defaultValue)return;
    e.preventDefault(); if(enCampo)e.target.blur(); deshacer(); }
  if(e.altKey&&(e.key==='n'||e.key==='N')){ e.preventDefault(); var tw=$('#ctTw'); if(tw)tw.scrollTop=0; enfocar({id:'__new',k:'d'}); }
});

/* ════════════════ MOVIMIENTOS (Bizum) ════════════════ */
var verVistos=40;
function cobMsg(){ return cobEstado==='cargando'?'Cargando los Bizum…':cobEstado==='sinCuenta'?'Inicia sesión con tu cuenta desde la portada de 3DProject para ver los Bizum.':'No se han podido cargar los Bizum. Recarga la página.'; }
function movItem(c,pend){
  var as=c.asiento&&porId(c.asiento);
  var ini=(String(c.de||'?').trim().charAt(0)||'?').toUpperCase();
  var h='<div class="ct-mov'+(pend?' is-new':'')+'" data-cid="'+esc(c.id)+'"><span class="ct-mov-ic" aria-hidden="true">'+esc(ini)+'</span>'+
    '<div class="ct-mov-t"><b>'+esc(c.de)+'</b><small>Bizum · '+fmtTs(c.at)+'</small></div>'+
    '<div class="ct-mov-r"><strong>+'+eur(c.importe)+'</strong>'+(as?'<span class="pf-chip ct-chip-ok">En contabilidad</span>':(pend?'<span class="pf-chip ct-pend">Nuevo</span>':''))+'</div><div class="ct-mov-a">';
  if(pend)h+='<button type="button" class="pf-btn" data-m="visto">'+ico('check')+'<span>Marcar como visto</span></button>';
  if(!as)h+='<button type="button" class="pf-btn'+(pend?' pf-btn--primary':'')+'" data-m="contab">'+ico('book')+'<span>Pasar a contabilidad</span></button>';
  else h+='<button type="button" class="pf-btn pf-btn--ghost" data-m="ver">'+ico('book')+'<span>Ver la fila</span></button>';
  if(!pend)h+='<button type="button" class="pf-btn pf-btn--ghost" data-m="nover">'+ico('back')+'<span>Marcar como pendiente</span></button>';
  h+='<button type="button" class="ct-rb del" data-m="borrar" title="Borrar este Bizum" aria-label="Borrar este Bizum" style="margin-left:auto">'+ico('del')+'</button>';
  return h+'</div></div>'; }
function vMovs(){
  var pend=cobPend(), vistos=COB.filter(cobVisto);
  var ini=new Date(); ini.setDate(1); ini.setHours(0,0,0,0);
  var mes=COB.filter(function(c){return c.at>=ini.getTime();}).reduce(function(s,c){return s+num(c.importe);},0);
  var h='<div class="ct-head"><div><h1 class="pf-h1">Movimientos</h1><p class="pf-sub">Bizum recibidos en Revolut. Este mes: <b class="ct-in">'+eur(mes)+'</b>.</p></div>'+
    '<div class="ct-head-a">'+(pend.length>1?'<button type="button" class="pf-btn" id="mTodo">'+ico('check')+'<span>Marcar todo como visto</span></button>':'')+
    '<button type="button" class="ct-iconbtn" id="mInfo" title="Conectar el móvil (MacroDroid)" aria-label="Conectar el móvil (MacroDroid)">'+ico('info')+'</button></div></div>';
  if(cobEstado!=='ok')return h+'<div class="pf-card"><p class="pf-empty">'+esc(cobMsg())+'</p></div>';
  h+='<div class="pf-grid pf-grid--lg">';
  h+='<section class="pf-card"><div class="ct-sec-h"><h2><span class="ct-pend">●</span> Pendientes de lectura · '+pend.length+'</h2></div><div class="pf-list ct-list-in">'+
    (pend.length?pend.map(function(c){return movItem(c,true);}).join(''):'<div class="ct-empty-big"><span class="ct-ico ct-in" style="width:52px;height:52px">'+ico('check')+'</span><p>No hay movimientos pendientes. Cuando llegue un Bizum aparecerá aquí.</p></div>')+'</div></section>';
  h+='<section class="pf-card"><div class="ct-sec-h"><h2>Vistos · '+vistos.length+'</h2></div><div class="pf-list ct-list-in">'+
    (vistos.length?vistos.slice(0,verVistos).map(function(c){return movItem(c,false);}).join(''):'<p class="pf-empty">Aún no hay movimientos vistos.</p>')+'</div>'+
    (vistos.length>verVistos?'<button type="button" class="pf-btn" id="mMas"><span>Mostrar más ('+(vistos.length-verVistos)+')</span></button>':'')+'</section>';
  return h+'</div>'; }
function movsMontar(){
  var i=$('#mInfo'); if(i)i.onclick=modalMacro;
  var t=$('#mTodo'); if(t)t.onclick=function(){ var P=cobPend(); P.forEach(function(c){ cobUpd(c.id,{visto:true}); }); toast(P.length+' movimientos marcados como vistos'); };
  var mm=$('#mMas'); if(mm)mm.onclick=function(){ verVistos+=40; render(true); };
  $('#view').onclick=function(e){
    var b=e.target.closest('[data-m]'); if(!b)return; var it=b.closest('[data-cid]'), id=it.getAttribute('data-cid');
    var c=COB.find(function(x){return x.id===id;}); if(!c)return; var a=b.getAttribute('data-m');
    if(a==='visto'){ it.classList.add('leave'); setTimeout(function(){ cobUpd(id,{visto:true}); },180); }
    else if(a==='nover'){ cobUpd(id,{visto:false}); }
    else if(a==='contab'){ pasarAContab(c); }
    else if(a==='ver'){ verFila(c.asiento); }
    else if(a==='borrar'){ confirmar('¿Borrar el Bizum de '+c.de+' ('+eur(c.importe)+')?','Se borra de la lista de movimientos. Si ya está en contabilidad, esa fila se queda.','Borrar',function(){
      COB=COB.filter(function(x){return x.id!==id;}); render(true); window.DPCloud.deleteCobro(id).catch(function(){ toast('No se ha podido borrar.'); }); },true); }
  }; }
function pasarAContab(c){
  var d=new Date(Number(c.at)||Date.now());
  var m={id:uid(),_o:Date.now(),f:iso(d),r:S.cfg.bizumResp||S.cfg.defResp||S.cfg.resp[0]||'',m:'Ingreso',c:S.cfg.bizumCat||'Pedido',d:'Bizum · '+String(c.de||'').trim(),u:1,p:r2(num(c.importe)),n:'',src:c.id};
  pushUndo('pasar Bizum a contabilidad'); S.movs.push(m); save();
  cobUpd(c.id,{visto:true,asiento:m.id});
  toast('Ingreso añadido a contabilidad',{label:'Editar',fn:function(){ verFila(m.id,'d'); }}); }
function verFila(id,k){ if(!porId(id)){ toast('Esa fila ya no está en contabilidad.'); return; }
  F={q:'',m:'',c:'',r:'',d1:'',d2:''}; var m=porId(id); var L0=filtrados(), i=L0.findIndex(function(x){return x.id===id;}); if(i>=LIMITE)LIMITE=i+50;
  VIEW='tabla'; render(); setTimeout(function(){ flash(id); var tr=$('#ctB tr[data-id="'+id+'"]'); if(tr){ tr.scrollIntoView({block:'center',behavior:'smooth'}); if(k)enfocar({id:id,k:k}); } },60); }

/* Panel de conexión de MacroDroid (antes en Cobros), ahora en una ventana */
var URL_FN='https://yyezkumbjqnushwgqkzf.supabase.co/functions/v1/push-3dproject?accion=bizum';
var PASOS=['En MacroDroid, pulsa «Añadir macro».',
  'Disparador: Notificación → Notificación recibida → elige Revolut. En el texto, «Contiene»: te ha enviado.',
  'Acción: Petición HTTP, método POST, con la dirección y la cabecera de abajo.',
  'En «Cuerpo», tipo de contenido text/plain: con el botón de texto mágico inserta el título de la notificación ({not_title}), salta de línea e inserta el texto de la notificación ({notification}).',
  'Guarda la macro y permite a MacroDroid leer las notificaciones cuando lo pida.'];
function modal(html,onMount){ var bg=document.createElement('div'); bg.className='ct-modal-bg';
  bg.innerHTML='<div class="pf-modal" role="dialog" aria-modal="true">'+html+'</div>'; document.body.appendChild(bg);
  var prev=document.activeElement;
  function cerrar(){ bg.classList.add('out'); document.removeEventListener('keydown',kd); setTimeout(function(){ bg.remove(); try{ prev&&prev.focus(); }catch(e){} },170); }
  function kd(e){ if(e.key==='Escape')cerrar(); }
  document.addEventListener('keydown',kd);
  bg.addEventListener('click',function(e){ if(e.target===bg||e.target.closest('[data-close]'))cerrar(); });
  if(onMount)onMount(bg,cerrar); var f=bg.querySelector('[data-focus]')||bg.querySelector('button'); if(f)f.focus(); return cerrar; }
function confirmar(tit,txt,ok,fn,peligro){ modal('<div class="ct-modal-h"><h3>'+esc(tit)+'</h3></div>'+(txt?'<p class="pf-sub">'+esc(txt)+'</p>':'')+
  '<div class="ct-modal-a"><button type="button" class="pf-btn pf-btn--ghost" data-close data-focus>Cancelar</button><button type="button" class="pf-btn '+(peligro?'pf-btn--danger':'pf-btn--primary')+'" id="mOk">'+esc(ok)+'</button></div>',
  function(bg,cerrar){ bg.querySelector('#mOk').onclick=function(){ cerrar(); fn(); }; }); }
function modalMacro(){
  var clave='';
  modal('<div class="ct-modal-h"><h3>Conectar el móvil</h3><button type="button" class="ct-iconbtn sm" data-close aria-label="Cerrar">'+ico('x')+'</button></div>'+
    '<p class="pf-sub">MacroDroid reenvía a 3DProject la notificación de Revolut. Crea una sola macro con estos datos.</p>'+
    '<ol class="ct-steps">'+PASOS.map(function(p){return '<li>'+esc(p)+'</li>';}).join('')+'</ol>'+
    '<div class="ct-dato"><label>Dirección (URL), método POST</label><code id="kUrl">'+esc(URL_FN)+'</code><button type="button" class="pf-btn" data-copy="url">Copiar</button></div>'+
    '<div class="ct-dato"><label>Cabecera: nombre</label><code>x-clave</code><button type="button" class="pf-btn" data-copy="cab">Copiar</button></div>'+
    '<div class="ct-dato"><label>Cabecera: valor (tu clave; no la compartas)</label><code id="kClave">Cargando…</code><button type="button" class="pf-btn" data-copy="clave">Copiar</button></div>'+
    '<div class="ct-modal-a"><button type="button" class="pf-btn pf-btn--danger" id="kNueva">Generar una clave nueva</button><button type="button" class="pf-btn pf-btn--primary" data-close data-focus>Listo</button></div>',
  function(bg){
    var D=window.DPCloud, kc=bg.querySelector('#kClave');
    if(D&&D.claveCobros&&cobEstado==='ok'){ D.claveCobros().then(function(k){ clave=k; kc.textContent='••••••••••••'+k.slice(-4); }).catch(function(){ kc.textContent='No se ha podido cargar.'; }); }
    else kc.textContent='Inicia sesión con tu cuenta para ver la clave.';
    $$('[data-copy]',bg).forEach(function(b){ b.onclick=function(){ var w=b.getAttribute('data-copy'), t=w==='url'?URL_FN:w==='cab'?'x-clave':clave; if(!t)return;
      navigator.clipboard.writeText(t).then(function(){ b.textContent='Copiado'; },function(){ b.textContent='Cópialo a mano'; if(w==='clave')kc.textContent=t; });
      setTimeout(function(){ b.textContent='Copiar'; },2000); }; });
    bg.querySelector('#kNueva').onclick=function(){ if(!confirm('La clave actual dejará de funcionar y tendrás que pegar la nueva en MacroDroid. ¿Continuar?'))return;
      D.claveCobros(true).then(function(k){ clave=k; kc.textContent='••••••••••••'+k.slice(-4); toast('Clave nueva generada: cópiala en MacroDroid.'); }).catch(function(){ kc.textContent='No se ha podido generar.'; }); };
  }); }

/* ════════════════ CONFIGURACIÓN ════════════════ */
function lista(tipo,tit,desc){ var L=S.cfg[tipo], uso={}; S.movs.forEach(function(m){ var v=tipo==='resp'?m.r:m.c; uso[v]=(uso[v]||0)+1; });
  return '<article class="pf-card"><h2 class="pf-card-h">'+tit+'</h2><p class="pf-sub">'+desc+'</p><div class="ct-tags">'+
    L.map(function(v,i){ return '<div class="ct-tag"><input class="pf-input" data-l="'+tipo+'" data-i="'+i+'" value="'+esc(v)+'" aria-label="Nombre"><small>'+(uso[v]||0)+((uso[v]||0)===1?' fila':' filas')+'</small><button type="button" class="ct-rb del" data-ldel="'+tipo+'" data-i="'+i+'" aria-label="Quitar '+esc(v)+'">'+ico('del')+'</button></div>'; }).join('')+
    '</div><form class="ct-add" data-ladd="'+tipo+'"><input class="pf-input" placeholder="Añadir…" aria-label="Nuevo valor"><button type="submit" class="pf-btn">'+ico('plus')+'<span>Añadir</span></button></form></article>'; }
function vCfg(){
  var c=S.cfg, imp=S.importado;
  var h='<div class="ct-head"><div><h1 class="pf-h1">Configuración</h1><p class="pf-sub">Listas desplegables, valores por defecto y tus datos.</p></div></div>';
  h+='<div class="pf-grid" style="--pf-min:280px">'+lista('resp','Responsables','Al renombrar uno se actualizan también sus filas.')+lista('cat','Categorías','Al renombrar una se actualizan también sus filas.');
  h+='<article class="pf-card"><h2 class="pf-card-h">Valores por defecto</h2><p class="pf-sub">Se usan al crear filas nuevas y al pasar un Bizum a contabilidad.</p><div class="ct-form">'+
    '<label class="pf-field"><span>Responsable de filas nuevas</span><select class="pf-select" data-cfg="defResp">'+opts(c.resp,c.defResp)+'</select></label>'+
    '<label class="pf-field"><span>Modalidad de filas nuevas</span><select class="pf-select" data-cfg="defMod">'+opts(MODS,c.defMod)+'</select></label>'+
    '<label class="pf-field"><span>Categoría de filas nuevas</span><select class="pf-select" data-cfg="defCat">'+opts(c.cat,c.defCat)+'</select></label>'+
    '<label class="pf-field"><span>Responsable de los Bizum</span><select class="pf-select" data-cfg="bizumResp">'+opts(c.resp,c.bizumResp)+'</select></label>'+
    '<label class="pf-field"><span>Categoría de los Bizum</span><select class="pf-select" data-cfg="bizumCat">'+opts(c.cat,c.bizumCat)+'</select></label>'+
    '</div></article>';
  h+='<article class="pf-card"><h2 class="pf-card-h">Tus datos</h2><p class="pf-sub">'+(imp?'Hoja importada el '+fmtTs(imp.at)+' ('+esc(imp.file)+', '+imp.filas+' filas).':'Importa tu hoja de Excel (columnas FECHA, RESPONSABLE, MODALIDAD, CATEGORÍA, DESCRIPCIÓN, UNIDADES, PRECIO, COMENTARIOS).')+'</p>'+
    '<div class="ct-drop" id="cDrop" role="button" tabindex="0">'+ico('file')+'<b style="color:var(--t1)">Importar Excel</b><span class="ct-hint">Pulsa o arrastra aquí el archivo .xlsx. Antes de guardar verás un resumen.</span></div>'+
    '<div class="ct-head-a"><button type="button" class="pf-btn" id="cExp">'+ico('dl')+'<span>Exportar Excel</span></button>'+(S.movs.length?'<button type="button" class="pf-btn pf-btn--danger" id="cBorrar">'+ico('del').replace('<svg','<svg width="15" height="15"')+'<span>Borrar todos los movimientos</span></button>':'')+'</div></article>';
  h+='</div>'; return h; }
function cfgMontar(){
  var V=$('#view');
  $$('[data-cfg]',V).forEach(function(s){ s.onchange=function(){ S.cfg[s.getAttribute('data-cfg')]=s.value; NUEVO=null; save(); toast('Guardado'); }; });
  $$('input[data-l]',V).forEach(function(inp){ inp.onchange=function(){ var t=inp.getAttribute('data-l'), i=+inp.getAttribute('data-i'), viejo=S.cfg[t][i], nuevo=inp.value.trim();
    if(!nuevo){ inp.value=viejo; return; } if(nuevo===viejo)return;
    if(S.cfg[t].some(function(x,j){ return j!==i&&norm(x)===norm(nuevo); })){ toast('Ya existe «'+nuevo+'».'); inp.value=viejo; return; }
    pushUndo('renombrar '+viejo); S.cfg[t][i]=nuevo; var n=0;
    S.movs.forEach(function(m){ var k=t==='resp'?'r':'c'; if(m[k]===viejo){ m[k]=nuevo; n++; } });
    ['defResp','bizumResp','defCat','bizumCat'].forEach(function(k){ if(S.cfg[k]===viejo)S.cfg[k]=nuevo; });
    NUEVO=null; save(); render(true); toast('«'+viejo+'» → «'+nuevo+'»'+(n?' en '+n+' filas':'')); }; });
  $$('[data-ldel]',V).forEach(function(b){ b.onclick=function(){ var t=b.getAttribute('data-ldel'), i=+b.getAttribute('data-i'), v=S.cfg[t][i];
    if(S.cfg[t].length<=1){ toast('Debe quedar al menos uno.'); return; }
    S.cfg[t].splice(i,1); ['defResp','bizumResp'].forEach(function(k){ if(t==='resp'&&S.cfg[k]===v)S.cfg[k]=S.cfg.resp[0]; }); ['defCat','bizumCat'].forEach(function(k){ if(t==='cat'&&S.cfg[k]===v)S.cfg[k]=S.cfg.cat[0]; });
    NUEVO=null; save(); render(true); toast('«'+v+'» quitado de la lista (sus filas no cambian)'); }; });
  $$('[data-ladd]',V).forEach(function(f){ f.onsubmit=function(e){ e.preventDefault(); var t=f.getAttribute('data-ladd'), inp=f.querySelector('input'), v=inp.value.trim(); if(!v)return;
    if(S.cfg[t].some(function(x){return norm(x)===norm(v);})){ toast('Ya existe «'+v+'».'); return; }
    S.cfg[t].push(v); NUEVO=null; save(); render(true); var n=$('[data-ladd="'+t+'"] input'); if(n)n.focus(); toast('Añadido «'+v+'»'); }; });
  var d=$('#cDrop'), fi=$('#fileXlsx');
  d.onclick=function(){ fi.value=''; fi.click(); }; d.onkeydown=function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); d.click(); } };
  d.ondragover=function(e){ e.preventDefault(); d.classList.add('over'); }; d.ondragleave=function(){ d.classList.remove('over'); };
  d.ondrop=function(e){ e.preventDefault(); d.classList.remove('over'); var f=e.dataTransfer.files&&e.dataTransfer.files[0]; if(f)importar(f); };
  $('#cExp').onclick=exportar;
  var cb=$('#cBorrar'); if(cb)cb.onclick=function(){ confirmar('¿Borrar los '+S.movs.length+' movimientos?','Se puede deshacer desde la pestaña Contabilidad mientras no recargues la página. Exporta antes una copia si tienes dudas.','Borrar todo',function(){ pushUndo('borrar todo'); S.movs=[]; save(); render(true); toast('Movimientos borrados',{label:'Deshacer',fn:deshacer}); },true); };
}
$('#fileXlsx').addEventListener('change',function(e){ var f=e.target.files&&e.target.files[0]; if(f)importar(f); });

/* ───────────── Excel: importar / exportar (SheetJS, se carga al usarlo) ───────────── */
var _xlsxP=null;
function xlsxLib(){ if(window.XLSX)return Promise.resolve(window.XLSX); if(_xlsxP)return _xlsxP;
  _xlsxP=new Promise(function(ok,ko){ var s=document.createElement('script'); s.src='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
    s.onload=function(){ ok(window.XLSX); }; s.onerror=function(){ _xlsxP=null; ko(new Error('No se ha podido cargar el lector de Excel.')); }; document.head.appendChild(s); });
  return _xlsxP; }
function diasMes(y,m){ return new Date(y,m,0).getDate(); }
/* Limpieza pedida por Iván: espacios sobrantes, fechas imposibles (29/02/2026 → 28/02/2026),
   años mal tecleados (2'26 → 2026; años anteriores al negocio → año de la fila anterior). */
function limpiarFecha(v,prev,notas,fila){
  var y,m,d, orig=v;
  if(v instanceof Date&&!isNaN(v)){ var t=new Date(v.getTime()+12*3600e3); y=t.getFullYear(); m=t.getMonth()+1; d=t.getDate(); }
  else if(typeof v==='number'&&isFinite(v)){ var t2=new Date(Math.round((v-25569)*864e5)+12*3600e3); y=t2.getUTCFullYear(); m=t2.getUTCMonth()+1; d=t2.getUTCDate(); }
  else { var s=String(v==null?'':v).trim().replace(/['’´`]/g,'0'); var r=s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/)||null, r2=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if(r){ d=+r[1]; m=+r[2]; y=+r[3]; if(y<100)y+=2000; } else if(r2){ y=+r2[1]; m=+r2[2]; d=+r2[3]; }
    else { notas.push('Fila '+fila+': fecha «'+String(orig)+'» ilegible → '+(prev?fmtF(prev):'hoy')); return prev||hoy(); }
    if(typeof orig==='string'&&/['’´`]/.test(orig))notas.push('Fila '+fila+': fecha «'+orig+'» → '+pad(d)+'/'+pad(m)+'/'+y); }
  if(m<1||m>12){ notas.push('Fila '+fila+': mes imposible en «'+String(orig)+'» → '+(prev?fmtF(prev):'hoy')); return prev||hoy(); }
  var py=prev?+prev.slice(0,4):null;
  if(y<2024&&py){ notas.push('Fila '+fila+': año '+y+' → '+py+' (como la fila anterior)'); y=py; }
  var dm=diasMes(y,m); if(d>dm){ notas.push('Fila '+fila+': «'+(orig instanceof Date?fmtF(iso(orig)):String(orig))+'» no existe → '+pad(dm)+'/'+pad(m)+'/'+y); d=dm; }
  if(d<1)d=1;
  return y+'-'+pad(m)+'-'+pad(d); }
function canon(v,lista){ var s=String(v==null?'':v).replace(/\s+/g,' ').trim(); if(!s)return ''; var n=norm(s);
  for(var i=0;i<lista.length;i++) if(norm(lista[i])===n)return lista[i]; return s; }
function leerHoja(XLSX,wb){
  // la hoja buena es la que tiene FECHA, MODALIDAD y PRECIO en la cabecera (prioriza «GENERAL»)
  var nombres=wb.SheetNames.slice().sort(function(a,b){ return (/general/i.test(b)?1:0)-(/general/i.test(a)?1:0); });
  for(var i=0;i<nombres.length;i++){ var A=XLSX.utils.sheet_to_json(wb.Sheets[nombres[i]],{header:1,raw:true,defval:null});
    for(var r=0;r<Math.min(A.length,10);r++){ var cab=(A[r]||[]).map(norm);
      if(cab.indexOf('fecha')>-1&&cab.indexOf('modalidad')>-1&&cab.indexOf('precio')>-1)return {hoja:nombres[i],filas:A,cab:cab,r0:r}; } }
  return null; }
function importar(file){
  toast('Leyendo «'+file.name+'»…');
  xlsxLib().then(function(XLSX){ return file.arrayBuffer().then(function(buf){ return XLSX.read(buf,{type:'array',cellDates:true}); }).then(function(wb){
    var H=leerHoja(XLSX,wb); if(!H){ toast('No encuentro una hoja con las columnas FECHA, MODALIDAD y PRECIO.'); return; }
    procesarHoja(file.name,H);
  }); }).catch(function(e){ console.warn(e); toast((e&&e.message)||'No se ha podido leer el archivo.'); }); }
/* Revisa las filas de la hoja (H = {hoja, filas, cab, r0}), aplica la limpieza y pide confirmación. */
function procesarHoja(fname,H){
    var col=function(n){ return H.cab.indexOf(n); };
    var ix={f:col('fecha'),r:col('responsable'),m:col('modalidad'),c:col('categoria'),d:col('descripcion'),u:col('unidades'),p:col('precio'),n:col('comentarios')};
    var notas=[], filas=[], prev=null, espacios=0, resp=S.cfg.resp.slice(), cat=S.cfg.cat.slice(), nuevasR=[], nuevasC=[];
    for(var r=H.r0+1;r<H.filas.length;r++){ var R=H.filas[r]||[];
      var vacia=[ix.f,ix.m,ix.d,ix.p].every(function(i){ return i<0||R[i]==null||String(R[i]).trim()===''; }); if(vacia)continue;
      if(R[ix.f]==null||String(R[ix.f]).trim()===''){ notas.push('Fila '+(r+1)+': sin fecha, se omite'); continue; }
      ['r','m','c','d','n'].forEach(function(k){ var v=ix[k]>-1?R[ix[k]]:null; if(typeof v==='string'&&v!==v.replace(/\s+/g,' ').trim())espacios++; });
      var f=limpiarFecha(R[ix.f],prev,notas,r+1); prev=f;
      var mod=canon(R[ix.m],MODS); if(MODS.indexOf(mod)<0){ var nm=norm(mod); mod=/^ingres/.test(nm)?'Ingreso':/^gast/.test(nm)?'Gasto':mod; if(MODS.indexOf(mod)<0){ notas.push('Fila '+(r+1)+': modalidad «'+mod+'» desconocida → Gasto'); mod='Gasto'; } }
      var rr=canon(ix.r>-1?R[ix.r]:'',resp); if(rr&&resp.indexOf(rr)<0){ resp.push(rr); nuevasR.push(rr); }
      var cc=canon(ix.c>-1?R[ix.c]:'',cat); if(cc&&cat.indexOf(cc)<0){ cat.push(cc); nuevasC.push(cc); }
      var u=ix.u>-1?R[ix.u]:''; u=(u==null||String(u).trim()==='')?'':num(u);
      filas.push({id:uid()+r,_o:r,f:f,r:rr,m:mod,c:cc,d:String(ix.d>-1&&R[ix.d]!=null?R[ix.d]:'').replace(/\s+/g,' ').trim(),u:u,p:r2(num(ix.p>-1?R[ix.p]:0)),n:String(ix.n>-1&&R[ix.n]!=null?R[ix.n]:'').replace(/\s+/g,' ').trim()}); }
    if(!filas.length){ toast('La hoja no tiene filas con datos.'); return; }
    var ti=0,tg=0; filas.forEach(function(m){ if(m.m==='Ingreso')ti+=m.p; else tg+=m.p; });
    var resumen='<ul>'+(espacios?'<li>'+espacios+' celdas con espacios sobrantes corregidas (p. ej. «Ingreso »).</li>':'')+
      notas.map(function(n){return '<li>'+esc(n)+'</li>';}).join('')+
      (nuevasR.length?'<li>Responsables nuevos: '+esc(nuevasR.join(', '))+'</li>':'')+(nuevasC.length?'<li>Categorías nuevas: '+esc(nuevasC.join(', '))+'</li>':'')+'</ul>';
    var hay=S.movs.length;
    modal('<div class="ct-modal-h"><h3>Importar «'+esc(fname)+'»</h3><button type="button" class="ct-iconbtn sm" data-close aria-label="Cerrar">'+ico('x')+'</button></div>'+
      '<p class="pf-sub">Hoja «'+esc(H.hoja)+'»: <b>'+filas.length+' filas</b>. Ingresos <b class="ct-in">'+eur(ti)+'</b>, gastos <b class="ct-out">'+eur(tg)+'</b>, balance <b>'+eurS(ti-tg)+'</b>.</p>'+
      ((espacios||notas.length||nuevasR.length||nuevasC.length)?'<div><div class="pf-label" style="margin-bottom:6px">Correcciones aplicadas</div><div class="ct-report">'+resumen+'</div></div>':'')+
      (hay?'<p class="pf-sub">Ya tienes '+hay+' movimientos. Elige si quieres sustituirlos o añadir estos a continuación.</p>':'')+
      '<div class="ct-modal-a"><button type="button" class="pf-btn pf-btn--ghost" data-close>Cancelar</button>'+(hay?'<button type="button" class="pf-btn" id="iAdd">Añadir</button><button type="button" class="pf-btn pf-btn--danger" id="iRep">Sustituir</button>':'<button type="button" class="pf-btn pf-btn--primary" id="iRep" data-focus>Importar</button>')+'</div>',
    function(bg,cerrar){
      function hacer(sustituir){ pushUndo('importar hoja'); S.movs=sustituir?filas:S.movs.concat(filas); S.cfg.resp=resp; S.cfg.cat=cat;
        S.importado={at:Date.now(),file:fname,filas:filas.length}; NUEVO=null; save(); cerrar(); VIEW='dash'; render(); toast(filas.length+' filas importadas'); }
      var a=bg.querySelector('#iAdd'); if(a)a.onclick=function(){ hacer(false); };
      bg.querySelector('#iRep').onclick=function(){ hacer(true); };
    });
}
/* Importación por enlace privado: contabilidad.html#importar=<hoja comprimida (deflate-raw, base64url)>.
   El fragmento (#…) nunca sale del navegador: los datos no pasan por el servidor ni por el repositorio. */
function importarDeEnlace(){
  var m=/[#&]importar=([A-Za-z0-9_-]+)/.exec(location.hash||''); if(!m)return;
  if(LOCAL){ toast('Inicia sesión en 3DProject y vuelve a abrir el enlace para importar la hoja en tu cuenta.'); return; }
  try{ history.replaceState(null,'',location.pathname+location.search); }catch(e){}
  if(!window.DecompressionStream){ toast('Este navegador no puede abrir el enlace de importación: usa Configuración → Importar Excel.'); return; }
  var b64=m[1].replace(/-/g,'+').replace(/_/g,'/'); while(b64.length%4)b64+='=';
  var bin=atob(b64), u8=new Uint8Array(bin.length); for(var i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);
  new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text().then(function(txt){
    var d=JSON.parse(txt); var A=d.filas; var cab=(A[0]||[]).map(norm);
    VIEW='cfg'; render();
    procesarHoja(d.nombre||'hoja',{hoja:d.hoja||'',filas:A,cab:cab,r0:0});
  }).catch(function(e){ console.warn(e); toast('El enlace de importación está dañado.'); }); }
function exportar(){
  if(!S.movs.length){ toast('No hay movimientos que exportar.'); return; }
  xlsxLib().then(function(XLSX){
    var L=S.movs.slice().sort(function(a,b){ return a.f<b.f?-1:a.f>b.f?1:(a._o||0)-(b._o||0); });
    var A=[['FECHA','RESPONSABLE','MODALIDAD','CATEGORÍA','DESCRIPCIÓN','UNIDADES','PRECIO','COMENTARIOS']];
    L.forEach(function(m){ var p=m.f.split('-'); A.push([new Date(+p[0],+p[1]-1,+p[2]),m.r,m.m,m.c,m.d,m.u===''?null:m.u,num(m.p),m.n||null]); });
    var ws=XLSX.utils.aoa_to_sheet(A,{cellDates:true,dateNF:'dd/mm/yyyy'}); ws['!cols']=[{wch:11},{wch:13},{wch:10},{wch:14},{wch:44},{wch:9},{wch:10},{wch:24}];
    var st=stats(), B=[['MES','INGRESOS','GASTOS','BALANCE']];
    Object.keys(st.meses).sort().forEach(function(k){ var M=st.meses[k]; B.push([MESES_L[+k.slice(5)-1]+' '+k.slice(0,4),r2(M.i),r2(M.g),r2(M.i-M.g)]); });
    B.push([]); B.push(['TOTAL',r2(st.inT),r2(st.outT),r2(st.inT-st.outT)]);
    var ws2=XLSX.utils.aoa_to_sheet(B); ws2['!cols']=[{wch:16},{wch:12},{wch:12},{wch:12}];
    var wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Contabilidad'); XLSX.utils.book_append_sheet(wb,ws2,'Resumen mensual');
    XLSX.writeFile(wb,'Contabilidad SILAB3D '+hoy()+'.xlsx'); toast('Excel exportado');
  }).catch(function(e){ toast((e&&e.message)||'No se ha podido exportar.'); }); }

/* ───────────── arranque: nube (con sesión) o este navegador ───────────── */
function boot(st){ S=fixState(st); if(!S.cobrosCorte){ S.cobrosCorte=Date.now(); save(); } loaded=true; render(); importarDeEnlace(); }
function applyRemote(d){
  if(!loaded){ if(d&&d.data){ myTs=d.updated||0; boot(d.data); }
    else { var loc=null; try{ loc=JSON.parse(localStorage.getItem(SK)); }catch(e){} boot(loc&&loc.data?loc.data:null); save(); }
    return; }
  if(!d||!d.data||(d.updated||0)<=myTs)return;
  myTs=d.updated; S=fixState(d.data);
  var a=document.activeElement; if(a&&a.closest&&a.closest('#ctT')){ var once=function(){ a.removeEventListener('blur',once); setTimeout(function(){ render(true); },0); }; a.addEventListener('blur',once); }
  else render(true); }
function startLocal(motivo){ if(loaded)return; LOCAL=true; console.info('[Contabilidad] modo local ('+motivo+')');
  var loc=null; try{ loc=JSON.parse(localStorage.getItem(SK)); }catch(e){} boot(loc&&loc.data?loc.data:null);
  cobEstado='sinCuenta'; render(true); }
function startCloud(){
  var D=window.DPCloud, sub=false, cobSub=false, t=null;
  D.onAuth(function(u){
    if(!u){ if(!loaded)t=setTimeout(function(){ startLocal('sin sesión'); },1500); return; }
    clearTimeout(t);
    if(LOCAL){ location.reload(); return; }
    if(!sub){ sub=true; cloudOK=true; if(D.watchState)D.watchState(CK,applyRemote); else D.loadState(CK).then(function(x){ applyRemote(x?{data:x,updated:Date.now()}:null); }); }
    if(!cobSub){ cobSub=true;
      if(!u.email){ cobEstado='sinCuenta'; render(true); return; }
      D.watchCobros(function(lista){ COB=lista; cobEstado='ok'; badge(); if(loaded&&(VIEW==='movs'||VIEW==='dash'))render(true); },function(){ cobEstado='error'; render(true); }); }
  });
  if(!D.configured)startLocal('Firebase sin configurar');
}
var w=0;(function c(){ if(window.DPCloud&&window.DPCloud.onAuth)startCloud(); else if(w<8000){ w+=150; setTimeout(c,150); } else startLocal('sin conexión con Firebase'); })();
})();
