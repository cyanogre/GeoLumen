'use strict';
const $=id=>document.getElementById(id);
const el=(tag,props={},...kids)=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(props)){if(k==='class')e.className=v;else if(k in e)e[k]=v;else e.setAttribute(k,v)}e.append(...kids.filter(k=>k!=null&&k!==false));return e};
const water=t=>['T'+t,'agua:Zi_laminas_q'+t,'Extensión fluvial para un periodo de retorno de '+t+' años. El color no indica la profundidad del agua.'];
const layers=[water(10),water(50),water(100),water(500),
  ['ZFP','agua:ZI_Laminas_ZFP','Zona de flujo preferente. Se muestra separada de las extensiones por periodo de retorno.'],
  ['Costa','costas:zim_laminas_q500','Inundación de origen marino para un periodo de retorno de 500 años.'],
  ['Ruido Ln',['aglomeracion','carretera','ferrocarril','aeropuerto'].map(k=>'evaluacionambiental:mer_'+k+'_ln').join(','),'Mapas de ruido nocturno de aglomeraciones, carreteras, ferrocarril y aeropuertos. La cobertura es parcial.'],
  ['Sismicidad',{host:'www.ign.es/wms-inspire/geofisica',name:'HazardArea2015.Int475'},'Intensidad sísmica esperada (EMS-98) para un periodo de retorno de 475 años, mapa de peligrosidad 2015 del IGN. Es peligrosidad regional: no describe el suelo concreto ni la respuesta del edificio.'],
  ['Terremotos',{host:'www.ign.es/wms-inspire/geofisica',name:'NZ.ObservedEvent'},'Epicentros del catálogo sísmico del IGN. La ausencia de puntos no implica ausencia de peligrosidad.'],
  ['Radón',{arcgis:'Potencial_riesgo_de_rad%C3%B3n'},'Potencial de radón del CSN publicado por el SIU (Ministerio de Vivienda). Es un mapa por cuadrículas: la concentración real solo se conoce midiendo en la vivienda.'],
  ['Suelo',{arcgis:'CLASES_DE_SUELO'},'Clases de suelo del SIU, armonizadas por el Ministerio de Vivienda a partir del planeamiento municipal.'],
  ['Catastro',{host:'ovc.catastro.meh.es/cartografia/INSPIRE/spadgcwms.aspx',name:'CP.CadastralParcel'},'Parcelario de la Dirección General del Catastro como imagen. No cubre País Vasco ni Navarra, que tienen catastro foral.'],
  ['Sin capa','','Solo se muestra la ortofoto. Alterna entre el vuelo histórico y la imagen actual.']];
const storageKey='vericasa.saved.1',econKey='vericasa.econ.1';
let saved=[];
try{saved=(JSON.parse(localStorage.getItem(storageKey))||[]).filter(s=>Geo.valid(s.lat,s.lon))}catch{}
let point={name:'València',lat:39.4699,lon:-.3763},origin=point,span=2300,active=2,old=false,revision=0,searchId=0,tab='resumen';
function button(label,fn,cls){const b=el('button',{type:'button',class:cls||''},label);b.onclick=fn;return b}
function coord(p){return p.lat.toFixed(5)+', '+p.lon.toFixed(5)}
function same(p){return coord(p)===coord(point)}
function badge(){
  $('count').textContent=saved.length;
  $('save').textContent=saved.some(same)?'✓ Guardado':'＋ Guardar';
}
function fetchImage(url,layer){
  const img=new Image();
  img.alt=layer?'Capa '+layers[active][0]:'Ortofoto del IGN';
  if(layer){img.id='overlay';img.style.opacity=$('opacity').value/100}
  $('images').append(img);
  return new Promise(resolve=>{
    let done=false;
    const finish=ok=>{if(done)return;done=true;clearTimeout(timer);if(!ok)img.remove();resolve(ok)};
    const timer=setTimeout(()=>finish(false),20000);
    img.onload=()=>finish(true);img.onerror=()=>finish(false);img.src=url;
  });
}
async function render(){
  const rev=++revision,center=Geo.project(point.lat,point.lon);
  const [label,layer,desc]=layers[active];
  $('kind').textContent=point.rc?'Dirección de CartoCiudad':'Explorar el entorno';
  $('name').textContent=point.name;
  $('detail').textContent=coord(point);
  $('now').setAttribute('aria-pressed',!old);
  $('past').setAttribute('aria-pressed',old);
  $('credits').textContent='© IGN · '+(old?'Vuelo americano':'PNOA')+(layer?' / '+(layer.arcgis?'SIU':layer.host?(layer.host.includes('catastro')?'Catastro':'IGN'):'MITECO'):'');
  $('info').textContent=desc+(old&&layer?' La capa temática no corresponde a 1956.':'');
  $('opacity').disabled=!layer;
  Array.from($('layers').children).forEach((b,i)=>b.setAttribute('aria-pressed',i===active));
  badge();
  if(A.key!==coord(point))resetAnalysis();
  drawOverlay();renderPanel();
  $('images').replaceChildren();
  $('status').textContent='Cargando cartografía…';
  const [bg,mask]=await Promise.all([fetchImage(Geo.mapUrl(center,span,null,old),false),
    layer?fetchImage(Geo.mapUrl(center,span,layer,false),true):true]);
  if(rev!==revision)return;
  const width=Math.round(span*Math.cos(point.lat*Math.PI/180));
  $('status').textContent=bg&&mask?label+' · '+width+' m de ancho · Arrastra para mover':
    'Falta '+(!bg&&!mask?'la cartografía':!bg?'la ortofoto':'la capa '+label)+'.';
  if(!bg||!mask)$('status').append(button('Reintentar',render));
}
function choose(p){
  searchId++;$('results').replaceChildren();$('query').value='';$('query').blur();
  origin=point=p;span=900;geom=null;if($('modal').open)$('modal').close();render();
  analyze();
}
function move(dx,dy){
  const [x,y]=Geo.project(point.lat,point.lon);
  const [lat,lon]=Geo.degrees([x+dx,y+dy]);
  if(!Geo.valid(lat,lon)){$('status').textContent='Fuera del ámbito de España.';return}
  point={lat,lon,name:'Punto seleccionado'};render();
}
let start=null;
$('map').onpointerdown=e=>{
  if(e.target.closest('button')||!e.isPrimary)return;
  start=[e.clientX,e.clientY];$('map').setPointerCapture(e.pointerId);
};
$('map').onpointercancel=()=>{start=null};
$('map').onpointerup=e=>{
  if(!start||!e.isPrimary)return;
  const box=$('map').getBoundingClientRect();
  let dx=start[0]-e.clientX,dy=e.clientY-start[1];start=null;
  if(Math.hypot(dx,dy)<6){dx=e.clientX-box.left-box.width/2;dy=box.top+box.height/2-e.clientY}
  move(dx*span/box.width,dy*span/box.width);
};
$('home').onclick=()=>{point=origin;render()};
$('plus').onclick=()=>{span=Math.max(150,span/2);render()};
$('minus').onclick=()=>{span=Math.min(36000,span*2);render()};
$('past').onclick=()=>{old=true;render()};
$('now').onclick=()=>{old=false;render()};
layers.forEach(([label],i)=>$('layers').append(button(label,()=>{active=i;render()})));
$('opacity').oninput=e=>{
  $('percent').textContent=e.target.value+' %';
  if($('overlay'))$('overlay').style.opacity=e.target.value/100;
};
$('query').oninput=()=>{searchId++;$('results').replaceChildren()};
$('search').onsubmit=async e=>{
  e.preventDefault();
  const id=++searchId, q=$('query').value.trim(),out=$('results'),p=Geo.coordinates(q);
  if(p)return choose(p);
  if(q.length<3||/^[\d\s.,;+-]+$/.test(q)){out.textContent='Escribe una dirección o coordenadas en España, por ejemplo 39.4699, -0.3763.';return}
  out.textContent='Buscando en CartoCiudad…';
  try{
    const response=await fetch('/search?q='+encodeURIComponent(q),{cache:'no-store'});
    if(!response.ok)throw Error();
    const items=await response.json();
    if(id!==searchId)return;
    out.replaceChildren();
    for(const item of items.slice(0,5)){
      if(!Geo.valid(item.lat,item.lng))continue;
      const name=item.address||item.muni||q;
      const label=item.muni&&!name.includes(item.muni)?name+', '+item.muni:name;
      out.append(button(label,()=>choose({name:label,lat:item.lat,lon:item.lng,rc:item.refCatastral||''})));
    }
    if(!out.children.length)out.textContent='Sin resultados con coordenadas. Añade número y municipio.';
  }catch{if(id===searchId)out.textContent='CartoCiudad no responde. Prueba con latitud y longitud.'}
};
function dialog(title,paragraphs){
  $('modalTitle').textContent=title;$('body').replaceChildren();
  for(const text of paragraphs)$('body').append(el('p',{},text));
  if(!$('modal').open)$('modal').showModal();
}
$('close').onclick=()=>$('modal').close();
$('help').onclick=()=>dialog('Cómo leer el mapa',[
  'Toca un punto para centrarlo o arrastra el mapa. El marcador indica la posición de consulta, no los límites de la finca. Centrar vuelve al último lugar buscado.',
  'T10, T50, T100 y T500 representan periodos de retorno. T100 equivale a una probabilidad anual del 1 % bajo las hipótesis del estudio. No significa que ocurra una vez cada siglo.',
  'La ZFP es una delimitación diferente. Cambia de capa para verla por separado. Los mapas no determinan por sí solos el riesgo de un edificio.',
  'El fondo histórico cambia la fotografía, no la fecha de las capas temáticas.',
  'Sismicidad y Radón son mapas a escala regional. Una zona sin color en cualquier capa puede ser falta de cobertura.',
  'En la sección Inmueble puedes ocultar el límite de parcela (amarillo discontinuo) y la huella edificada (naranja la de la parcela, blanco el entorno). En Entorno, los servicios de OpenStreetMap aparecen como puntos de colores.']);
