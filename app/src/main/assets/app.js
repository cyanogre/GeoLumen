'use strict';
const $=id=>document.getElementById(id);
const water=t=>['T'+t,'agua:Zi_laminas_q'+t,'Extensión fluvial para un periodo de retorno de '+t+' años. El color no indica la profundidad del agua.'];
const layers=[water(10),water(50),water(100),water(500),
  ['ZFP','agua:ZI_Laminas_ZFP','Zona de flujo preferente. Se muestra separada de las extensiones por periodo de retorno.'],
  ['Costa','costas:zim_laminas_q500','Inundación de origen marino para un periodo de retorno de 500 años.'],
  ['Ruido Ln',['aglomeracion','carretera','ferrocarril','aeropuerto'].map(k=>'evaluacionambiental:mer_'+k+'_ln').join(','),'Mapas de ruido nocturno de aglomeraciones, carreteras, ferrocarril y aeropuertos. La cobertura es parcial.'],
  ['Sismicidad',{host:'www.ign.es/wms-inspire/geofisica',name:'HazardArea2015.Int475'},'Intensidad sísmica esperada (EMS-98) para un periodo de retorno de 475 años, mapa de peligrosidad 2015 del IGN. Es peligrosidad regional: no describe el suelo concreto ni la respuesta del edificio.'],
  ['Terremotos',{host:'www.ign.es/wms-inspire/geofisica',name:'NZ.ObservedEvent'},'Epicentros del catálogo sísmico del IGN. La ausencia de puntos no implica ausencia de peligrosidad.'],
  ['Catastro',{host:'ovc.catastro.meh.es/cartografia/INSPIRE/spadgcwms.aspx',name:'CP.CadastralParcel'},'Parcelario de la Dirección General del Catastro como imagen. No cubre País Vasco ni Navarra, que tienen catastro foral.'],
  ['Sin capa','','Solo se muestra la ortofoto. Alterna entre el vuelo histórico y la imagen actual.']];
const storageKey='vericasa.saved.1';
let saved=[];
try{saved=(JSON.parse(localStorage.getItem(storageKey))||[]).filter(s=>Geo.valid(s.lat,s.lon))}catch{}
let point={name:'València',lat:39.4699,lon:-.3763},origin=point,span=2300,active=2,old=false,revision=0,searchId=0;
function button(label,fn){
  const b=document.createElement('button');b.textContent=label;b.onclick=fn;return b;
}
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
  $('kind').textContent=point.rc?'Referencia de CartoCiudad':'Explorar el entorno';
  $('name').textContent=point.name;
  $('detail').textContent=(point.rc?point.rc+' · ':'')+coord(point);
  $('now').setAttribute('aria-pressed',!old);
  $('past').setAttribute('aria-pressed',old);
  $('credits').textContent='© IGN · '+(old?'Vuelo americano':'PNOA')+(layer?' / MITECO':'');
  $('info').textContent=desc+(old&&layer?' La capa temática no corresponde a 1956.':'');
  $('opacity').disabled=!layer;
  Array.from($('layers').children).forEach((b,i)=>b.setAttribute('aria-pressed',i===active));
  badge();
  if(cat.key!==coord(point))resetCatastro();
  drawOverlay();renderSheet();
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
  queryCatastro();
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
$('home').onclick=()=>{point=origin;render();if(geom&&coord(geom.at)===coord(point))useGeometry()};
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
  for(const text of paragraphs){const p=document.createElement('p');p.textContent=text;$('body').append(p)}
  if(!$('modal').open)$('modal').showModal();
}
$('close').onclick=()=>$('modal').close();
$('help').onclick=()=>dialog('Cómo leer el mapa',[
  'Toca un punto para centrarlo o arrastra el mapa. El marcador indica la posición de consulta, no los límites de la finca. Centrar vuelve al último lugar buscado.',
  'T10, T50, T100 y T500 representan periodos de retorno. T100 equivale a una probabilidad anual del 1 % bajo las hipótesis del estudio. No significa que ocurra una vez cada siglo.',
  'La ZFP es una delimitación diferente. Cambia de capa para verla por separado. Los mapas no determinan por sí solos el riesgo de un edificio.',
  'El fondo histórico cambia la fotografía, no la fecha de las capas temáticas.',
  'Sismicidad muestra la intensidad esperada a 475 años a escala regional. No evalúa el suelo concreto ni la estructura. Una zona sin color en cualquier capa puede ser falta de cobertura.',
  'En la ficha puedes ocultar el límite de parcela (amarillo discontinuo) y la huella edificada (naranja la de la parcela, blanco el entorno).']);
