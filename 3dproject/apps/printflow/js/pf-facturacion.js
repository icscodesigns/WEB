/* ============================================================================
   PrintFlow · pestaña «Facturación»
   ----------------------------------------------------------------------------
   Nacido del porte de 3DBilling (apps/3dbilling/3dbilling.html). Tres tipos
   de documento: Presupuesto (una sola tarifa, con validez, entrega, anticipo y
   QR para aceptarlo), Recibo (pagos, estado y QR de seguimiento) y Ticket de
   recibo de venta (80 mm). Numeración P-, R- y T-AAAA-NNN; los documentos
   antiguos «SL-…» conservan su número. El PDF lo dibuja js/pf-doc-pdf.js con
   texto real. Cabeceras, frases y presets funcionan como en 3DBilling.

   Interfaz (contrato con printflow.html):
     window.PFFacturacion = {
       mount(el, api)          pinta la pestaña dentro de el
       renderSettings(el, api) pinta los ajustes de Facturación (Configuración)
       importLines({docType, client, lines}[, api])
                               crea un documento con las líneas que envía
                               Pedidos (mismo formato que dp3-billing-import)
       setApi(api), refresh()  opcionales
     }
     api = { getBilling(), setBilling(obj), save(), toast(msg,color), theme() }
   El estado ({receipts, presets, seq, cur, phrasePresets}) vive en
   state.billing del estado 'printflow_app'.
   ========================================================================== */