$('privacy').onclick=()=>dialog('Fuentes y privacidad',[
  'VeriCasa 0.3.0 · App independiente de consulta cartográfica en España. No pertenece a ningún organismo.',
  'Las búsquedas de texto se envían a CartoCiudad (IGN). Al analizar un punto se envían sus coordenadas o su referencia a: Dirección General del Catastro, MITECO (SNCZI), IGN (sismicidad), Ministerio de Vivienda (SIU: radón del CSN, suelo y planeamiento) y Overpass API de OpenStreetMap.',
  'Del Catastro solo se piden datos no protegidos: referencia, parcela, edificios, uso, superficie y año. Nunca titulares ni valores catastrales.',
  'Las estimaciones económicas, la vista 3D y el sol por fachada se calculan en el dispositivo. No sustituyen una tasación, un estudio técnico ni el asesoramiento fiscal.',
  'Solo los puntos que guardas y los parámetros económicos se mantienen en el almacenamiento local de la app. Sin cuenta, GPS ni analítica propia.']);
function persist(next){
  try{localStorage.setItem(storageKey,JSON.stringify(next));saved=next;badge()}
  catch{$('status').textContent='No se pudo guardar en el dispositivo.'}
}
$('save').onclick=()=>persist(saved.some(same)?saved.filter(p=>!same(p)):[{name:point.name,lat:point.lat,lon:point.lon,rc:point.rc||''},...saved]);
function showSaved(){
  dialog('Guardados',saved.length?[]:['Pulsa Guardar junto al nombre de un lugar para consultarlo después.']);
  saved.forEach(p=>{
    $('body').append(el('div',{class:'savedrow'},button(p.name+' · '+coord(p),()=>choose(p)),button('Quitar',()=>{persist(saved.filter(i=>i!==p));showSaved()})));
  });
}
$('saved').onclick=showSaved;

/* ───── Análisis del punto ─────
   A guarda las respuestas en bruto de cada fuente para el punto A.key. Al cambiar de punto se reinicia y
   cualquier respuesta que llegue después se descarta por número de secuencia. Los hechos se derivan siempre
   de A.raw, así el resumen, las secciones y el informe enseñan exactamente lo mismo. */
let A={key:''},geom=null,seq=0;
const show={parcel:true,buildings:true,pois:true};
function resetAnalysis(){
  seq++;
  A={key:coord(point),at:{...point},started:false,raw:{},src:{},facade:null,unitPick:''};
}
async function getJson(url){const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error(r.status);return r.json()}
async function getText(url){const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error(r.status);return r.text()}
const ll=p=>'lat='+p.lat.toFixed(6)+'&lon='+p.lon.toFixed(6);
const SOURCE_NAMES={rc:'Catastro · referencia por coordenadas',catastro:'Catastro · parcela y edificios INSPIRE',dnp:'Catastro · datos no protegidos',
  inund:'MITECO · SNCZI (inundación)',sismo:'IGN · peligrosidad sísmica 2015',radon:'CSN vía SIU · potencial de radón',
  plan:'SIU · planeamiento vigente',suelo:'SIU · clases de suelo',sector:'SIU · ámbitos y sectores',osm:'OpenStreetMap · Overpass API'};