$('privacy').onclick=()=>dialog('Fuentes y privacidad',[
  'VeriCasa 0.2.0 · App independiente de consulta cartográfica en España.',
  'Las búsquedas de texto se envían a CartoCiudad (IGN). La referencia catastral se muestra si el candidato la incluye. Comprueba que coincida con la finca.',
  'Las vistas solicitan imágenes del encuadre al IGN / CNIG (PNOA, vuelo americano serie B, peligrosidad sísmica 2015 y catálogo de terremotos), al MITECO (SNCZI y mapas estratégicos de ruido) y al Catastro (parcelario).',
  'La ficha envía a la Dirección General del Catastro las coordenadas del punto o su referencia, y descarga la parcela y las partes de edificio del entorno (INSPIRE). No consulta titulares ni datos protegidos. País Vasco y Navarra tienen catastro foral y no aparecen.',
  'La vista 3D y el sol por fachada se calculan en el dispositivo con el número de plantas del Catastro (3 m por planta estimados). No sustituyen un estudio de soleamiento ni un certificado.',
  'Solo los puntos que guardas se mantienen en el almacenamiento local de la app. Puedes eliminarlos desde Guardados. Sin cuenta, GPS ni analítica propia.']);
function persist(next){
  try{localStorage.setItem(storageKey,JSON.stringify(next));saved=next;badge()}
  catch{$('status').textContent='No se pudo guardar en el dispositivo.'}
}
$('save').onclick=()=>persist(saved.some(same)?saved.filter(p=>!same(p)):[point,...saved]);
function showSaved(){
  dialog('Guardados',saved.length?[]:['Pulsa Guardar junto al nombre de un lugar para consultarlo después.']);
  saved.forEach(p=>{
    const row=document.createElement('div');row.className='savedrow';
    row.append(button(p.name+' · '+coord(p),()=>choose(p)),button('Quitar',()=>{persist(saved.filter(i=>i!==p));showSaved()}));
    $('body').append(row);
  });
}
$('saved').onclick=showSaved;

/* ───── Ficha catastral ─────
   cat: datos ligados al punto actual (key). Se reinicia al cambiar de punto, así ninguna referencia anterior
   se asocia al punto nuevo. geom: geometrías de la última consulta, ancladas a su propia posición geográfica. */
