/* Generador de tests de purga (3MF para Bambu Studio, A1 · 0,4).
   Cada tira tiene 25 mm de ancho y una sola capa de base de 0,2 mm: 1 mm de largo = 5 mm³.
   Se imprime objeto a objeto con la purga a 0, así que la mezcla de colores queda sobre la tira. */
(function(g){
'use strict';
var ANCHO=25, PASO=33.5, MARGEN=25, LARGO_LIMPIEZA=375, MAX_TIRAS=7, MAX_COLORES=4, CAMA=256;

/* ── orden de impresión ──
   Cada tira se imprime en el color «a» mientras la boquilla aún tiene el color «de», así que cada
   cambio debe empezar donde acabó el anterior. Se recorre el grafo de cambios como un camino de
   Euler y donde no encaja se intercala una tira de limpieza. */
function ordenar(items){
  if(!items.length)return [];
  var bal={},vecinos={},nodos=[];
  function nodo(n){ if(!(n in bal)){ bal[n]=0; vecinos[n]=[]; nodos.push(n); } }
  items.forEach(function(e){ nodo(e.from); nodo(e.to); bal[e.from]++; bal[e.to]--; vecinos[e.from].push(e.to); vecinos[e.to].push(e.from); });
  var visto={},comps=[];
  nodos.forEach(function(n){ if(visto[n])return; var c=[],pila=[n]; visto[n]=1; while(pila.length){ var x=pila.pop(); c.push(x); vecinos[x].forEach(function(y){ if(!visto[y]){ visto[y]=1; pila.push(y); } }); } comps.push(c); });
  var cabos=comps.map(function(c){ var s=[],f=[]; nodos.forEach(function(n){ if(c.indexOf(n)<0)return; for(var i=0;i<bal[n];i++)s.push(n); for(var j=0;j<-bal[n];j++)f.push(n); }); if(!s.length){ s=[c[0]]; f=[c[0]]; } return {s:s,f:f}; });
  var sal={}; nodos.forEach(function(n){ sal[n]=[]; });
  items.forEach(function(e){ sal[e.from].push({to:e.to,item:e}); });
  var corte=null;
  cabos.forEach(function(c,k){ c.f.forEach(function(fin,j){ var dest=j<c.f.length-1?c.s[j+1]:cabos[(k+1)%cabos.length].s[0]; var v={to:dest,item:null}; sal[fin].push(v); if(k===cabos.length-1&&j===c.f.length-1)corte=v; }); });
  /* Hierholzer: los cambios reales se usan antes que los enlaces */
  var pila=[{n:cabos[0].s[0],e:null}],circ=[];
  while(pila.length){ var top=pila[pila.length-1],l=sal[top.n]; if(l.length){ var a=l.shift(); pila.push({n:a.to,e:a}); } else { pila.pop(); if(top.e)circ.push(top.e); } }
  circ.reverse();
  var i=circ.indexOf(corte); return circ.slice(i+1).concat(circ.slice(0,i));
}
/* tiras de una placa, en orden de impresión */
function planificar(items){
  var seq=ordenar(items),tiras=[],n=0,color=null;
  seq.forEach(function(a){
    if(a.item){ if(!tiras.length)tiras.push({tipo:'limpieza',color:a.item.from,len:LARGO_LIMPIEZA,primera:true}); tiras.push({tipo:'test',n:++n,from:a.item.from,color:a.item.to,len:a.item.len}); color=a.item.to; }
    else if(tiras.length&&a.to!==color){ tiras.push({tipo:'limpieza',from:color,color:a.to,len:1000}); color=a.to; }
  });
  return tiras;
}
function colores(items){ var c=[]; items.forEach(function(e){ [e.from,e.to].forEach(function(x){ if(c.indexOf(x)<0)c.push(x); }); }); return c; }

/* ── geometría ── */
var PX=0.45, /* lado de cada punto de las letras: 2,25 × 3,15 mm */
GLIFOS={'0':'11111,10001,10001,10001,10001,10001,11111','1':'00100,01100,00100,00100,00100,00100,01110','2':'11111,00001,00001,11111,10000,10000,11111','3':'11111,00001,00001,01111,00001,00001,11111','4':'10001,10001,10001,11111,00001,00001,00001','5':'11111,10000,10000,11111,00001,00001,11111','6':'11111,10000,10000,11111,10001,10001,11111','7':'11111,00001,00001,00001,00001,00001,00001','8':'11111,10001,10001,11111,10001,10001,11111','9':'11111,10001,10001,11111,00001,00001,11111',U:'10001,10001,10001,10001,10001,10001,11111',S:'11111,10000,10000,11111,00001,00001,11111',E:'11111,10000,10000,11110,10000,10000,11111',L:'10000,10000,10000,10000,10000,10000,11111'};
function anchoTexto(t){ return t.length*5*PX+(t.length-1)*PX; }
function Malla(){ this.v=[]; this.t=[]; }
Malla.prototype.vert=function(x,y,z,mapa){ var k=x.toFixed(3)+' '+y.toFixed(3)+' '+z.toFixed(3); if(mapa[k]==null){ mapa[k]=this.v.length; this.v.push([x,y,z]); } return mapa[k]; };
Malla.prototype.cara=function(m,a,b,c,d){ var s=this; var i=[a,b,c,d].map(function(p){ return s.vert(p[0],p[1],p[2],m); }); this.t.push([i[0],i[1],i[2]],[i[0],i[2],i[3]]); };
/* prisma de base x0..x1 × y0..y1 entre z0 y z1; «lados» dice qué caras laterales se cierran */
Malla.prototype.prisma=function(m,x0,y0,x1,y1,z0,z1,lados){
  lados=lados||{};
  this.cara(m,[x0,y0,z0],[x0,y1,z0],[x1,y1,z0],[x1,y0,z0]); this.cara(m,[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]);
  if(lados.s!==false)this.cara(m,[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]);
  if(lados.n!==false)this.cara(m,[x1,y1,z0],[x0,y1,z0],[x0,y1,z1],[x1,y1,z1]);
  if(lados.o!==false)this.cara(m,[x0,y1,z0],[x0,y0,z0],[x0,y0,z1],[x0,y1,z1]);
  if(lados.e!==false)this.cara(m,[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[x1,y0,z1]);
};
Malla.prototype.caja=function(x0,y0,x1,y1,z0,z1){ this.prisma({},x0,y0,x1,y1,z0,z1); };
/* texto en relieve: un solo cuerpo por carácter, sin caras interiores */
Malla.prototype.texto=function(t,x,y){
  var s=this;
  String(t).split('').forEach(function(ch,k){
    var f=GLIFOS[ch].split(','),m={},x0=x+k*6*PX;
    function on(c,r){ return r>=0&&r<7&&c>=0&&c<5&&f[r].charAt(c)==='1'; }
    for(var r=0;r<7;r++)for(var c=0;c<5;c++){ if(!on(c,r))continue; var ax=x0+c*PX,ay=y+(6-r)*PX;
      s.prisma(m,ax,ay,ax+PX,ay+PX,0.2,0.4,{o:!on(c-1,r),e:!on(c+1,r),n:!on(c,r-1),s:!on(c,r+1)}); }
  });
};
function largoMm(tira){ return (tira.primera?tira.len:tira.len+MARGEN)/5; }
function mallaTira(t){
  var L=largoMm(t),m=new Malla(); m.caja(0,0,ANCHO,L,0,0.2);
  if(t.tipo==='limpieza'){ m.texto('USELESS',(ANCHO-anchoTexto('USELESS'))/2,L/2-3.5*PX); return m; }
  for(var v=25;v<=t.len;v+=25){
    var y=v/5,larga=v%50===0;
    m.caja(larga?17:21,y-0.2,ANCHO,y+0.2,0.2,0.4);
    if(larga){ var x=16.2-anchoTexto(String(v)); m.texto(String(v),x,y-3.5*PX); if(v===1000)m.caja(0,y-0.2,x-0.8,y+0.2,0.2,0.4); }  /* límite de purga */
  }
  m.texto(String(t.n),1.2,L-1-7*PX);
  return m;
}

/* ── 3MF ── */
function xml(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function num(n){ return String(Math.round(n*10000)/10000); }
var CAB='<?xml version="1.0" encoding="UTF-8"?>\n';
/* o: {nombre, items:[{from,to,len}], hex:function(color), ajustes:objeto project_settings} */
function archivos(o){
  var tiras=planificar(o.items),cols=colores(o.items);
  if(!tiras.length)throw new Error('Añade al menos un cambio de color.');
  if(cols.length>MAX_COLORES)throw new Error('Máximo '+MAX_COLORES+' colores por estudio.');
  if(tiras.length>MAX_TIRAS)throw new Error('No caben: máximo '+MAX_TIRAS+' tiras por placa.');
  var x0=(CAMA-(tiras.length*PASO-(PASO-ANCHO)))/2,res='',build='',ms='',inst='';
  tiras.forEach(function(t,i){
    var m=mallaTira(t),mid=i*2+1,oid=i*2+2,nombre=t.tipo==='test'?t.n+' · '+t.from+' a '+t.color+' · '+t.len:'USELESS · '+t.color;
    res+='<object id="'+mid+'" type="model"><mesh><vertices>'+m.v.map(function(p){ return '<vertex x="'+num(p[0])+'" y="'+num(p[1])+'" z="'+num(p[2])+'"/>'; }).join('')+'</vertices><triangles>'+m.t.map(function(f){ return '<triangle v1="'+f[0]+'" v2="'+f[1]+'" v3="'+f[2]+'"/>'; }).join('')+'</triangles></mesh></object>'
      +'<object id="'+oid+'" type="model"><components><component objectid="'+mid+'" transform="1 0 0 0 1 0 0 0 1 0 0 0"/></components></object>';
    build+='<item objectid="'+oid+'" transform="1 0 0 0 1 0 0 0 1 '+num(x0+i*PASO)+' '+num((CAMA-largoMm(t))/2)+' 0" printable="1"/>';
    ms+='<object id="'+oid+'"><metadata key="name" value="'+xml(nombre)+'"/><metadata key="extruder" value="'+(cols.indexOf(t.color)+1)+'"/><part id="'+mid+'" subtype="normal_part"><metadata key="name" value="'+xml(nombre)+'"/><metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/></part></object>';
    inst+='<model_instance><metadata key="object_id" value="'+oid+'"/><metadata key="instance_id" value="0"/><metadata key="identify_id" value="'+(101+i)+'"/></model_instance>';
  });
  var aj=JSON.parse(JSON.stringify(o.ajustes)),hex=[0,1,2,3].map(function(i){ return cols[i]!=null?o.hex(cols[i]).toUpperCase():'#808080'; });
  aj.filament_colour=hex; aj.filament_multi_colour=hex.slice();
  aj.flush_multiplier=['0']; aj.flush_volumes_matrix=aj.flush_volumes_matrix.map(function(){ return '0'; });
  return {
    '[Content_Types].xml':CAB+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>',
    '_rels/.rels':CAB+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
    '3D/3dmodel.model':CAB+'<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021"><metadata name="Application">BambuStudio-02.09.02.65</metadata><metadata name="BambuStudio:3mfVersion">1</metadata><metadata name="Title">'+xml(o.nombre)+'</metadata><resources>'+res+'</resources><build>'+build+'</build></model>',
    'Metadata/model_settings.config':CAB+'<config>'+ms+'<plate><metadata key="plater_id" value="1"/><metadata key="plater_name" value="'+xml(o.nombre)+'"/><metadata key="locked" value="false"/>'+inst+'</plate></config>',
    'Metadata/project_settings.config':JSON.stringify(aj,null,1)
  };
}
/* zip sin compresión */
var TABLA=(function(){ var t=[],c,n,k; for(n=0;n<256;n++){ c=n; for(k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1; t[n]=c>>>0; } return t; })();
function crc(b){ var c=0xFFFFFFFF; for(var i=0;i<b.length;i++)c=TABLA[(c^b[i])&255]^(c>>>8); return (c^0xFFFFFFFF)>>>0; }
function zip(arch){
  var enc=new TextEncoder(),partes=[],central=[],pos=0;
  function reg(n,campos){ var b=new Uint8Array(n),v=new DataView(b.buffer),p=0; campos.forEach(function(c){ if(c[0]===2)v.setUint16(p,c[1],true); else v.setUint32(p,c[1],true); p+=c[0]; }); return b; }
  Object.keys(arch).forEach(function(nombre){
    var n=enc.encode(nombre),d=enc.encode(arch[nombre]),c=crc(d);
    var loc=reg(30,[[4,0x04034b50],[2,20],[2,0x800],[2,0],[2,0],[2,0x21],[4,c],[4,d.length],[4,d.length],[2,n.length],[2,0]]);
    var cen=reg(46,[[4,0x02014b50],[2,20],[2,20],[2,0x800],[2,0],[2,0],[2,0x21],[4,c],[4,d.length],[4,d.length],[2,n.length],[2,0],[2,0],[2,0],[2,0],[4,0],[4,pos]]);
    partes.push(loc,n,d); central.push(cen,n); pos+=30+n.length+d.length;
  });
  var tam=central.reduce(function(a,b){ return a+b.length; },0),num_=central.length/2;
  var fin=reg(22,[[4,0x06054b50],[2,0],[2,0],[2,num_],[2,num_],[4,tam],[4,pos],[2,0]]);
  var todo=partes.concat(central,[fin]),out=new Uint8Array(pos+tam+22),q=0; todo.forEach(function(b){ out.set(b,q); q+=b.length; });
  return out;
}
var api={MAX_TIRAS:MAX_TIRAS,MAX_COLORES:MAX_COLORES,planificar:planificar,colores:colores,archivos:archivos,generar:function(o){ return zip(archivos(o)); }};
if(typeof module!=='undefined'&&module.exports)module.exports=api; else g.Purga3mf=api;
})(this);