function analyze(){
  if(A.key!==coord(point))resetAnalysis();
  const id=seq,a=A,at=a.at;A.started=true;
  const stale=()=>id!==seq||a!==A;
  const run=async(key,fn)=>{
    a.src[key]={status:'loading'};update();
    try{const v=await fn();if(stale())return;a.raw[key]=v;a.src[key]={status:'ok',at:new Date()}}
    catch(e){if(stale())return;a.src[key]={status:'error',at:new Date()}}
    update();
  };
  const update=()=>{if(!stale()){drawOverlay();renderPanel()}};
  run('rc',async()=>Catastro.parseRc(await getJson('/catastro/rc?'+ll(at)))).then(()=>{if(!stale())catastro(a,id)});
  run('inund',async()=>{
    const out={};
    await Promise.all(['t10','t50','t100','t500','zfp','costa'].map(async k=>{
      try{out[k]=Sources.parseInfo(await getText('/info?layer='+k+'&'+ll(at)))}catch{out[k]={ok:false,features:[]}}
    }));
    if(!Object.values(out).some(v=>v.ok))throw Error('SNCZI sin respuesta');
    return out;
  });
  run('sismo',async()=>Sources.parseInfo(await getText('/info?layer=sismo&'+ll(at))));
  for(const k of ['radon','plan','suelo','sector'])run(k,async()=>Sources.parseIdentify(await getJson('/siu?layer='+k+'&'+ll(at))));
  run('osm',async()=>Sources.parseOsm(await getJson('/osm?'+ll(at)),at));
}
async function catastro(a,id){
  const stale=()=>id!==seq||a!==A;
  const r=a.raw.rc,carto=a.at.rc?String(a.at.rc).toUpperCase():'';
  const rc=carto||(r&&r.ok?r.rc:'');
  if(!rc)return;
  a.src.catastro={status:'loading'};a.src.dnp={status:'loading'};renderPanel();
  const rc14=rc.slice(0,14);
  const [parcelXml,buXml,dnp]=await Promise.all([
    getText('/catastro/parcel?rc='+rc14).catch(()=>null),
    getText('/catastro/buildings?'+ll(a.at)+'&r=130').catch(()=>''),
    getJson('/catastro/dnp?rc='+(Catastro.validRc(rc)?rc:rc14)).then(Sources.parseDnp).catch(()=>null)]);
  if(stale())return;
  const parcels=parcelXml?Catastro.parseParcels(parcelXml):[],parts=Catastro.parseBuildings(buXml||'');
  a.raw.catastro={rc14,parcel:parcels[0]||null,parts,buildingsOk:!!buXml};
  a.src.catastro=parcelXml!=null||buXml?{status:'ok',at:new Date()}:{status:'error',at:new Date()};
  a.raw.dnp=dnp;a.src.dnp=dnp?{status:'ok',at:new Date()}:{status:'error',at:new Date()};
  geom=parcels.length||parts.length?{at:a.at,rc:rc14,parcel:parcels[0]||null,parts}:null;
  drawOverlay();renderPanel();
}
async function pickUnit(rc){
  const a=A,id=seq;a.unitPick=rc;a.src.unit={status:'loading'};renderPanel();
  try{const d=Sources.parseDnp(await getJson('/catastro/dnp?rc='+rc));if(id!==seq||a!==A)return;a.raw.unit=d;a.src.unit={status:'ok',at:new Date()}}
  catch{if(id!==seq||a!==A)return;a.src.unit={status:'error',at:new Date()}}
  renderPanel();
}

