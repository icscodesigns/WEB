/* ============================================================================
   PrintFlow · PDF de la pestaña «Facturación»
   ----------------------------------------------------------------------------
   Dibuja con jsPDF (texto real, sin capturas) tres documentos:
     Presupuesto y Recibo en A4, y Ticket de recibo de venta en 80 mm.
   window.PFDocPDF.build(modelo, JsPDF) → documento jsPDF.
   El modelo lo prepara pf-facturacion.js (importes ya calculados y en texto).
   El QR usa js/qrcode.js (qrcode-generator, MIT).
   ========================================================================== */
(function(){
  'use strict';
  /* Paleta de PrintFlow (tema claro): el papel es blanco. */
  var AC=[27,101,198], AC2=[26,95,180], INK=[18,21,28], SOFT=[74,81,99], LINE=[218,222,231], TINT=[238,244,253];
  var CONTACT='644 07 04 87  ·  silab3d@gmail.com  ·  silab3d.com';
  var W=210, H=297, M=18, R=W-M, BOTTOM=H-22;

  /* Helvetica del PDF solo admite WinAnsi: se sustituye lo que no existe. */
  function clean(s){ return String(s==null?'':s).replace(/\u2212/g,'-').replace(/\u2192/g,'->').replace(/\u202f|\u2009/g,' ')
    .replace(/[^\x09\x0a\x20-\x7e\u00a0-\u00ff\u20ac\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u2122]/g,''); }
  function font(d,size,bold,color){ d.setFont('helvetica',bold?'bold':'normal'); d.setFontSize(size); d.setTextColor.apply(d,color||INK); }
  function split(d,s,w,size,bold){ font(d,size,bold); return d.splitTextToSize(clean(s),w); }
  function text(d,s,x,y,o){ d.text(Array.isArray(s)?s:clean(s),x,y,o); }
  function rule(d,x1,y,x2,color,w){ d.setDrawColor.apply(d,color||LINE); d.setLineWidth(w||0.25); d.line(x1,y,x2,y); }
  function fill(d,x,y,w,h,c){ d.setFillColor.apply(d,c); d.rect(x,y,w,h,'F'); }
  function qr(d,url,x,y,size){
    var q=window.qrcode(0,'M'); q.addData(url); q.make();
    var n=q.getModuleCount(), c=size/n;
    fill(d,x-2,y-2,size+4,size+4,[255,255,255]); d.setFillColor(0,0,0);
    for(var r=0;r<n;r++) for(var i=0;i<n;i++) if(q.isDark(r,i)) d.rect(x+i*c,y+r*c,c+0.02,c+0.02,'F');
  }
  /* Logo ajustado a una caja; devuelve el ancho ocupado. */
  function logo(d,l,x,y,maxW,maxH){
    var w=maxW, h=w*l.h/l.w; if(h>maxH){ h=maxH; w=h*l.w/l.h; }
    d.addImage(l.data,'PNG',x,y+(maxH-h)/2,w,h,'logo','FAST'); return w;
  }
  /* Franjas de capas: el motivo de la impresión 3D en la cabecera. */
  function layers(d){ [1,0.88,0.7,0.46].forEach(function(f,i){ fill(d,0,i*1.6,W*f,1,i?AC2:AC); }); }

  /* ── A4 ─────────────────────────────────────────────────────────────── */
  function a4(m,JS){
    var d=new JS({unit:'mm',format:'a4'}), y=18;
    var COL={uds:R-56,pr:R-29,imp:R}, CW=COL.uds-M-14;
    layers(d);
    /* cabecera */
    var metaY=y;
    if(m.logo&&!m.brandText){ logo(d,m.logo,M,y,62,19); }
    else {
      var tx=M; if(m.logo){ tx=M+logo(d,m.logo,M,y,19,19)+5; }
      var cl=split(d,m.company,R-70-tx,17,true); text(d,cl,tx,y+9);
      if(m.slogan){ font(d,8,false,SOFT); text(d,split(d,m.slogan.toUpperCase(),R-70-tx,8),tx,y+9+cl.length*6); }
    }
    font(d,24,true); text(d,m.type,R,y+7,{align:'right'});
    font(d,11,false,SOFT); text(d,m.number,R,y+13.5,{align:'right'});
    if(m.status){
      font(d,9,true); var sw=d.getTextWidth(m.status.text)+8;
      if(m.status.done){ d.setFillColor.apply(d,AC); d.roundedRect(R-sw,y+16.5,sw,6.4,3.2,3.2,'F'); d.setTextColor(255,255,255); }
      else { d.setDrawColor.apply(d,AC); d.setLineWidth(0.5); d.roundedRect(R-sw,y+16.5,sw,6.4,3.2,3.2,'S'); d.setTextColor.apply(d,AC); }
      text(d,m.status.text,R-sw/2,y+20.9,{align:'center'});
    }
    if(m.title){ var tl=split(d,m.title,70,9.5,true); d.setTextColor.apply(d,SOFT); text(d,tl,R,y+(m.status?28:19.5),{align:'right'}); }
    y=metaY+(m.title&&m.status?34:28);
    /* fila de datos */
    if(m.meta.length){
      rule(d,M,y,R); var cw=(R-M)/4, hh=0;
      var cells=m.meta.map(function(c){ return {k:c[0],v:split(d,c[1],cw-4,10.5,true)}; });
      cells.forEach(function(c,i){ var x=M+(i%4)*cw, yy=y+Math.floor(i/4)*12; font(d,8,false,SOFT); text(d,c.k,x,yy+5.5); font(d,10.5,true); text(d,c.v,x,yy+10.5); hh=Math.max(hh,Math.floor(i/4)*12+10.5+(c.v.length-1)*4.5); });
      y+=hh+4.5; rule(d,M,y,R); y+=7;
    }
    /* partes */
    var half=(R-M)/2;
    var pa=split(d,m.client||'Sin nombre',half-8,11,true), pe=m.email?split(d,m.email,half-8,10):[];
    font(d,8,false,SOFT); text(d,m.kind==='recibo'?'Recibido de':'Para',M,y); text(d,m.kind==='recibo'?'Emitido por':'De',M+half,y);
    font(d,11,true); text(d,pa,M,y+5.5); if(pe.length){ font(d,10,false,SOFT); text(d,pe,M,y+5.5+pa.length*4.8); }
    var co=split(d,m.company,half,11,true); text(d,co,M+half,y+5.5); font(d,10,false,SOFT); text(d,'Salamanca',M+half,y+5.5+co.length*4.8);
    y+=Math.max(pa.length*4.8+pe.length*4.4,co.length*4.8+4.4)+11;

    function newPage(withHead){
      d.addPage(); layers(d); font(d,9,false,SOFT);
      text(d,split(d,m.type+' '+m.number+(m.client?'  ·  '+m.client:''),R-M,9)[0],M,16); y=24;
      if(withHead) thead();
    }
    function need(h){ if(y+h>BOTTOM) newPage(false); }
    function thead(){
      font(d,8,false,SOFT); text(d,'Concepto',M,y); text(d,'Uds.',COL.uds,y,{align:'right'}); text(d,'Precio',COL.pr,y,{align:'right'}); text(d,'Importe',COL.imp,y,{align:'right'});
      y+=2.5; rule(d,M,y,R,INK,0.4); y+=1;
    }
    thead();
    m.lines.forEach(function(l){
      var n=split(d,l.name||'Sin nombre',CW,10.5,true), s=[];
      [l.desc,l.materials].forEach(function(t){ if(String(t||'').trim()) s=s.concat(split(d,t,CW,9)); });
      /* una línea muy larga se parte en trozos que caben en una página */
      var first=true;
      while(first||s.length){
        var head=first?n:split(d,(l.name||'')+' (continuación)',CW,10.5,true);
        var chunk=s.splice(0,45), h=3.5+head.length*4.6+chunk.length*4+2.5;
        if(y+h>BOTTOM) newPage(true);
        font(d,10.5,true); text(d,head,M,y+5.5);
        if(first){ font(d,10,false); text(d,l.units,COL.uds,y+5.5,{align:'right'}); text(d,l.price,COL.pr,y+5.5,{align:'right'}); text(d,l.amount,COL.imp,y+5.5,{align:'right'}); }
        if(chunk.length){ font(d,9,false,SOFT); text(d,chunk,M,y+5.5+head.length*4.6); }
        y+=h; rule(d,M,y,R); first=false;
      }
    });
    /* total */
    need(18); y+=4; rule(d,R-78,y,R,INK,0.4); y+=9;
    font(d,16,true); text(d,'Total',R-78,y); text(d,m.total,R,y,{align:'right'}); y+=8;

    /* recuadro de pago */
    var b=m.box;
    if(b){
      var tw=R-M-12-(b.qr?40:0), rows=[];
      if(b.rows) b.rows.forEach(function(r){ rows.push({l:split(d,r[0],tw-34,9.5),v:r[1]}); });
      var bt=b.body?split(d,b.body,tw,9.5):[];
      var rh=rows.reduce(function(a,r){ return a+r.l.length*4.3+2; },0);
      var bh=12+(b.big?9:0)+bt.length*4.4+rh+(b.foot?9:0)+3;
      if(b.qr) bh=Math.max(bh,42);
      need(bh+4); var by=y+2; fill(d,M,by,R-M,bh,TINT); fill(d,M,by,1.6,bh,AC);
      var cy=by+8; font(d,11,true); text(d,b.title,M+7,cy);
      if(b.big){ cy+=9; font(d,19,true,AC); text(d,b.big,M+7,cy); }
      if(bt.length){ cy+=6; font(d,9.5,false,SOFT); text(d,bt,M+7,cy); cy+=(bt.length-1)*4.4; }
      rows.forEach(function(r){ cy+=6.3; font(d,9.5,false); text(d,r.l,M+7,cy); font(d,9.5,true); text(d,r.v,M+7+tw,cy,{align:'right'}); cy+=(r.l.length-1)*4.3; });
      if(b.foot){ cy+=3.5; rule(d,M+7,cy,M+7+tw,AC,0.3); cy+=6; font(d,11.5,true,AC2); text(d,b.foot[0],M+7,cy); text(d,b.foot[1],M+7+tw,cy,{align:'right'}); }
      if(b.qr){
        var qx=R-36; qr(d,b.qr,qx,by+6,28);
        d.link(qx,by+6,28,28,{url:b.qr});
        font(d,7.5,false,SOFT); text(d,b.qrText,qx+14,by+39,{align:'center'});
      }
      y=by+bh+6;
    }
    /* frases */
    m.notes.forEach(function(n){
      var l=split(d,n,R-M,9); while(l.length){ need(4.4); var c=l.splice(0,Math.max(1,Math.floor((BOTTOM-y)/4.2))); font(d,9,false,SOFT); text(d,c,M,y+3.5); y+=c.length*4.2+1.6; }
    });
    /* pie de cada página */
    var tot=d.getNumberOfPages();
    for(var p=1;p<=tot;p++){ d.setPage(p); rule(d,M,H-15,R); font(d,8.5,false,SOFT); text(d,CONTACT,M,H-9.5); text(d,'Página '+p+' de '+tot,R,H-9.5,{align:'right'}); }
    return d;
  }

  /* ── Ticket de 80 mm (solo negro, para impresora térmica) ────────────── */
  function drawTicket(d,m){
    var P=5, X=80-P, C=40, y=5, K=[0,0,0];
    function t(s,size,bold,align){ var l=split(d,s,70,size,bold); d.setTextColor(0,0,0); text(d,l,align==='c'?C:P,y+size*0.3,align==='c'?{align:'center'}:undefined); y+=l.length*size*0.43+0.8; }
    function row(a,b,size,bold){ font(d,size,bold,K); var bw=d.getTextWidth(clean(b)); var l=split(d,a,70-bw-4,size,bold); d.setTextColor(0,0,0); text(d,l,P,y+size*0.3); text(d,b,X,y+size*0.3,{align:'right'}); y+=l.length*size*0.43+0.8; }
    function hr(){ y+=1.2; d.setLineDashPattern([1,0.8],0); rule(d,P,y,X,K,0.25); d.setLineDashPattern([],0); y+=2.8; }
    if(m.logo&&!m.brandText){ logo(d,m.logo,C-25,y,50,16); y+=18; }
    else { if(m.logo){ var w=Math.min(20,14*m.logo.w/m.logo.h); logo(d,m.logo,C-w/2,y,20,14); y+=16; } t(m.company,14,true,'c'); }
    t('Salamanca  ·  644 07 04 87',9,false,'c'); hr();
    t('Recibo de venta',11,true,'c'); y+=0.6; row(m.number,m.date,9);
    if(m.client) t('Cliente: '+m.client,9);
    hr();
    m.lines.forEach(function(l){
      row(l.units+' x '+(l.name||'Sin nombre'),l.amount,9.5);
      if(l.n!==1) t(l.price+' cada uno',8);
    });
    hr();
    row('Total',m.total,15,true); y+=0.5;
    row('Pagado con '+m.method,m.total,9.5);
    hr();
    m.notes.forEach(function(n){ t(n,8,false,'c'); y+=0.6; });
    t('Gracias por tu compra',10,true,'c'); t('silab3d.com  ·  @silab3d',9,false,'c'); y+=1;
    t('Acredita el pago. No sustituye a una factura.',7.5,false,'c');
    return y+6;
  }
  function ticket(m,JS){
    var h=drawTicket(new JS({unit:'mm',format:[80,3000]}),m);
    /* con alto menor que el ancho jsPDF giraría la página */
    var d=new JS({unit:'mm',format:[80,Math.max(81,Math.ceil(h))]}); drawTicket(d,m); return d;
  }

  window.PFDocPDF={ build:function(m,JS){ return m.kind==='ticket'?ticket(m,JS):a4(m,JS); } };
})();