let cat={key:''},geom=null,catSeq=0;
const show={parcel:true,buildings:true};
function resetCatastro(){
  catSeq++;
  cat={key:coord(point),rc:point.rc?String(point.rc).toUpperCase():'',source:point.rc?'CartoCiudad (dirección buscada)':'',status:'idle'};
}
async function getJson(url){const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error(r.status);return r.json()}
async function getText(url){const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error(r.status);return r.text()}
async function queryCatastro(){
  const id=++catSeq,at=point,c=cat;
  c.status='loading';c.error='';c.at=new Date();renderSheet();
  const stale=()=>id!==catSeq||c!==cat;
  try{
    if(!c.rc){
      const r=Catastro.parseRc(await getJson('/catastro/rc?lat='+at.lat.toFixed(6)+'&lon='+at.lon.toFixed(6)));
      if(stale())return;
      if(!r.ok){
        c.status=r.none?'none':'error';
        c.error=r.none?'El Catastro no tiene referencia en estas coordenadas (vía pública, zona sin parcela o fuera de su ámbito).':r.error;
        const f=Catastro.foral(at.lat,at.lon);
        if(f)c.error+=' Este punto puede estar en '+f+': su catastro es foral y la Dirección General del Catastro no lo publica.';
        geom=null;drawOverlay();renderSheet();return;
      }
      c.rc=r.rc;c.source='Catastro · consulta por coordenadas';c.address=r.address;
    }
    const rc14=c.rc.slice(0,14);
    if(!Catastro.validRc(rc14)){c.status='error';c.error='Referencia catastral con formato no válido.';renderSheet();return}
    const [parcelXml,buXml]=await Promise.all([getText('/catastro/parcel?rc='+rc14),
      getText('/catastro/buildings?lat='+at.lat.toFixed(6)+'&lon='+at.lon.toFixed(6)+'&r=130').catch(()=>'')]);
    if(stale())return;
    const parcels=Catastro.parseParcels(parcelXml),parts=Catastro.parseBuildings(buXml);
    if(!parcels.length&&!parts.length){c.status='error';c.error='El Catastro no devolvió la geometría de '+rc14+'.';geom=null}
    else{
      geom={at,rc:rc14,parcel:parcels[0]||null,parts,buildingsOk:!!buXml};
      c.status='ok';c.parcel=parcels[0]||null;
      c.parts=parts.filter(p=>p.rc===rc14);
      const to=Geo.local(at.lat,at.lon);
      c.inside=c.parcel?c.parcel.polygons.some(poly=>Geo.inPolygon([0,0],poly.map(r=>r.map(to)))):null;
    }
  }catch(e){
    if(stale())return;
    c.status='error';c.error='El Catastro no responde ahora. El resto del mapa sigue disponible.';
  }
  drawOverlay();renderSheet();
}
function useGeometry(){drawOverlay();renderSheet()}
function row(dl,k,v){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;dl.append(dt,dd)}
function link(text,href){const a=document.createElement('a');a.href=href;a.textContent=text;a.rel='noopener';return a}
function renderSheet(){
  const box=$('sheetBody');if(!box)return;
  box.replaceChildren();
  const dl=document.createElement('dl'),c=cat;
  row(dl,'Ubicación',c.address||point.name);
  row(dl,'Coordenadas','φ '+point.lat.toFixed(6)+', λ '+point.lon.toFixed(6)+' · WGS 84 (EPSG:4326)');
  row(dl,'Referencia catastral',c.rc||(c.status==='loading'?'Consultando…':'Sin referencia asociada'));
  if(c.rc)row(dl,'Procedencia de la referencia',c.source);
  if(c.parcel){
    row(dl,'Superficie gráfica de parcela',c.parcel.area?c.parcel.area.toLocaleString('es-ES')+' m²':'No informada');
    const holes=c.parcel.polygons.reduce((n,p)=>n+p.length-1,0);
    if(holes)row(dl,'Huecos en la parcela',holes+(holes>1?' recintos excluidos':' recinto excluido'));
  }
  if(c.parts&&c.parts.length){
    const fl=c.parts.map(p=>p.floors).filter(v=>v!=null);
    row(dl,'Partes edificadas',c.parts.length+' · hasta '+(fl.length?Math.max(...fl):'?')+' plantas sobre rasante');
  }
  if(c.at)row(dl,'Fecha de consulta',c.at.toLocaleString('es-ES'));
  box.append(dl);
  const note=t=>{const p=document.createElement('p');p.className='hint';p.textContent=t;box.append(p);return p};
  if(c.status==='loading')note('Consultando la Dirección General del Catastro…');
  if(c.error)note(c.error);
  if(c.inside===false)note('El punto consultado queda fuera de la parcela de esta referencia. Puede ser la puerta de la calle: comprueba que es la finca que buscas.');
  if(geom&&coord(geom.at)!==coord(point))note('La geometría dibujada corresponde a la consulta en '+coord(geom.at)+', no al punto actual.');
  const actions=document.createElement('div');actions.className='actions';
  if(c.status!=='loading')actions.append(button(c.status==='idle'&&!c.rc?'Consultar Catastro en este punto':'Volver a consultar',()=>{if(cat.source.startsWith('Catastro'))cat.rc='';queryCatastro()}));
  actions.append(button('Ver en 3D',open3d));
  box.append(actions);
  const tg=document.createElement('div');tg.className='toggles';
  for(const [k,label] of [['parcel','Límite de parcela'],['buildings','Huella edificada']]){
    const l=document.createElement('label'),i=document.createElement('input');
    i.type='checkbox';i.checked=show[k];i.onchange=()=>{show[k]=i.checked;drawOverlay()};
    l.append(i,' '+label);tg.append(l);
  }
  box.append(tg);
  const legend=document.createElement('p');legend.className='legend';
  legend.innerHTML='<span class="sw pt"></span>Punto consultado <span class="sw pc"></span>Parcela <span class="sw bu"></span>Edificación de la parcela <span class="sw ot"></span>Otras edificaciones';
  box.append(legend);
  const more=document.createElement('p');more.className='hint';
  more.append('Radón: el CSN publica su mapa de potencial sin servicio abierto. ',link('Abrir mapa oficial del CSN','https://www.csn.es/mapa-del-potencial-de-radon-en-espana'),'. Sismicidad e inundación: usa las capas del mapa.');
  box.append(more);
  note('Geometría y plantas: © Dirección General del Catastro (INSPIRE). Precisión nominal de la escala de captura. La app no consulta titulares ni datos protegidos.');
}
const SVG='http://www.w3.org/2000/svg';
function drawOverlay(){
  const svg=$('vector');svg.replaceChildren();
  if(!geom)return;
  const [cx,cy]=Geo.project(point.lat,point.lon),w=span/2,h=w*5/6;
  svg.setAttribute('viewBox',[-w,-h,2*w,2*h].join(' '));
  const d=poly=>poly.map(r=>r.map(([lon,lat],i)=>{const [x,y]=Geo.project(lat,lon);return (i?'L':'M')+(x-cx).toFixed(2)+' '+(cy-y).toFixed(2)}).join('')+'Z').join('');
  const add=(cls,dd)=>{const p=document.createElementNS(SVG,'path');p.setAttribute('class',cls);p.setAttribute('d',dd);p.setAttribute('fill-rule','evenodd');p.setAttribute('vector-effect','non-scaling-stroke');svg.append(p)};
  if(show.buildings&&span<=2400)for(const b of geom.parts)add(b.rc===geom.rc?'bu':'ot',b.polygons.map(d).join(''));
  if(show.parcel&&geom.parcel)add('pc',geom.parcel.polygons.map(d).join(''));
  const [qx,qy]=Geo.project(geom.at.lat,geom.at.lon);
  if(coord(geom.at)!==coord(point)){const c=document.createElementNS(SVG,'circle');c.setAttribute('cx',qx-cx);c.setAttribute('cy',cy-qy);c.setAttribute('r',span/90);c.setAttribute('class','qp');svg.append(c)}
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
  $('v3note').textContent=!geom?'Sin geometría catastral: solo se muestra la ortofoto. Consulta el Catastro desde la ficha.':
    (geom.buildingsOk?'':'No se pudieron cargar los edificios del entorno. ')+'Altura estimada: '+Solar.FLOOR+' m por planta sobre rasante (el Catastro no publica alturas). Suelo plano, sin relieve ni arbolado.';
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
  if(!v3||!v3.scene.parts.some(p=>p.target)){out.textContent='Hace falta la edificación de la parcela. Consulta el Catastro desde la ficha.';return}
  out.textContent='Calculando…';
  setTimeout(()=>{
    const at=v3.scene.at,y=sunDate().getFullYear();
    const days=[new Date(y,11,21),new Date(y,2,20),new Date(y,5,21),new Date(sunDate().getFullYear(),sunDate().getMonth(),sunDate().getDate())];
    const list=Solar.summary(Solar.facades(v3.scene.parts,days,at.lat,at.lon,10));
    if(!list.length){out.textContent='No se encontraron fachadas libres: todas las caras están en contacto con otras construcciones.';return}
    const t=document.createElement('table'),h=t.createTHead().insertRow();
    for(const x of ['Fachada','Longitud','21 dic','20 mar','21 jun','Día elegido'])h.insertCell().textContent=x;
    const b=t.createTBody();
    for(const g of list){const r=b.insertRow();r.insertCell().textContent=g.orientation;r.insertCell().textContent=Math.round(g.length)+' m';
      g.hours.forEach(v=>r.insertCell().textContent=v.toFixed(1)+' h')}
    out.replaceChildren(t);
    const p=document.createElement('p');p.className='hint';
    p.textContent='Horas de sol directo a media altura de cada fachada, con sombras de los edificios del entorno (radio aproximado de 130 m). No considera relieve, arbolado, aleros ni la altura real de las plantas.';
    out.append(p);
  },30);
}
window.vcBack=()=>{
  if($('v3')&&$('v3').open){$('v3').close();return true}
  if($('modal').open){$('modal').close();return true}
  if($('results').children.length){searchId++;$('results').replaceChildren();return true}
  return false;
};
render();