/* ───── Hechos derivados ───── */
const roman=n=>['','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'][Math.round(n)]||String(n);
function buildFacts(){
  const F=[],a=A,r=a.raw,s=a.src,f=(...x)=>F.push(Facts.fact(...x)),now=new Date();
  const S=k=>({at:s[k]&&s[k].at});
  const fail=[];
  // Inmueble
  const rc=r.rc,carto=a.at.rc?String(a.at.rc).toUpperCase():'';
  const c=r.catastro,dnp=r.dnp&&r.dnp.ok?r.dnp:null,unit=r.unit&&r.unit.ok&&r.unit.unit?r.unit:(dnp&&dnp.unit?dnp:null);
  const sede=unit&&Sources.sedeUrl(unit.finca&&unit.finca.viewer);
  if(carto||rc&&rc.ok){
    const both=carto&&rc&&rc.ok&&carto.slice(0,14)===rc.rc;
    const value=carto||rc.rc;
    f('inmueble','Referencia catastral',value,both?'contrastado':'oficial',{source:both?'CartoCiudad y Catastro (por coordenadas)':carto?'CartoCiudad (IGN)':SOURCE_NAMES.rc,at:(s.rc||{}).at,verify:sede,
      note:both?'La dirección buscada y la posición dan la misma parcela.':carto&&rc&&!rc.ok?'El Catastro no confirma una referencia en la posición exacta (puede ser vía pública).':''});
  }else if(rc){
    const fo=Catastro.foral(a.at.lat,a.at.lon);
    f('inmueble','Referencia catastral',rc.none?'Sin referencia en estas coordenadas':'No disponible',rc.none?'oficial':'desconocido',{source:SOURCE_NAMES.rc,...S('rc'),note:fo?'Posible catastro foral de '+fo+'.':'Puede ser vía pública o zona sin parcela.'});
  }else if(s.rc&&s.rc.status==='error')fail.push({section:'inmueble',text:'El Catastro no respondió a la consulta de referencia.'});
  if(unit){
    const u=unit.unit;
    f('inmueble','Dirección catastral',u.address,'oficial',{source:SOURCE_NAMES.dnp,...S(r.unit?'unit':'dnp'),verify:sede});
    if(unit.finca&&unit.finca.type)f('inmueble','Tipo de finca',unit.finca.type,'oficial',{source:SOURCE_NAMES.dnp,...S('dnp')});
    if(u.uso)f('inmueble','Uso principal',u.uso,'oficial',{source:SOURCE_NAMES.dnp,...S('dnp'),note:/^RDL/.test(u.uso)?'Valor literal del Catastro (referencia normativa, no un uso descriptivo).':''});
    if(u.superficie)f('inmueble','Superficie construida',u.superficie.toLocaleString('es-ES')+' m²','oficial',{source:SOURCE_NAMES.dnp,...S('dnp'),note:'Superficie catastral; en división horizontal incluye la parte proporcional de elementos comunes. Puede diferir de la útil o la registral.'});
    if(u.year){f('inmueble','Año de construcción',u.year,'oficial',{source:SOURCE_NAMES.dnp,...S('dnp'),note:'Año de la construcción principal o de la última reforma integral que conste.'});
      f('inmueble','Antigüedad',(now.getFullYear()-u.year)+' años','calculo',{source:'Cálculo sobre el año del Catastro'})}
    if(u.coef&&!/^100,0+$/.test(u.coef))f('inmueble','Coeficiente de participación',u.coef.replace(/0+$/,'').replace(/,$/,'')+' %','oficial',{source:SOURCE_NAMES.dnp,...S('dnp')});
    for(const k of unit.constructions||[])if(k.surface)f('inmueble','Construcción · '+(k.use||k.type).toLowerCase()+(k.floor?' (planta '+k.floor+')':''),k.surface+' m²','oficial',{source:SOURCE_NAMES.dnp,...S('dnp')});
  }
  if(dnp&&dnp.units)f('inmueble','Inmuebles en la parcela',dnp.units.length+' ('+[...new Set(dnp.units.map(u=>u.uso).filter(Boolean))].join(', ')+')','oficial',{source:SOURCE_NAMES.dnp,...S('dnp'),note:'Elige el tuyo en la lista para ver sus datos.'});
  if(s.dnp&&s.dnp.status==='error')fail.push({section:'inmueble',text:'El Catastro no devolvió los datos del inmueble (uso, superficie, año).'});
  let insideParcel=null,volume=0;
  if(c){
    const to=Geo.local(a.at.lat,a.at.lon);
    if(c.parcel){
      insideParcel=c.parcel.polygons.some(poly=>Geo.inPolygon([0,0],poly.map(r=>r.map(to))));
      f('inmueble','Superficie gráfica de parcela',c.parcel.area?c.parcel.area.toLocaleString('es-ES')+' m²':'No informada','oficial',{source:SOURCE_NAMES.catastro,...S('catastro'),note:'Precisión nominal de la escala de captura catastral.'});
      const holes=c.parcel.polygons.reduce((n,p)=>n+p.length-1,0);
      if(holes)f('inmueble','Huecos en la parcela',holes+(holes>1?' recintos excluidos':' recinto excluido'),'oficial',{source:SOURCE_NAMES.catastro,...S('catastro')});
    }
    const mine=c.parts.filter(p=>p.rc===c.rc14);
    if(mine.length){
      const fl=mine.map(p=>p.floors).filter(v=>v!=null);
      f('inmueble','Partes edificadas',mine.length+' · hasta '+(fl.length?Math.max(...fl):'?')+' plantas sobre rasante','oficial',{source:SOURCE_NAMES.catastro,...S('catastro')});
      for(const p of mine)volume+=p.polygons.reduce((t,poly)=>t+Geo.polygonArea(poly.map(r=>r.map(to))),0)*(p.floors||0);
      f('inmueble','Altura aproximada',fl.length?'≈ '+Math.max(...fl)*Solar.FLOOR+' m':'Sin dato','calculo',{source:'Plantas del Catastro × '+Solar.FLOOR+' m',note:'El Catastro no publica alturas.'});
    }
  }
  if(s.catastro&&s.catastro.status==='error')fail.push({section:'inmueble',text:'No se pudo descargar la geometría del Catastro.'});
  if(a.facade)for(const g of a.facade)f('inmueble','Sol directo · fachada '+g.orientation+' ('+Math.round(g.length)+' m)',g.hours[0].toFixed(1)+' h el 21 dic · '+g.hours[1].toFixed(1)+' h el 20 mar · '+g.hours[2].toFixed(1)+' h el 21 jun','calculo',{source:'Cálculo solar de VeriCasa',note:'A media altura, con sombras de edificios a ≈130 m; sin relieve ni arbolado.'});
  // Riesgos
  const inund=r.inund;
  if(inund){
    const names={t10:10,t50:50,t100:100,t500:500};
    const ok=Object.keys(names).filter(k=>inund[k]&&inund[k].ok);
    const inside=ok.filter(k=>inund[k].features.length).sort((x,y)=>names[x]-names[y]);
    if(inside.length){
      const ft=inund[inside[0]].features[0],T=names[inside[0]];
      const ficha=ft.id_zona?'https://gis.miteco.gob.es/geoportal-ws/visor-fichas/Default?nombre=ZI_LAMINAS_Q'+T+'&claves=ID_ZONA&valores='+encodeURIComponent(ft.id_zona):'';
      f('riesgos','Inundación fluvial','Dentro de la zona inundable de T'+T+(inside.length>1?' (y de '+inside.slice(1).map(k=>'T'+names[k]).join(', ')+')':''),'oficial',{source:'MITECO · SNCZI'+(ft.documento?' · '+ft.documento:''),...S('inund'),verify:ficha,
        note:[ft.rio&&'Cauce: '+ft.rio,ft.fecha_apro&&'aprobado '+ft.fecha_apro.slice(0,10),ft.hipotesis].filter(Boolean).join(' · ')+'. La lámina no indica calado ni daño en el edificio.'});
    }else if(ok.length===4)f('riesgos','Inundación fluvial','Sin intersección con las láminas publicadas T10–T500','oficial',{source:'MITECO · SNCZI',...S('inund'),verify:'https://sig.mapama.gob.es/snczi/',note:'No certifica ausencia de riesgo: solo se cartografían los tramos con riesgo potencial significativo estudiados.'});
    if(ok.length<4)f('riesgos','Inundación fluvial · periodos sin respuesta',Object.keys(names).filter(k=>!ok.includes(k)).map(k=>'T'+names[k]).join(', '),'desconocido',{source:'MITECO · SNCZI',note:'Servicio sin respuesta: estado desconocido.'});
    const z=inund.zfp;
    f('riesgos','Zona de flujo preferente',z&&z.ok?(z.features.length?'El punto está en la ZFP':'Sin intersección con la ZFP publicada'):'Sin respuesta',z&&z.ok?'oficial':'desconocido',{source:'MITECO · SNCZI',...S('inund'),note:z&&z.ok&&z.features.length?'La ZFP limita usos y obras: consulta al organismo de cuenca.':''});
    const co=inund.costa;
    f('riesgos','Inundación marina T500',co&&co.ok?(co.features.length?'Dentro de la zona inundable de origen marino':'Sin intersección con la lámina publicada'):'Sin respuesta',co&&co.ok?'oficial':'desconocido',{source:'MITECO · Costas',...S('inund')});
  }else if(s.inund&&s.inund.status==='error')fail.push({section:'riesgos',text:'El SNCZI no respondió: el riesgo de inundación queda desconocido.'});
  const sis=r.sismo;
  if(sis&&sis.ok){
    const v=sis.features[0]&&Number(sis.features[0].int0475);
    f('riesgos','Peligrosidad sísmica',v?'Intensidad '+roman(v)+' (EMS-98) para 475 años':'Sin valor en el mapa',v?'modelo':'desconocido',{source:SOURCE_NAMES.sismo,...S('sismo'),verify:'https://www.ign.es/web/ign/portal/sis-peligrosidad-sismica',note:'Peligrosidad regional en roca o suelo firme: el suelo local y la estructura pueden amplificarla o reducirla.'});
  }else if(s.sismo&&s.sismo.status!=='loading')f('riesgos','Peligrosidad sísmica','Sin respuesta','desconocido',{source:SOURCE_NAMES.sismo});
  const rad=r.radon;
  if(rad&&rad.ok){
    const at=rad.features[0];
    f('riesgos','Potencial de radón',at?at['Potencial riesgo de radón']||at.cat_radon:'Sin dato en el mapa',at?'modelo':'desconocido',{source:SOURCE_NAMES.radon,...S('radon'),verify:'https://www.csn.es/mapa-del-potencial-de-radon-en-espana',
      note:'P90 de la concentración en planta baja por cuadrícula. Nivel de referencia en edificios: 300 Bq/m³ (CTE DB HS 6). Solo una medición en la vivienda da el valor real.'});
  }else if(s.radon&&s.radon.status!=='loading')f('riesgos','Potencial de radón','Sin respuesta','desconocido',{source:SOURCE_NAMES.radon});
  if(a.started){
    f('riesgos','Ruido','Sin consulta puntual','desconocido',{source:'MITECO · mapas estratégicos de ruido',note:'Los mapas son isófonas por fuente: revisa visualmente la capa Ruido Ln. Ln (noche) no equivale a Lden.'});
    f('riesgos','Incendio forestal y deslizamientos','No incluidos','desconocido',{note:'Sin servicio nacional abierto verificado en esta versión. Consulta los visores autonómicos.'});
  }
  // Urbanismo
  const plan=r.plan&&r.plan.ok&&r.plan.features[0],suelo=r.suelo&&r.suelo.ok&&r.suelo.features[0];
  let planYear=null;
  if(plan){
    planYear=Number(plan.FechaFigura)||null;
    f('urbanismo','Municipio',plan.NAMEUNIT+' (INE '+plan.CodINE+')','oficial',{source:SOURCE_NAMES.plan,...S('plan')});
    f('urbanismo','Planeamiento general vigente',(plan.FiguraVigente||'Sin figura')+(plan.FechaFigura?' · '+plan.FechaFigura:''),'oficial',{source:SOURCE_NAMES.plan,...S('plan'),verify:/^https:\/\//.test(plan.UrlLink||'')?plan.UrlLink:'',note:plan.textolink||'Registro autonómico de planeamiento'});
    if(planYear)f('urbanismo','Antigüedad del plan',(now.getFullYear()-planYear)+' años','calculo',{source:'Cálculo sobre la fecha del SIU'});
  }else if(s.plan&&s.plan.status==='error')fail.push({section:'urbanismo',text:'El SIU no respondió: planeamiento desconocido.'});
  if(suelo)f('urbanismo','Clase de suelo',suelo.ClaseSuelo+(suelo.NuclRural==='1'?' · núcleo rural':''),'modelo',{source:SOURCE_NAMES.suelo,...S('suelo'),note:'Clasificación armonizada por el Ministerio. La delimitación vinculante está en el plan municipal.'});
  else if(r.suelo&&r.suelo.ok)f('urbanismo','Clase de suelo','Sin dato en el SIU','desconocido',{source:SOURCE_NAMES.suelo});
  const sec=r.sector&&r.sector.ok?r.sector.features:null;
  if(sec)f('urbanismo','Ámbito o sector de desarrollo',sec.length?sec.map(x=>x.Nombre||x.NOMBRE||x.nombre||x.Denominacion||Object.values(x).find(v=>typeof v==='string'&&v.length>3)).join(', '):'No consta en el SIU','modelo',{source:SOURCE_NAMES.sector,...S('sector')});
  if(a.started)f('urbanismo','Licencias, protección patrimonial y cargas','Consulta en el ayuntamiento','desconocido',{note:'Pide un certificado o cédula urbanística y revisa el Registro de la Propiedad (nota simple).'});
  // Entorno y conectividad
  const osm=r.osm;let stale=0,total=0;
  if(osm&&osm.ok){
    const limit={hospital:8000,tren:3000,bus:800,super:1200,proximidad:1200,centro:1200,parque:1200,juegos:1200,deporte:1200};
    for(const [group,kind,label] of Sources.categories){
      const list=osm.items.filter(i=>i.kind===kind),near=list[0],R=limit[kind]||2000;
      const section=group==='transporte'?'conectividad':'entorno';
      if(near){
        total++;if(near.edited&&now-new Date(near.edited)>5*365.25*864e5)stale++;
        const in500=list.filter(i=>i.distance<=500).length,in1k=list.filter(i=>i.distance<=1000).length;
        f(section,label,(near.name||'Sin nombre')+' · '+Math.round(near.distance)+' m (≈'+Sources.walk(near.distance)+' min a pie)','colaborativo',
          {source:SOURCE_NAMES.osm,...S('osm'),verify:Sources.osmUrl(near.osm),note:'En 500 m: '+in500+' · en 1 km: '+in1k+'. Línea recta; minutos estimados. Editado en OSM: '+(near.edited||'?')+'.'});
      }else if(['hospital','centro','farmacia','infantil','colegio','super','proximidad','bus','tren','parque'].includes(kind))f(section,label,'Ninguno en OSM a menos de '+(R>=1000?(R/1000).toLocaleString('es-ES')+' km':R+' m'),'colaborativo',{source:SOURCE_NAMES.osm,...S('osm'),note:'Puede faltar en OpenStreetMap.'});
    }
  }else if(s.osm&&s.osm.status==='error')fail.push({section:'entorno',text:'OpenStreetMap no respondió: servicios cercanos desconocidos.'});
  if(a.started)f('conectividad','Cobertura de fibra y móvil','Sin fuente abierta por dirección','desconocido',{note:'El Ministerio solo publica informes de cobertura agregados. Consulta a las operadoras con la dirección exacta.'});
  // Economía
  const e=economy();
  if(e.price){
    const est=Economia.estimate(e);
    f('economia','Precio de compra',Economia.euro(est.price),'supuesto',{source:'Introducido por ti'});
    if(est.perM2)f('economia','Precio por m² construido',Economia.euro(est.perM2)+'/m²','calculo',{source:'Precio ÷ superficie '+(e.surfaceFrom||'introducida'),note:'Con superficie catastral construida; no es la útil.'});
    f('economia','Impuestos de compra',Economia.euro(est.taxes)+' ('+est.taxName+')','supuesto',{source:'Tipo editable',note:e.isNew?'Vivienda nueva: IVA y AJD autonómico.':'Segunda mano: ITP autonómico. Tramos y bonificaciones (jóvenes, familia numerosa…) no aplicados.'});
    f('economia','Notaría, registro, gestoría y tasación',Economia.euro(est.fees),'supuesto',{source:'Valores por defecto editables',note:'Desde 2019 los gastos de la escritura de hipoteca los paga la entidad, salvo la tasación.'});
    if(est.principal>0){
      f('economia','Préstamo necesario',Economia.euro(est.principal)+' ('+Math.round(est.ltv*100)+' % del precio)','calculo',{source:'Cálculo de VeriCasa'});
      f('economia','Cuota mensual estimada',Economia.euro(est.monthly)+' · '+e.years+' años al '+e.rate+' %','calculo',{source:'Sistema francés, tipo fijo supuesto'});
      f('economia','Intereses totales',Economia.euro(est.interest),'calculo',{source:'Cálculo de VeriCasa'});
    }
    if(est.effort!=null)f('economia','Esfuerzo sobre ingresos netos',Math.round(est.effort*100)+' %','calculo',{source:'Cuota ÷ ingresos introducidos'});
    for(const w of est.warnings)fail.push({section:'economia',text:w,severity:'aviso'});
  }
  const parcelRc=c&&c.rc14;
  if(carto&&rc&&rc.ok&&carto.slice(0,14)!==rc.rc)for(const x of F)if(x.section==='inmueble'&&x.level!=='calculo'||x.section==='inmueble'&&/Sol directo|Antigüedad|Altura/.test(x.label))
    x.note='⚠ Depende de la referencia '+carto.slice(0,14)+', en conflicto con la posición. '+x.note;
  const warnings=Facts.checks({rcCarto:carto,rcCoord:rc&&rc.ok?rc.rc:'',insideParcel,cartoName:carto?a.at.name:'',
    dnpNumber:unit&&unit.unit.number,singleUnit:!!(dnp&&dnp.unit&&!r.unit&&/sin divisi/i.test(dnp.finca&&dnp.finca.type||'')),
    dnpSurface:dnp&&dnp.unit&&dnp.unit.superficie,volumeSurface:volume,foral:!rc||rc.ok?'':Catastro.foral(a.at.lat,a.at.lon),
    planYear,now,osmTotal:total,osmStale:stale,failed:fail});
  return {facts:F,warnings,parcelRc};
}

/* ───── Panel por secciones ───── */
const TABS=[['resumen','Resumen'],['inmueble','Inmueble'],['riesgos','Riesgos'],['entorno','Entorno'],['urbanismo','Urbanismo'],['economia','Economía'],['informe','Informe']];
TABS.forEach(([k,label])=>{const b=button(label,()=>{tab=k;renderPanel();drawOverlay()});b.dataset.tab=k;b.setAttribute('role','tab');$('tabs').append(b)});
function levelBadge(level){const L=Facts.LEVELS[level];return el('span',{class:'lv lv-'+level,title:L.text},L.short+' '+L.label)}
function link(text,href){return el('a',{href,rel:'noopener'},text)}
function factItem(f){
  const meta=el('div',{class:'meta'});
  if(f.source)meta.append(f.source+(f.at?' · '+Facts.stamp(f.at):''));
  if(f.verify){meta.append(' · ');meta.append(link('Comprobar en la fuente ↗',f.verify))}
  return el('li',{class:'fact'},el('div',{class:'fhead'},levelBadge(f.level),el('span',{class:'flabel'},f.label)),el('div',{class:'fvalue'},f.value),f.note?el('div',{class:'fnote'},f.note):null,meta);
}
function factList(list){return list.length?el('ul',{class:'facts'},...list.map(factItem)):el('p',{class:'hint'},'Sin datos todavía.')}
function warningList(ws){return el('ul',{class:'warnings'},...ws.map(w=>el('li',{class:'w-'+w.severity},el('b',{},w.severity==='conflicto'?'Conflicto entre fuentes':w.severity==='aviso'?'Aviso':'Nota'),' ',w.text)))}
function sourcesStatus(keys){
  return el('p',{class:'sources'},...keys.filter(k=>A.src[k]).map(k=>{const st=A.src[k].status;return el('span',{class:'src src-'+st},(st==='ok'?'✓ ':st==='loading'?'… ':'✕ ')+SOURCE_NAMES[k])}));
}
function analyzeButton(){
  if(A.started)return null;
  return el('div',{class:'cta'},el('p',{},'Analiza este punto para consultar Catastro, riesgos, planeamiento y servicios cercanos. Cada dato indicará su fuente y su nivel de verificación.'),button('Analizar este punto',analyze,'solid'));
}
function renderPanel(){
  const panel=$('panel');if(!panel)return;
  Array.from($('tabs').children).forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===tab));
  const {facts,warnings}=buildFacts();
  const of=s=>facts.filter(f=>f.section===s),wOf=s=>warnings.filter(w=>w.section===s);
  const body=[];
  if(tab!=='economia'&&tab!=='informe'){const c=analyzeButton();if(c)body.push(c)}
  if(tab==='resumen'){
    const cnt=Facts.counts(facts);
    body.push(el('h3',{},'Verificación de los datos'),
      el('div',{class:'chips'},...Facts.ORDER.filter(l=>cnt[l]).map(l=>el('span',{class:'chip lv-'+l,title:Facts.LEVELS[l].text},cnt[l]+' · '+Facts.LEVELS[l].label))),
      el('p',{class:'hint'},'Los niveles no se mezclan ni se promedian. Un dato derivado tiene el nivel de su fuente más débil. Toca «Comprobar en la fuente» para verlo en el organismo oficial.'));
    if(warnings.length)body.push(el('h3',{},'Avisos y cruces entre fuentes'),warningList(warnings));
    const key=['Referencia catastral','Año de construcción','Superficie construida','Inundación fluvial','Peligrosidad sísmica','Potencial de radón','Clase de suelo','Planeamiento general vigente'];
    const top=key.map(k=>facts.find(f=>f.label===k)).filter(Boolean);
    const near=['Hospital','Centro de salud','Farmacia','Colegio','Supermercado','Tren','Parada'].map(k=>facts.find(f=>f.label.startsWith(k)&&f.level==='colaborativo')).filter(Boolean);
    if(top.length||near.length)body.push(el('h3',{},'Datos clave'),factList([...top,...near]));
    body.push(sourcesStatus(Object.keys(SOURCE_NAMES)));
    body.push(el('details',{class:'legend-levels'},el('summary',{},'Qué significa cada nivel'),
      el('ul',{},...Facts.ORDER.map(l=>el('li',{},levelBadge(l),' ',Facts.LEVELS[l].text)))));
  }
  if(tab==='inmueble'){
    if(wOf('inmueble').length)body.push(warningList(wOf('inmueble')));
    const dnp=A.raw.dnp;
    if(dnp&&dnp.ok&&dnp.units){
      const sel=el('select',{'aria-label':'Inmueble de la parcela'},el('option',{value:''},'Elige el inmueble ('+dnp.units.length+')'),
        ...dnp.units.map(u=>el('option',{value:u.rc,selected:u.rc===A.unitPick},[u.stair&&'Esc. '+u.stair,u.floor&&'Pl. '+u.floor,u.door&&'Pt. '+u.door].filter(Boolean).join(' ')+' · '+u.uso+' · '+(u.superficie||'?')+' m² · '+u.rc)));
      sel.onchange=()=>sel.value&&pickUnit(sel.value);
      body.push(el('label',{class:'pick'},'Inmueble',sel));
    }
    body.push(factList(of('inmueble')),sourcesStatus(['rc','catastro','dnp']));
    const tg=el('div',{class:'toggles'});
    for(const [k,label] of [['parcel','Límite de parcela'],['buildings','Huella edificada']]){
      const i=el('input',{type:'checkbox',checked:show[k]});i.onchange=()=>{show[k]=i.checked;drawOverlay()};
      tg.append(el('label',{},i,' '+label));
    }
    body.push(tg,el('p',{class:'legend'},el('span',{class:'sw pt'}),'Punto consultado ',el('span',{class:'sw pc'}),'Parcela ',el('span',{class:'sw bu'}),'Edificación de la parcela ',el('span',{class:'sw ot'}),'Otras edificaciones'));
    if(geom&&coord(geom.at)!==coord(point))body.push(el('p',{class:'hint'},'La geometría dibujada corresponde a la consulta en '+coord(geom.at)+', no al punto actual.'));
    body.push(el('div',{class:'actions'},button('Ver en 3D y sol',open3d,'solid')));
  }
  if(tab==='riesgos'){
    if(wOf('riesgos').length)body.push(warningList(wOf('riesgos')));
    body.push(factList(of('riesgos')),sourcesStatus(['inund','sismo','radon']),
      el('p',{class:'hint'},'Las consultas se hacen en el punto exacto. Una respuesta «sin intersección» no certifica ausencia de riesgo. Usa las capas del mapa para ver el contexto.'));
  }
  if(tab==='entorno'){
    if(wOf('entorno').length)body.push(warningList(wOf('entorno')));
    for(const g of ['salud','educacion','compras','servicios','ocio']){
      const kinds=Sources.categories.filter(c=>c[0]===g).map(c=>c[2]);
      const list=of('entorno').filter(f=>kinds.some(k=>f.label.startsWith(k)));
      if(list.length)body.push(el('h3',{},Sources.groups[g]),factList(list));
    }
    body.push(el('h3',{},'Conectividad y transporte'),factList(of('conectividad')));
    const i=el('input',{type:'checkbox',checked:show.pois});i.onchange=()=>{show.pois=i.checked;drawOverlay()};
    body.push(el('div',{class:'toggles'},el('label',{},i,' Mostrar servicios en el mapa')),sourcesStatus(['osm']),
      el('p',{class:'hint'},'OpenStreetMap es colaborativo: comprueba horarios y servicios de sanidad y educación en los catálogos autonómicos. Las distancias son en línea recta.'));
  }
  if(tab==='urbanismo'){
    if(wOf('urbanismo').length)body.push(warningList(wOf('urbanismo')));
    body.push(factList(of('urbanismo')),sourcesStatus(['plan','suelo','sector']));
  }
  if(tab==='economia')body.push(...economyForm(of('economia'),wOf('economia')));
  if(tab==='informe')body.push(...reportForm());
  panel.replaceChildren(...body);
}

