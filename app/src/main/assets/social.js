'use strict';
/* Pulso social del barrio con datos abiertos, gratuitos y sin claves:
   - OpenStreetMap: lo que la gente mapea a pie de calle (comercio, hostelería, ocio, alojamiento, colegios…);
   - Wikipedia: lugares documentados cerca (patrimonio, hitos);
   - Wikimedia Commons: cuántas fotos geolocalizadas se han subido alrededor (interés visual y turístico).
   Mide actividad y uso del espacio, no calidad ni seguridad. Las zonas poco mapeadas salen por debajo de la realidad. */
const Social=(()=>{
  const SIGNALS=[
    ['comercio','Comercio',400,t=>!!t.shop],
    ['hosteleria','Restaurantes y cafés',400,t=>/^(restaurant|cafe|fast_food|ice_cream)$/.test(t.amenity||'')],
    ['nocturno','Bares y ocio nocturno',250,t=>/^(bar|pub|nightclub|biergarten)$/.test(t.amenity||'')],
    ['turismo','Alojamiento turístico',500,t=>/^(hotel|hostel|guest_house|apartment|motel)$/.test(t.tourism||'')],
    ['cultura','Cultura',1000,t=>/^(library|theatre|cinema|arts_centre|community_centre)$/.test(t.amenity||'')||/^(museum|gallery|attraction)$/.test(t.tourism||'')],
    ['familias','Colegios y parques infantiles',800,t=>/^(school|kindergarten)$/.test(t.amenity||'')||t.leisure==='playground'],
    ['verde','Parques y deporte',600,t=>/^(park|garden|sports_centre|pitch)$/.test(t.leisure||'')]];
  // Cortes para nivel 0 (bajo) … 3 (muy alto). Orientativos, calibrados con barrios urbanos españoles en OSM.
  const CUTS={comercio:[5,25,80],hosteleria:[3,15,50],nocturno:[1,5,15],turismo:[1,4,15],cultura:[1,4,12],familias:[2,5,10],verde:[1,3,8],
    fotos:[20,100,400],articulos:[2,8,25]};
  const LEVEL=['Bajo','Medio','Alto','Muy alto'];
  const pl=(n,one,many)=>n+' '+(n===1?one:many);
  const level=(k,n)=>CUTS[k].filter(c=>n>=c).length;
  const dist=(a,b)=>{const R=6371008.8,r=Math.PI/180,dl=(b.lat-a.lat)*r,dn=(b.lon-a.lon)*r;
    const h=Math.sin(dl/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(h))};
  // Recuento por señal a partir de la respuesta de Overpass (elementos con tags y centro).
  function osmCounts(json,at){
    if(!json||!Array.isArray(json.elements))return null;
    const out={},seen=new Set();
    for(const [k,,r] of SIGNALS)out[k]={n:0,r};
    for(const e of json.elements){
      const id=e.type+'/'+e.id;if(seen.has(id))continue;seen.add(id);
      const lat=e.lat!=null?e.lat:e.center&&e.center.lat,lon=e.lon!=null?e.lon:e.center&&e.center.lon,t=e.tags||{};
      if(!Number.isFinite(lat)||!Number.isFinite(lon))continue;
      const d=dist(at,{lat,lon});
      for(const [k,,r,test] of SIGNALS)if(d<=r&&test(t))out[k].n++;
    }
    return out;
  }
  // Geosearch de MediaWiki: {query:{geosearch:[{title,dist}]}}. Devuelve null si la respuesta no es válida.
  function geosearch(json){
    const g=json&&json.query&&json.query.geosearch;
    return Array.isArray(g)?g.filter(x=>x&&Number.isFinite(x.dist)).sort((a,b)=>a.dist-b.dist):null;
  }
  // Indicadores legibles. c: recuentos OSM (o null); wp y commons: listas de geosearch (o null).
  function read(c,wp,commons){
    const items=[];
    if(c){
      const life=level('comercio',c.comercio.n)+level('hosteleria',c.hosteleria.n);
      items.push({key:'vida',label:'Vida de calle',level:Math.round(life/2),source:'osm',
        text:pl(c.comercio.n,'comercio','comercios')+' y '+pl(c.hosteleria.n,'restaurante o café','restaurantes o cafés')+' a 400 m'});
      items.push({key:'nocturno',label:'Ocio nocturno',level:level('nocturno',c.nocturno.n),source:'osm',
        text:pl(c.nocturno.n,'bar, pub o discoteca','bares, pubs o discotecas')+' a 250 m'});
      items.push({key:'familias',label:'Ambiente familiar',level:level('familias',c.familias.n),source:'osm',
        text:pl(c.familias.n,'colegio, escuela infantil o parque infantil','colegios, escuelas infantiles o parques infantiles')+' a 800 m'});
      items.push({key:'verde',label:'Verde y deporte',level:level('verde',c.verde.n),source:'osm',
        text:pl(c.verde.n,'parque, jardín o instalación deportiva','parques, jardines o instalaciones deportivas')+' a 600 m'});
      items.push({key:'cultura',label:'Cultura',level:level('cultura',c.cultura.n),source:'osm',
        text:pl(c.cultura.n,'equipamiento cultural (biblioteca, teatro, cine, museo…)','equipamientos culturales (bibliotecas, teatros, cines, museos…)')+' a 1 km'});
    }
    const photos=commons?commons.filter(x=>x.dist<=500).length:null,arts=wp?wp.filter(x=>x.dist<=1000):null;
    if(c||commons){
      const t=Math.max(c?level('turismo',c.turismo.n):0,photos!=null?level('fotos',photos):0);
      items.push({key:'turismo',label:'Presión turística',level:t,source:c&&commons?'osm+commons':c?'osm':'commons',
        text:[c&&pl(c.turismo.n,'alojamiento turístico','alojamientos turísticos')+' a 500 m',photos!=null&&(photos>=500?'más de 500':photos)+' fotos en Wikimedia Commons a 500 m'].filter(Boolean).join(' · ')});
    }
    if(arts)items.push({key:'interes',label:'Interés documentado',level:level('articulos',arts.length),source:'wikipedia',
      text:arts.length+(arts.length===1?' lugar con artículo':' lugares con artículo')+' en Wikipedia a 1 km',names:arts.slice(0,3).map(x=>x.title)});
    return {items,profile:profile(items)};
  }
  // Perfil en una frase a partir de los indicadores; solo combina lo medido.
  function profile(items){
    if(!items.length)return '';
    const L=k=>{const i=items.find(x=>x.key===k);return i?i.level:null};
    const parts=[];
    const vida=L('vida'),noche=L('nocturno'),tur=L('turismo'),fam=L('familias'),verde=L('verde');
    if(vida!=null)parts.push(vida>=2?'barrio con mucha vida de calle':vida===1?'actividad comercial moderada':'zona tranquila, con poco comercio a pie de calle');
    if(noche!=null&&noche>=2)parts.push('ocio nocturno cercano');
    if(tur!=null&&tur>=2)parts.push('presión turística apreciable');
    if(fam!=null&&fam>=2)parts.push('entorno con colegios y parques infantiles');
    if(verde!=null&&verde>=2)parts.push('buena oferta de parques y deporte');
    const s=parts.join(', ');
    return s?s.charAt(0).toUpperCase()+s.slice(1)+'.':'';
  }
  return {SIGNALS,CUTS,LEVEL,level,osmCounts,geosearch,read,profile};
})();
if(typeof module!=='undefined')module.exports=Social;