(function(){
  'use strict';
  if(window.PFFacturacion) return;

  var API=null;            /* api del contrato */
  var S=null;              /* estado de facturación (referencia a state.billing) */
  var root=null;           /* contenedor de la pestaña montada */
  var setRoot=null;        /* contenedor de los ajustes montados */
  var pending=[];          /* importaciones recibidas antes de tener api */
  var billView='dash', billExp={r:true,p:true,t:true};
  var dockSecOpen={modalidad:true,nombre:true,cabecera:true,frases:true};
  var pfLogo='', setLogo='';
  var saveT=null;
  var SITE_JS=(document.currentScript&&document.currentScript.src)||new URL('js/pf-facturacion.js',location.href).href;
  var BOUND='_facBound'+Math.random().toString(36).slice(2,8);

  var DEFAULT_TERMS='Nuestros términos y condiciones generales están disponibles en silab3d.com y se aplican a este documento.';
  var ANTRES_TPL='Se requiere el abono de {anticipo} como anticipo para iniciar la producción; la diferencia de {resto} se abonará como límite en el momento de la entrega.';
  var IC_DASH='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>';
  var IC_DOC='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>';
  var IC_PLUS='<svg width="13" height="13" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M6 1v10M1 6h10" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>';
  var IC_PLUS_S='<svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M6 1v10M1 6h10" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
  var IC_DUP='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
  var IC_PDF='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v8H6z"/></svg>';
  var IC_CAR='<svg class="fac-car" width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M4.5 2.5L8 6l-3.5 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /* ── estado ─────────────────────────────────────────────────────────── */
  function setApi(api){ if(api&&typeof api.getBilling==='function') API=api; }
  function ensureState(){
    if(!API) return false;
    var b=null; try{ b=API.getBilling(); }catch(e){}
    if(!b||typeof b!=='object'){ b={receipts:[],presets:[],seq:0,cur:null,phrasePresets:[]}; try{ API.setBilling(b); }catch(e){} }
    S=b; normBilling(); return true;
  }
  /* normBilling() + las comprobaciones de load() de 3DBilling */
  function normBilling(){ if(!Array.isArray(S.receipts))S.receipts=[]; if(!Array.isArray(S.presets))S.presets=[]; if(typeof S.seq!=='number')S.seq=0; if(!S.cur||!S.receipts.filter(function(r){return r.id===S.cur;})[0])S.cur=(S.receipts[0]&&S.receipts[0].id)||null; if(!Array.isArray(S.phrasePresets))S.phrasePresets=[]; }
  function save(){
    if(!API||!S) return;
    try{ API.setBilling(S); }catch(e){}
    clearTimeout(saveT); saveT=setTimeout(flush,350);
  }
  function flush(){ clearTimeout(saveT); saveT=null; try{ if(API&&API.save) API.save(); }catch(e){} }
  window.addEventListener('pagehide',function(){ if(saveT) flush(); });
  document.addEventListener('visibilitychange',function(){ if(document.visibilityState==='hidden'&&saveT) flush(); });
  function toast(msg,color){ try{ if(API&&API.toast){ API.toast(msg,color); return; } }catch(e){} try{ console.info('[Facturación]',msg); }catch(e){} }

  /* ── utilidades (idénticas a 3DBilling) ─────────────────────────────── */
  function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,6);}
  function grow(el){ el.style.height='auto'; el.style.height=(el.scrollHeight)+'px'; }
  function eur(n){ n=Number(n)||0; return n.toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2})+' €'; }
  function esc(s){var d=document.createElement('div');d.appendChild(document.createTextNode(s==null?'':String(s)));return d.innerHTML;}
  function preset(id){ return S.presets.filter(function(p){return p.id===id;})[0] || S.presets[0] || {company:'SILAB3D',slogan:'',logo:''}; }
  function cur(){ return S.receipts.filter(function(r){return r.id===S.cur;})[0] || null; }
  function lnUnits(l){ var u=l&&l.units; if(u===''||u==null)return 1; var n=Number(String(u).replace(',','.').replace(/[^0-9.\-]/g,'')); return isNaN(n)?1:n; }
  function lnAmount(l){ var a=Number(String((l&&l.amount!=null)?l.amount:'').replace(',','.').replace(/[^0-9.\-]/g,'')); return isNaN(a)?0:a; }
  function lineImporte(l){ return lnAmount(l)*lnUnits(l); }
  function total(r){ var t=0; (r.lines||[]).forEach(function(l){ t+=lineImporte(l); }); return t; }
  function todayISO(){ var d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
  var PREFIX={Presupuesto:'P',Recibo:'R',Ticket:'T'};
  var METHODS=['Bizum','Efectivo','Transferencia','Tarjeta'];
  var VALID_DAYS=15, ADVANCE_FROM=15; /* términos: anticipo en pedidos de más de 15 € */
  function typeOf(r){ return PREFIX[r&&r.docType]?r.docType:'Recibo'; }
  /* Igual que los pedidos de la Calculadora (S3D-XXXXXX): letra del tipo y 6 caracteres al azar, sin 0/O ni 1/I. */
  var ID_CHARS='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function nextNumber(type){
    var pre=(PREFIX[type]||'R')+'-', n;
    do{ n=pre; for(var i=0;i<6;i++) n+=ID_CHARS.charAt(Math.floor(Math.random()*ID_CHARS.length)); }
    while(S.receipts.some(function(r){ return r.number===n; }));
    return n;
  }
  function addDays(iso,n){ var p=String(iso||todayISO()).split('-'); var d=new Date(+p[0],+p[1]-1,+p[2]+n); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
  function dmy(iso){ var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso||'')); return m?m[3]+'/'+m[2]+'/'+m[1]:''; }
  function cents(n){ return Math.round((Number(n)||0)*100)/100; }
  function money(v){ var t=String(v==null?'':v).trim(); if(t==='')return ''; var n=Number(t.replace(',','.')); return isNaN(n)?t:n.toFixed(2).replace('.',','); }
  function payments(r){ return Array.isArray(r.payments)?r.payments:[]; }
  function paid(r){ return cents(payments(r).reduce(function(a,p){ return a+lnAmount(p); },0)); }
  function owed(r){ return cents(total(r)-paid(r)); }
  function hasAdvance(r){ var t=total(r); if(r.advance===true) return t>0; return r.advance==='auto'&&t>ADVANCE_FROM; }
  function status(r){ if(!payments(r).length)return null; var q=owed(r); return q>0.004?{text:'Pago parcial',done:false}:{text:'Pagado',done:true}; }
  /* Crea un documento con los campos propios de su tipo. */
  function makeDoc(type,extra){
    var date=todayISO();
    var r={id:uid(),number:nextNumber(type),date:date,docType:type,presetId:(S.presets[0]&&S.presets[0].id)||'',
      notes:type==='Ticket'?[]:[{id:uid(),text:DEFAULT_TERMS,on:true}],client:{name:'',email:''},
      lines:[{name:'',desc:'',materials:'',units:1,amount:0}],created:Date.now()};
    for(var k in (extra||{})) r[k]=extra[k];
    initType(r);
    return r;
  }
  function initType(r){
    var t=typeOf(r);
    if(t==='Presupuesto'){ if(r.validUntil==null)r.validUntil=addDays(r.date,VALID_DAYS); if(r.delivery==null)r.delivery=''; if(r.advance==null)r.advance='auto'; }
    else { if(!Array.isArray(r.payments))r.payments=[]; if(t==='Ticket'&&!r.method)r.method='Bizum'; }
  }
  function q(sel){ return root?root.querySelector(sel):null; }
  function qa(sel){ return root?root.querySelectorAll(sel):[]; }
  function isNarrow(){ return !!(window.matchMedia&&window.matchMedia('(max-width:899px)').matches); }
  function mounted(){ return !!(root&&root.isConnected&&root.querySelector('.fac')); }

  /* ── documentos ─────────────────────────────────────────────────────── */
  function open(r){ S.receipts.unshift(r); S.cur=r.id; billView=null; save(); renderAll(); afterPick(); }
  function newReceipt(){ if(!S) return; billView=null; open(makeDoc('Recibo')); }
  function selectReceipt(id){ billView=null; S.cur=id; renderAll(); afterPick(); }
  function deleteReceipt(id){ if(!confirm('¿Eliminar este documento?'))return; S.receipts=S.receipts.filter(function(r){return r.id!==id;}); if(!S.deleted||typeof S.deleted!=='object')S.deleted={}; S.deleted[id]=Date.now(); if(S.cur===id)S.cur=(S.receipts[0]&&S.receipts[0].id)||null; save(); renderAll(); }
  function duplicateReceipt(){ var r=cur(); if(!r)return; var t=typeOf(r); var c=JSON.parse(JSON.stringify(r)); c.id=uid(); c.number=nextNumber(t); c.date=todayISO(); c.created=Date.now();
    if(t==='Presupuesto'){ c.validUntil=addDays(c.date,VALID_DAYS); c.delivery=''; } else { c.payments=[]; delete c.ref; }
    initType(c); open(c); toast('Documento duplicado: '+c.number,'#34D399'); }
  /* Presupuesto → recibo con las mismas líneas. Si ya existe, se abre (no se duplica el importe). */
  function receiptFromQuote(){
    var r=cur(); if(!r||typeOf(r)!=='Presupuesto')return;
    var ex=S.receipts.filter(function(x){ return x.docType!=='Presupuesto'&&x.ref===r.number; })[0];
    if(ex){ selectReceipt(ex.id); toast('Ya existe el recibo '+ex.number,'#34D399'); return; }
    var c=JSON.parse(JSON.stringify(r));
    var n=makeDoc('Recibo',{ref:r.number,client:c.client,lines:c.lines,title:c.title,tracking:c.tracking,presetId:c.presetId});
    open(n); toast('Recibo '+n.number+' creado: añade el pago recibido','#34D399');
  }
  /* Pedidos con doble tarifa: el importe de la línea es el de la urgente; el documento nombra solo esa. */
  function oneTariff(desc){
    var t=String(desc||'');
    if(!/Tarifa estándar:/.test(t)) return t;
    var m=/Tarifa estándar: ([^\n(]+)[^\n]*\nTarifa urgente: ([^\n(]+)[^\n]*/.exec(t);
    var same=m&&m[1].trim()===m[2].trim();
    return t.replace(/\n?Tarifa estándar:[^\n]*(\nTarifa urgente:[^\n]*)?/,same?'':'\nTarifa urgente').trim();
  }
  /* Igual que importFromCalc() de 3DBilling, pero recibiendo los datos directamente. */
  function doImport(p){
    if(!p||!Array.isArray(p.lines)||!p.lines.length) return null;
    var track='';
    var lines=p.lines.map(function(l){ var d=oneTariff(l.desc); var m=/(3DP-[A-Z0-9]{6,})/.exec(d); if(m&&!track&&p.lines.length===1){ track=m[1]; d=d.replace(/Nº 3DP-[A-Z0-9]+\n?/,'').trim(); }
      return {name:String(l.name||''),desc:d,materials:String(l.materials||''),units:(l.units==null?1:l.units),amount:(Number(l.amount)||0)}; });
    var r=makeDoc(p.docType==='Recibo'?'Recibo':'Presupuesto',{client:{name:(p.client&&p.client.name)||'',email:(p.client&&p.client.email)||''},lines:lines,tracking:track});
    S.receipts.unshift(r); S.cur=r.id; billView=null; save();
    return r;
  }
  function importLines(p,api){
    if(api) setApi(api);
    if(!p||!Array.isArray(p.lines)||!p.lines.length) return null;
    if(!ensureState()){ pending.push(p); return null; }
    var r=doImport(p);
    if(mounted()) renderAll();
    return r;
  }
  function drainImports(){
    var raw=null; try{ raw=sessionStorage.getItem('dp3-billing-import'); }catch(e){}
    if(raw){ try{ sessionStorage.removeItem('dp3-billing-import'); }catch(e){} var p=null; try{ p=JSON.parse(raw); }catch(e){} if(p) pending.push(p); }
    var list=pending; pending=[];
    list.forEach(function(p){ doImport(p); });
  }
  function toggleGrp(k){ billExp[k]=!billExp[k]; renderSidebar(); }
  function goDash(){ billView='dash'; renderAll(); afterPick(); }
  /* En pantallas estrechas la lista de documentos va encima: tras elegir, se pliega y se muestra la hoja. */
  function afterPick(){
    if(!isNarrow()) return;
    var d=q('.fac-side'); if(d&&d.tagName==='DETAILS') d.open=false;
    var m=q('.fac-main'); if(m&&m.scrollIntoView){ try{ m.scrollIntoView({block:'start',behavior:'smooth'}); }catch(e){ m.scrollIntoView(); } }
  }

  /* ── edición ────────────────────────────────────────────────────────── */
  function upd(field,val){ var r=cur(); if(!r)return; if(field==='client.name')r.client.name=val; else if(field==='client.email')r.client.email=val; else r[field]=val; save(); renderSidebar(); if(field==='title'||field==='method') renderSheet(true); }
  /* Cifras que dependen de las líneas y los pagos: se actualizan sin repintar la hoja. */
  function liveTotals(r){
    var tv=q('.fac-dt-value'); if(tv)tv.textContent=eur(total(r));
    var box=q('.fac-adv'); if(box)box.innerHTML=advanceHTML(r);
    var st=q('.fac-status-w'); if(st)st.innerHTML=statusHTML(r);
    var pd=q('.fac-pend'); if(pd)pd.textContent=eur(owed(r));
    var tk=q('.fac-tk-paid'); if(tk)tk.textContent=eur(total(r));
    var h=eur(total(r)*0.5); qa('.fac-dn-auto').forEach(function(el){ el.textContent=h; }); qa('.fac-dn-antres').forEach(function(el){ el.textContent=antResText(r); });
  }
  function updLine(i,field,val){ var r=cur(); if(!r||!r.lines[i])return; r.lines[i][field]=val; if(field==='amount'||field==='units'){ var ic=q('[data-imp="'+i+'"]'); if(ic)ic.textContent=eur(lineImporte(r.lines[i])); liveTotals(r); renderSidebar(); } save(); }
  function addLine(){ var r=cur(); if(!r)return; r.lines.push({name:'',desc:'',materials:'',units:1,amount:0}); save(); renderSheet(); }
  function removeLine(i){ var r=cur(); if(!r)return; r.lines.splice(i,1); if(!r.lines.length)r.lines.push({name:'',desc:'',materials:'',units:1,amount:0}); save(); renderSheet(); renderSidebar(); }
  /* Al cambiar de tipo, un número automático (P-, R-, T-) pasa a la serie nueva; los demás se respetan. */
  function setDocType(v){ var r=cur(); if(!r||!PREFIX[v]||v===typeOf(r))return; var old=typeOf(r);
    var auto=new RegExp('^'+PREFIX[old]+'-([A-HJ-NP-Z2-9]{6}|\\d{4}-\\d+)$').test(String(r.number||''));
    r.docType=v; if(auto) r.number=nextNumber(v);
    initType(r);
    (r.notes||[]).forEach(function(n){ if(n.text===DEFAULT_TERMS&&(v==='Ticket'||old==='Ticket')) n.on=v!=='Ticket'; });
    save(); renderAll(); }
  function addPayment(kind){ var r=cur(); if(!r)return; initType(r); var left=owed(r), amt=left, label=payments(r).length?'Resto':'Pago completo';
    if(kind==='advance'){ amt=billAntRes(total(r)).anticipo; label='Anticipo'; }
    if(!(amt>0)){ toast(total(r)>0?'No queda nada pendiente':'Añade primero el importe de las líneas','#FF6B8A'); return; }
    r.payments.push({id:uid(),date:todayISO(),method:'Bizum',label:label,amount:cents(amt)}); save(); renderSheet(); renderSidebar(); }
  function updPayment(i,k,v){ var r=cur(); if(!r||!payments(r)[i])return; r.payments[i][k]=v; save(); if(k==='amount')liveTotals(r); }
  function removePayment(i){ var r=cur(); if(!r)return; r.payments.splice(i,1); save(); renderSheet(); }
  function addPhrase(){ var r=cur(); if(!r)return; if(!Array.isArray(r.notes))r.notes=[]; r.notes.push({id:uid(),text:'',on:true}); save(); renderSheet(); }
  function setPhraseText(id,v){ var r=cur(); if(!r||!Array.isArray(r.notes))return; var n=r.notes.filter(function(x){return x.id===id;})[0]; if(n){ n.text=v; save(); } }
  function togglePhrase(id){ var r=cur(); if(!r||!Array.isArray(r.notes))return; var n=r.notes.filter(function(x){return x.id===id;})[0]; if(n){ n.on=!n.on; save(); renderSheet(); } }
  function delPhrase(id){ var r=cur(); if(!r)return; r.notes=(r.notes||[]).filter(function(x){return x.id!==id;}); save(); renderSheet(); }
  function addPhrasePct(){ var r=cur(); if(!r)return; if(!Array.isArray(r.notes))r.notes=[]; r.notes.push({id:uid(),text:'Importe a abonar (50% del total):',on:true,auto:'pct50'}); save(); renderSheet(); }
  function billAntRes(tt){ tt=Number(tt)||0; var resto=Math.floor((tt/2)/5)*5; if(resto<0)resto=0; var anticipo=Math.round((tt-resto)*100)/100; return {anticipo:anticipo,resto:resto}; }
  function antResText(r){ var ar=billAntRes(total(r)); return 'Se requiere el abono de '+eur(ar.anticipo)+' como anticipo para iniciar la producción; la diferencia de '+eur(ar.resto)+' se abonará como límite en el momento de la entrega.'; }
  function addPhraseAntRes(){ var r=cur(); if(!r)return; if(!Array.isArray(r.notes))r.notes=[]; r.notes.push({id:uid(),text:ANTRES_TPL,on:true,auto:'antres'}); save(); renderSheet(); }

  /* ── presets de cabecera y de frases ─────────────────────────────────── */
  function applyPreset(id){ var r=cur(); if(r){ r.presetId=id; save(); renderSheet(); } renderPresetList(); }
  function delPreset(id){ if(!confirm('¿Eliminar este preset?'))return; S.presets=S.presets.filter(function(p){return p.id!==id;}); S.receipts.forEach(function(r){ if(r.presetId===id)r.presetId=(S.presets[0]&&S.presets[0].id)||''; }); save(); renderPresetList(); if(mounted()) renderSheet(); renderSettingsBody(); }
  function presetDefault(id){ var i=-1; S.presets.forEach(function(p,k){ if(p.id===id)i=k; }); if(i<=0)return; var p=S.presets.splice(i,1)[0]; S.presets.unshift(p); save(); renderSettingsBody(); renderPresetList(); toast('«'+p.name+'» será la cabecera de los documentos nuevos','#34D399'); }
  function savePresetFrom(box,logo,done){
    var g=function(k){ var el=box.querySelector('[data-pf="'+k+'"]'); return el?el.value.trim():''; };
    var name=g('name'), company=g('company'), slogan=g('slogan');
    if(!name||!company){ alert('Pon al menos nombre del preset y empresa.'); return; }
    S.presets.push({id:uid(),name:name,company:company,slogan:slogan,logo:logo||''});
    save();
    box.querySelectorAll('[data-pf]').forEach(function(el){ el.value=''; });
    var pv=box.querySelector('.fac-prev'); if(pv) pv.textContent='—';
    if(done) done();
    renderPresetList(); renderSettingsBody();
    toast('Cabecera guardada','#34D399');
  }
  function savePhrasePreset(){ var r=cur(); if(!r)return; var notes=Array.isArray(r.notes)?r.notes:[]; if(!notes.length){ alert('Este documento no tiene frases que guardar.'); return; } var n=prompt('Nombre del preset de frases:'); if(n==null)return; n=n.trim(); if(!n)return; if(!Array.isArray(S.phrasePresets))S.phrasePresets=[]; S.phrasePresets.push({id:uid(),name:n,notes:notes.map(function(x){return {text:x.text,on:x.on!==false,auto:x.auto||null};})}); save(); renderPhrasePresetList(); openDockSec('frases'); renderSettingsBody(); }
  function applyPhrasePreset(id){ var r=cur(); if(!r)return; var pr=(S.phrasePresets||[]).filter(function(x){return x.id===id;})[0]; if(!pr)return; if((r.notes&&r.notes.length) && !confirm('Se reemplazarán las frases actuales del documento por el preset "'+pr.name+'". ¿Continuar?'))return; r.notes=(pr.notes||[]).map(function(x){return {id:uid(),text:x.text,on:x.on!==false,auto:x.auto||null};}); save(); renderSheet(); renderPhrasePresetList(); }
  function delPhrasePreset(id){ if(!Array.isArray(S.phrasePresets))return; var pr=S.phrasePresets.filter(function(x){return x.id===id;})[0]; if(!pr)return; if(!confirm('¿Eliminar el preset "'+pr.name+'"?'))return; S.phrasePresets=S.phrasePresets.filter(function(x){return x.id!==id;}); save(); renderPhrasePresetList(); renderSettingsBody(); }
  function openDockSec(k){ dockSecOpen[k]=true; var s=q('.fac-dock-sec[data-sec="'+k+'"]'); if(s){ s.classList.add('open'); var h=s.querySelector('.fac-dock-h'); if(h)h.setAttribute('aria-expanded','true'); } }
  function toggleDockSec(k){ dockSecOpen[k]=!dockSecOpen[k]; var s=q('.fac-dock-sec[data-sec="'+k+'"]'); if(s){ s.classList.toggle('open',!!dockSecOpen[k]); var h=s.querySelector('.fac-dock-h'); if(h)h.setAttribute('aria-expanded',dockSecOpen[k]?'true':'false'); } }
  function readLogo(input,cb){ var f=input.files&&input.files[0]; if(!f)return; var rd=new FileReader(); rd.onload=function(){ var raw=rd.result, im=new Image();
      im.onload=function(){ var k=Math.min(1,480/Math.max(im.naturalWidth,im.naturalHeight)); if(k>=1&&raw.length<120000){ cb(raw); return; } try{ var c=document.createElement('canvas'); c.width=Math.max(1,Math.round(im.naturalWidth*k)); c.height=Math.max(1,Math.round(im.naturalHeight*k)); c.getContext('2d').drawImage(im,0,0,c.width,c.height); var out=c.toDataURL('image/png'); cb(out.length<raw.length?out:raw); }catch(e){ cb(raw); } };
      im.onerror=function(){ cb(raw); }; im.src=raw; }; rd.readAsDataURL(f); }

  /* ── pintado ────────────────────────────────────────────────────────── */
  function shellHTML(){
    var narrow=isNarrow();
    var side=narrow
      ? '<details class="fac-side pf-card" open><summary class="fac-side-sum">'+IC_CAR+'<span>Documentos</span><b class="fac-side-n"></b></summary><div class="fac-btree"></div></details>'
      : '<aside class="fac-side pf-card" aria-label="Documentos"><div class="fac-btree"></div><div class="fac-side-chart"></div></aside>';
    return '<div class="fac">'
      +'<div class="fac-bar">'
        +'<div class="fac-bar-t"><h1 class="pf-h1">Facturación</h1><p class="pf-sub">Presupuestos, recibos y tickets con su PDF.</p></div>'
        +'<div class="fac-bar-a">'
          +'<button type="button" class="pf-btn pf-btn--ghost fac-doc-only fac-quote-only" data-act="to-receipt" title="Crear el recibo de este presupuesto">'+IC_DOC+'<span>Crear recibo</span></button>'
          +'<button type="button" class="pf-btn pf-btn--ghost fac-doc-only" data-act="dup" title="Duplicar">'+IC_DUP+'<span>Duplicar</span></button>'
          +'<button type="button" class="pf-btn pf-btn--ghost fac-doc-only" data-act="pdf" title="Abrir el documento en PDF">'+IC_PDF+'<span>PDF</span></button>'
          +'<button type="button" class="pf-btn pf-btn--primary" data-act="new">'+IC_PLUS+'<span>Nuevo recibo</span></button>'
        +'</div>'
      +'</div>'
      +'<div class="fac-grid">'
        +side
        +'<div class="fac-main"></div>'
        +'<aside class="fac-dock pf-card" aria-label="Ajustes del documento">'+dockHTML()+'</aside>'
      +'</div>'
    +'</div>';
  }
  function dockSec(k,title,body){
    var op=!!dockSecOpen[k];
    return '<div class="fac-dock-sec'+(op?' open':'')+'" data-sec="'+k+'">'
      +'<button type="button" class="fac-dock-h" data-act="dock-sec" data-k="'+k+'" aria-expanded="'+(op?'true':'false')+'">'+IC_CAR+'<span>'+title+'</span></button>'
      +'<div class="fac-dock-body">'+body+'</div></div>';
  }
  function dockHTML(){
    return '<div class="fac-dock-top">Ajustes del documento</div>'
      +dockSec('modalidad','Modalidad','<p class="fac-dock-sub">Presupuesto, recibo en A4 o ticket de venta de 80 mm.</p><select class="pf-select fac-dt-toggle" data-f="docType" aria-label="Modalidad"><option value="Presupuesto">Presupuesto</option><option value="Recibo">Recibo</option><option value="Ticket">Ticket de venta</option></select>')
      +dockSec('nombre','Nombre del documento','<p class="fac-dock-sub">Un título propio para identificarlo; se muestra junto a su número.</p><input class="pf-input" data-f="title" placeholder="Ej: Maqueta casa Javier" aria-label="Nombre del documento">')
      +dockSec('cabecera','Cabecera del documento','<p class="fac-dock-sub">Elige una cabecera para este documento o crea una nueva.</p><div class="fac-preset-list"></div>'
        +'<div class="fac-dock-form" data-form="dock">'
          +'<label class="pf-field">Nombre del preset<input class="pf-input" data-pf="name" placeholder="Ej: SILAB3D"></label>'
          +'<label class="pf-field">Empresa<input class="pf-input" data-pf="company" placeholder="SILAB3D"></label>'
          +'<label class="pf-field">Lema<input class="pf-input" data-pf="slogan" placeholder="INNOVACIÓN CAPA A CAPA"></label>'
          +'<div class="pf-field"><span>Logo</span><div class="fac-logo-up"><span class="fac-prev">—</span><button type="button" class="pf-btn pf-btn--ghost" data-act="logo-pick">Cargar…</button><input type="file" accept="image/*" class="fac-file" data-f="logo" hidden></div></div>'
          +'<button type="button" class="pf-btn pf-btn--primary fac-w100" data-act="preset-save">Guardar cabecera</button>'
        +'</div>')
      +dockSec('frases','Frases','<p class="fac-dock-sub">Guarda las frases del documento como preset y reutilízalas.</p><div class="fac-phrase-list"></div><button type="button" class="pf-btn pf-btn--primary fac-w100" data-act="phrase-save">Guardar frases actuales</button>');
  }
  function renderAll(){ if(!mounted())return; renderSidebar(); renderSheet(); }
  function renderSidebar(){
    var el=q('.fac-btree'); if(!el)return;
    var recs=S.receipts.filter(function(r){return typeOf(r)==='Recibo';});
    var tks=S.receipts.filter(function(r){return typeOf(r)==='Ticket';});
    var pres=S.receipts.filter(function(r){return typeOf(r)==='Presupuesto';});
    function leaf(r){ var on=(billView!=='dash'&&r.id===S.cur); return '<div class="fac-bitem fac-bitem--doc'+(on?' on':'')+'" role="button" tabindex="0" data-act="sel" data-id="'+esc(r.id)+'"'+(on?' aria-current="true"':'')+'><span class="fac-bic">'+IC_DOC+'</span><span class="fac-bi-main"><span class="fac-bi-l1"><span class="fac-bi-num">'+esc(r.number)+'</span>'+(String(r.title||'').trim()?('<span class="fac-bi-tt"> · '+esc(r.title)+'</span>'):'')+'</span><span class="fac-bi-l2"><span class="fac-bi-sub">'+esc(r.client&&r.client.name?r.client.name:'Sin cliente')+'</span><span class="fac-bi-tot">'+eur(total(r))+'</span></span></span><button type="button" class="fac-bi-del" data-act="del" data-id="'+esc(r.id)+'" title="Eliminar" aria-label="Eliminar '+esc(r.number)+'">✕</button></div>'; }
    function grp(title,key,arr){ var op=billExp[key]; var x='<button type="button" class="fac-bgrp'+(op?' op':'')+'" data-act="grp" data-k="'+key+'" aria-expanded="'+(op?'true':'false')+'">'+IC_CAR+'<span>'+title+'</span><span class="fac-bg-n">'+arr.length+'</span></button>'; if(op){ x+='<div class="fac-bgrp-list">'+(arr.length?arr.map(leaf).join(''):'<div class="fac-bgrp-empty">Ninguno</div>')+'</div>'; } return x; }
    var html='<div class="fac-bitem fac-bitem--dash'+(billView==='dash'?' on':'')+'" role="button" tabindex="0" data-act="dash"><span class="fac-bic">'+IC_DASH+'</span><span class="fac-bi-main"><span class="fac-bi-num">Panel</span></span></div>';
    html+=grp('Recibos','r',recs)+grp('Presupuestos','p',pres)+grp('Tickets','t',tks);
    var st=el.scrollTop; el.innerHTML=html; if(st) el.scrollTop=st;
    var n=q('.fac-side-n'); if(n) n.textContent=String(S.receipts.length);
    var fac=q('.fac'); if(fac) fac.toggleAttribute('data-nodocs',!S.receipts.length);
    var sc=q('.fac-side-chart'); if(sc) setChart(sc,6,'<p class="fac-side-chart-h">Últimos 6 meses</p>');
  }
  /* Al editar se repinta la barra lateral en cada tecla: si el gráfico ya está, solo se actualizan valores
     (las barras pasan de un alto a otro con transform; no vuelven a crecer desde cero). */
  function setChart(box,n,head){
    var lis=box.querySelectorAll('.fac-ch-m');
    if(lis.length!==n){ box.innerHTML=head+chartHTML(n); return; }
    var tmp=document.createElement('div'); tmp.innerHTML=chartHTML(n);
    var nl=tmp.querySelectorAll('.fac-ch-m');
    for(var i=0;i<n;i++){ var a=lis[i], b=nl[i]; if(a.className!==b.className)a.className=b.className; ['title','aria-label'].forEach(function(k){ if(a.getAttribute(k)!==b.getAttribute(k))a.setAttribute(k,b.getAttribute(k)); });
      var av=a.querySelector('.fac-ch-v'), bv=b.querySelector('.fac-ch-v'); if(av.textContent!==bv.textContent)av.textContent=bv.textContent;
      var al=a.querySelector('.fac-ch-l'), bl=b.querySelector('.fac-ch-l'); if(al.textContent!==bl.textContent)al.textContent=bl.textContent;
      var ai=a.querySelectorAll('i>b'), bi=b.querySelectorAll('i>b'); for(var j=0;j<ai.length;j++){ var v=bi[j].style.getPropertyValue('--v'); if(ai[j].style.getPropertyValue('--v')!==v)ai[j].style.setProperty('--v',v); } }
  }
  /* Facturado por mes (recibos y presupuestos por la fecha del documento): columnas con barra de carga, como la
     semana de «Tareas de hoy». Es el bloque elástico del panel y de la barra lateral: crece con el alto libre. */
  var MES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
  function kEur(n){ if(!n) return '–'; if(n>=10000) return Math.round(n/1000).toLocaleString('es-ES')+' k€'; if(n>=1000) return (n/1000).toLocaleString('es-ES',{maximumFractionDigits:1})+' k€'; return Math.round(n).toLocaleString('es-ES')+' €'; }
  function monthData(n){
    var d=new Date(), y=d.getFullYear(), m=d.getMonth(), out=[];
    for(var i=n-1;i>=0;i--){ var mm=m-i, yy=y; while(mm<0){ mm+=12; yy--; } out.push({k:yy+'-'+String(mm+1).padStart(2,'0'),y:yy,m:mm,r:0,p:0,nr:0,np:0}); }
    var ix={}; out.forEach(function(o){ ix[o.k]=o; });
    S.receipts.forEach(function(r){ var o=ix[String(r.date||'').slice(0,7)]; if(!o)return; var t=total(r); if((r.docType||'Recibo')==='Presupuesto'){ o.p+=t; o.np++; } else { o.r+=t; o.nr++; } });
    return out;
  }
  function chartHTML(n){
    var md=monthData(n), mx=0; md.forEach(function(o){ mx=Math.max(mx,o.r,o.p); });
    var now=md[md.length-1].k;
    var lis=md.map(function(o,i){
      var tt=MES[o.m]+' '+o.y+' · Recibos: '+eur(o.r)+' ('+o.nr+') · Presupuestos: '+eur(o.p)+' ('+o.np+')';
      return '<li class="fac-ch-m'+(o.k===now?' is-now':'')+(i<n-6?' is-old':'')+'" title="'+esc(tt)+'" aria-label="'+esc(tt)+'">'
        +'<span class="fac-ch-v">'+kEur(o.r)+'</span>'
        +'<span class="fac-ch-bars" aria-hidden="true"><i class="fac-ch-r"><b style="--v:'+(mx?(o.r/mx).toFixed(3):0)+'"></b></i><i class="fac-ch-p"><b style="--v:'+(mx?(o.p/mx).toFixed(3):0)+'"></b></i></span>'
        +'<span class="fac-ch-l">'+MES[o.m]+'</span></li>';
    }).join('');
    return '<div class="fac-chart"><ol class="fac-ch" style="--n:'+n+'">'+lis+'</ol>'
      +'<p class="fac-ch-leg"><span class="fac-ch-k fac-ch-k--r">Recibos</span><span class="fac-ch-k fac-ch-k--p">Presupuestos</span></p></div>';
  }
  function renderBillDash(main){
    var recs=S.receipts.filter(function(r){return (r.docType||'Recibo')!=='Presupuesto';});
    var pres=S.receipts.filter(function(r){return (r.docType||'Recibo')==='Presupuesto';});
    var tR=recs.reduce(function(a,r){return a+total(r);},0), tP=pres.reduce(function(a,r){return a+total(r);},0);
    var docs=S.receipts.slice().sort(function(a,b){return String(b.date||'').localeCompare(String(a.date||''))||String(b.number||'').localeCompare(String(a.number||''));});
    var h='<div class="fac-bdash">';
    h+='<div class="fac-bd-stats">'
      +'<div class="fac-bd-stat"><span>Recibos</span><b>'+recs.length+'</b></div>'
      +'<div class="fac-bd-stat"><span>Presupuestos</span><b>'+pres.length+'</b></div>'
      +'<div class="fac-bd-stat"><span>Total recibos</span><b>'+eur(tR)+'</b></div>'
      +'<div class="fac-bd-stat"><span>Total presupuestos</span><b>'+eur(tP)+'</b></div></div>';
    if(!docs.length){
      /* Sin documentos: un solo bloque centrado (icono, rótulo, pasos y botón) que ocupa el alto libre. */
      h+='<section class="pf-card fac-bd-recent fac-bd-hero"><div class="fac-bd-how">'
        +'<p class="fac-bd-how-t">Aún no hay documentos</p><p class="fac-bd-how-h">Cómo se hace un documento</p><ol class="pf-how">'
        +'<li><b>Nuevo recibo</b>, y en los ajustes elige si es presupuesto o ticket. Se numera solo: <span class="fac-nw">R-, P- o T- y 6 caracteres</span>.</li>'
        +'<li>Rellena el <b>cliente</b> y las <b>líneas</b>, o envíalas desde Pedidos con <b>Facturar</b>.</li>'
        +'<li>Elige la <b>cabecera</b> y las <b>frases</b> en los ajustes y descarga el <b>PDF</b>.</li></ol>'
        +'<div class="fac-bd-how-a"><button type="button" class="pf-btn pf-btn--primary" data-act="new">'+IC_PLUS+'<span>Crear el primer documento</span></button></div>'
        +'</div></section></div>';
      main.innerHTML=h; return;
    }
    /* Con documentos: la lista completa (se desplaza por dentro si no cabe) y, debajo, lo facturado por mes. */
    h+='<section class="pf-card fac-bd-recent"><div class="pf-card-h"><span>Documentos <span class="pf-badge fac-bd-n">'+docs.length+'</span></span><button type="button" class="pf-btn pf-btn--ghost fac-sm" data-act="new">'+IC_PLUS+'<span>Nuevo documento</span></button></div><div class="fac-bd-list">';
    docs.forEach(function(r){ h+='<div class="fac-bd-row" role="button" tabindex="0" data-act="sel" data-id="'+esc(r.id)+'"><span class="fac-bd-rtype">'+esc(r.docType||'Recibo')+'</span><span class="fac-bd-rn">'+esc(r.number)+'</span><span class="fac-bd-rc">'+esc(r.client&&r.client.name?r.client.name:'Sin cliente')+'</span><span class="fac-bd-rt">'+eur(total(r))+'</span></div>'; });
    h+='</div></section>';
    h+='<section class="pf-card fac-bd-chart"><div class="pf-card-h"><span>Facturado por mes</span><span class="fac-bd-chart-s"><span class="fac-ch-12">Últimos 12 meses</span><span class="fac-ch-6">Últimos 6 meses</span></span></div>'+chartHTML(12)+'</section>';
    h+='</div>';
    main.innerHTML=h;
  }
  var SITE_LOGO=new URL('../../../../img/logo-silab3d.png',SITE_JS).href;
  /* Sin logo propio, SILAB 3D usa su logotipo horizontal (que ya lleva el nombre). */
  function brandOf(p){
    var company=(p&&p.company)||'SILAB3D', own=(p&&p.logo)||'';
    var site=!own&&/^\s*silab\s*3d\s*$/i.test(company);
    return {company:company,slogan:(p&&p.slogan)||'',logo:own||(site?SITE_LOGO:''),wordmark:site};
  }
  function brandHTML(p){
    var b=brandOf(p);
    if(b.wordmark) return '<img class="fac-dh-word" src="'+esc(b.logo)+'" alt="SILAB 3D">';
    return (b.logo?'<div class="fac-dh-logo"><img src="'+esc(b.logo)+'" alt="logo"></div>':'')
      +'<div><div class="fac-dh-company">'+esc(b.company)+'</div><div class="fac-dh-slogan">'+esc(b.slogan)+'</div></div>';
  }
  function phrasesHTML(r){
    var notes=Array.isArray(r.notes)?r.notes:[];
    var rows=notes.map(function(n){
      return '<div class="fac-dn-row'+(n.on?'':' fac-dn-off')+'">'
        +'<input type="checkbox" class="fac-dn-chk fac-no-print" '+(n.on?'checked':'')+' data-f="phrase-on" data-id="'+esc(n.id)+'" title="Incluir esta frase en el documento">'
        +(n.auto==='antres'?'<span class="fac-dn-antres">'+esc(antResText(r))+'</span>':'<textarea rows="1" class="fac-gr fac-dn-ta" placeholder="Escribe una frase…" data-f="phrase" data-id="'+esc(n.id)+'">'+esc(n.text)+'</textarea>')
        +(n.auto==='pct50'?'<span class="fac-dn-auto" title="50% del total (automático)">'+eur(total(r)*0.5)+'</span>':'')+'<button type="button" class="fac-row-del fac-no-print" data-act="phrase-del" data-id="'+esc(n.id)+'" title="Quitar frase">✕</button></div>';
    }).join('');
    return '<div class="fac-doc-notes"><div class="fac-dn-head fac-no-print">Frases del documento — marca la casilla para incluir cada frase</div>'+rows+'<div class="fac-dn-addrow fac-no-print"><button type="button" class="fac-add-line" data-act="phrase-add">'+IC_PLUS_S+' Añadir frase</button><button type="button" class="fac-add-line" data-act="phrase-pct" title="Frase con el 50% del total, automático">'+IC_PLUS_S+' 50% del total</button><button type="button" class="fac-add-line" data-act="phrase-antres" title="Frase de anticipo y resto (como en 3DCalc)">'+IC_PLUS_S+' Anticipo / entrega</button></div></div>';
  }
  function statusHTML(r){ var st=typeOf(r)==='Recibo'&&status(r); return st?'<span class="fac-status'+(st.done?' is-done':'')+'">'+st.text+'</span>':''; }
  function advanceHTML(r){
    if(!hasAdvance(r)) return '';
    var a=billAntRes(total(r));
    return '<div class="fac-pbox"><span class="fac-pbox-t">Para empezar</span><b class="fac-pbox-big">'+eur(a.anticipo)+'</b><span>Anticipo por Bizum, transferencia o efectivo. Los '+eur(a.resto)+' restantes se pagan a la entrega.</span></div>';
  }
  function metaField(label,field,value,type){ return '<div class="fac-dc-field"><label>'+label+'</label><input type="'+(type||'date')+'" value="'+esc(value||'')+'" data-f="'+field+'" aria-label="'+label+'"'+(type==='text'?' placeholder="(opcional)"':'')+'></div>'; }
  function methodSelect(sel,attrs){ return '<select '+attrs+'>'+METHODS.map(function(m){ return '<option'+(m===sel?' selected':'')+'>'+m+'</option>'; }).join('')+'</select>'; }
  function paymentsHTML(r){
    var rows=payments(r).map(function(p,i){
      return '<div class="fac-pay-row">'
        +'<input type="date" value="'+esc(p.date)+'" data-f="pay" data-i="'+i+'" data-k="date" aria-label="Fecha del pago">'
        +methodSelect(p.method,'data-f="pay" data-i="'+i+'" data-k="method" aria-label="Forma de pago"')
        +'<input type="text" value="'+esc(p.label)+'" data-f="pay" data-i="'+i+'" data-k="label" aria-label="Concepto del pago" placeholder="Concepto">'
        +'<input type="text" inputmode="decimal" class="fac-pay-amt" value="'+esc(money(p.amount))+'" data-f="pay" data-i="'+i+'" data-k="amount" aria-label="Importe pagado en euros">'
        +'<button type="button" class="fac-row-del fac-no-print" data-act="pay-del" data-i="'+i+'" title="Quitar pago" aria-label="Quitar pago">✕</button></div>';
    }).join('');
    return '<div class="fac-pbox fac-pays"><span class="fac-pbox-t">Pagos recibidos</span>'+rows
      +(rows?'<div class="fac-pay-pend"><span>Pendiente</span><b class="fac-pend">'+eur(owed(r))+'</b></div>':'<span>Sin pagos anotados: el PDF no mostrará estado ni pagos.</span>')
      +'<div class="fac-dn-addrow"><button type="button" class="fac-add-line" data-act="pay-advance">'+IC_PLUS_S+' Anticipo</button><button type="button" class="fac-add-line" data-act="pay-rest">'+IC_PLUS_S+(rows?' Resto pendiente':' Pago completo')+'</button></div></div>';
  }
  function renderSheet(keepFocus){
    var main=q('.fac-main'); if(!main)return; var r=cur();
    try{ renderPresetList(); renderPhrasePresetList(); }catch(e){}
    try{ syncDockControls(); }catch(e){}
    var fac=q('.fac');
    if(billView==='dash'||!r){ if(fac)fac.setAttribute('data-mode','dash'); renderBillDash(main); return; }
    var t=typeOf(r);
    if(fac){ fac.setAttribute('data-mode','doc'); fac.setAttribute('data-type',PREFIX[t]); }
    var p=preset(r.presetId);
    if(!Array.isArray(r.notes)){ r.notes=[{id:uid(),text:DEFAULT_TERMS,on:true}]; save(); }
    var rows=r.lines.map(function(l,i){
      return '<tr>'
        +'<td class="fac-cell-name" data-label="Concepto"><textarea rows="1" class="fac-gr" placeholder="Concepto" data-f="line" data-i="'+i+'" data-k="name">'+esc(l.name)+'</textarea></td>'
        +'<td class="fac-cell-sub" data-label="Descripción"><textarea rows="1" class="fac-gr" placeholder="Descripción" data-f="line" data-i="'+i+'" data-k="desc">'+esc(l.desc)+'</textarea></td>'
        +'<td class="fac-cell-sub" data-label="Material / color"><textarea rows="1" class="fac-gr" placeholder="Material / color" data-f="line" data-i="'+i+'" data-k="materials">'+esc(l.materials)+'</textarea></td>'
        +'<td class="fac-u" data-label="Uds."><textarea rows="1" class="fac-gr" data-f="line" data-i="'+i+'" data-k="units" aria-label="Unidades">'+esc(l.units)+'</textarea></td>'
        +'<td class="fac-num" data-label="Precio €"><textarea rows="1" class="fac-gr fac-money" inputmode="decimal" placeholder="0,00" data-f="line" data-i="'+i+'" data-k="amount" aria-label="Precio unitario en euros">'+esc(lnAmount(l)?money(l.amount):'')+'</textarea></td>'
        +'<td class="fac-num fac-imp" data-imp="'+i+'" data-label="Importe">'+eur(lineImporte(l))+'</td>'
        +'<td class="fac-x"><button type="button" class="fac-row-del" data-act="line-del" data-i="'+i+'" title="Quitar" aria-label="Quitar línea">✕</button></td></tr>';
    }).join('');
    var focusSel=null, caret=null;
    if(keepFocus&&document.activeElement&&main.contains(document.activeElement)){ var a=document.activeElement; focusSel=a.getAttribute('data-f')+'|'+(a.getAttribute('data-i')||'')+'|'+(a.getAttribute('data-k')||'')+'|'+(a.getAttribute('data-id')||''); try{ caret=a.selectionStart; }catch(e){} }
    var meta='';
    if(t==='Presupuesto'){
      meta=metaField('Válido hasta','validUntil',r.validUntil)+metaField('Entrega estimada','delivery',r.delivery)+metaField('Pedido (seguimiento)','tracking',r.tracking,'text')
        +'<div class="fac-dc-field"><label>Anticipo</label><select data-f="advance" aria-label="Anticipo"><option value="auto"'+(r.advance==='auto'?' selected':'')+'>Si supera 15 €</option><option value="yes"'+(r.advance===true?' selected':'')+'>Pedir siempre</option><option value="no"'+(r.advance!==true&&r.advance!=='auto'?' selected':'')+'>No pedir</option></select></div>';
    } else if(t==='Recibo'){
      meta=metaField('Según presupuesto','ref',r.ref,'text')+metaField('Pedido (seguimiento)','tracking',r.tracking,'text');
    } else {
      meta='<div class="fac-dc-field"><label>Pagado con</label>'+methodSelect(r.method,'data-f="method" aria-label="Forma de pago"')+'</div>';
    }
    main.innerHTML='<div class="fac-stage"><div class="fac-sheet'+(t==='Ticket'?' fac-sheet--t':'')+'">'
      +'<div class="fac-layers" aria-hidden="true"><i></i><i></i><i></i><i></i></div>'
      +'<div class="fac-doc-head"><div class="fac-dh-brand">'+brandHTML(p)+'</div>'
        +'<div class="fac-dh-meta"><div class="fac-dh-title">'+(t==='Ticket'?'Recibo de venta':t)+'</div>'+(String(r.title||'').trim()?('<div class="fac-dh-name">'+esc(r.title)+'</div>'):'')
        +'<div class="fac-dh-num"><textarea rows="1" class="fac-gr" data-f="number" aria-label="Número">'+esc(r.number)+'</textarea></div>'
        +'<div class="fac-dh-date"><input type="date" value="'+esc(r.date)+'" data-f="date" aria-label="Fecha"></div>'
        +'<div class="fac-status-w">'+statusHTML(r)+'</div></div></div>'
      +'<div class="fac-doc-meta">'+meta+'</div>'
      +'<div class="fac-doc-client"><div class="fac-dc-field"><label>'+(t==='Recibo'?'Recibido de':'Cliente')+'</label><textarea rows="1" class="fac-gr" placeholder="'+(t==='Ticket'?'(opcional)':'Nombre del cliente')+'" data-f="client.name">'+esc(r.client.name)+'</textarea></div>'
        +(t==='Ticket'?'':'<div class="fac-dc-field"><label>Email / referencia</label><textarea rows="1" class="fac-gr" placeholder="(opcional)" data-f="client.email">'+esc(r.client.email)+'</textarea></div>')+'</div>'
      +'<table class="fac-lines"><thead><tr><th>Concepto</th><th>Descripción</th><th>Material / color</th><th class="fac-u">Uds.</th><th class="fac-num">Precio €</th><th class="fac-num">Importe</th><th class="fac-x"></th></tr></thead><tbody>'+rows+'</tbody></table>'
      +'<button type="button" class="fac-add-line" data-act="line-add">'+IC_PLUS_S+' Añadir línea</button>'
      +'<div class="fac-doc-total"><span class="fac-dt-label">Total</span><span class="fac-dt-value">'+eur(total(r))+'</span></div>'
      +(t==='Presupuesto'?'<div class="fac-adv">'+advanceHTML(r)+'</div>':t==='Recibo'?paymentsHTML(r):'<div class="fac-pay-pend"><span>Pagado</span><b class="fac-tk-paid">'+eur(total(r))+'</b></div>')
      +phrasesHTML(r)
      +'</div></div>';
    if(focusSel){ var pr=focusSel.split('|'); var s='[data-f="'+pr[0]+'"]'+(pr[1]?'[data-i="'+pr[1]+'"]':'')+(pr[2]?'[data-k="'+pr[2]+'"]':'')+(pr[3]?'[data-id="'+pr[3]+'"]':''); var el=main.querySelector(s); if(el){ el.focus(); try{ if(caret!=null)el.setSelectionRange(caret,caret); }catch(e){} } }
    setTimeout(function(){ main.querySelectorAll('.fac-sheet .fac-gr').forEach(function(t){ grow(t); }); },0);
  }
  function renderPresetList(){
    var el=q('.fac-preset-list'); if(!el)return;
    var r=cur(); var curId=r?r.presetId:null;
    el.innerHTML=S.presets.length?S.presets.map(function(p){
      var lg=p.logo?'<img src="'+p.logo+'" alt="">':'<span class="fac-pr-noimg">🏷️</span>';
      return '<div class="fac-preset-row'+(p.id===curId?' on':'')+'" role="button" tabindex="0" data-act="preset-apply" data-id="'+esc(p.id)+'">'
        +'<div class="fac-pr-logo">'+lg+'</div>'
        +'<div class="fac-pr-info"><div class="fac-pr-name">'+esc(p.name)+'</div><div class="fac-pr-meta">'+esc(p.company)+' · '+esc(p.slogan||'')+'</div></div>'
        +'<button type="button" class="fac-pr-del" data-act="preset-del" data-id="'+esc(p.id)+'" title="Eliminar" aria-label="Eliminar cabecera '+esc(p.name)+'">✕</button>'
        +'</div>';
    }).join(''):'<div class="fac-dock-empty">Aún no hay cabeceras. Crea la primera abajo.</div>';
  }
  function renderPhrasePresetList(){ var el=q('.fac-phrase-list'); if(!el)return; var pr=S.phrasePresets||[]; el.innerHTML = pr.length ? pr.map(function(p){ return '<div class="fac-preset-row" role="button" tabindex="0" data-act="phrase-apply" data-id="'+esc(p.id)+'"><div class="fac-pr-info"><div class="fac-pr-name">'+esc(p.name)+'</div><div class="fac-pr-meta">'+((p.notes&&p.notes.length)||0)+' frases</div></div><button type="button" class="fac-pr-del" data-act="phrase-pdel" data-id="'+esc(p.id)+'" title="Eliminar" aria-label="Eliminar preset '+esc(p.name)+'">✕</button></div>'; }).join('') : '<div class="fac-dock-empty">Aún no hay presets de frases.</div>'; }
  function syncDockControls(){ var r=cur(); if(!r)return;
    var dt=q('[data-f="docType"]'); if(dt)dt.value=typeOf(r);
    var ti=q('.fac-dock [data-f="title"]'); if(ti&&document.activeElement!==ti)ti.value=(r.title||'');
  }

  /* ── eventos (delegados) ────────────────────────────────────────────── */
  function onClick(e){
    var b=e.target.closest('[data-act]'); if(!b||!root.contains(b))return;
    var act=b.getAttribute('data-act'), id=b.getAttribute('data-id'), i=+b.getAttribute('data-i'), k=b.getAttribute('data-k');
    switch(act){
      case 'new': newReceipt(); break;
      case 'dup': duplicateReceipt(); break;
      case 'pdf': printPDF(); break;
      case 'to-receipt': receiptFromQuote(); break;
      case 'pay-advance': addPayment('advance'); break;
      case 'pay-rest': addPayment('rest'); break;
      case 'pay-del': removePayment(i); break;
      case 'dash': goDash(); break;
      case 'sel': selectReceipt(id); break;
      case 'del': e.stopPropagation(); deleteReceipt(id); break;
      case 'grp': toggleGrp(k); break;
      case 'dock-sec': toggleDockSec(k); break;
      case 'line-add': addLine(); break;
      case 'line-del': removeLine(i); break;
      case 'phrase-add': addPhrase(); break;
      case 'phrase-pct': addPhrasePct(); break;
      case 'phrase-antres': addPhraseAntRes(); break;
      case 'phrase-del': delPhrase(id); break;
      case 'preset-apply': applyPreset(id); break;
      case 'preset-del': e.stopPropagation(); delPreset(id); break;
      case 'phrase-apply': applyPhrasePreset(id); break;
      case 'phrase-pdel': e.stopPropagation(); delPhrasePreset(id); break;
      case 'phrase-save': savePhrasePreset(); break;
      case 'logo-pick': { var f=b.parentNode.querySelector('.fac-file'); if(f)f.click(); break; }
      case 'preset-save': savePresetFrom(b.closest('.fac-dock-form'),pfLogo,function(){ pfLogo=''; }); break;
    }
  }
  function onKey(e){
    if(e.key!=='Enter'&&e.key!==' ')return;
    var b=e.target; if(!b||b.getAttribute('role')!=='button')return;
    e.preventDefault(); b.click();
  }
  function onInput(e){
    var t=e.target, f=t.getAttribute&&t.getAttribute('data-f'); if(!f)return;
    if(t.classList.contains('fac-gr')) grow(t);
    if(f==='line'){ var v=t.value; var k=t.getAttribute('data-k'); if(k==='amount')v=v.replace(',','.'); updLine(+t.getAttribute('data-i'),k,v); }
    else if(f==='number'||f==='client.name'||f==='client.email'||f==='date'||f==='validUntil'||f==='delivery'||f==='ref'||f==='tracking') upd(f,t.value);
    else if(f==='pay'){ var pk=t.getAttribute('data-k'); updPayment(+t.getAttribute('data-i'),pk,pk==='amount'?t.value.replace(',','.'):t.value); }
    else if(f==='title'&&t.closest('.fac-dock')) upd('title',t.value);
    else if(f==='phrase') setPhraseText(t.getAttribute('data-id'),t.value);
  }
  function onChange(e){
    var t=e.target, f=t.getAttribute&&t.getAttribute('data-f'); if(!f)return;
    if(f==='docType') setDocType(t.value);
    else if(f==='method') upd('method',t.value);
    else if(f==='advance'){ var r=cur(); if(r){ r.advance=t.value==='yes'?true:t.value==='no'?false:'auto'; save(); liveTotals(r); } }
    else if((f==='line'&&t.getAttribute('data-k')==='amount')||(f==='pay'&&t.getAttribute('data-k')==='amount')) t.value=money(t.value);
    else if(f==='phrase-on') togglePhrase(t.getAttribute('data-id'));
    else if(f==='logo') readLogo(t,function(d){ pfLogo=d; var pv=t.parentNode.querySelector('.fac-prev'); if(pv)pv.innerHTML='<img src="'+d+'" alt="">'; });
  }

  function mount(el,api){
    setApi(api);
    if(!el) return;
    root=el;
    if(!ensureState()){ el.innerHTML='<div class="empty">No hay datos de facturación disponibles.</div>'; return; }
    drainImports();
    el.innerHTML=shellHTML();
    if(!el[BOUND]){
      el.addEventListener('click',function(e){ if(root===el) onClick(e); });
      el.addEventListener('keydown',function(e){ if(root===el) onKey(e); });
      el.addEventListener('input',function(e){ if(root===el) onInput(e); });
      el.addEventListener('change',function(e){ if(root===el) onChange(e); });
      el[BOUND]=true;
    }
    renderAll();
  }
  function refresh(){ if(!API||!mounted())return; ensureState(); renderAll(); renderSettingsBody(); }

  /* ── ajustes (Configuración › Facturación) ──────────────────────────── */
  function renderSettings(el,api){
    setApi(api);
    if(!el) return;
    setRoot=el;
    if(!ensureState()){ el.innerHTML='<div class="empty">No hay datos de facturación disponibles.</div>'; return; }
    if(!el[BOUND+'s']){
      el.addEventListener('click',function(e){
        if(setRoot!==el) return;
        var b=e.target.closest('[data-sact]'); if(!b)return;
        var a=b.getAttribute('data-sact'), id=b.getAttribute('data-id');
        if(a==='pdel') delPreset(id);
        else if(a==='recover') recoverFromBilling(b);
        else if(a==='pdef') presetDefault(id);
        else if(a==='phdel') delPhrasePreset(id);
        else if(a==='logo-pick'){ var f=el.querySelector('.fac-set-file'); if(f)f.click(); }
        else if(a==='psave') savePresetFrom(el.querySelector('.fac-set-form'),setLogo,function(){ setLogo=''; });
      });
      el.addEventListener('change',function(e){
        if(setRoot!==el) return;
        var t=e.target; if(!t.classList||!t.classList.contains('fac-set-file'))return;
        readLogo(t,function(d){ setLogo=d; var pv=el.querySelector('.fac-set-form .fac-prev'); if(pv)pv.innerHTML='<img src="'+d+'" alt="">'; });
      });
      el[BOUND+'s']=true;
    }
    renderSettingsBody();
  }
  /* Lectura de 3DBilling (no se escribe en él): solo añade los documentos que faltan. */
  function recoverFromBilling(btn){
    if(!window.pfMergeDocs||!ensureState()) return;
    if(!confirm('Se añadirán los documentos de 3DBilling que no estén en PrintFlow (también los que hubieras borrado aquí antes). ¿Continuar?')) return;
    if(btn)btn.disabled=true;
    var DC=window.DPCloud, cloud=DC&&DC.loadState&&DC.currentUser&&DC.currentUser();
    Promise.resolve(cloud?DC.loadState('billing'):null).then(function(data){
      if(!data){ try{ data=JSON.parse(localStorage.getItem('dp3_billing')); }catch(e){} }
      if(!ensureState()) return;
      ((data&&data.receipts)||[]).forEach(function(r){ if(r&&S.deleted)delete S.deleted[r.id]; });
      var n=window.pfMergeDocs(S,data);
      if(n){ save(); flush(); }
      toast(n?(n===1?'1 documento recuperado':n+' documentos recuperados'):'3DBilling no tiene documentos que falten',n?'#34D399':'#4D9FFF');
      renderSettingsBody();
    }).catch(function(){ if(btn)btn.disabled=false; toast('No se pudo leer 3DBilling','#FF6B8A'); });
  }
  function renderSettingsBody(){
    var el=setRoot; if(!el||!el.isConnected||!S)return;
    var keep={}; el.querySelectorAll('.fac-set-form [data-pf]').forEach(function(i){ keep[i.getAttribute('data-pf')]=i.value; });
    
    var pres=S.presets.length?S.presets.map(function(p,k){
      var lg=p.logo?'<img src="'+p.logo+'" alt="">':'<span class="fac-pr-noimg">🏷️</span>';
      return '<div class="fac-set-row"><div class="fac-pr-logo">'+lg+'</div><div class="fac-pr-info"><div class="fac-pr-name">'+esc(p.name)+(k===0?' <span class="pf-chip pf-chip--activo">Predeterminada</span>':'')+'</div><div class="fac-pr-meta">'+esc(p.company)+(p.slogan?' · '+esc(p.slogan):'')+'</div></div>'
        +'<div class="fac-set-acts">'+(k>0?'<button type="button" class="pf-btn pf-btn--ghost fac-sm" data-sact="pdef" data-id="'+esc(p.id)+'">Predeterminar</button>':'')+'<button type="button" class="fac-pr-del" data-sact="pdel" data-id="'+esc(p.id)+'" title="Eliminar" aria-label="Eliminar cabecera '+esc(p.name)+'">✕</button></div></div>';
    }).join(''):'<div class="fac-dock-empty">Aún no hay cabeceras. Sin cabecera, los documentos usan «SILAB3D».</div>';
    var phr=(S.phrasePresets||[]).length?S.phrasePresets.map(function(p){ return '<div class="fac-set-row"><div class="fac-pr-info"><div class="fac-pr-name">'+esc(p.name)+'</div><div class="fac-pr-meta">'+((p.notes&&p.notes.length)||0)+' frases</div></div><div class="fac-set-acts"><button type="button" class="fac-pr-del" data-sact="phdel" data-id="'+esc(p.id)+'" title="Eliminar" aria-label="Eliminar preset '+esc(p.name)+'">✕</button></div></div>'; }).join(''):'<div class="fac-dock-empty">Aún no hay presets de frases. Se guardan desde un documento, en el panel «Frases».</div>';
    el.innerHTML='<div class="fac-set">'
      +'<section class="pf-card fac-set-card"><div class="pf-card-h"><span>Cabeceras de documento</span><span class="fac-set-n">'+S.presets.length+'</span></div><p class="fac-dock-sub">Empresa, lema y logo que encabezan presupuestos, recibos y tickets. La predeterminada se aplica a los documentos nuevos.</p><div class="fac-set-list">'+pres+'</div></section>'
      +'<section class="pf-card fac-set-card"><div class="pf-card-h"><span>Nueva cabecera</span></div><div class="fac-set-form">'
        +'<label class="pf-field">Nombre del preset<input class="pf-input" data-pf="name" placeholder="Ej: SILAB3D"></label>'
        +'<label class="pf-field">Empresa<input class="pf-input" data-pf="company" placeholder="SILAB3D"></label>'
        +'<label class="pf-field">Lema<input class="pf-input" data-pf="slogan" placeholder="INNOVACIÓN CAPA A CAPA"></label>'
        +'<div class="pf-field"><span>Logo</span><div class="fac-logo-up"><span class="fac-prev">'+(setLogo?'<img src="'+setLogo+'" alt="">':'—')+'</span><button type="button" class="pf-btn pf-btn--ghost" data-sact="logo-pick">Cargar…</button><input type="file" accept="image/*" class="fac-set-file" hidden></div></div>'
        +'<button type="button" class="pf-btn pf-btn--primary" data-sact="psave">Guardar cabecera</button></div></section>'
      +'<section class="pf-card fac-set-card"><div class="pf-card-h"><span>Presets de frases</span><span class="fac-set-n">'+(S.phrasePresets||[]).length+'</span></div><div class="fac-set-list">'+phr+'</div></section>'
      +'<section class="pf-card fac-set-card"><div class="pf-card-h"><span>Numeración y textos</span></div>'
        +'<div class="fac-kv"><span>Formato</span><b>P-, R- o T- y 6 caracteres</b></div>'
        +'<div class="fac-kv"><span>Documentos</span><b>'+S.receipts.length+'</b></div>'
        +'<p class="fac-dock-sub">¿Falta un documento hecho en 3DBilling? Se añaden los que no estén aquí, sin tocar los demás.</p><button type="button" class="pf-btn pf-btn--ghost" data-sact="recover">Traer documentos de 3DBilling</button>'
        +'<p class="fac-dock-sub fac-terms">Frase legal de los documentos nuevos: «'+esc(DEFAULT_TERMS)+'»</p></section>'
    +'</div>';
    el.querySelectorAll('.fac-set-form [data-pf]').forEach(function(i){ var v=keep[i.getAttribute('data-pf')]; if(v)i.value=v; });
  }

  /* ── PDF del documento (texto real, lo dibuja js/pf-doc-pdf.js) ─────── */
  function _docPdfBase(r){
    var f=String((r&&r.date)||'').slice(0,10).replace(/-/g,'');
    if(!/^[0-9]{8}$/.test(f))f=todayISO().replace(/-/g,'');
    var partes=[f,((r&&r.client&&r.client.name)||''),((r&&r.number)||'')];
    var n=partes.filter(Boolean).join('_').replace(/[\\/:*?"<>|\r\n\t]+/g,' ').replace(/\s+/g,' ').trim();
    return n||f;
  }
  function _docPdfName(r){ return _docPdfBase(r)+'.pdf'; }
  function _pdfTitleEsc(s){ return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  function _pdfOpenNamed(blob,name){
    var url=URL.createObjectURL(blob);
    var w=null; try{ w=window.open("","_blank"); }catch(e){}
    if(!w){ try{ w=window.open(url,"_blank"); }catch(e){}
      setTimeout(function(){ try{ URL.revokeObjectURL(url); }catch(e){} },60000); return w; }
    try{
      w.document.open();
      w.document.write('<!doctype html><html lang="es"><head><meta charset="utf-8"><title>'+_pdfTitleEsc(name)+'<\/title>'
        +'<style>html,body{margin:0;height:100%;background:#525659}iframe{border:0;width:100%;height:100%;display:block}<\/style>'
        +'<\/head><body><iframe src="'+url+'" title="'+_pdfTitleEsc(name)+'"><\/iframe><\/body><\/html>');
      w.document.close();
      try{ w.document.title=name; }catch(e){}
    }catch(e){ try{ w.location.href=url; }catch(_e){} }
    setTimeout(function(){ try{ URL.revokeObjectURL(url); }catch(e){} },60000);
    return w;
  }
  function _esMovil(){
    var ua=navigator.userAgent||'';
    var tactil=false; try{ tactil=navigator.maxTouchPoints>0 && window.matchMedia('(pointer:coarse)').matches; }catch(e){}
    return tactil || /Android|iPhone|iPad|iPod|Mobi/i.test(ua) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
  }
  function _pdfMovil(blob,name){
    function descargar(){
      var url=URL.createObjectURL(blob);
      var a=document.createElement('a'); a.href=url; a.download=name; a.style.display='none';
      document.body.appendChild(a); a.click();
      setTimeout(function(){ try{ document.body.removeChild(a); }catch(e){} try{ URL.revokeObjectURL(url); }catch(e){} },60000);
    }
    var file=null; try{ file=new File([blob],name,{type:'application/pdf'}); }catch(e){}
    if(file && navigator.canShare && navigator.canShare({files:[file]}) && navigator.share){
      navigator.share({files:[file],title:name}).catch(function(e){
        if(e&&e.name==='AbortError')return;
        descargar();
      });
    }else descargar();
  }
  var LIB={ jspdf:'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
    qr:new URL('qrcode.js',SITE_JS).href, doc:new URL('pf-doc-pdf.js',SITE_JS).href };
  var libP={};
  function loadLib(k){
    if(!libP[k]) libP[k]=new Promise(function(ok,ko){ var s=document.createElement('script'); s.src=LIB[k]; s.onload=ok; s.onerror=function(){ libP[k]=null; s.remove(); ko(new Error('No se ha podido cargar '+k)); }; document.head.appendChild(s); });
    return libP[k];
  }
  function ensureLibs(){
    var ps=[];
    if(!(window.jspdf&&window.jspdf.jsPDF)) ps.push(loadLib('jspdf'));
    if(!window.qrcode) ps.push(loadLib('qr'));
    if(!window.PFDocPDF) ps.push(loadLib('doc'));
    return Promise.all(ps);
  }
  /* Cualquier logo (PNG, JPG, SVG) se pasa a PNG sobre blanco; si no carga, el documento sale sin él. */
  function logoData(src){
    if(!src) return Promise.resolve(null);
    return new Promise(function(ok){
      var im=new Image();
      im.onload=function(){ try{ var w=im.naturalWidth||300, h=im.naturalHeight||300, k=Math.min(1,900/Math.max(w,h)); var c=document.createElement('canvas'); c.width=Math.round(w*k); c.height=Math.round(h*k); var x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height); x.drawImage(im,0,0,c.width,c.height); ok({data:c.toDataURL('image/png'),w:c.width,h:c.height}); }catch(e){ ok(null); } };
      im.onerror=function(){ ok(null); };
      im.src=src;
    });
  }
  function trackCode(v){ return String(v||'').trim().replace(/^#/,'').toUpperCase(); }
  /* Datos que dibuja el PDF. */
  function pdfModel(r){
    var t=typeOf(r), b=brandOf(preset(r.presetId)), tt=total(r);
    var notes=(r.notes||[]).filter(function(n){ return n.on; }).map(function(n){
      if(n.auto==='antres') return antResText(r);
      return n.auto==='pct50'?String(n.text||'')+' '+eur(tt*0.5):String(n.text||''); }).filter(function(x){ return x.trim(); });
    var m={ kind:t==='Ticket'?'ticket':t.toLowerCase(), type:t, number:r.number||'', title:String(r.title||'').trim(), company:b.company, slogan:b.slogan, brandText:!b.wordmark,
      client:(r.client&&r.client.name)||'', email:(r.client&&r.client.email)||'', total:eur(tt), status:null, meta:[], box:null, notes:notes,
      lines:r.lines.filter(function(l){ return String(l.name||l.desc||l.materials||'').trim()||lnAmount(l); }).map(function(l){ var u=lnUnits(l);
        return {name:l.name,desc:l.desc,materials:l.materials,n:u,units:u.toLocaleString('es-ES'),price:eur(lnAmount(l)),amount:eur(lineImporte(l))}; }) };
    var code=trackCode(r.tracking);
    if(t==='Ticket'){
      var h=new Date(r.created||Date.now());
      m.date=dmy(r.date)+' '+String(h.getHours()).padStart(2,'0')+':'+String(h.getMinutes()).padStart(2,'0');
      m.method=r.method||'Bizum';
      return m;
    }
    m.meta.push(['Fecha',dmy(r.date)]);
    if(t==='Presupuesto'){
      if(r.validUntil) m.meta.push(['Válido hasta',dmy(r.validUntil)]);
      if(r.delivery) m.meta.push(['Entrega estimada',dmy(r.delivery)]);
      if(code) m.meta.push(['Pedido',code]);
      var accept='https://wa.me/34644070487?text='+encodeURIComponent('Hola, acepto el presupuesto '+(r.number||''));
      var adv=hasAdvance(r), a=billAntRes(tt);
      m.box={ title:adv?'Para empezar':'¿Te encaja?', big:adv?eur(a.anticipo):'',
        body:adv?'Anticipo por Bizum, transferencia o efectivo. Los '+eur(a.resto)+' restantes se pagan a la entrega.':'Escanea el código y envía el mensaje para aceptar el presupuesto.',
        qr:accept, qrText:'Aceptar por WhatsApp' };
      if(adv&&r.delivery) m.notes=['La entrega estimada puede variar si el anticipo llega más tarde.'].concat(m.notes);
    } else {
      if(r.ref) m.meta.push(['Según presupuesto',String(r.ref)]);
      if(code) m.meta.push(['Pedido',code]);
      var pays=payments(r), url=/^(3DP|S3D)-[A-Z0-9]{6,}$/.test(code)?'https://silab3d.com/pedidos/?code='+code:'';
      m.status=status(r);
      if(pays.length){ var left=owed(r);
        m.box={ title:'Pagos recibidos', rows:pays.map(function(p){ return [[dmy(p.date),p.label,p.method].filter(function(x){ return String(x||'').trim(); }).join('  ·  '),eur(lnAmount(p))]; }),
          foot:[left>0.004?'Pendiente a la entrega':'Pendiente',eur(left)], qr:url, qrText:'Sigue tu pedido' };
      } else if(url) m.box={ title:'Sigue tu pedido', body:'Escanea el código para ver en qué punto está.', qr:url, qrText:'Seguimiento' };
      m.notes=[pays.length?'Este recibo acredita los pagos indicados. No sustituye a una factura.':'Este documento no sustituye a una factura.'].concat(m.notes);
    }
    return m;
  }
  function printPDF(){
    var r=cur(); if(!r) return;
    var b=brandOf(preset(r.presetId));
    Promise.all([ensureLibs(),logoData(b.logo)]).then(function(res){
      var m=pdfModel(r); m.logo=res[1]; if(!m.logo) m.brandText=true;
      var doc=window.PFDocPDF.build(m,window.jspdf.jsPDF);
      try{ doc.setProperties({title:_docPdfName(r)}); }catch(e){}
      var blob=doc.output('blob');
      if(_esMovil()){ _pdfMovil(blob,_docPdfName(r)); }
      else { var w=_pdfOpenNamed(blob,_docPdfName(r)); if(!w) doc.save(_docPdfName(r)); }
    }).catch(function(e){ console.error('[Facturación] PDF:',e); alert('No se pudo generar el PDF: '+((e&&e.message)||e)); });
  }

  window.PFFacturacion={ mount:mount, renderSettings:renderSettings, importLines:importLines, setApi:setApi, refresh:refresh, printPDF:printPDF };
})();