/* ───── Economía ───── */
let econ={};
try{econ=JSON.parse(localStorage.getItem(econKey))||{}}catch{}
function economy(){
  const u=A.raw.unit&&A.raw.unit.ok&&A.raw.unit.unit||A.raw.dnp&&A.raw.dnp.ok&&A.raw.dnp.unit;
  const plan=A.raw.plan&&A.raw.plan.ok&&A.raw.plan.features[0];
  const auto=Economia.region(u&&u.provinceCode||plan&&String(plan.CodINE||'').padStart(5,'0').slice(0,2)||'');
  const region=econ.region||auto;
  const e={...Economia.defaults,itp:Economia.itpDefault[region]||Economia.defaults.itp,...econ,region};
  e.surfaceFrom=econ.surface?'introducida':'';
  if(!econ.surface&&u&&u.superficie){e.surface=u.superficie;e.surfaceFrom='construida del Catastro'}
  e.autoRegion=auto;
  return e;
}
function economyForm(list,ws){
  const e=economy(),out=[];
  const num=(key,label,step,suffix)=>{
    const i=el('input',{type:'number',inputMode:'decimal',step:step||'any',min:'0',value:e[key]||e[key]===0?e[key]:''});
    i.onchange=()=>{if(i.value==='')delete econ[key];else econ[key]=Number(i.value);save();renderPanel()};
    return el('label',{class:'field'},el('span',{},label),el('span',{class:'inp'},i,suffix?el('small',{},suffix):null));
  };
  const save=()=>{try{localStorage.setItem(econKey,JSON.stringify(econ))}catch{}};
  const reg=el('select',{},el('option',{value:''},'Comunidad autónoma'),...Object.entries(Economia.ccaa).map(([k,v])=>el('option',{value:k,selected:k===e.region},v)));
  reg.onchange=()=>{econ.region=reg.value;delete econ.itp;save();renderPanel()};
  const kind=el('select',{},el('option',{value:'0',selected:!e.isNew},'Segunda mano (ITP)'),el('option',{value:'1',selected:e.isNew},'Obra nueva (IVA + AJD)'));
  kind.onchange=()=>{econ.isNew=kind.value==='1';save();renderPanel()};
  out.push(el('h3',{},'Datos de la operación'),
    el('p',{class:'hint'},'Todo lo que escribes aquí es un supuesto: se guarda solo en este dispositivo. Los tipos por defecto son orientativos y pueden no estar al día; verifica en tu hacienda autonómica.'),
    el('div',{class:'form'},num('price','Precio','1000','€'),num('surface','Superficie','1','m²'),
      el('label',{class:'field'},el('span',{},'Comunidad'+(e.autoRegion?' (detectada: '+Economia.ccaa[e.autoRegion]+')':'')),reg),
      el('label',{class:'field'},el('span',{},'Tipo de vivienda'),kind),
      e.isNew?num('iva','IVA','0.1','%'):num('itp','ITP','0.1','%'),e.isNew?num('ajd','AJD','0.1','%'):null,
      num('savings','Ahorros aportados','1000','€'),num('rate','Interés (TIN)','0.05','%'),num('years','Plazo','1','años'),num('income','Ingresos netos mensuales','100','€')),
    el('details',{},el('summary',{},'Gastos supuestos'),el('div',{class:'form'},num('notary','Notaría compraventa','0.05','% (mín. 600 €)'),num('registry','Registro','0.05','% (mín. 400 €)'),num('agency','Gestoría','50','€'),num('appraisal','Tasación','50','€'))),
    button('Restablecer valores',()=>{econ={};save();renderPanel()}));
  if(ws.length)out.push(warningList(ws));
  out.push(el('h3',{},'Estimación'),list.length?factList(list):el('p',{class:'hint'},'Introduce el precio para calcular impuestos, gastos y cuota.'));
  return out;
}

