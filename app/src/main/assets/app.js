'use strict';
const $=id=>document.getElementById(id);
const water=t=>['T'+t,'agua:Zi_laminas_q'+t,'Extensión fluvial para un periodo de retorno de '+t+' años. El color no indica la profundidad del agua.'];
const layers=[water(10),water(50),water(100),water(500),
  ['ZFP','agua:ZI_Laminas_ZFP','Zona de flujo preferente. Se muestra separada de las extensiones por periodo de retorno.'],
  ['Costa','costas:zim_laminas_q500','Inundación de origen marino para un periodo de retorno de 500 años.'],
  ['Ruido Ln',['aglomeracion','carretera','ferrocarril','aeropuerto'].map(k=>'evaluacionambiental:mer_'+k+'_ln').join(','),'Mapas de ruido nocturno de aglomeraciones, carreteras, ferrocarril y aeropuertos. La cobertura es parcial.'],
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
  origin=point=p;span=900;if($('modal').open)$('modal').close();render();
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
  for(const text of paragraphs){const p=document.createElement('p');p.textContent=text;$('body').append(p)}
  if(!$('modal').open)$('modal').showModal();
}
$('close').onclick=()=>$('modal').close();
$('help').onclick=()=>dialog('Cómo leer el mapa',[
  'Toca un punto para centrarlo o arrastra el mapa. El marcador indica la posición de consulta, no los límites de la finca. Centrar vuelve al último lugar buscado.',
  'T10, T50, T100 y T500 representan periodos de retorno. T100 equivale a una probabilidad anual del 1 % bajo las hipótesis del estudio. No significa que ocurra una vez cada siglo.',
  'La ZFP es una delimitación diferente. Cambia de capa para verla por separado. Los mapas no determinan por sí solos el riesgo de un edificio.',
  'El fondo histórico cambia la fotografía, no la fecha de las capas temáticas.']);
$('privacy').onclick=()=>dialog('Fuentes y privacidad',[
  'VeriCasa 0.1.0 · App independiente de consulta cartográfica en España.',
  'Las búsquedas de texto se envían a CartoCiudad (IGN). La referencia catastral se muestra si el candidato la incluye. Comprueba que coincida con la finca.',
  'Las vistas solicitan imágenes del encuadre al IGN / CNIG (PNOA y vuelo americano serie B) y al MITECO (SNCZI y mapas estratégicos de ruido).',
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
render();
