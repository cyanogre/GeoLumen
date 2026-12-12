'use strict';
const $=id=>document.getElementById(id);
const el=(tag,props={},...kids)=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(props)){if(v==null||v===false)continue;if(k==='class')e.className=v;else if(k in e&&k!=='list')e[k]=v;else e.setAttribute(k,v)}e.append(...kids.flat().filter(k=>k!=null&&k!==false));return e};
/* Iconos lineales propios (constantes de la app, nunca contenido externo). */
const ICON={
  resumen:'<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
  inmueble:'<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  riesgos:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M12 8v5M12 16v.5"/>',
  social:'<circle cx="9" cy="8" r="3"/><circle cx="17" cy="10" r="2.4"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M14 20c.3-2.5 1.8-4.3 4-4.3 2.1 0 3 1.6 3 4.3"/>',
  entorno:'<path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  conectividad:'<path d="M6 17h12M8 21h8M7 13l5-9 5 9z"/>',
  urbanismo:'<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  economia:'<path d="M17 6.5A7 7 0 1017 17.5"/><path d="M4 10h9M4 14h9"/>',
  informe:'<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>',
  fuentes:'<path d="M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  pdf:'<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  share:'<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>',
  pin:'<path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z"/>',
  ext:'<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>'};
function icon(name,cls){const s=el('span',{class:'ic'+(cls?' '+cls:''),'aria-hidden':'true'});s.innerHTML='<svg viewBox="0 0 24 24">'+ICON[name]+'</svg>';return s}

/* ───── Capas del mapa ───── */
const water=t=>['T'+t,'agua:Zi_laminas_q'+t,'Extensión fluvial para un periodo de retorno de '+t+' años. El color no indica la profundidad del agua.'];
const BASE_LAYERS=[water(10),water(50),water(100),water(500),
  ['ZFP','agua:ZI_Laminas_ZFP','Zona de flujo preferente. Se muestra separada de las extensiones por periodo de retorno.'],
  ['Costa','costas:zim_laminas_q500','Inundación de origen marino para un periodo de retorno de 500 años.'],
  ['Ruido Ln',['aglomeracion','carretera','ferrocarril','aeropuerto'].map(k=>'evaluacionambiental:mer_'+k+'_ln').join(','),'Mapas estratégicos de ruido nocturno (Ln). La cobertura es parcial y no equivale a Lden.'],
  ['Ruido Lden',['aglomeracion','carretera','ferrocarril','aeropuerto'].map(k=>'evaluacionambiental:mer_'+k+'_lden').join(','),'Indicador día-tarde-noche (Lden). Se muestra separado de Ln.'],
  ['Sismicidad',{host:'www.ign.es/wms-inspire/geofisica',name:'HazardArea2015.Int475'},'Intensidad sísmica esperada (EMS-98) para 475 años, mapa del IGN de 2015. Peligrosidad regional: no describe el suelo concreto ni el edificio.'],
  ['Terremotos',{host:'www.ign.es/wms-inspire/geofisica',name:'NZ.ObservedEvent'},'Epicentros del catálogo sísmico del IGN. La ausencia de puntos no implica ausencia de peligrosidad.'],
  ['Radón',{arcgis:'Potencial_riesgo_de_rad%C3%B3n'},'Potencial de radón del CSN publicado por el SIU. Mapa por cuadrículas: solo una medición en la vivienda da el valor real.'],
  ['Suelo',{arcgis:'CLASES_DE_SUELO'},'Clases de suelo del SIU, armonizadas por el Ministerio a partir del planeamiento municipal.'],
  ['Catastro',{host:'ovc.catastro.meh.es/cartografia/INSPIRE/spadgcwms.aspx',name:'CP.CadastralParcel'},'Parcelario del Catastro. No cubre País Vasco ni Navarra, que tienen catastro foral.'],
  ['Sin capa','','Solo la ortofoto. Alterna entre el vuelo de 1956–57 y la imagen actual.']];
let layers=BASE_LAYERS.slice();
const storageKey='vericasa.saved.1',econKey='vericasa.econ.1',reportKey='vericasa.report.1',notesKey='vericasa.notes.1';
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))||d}catch{return d}};
const store=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};
let saved=load(storageKey,[]).filter(s=>s&&Geo.valid(s.lat,s.lon));
// Ámbito deducido automáticamente del resultado elegido (municipio y provincia de CartoCiudad).
let zone=null;
let point={name:'València',lat:39.4699,lon:-.3763},origin=point,span=2300,active=layers.length-1,old=false,revision=0,searchId=0,tab='resumen';
function button(label,fn,cls,attrs){const b=el('button',{type:'button',class:cls||'',...attrs},label);b.onclick=fn;return b}
function coord(p){return p.lat.toFixed(5)+', '+p.lon.toFixed(5)}
function same(p){return coord(p)===coord(point)}
function badge(){$('count').textContent=saved.length;$('save').textContent=saved.some(same)?'✓ Guardado':'＋ Guardar'}
window.vcToast=text=>{const t=$('toast');t.textContent=String(text);t.classList.add('show');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('show'),2600)};

function regionOf(p){
  if(zone&&zone.prov)return zone.prov;
  const u=A.raw&&A.raw.dnp&&A.raw.dnp.ok&&A.raw.dnp.unit;if(u&&/^\d{2}$/.test(u.provinceCode||''))return u.provinceCode;
  return Regiones.inValencia(p.lat,p.lon)?'46':'';
}
function setLayers(){
  const label=layers[active]&&layers[active][0];
  const s=Regiones.sources(regionOf(point));
  layers=BASE_LAYERS.slice(0,-1).concat(s.maps||[],[BASE_LAYERS[BASE_LAYERS.length-1]]);
  const i=layers.findIndex(l=>l[0]===label);active=i>=0?i:layers.length-1;
  $('layers').replaceChildren(...layers.map(([label],i)=>{const b=button(label,()=>{active=i;view='map';render()});if(i>=BASE_LAYERS.length-1&&i<layers.length-1)b.classList.add('regional');return b}));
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
  if(!layers[active])active=layers.length-1;
  const [label,layer,desc]=layers[active];
  $('kind').textContent=zone?zone.muni+(zone.provName?' · '+zone.provName:''):point.rc?'Dirección de CartoCiudad':'Explorar el entorno';
  $('name').textContent=point.name;
  $('detail').textContent=coord(point)+' · WGS 84';
  $('now').setAttribute('aria-pressed',!old);$('past').setAttribute('aria-pressed',old);
  const who=!layer?'':layer.arcgisUrl||String(layer.host||'').includes('icv')?'ICV · Generalitat Valenciana':layer.arcgis?'SIU':layer.host?(layer.host.includes('catastro')?'Catastro':'IGN'):'MITECO';
  $('credits').textContent='© IGN · '+(old?'Vuelo americano':'PNOA')+(who?' / '+who:'');
  $('info').textContent=desc+(old&&layer?' La capa temática no corresponde a 1956.':'');
  $('opacity').disabled=!layer;
  Array.from($('layers').children).forEach((b,i)=>b.setAttribute('aria-pressed',i===active));
  badge();
  if(A.key!==coord(point))resetAnalysis();
  drawOverlay();renderPanel();
  $('images').replaceChildren();
  $('map').classList.add('loading');
  $('status').textContent='Cargando cartografía…';
  const [bg,mask]=await Promise.all([fetchImage(Geo.mapUrl(center,span,null,old),false),
    layer?fetchImage(Geo.mapUrl(center,span,layer,false),true):true]);
  if(rev!==revision)return;
  $('map').classList.remove('loading');
  const width=Math.round(span*Math.cos(point.lat*Math.PI/180));
  $('status').textContent=bg&&mask?label+' · '+width+' m de ancho':
    'Falta '+(!bg&&!mask?'la cartografía':!bg?'la ortofoto':'la capa '+label)+'.';
  if(!bg||!mask)$('status').append(button('Reintentar',render));
}
function choose(p,z){
  searchId++;$('results').replaceChildren();$('query').value='';$('query').blur();
  zone=z&&z.muni?z:null;view='3d';
  origin=point=p;span=900;geom=null;if($('modal').open)$('modal').close();setLayers();render();
  analyze();
}
/* El visor no se desplaza ni cambia de punto con el dedo: así no se pierde el análisis por un toque sin querer.
   Solo se acerca o aleja alrededor del punto. Para otro punto se busca una dirección o unas coordenadas. */
$('plus').onclick=()=>{span=Math.max(150,span/2);render()};
$('minus').onclick=()=>{span=Math.min(36000,span*2);render()};
$('past').onclick=()=>{old=true;render()};
$('now').onclick=()=>{old=false;render()};
$('opacity').oninput=e=>{
  $('percent').textContent=e.target.value+' %';
  if($('overlay'))$('overlay').style.opacity=e.target.value/100;
};
$('query').oninput=()=>{searchId++;$('results').replaceChildren()};
$('search').onsubmit=async e=>{
  e.preventDefault();
  const id=++searchId,raw=$('query').value.trim(),out=$('results'),p=Geo.coordinates(raw);
  // Puerta, planta y escalera se separan: CartoCiudad no los entiende y se usan para elegir el inmueble.
  const {q,hint}=p?{q:raw,hint:{}}:Sources.unitHint(raw);
  if(p)return choose(p);
  if(q.length<3||/^[\d\s.,;+-]+$/.test(q)){out.textContent='Escribe una dirección o coordenadas en España, por ejemplo 39.4699, -0.3763.';return}
  out.replaceChildren(el('div',{class:'scan-line'},'Buscando en CartoCiudad…'));
  try{
    const response=await fetch('/search?q='+encodeURIComponent(q),{cache:'no-store'});
    if(!response.ok)throw Error();
    let items=await response.json();
    if(id!==searchId)return;
    out.replaceChildren();
    for(const item of items.slice(0,6)){
      if(!Geo.valid(item.lat,item.lng))continue;
      const name=item.address||item.muni||q;
      const label=item.muni&&!name.includes(item.muni)?name+', '+item.muni:name;
      const extra=[hint.stair&&'esc. '+hint.stair,hint.floor&&'pl. '+hint.floor,hint.door&&'pta. '+hint.door].filter(Boolean).join(' ');
      const unit=item.portalNumber!=null||extra?{street:Sources.streetOf(item.address,item.tip_via),number:item.portalNumber!=null?String(item.portalNumber):'',...hint}:null;
      out.append(button(label+(extra?' · '+extra:''),()=>choose({name:label+(extra?' · '+extra:''),lat:item.lat,lon:item.lng,rc:item.refCatastral||'',...(unit?{unit}:{})},{muni:item.muni||'',provName:item.province||'',prov:/^\d{2}$/.test(item.provinceCode||'')?item.provinceCode:'',code:item.muniCode||''})));
    }
    if(!out.children.length)out.append(el('p',{class:'hint'},'Sin resultados con coordenadas. Añade el número o el municipio, o escribe latitud y longitud.'));
  }catch{if(id===searchId)out.replaceChildren(el('p',{class:'hint'},'CartoCiudad no ha respondido ahora. Puedes escribir latitud y longitud; también puedes buscar en el ',el('a',{href:'https://www.cartociudad.es/visor/',rel:'noopener'},'visor de CartoCiudad ↗'),'.'))}
};
function dialog(title,paragraphs){
  $('modalTitle').textContent=title;$('body').replaceChildren();
  for(const text of paragraphs)$('body').append(typeof text==='string'?el('p',{},text):text);
  if(!$('modal').open)$('modal').showModal();
}
$('close').onclick=()=>$('modal').close();
$('help').onclick=()=>dialog('Cómo leer el mapa',[
  'Toca un punto para centrarlo o arrastra el mapa. El marcador indica la posición de consulta, no los límites de la finca.',
  'T10, T50, T100 y T500 son periodos de retorno. T100 equivale a una probabilidad anual del 1 % bajo las hipótesis del estudio; no significa que ocurra una vez por siglo.',
  'La ZFP es una delimitación distinta. Ruido Ln (noche) y Lden (día-tarde-noche) se muestran por separado.',
  'Las capas autonómicas (en la Comunitat Valenciana: PATRICOVA, planeamiento, incendios e interfaz forestal) aparecen cuando el ámbito elegido las tiene.',
  'Una zona sin color puede ser falta de cobertura: no certifica ausencia de riesgo.']);
$('privacy').onclick=()=>dialog('Fuentes y privacidad',[
  'VeriCasa 0.10.0 · App independiente de consulta cartográfica en España. No pertenece a ningún organismo.',
  'Las búsquedas se envían a CartoCiudad (IGN). Al analizar un punto se envían sus coordenadas o su referencia a: Catastro, MITECO (SNCZI y ruido), IGN (sismicidad), Ministerio de Vivienda (SIU), INE (renta y censo de población de la sección censal), los registros abiertos de certificados energéticos de la Comunitat Valenciana y de Cataluña (solo la referencia del inmueble), el registro de viviendas turísticas de la Generalitat Valenciana (la referencia de la parcela y el código de municipio), OpenFreeMap y Overpass API (OpenStreetMap), Wikipedia y Wikimedia Commons (lugares y fotos cercanos, sin cuenta ni clave) y, en la Comunitat Valenciana, al Institut Cartogràfic Valencià.',
  'Del Catastro solo se piden datos no protegidos. Nunca titulares ni valores catastrales.',
  'Las conclusiones, la vista 3D, el sol por fachada y la economía se calculan en el dispositivo. No sustituyen una tasación, un estudio técnico ni el asesoramiento fiscal.',
  'En el dispositivo se guardan: lugares guardados, ámbito elegido, parámetros económicos, tu selección del informe y tus notas. Sin cuenta, GPS ni analítica.']);
function persist(next){if(store(storageKey,next)){saved=next;badge()}else $('status').textContent='No se pudo guardar en el dispositivo.'}
$('save').onclick=()=>persist(saved.some(same)?saved.filter(p=>!same(p)):[{name:point.name,lat:point.lat,lon:point.lon,rc:point.rc||'',...(point.unit?{unit:point.unit}:{})},...saved]);
function showSaved(){
  dialog('Guardados',saved.length?[]:['Pulsa Guardar junto al nombre de un lugar para consultarlo después.']);
  saved.forEach(p=>$('body').append(el('div',{class:'savedrow'},button(p.name+' · '+coord(p),()=>choose(p)),button('Quitar',()=>{persist(saved.filter(i=>i!==p));showSaved()}))));
}
$('saved').onclick=showSaved;


/* ───── Análisis del punto ─────
   A guarda las respuestas en bruto de cada fuente para el punto A.key. Al cambiar de punto se reinicia y
   cualquier respuesta tardía se descarta por número de secuencia. Los hechos se derivan siempre de A.raw. */
let A={key:''},geom=null,seq=0;
// Por defecto el visor muestra solo la ortofoto; parcela, edificios y servicios se añaden si la persona quiere.
const show={parcel:false,buildings:false,pois:false};
function resetAnalysis(){seq++;A={key:coord(point),at:{...point},started:false,raw:{},src:{},facade:null,unitPick:''}}
// Ninguna consulta puede dejar la pantalla «consultando» para siempre: si la fuente no contesta, se aborta
// y la ficha muestra el enlace al visor oficial y el botón de reintento.
// Si falla, el error lleva el motivo que da la app nativa (servidor y código) para poder decir qué ha pasado.
const why=async r=>{let m='';try{m=(await r.json()).error||''}catch{}return Error(m||'HTTP '+r.status)};
const timeout=e=>e&&e.name==='AbortError'?Error('sin respuesta en el tiempo límite'):e;
async function getJson(url,ms){const c=new AbortController(),t=setTimeout(()=>c.abort(),ms||(/^\/osm/.test(url)?40000:30000));
  try{const r=await fetch(url,{cache:'no-store',signal:c.signal});if(!r.ok)throw await why(r);return await r.json()}catch(e){throw timeout(e)}finally{clearTimeout(t)}}