/* ───── Informe por categorías ───── */
const reportSel=new Set(Object.keys(Facts.SECTIONS));
function reportForm(){
  const out=[el('p',{class:'hint'},'Elige las categorías. El informe incluye el nivel de verificación de cada dato, los avisos entre fuentes y la lista de fuentes con la hora de consulta.')];
  const box=el('div',{class:'toggles'});
  for(const [k,label] of Object.entries(Facts.SECTIONS)){
    const i=el('input',{type:'checkbox',checked:reportSel.has(k)});i.onchange=()=>{i.checked?reportSel.add(k):reportSel.delete(k)};
    box.append(el('label',{},i,' '+label));
  }
  out.push(box,el('div',{class:'actions'},button('Generar informe',makeReport,'solid')),el('div',{id:'reportView'}));
  if(!A.started)out.push(el('p',{class:'hint'},'Aún no has analizado este punto: el informe solo tendrá los datos disponibles.'));
  return out;
}
function makeReport(){
  const {facts,warnings}=buildFacts(),sections=[...reportSel],created=new Date();
  const meta={title:'Informe de '+point.name,place:point.name,coords:'φ '+point.lat.toFixed(6)+', λ '+point.lon.toFixed(6)+' · WGS 84',created};
  const doc=el('article',{class:'report'},el('h1',{},'VeriCasa · Informe'),el('p',{class:'rmeta'},meta.place+' · '+meta.coords+' · generado el '+Facts.stamp(created)),
    el('div',{class:'chips'},...Facts.ORDER.map(l=>el('span',{class:'chip lv-'+l},Facts.LEVELS[l].short+' '+Facts.LEVELS[l].label))));
  const ws=warnings.filter(w=>sections.includes(w.section));
  if(ws.length)doc.append(el('h2',{},'Avisos y cruces entre fuentes'),warningList(ws));
  for(const s of sections){
    const fs=facts.filter(f=>f.section===s);
    doc.append(el('h2',{},Facts.SECTIONS[s]));
    if(!fs.length){doc.append(el('p',{class:'hint'},'Sin datos en esta categoría.'));continue}
    const t=el('table',{},el('thead',{},el('tr',{},...['Nivel','Dato','Valor','Fuente y fecha'].map(h=>el('th',{},h)))));
    const tb=el('tbody');
    for(const f of fs)tb.append(el('tr',{},el('td',{},levelBadge(f.level)),el('td',{},f.label),el('td',{},f.value,f.note?el('div',{class:'fnote'},f.note):null),
      el('td',{},f.source+(f.at?' · '+Facts.stamp(f.at):''),f.verify?el('div',{class:'fnote'},f.verify):null)));
    t.append(tb);doc.append(t);
  }
  doc.append(el('p',{class:'disclaimer'},'Consulta orientativa generada por una app independiente. No es un certificado ni una tasación. Una capa o servicio sin resultado no certifica ausencia de riesgo. Verifica los datos ✓ en el enlace oficial y no tomes decisiones solo con datos OSM, ∑ o ?.'));
  $('printable').replaceChildren(doc.cloneNode(true));
  const text=Facts.textReport(meta,sections,facts,warnings);
  $('reportView').replaceChildren(el('div',{class:'actions'},
    el('a',{class:'btn solid',href:'/print'},'Guardar PDF o imprimir'),el('a',{class:'btn',href:'/share?text='+encodeURIComponent(text.slice(0,19000))},'Compartir como texto')),doc);
}