// Tesela vectorial (protobuf). El servidor la manda comprimida; si llega sin descomprimir se descomprime aquí.
async function getTile(t,ms){const c=new AbortController(),k=setTimeout(()=>c.abort(),ms||20000);
  try{const r=await fetch('/tiles?z='+t.z+'&x='+t.x+'&y='+t.y,{signal:c.signal});if(!r.ok)throw await why(r);
    let b=new Uint8Array(await r.arrayBuffer());
    if(b[0]===0x1f&&b[1]===0x8b&&typeof DecompressionStream!=='undefined')b=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    return b}catch(e){throw timeout(e)}finally{clearTimeout(k)}}
/* Servicios cercanos desde las teselas vectoriales de OpenStreetMap: unas pocas descargas de un CDN, sin límite por IP.
   Cubren algo más de 1,5 km alrededor del punto; lo más lejano (hospitales, estaciones, playas) lo completa Overpass. */
const TILE_R=1600;
async function tileElements(at){
  const tiles=Mvt.cover(at,TILE_R);
  const lists=await Promise.all(tiles.map(async t=>{let e;for(let i=0;i<2;i++){try{return Mvt.elements(Mvt.decode(await getTile(t),['poi','landcover']),t,at)}catch(x){e=x}}throw e}));
  return {elements:Mvt.merge(lists,at),reach:Mvt.reach(at,tiles)};
}
/** Servicios: teselas primero; si fallan, la consulta Overpass completa como antes. */
async function loadOsm(at){
  try{const t=await tileElements(at),p=Sources.parseOsm({elements:t.elements},at);return Object.assign(p,{elements:t.elements,via:'tiles',reach:t.reach})}
  catch(e){
    let j;try{j=await getJson('/osm?'+ll(at))}catch(o){throw Error('teselas: '+e.message+' · Overpass: '+o.message)}
    const p=Sources.parseOsm(j,at);if(!p.ok)throw Error('Overpass: respuesta no válida');return Object.assign(p,{elements:j.elements,via:'overpass'})}
}
/** OpenStreetMap: teselas (servicios y pulso a la vez). Si hubo que tirar de Overpass, el pulso va en una segunda
    consulta. Después, Overpass ligero para hospitales, estaciones y playas más allá de lo que cubren las teselas. */
function osmRun(a,id,run){
  const stale=()=>id!==seq||a!==A;
  const lejos=()=>run('lejos',async()=>{const p=Sources.parseOsm(await getJson('/osm?set=lejos&'+ll(a.at)),a.at);if(!p.ok)throw Error('Overpass: respuesta no válida');return p},1);
  const pulso=()=>run('pulso',async()=>{const j=await getJson('/osm?set=pulso&'+ll(a.at));if(!j||!Array.isArray(j.elements))throw Error('Overpass: respuesta no válida');return {elements:j.elements}},1);
  return run('osm',()=>loadOsm(a.at)).then(()=>{if(stale())return;const o=a.raw.osm;
    if(o&&o.via==='tiles'){a.raw.pulso={elements:[]};a.src.pulso={status:'ok',at:new Date()};return lejos()}
    if(o)return pulso()});
}
/** Lista de servicios con lo lejano de Overpass añadido (sin repetir lo que ya trae la tesela). */
function osmView(r){
  const o=r.osm;if(!o||!o.ok)return o;
  const far=r.lejos&&r.lejos.ok?r.lejos.items:[];if(!far.length)return o;
  const ids=new Set(o.items.map(i=>i.osm));
  return Object.assign({},o,{items:[...o.items,...far.filter(i=>!ids.has(i.osm))].sort((x,y)=>x.distance-y.distance)});
}
// Texto con el juego de caracteres que declara la respuesta (el Catastro sirve ISO-8859-1) y el mismo corte por tiempo.
async function getText(url,ms){const c=new AbortController(),t=setTimeout(()=>c.abort(),ms||30000);
  try{const r=await fetch(url,{cache:'no-store',signal:c.signal});if(!r.ok)throw Error(r.status);
    const m=/charset=([\w-]+)/i.exec(r.headers.get('content-type')||'');let dec;try{dec=new TextDecoder(m?m[1]:'utf-8')}catch{dec=new TextDecoder('utf-8')}
    return dec.decode(await r.arrayBuffer())}finally{clearTimeout(t)}}
const ll=p=>'lat='+p.lat.toFixed(6)+'&lon='+p.lon.toFixed(6);
const SOURCE_NAMES={rc:'Catastro · referencia por coordenadas',catastro:'Catastro · parcela y edificios INSPIRE',dnp:'Catastro · datos no protegidos',
  inund:'MITECO · SNCZI (inundación)',sismo:'IGN · peligrosidad sísmica',ruido:'MITECO · mapas estratégicos de ruido',radon:'CSN vía SIU · potencial de radón',
  plan:'SIU · planeamiento vigente',suelo:'SIU · clases de suelo',sector:'SIU · ámbitos y sectores',valores:'Catastro · mapa de valores (informe anual del mercado inmobiliario)',ponencia:'Catastro · ponencia de valores',osm:'OpenStreetMap · teselas vectoriales (OpenFreeMap) y Overpass API',pulso:'OpenStreetMap · comercio y hostelería',lejos:'OpenStreetMap · Overpass API (hospitales, estaciones y playas lejanos)',wiki:'Wikipedia y Wikimedia Commons · geosearch',ine:'INE · Atlas de Distribución de Renta de los Hogares',censo:'INE · Censo anual de población por sección',vut:'Generalitat Valenciana · Registro de viviendas de uso turístico',vutmun:'Generalitat Valenciana · Registro de viviendas de uso turístico',cee:'Registro de certificados energéticos',
  cv_plan:'ICV · planeamiento urbanístico',cv_patricova:'Generalitat Valenciana · PATRICOVA',cv_incendios:'ICV · incendios forestales',cv_lotup:'Generalitat Valenciana · LOTUP DA7'};
const SECTION_SOURCES={inmueble:['rc','catastro','dnp','cee','valores','ponencia'],riesgos:['inund','sismo','ruido','radon','cv_patricova','cv_incendios','cv_lotup'],entorno:['osm','lejos'],social:['ine','censo','vut','vutmun','osm','pulso','wiki'],conectividad:['osm','lejos'],urbanismo:['plan','suelo','sector','cv_plan'],economia:[]};
const VISOR={valores:'https://www1.sedecatastro.gob.es/Cartografia/mapa.aspx',ponencia:'https://www1.sedecatastro.gob.es/Cartografia/mapa.aspx',pulso:'https://www.openstreetmap.org/',lejos:'https://www.openstreetmap.org/',censo:'https://www.ine.es/dyngs/INEbase/operacion.htm?c=Estadistica_C&cid=1254736177012',vut:'https://dadesobertes.gva.es/dataset/tur-gestur-vt',vutmun:'https://dadesobertes.gva.es/dataset/tur-gestur-vt',wiki:'https://es.wikipedia.org/wiki/Especial:Cercano',ine:'https://www.ine.es/componentes_inebase/ADRH_total_nacional.htm',rc:'https://www1.sedecatastro.gob.es/Cartografia/mapa.aspx',catastro:'https://www1.sedecatastro.gob.es/Cartografia/mapa.aspx',dnp:'https://www.sedecatastro.gob.es/',
  inund:'https://sig.mapama.gob.es/geoportal/',sismo:'https://www.ign.es/web/ign/portal/sis-peligrosidad-sismica',ruido:'https://sig.mapama.gob.es/geoportal/',
  radon:'https://www.csn.es/mapa-del-potencial-de-radon-en-espana',plan:'https://mapas.fomento.gob.es/VisorSIU/',suelo:'https://mapas.fomento.gob.es/VisorSIU/',sector:'https://mapas.fomento.gob.es/VisorSIU/',
  osm:'https://www.openstreetmap.org/',cv_plan:'https://visor.gva.es/visor/?capas=spaicv0702_plan_clasificacion',cv_patricova:'https://visor.gva.es/visor/',cv_incendios:'https://visor.gva.es/visor/',cv_lotup:'https://visor.gva.es/visor/'};
function analyze(){
  if(A.key!==coord(point))resetAnalysis();
  const id=seq,a=A,at=a.at;A.started=true;
  const stale=()=>id!==seq||a!==A;
  const update=()=>{if(!stale()){drawOverlay();renderPanel()}};
  const run=async(key,fn,retries=0)=>{
    a.src[key]={status:'loading'};update();
    for(let i=0;;i++){
      try{const v=await fn();if(stale())return;a.raw[key]=v;a.src[key]={status:'ok',at:new Date()};break}
      catch(e){if(stale())return;if(i>=retries){a.src[key]={status:'error',at:new Date(),why:e&&e.message||''};break}await new Promise(r=>setTimeout(r,2500))}
    }
    update();
  };
  run('rc',async()=>Catastro.parseRc(await getJson('/catastro/rc?'+ll(at)))).then(()=>{if(!stale())catastro(a,id)});
  run('inund',async()=>{
    const out={};
    await Promise.all(['t10','t50','t100','t500','zfp','costa'].map(async k=>{
      try{out[k]=Sources.parseInfo(await getText('/info?layer='+k+'&'+ll(at)))}catch{out[k]={ok:false,features:[]}}
    }));
    if(!Object.values(out).some(v=>v.ok))throw Error('SNCZI sin respuesta');
    return out;
  });
  // Ponencia de valores vigente en el punto (zona, polígono y año): explica de dónde sale el valor catastral.
  run('ponencia',async()=>{const r=Sources.parsePonencia(await getText('/catastro/ponencia?'+ll(at)));if(!r)throw Error();return r},1);
  run('sismo',async()=>{const r=Sources.parseInfo(await getText('/info?layer=sismo&'+ll(at)));if(!r.ok)throw Error();return r});
  run('ruido',async()=>{
    // Cuatro radios por índice: la isófona más cercana y su distancia, también cuando la vivienda queda lejos.
    const ring=(k,r)=>getText('/info?layer='+k+'&r='+r+'&'+ll(at)).then(Sources.parseInfo).catch(()=>({ok:false,features:[]}));
    const [ln,lden]=await Promise.all(['ln','lden'].map(k=>Promise.all(Sources.RINGS.map(r=>ring(k,r)))));
    if(![...ln,...lden].some(x=>x.ok))throw Error();return {ln,lden};
  });
  for(const k of ['radon','plan','suelo','sector'])run(k,async()=>{const r=Sources.parseIdentify(await getJson('/siu?layer='+k+'&'+ll(at)));if(!r.ok)throw Error();return r});
  osmRun(a,id,run);
  // Social sensing gratuito: artículos de Wikipedia y fotos de Commons geolocalizados alrededor.
  run('ine',async()=>{const r=Social.parseIne(await getJson('/ine?'+ll(at)));if(!r)throw Error();return r},1);
  // Censo anual por sección; con el código de municipio se cuentan los pisos turísticos registrados (C. Valenciana).
  run('censo',async()=>{const r=Social.parseCenso(await getJson('/ine?set=censo&'+ll(at)));if(!r)throw Error();return r},1).then(()=>{
    const c=a.raw.censo,cu=c&&!c.empty&&((c.seccion&&c.seccion.cumun)||(c.municipio&&c.municipio.cumun))||'';
    if(stale()||!/^\d{5}$/.test(cu)||!CEE_GVA.includes(cu.slice(0,2)))return;
    run('vutmun',async()=>{const r=Social.parseVut(await getJson('/vut?prov='+cu.slice(0,2)+'&mun='+cu.slice(2)));if(!r)throw Error();return r},1);
  });
  run('wiki',async()=>{
    const [wp,cm]=await Promise.all(['wp','commons'].map(k=>getJson('/wiki?site='+k+'&'+ll(at)).then(Social.geosearch).catch(()=>null)));
    if(!wp&&!cm)throw Error();return {wp,commons:cm};
  });
  if(Regiones.inValencia(at.lat,at.lon)){
    for(const k of ['cv_plan','cv_incendios','cv_lotup'])run(k,async()=>{const r=Sources.parseMapserver(await getText('/info?layer='+k+'&'+ll(at)));if(!r.ok)throw Error();return r});
    run('cv_patricova',async()=>{const r=Sources.parseIdentify(await getJson('/siu?layer=cv_patricova&'+ll(at)));if(!r.ok)throw Error();return r});
  }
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
  // Parcela con varios inmuebles: se filtra por el portal buscado y se preselecciona el de la puerta y planta indicadas.
  if(dnp&&dnp.ok&&dnp.units){a.match=Sources.matchUnits(dnp.units,a.at.unit);if(a.match.best&&!a.unitPick){a.unitAuto=true;pickUnit(a.match.best.rc)}else loadCee(a,id,rc14)}
  else if(dnp&&dnp.ok&&dnp.unit)loadCee(a,id,dnp.unit.rc);
  loadVut(a,id,rc14);
  loadValores(a,id);
  geom=parcels.length||parts.length?{at:a.at,rc:rc14,parcel:parcels[0]||null,parts}:null;
  drawOverlay();renderPanel();
}
/* Certificado energético: registros abiertos que se pueden consultar por referencia (C. Valenciana y Cataluña). */
const CEE_GVA=['03','12','46'],CEE_CAT=['08','17','25','43'];
function provCode(a){
  if(zone&&/^\d{2}$/.test(zone.prov||''))return zone.prov;
  const d=a.raw.dnp,u=d&&d.ok&&(d.unit||(d.units||[])[0]);
  return u&&/^\d{2}$/.test(u.provinceCode||'')?u.provinceCode:'';
}
async function loadCee(a,id,rc){
  const prov=provCode(a),stale=()=>id!==seq||a!==A||!a.cee||a.cee.rc!==rc;
  if(!CEE_GVA.includes(prov)&&!CEE_CAT.includes(prov)){a.cee={rc,none:true,prov};return}
  if(CEE_GVA.includes(prov)&&rc.length!==20){a.cee={rc,needUnit:true,prov};return}
  // Cataluña se consulta por parcela: si ya está cargada, basta con volver a leerla para el inmueble elegido.
  if(CEE_CAT.includes(prov)&&a.raw.cee&&a.raw.cee.rc14===rc.slice(0,14)){a.cee={rc,prov};return}
  a.cee={rc,prov};a.src.cee={status:'loading'};renderPanel();
  try{const p=Sources.parseCee(await getJson('/cee?rc='+rc+'&prov='+prov));if(stale())return;if(!p)throw Error();
    a.raw.cee={...p,rc14:rc.slice(0,14)};a.src.cee={status:'ok',at:new Date()}}
  catch{if(stale())return;a.src.cee={status:'error',at:new Date()}}
  renderPanel();
}
/* Mapa de valores del Catastro: un municipio por petición (hasta unos MB); se guarda el último para no volver a
   descargarlo al mover el punto dentro del mismo municipio. Fuera del territorio común (catastros forales) no existe. */
const FORAL=['01','20','48','31'];let valoresCache=null;
async function loadValores(a,id){
  const d=a.raw.dnp,u=d&&d.ok&&(d.unit||(d.units||[])[0]),stale=()=>id!==seq||a!==A;
  const del=u&&u.provinceCode,mun=u&&u.catMun;
  if(!/^\d{2}$/.test(del||'')||!/^\d{3}$/.test(mun||''))return;
  if(FORAL.includes(del)){a.valoresForal=true;return}
  const key=del+mun;a.src.valores={status:'loading'};renderPanel();
  try{
    const geo=valoresCache&&valoresCache.key===key?valoresCache.geo:await getJson('/valores?del='+del+'&mun='+mun+'&'+ll(a.at),90000);
    if(!geo||!Array.isArray(geo.features))throw Error();valoresCache={key,geo};
    if(stale())return;a.raw.valores=Sources.valueZone(geo,a.at);a.src.valores={status:'ok',at:new Date()};
  }catch(e){if(stale())return;a.src.valores={status:'error',at:new Date(),why:e&&e.message||''}}
  renderPanel();
}
/* Pisos turísticos registrados en la misma parcela catastral (registro abierto de la Generalitat Valenciana). */
async function loadVut(a,id,rc14){
  const prov=provCode(a),stale=()=>id!==seq||a!==A;
  if(!CEE_GVA.includes(prov)||!/^[0-9A-Z]{14}$/.test(rc14))return;
  a.src.vut={status:'loading'};renderPanel();
  try{const r=Social.parseVut(await getJson('/vut?prov='+prov+'&rc='+rc14));if(stale())return;if(!r)throw Error();a.raw.vut=r;a.src.vut={status:'ok',at:new Date()}}
  catch{if(stale())return;a.src.vut={status:'error',at:new Date()}}
  renderPanel();
}
async function pickUnit(rc){
  const a=A,id=seq;a.unitPick=rc;a.src.unit={status:'loading'};renderPanel();
  if(a.cee&&a.cee.rc!==rc){a.cee=null;if(a.raw.cee&&a.raw.cee.registry==='gva'){delete a.raw.cee;delete a.src.cee}}
  loadCee(a,id,rc);
  try{const d=Sources.parseDnp(await getJson('/catastro/dnp?rc='+rc));if(id!==seq||a!==A)return;a.raw.unit=d;a.src.unit={status:'ok',at:new Date()}}
  catch{if(id!==seq||a!==A)return;a.src.unit={status:'error',at:new Date()}}
  renderPanel();
}