/* ───── Geometría y servicios sobre el mapa ───── */
const SVG='http://www.w3.org/2000/svg';
const POI_COLORS={salud:'#d6336c',educacion:'#1c7ed6',compras:'#f08c00',transporte:'#5f3dc4',servicios:'#495057',ocio:'#2f9e44'};
function drawOverlay(){
  const svg=$('vector');svg.replaceChildren();
  const [cx,cy]=Geo.project(point.lat,point.lon),w=span/2,h=w*5/6;
  svg.setAttribute('viewBox',[-w,-h,2*w,2*h].join(' '));
  const P=(lat,lon)=>{const [x,y]=Geo.project(lat,lon);return [x-cx,cy-y]};
  if(geom){
    const d=poly=>poly.map(r=>r.map(([lon,lat],i)=>{const [x,y]=P(lat,lon);return (i?'L':'M')+x.toFixed(2)+' '+y.toFixed(2)}).join('')+'Z').join('');
    const add=(cls,dd)=>{const p=document.createElementNS(SVG,'path');p.setAttribute('class',cls);p.setAttribute('d',dd);p.setAttribute('fill-rule','evenodd');p.setAttribute('vector-effect','non-scaling-stroke');svg.append(p)};
    if(show.buildings&&span<=2400)for(const b of geom.parts)add(b.rc===geom.rc?'bu':'ot',b.polygons.map(d).join(''));
    if(show.parcel&&geom.parcel)add('pc',geom.parcel.polygons.map(d).join(''));
    if(coord(geom.at)!==coord(point)){const [x,y]=P(geom.at.lat,geom.at.lon),c=document.createElementNS(SVG,'circle');c.setAttribute('cx',x);c.setAttribute('cy',y);c.setAttribute('r',span/90);c.setAttribute('class','qp');svg.append(c)}
  }
  const osm=A.raw&&A.raw.osm;
  if(show.pois&&tab==='entorno'&&osm&&osm.ok){
    const seen=new Set();
    for(const i of osm.items){
      if(seen.has(i.kind))continue;seen.add(i.kind);
      const [x,y]=P(i.lat,i.lon);if(Math.abs(x)>w||Math.abs(y)>h)continue;
      const c=document.createElementNS(SVG,'circle');c.setAttribute('cx',x);c.setAttribute('cy',y);c.setAttribute('r',span/110);
      c.setAttribute('fill',POI_COLORS[i.group]);c.setAttribute('class','poi');
      const t=document.createElementNS(SVG,'title');t.textContent=i.label+(i.name?': '+i.name:'');c.append(t);svg.append(c);
    }
  }
}

/* ───── Vista 3D y sol ───── */
let v3=null,ground=null;
function scene3d(){
  const at=geom?geom.at:point,to=Geo.local(at.lat,at.lon),R=130;
  const parts=(geom?geom.parts:[]).map(p=>({polygons:p.polygons.map(poly=>poly.map(r=>r.map(to))),h:p.floors===0?0:Solar.height(p.floors),floors:p.floors,target:geom&&p.rc===geom.rc}));
  const parcel=geom&&geom.parcel?geom.parcel.polygons.map(poly=>poly.map(r=>r.map(to))):null;
  const groundSpan=2*R/Math.cos(at.lat*Math.PI/180);
  ground=new Image();ground.alt='';ground.src=Geo.mapUrl(Geo.project(at.lat,at.lon),groundSpan,null,old,true);
  return {at,radius:90,groundHalf:R,ground,parts,parcel,point:to([point.lon,point.lat])};
}
function sunDate(){
  const [y,m,d]=($('sunDay').value||'').split('-').map(Number),mins=Number($('sunHour').value);
  const day=y?new Date(y,m-1,d):new Date();
  return new Date(day.getFullYear(),day.getMonth(),day.getDate(),0,mins);
}
function updateSun(){
  if(!v3)return;
  const at=v3.scene.at,t=sunDate(),s=Solar.position(t,at.lat,at.lon);
  $('sunTime').textContent=t.toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'});
  $('sunInfo').textContent=s.elevation>0?'Sol a '+s.elevation.toFixed(0)+'° de altura, acimut '+s.azimuth.toFixed(0)+'° ('+Solar.sector(s.azimuth)+')':'Sol bajo el horizonte';
  v3.view.setSun(s);
}
function open3d(){
  $('v3').showModal();
  if(!v3)v3={view:View3D.create($('canvas3d'))};
  if(!$('sunDay').value){const n=new Date();$('sunDay').value=n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')+'-'+String(n.getDate()).padStart(2,'0');$('sunHour').value=Math.round((n.getHours()*60+n.getMinutes())/15)*15}
  v3.scene=scene3d();v3.view.setScene(v3.scene);updateSun();
  $('v3note').textContent=!geom?'Sin geometría catastral: solo se muestra la ortofoto. Analiza el punto para cargar los edificios.':
    'Altura estimada: '+Solar.FLOOR+' m por planta sobre rasante (el Catastro no publica alturas). Suelo plano, sin relieve ni arbolado.';
  $('facadeOut').replaceChildren();
  if(!$('canvas3d').dataset.bound)bind3d();
}
function bind3d(){
  $('canvas3d').dataset.bound='1';
  $('v3close').onclick=()=>$('v3').close();
  $('v3plus').onclick=()=>v3.view.zoom(1.4);$('v3minus').onclick=()=>v3.view.zoom(1/1.4);
  $('v3left').onclick=()=>v3.view.rotate(-45);$('v3right').onclick=()=>v3.view.rotate(45);
  $('v3top').onclick=()=>v3.view.top();
  for(const k of ['parcel','buildings','shadows','others'])$('t3'+k).onchange=e=>v3.view.toggle(k,e.target.checked);
  $('sunHour').oninput=updateSun;$('sunDay').onchange=updateSun;
  $('facades').onclick=facadeReport;
}
function facadeReport(){
  const out=$('facadeOut');
  if(!v3||!v3.scene.parts.some(p=>p.target)){out.textContent='Hace falta la edificación de la parcela. Analiza el punto primero.';return}
  out.textContent='Calculando…';
  const a=A;
  setTimeout(()=>{
    const at=v3.scene.at,d=sunDate(),y=d.getFullYear();
    const days=[new Date(y,11,21),new Date(y,2,20),new Date(y,5,21),new Date(y,d.getMonth(),d.getDate())];
    const list=Solar.summary(Solar.facades(v3.scene.parts,days,at.lat,at.lon,10));
    if(!list.length){out.textContent='No se encontraron fachadas libres: todas las caras están en contacto con otras construcciones.';return}
    if(a===A)A.facade=list;
    const t=el('table',{},el('thead',{},el('tr',{},...['Fachada','Longitud','21 dic','20 mar','21 jun','Día elegido'].map(x=>el('td',{},x)))));
    const b=el('tbody');
    for(const g of list)b.append(el('tr',{},el('td',{},g.orientation),el('td',{},Math.round(g.length)+' m'),...g.hours.map(v=>el('td',{},v.toFixed(1)+' h'))));
    t.append(b);
    out.replaceChildren(t,el('p',{class:'hint'},'∑ Cálculo de VeriCasa: horas de sol directo a media altura de cada fachada, con sombras de los edificios del entorno (≈130 m). No considera relieve, arbolado, aleros ni la altura real de las plantas. Se añade a la sección Inmueble y al informe.'));
    renderPanel();
  },30);
}
window.vcBack=()=>{
  if($('v3')&&$('v3').open){$('v3').close();return true}
  if($('modal').open){$('modal').close();return true}
  if($('results').children.length){searchId++;$('results').replaceChildren();return true}
  if(tab!=='resumen'){tab='resumen';renderPanel();drawOverlay();return true}
  return false;
};
render();