/* ───── Hechos derivados ───── */
// Planta del Catastro a número: «02» → 2, «BJ»/«00» → 0; sótanos, áticos sin número u otras claves → null.
const floorNum=v=>{const t=String(v==null?'':v).trim().toUpperCase();if(/^-?\d{1,2}$/.test(t))return Math.max(0,Number(t));if(/^(BJ|BX|PB|B)$/.test(t))return 0;return null};
const roman=n=>['','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'][Math.round(n)]||String(n);
const gfi=(svc,p)=>{try{return EntornoVC.consulta(svc,p.lat,p.lon)}catch{return ''}};
const CLASES={SU:'Suelo urbano',SUZ:'Suelo urbanizable',SNU:'Suelo no urbanizable','SNU-C':'Suelo no urbanizable común','SNU-P':'Suelo no urbanizable protegido'};
function buildFacts(){
  const F=[],a=A,r=a.raw,s=a.src,f=(...x)=>F.push(Facts.fact(...x)),now=new Date();
  const S=k=>({at:s[k]&&s[k].at});
  const notes=[];
  /* Si una consulta automática no responde no se inventa nada: se dice y se ofrece el visor oficial. */
  const unavailable=(section,label,key)=>f(section,label,'Consúltalo en el visor oficial','desconocido',{source:SOURCE_NAMES[key],at:(s[key]||{}).at,verify:VISOR[key],
    data:{fallback:true},note:'La consulta automática no ha respondido ahora'+reason(key)+'. El dato no se ha inventado ni se da por bueno: ábrelo en la fuente oficial.'});
  const reason=k=>s[k]&&s[k].why?' (motivo: '+s[k].why+')':'';
  const failed=k=>s[k]&&s[k].status==='error';
  // Inmueble
  const rc=r.rc,carto=a.at.rc?String(a.at.rc).toUpperCase():'';
  const c=r.catastro,dnp=r.dnp&&r.dnp.ok?r.dnp:null,unit=r.unit&&r.unit.ok&&r.unit.unit?r.unit:(dnp&&dnp.unit?dnp:null);
  const sede=unit&&Sources.sedeUrl(unit.finca&&unit.finca.viewer);
  const foral=Catastro.foral(a.at.lat,a.at.lon);
  if(carto||rc&&rc.ok){
    const both=carto&&rc&&rc.ok&&carto.slice(0,14)===rc.rc;
    const value=carto||rc.rc;
    f('inmueble','Referencia catastral',value,both?'contrastado':'oficial',{source:both?'CartoCiudad y Catastro (por coordenadas)':carto?'CartoCiudad (IGN)':SOURCE_NAMES.rc,at:(s.rc||{}).at,verify:sede||VISOR.rc,data:{rc:value},
      note:both?'La dirección buscada y la posición dan la misma parcela.':carto&&rc&&!rc.ok?'El Catastro no confirma una referencia en la posición exacta (puede ser vía pública).':''});
  }else if(rc){
    f('inmueble','Referencia catastral',rc.none?'Sin referencia en estas coordenadas':'No disponible',rc.none?'oficial':'desconocido',{source:SOURCE_NAMES.rc,...S('rc'),verify:VISOR.rc,note:foral?'Posible catastro foral de '+foral+': consulta su hacienda foral.':'Puede ser vía pública o zona sin parcela.'});
  }else if(failed('rc'))unavailable('inmueble','Referencia catastral','rc');
  if(unit){
    const u=unit.unit;
    f('inmueble','Dirección catastral',u.address,'oficial',{source:SOURCE_NAMES.dnp,...S(r.unit?'unit':'dnp'),verify:sede});
    if(unit.finca&&unit.finca.type)f('inmueble','Tipo de finca',unit.finca.type,'oficial',{source:SOURCE_NAMES.dnp,...S('dnp')});
    if(u.uso)f('inmueble','Uso principal',u.uso,'oficial',{source:SOURCE_NAMES.dnp,...S('dnp'),note:/^RDL/.test(u.uso)?'Valor literal del Catastro (referencia normativa, no un uso descriptivo).':''});
    if(u.superficie)f('inmueble','Superficie construida',u.superficie.toLocaleString('es-ES')+' m²','oficial',{source:SOURCE_NAMES.dnp,...S('dnp'),data:{m2:u.superficie},note:'Superficie catastral; en división horizontal incluye la parte proporcional de elementos comunes. Puede diferir de la útil o la registral.'});
    if(u.year){f('inmueble','Año de construcción',u.year,'oficial',{source:SOURCE_NAMES.dnp,...S('dnp'),data:{year:Number(u.year)},note:'Año de la construcción principal o de la última reforma integral que conste.'});
      f('inmueble','Antigüedad',(now.getFullYear()-u.year)+' años','calculo',{source:'Cálculo sobre el año del Catastro'})}
    if(u.coef&&!/^100,0+$/.test(u.coef))f('inmueble','Coeficiente de participación',u.coef.replace(/0+$/,'').replace(/,$/,'')+' %','oficial',{source:SOURCE_NAMES.dnp,...S('dnp')});
    for(const k of unit.constructions||[])if(k.surface)f('inmueble','Construcción · '+(k.use||k.type).toLowerCase()+(k.floor?' (planta '+k.floor+')':''),k.surface+' m²','oficial',{source:SOURCE_NAMES.dnp,...S('dnp')});
  }
  if(dnp&&dnp.units){const m=a.match||{groups:1,portal:[]};
    f('inmueble','Inmuebles en la parcela',dnp.units.length+(m.groups>1?' en '+m.groups+' portales':'')+(m.portal.length&&m.groups>1?' · '+m.portal.length+' en el n.º '+(a.at.unit&&a.at.unit.number):'')+' ('+[...new Set(dnp.units.map(u=>u.uso).filter(Boolean))].join(', ')+')','oficial',{source:SOURCE_NAMES.dnp,...S('dnp'),data:{n:dnp.units.length},note:'Elige el tuyo en la pestaña Inmueble para ver sus datos.'})}
  if(failed('dnp'))unavailable('inmueble','Uso, superficie y año','dnp');
  // Certificado de eficiencia energética: solo lo que dice el registro abierto; si no hay registro, se dice.
  const ce=a.cee,CEE_NAME={gva:'IVACE · Registro de certificados energéticos (GVA, datos abiertos)',icaen:'ICAEN · Certificats d’eficiència energètica (dades obertes)'};
  const CEE_URL={gva:'https://dadesobertes.gva.es/es/dataset/med-eficiencia-energetica-edificis-ivace',icaen:'https://analisi.transparenciacatalunya.cat/d/j6ii-t3w2'};
  const ceeLaw='El certificado es obligatorio para vender o alquilar y su etiqueta debe figurar en los anuncios (RD 390/2021): pídeselo al vendedor.';
  if(ce&&ce.none)f('inmueble','Certificado energético','Pídeselo al vendedor','desconocido',{data:{cee:'none'},note:'Esta comunidad no publica su registro en abierto por referencia catastral, así que VeriCasa no puede comprobarlo. '+ceeLaw});
  else if(ce&&ce.needUnit)f('inmueble','Certificado energético','Elige el inmueble para consultarlo','desconocido',{source:CEE_NAME.gva,verify:CEE_URL.gva,data:{cee:'pick'},note:'El registro valenciano se consulta por inmueble (referencia de 20 caracteres).'});
  else if(ce&&r.cee&&s.cee&&s.cee.status==='ok'){
    const c=Sources.ceeFor(r.cee,ce.rc),src={source:CEE_NAME[r.cee.registry],...S('cee'),verify:CEE_URL[r.cee.registry]};
    const date=iso=>iso?iso.split('-').reverse().join('/'):'';
    if(c.unit){const x=c.unit;
      f('inmueble','Certificado energético','Letra '+x.consumo+' en consumo · '+x.emisiones+' en emisiones'+(x.expired?' · caducado':''),'oficial',{...src,
        data:{cee:'ok',letter:x.consumo,em:x.emisiones,until:x.until,expired:x.expired,calc:x.untilCalc},
        note:[x.ep!=null&&Number.isFinite(x.ep)?x.ep.toLocaleString('es-ES')+' kWh/m² año de energía primaria no renovable':'',x.co2!=null&&Number.isFinite(x.co2)?x.co2.toLocaleString('es-ES')+' kg CO₂/m² año':'',
          x.untilCalc?'registrado el '+date(x.registered)+'; validez calculada hasta el '+date(x.until)+' (10 años; 5 si es G)':(x.expired?'caducó el ':'válido hasta el ')+date(x.until),
          x.id&&'registro '+x.id].filter(Boolean).join(' · ')+'. La letra va de A (más eficiente) a G.'+(x.expired?' Un certificado caducado no sirve para vender: hace falta uno nuevo.':'')});
    }else if(ce.rc.length===14&&c.building.n)f('inmueble','Certificados en el edificio',c.building.units+(c.building.units===1?' inmueble':' inmuebles')+' con certificado · letras '+Object.keys(c.building.letters).sort().join(', '),'oficial',
      {...src,data:{cee:'building'},note:'Elige tu inmueble en la pestaña Inmueble para ver su certificado. '+ceeLaw});
    else f('inmueble','Certificado energético','No figura en el registro abierto','oficial',{...src,data:{cee:'absent'},
      note:'No hay ningún certificado con esta referencia en los datos abiertos. Puede estar registrado con otra referencia, ser muy reciente o no existir. '+ceeLaw});
  }else if(ce&&!ce.none&&failed('cee'))f('inmueble','Certificado energético','El registro no ha respondido','desconocido',{source:CEE_NAME[CEE_CAT.includes(ce.prov)?'icaen':'gva'],verify:CEE_URL[CEE_CAT.includes(ce.prov)?'icaen':'gva'],data:{cee:'error'},note:ceeLaw});
  // Valor catastral y de referencia: datos protegidos o con identificación. Nunca se inventan ni se estiman aquí.
  if(rc&&rc.ok||carto){
    f('inmueble','Valor catastral','Solo lo ve el titular','desconocido',{source:'Catastro · dato protegido',verify:'https://www.sedecatastro.gob.es/',data:{vc:true},
      note:'Es un dato protegido: VeriCasa no lo consulta. Pídele al vendedor el último recibo del IBI, donde figura, o que lo descargue de la Sede del Catastro con Cl@ve.'});
    f('inmueble','Valor de referencia','Consúltalo con Cl@ve en la Sede del Catastro','desconocido',{source:'Catastro · consulta con identificación',verify:'https://www.sedecatastro.gob.es/',data:{vr:true},
      note:'Lo fija el Catastro para cada inmueble. Si vas a comprar, puedes consultarlo identificándote (Cl@ve, certificado o DNI electrónico) con la referencia catastral y la fecha prevista de compra. En vivienda usada, si el precio declarado es menor, se toma como base del impuesto de transmisiones (ITP).'});
  }
  // Mapa de valores: módulo de valor medio de la vivienda tipo de la zona, peso del suelo y ponencia vigente.
  // Miles siempre con punto (toLocaleString no agrupa 4 cifras en español y 2000 €/m² se lee peor).
  const eu=n=>String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g,'.');
  const z=r.valores;
  if(z&&z.ok&&!z.none&&z.m2){
    const tipo=[z.tipologia&&z.tipologia.toLowerCase()+' tipo',z.superficie&&'de '+z.superficie+' m²',z.antiguedad&&z.antiguedad+' años',z.categoria&&'calidad '+z.categoria.toLowerCase(),z.conservacion&&z.conservacion.toLowerCase()].filter(Boolean).join(', ');
    f('inmueble','Valor medio de la vivienda en la zona',eu(z.m2)+' €/m² · '+tipo,'oficial',{source:SOURCE_NAMES.valores+(z.ejercicio?', ejercicio '+z.ejercicio:''),...S('valores'),verify:VISOR.valores,data:{vm:z.m2,zona:z.zona,year:z.ejercicio},
      note:'Módulo de valor medio de la zona '+z.zona+(z.viviendas?' ('+eu(z.viviendas)+' viviendas)':'')+', calculado por el Catastro con las compraventas escrituradas ante notario. Es la base del valor de referencia y sirve para contrastar una tasación. No es el valor de tu vivienda: el producto tipo puede diferir en superficie, antigüedad, planta o estado.'});
    if(z.suelo&&z.valor&&z.superficie)f('inmueble','Valor del suelo en la zona',eu(z.suelo/z.superficie)+' €/m² construido · '+Math.round(z.suelo/z.valor*100)+' % del valor de la vivienda tipo','oficial',{source:SOURCE_NAMES.valores+(z.ejercicio?', ejercicio '+z.ejercicio:''),...S('valores'),verify:VISOR.valores,data:{vs:z.suelo/z.superficie},
      note:'Repercusión del suelo del producto tipo: lo que vale el suelo por cada metro construido. Cuanto mayor es su peso, más depende el valor de la ubicación y menos del edificio.'});
    const mine=r.unit&&r.unit.ok&&r.unit.unit||(r.dnp&&r.dnp.ok&&r.dnp.unit),msup=mine&&mine.superficie;
    if(msup&&/resid|vivienda/i.test(mine.uso||''))f('inmueble','Orientación de valor por superficie','≈ '+eu(Math.round(msup*z.m2/1000)*1000)+' € ('+msup+' m² × '+eu(z.m2)+' €/m²)','calculo',{source:'Cálculo de VeriCasa sobre el Catastro',data:{ov:msup*z.m2},
      note:'Multiplicación simple del módulo de la zona por la superficie construida catastral (incluye zonas comunes). No corrige planta, estado, antigüedad ni anejos. No es una tasación ni el valor de referencia.'});
  }else if(z&&z.ok&&z.none)f('inmueble','Valor medio de la vivienda en la zona','El punto no cae en ninguna zona del mapa de valores','desconocido',{source:SOURCE_NAMES.valores,...S('valores'),verify:VISOR.valores,note:'Puede ser suelo sin uso residencial o un ámbito sin publicar.'});
  else if(a.valoresForal)f('inmueble','Valor medio de la vivienda en la zona','Territorio de catastro foral','desconocido',{note:'El mapa de valores del Catastro no cubre el País Vasco ni Navarra: consulta el catastro de la Diputación.'});
  else if(failed('valores'))unavailable('inmueble','Valor medio de la vivienda en la zona','valores');
  const po=r.ponencia;
  if(po&&po.ok&&!po.empty){const age=po.year?now.getFullYear()-po.year:null;
    f('inmueble','Ponencia de valores',[po.zona&&'Zona '+po.zona,po.poligono&&'polígono '+po.poligono,po.year&&'ponencia de '+po.year].filter(Boolean).join(' · '),'oficial',{source:SOURCE_NAMES.ponencia,...S('ponencia'),verify:VISOR.ponencia,data:{py:po.year},
      note:'La ponencia fija el valor catastral (IBI, plusvalía municipal). '+(age!=null&&age>=10?'Con una ponencia de hace '+age+' años el valor catastral suele quedar muy por debajo del mercado; se actualiza con coeficientes anuales.':'')});
  }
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
      const fl=mine.map(p=>p.floors).filter(v=>v!=null),max=fl.length?Math.max(...fl):null;
      f('inmueble','Partes edificadas',mine.length+' · hasta '+(max!=null?max:'?')+' plantas sobre rasante','oficial',{source:SOURCE_NAMES.catastro,...S('catastro'),data:{floors:max}});
      for(const p of mine)volume+=p.polygons.reduce((t,poly)=>t+Geo.polygonArea(poly.map(r=>r.map(to))),0)*(p.floors||0);
      f('inmueble','Altura aproximada',max!=null?'≈ '+max*Solar.FLOOR+' m':'Sin dato','calculo',{source:'Plantas del Catastro × '+Solar.FLOOR+' m',note:'El Catastro no publica alturas.'});      // Vistas: desde la planta del inmueble (o la última, si no se sabe), qué fachadas tienen horizonte libre.
      const sel=r.unit&&r.unit.ok&&r.unit.unit||(r.dnp&&r.dnp.ok&&r.dnp.unit),fp=floorNum(sel&&sel.floor);
      if(max){
        const level=fp!=null?Math.min(fp,max-1):max-1,eye=level*Solar.FLOOR+1.6;
        const parts=c.parts.map(p=>({polygons:p.polygons.map(poly=>poly.map(r=>r.map(to))),h:p.floors===0?0:Solar.height(p.floors),target:p.rc===c.rc14}));
        const vw=Solar.views(parts,eye),RANGE=120;
        if(vw.length){
          const open=vw.filter(v=>v.open>=RANGE*0.75),mid=vw.filter(v=>v.open>=40&&v.open<RANGE*0.75),shut=vw.filter(v=>v.open<40);
          const names=l=>l.map(v=>v.orientation).join(', ');
          const parts2=[open.length&&'despejadas al '+names(open),mid.length&&'abiertas al '+names(mid)+' (edificios más altos a '+Math.round(Math.min(...mid.map(v=>v.open)))+'–'+Math.round(Math.max(...mid.map(v=>v.open)))+' m)',
            shut.length&&'cerradas al '+names(shut)+' (a menos de 40 m)'].filter(Boolean);
          // Qué hay en las direcciones libres: parques, jardines y playas de OpenStreetMap.
          const seen=[];
          const ov=osmView(r);
          if(ov&&ov.ok)for(const it of ov.items.filter(i=>['parque','playa'].includes(i.kind)&&i.distance<=(i.kind==='playa'?2500:400))){
            const [x,y]=to([it.lon,it.lat]),az=(Math.atan2(x,y)*180/Math.PI+360)%360;
            const face=vw.find(v=>Math.abs(((az-v.azimuth+540)%360)-180)<=45&&(v.open>=Math.min(it.distance,RANGE*0.75)));
            if(face&&seen.length<3)seen.push((it.name||it.label)+' ('+Solar.sector(az)+', '+(it.distance>=1000?(it.distance/1000).toLocaleString('es-ES',{maximumFractionDigits:1})+' km':Math.round(it.distance)+' m')+')');
          }
          f('inmueble','Vistas (estimación)',parts2.join(' · ')+(seen.length?' · posible vista a '+seen.join(', '):''),'calculo',{source:'Cálculo de VeriCasa sobre los edificios del Catastro'+(seen.length?' y OpenStreetMap':''),data:{views:vw.map(v=>({o:v.orientation,m:Math.round(v.open)})),floor:level},
            note:'Desde '+(fp!=null?'la planta '+level:'la última planta ('+level+'), porque no se conoce la del inmueble')+', a la altura de los ojos. «Despejada»: sin edificios más altos en unos '+RANGE+' m en un abanico de ±60°. Solo ve los edificios del Catastro: no tiene en cuenta relieve, árboles, toldos ni obras nuevas. Más allá de '+RANGE+' m no se comprueba.'});
        }
      }
    }
  }
  if(failed('catastro'))unavailable('inmueble','Geometría de parcela y edificios','catastro');
  if(a.facade)for(const g of a.facade)f('inmueble','Sol directo · fachada '+g.orientation+' ('+Math.round(g.length)+' m)',g.hours[0].toFixed(1)+' h el 21 dic · '+g.hours[1].toFixed(1)+' h el 20 mar · '+g.hours[2].toFixed(1)+' h el 21 jun','calculo',
    {source:'Cálculo solar de VeriCasa',data:{orientation:g.orientation,winter:g.hours[0]},note:'A media altura, con sombras de edificios a ≈130 m; sin relieve ni arbolado.'});
  // Riesgos
  const inund=r.inund;
  if(inund){
    const names={t10:10,t50:50,t100:100,t500:500};
    const ok=Object.keys(names).filter(k=>inund[k]&&inund[k].ok);
    const inside=ok.filter(k=>inund[k].features.length).sort((x,y)=>names[x]-names[y]);
    if(inside.length){
      const ft=inund[inside[0]].features[0],T=names[inside[0]];
      const ficha=ft.id_zona?'https://gis.miteco.gob.es/geoportal-ws/visor-fichas/Default?nombre=ZI_LAMINAS_Q'+T+'&claves=ID_ZONA&valores='+encodeURIComponent(ft.id_zona):VISOR.inund;
      f('riesgos','Inundación fluvial','Dentro de la zona inundable de T'+T+(inside.length>1?' (y de '+inside.slice(1).map(k=>'T'+names[k]).join(', ')+')':''),'oficial',{source:'MITECO · SNCZI'+(ft.documento?' · '+ft.documento:''),...S('inund'),verify:ficha,data:{T},
        note:[ft.rio&&'Cauce: '+ft.rio,ft.fecha_apro&&'aprobado '+ft.fecha_apro.slice(0,10),ft.hipotesis].filter(Boolean).join(' · ')+'. La lámina no indica calado ni daño en el edificio.'});
    }else if(ok.length===4)f('riesgos','Inundación fluvial','Sin intersección con las láminas publicadas T10–T500','oficial',{source:'MITECO · SNCZI',...S('inund'),verify:VISOR.inund,data:{outside:true},note:'No certifica ausencia de riesgo: solo se cartografían los tramos estudiados con riesgo potencial significativo.'});
    if(ok.length<4)f('riesgos','Inundación fluvial · periodos sin respuesta',Object.keys(names).filter(k=>!ok.includes(k)).map(k=>'T'+names[k]).join(', '),'desconocido',{source:'MITECO · SNCZI',verify:VISOR.inund,note:'El servicio no respondió para estos periodos: compruébalos en el visor.'});
    const z=inund.zfp;
    f('riesgos','Zona de flujo preferente',z&&z.ok?(z.features.length?'El punto está en la ZFP':'Sin intersección con la ZFP publicada'):'Consúltalo en el visor oficial',z&&z.ok?'oficial':'desconocido',{source:'MITECO · SNCZI',...S('inund'),verify:VISOR.inund,data:{inside:!!(z&&z.ok&&z.features.length)},note:z&&z.ok&&z.features.length?'La ZFP limita usos y obras: consulta al organismo de cuenca.':''});
    const co=inund.costa;
    f('riesgos','Inundación marina T500',co&&co.ok?(co.features.length?'Dentro de la zona inundable de origen marino':'Sin intersección con la lámina publicada'):'Consúltalo en el visor oficial',co&&co.ok?'oficial':'desconocido',{source:'MITECO · Costas',...S('inund'),verify:VISOR.inund,data:{inside:!!(co&&co.ok&&co.features.length)}});
  }else if(failed('inund'))unavailable('riesgos','Inundación fluvial y costera','inund');
  const pat=r.cv_patricova;
  if(pat&&pat.ok){
    const hz=pat.features.filter(x=>x.n_pelig||x.d_pelig).sort((x,y)=>(Number(x.n_pelig)||9)-(Number(y.n_pelig)||9))[0];
    f('riesgos','PATRICOVA · peligrosidad de inundación',hz?hz.d_pelig||'Peligrosidad '+hz.n_pelig:'Sin peligrosidad asignada en el punto','oficial',{source:SOURCE_NAMES.cv_patricova,...S('cv_patricova'),verify:VISOR.cv_patricova,
      data:hz?{level:Number(hz.n_pelig)||null}:{outside:true},note:hz?'Texto literal del PATRICOVA'+(hz.zona?' · '+hz.zona:'')+'. Plan autonómico, independiente del SNCZI.':'No certifica ausencia de riesgo: el PATRICOVA no cubre todos los cauces menores.'});
  }else if(failed('cv_patricova'))unavailable('riesgos','PATRICOVA · peligrosidad de inundación','cv_patricova');
  if(r.sismo){
    const sv=EntornoVC.sismos(r.sismo),iv=sv.intensidad475||{},pg=sv.pgaZonalG||{},ab=sv.abMunicipalG||{};
    if(iv.estado==='dato')f('riesgos','Peligrosidad sísmica','Intensidad '+roman(iv.valor)+' (EMS-98) para 475 años'+(pg.estado==='dato'?' · PGA '+pg.valor.toLocaleString('es-ES')+' g':''),'modelo',{source:'IGN · mapa de peligrosidad sísmica 2015',...S('sismo'),verify:gfi('ign',a.at)||VISOR.sismo,data:{int:iv.valor,pga:pg.valor,ab:ab.valor},
      note:'Peligrosidad regional en roca: el suelo local y la estructura pueden amplificarla o reducirla.'});
    else f('riesgos','Peligrosidad sísmica',iv.estado==='limite'?'En el límite entre dos zonas':'Sin valor en el mapa','desconocido',{source:SOURCE_NAMES.sismo,...S('sismo'),verify:VISOR.sismo});
    f('riesgos','Aceleración básica NCSE-02',ab.estado==='dato'?ab.valor.toLocaleString('es-ES')+' g':ab.estado==='limite'?'Límite entre municipios':'El municipio no tiene valor en la norma (inferior a 0,04 g)',ab.estado==='dato'?'oficial':ab.estado==='limite'?'desconocido':'oficial',
      {source:'IGN · Norma sismorresistente NCSE-02',...S('sismo'),verify:'https://www.ign.es/web/ign/portal/sis-norma-sismorresistente',note:'Valor normativo por municipio para 500 años. La aplicación de la norma depende también del tipo de edificio.'});
  }else if(failed('sismo'))unavailable('riesgos','Peligrosidad sísmica','sismo');
  if(r.ruido){
    const m=v=>v>=1000?(v/1000).toLocaleString('es-ES')+' km':v+' m';
    for(const [k,name,sub] of [['ln','Ln','noche'],['lden','Lden','día-tarde-noche']]){
      const z=Sources.noiseRings(r.ruido[k],k),src={source:'MITECO · mapas estratégicos de ruido ('+sub+')',...S('ruido'),verify:gfi(k,a.at)||VISOR.ruido};
      const scope='Los mapas estratégicos cubren grandes carreteras, ferrocarriles, aeropuertos y aglomeraciones de más de 100.000 habitantes; el ruido de calle, vecinos u ocio no está. ';
      if(z.estado==='cerca'&&z.to===50)f('riesgos','Ruido '+name,'Isófonas de '+z.levels.join(', ')+' dB '+name+' a menos de 50 m','modelo',
        {...src,data:{lines:z.levels,dist:[0,50]},note:'Líneas del mapa estratégico ('+(z.emitters.join(', ')||'emisor sin indicar')+'). La vivienda está junto a una zona cartografiada; el mapa no da el nivel exacto en tu fachada.'});
      else if(z.estado==='cerca')f('riesgos','Ruido '+name,'Isófona más cercana: '+z.min+' dB '+name+' a '+(z.from?'entre '+m(z.from)+' y ':'menos de ')+m(z.to),'modelo',
        {...src,data:{nearest:z.min,dist:[z.from,z.to],far:z.from>=250},note:'Hay mapa de ruido en la zona'+(z.emitters.length?' ('+z.emitters.join(', ')+')':'')+', pero ninguna isófona '+(z.from?'a menos de '+m(z.from):'en el punto')+'. '+
          (z.from>=250?'Estar lejos de las isófonas indica que el ruido de esas fuentes en la vivienda es probablemente inferior a '+z.min+' dB '+name+', aunque el mapa no da el valor exacto. ':'')+scope});
      else if(z.estado==='lejos')f('riesgos','Ruido '+name,'Ningún foco de ruido cartografiado a menos de '+m(z.to),'modelo',
        {...src,data:{dist:[z.to,null],far:true},note:'Se ha revisado el mapa estratégico en '+m(z.to)+' a la redonda sin encontrar isófonas '+name+'. '+scope+'No significa silencio.'});
      else unavailable('riesgos','Ruido '+name,'ruido');
    }
  }else if(failed('ruido'))unavailable('riesgos','Ruido (Ln y Lden)','ruido');
  const rad=r.radon;
  if(rad&&rad.ok){
    const at=rad.features[0],v=at?at['Potencial riesgo de radón']||at.cat_radon:'';
    const nums=String(v||'').match(/\d+/g);
    f('riesgos','Potencial de radón',at?v:'Sin dato en el mapa',at?'modelo':'desconocido',{source:SOURCE_NAMES.radon,...S('radon'),verify:VISOR.radon,data:{max:nums?Math.max(...nums.map(Number)):null},
      note:'P90 de la concentración en planta baja por cuadrícula. Nivel de referencia: 300 Bq/m³ (CTE DB HS 6). Solo una medición en la vivienda da el valor real.'});
  }else if(failed('radon'))unavailable('riesgos','Potencial de radón','radon');
  const fire=r.cv_incendios;
  if(fire&&fire.ok){
    const ys=[...new Set(fire.features.map(x=>x.anyo).filter(Boolean))].sort();
    f('riesgos','Incendios forestales registrados',ys.length?fire.features.length+(fire.features.length>1?' incendios':' incendio')+' ('+ys.join(', ')+')':'Ninguno registrado en el punto (1993–2024)','oficial',{source:SOURCE_NAMES.cv_incendios,...S('cv_incendios'),verify:VISOR.cv_incendios,data:{n:fire.features.length},
      note:ys.length?[...new Set(fire.features.map(x=>x.paraje).filter(Boolean))].slice(0,3).join(', '):'Registro de superficies quemadas; no mide el riesgo futuro.'});
  }else if(failed('cv_incendios'))unavailable('riesgos','Incendios forestales registrados','cv_incendios');
  const lot=r.cv_lotup;
  if(lot&&lot.ok){
    const t=lot.features[0];
    f('riesgos','Terreno forestal (LOTUP DA7)',t?t.tipo_ed||'Incluido en la delimitación':'No incluido en las delimitaciones publicadas','oficial',{source:SOURCE_NAMES.cv_lotup,...S('cv_lotup'),verify:VISOR.cv_lotup,data:{inside:!!t},
      note:'Delimitación de urbanizaciones y zonas en terreno forestal o su área de influencia (interfaz urbano-forestal). La capa ZIF del mapa muestra la franja de 500 m.'});
  }else if(failed('cv_lotup'))unavailable('riesgos','Terreno forestal (LOTUP DA7)','cv_lotup');
  if(a.started)f('riesgos','Deslizamientos y expansividad del suelo','No incluidos','desconocido',{verify:'https://www.idee.es/',note:'Sin servicio nacional abierto verificado por punto. Consulta el IGME y el visor autonómico.'});
  // Urbanismo
  const plan=r.plan&&r.plan.ok&&r.plan.features[0],suelo=r.suelo&&r.suelo.ok&&r.suelo.features[0];
  let planYear=null;
  const cvp=r.cv_plan&&r.cv_plan.ok?r.cv_plan.features[0]:null;
  if(cvp){
    f('urbanismo','Clasificación urbanística (ICV)',(CLASES[cvp.clas_suelo]||cvp.clas_suelo)+(cvp.descripcio?' · '+cvp.descripcio:''),'oficial',{source:SOURCE_NAMES.cv_plan,...S('cv_plan'),verify:VISOR.cv_plan,data:{clas:cvp.clas_suelo,zona:cvp.zon_suelo},
      note:'Zona '+(cvp.zon_suelo||'?')+'. Cartografía informativa del planeamiento aprobado; la vinculante es la del documento.'+(cvp.info_adici?' '+cvp.info_adici+'.':'')});
    if(cvp.dot_descri)f('urbanismo','Dotación pública en el punto',cvp.dot_descri,'oficial',{source:SOURCE_NAMES.cv_plan,...S('cv_plan'),verify:VISOR.cv_plan,note:'El punto cae sobre una reserva dotacional del plan. Comprueba si afecta a la parcela concreta.'});
    f('urbanismo','Instrumento aplicable (ICV)',cvp.denominaci+(cvp.expediente?' · expediente '+cvp.expediente:''),'oficial',{source:SOURCE_NAMES.cv_plan,...S('cv_plan'),verify:/^https:\/\/[\w.-]+\.gva\.es\//.test(cvp.url_abs||'')?cvp.url_abs:VISOR.cv_plan});
  }else if(r.cv_plan&&r.cv_plan.ok)f('urbanismo','Clasificación urbanística (ICV)','Sin dato en el punto','desconocido',{source:SOURCE_NAMES.cv_plan,verify:VISOR.cv_plan});
  else if(failed('cv_plan'))unavailable('urbanismo','Clasificación urbanística (ICV)','cv_plan');
  if(plan){
    planYear=Number(plan.FechaFigura)||null;
    f('urbanismo','Municipio',plan.NAMEUNIT+' (INE '+plan.CodINE+')','oficial',{source:SOURCE_NAMES.plan,...S('plan')});
    f('urbanismo','Planeamiento general vigente',(plan.FiguraVigente||'Sin figura')+(plan.FechaFigura?' · '+plan.FechaFigura:''),'oficial',{source:SOURCE_NAMES.plan,...S('plan'),data:{year:planYear},verify:/^https:\/\//.test(plan.UrlLink||'')?plan.UrlLink:VISOR.plan,note:plan.textolink||'Registro autonómico de planeamiento'});
    if(planYear)f('urbanismo','Antigüedad del plan',(now.getFullYear()-planYear)+' años','calculo',{source:'Cálculo sobre la fecha del SIU'});
  }else if(failed('plan'))unavailable('urbanismo','Planeamiento general vigente','plan');
  if(suelo)f('urbanismo','Clase de suelo',suelo.ClaseSuelo+(suelo.NuclRural==='1'?' · núcleo rural':''),'modelo',{source:SOURCE_NAMES.suelo,...S('suelo'),verify:VISOR.suelo,note:'Clasificación armonizada por el Ministerio. La delimitación vinculante está en el plan municipal.'});
  else if(r.suelo&&r.suelo.ok)f('urbanismo','Clase de suelo','Sin dato en el SIU','desconocido',{source:SOURCE_NAMES.suelo,verify:VISOR.suelo});
  const sec=r.sector&&r.sector.ok?r.sector.features:null;
  if(sec)f('urbanismo','Ámbito o sector de desarrollo',sec.length?sec.map(x=>x.Nombre||x.NOMBRE||x.nombre||x.Denominacion||Object.values(x).find(v=>typeof v==='string'&&v.length>3)).join(', '):'No consta en el SIU','modelo',{source:SOURCE_NAMES.sector,...S('sector')});
  if(a.started)f('urbanismo','Licencias, protección patrimonial y cargas','Consulta en el ayuntamiento','desconocido',{note:'Pide un certificado o cédula urbanística y revisa el Registro de la Propiedad (nota simple).'});
  // Entorno y conectividad
  const osm=osmView(r);let stale=0,total=0;
  if(osm&&osm.ok){
    const limit={playa:2500,hospital:6000,tren:3000,bus:800,super:1200,proximidad:1200,centro:1200,parque:1200,juegos:1200,pipican:1200,deporte:1200};
    // Con teselas, lo que pasa de su alcance solo se sabe si respondió la consulta de lejanos: si no, no se afirma nada más allá.
    const farOk=osm.via!=='tiles'||(r.lejos&&r.lejos.ok),cap=Math.floor((osm.reach||1500)/100)*100;
    if(!farOk)for(const k of ['playa','hospital','tren'])limit[k]=Math.min(limit[k],cap);
    for(const [group,kind,label] of Sources.categories){
      const list=osm.items.filter(i=>i.kind===kind),near=list[0],R=limit[kind]||1500;
      const section=group==='transporte'?'conectividad':'entorno';
      if(near){
        total++;if(near.edited&&now-new Date(near.edited)>5*365.25*864e5)stale++;
        const in500=list.filter(i=>i.distance<=500).length,in1k=list.filter(i=>i.distance<=1000).length;
        f(section,label,(near.name||'Sin nombre')+' · '+Math.round(near.distance)+' m (≈'+Sources.walk(near.distance)+' min a pie)','colaborativo',
          {source:SOURCE_NAMES.osm,...S('osm'),verify:Sources.osmUrl(near.osm),data:{kind,d:near.distance,min:Sources.walk(near.distance),group},note:'En 500 m: '+in500+' · en 1 km: '+in1k+'. Línea recta; minutos estimados.'+(near.edited?' Editado en OSM: '+near.edited+'.':'')});
      }else if(['hospital','centro','farmacia','infantil','colegio','super','proximidad','bus','tren','parque','pipican'].includes(kind))f(section,label,'Ninguno en OSM a menos de '+(R>=1000?(R/1000).toLocaleString('es-ES')+' km':R+' m'),'colaborativo',{source:SOURCE_NAMES.osm,...S('osm'),data:{kind,none:true},note:'Puede faltar en OpenStreetMap.'+(!farOk&&['playa','hospital','tren'].includes(kind)?' Más lejos no se ha podido consultar'+reason('lejos')+'.':'')});
    }
  }else if(failed('osm')){
    const at=a.at,mapUrl='https://www.openstreetmap.org/#map=16/'+at.lat.toFixed(5)+'/'+at.lon.toFixed(5);
    f('entorno','Servicios cercanos','Consúltalos en el mapa de OpenStreetMap','desconocido',{source:SOURCE_NAMES.osm,at:s.osm.at,verify:mapUrl,data:{fallback:true},note:'OpenStreetMap no ha respondido'+reason('osm')+'. Puedes reintentarlo o ver el mapa centrado en el punto.'});
  }
  // Quién vive aquí: renta, edad e ingresos de la sección censal (INE, oficial)
  const cen=Social.census(r.ine);
  if(cen){
    const note='Estadística experimental del INE a partir de datos tributarios, año '+cen.periodo+'. '+(cen.section?'Se refiere a la sección censal '+cen.code+' (una zona de unos 1.000 a 2.500 vecinos), no a tu edificio.':'No hay dato de la sección censal: se muestra el municipio.')+(cen.hidden?' Algún indicador está oculto por secreto estadístico.':'');
    for(const row of cen.rows)f('social',row.label,row.value,'oficial',{source:SOURCE_NAMES.ine,at:s.ine.at,verify:VISOR.ine,data:{census:row.key,sec:row.sec,mun:row.mun,unit:row.unit,town:cen.town},note});
  }else if(r.ine&&r.ine.empty)f('social','Renta y población','El INE no publica datos para este punto','desconocido',{source:SOURCE_NAMES.ine,at:s.ine.at,verify:VISOR.ine,note:'Puede ser una zona sin población residente o fuera de las secciones del Atlas.'});
  else if(failed('ine'))unavailable('social','Renta y población del barrio','ine');
  // Censo anual y pisos turísticos: quién vive en la sección y cuánta vivienda se ha ido al turismo.
  const dn=r.dnp&&r.dnp.ok&&r.dnp.units,homes=dn?(dn.filter(u=>/resid|vivienda/i.test(u.uso||'')).length||dn.length):null;
  const ppl=Social.people(r.censo,{building:r.vut,dwellings:homes,town:r.vutmun});
  if(ppl){
    const note='Censo anual de población del INE, '+ppl.periodo+'. '+(ppl.section?'Datos de la sección censal '+ppl.code+', no de tu edificio.':'No hay dato de la sección: se muestra el municipio.');
    const vnote='Registro oficial de la Generalitat Valenciana. Cuenta las viviendas inscritas; no detecta las que se alquilan sin registrar ni confirma que sigan activas.';
    for(const row of ppl.rows){const v=/^vut/.test(row.key),k=row.key==='vut_edificio'?'vut':row.key==='vut_municipio'?'vutmun':'censo';
      f('social',row.label,row.value,'oficial',{source:SOURCE_NAMES[k],at:(s[k]||{}).at,verify:VISOR[k],data:{census:row.key,sec:row.sec,mun:row.mun,unit:row.unit,town:ppl.town},note:v?vnote:note})}
  }else if(r.censo&&r.censo.empty)f('social','Población','El INE no publica datos para esta zona','desconocido',{source:SOURCE_NAMES.censo,at:s.censo.at,verify:VISOR.censo});
  if(failed('vut'))unavailable('social','Pisos turísticos en tu edificio','vut');
  // Vida de calle (social sensing con datos abiertos y colaborativos)
  // El pulso necesita las dos consultas: sin la de comercio, una calle comercial saldría como «baja».
  const soc=osm&&osm.ok&&r.pulso?Social.osmCounts({elements:[...(osm.elements||[]),...r.pulso.elements]},a.at):null,wk=r.wiki;
  if(soc||wk){
    const read=Social.read(soc||null,wk&&wk.wp,wk&&wk.commons),at=a.at;
    const near='https://es.wikipedia.org/wiki/Especial:Cercano#/coord/'+at.lat.toFixed(5)+','+at.lon.toFixed(5);
    const notes={vida:'Comercios y locales a pie de calle mapeados en OpenStreetMap. Indica actividad diurna; también más tránsito y carga y descarga.',
      nocturno:'Bares, pubs y discotecas cercanos. Visita la calle un viernes por la noche: el ruido de ocio no está en los mapas oficiales.',
      familias:'Colegios, escuelas infantiles y parques infantiles. Más vida familiar y también tráfico a la entrada y salida de clase.',
      verde:'Parques, jardines e instalaciones deportivas mapeados en OpenStreetMap.',cultura:'Equipamientos culturales en OpenStreetMap.',
      turismo:'Alojamientos turísticos en OpenStreetMap y fotos geolocalizadas subidas por la gente a Wikimedia Commons. Mucha actividad turística puede significar pisos turísticos, ruido y precios altos.',
      interes:'Lugares con artículo en Wikipedia (patrimonio, hitos). Señal de interés histórico o cultural documentado.'};
    for(const i of read.items)f('social',i.label,Social.LEVEL[i.level]+' · '+i.text,'colaborativo',
      {source:i.source==='wikipedia'?'Wikipedia · geosearch':i.source==='commons'?'Wikimedia Commons · geosearch':i.source==='osm+commons'?'OpenStreetMap y Wikimedia Commons':SOURCE_NAMES.osm,
        at:(s[i.source==='osm'?'osm':'wiki']||{}).at,verify:i.source==='osm'?'https://www.openstreetmap.org/#map=17/'+at.lat.toFixed(5)+'/'+at.lon.toFixed(5):near,
        data:{key:i.key,level:i.level},note:notes[i.key]+(i.names&&i.names.length?' Más cercanos: '+i.names.join(', ')+'.':'')+' Mide actividad mapeada por la gente, no calidad ni seguridad.'});
  }else if(failed('osm')&&failed('wiki'))unavailable('social','Vida de calle','wiki');
  {
    const read=soc||wk?Social.read(soc||null,wk&&wk.wp,wk&&wk.commons):null;
    const parts=[...(cen?cen.tags.map(t=>t.text):[]),...(ppl?ppl.tags.map(t=>t.text):[]),...(read&&read.profile?[read.profile.replace(/\.$/,'').toLowerCase()]:[])];
    if(parts.length){const t=parts.join(', ');
      f('social','Perfil del barrio',t.charAt(0).toUpperCase()+t.slice(1)+'.','calculo',{source:'Cálculo de VeriCasa sobre INE, registro turístico, OpenStreetMap, Wikipedia y Commons',data:{profile:true,tags:[...(cen?cen.tags:[]),...(ppl?ppl.tags:[])].map(t=>t.key)},
        note:'Resumen automático de los indicadores. Los de renta y edad son oficiales (INE); los de actividad, colaborativos: las zonas poco mapeadas salen con menos actividad de la real.'})}
  }
  if(a.started)f('conectividad','Cobertura de fibra y móvil','Sin fuente abierta por dirección','desconocido',{note:'El Ministerio solo publica informes de cobertura agregados. Consulta a las operadoras con la dirección exacta.'});
  // Economía
  const e=economy();
  if(e.price){
    const est=Economia.estimate(e);
    f('economia','Precio de compra',Economia.euro(est.price),'supuesto',{source:'Introducido por ti'});
    if(est.perM2&&z&&z.m2){const dif=Math.round((est.perM2/z.m2-1)*100);
      f('economia','Precio frente al valor medio de la zona',(dif>0?'+':'')+dif+' % ('+Economia.euro(est.perM2)+'/m² frente a '+eu(z.m2)+' €/m²)','calculo',{source:'Cálculo de VeriCasa sobre el mapa de valores del Catastro',data:{dz:dif},
        note:'Compara tu precio por m² con el módulo de la vivienda tipo de la zona. Una diferencia grande puede explicarse por el estado, la planta, las vistas o los anejos: úsalo para preguntar, no como veredicto.'})}
    if(est.perM2)f('economia','Precio por m² construido',Economia.euro(est.perM2)+'/m²','calculo',{source:'Precio ÷ superficie '+(e.surfaceFrom||'introducida'),note:'Con superficie catastral construida; no es la útil.'});
    f('economia','Impuestos de compra',Economia.euro(est.taxes)+' ('+est.taxName+')','supuesto',{source:'Tipo editable',note:e.isNew?'Vivienda nueva: IVA y AJD autonómico.':'Segunda mano: ITP autonómico. Tramos y bonificaciones no aplicados.'});
    f('economia','Notaría, registro, gestoría y tasación',Economia.euro(est.fees),'supuesto',{source:'Valores por defecto editables',note:'Desde 2019 los gastos de la escritura de hipoteca los paga la entidad, salvo la tasación.'});
    if(est.principal>0){
      f('economia','Préstamo necesario',Economia.euro(est.principal)+' ('+Math.round(est.ltv*100)+' % del precio)','calculo',{source:'Cálculo de VeriCasa',data:{ltv:est.ltv}});
      f('economia','Cuota mensual estimada',Economia.euro(est.monthly)+' · '+e.years+' años al '+e.rate+' %','calculo',{source:'Sistema francés, tipo fijo supuesto',data:{monthly:est.monthly}});
      f('economia','Intereses totales',Economia.euro(est.interest),'calculo',{source:'Cálculo de VeriCasa'});
    }
    if(est.effort!=null)f('economia','Esfuerzo sobre ingresos netos',Math.round(est.effort*100)+' %','calculo',{source:'Cuota ÷ ingresos introducidos',data:{effort:est.effort}});
    for(const w of est.warnings)notes.push({section:'economia',text:w,severity:'aviso'});
  }
  // Qué revisar por la época de construcción: normas con fecha (BOE) y patologías típicas de cada periodo.
  {const yf=F.find(x=>x.label==='Año de construcción'),y=yf&&Number(yf.data&&yf.data.year||yf.value);
    if(y){const sis=F.find(x=>x.label==='Peligrosidad sísmica'),rad=F.find(x=>x.label==='Potencial de radón');
      const piso=!!F.find(x=>x.label==='Inmuebles en la parcela')||F.some(x=>x.label==='Tipo de finca'&&/divisi[oó]n horizontal/i.test(x.value)&&!/sin divisi/i.test(x.value));
      for(const c of Epocas.checks(y,{now,int:sis&&sis.data&&sis.data.int,radonMax:rad&&rad.data&&rad.data.max,piso}))
        f('inmueble','Por su época · '+c.title,c.check,'calculo',{source:'Normativa de edificación por año de construcción (BOE)',data:{epoca:c.key,tone:c.tone,year:y},
          note:c.why+' El año del Catastro puede ser el de una reforma integral: si la hubo, parte de esto puede estar resuelto. No es una inspección: confirma con un técnico.'});
    }}
  if(carto&&rc&&rc.ok&&carto.slice(0,14)!==rc.rc)for(const x of F)if(x.section==='inmueble'&&x.level!=='calculo'||x.section==='inmueble'&&/Sol directo|Antigüedad|Altura/.test(x.label))
    x.note='⚠ Depende de la referencia '+carto.slice(0,14)+', en conflicto con la posición. '+x.note;
  const warnings=Facts.checks({rcCarto:carto,rcCoord:rc&&rc.ok?rc.rc:'',insideParcel,cartoName:carto?(a.at.unit&&a.at.unit.number?a.at.unit.number:String(a.at.name).split(' · ')[0]):'',
    dnpNumber:unit&&unit.unit.number,singleUnit:!!(dnp&&dnp.unit&&!r.unit&&/sin divisi/i.test(dnp.finca&&dnp.finca.type||'')),
    dnpSurface:dnp&&dnp.unit&&dnp.unit.superficie,volumeSurface:volume,foral:!rc||rc.ok?'':foral,
    planYear:Conclusiones.planMatters(F,now)?planYear:null,now,osmTotal:total,osmStale:stale,failed:notes});
  // Identificador estable de cada dato para la selección del informe.
  const seen={};for(const x of F){const k=x.section+'|'+x.label;seen[k]=(seen[k]||0)+1;x.id=k+(seen[k]>1?'#'+seen[k]:'')}
  return {facts:F,warnings};
}

/* ───── Selección para el informe ─────
   Regla base (secciones, niveles y preajuste) + excepciones dato a dato para este punto. */
const ESSENTIAL=['Referencia catastral','Dirección catastral','Uso principal','Superficie construida','Año de construcción','Inundación fluvial','Zona de flujo preferente',
  'PATRICOVA','Peligrosidad sísmica','Potencial de radón','Ruido Ln','Clasificación urbanística','Planeamiento general vigente','Clase de suelo','Terreno forestal','Incendios forestales',
  'Hospital','Centro de salud','Farmacia','Colegio','Supermercado','Tren','Parada de autobús','Precio de compra','Cuota mensual estimada','Impuestos de compra','Esfuerzo'];
const PRESETS=[['todo','Todo'],['esencial','Esencial'],['oficiales','Solo oficiales'],['ninguno','Ninguno']];
const OFFICIAL=['contrastado','oficial','modelo'];
let R={preset:'todo',sections:Object.keys(Facts.SECTIONS),levels:[...Facts.ORDER],options:{conclusions:true,warnings:true,plan:true,legend:true,sources:true}};
{const s=load(reportKey,null);if(s&&Array.isArray(s.sections))R={...R,...s,options:{...R.options,...s.options}}}
let over=new Map(),overKey='';
let notes=load(notesKey,{});
const saveR=()=>store(reportKey,R);
function overrides(){if(overKey!==A.key){overKey=A.key;over=new Map()}return over}
function base(f){return R.sections.includes(f.section)&&R.levels.includes(f.level)&&(R.preset!=='esencial'||ESSENTIAL.some(k=>f.label.startsWith(k)))}
function picked(f){const o=overrides();return o.has(f.id)?o.get(f.id):base(f)}
function setPreset(p){R.preset=p;R.sections=p==='ninguno'?[]:Object.keys(Facts.SECTIONS);R.levels=p==='oficiales'?[...OFFICIAL]:[...Facts.ORDER];overrides().clear();saveR();renderPanel()}
function toggleIn(list,v){return list.includes(v)?list.filter(x=>x!==v):[...list,v]}
function noteOf(){return notes[A.key]||{}}
function setNote(k,v){const n={...noteOf(),[k]:v};notes[A.key]=n;const keys=Object.keys(notes);if(keys.length>60)delete notes[keys[0]];store(notesKey,notes)}

/* ───── Panel por secciones ───── */
const TABS=[['resumen','Resumen'],['inmueble','Inmueble'],['riesgos','Riesgos'],['social','Social'],['entorno','Entorno'],['urbanismo','Urbanismo'],['economia','Economía'],['informe','Informe']];
TABS.forEach(([k,label])=>{const b=button([icon(k),el('span',{},label)],()=>{tab=k;renderPanel();drawOverlay();$('tabs').scrollIntoView({block:'nearest'})});b.dataset.tab=k;b.setAttribute('role','tab');$('tabs').append(b)});
const openFacts=new Set();
function link(text,href){return el('a',{href,rel:'noopener'},text)}
function lvTag(level){const L=Facts.LEVELS[level];return el('span',{class:'ftag lv-'+level,title:L.text},L.short+' '+L.label)}
function factItem(f){
  const on=picked(f),isOpen=openFacts.has(f.id);
  const li=el('li',{class:'fact lv-'+f.level+(isOpen?' open':'')+(on?'':' off')});
  const row=el('button',{type:'button',class:'frow','aria-expanded':String(isOpen)},
    el('span',{class:'dot'}),
    el('span',{class:'ftext'},el('span',{class:'flabel'},f.label),el('span',{class:'fvalue'},f.value),
      el('span',{class:'fsub'},lvTag(f.level),/^⚠/.test(f.note)?el('span',{class:'fwarn'},'⚠ conflicto'):null,(f.note||f.source||f.verify)?el('span',{class:'more'},isOpen?'menos':'detalles'):null)));
  row.onclick=()=>{isOpen?openFacts.delete(f.id):openFacts.add(f.id);renderPanel()};
  const pin=el('button',{type:'button',class:'pin','aria-pressed':String(on),'aria-label':(on?'Quitar del informe: ':'Incluir en el informe: ')+f.label,title:on?'Incluido en el informe':'Fuera del informe'});
  const box=el('span',{class:'box'});box.innerHTML='<svg viewBox="0 0 24 24">'+ICON.check+'</svg>';pin.append(box);
  pin.onclick=()=>{overrides().set(f.id,!on);renderPanel()};
  const more=el('div',{class:'fmore'},f.note?el('div',{},f.note):null,
    el('div',{class:'meta'},[f.source,f.at&&'consultado '+Facts.stamp(f.at)].filter(Boolean).join(' · ')||'Sin fuente externa'),
    f.verify?link((f.data&&f.data.fallback?'Abrir el visor oficial':'Comprobar en la fuente')+' ↗',f.verify):null);
  li.append(row,pin,more);
  return li;
}
/* «Lo importante»: lo que mira quien compra, arriba y sin ruido. Certificado energético, valores, el inmueble
   y los riesgos uno por uno. Cada fila remite a su dato completo (fuente, fecha y enlace) en su pestaña. */
const STATUS={alto:'Alto','revisar':'Revisar',bajo:'Bajo','sin dato':'Sin dato'};
function riskTable(facts){
  const rows=Conclusiones.risks(facts,{valencia:Regiones.inValencia(A.at.lat,A.at.lon)});
  return el('ul',{class:'risks'},...rows.map(r=>el('li',{class:'rk st-'+r.status.replace(' ','-')},
    el('span',{class:'rk-name'},r.label),el('span',{class:'rk-st'},STATUS[r.status]),el('span',{class:'rk-tx'},r.text))));
}
function keyCard(facts){
  const by=l=>facts.find(f=>f.label===l),dataOf=k=>facts.find(f=>f.data&&f.data[k]!=null);
  const cee=dataOf('cee'),vc=dataOf('vc'),vr=dataOf('vr');
  const sup=by('Superficie construida'),year=by('Año de construcción'),uso=by('Uso principal');
  const box=el('div',{class:'card key'},el('div',{class:'key-head'},el('h3',{},'Lo importante'),el('span',{class:'count'},'para decidir')));
  // Certificado energético: escala A–G monocroma; la letra del inmueble, marcada.
  const ce=cee&&cee.data,letter=ce&&ce.cee==='ok'?ce.letter:'';
  box.append(el('div',{class:'kblock'},el('span',{class:'klabel'},'Certificado energético'),
    letter?el('div',{class:'epc'},...'ABCDEFG'.split('').map(x=>el('span',{class:x===letter?'on':''},x))):null,
    el('p',{class:'kval'+(letter?'':' muted')},cee?cee.value:loadingKeys(['cee','dnp']).length?'Consultando…':'Busca una dirección con número para consultarlo'),
    letter&&ce.until?el('p',{class:'knote'},(ce.expired?'Caducado el ':ce.calc?'Válido hasta aprox. el ':'Válido hasta el ')+ce.until.split('-').reverse().join('/')):null));
  box.append(el('div',{class:'kgrid'},
    el('div',{class:'kblock'},el('span',{class:'klabel'},'Superficie'),el('p',{class:'kbig'},sup?sup.value:'—'),el('p',{class:'knote'},uso?uso.value:'')),
    el('div',{class:'kblock'},el('span',{class:'klabel'},'Construido en'),el('p',{class:'kbig'},year?String(year.value):'—'),el('p',{class:'knote'},year?(new Date().getFullYear()-Number(year.value))+' años':''))));
  const vm=dataOf('vm'),ov=dataOf('ov'),vs=dataOf('vs');
  box.append(el('div',{class:'kblock'},el('span',{class:'klabel'},'Valor de mercado de la zona'),
    el('p',{class:'kbig'},vm?vm.value.split(' · ')[0]:loadingKeys(['valores','dnp']).length?'…':'—'),
    el('p',{class:'knote'},vm?'Vivienda tipo de la zona '+vm.data.zona+' según el Catastro'+(vm.data.year?' (ejercicio '+vm.data.year+')':'')+'. '+(vs?'Suelo: '+vs.value.split(' · ')[1]+'. ':'')+(ov?'Para tu superficie: '+ov.value+'. No es una tasación.':''):A.valoresForal?'En territorio de catastro foral el mapa de valores lo publica la Diputación.':A.src.valores&&A.src.valores.status==='error'?'El Catastro no ha respondido'+(A.src.valores.why?' ('+A.src.valores.why+')':'')+': consulta el mapa de valores en la Sede.':'Mapa de valores del Catastro: aparece cuando se identifica el inmueble.')));
  if(vc||vr)box.append(el('div',{class:'kblock'},el('span',{class:'klabel'},'Valor catastral y de referencia'),
    el('p',{class:'kval'},'El valor catastral es privado: pide al vendedor el recibo del IBI. El de referencia, base mínima del ITP, lo puedes consultar tú con Cl@ve.'),
    link('Sede del Catastro ↗','https://www.sedecatastro.gob.es/')));
  // A pie de casa: lo más cercano de cada servicio básico (OpenStreetMap), en minutos andando.
  const KEYS=[['colegio','Colegio'],['infantil','Escuela infantil'],['centro','Centro de salud'],['hospital','Hospital'],['farmacia','Farmacia'],['super','Supermercado'],['bus','Bus'],['tren','Metro o tren'],['parque','Parque'],['pipican','Pipicán'],['playa','Playa']];
  const near=KEYS.map(([k,t])=>{const f=facts.find(x=>x.data&&x.data.kind===k&&x.data.d!=null);return f?{t,f}:null}).filter(Boolean);
  const osmState=A.src.osm&&A.src.osm.status;
  box.append(el('div',{class:'kblock'},el('span',{class:'klabel'},'A pie de casa'),
    near.length?el('ul',{class:'walk'},...near.map(({t,f})=>el('li',{},el('span',{class:'wk'},t),el('span',{class:'wv'},(f.data.d>=1000?(f.data.d/1000).toLocaleString('es-ES',{maximumFractionDigits:1})+' km':Math.round(f.data.d)+' m')+' · '+f.data.min+' min')))):
      el('p',{class:'kval muted'},osmState==='loading'?'Consultando OpenStreetMap…':osmState==='error'?'OpenStreetMap no ha respondido: reinténtalo en la pestaña Entorno.':'Aparece al analizar un punto.'),
    near.length?el('p',{class:'knote'},'Distancia en línea recta y minutos estimados a pie. Fuente colaborativa (OpenStreetMap).'):null));
  const vw=by('Vistas (estimación)');
  if(vw)box.append(el('div',{class:'kblock'},el('span',{class:'klabel'},'Vistas'),el('p',{class:'kval'},vw.value.charAt(0).toUpperCase()+vw.value.slice(1)),el('p',{class:'knote'},'Estimación con los volúmenes del Catastro desde la planta '+vw.data.floor+'. No ve árboles ni relieve.')));
  const ep=facts.filter(f=>f.data&&f.data.epoca);
  if(ep.length){const yr=ep[0].data.year,main=ep.filter(f=>f.data.tone==='atencion'),rest=ep.filter(f=>f.data.tone!=='atencion');
    box.append(el('div',{class:'kblock'},el('span',{class:'klabel'},'Qué revisar por ser de '+yr),
      el('ul',{class:'era'},...main.map(f=>el('li',{},el('b',{},f.label.replace('Por su época · ','')),el('span',{},f.value)))),
      rest.length?el('p',{class:'knote'},'También: '+rest.map(f=>f.label.replace('Por su época · ','').split(' ').map(w=>/[A-Z0-9]{2,}/.test(w)?w:w.toLowerCase()).join(' ')).join(' · ')+'. Detalle en Inmueble.'):null,
      el('p',{class:'knote'},'Según las normas vigentes cuando se construyó. Una reforma integral puede haber resuelto parte; no sustituye a una inspección técnica.')))}
  box.append(el('div',{class:'kblock'},el('span',{class:'klabel'},'Riesgos, uno por uno'),riskTable(facts),
    el('p',{class:'knote'},'«Bajo» significa que el mapa oficial no marca el punto, no que el riesgo sea nulo. «Sin dato»: no hay fuente o no ha respondido.')));
  return box;
}
function factList(list){return list.length?el('ul',{class:'facts'},...list.map(factItem)):null}
function warningList(ws){return ws.length?el('ul',{class:'warnings'},...ws.map(w=>el('li',{class:'w-'+w.severity},el('b',{},w.severity==='conflicto'?'Conflicto':w.severity==='aviso'?'Aviso':'Nota'),el('span',{},w.text)))):null}
function loadingKeys(keys){return keys.filter(k=>A.src[k]&&A.src[k].status==='loading')}
function scanning(keys){
  const busy=loadingKeys(keys);if(!busy.length)return null;
  return el('div',{class:'scanner'},el('div',{class:'scan-head'},el('span',{class:'blip'}),'Consultando '+busy.length+(busy.length>1?' fuentes':' fuente')),
    el('div',{class:'scan-list'},...busy.map(k=>el('span',{},SOURCE_NAMES[k]))),el('div',{class:'skel'}),el('div',{class:'skel short'}),el('div',{class:'skel'}));
}
function sourcesStatus(keys){
  const ks=keys.filter(k=>A.src[k]);if(!ks.length)return null;
  return el('ul',{class:'sources'},...ks.map(k=>{const st=A.src[k].status;
    return el('li',{class:'src src-'+st},st==='error'?link('↗ '+SOURCE_NAMES[k]+' · ver visor',VISOR[k]):(st==='ok'?'✓ ':'◌ ')+SOURCE_NAMES[k])}));
}
function hero(){
  if(A.started)return null;
  return el('div',{class:'hero'},el('div',{class:'hero-grid'}),el('small',{},'Análisis del punto'),el('h3',{},'Escanea esta ubicación'),
    el('p',{},'Consultamos Catastro, inundación, sismicidad, ruido, radón, planeamiento y servicios'+(Regiones.inValencia(A.at.lat,A.at.lon)?', además de las fuentes de la Generalitat Valenciana':'')+'. Cada dato llevará su fuente y su nivel de verificación.'),
    button('Analizar este punto',analyze,'go'));
}
function sectionCard(key,title,facts){
  const list=facts.filter(f=>f.section===key||(key==='entorno'&&f.section==='conectividad'));
  const target=key==='conectividad'?'entorno':key;
  const prio=list.filter(f=>f.level!=='desconocido').slice(0,2);
  const busy=loadingKeys(SECTION_SOURCES[key]||[]).length;
  const b=el('button',{type:'button',class:'scard'+(busy?' busy':'')},
    el('span',{class:'sc-top'},icon(key),title,el('span',{class:'sc-n'},busy?'escaneando…':list.length+' datos')),
    ...(prio.length?prio.map(f=>el('span',{class:'sc-line lv-'+f.level},el('i'),el('span',{},f.label+': '+f.value))):[el('span',{class:'sc-empty'},A.started?busy?'Recibiendo datos…':'Sin datos':'Pendiente de análisis')]),
    el('span',{class:'dots'},...list.slice(0,14).map(f=>el('i',{class:'lv-'+f.level}))));
  b.onclick=()=>{tab=target;renderPanel();drawOverlay();$('tabs').scrollIntoView({block:'nearest'})};
  return b;
}
function conclusionsCard(C,limit){
  const tones=['riesgo','atencion','favorable','neutro','desconocido'];
  const items=C.items.slice().sort((a,b)=>tones.indexOf(a.tone)-tones.indexOf(b.tone)).slice(0,limit||99);
  return el('div',{class:'card concl'},el('div',{class:'sect-head'},el('h3',{},'Conclusiones'),el('span',{class:'count'},'redactadas con tus datos')),
    el('p',{class:'csum'},C.summary),
    el('ul',{class:'clist'},...items.map(i=>el('li',{class:'t-'+i.tone},el('b',{class:'ctone'},Conclusiones.TONES[i.tone]),el('div',{},el('strong',{},i.title),el('p',{},i.text))))),
    el('p',{class:'hint'},'Texto generado automáticamente a partir de las fuentes citadas. No sustituye un informe técnico ni una tasación.'));
}
function zoneCard(){
  const s=Regiones.sources(regionOf(A.at||point));
  const st=k=>A.src[k]?A.src[k].status:'';
  return el('details',{class:'card zone-card'},el('summary',{},'Fuentes de '+(zone?zone.muni:s.ccaaName||'esta zona')+' · '+(s.national.length+s.regional.length)),
    el('ul',{class:'zsrc'},...s.national.concat(s.regional).map(n=>el('li',{class:'st-'+st(n.key)},el('i',{class:n.key.startsWith('cv_')?'reg':'nat'},n.key.startsWith('cv_')?s.ccaa:'ES'),
      el('span',{},el('b',{},n.name),' · '+n.what),link('visor ↗',n.visor)))),
    s.region&&s.region.foral?el('p',{class:'hint'},s.region.foral+': la Dirección General del Catastro no publica estos datos.'):null,
    !s.regional.length?el('p',{class:'hint'},'Sin consultas autonómicas automáticas aún. Visor de la comunidad: ',link(s.visor.replace(/^https:\/\//,'').replace(/\/$/,''),s.visor)):null);
}
let lastScroll=0;
function renderPanel(){
  const panel=$('panel');if(!panel)return;
  const act=document.activeElement,actId=act&&panel.contains(act)&&act.id,selStart=actId&&act.selectionStart,selEnd=actId&&act.selectionEnd,actVal=actId&&act.value;
  const y=window.scrollY;
  Array.from($('tabs').children).forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===tab));
  const {facts,warnings}=buildFacts();
  for(const b of $('tabs').children){
    const k=b.dataset.tab,n=k==='informe'?facts.filter(picked).length:k==='entorno'?facts.filter(f=>f.section==='entorno'||f.section==='conectividad').length:facts.filter(f=>f.section===k).length;
    let bd=b.querySelector('.badge');if(k==='resumen'||!n){if(bd)bd.remove();continue}
    if(!bd){bd=el('span',{class:'badge'});b.append(bd)}bd.textContent=n;
  }
  const busyAll=Object.values(A.src||{}).some(s=>s.status==='loading');
  $('map').classList.toggle('scanning',busyAll);
  stage();
  const of=s=>facts.filter(f=>f.section===s),wOf=s=>warnings.filter(w=>w.section===s);
  const body=[];
  if(tab!=='economia'&&tab!=='informe'){const c=hero();if(c)body.push(c)}
  if(tab==='resumen'){
    if(A.started){
      body.push(keyCard(facts));
      const C=Conclusiones.build(facts,warnings);
      const cnt=Facts.counts(facts),total=facts.length;
      const bar=el('div',{class:'trust'});
      for(const l of Facts.ORDER)if(cnt[l]){const s=el('span',{class:'lv-'+l,title:cnt[l]+' · '+Facts.LEVELS[l].label});s.style.flex=String(cnt[l]);bar.append(s)}
      body.push(el('div',{class:'card verif'},el('div',{class:'sect-head'},el('h3',{},'Verificación de los datos'),el('span',{class:'count'},total+' datos')),bar,
        el('div',{class:'levels'},...Facts.ORDER.filter(l=>cnt[l]).map(l=>el('span',{class:'lvchip lv-'+l,title:Facts.LEVELS[l].text},el('b',{},String(cnt[l])),Facts.LEVELS[l].label))),
        el('p',{class:'hint'},'Proporción de datos por tipo de fuente. No es una nota: los niveles nunca se promedian.')));
      if(total)body.push(conclusionsCard(C,6));
      const sc=scanning(Object.keys(SOURCE_NAMES));if(sc)body.push(sc);
      if(warnings.length)body.push(el('div',{class:'card'},el('h3',{},'Avisos y cruces entre fuentes'),warningList(warnings)));
    }
    body.push(el('div',{class:'kicker'},'Secciones'),el('div',{class:'grid'},...[['inmueble','Inmueble'],['riesgos','Riesgos'],['social','Pulso social'],['entorno','Entorno'],['urbanismo','Urbanismo'],['economia','Economía'],['conectividad','Conectividad']].map(([k,t])=>sectionCard(k,t,facts))));
    body.push(zoneCard());
    if(A.started)body.push(el('div',{class:'card'},el('h3',{},'Estado de las fuentes'),sourcesStatus(Object.keys(SOURCE_NAMES))));
    body.push(el('details',{class:'card legend-levels'},el('summary',{},'Qué significa cada nivel'),
      el('ul',{},...Facts.ORDER.map(l=>el('li',{},el('span',{class:'lvchip lv-'+l},Facts.LEVELS[l].short+' '+Facts.LEVELS[l].label),el('span',{},Facts.LEVELS[l].text))))));
  }
  const sectionBlock=(key,title,extra=[])=>{
    const list=of(key);const n=list.filter(picked).length;
    const all=list.length&&n===list.length;
    const head=el('div',{class:'sect-head'},el('h3',{},title),list.length?button(all?'Quitar todo del informe':'Incluir todo en el informe',()=>{for(const f of list)overrides().set(f.id,!all);renderPanel()},'mini'):null);
    return el('div',{class:'card'},head,list.length?el('p',{class:'hint'},n+' de '+list.length+' en el informe · toca un dato para ver fuente y enlace'):null,
      warningList(wOf(key)),factList(list),scanning(SECTION_SOURCES[key]||[]),!list.length&&!loadingKeys(SECTION_SOURCES[key]||[]).length?el('p',{class:'empty'},A.started?'Sin datos en esta sección.':'Analiza el punto para ver datos.'):null,...extra);
  };
  if(tab==='inmueble'){
    const dnp=A.raw.dnp,extra=[];
    if(dnp&&dnp.ok&&dnp.units){
      const m=A.match||{portal:[],groups:1},want=A.at.unit||{},portal=new Set(m.portal.map(u=>u.rc));
      const name=u=>[u.stair&&'Esc. '+u.stair,u.floor&&'Pl. '+u.floor,u.door&&'Pta. '+u.door].filter(Boolean).join(' ')+' · '+(u.uso||'?')+' · '+(u.superficie||'?')+' m²';
      const opt=u=>el('option',{value:u.rc,selected:u.rc===A.unitPick},name(u));
      const where=u=>[u.street,u.number].filter(Boolean).join(' ')||'Sin portal';
      // Primero el portal buscado; el resto de portales de la manzana, agrupados, debajo.
      const rest=dnp.units.filter(u=>!portal.has(u.rc)),byPortal=new Map();
      for(const u of rest){const k=where(u);if(!byPortal.has(k))byPortal.set(k,[]);byPortal.get(k).push(u)}
      const sel=el('select',{'aria-label':'Inmueble de la parcela'},
        el('option',{value:''},m.portal.length?'Elige tu inmueble ('+m.portal.length+' en tu portal)':'Elige el inmueble ('+dnp.units.length+')'),
        m.portal.length?el('optgroup',{label:'Tu portal · '+where(m.portal[0])},...m.portal.map(opt)):null,
        ...[...byPortal].map(([k,us])=>el('optgroup',{label:(m.portal.length?'Otro portal · ':'')+k},...us.map(opt))));
      sel.onchange=()=>{if(sel.value){A.unitAuto=false;pickUnit(sel.value)}};
      const asked=[want.stair&&'escalera '+want.stair,want.floor&&'planta '+want.floor,want.door&&'puerta '+want.door].filter(Boolean).join(', ');
      const msg=A.unitAuto&&m.best&&A.unitPick===m.best.rc?el('p',{class:'pickmsg ok'},'Preseleccionado por «'+asked+'» de tu búsqueda: '+name(m.best)+'. Compruébalo con la escritura o la nota simple.'+(m.alternatives.length?' También coincide: '+m.alternatives.map(name).join('; ')+'.':''))
        :m.missing?el('p',{class:'pickmsg warn'},'En el n.º '+want.number+' no consta ningún inmueble con '+asked+'. Elige el tuyo en la lista: el Catastro puede numerar las puertas de otra forma.')
        :m.groups>1&&m.portal.length?el('p',{class:'pickmsg'},'La parcela catastral es una manzana con '+m.groups+' portales y '+dnp.units.length+' inmuebles. Arriba tienes los '+m.portal.length+' de tu portal.')
        :m.groups>1?el('p',{class:'pickmsg'},'La parcela catastral tiene '+m.groups+' portales y '+dnp.units.length+' inmuebles. Busca con número y puerta (p. ej. «calle Mayor 3 puerta 6») para ir directo al tuyo.'):null;
      body.push(el('div',{class:'card'},el('label',{class:'pick'},'Inmueble dentro de la parcela',sel),msg));
    }
    const tg=el('div',{class:'toggles'});
    for(const [k,label] of [['parcel','Límite de parcela'],['buildings','Huella edificada']]){
      const i=el('input',{type:'checkbox',checked:show[k]});i.onchange=()=>{show[k]=i.checked;drawOverlay()};
      tg.append(el('label',{class:'switch'},i,label));
    }
    extra.push(tg,el('p',{class:'legend'},el('span',{class:'sw pt'}),'Punto consultado ',el('span',{class:'sw pc'}),'Parcela ',el('span',{class:'sw bu'}),'Edificación ',el('span',{class:'sw ot'}),'Otras'));
    if(geom&&coord(geom.at)!==coord(point))extra.push(el('p',{class:'hint'},'La geometría dibujada corresponde a la consulta en '+coord(geom.at)+', no al punto actual.'));
    extra.push(el('div',{class:'actions'},button('Ver en 3D y sol',open3d,'solid')));
    body.push(sectionBlock('inmueble','Inmueble',extra));
  }
  if(tab==='riesgos'&&A.started)body.push(el('div',{class:'card key'},el('h3',{},'Riesgos, uno por uno'),riskTable(facts)));
  if(tab==='riesgos')body.push(sectionBlock('riesgos','Riesgos',[el('p',{class:'hint'},'Las consultas se hacen en el punto exacto. «Sin intersección» no certifica ausencia de riesgo: usa las capas del mapa para ver el contexto.')]));
  if(tab==='entorno'){
    const groups=['salud','educacion','compras','servicios','ocio'].map(g=>{
      const kinds=Sources.categories.filter(c=>c[0]===g).map(c=>c[2]);
      const list=of('entorno').filter(f=>kinds.some(k=>f.label.startsWith(k)));
      return list.length?el('div',{},el('div',{class:'kicker'},Sources.groups[g]),factList(list)):null;
    });
    const misc=of('entorno').filter(f=>!Sources.categories.some(c=>f.label.startsWith(c[2])));
    const i=el('input',{type:'checkbox',checked:show.pois});i.onchange=()=>{show.pois=i.checked;drawOverlay()};
    const retry=A.src.osm&&A.src.osm.status==='error'?button('Reintentar OpenStreetMap',()=>{const a=A,id=seq;
      osmRun(a,id,async(key,fn,retries=0)=>{if(id!==seq||a!==A)return;a.src[key]={status:'loading'};renderPanel();
        try{const v=await fn();if(id!==seq||a!==A)return;a.raw[key]=v;a.src[key]={status:'ok',at:new Date()}}
        catch(e){if(id!==seq||a!==A)return;a.src[key]={status:'error',at:new Date(),why:e&&e.message||''}}
        renderPanel();drawOverlay()})},'soft'):null;
    body.push(el('div',{class:'card'},el('h3',{},'Servicios cercanos'),factList(misc),...groups,scanning(['osm']),retry,
      el('div',{class:'toggles'},el('label',{class:'switch'},i,'Mostrar en el mapa')),
      el('p',{class:'hint'},'OpenStreetMap es colaborativo: comprueba horarios y servicios en los catálogos oficiales. Distancias en línea recta.')));
    body.push(sectionBlock('conectividad','Conectividad y transporte'));
  }
  if(tab==='social'){
    const prof=of('social').find(f=>f.data&&f.data.profile);
    const cen=of('social').filter(f=>f.data&&f.data.census),list=of('social').filter(f=>f.data&&f.data.key);
    const town=cen.length&&cen[0].data.town;
    // Barras sección frente a municipio, en la misma escala, para comparar de un vistazo.
    const bars=f=>{const d=f.data;if(d.sec==null||d.mun==null)return null;const max=Math.max(d.sec,d.mun)||1,w=v=>Math.max(4,Math.round(v/max*100))+'%';
      return el('div',{class:'cmp'},el('span',{class:'cbar sec',style:'width:'+w(d.sec)}),el('span',{class:'cbar mun',style:'width:'+w(d.mun)}))};
    body.push(el('div',{class:'card who'},el('h3',{},'Quién vive aquí'),
      prof?el('p',{class:'pprof'},prof.value):null,
      cen.length?el('p',{class:'hint'},'Datos oficiales (INE y registro turístico) de tu sección censal comparados con ',el('b',{},town||'el municipio'),'. ',el('span',{class:'sw csec'}),' Tu zona ',el('span',{class:'sw cmun'}),' Municipio'):null,
      ...cen.map(f=>el('div',{class:'crow'},el('span',{class:'clabel'},f.label),el('span',{class:'cval'},f.value.replace(/ · [^·:]*: [^·]*$/,'').replace(/ \(.*frente a.*\)$/,'')),bars(f))),
      scanning(['ine','censo','vut','vutmun']),
      !cen.length&&!loadingKeys(['ine','censo']).length?el('p',{class:'empty'},(A.src.ine&&A.src.ine.status==='error'&&A.src.censo&&A.src.censo.status==='error')?'El INE no ha respondido. Los datos del barrio siguen en el visor oficial (enlace abajo).':'El INE no publica datos de renta para esta zona.'):null));
    body.push(el('div',{class:'card pulse'},el('h3',{},'Vida de calle'),
      el('p',{class:'hint'},'Lo que la gente mapea en OpenStreetMap, documenta en Wikipedia y fotografía en Wikimedia Commons. Mide actividad, no calidad ni seguridad.'),
      ...list.map(f=>el('div',{class:'meter'},el('span',{class:'mlabel'},f.label),
        el('span',{class:'mbar','aria-label':Social.LEVEL[f.data.level]},...[0,1,2,3].map(i=>el('i',{class:i<=f.data.level?'on':''}))),
        el('span',{class:'mval'},Social.LEVEL[f.data.level]))),
      scanning(['osm','wiki'])));
    body.push(sectionBlock('social','Todos los datos sociales'));
  }
  if(tab==='urbanismo')body.push(sectionBlock('urbanismo','Urbanismo'));
  if(tab==='economia')body.push(...economyForm(of('economia'),wOf('economia')));
  if(tab==='informe')body.push(...reportForm(facts,warnings));
  panel.replaceChildren(...body);
  if(actId&&$(actId)){const n=$(actId);if(actVal!=null&&n.value!==actVal)n.value=actVal;n.focus();try{n.setSelectionRange(selStart,selEnd)}catch{}}
  if(Math.abs(window.scrollY-y)>2)window.scrollTo(0,y);
}

/* ───── Economía ───── */
let econ=load(econKey,{});
function economy(){
  const u=A.raw&&(A.raw.unit&&A.raw.unit.ok&&A.raw.unit.unit||A.raw.dnp&&A.raw.dnp.ok&&A.raw.dnp.unit);
  const plan=A.raw&&A.raw.plan&&A.raw.plan.ok&&A.raw.plan.features[0];
  const auto=Economia.region(u&&u.provinceCode||plan&&String(plan.CodINE||'').padStart(5,'0').slice(0,2)||zone&&zone.prov||'');
  const region=econ.region||auto;
  const e={...Economia.defaults,itp:Economia.itpDefault[region]||Economia.defaults.itp,...econ,region};
  e.surfaceFrom=econ.surface?'introducida':'';
  if(!econ.surface&&u&&u.superficie){e.surface=u.superficie;e.surfaceFrom='construida del Catastro'}
  e.autoRegion=auto;
  return e;
}
function economyForm(list,ws){
  const e=economy(),out=[];
  const save=()=>store(econKey,econ);
  const num=(key,label,step,suffix)=>{
    const i=el('input',{id:'e_'+key,type:'number',inputMode:'decimal',step:step||'any',min:'0',value:e[key]||e[key]===0?e[key]:''});
    i.onchange=()=>{if(i.value==='')delete econ[key];else econ[key]=Number(i.value);save();renderPanel()};
    return el('label',{class:'field'},el('span',{},label),el('span',{class:'inp'},i,suffix?el('small',{},suffix):null));
  };
  const reg=el('select',{id:'e_region'},el('option',{value:''},'Comunidad autónoma'),...Object.entries(Economia.ccaa).map(([k,v])=>el('option',{value:k,selected:k===e.region},v)));
  reg.onchange=()=>{econ.region=reg.value;delete econ.itp;save();renderPanel()};
  const kind=el('select',{id:'e_kind'},el('option',{value:'0',selected:!e.isNew},'Segunda mano (ITP)'),el('option',{value:'1',selected:e.isNew},'Obra nueva (IVA + AJD)'));
  kind.onchange=()=>{econ.isNew=kind.value==='1';save();renderPanel()};
  out.push(el('div',{class:'card'},el('h3',{},'Datos de la operación'),
    el('p',{class:'hint'},'Todo lo que escribes aquí es un supuesto y se guarda solo en este dispositivo. Los tipos por defecto son orientativos: verifica en tu hacienda autonómica.'),
    el('div',{class:'form'},num('price','Precio','1000','€'),num('surface','Superficie','1','m²'),
      el('label',{class:'field'},el('span',{},'Comunidad'+(e.autoRegion?' (detectada: '+Economia.ccaa[e.autoRegion]+')':'')),reg),
      el('label',{class:'field'},el('span',{},'Tipo de vivienda'),kind),
      e.isNew?num('iva','IVA','0.1','%'):num('itp','ITP','0.1','%'),e.isNew?num('ajd','AJD','0.1','%'):null,
      num('savings','Ahorros aportados','1000','€'),num('rate','Interés (TIN)','0.05','%'),num('years','Plazo','1','años'),num('income','Ingresos netos mensuales','100','€')),
    el('details',{},el('summary',{},'Gastos supuestos'),el('div',{class:'form'},num('notary','Notaría compraventa','0.05','% (mín. 600 €)'),num('registry','Registro','0.05','% (mín. 400 €)'),num('agency','Gestoría','50','€'),num('appraisal','Tasación','50','€'))),
    el('div',{class:'actions'},button('Restablecer valores',()=>{econ={};save();renderPanel()},'soft'))));
  out.push(el('div',{class:'card'},el('h3',{},'Estimación'),warningList(ws),list.length?factList(list):el('p',{class:'empty'},'Introduce el precio para calcular impuestos, gastos y cuota.')));
  return out;
}

/* ───── Informe: filtrar antes de exportar ───── */
function reportForm(facts,warnings){
  const chosen=facts.filter(picked),cnt=Facts.counts(chosen);
  const out=[];
  const bar=el('div',{class:'trust'});
  for(const l of Facts.ORDER)if(cnt[l]){const s=el('span',{class:'lv-'+l});s.style.flex=String(cnt[l]);bar.append(s)}
  const off=!chosen.length?' off':'';
  out.push(el('div',{class:'rsum'},el('small',{},'Tu informe'),
    el('div',{class:'big'},String(chosen.length),el('small',{},'de '+facts.length+' datos')),bar,
    el('p',{},chosen.length?'Incluye '+[...new Set(chosen.map(f=>Facts.SECTIONS[f.section]))].join(', ').toLowerCase()+'. Cada dato conserva su fuente, su nivel y su enlace.':A.started?'No has elegido ningún dato. Usa los filtros de abajo.':'Analiza el punto primero; luego elige qué datos te interesan.'),
    el('div',{class:'actions'},el('a',{class:'btn primary'+off,href:'/pdf?to=save',id:'pdfSave'},icon('pdf'),'Descargar PDF'),el('a',{class:'btn onDark'+off,href:'/pdf?to=share',id:'pdfShare'},icon('share'),'Compartir PDF'))));
  const seg=el('div',{class:'seg',role:'group','aria-label':'Preajustes'},...PRESETS.map(([k,l])=>button(l,()=>setPreset(k),'',{'aria-pressed':String(R.preset===k)})));
  const secChips=el('div',{class:'chips'},...Object.entries(Facts.SECTIONS).map(([k,l])=>{
    const n=facts.filter(f=>f.section===k),p=n.filter(picked).length;
    return button([l,el('b',{},p+'/'+n.length)],()=>{R.sections=toggleIn(R.sections,k);if(R.preset!=='esencial')R.preset='personal';for(const f of n)overrides().delete(f.id);saveR();renderPanel()},'chip',{'aria-pressed':String(R.sections.includes(k))})}));
  const lvChips=el('div',{class:'chips'},...Facts.ORDER.map(l=>{
    const n=facts.filter(f=>f.level===l).length;
    return button([Facts.LEVELS[l].label,el('b',{},String(n))],()=>{R.levels=toggleIn(R.levels,l);if(R.preset!=='esencial')R.preset='personal';for(const f of facts)if(f.level===l)overrides().delete(f.id);saveR();renderPanel()},'chip lvc lv-'+l,{'aria-pressed':String(R.levels.includes(l))})}));
  out.push(el('div',{class:'card'},el('h3',{},'Qué te interesa'),el('p',{class:'hint'},'Filtra por sección y por nivel de verificación. Después puedes marcar o desmarcar cada dato.'),
    seg,el('div',{class:'flabel2'},'Secciones'),secChips,el('div',{class:'flabel2'},'Nivel de verificación'),lvChips));
  const lists=Object.entries(Facts.SECTIONS).map(([k,l])=>{const fs=facts.filter(f=>f.section===k);return fs.length?el('div',{},el('div',{class:'kicker'},l+' · '+fs.filter(picked).length+'/'+fs.length),factList(fs)):null}).filter(Boolean);
  out.push(el('details',{class:'card',open:chosen.length<=40},el('summary',{},'Datos del informe ('+chosen.length+')'),...(lists.length?lists:[el('p',{class:'empty'},'Todavía no hay datos.')])));
  const n=noteOf();
  const title=el('input',{id:'rTitle',type:'text',maxLength:90,placeholder:point.name,value:n.title||''});title.oninput=()=>setNote('title',title.value);
  const txt=el('textarea',{id:'rNotes',maxLength:1500,placeholder:'Visitas, dudas para el vendedor, reformas que piensas hacer…'});txt.value=n.text||'';txt.oninput=()=>setNote('text',txt.value);
  const opt=(k,label)=>{const i=el('input',{type:'checkbox',checked:!!R.options[k]});i.onchange=()=>{R.options[k]=i.checked;saveR()};return el('label',{class:'check'},i,label)};
  out.push(el('div',{class:'card'},el('h3',{},'Personaliza el documento'),
    el('label',{class:'field'},el('span',{},'Título'),title),el('label',{class:'field'},el('span',{},'Tus notas (se guardan solo en el dispositivo)'),txt),
    el('div',{class:'opts'},opt('conclusions','Conclusiones redactadas automáticamente'),opt('plan','Vista isométrica y plano de la parcela'),opt('warnings','Avisos y cruces entre fuentes'),opt('legend','Leyenda de niveles'),opt('sources','Lista de fuentes consultadas'))));
  const meta=reportData(facts,warnings);
  const pr=el('a',{class:'btn'+off,href:'/print'},'Imprimir');pr.onclick=()=>buildPrintable(meta);
  out.push(el('div',{class:'card'},el('h3',{},'Otras salidas'),el('div',{class:'actions'},pr,
    el('a',{class:'btn'+off,href:'/share?text='+encodeURIComponent(textReport(meta).slice(0,19000))},'Compartir como texto'))));
  return out;
}
function reportData(facts,warnings){
  if(!facts){const b=buildFacts();facts=b.facts;warnings=b.warnings}
  const chosen=facts.filter(picked),secs=[...new Set(chosen.map(f=>f.section))];
  const n=noteOf(),at=A.at||point;
  const rcF=chosen.find(f=>f.label==='Referencia catastral'&&/^[0-9A-Z]{14,20}$/.test(f.value));
  const ws=R.options.warnings?warnings.filter(w=>secs.includes(w.section)):[];
  const g=R.options.plan&&geom&&coord(geom.at)===A.key?{at:geom.at,rc:geom.rc,parcel:geom.parcel,parts:geom.parts.map(p=>({...p,target:p.rc===geom.rc}))}:null;
  return {title:(n.title||'').trim()||point.name,place:point.name,coords:'Lat '+at.lat.toFixed(6)+', lon '+at.lon.toFixed(6)+' (WGS 84)',rc:rcF?rcF.value:'',
    zone:zone?zone.muni+' ('+zone.provName+')':'',created:new Date(),count:chosen.length,notes:(n.text||'').trim(),facts:chosen,warnings:ws,
    conclusions:R.options.conclusions?Conclusiones.build(chosen,ws):null,geom:g,options:R.options,levels:Facts.LEVELS,sections:Facts.SECTIONS};
}
function fileName(o){
  const slug=String(o.title).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48)||'vivienda';
  const d=o.created,p=x=>String(x).padStart(2,'0');
  return 'VeriCasa-'+slug+'-'+d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'.pdf';
}
/* La app Android pide el PDF con evaluateJavascript al navegar a /pdf. Devuelve "nombre|base64". */
window.vcPdf=()=>{const o=reportData();if(!o.count)return '';return fileName(o)+'|'+PDF.base64(Informe.build(o))};
function textReport(o){
  const secs=Object.keys(Facts.SECTIONS).filter(s=>o.facts.some(f=>f.section===s));
  let t=Facts.textReport({title:o.title,place:o.place,coords:o.coords,created:o.created},secs,o.facts,o.warnings);
  if(o.conclusions)t=t.replace('\n\n','\n\nCONCLUSIONES\n'+o.conclusions.summary+'\n'+o.conclusions.items.map(i=>'· '+i.title+': '+i.text).join('\n')+'\n\n');
  if(o.notes)t+='\n\nMIS NOTAS\n'+o.notes;
  return t;
}
function buildPrintable(o){
  const doc=el('article',{class:'report'},el('h1',{},o.title),el('p',{class:'rmeta'},o.coords+(o.rc?' · RC '+o.rc:'')+' · '+Facts.stamp(o.created)));
  if(o.notes)doc.append(el('h2',{},'Mis notas'),el('p',{},o.notes));
  if(o.conclusions)doc.append(el('h2',{},'Conclusiones'),el('p',{},o.conclusions.summary),el('ul',{},...o.conclusions.items.map(i=>el('li',{},el('b',{},i.title+'. '),i.text))));
  if(o.warnings.length)doc.append(el('h2',{},'Avisos'),warningList(o.warnings));
  for(const [k,l] of Object.entries(Facts.SECTIONS)){
    const fs=o.facts.filter(f=>f.section===k);if(!fs.length)continue;
    doc.append(el('h2',{},l),el('table',{},el('tbody',{},...fs.map(f=>el('tr',{},el('td',{},lvTag(f.level)),el('td',{},el('b',{},f.label),el('div',{},f.value),f.note?el('div',{class:'rmeta'},f.note):null),el('td',{class:'rmeta'},f.source,f.verify?el('div',{},f.verify):null))))));
  }
  doc.append(el('p',{class:'disclaimer'},'Consulta orientativa generada por una app independiente. No es un certificado ni una tasación. Una capa o servicio sin resultado no certifica ausencia de riesgo.'));
  $('printable').replaceChildren(doc);
}

/* ───── Geometría y servicios sobre el mapa ───── */
const SVG='http://www.w3.org/2000/svg';
const POI_COLORS={salud:'#ff4f00',educacion:'#121211',compras:'#ffffff',transporte:'#4a4a46',servicios:'#9a968d',ocio:'#d9d6cf'};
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
  const osm=A.raw&&osmView(A.raw);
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

/* ───── Portada en 3D ─────
   Lo primero que se ve de una dirección es su finca en 3D: ortofoto en el suelo y edificios del Catastro
   extruidos por plantas. La ortofoto plana queda como segunda vista. */
let view='3d',stage3d=null,heroKey='',spinOn=!matchMedia('(prefers-reduced-motion: reduce)').matches;
function stage(){
  const is3d=view==='3d';
  $('stage').hidden=!is3d;$('map').hidden=is3d;
  $('vw3d').setAttribute('aria-pressed',String(is3d));$('vwmap').setAttribute('aria-pressed',String(!is3d));
  if(!is3d){if(stage3d)stage3d.spin(false);return}
  if(!stage3d)stage3d=View3D.create($('hero3d'),{interactive:false});
  const key=coord(point)+'|'+(geom?geom.rc+':'+geom.parts.length:'')+'|'+old;
  if(key!==heroKey){heroKey=key;stage3d.setScene(scene3d());stage3d.state.phi=36;stage3d.state.zoom=geom?1.35:1}
  stage3d.spin(spinOn);$('spin').setAttribute('aria-pressed',String(spinOn));
  const busy=A.started&&A.src.catastro&&A.src.catastro.status==='loading';
  const target=geom&&geom.parts.some(p=>p.rc===geom.rc);
  $('stage').classList.toggle('scanning',!!busy);
  $('stageTag').replaceChildren(...(target?[el('b',{},'FINCA SELECCIONADA'),el('span',{},'Ref. catastral '+geom.rc)]:
    busy?[el('b',{},'ESCANEANDO LA FINCA'),el('span',{},'Catastro · parcela y edificios')]:
    A.started?[el('b',{},'SIN EDIFICIOS DEL CATASTRO'),el('span',{},'Solo ortofoto en este punto')]:[el('b',{},'BUSCA UNA DIRECCIÓN'),el('span',{},'Verás la finca en 3D')]));
  $('stageNote').textContent=target?'Altura estimada: '+Solar.FLOOR+' m por planta (el Catastro no publica alturas). Ortofoto PNOA del IGN.':'Ortofoto PNOA del IGN.';
}
$('vw3d').onclick=()=>{view='3d';stage()};
$('vwmap').onclick=()=>{view='map';stage()};
$('spin').onclick=()=>{spinOn=!spinOn;stage()};
$('open3d').onclick=()=>open3d();
$('hero3d').onclick=()=>open3d();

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
  out.replaceChildren(el('div',{class:'scan-line'},'Trazando rayos de sol…'));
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
    out.replaceChildren(t,el('p',{class:'hint'},'∑ Cálculo de VeriCasa: horas de sol directo a media altura de cada fachada, con sombras de los edificios del entorno (≈130 m). No considera relieve, arbolado, aleros ni la altura real de las plantas. Se añade a Inmueble y al informe.'));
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
setLayers();render();
