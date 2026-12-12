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
      items.push({key:'familias',label:'Colegios y parques infantiles',level:level('familias',c.familias.n),source:'osm',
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
  /* ───── Quién vive aquí: Atlas de Distribución de Renta de los Hogares (INE) ─────
     Estadística oficial (experimental) a partir de datos tributarios, por sección censal (unos 1.000–2.500 vecinos).
     Los indicadores se reconocen por su texto, no por su posición: el servicio cambia el número de campos por año.
     Un dato oculto por secreto estadístico queda como null; nunca se rellena. */
  const INE_KEYS=[
    ['rentaPersona',/^renta neta media por persona/i],['rentaHogar',/^renta neta media por hogar/i],
    ['bajo7500',/por debajo de 7\.?500/i],['menores',/menor de 18/i],['mayores',/65 y m[aá]s/i],['gini',/gini/i],
    ['salario',/fuente de ingreso: salario/i],['pensiones',/fuente de ingreso: pensiones/i],['desempleo',/prestaciones por desempleo/i]];
  const ineNum=v=>{if(v==null)return null;const t=String(v).trim();if(!t||/^null$/i.test(t))return null;
    const n=Number(t.includes(',')?t.replace(/\./g,'').replace(',','.'):t);return Number.isFinite(n)?n:null};
  function ineLayer(a){
    const out={periodo:String(a.periodo||''),code:String(a.CUSEC||a.CUMUN||a.codigo||''),muni:String(a.NMUN||''),ind:{}};
    for(let i=1;i<=40;i++){
      const label=a['indicador'+i];if(label==null)continue;
      const hit=INE_KEYS.find(([,re])=>re.test(String(label).trim()));
      if(hit&&!(hit[0] in out.ind))out.ind[hit[0]]=ineNum(a['dato'+i]);
    }
    return out;
  }
  function parseIne(json){
    if(!json||!Array.isArray(json.results))return null;
    const by=n=>{const r=json.results.find(x=>x&&x.layerName===n&&x.attributes);return r?ineLayer(r.attributes):null};
    const seccion=by('ADRH_secciones_t'),municipio=by('ADRH_municipios_t'),previo=by('ADRH_secciones_t-2');
    if(!seccion&&!municipio)return {ok:true,empty:true};
    if(seccion&&!seccion.muni&&municipio)seccion.muni=municipio.muni;
    return {ok:true,seccion,municipio,previo};
  }
  const eur=n=>Math.round(n).toLocaleString('es-ES')+' €';
  const pct=n=>n.toLocaleString('es-ES',{maximumFractionDigits:1})+' %';
  const diff=(a,b)=>b?Math.round((a/b-1)*100):null;
  /* Lectura para personas: cada dato con su comparación con el municipio. Devuelve filas para el panel
     (key, label, value, sec, mun para las barras) y etiquetas de perfil. */
  function census(ine){
    if(!ine||!ine.ok||ine.empty)return null;
    const s=ine.seccion,m=ine.municipio,p=ine.previo,S=s?s.ind:{},M=m?m.ind:{};
    const base=s||m,scope=s?'tu sección censal':'el municipio',town=(m&&m.muni)||(s&&s.muni)||'el municipio';
    const rows=[],tags=[];
    const vs=(a,b,f)=>a!=null&&b!=null&&s?' · '+town+': '+f(b):'';
    if(S.rentaPersona!=null||M.rentaPersona!=null){
      const v=s?S.rentaPersona:M.rentaPersona,d=s&&M.rentaPersona?diff(S.rentaPersona,M.rentaPersona):null;
      if(v!=null){
        rows.push({key:'renta',label:'Renta neta media por persona',value:eur(v)+(d!=null?' ('+(d>0?'+':'')+d+' % frente a '+town+')':''),sec:v,mun:s?M.rentaPersona:null,unit:'€'});
        if(d!=null&&d>=15)tags.push({key:'renta_alta',text:'renta por encima de la media de '+town});
        else if(d!=null&&d<=-15)tags.push({key:'renta_baja',text:'renta por debajo de la media de '+town});
      }
    }
    const hog=s?S.rentaHogar:M.rentaHogar;
    if(hog!=null)rows.push({key:'hogar',label:'Renta neta media por hogar',value:eur(hog)+vs(S.rentaHogar,M.rentaHogar,eur),sec:hog,mun:s?M.rentaHogar:null,unit:'€'});
    // Solo si es la misma sección: el INE renumera secciones entre años y comparar dos zonas distintas engañaría.
    if(s&&p&&p.code===s.code&&S.rentaPersona!=null&&p.ind.rentaPersona!=null&&p.periodo&&s.periodo&&p.periodo!==s.periodo){
      const d=diff(S.rentaPersona,p.ind.rentaPersona);
      rows.push({key:'evolucion',label:'Evolución de la renta',value:(d>0?'+':'')+d+' % entre '+p.periodo+' y '+s.periodo+' (en euros corrientes, sin descontar la inflación)'});
      if(d>=12)tags.push({key:'al_alza',text:'rentas al alza'});
    }
    const kid=s?S.menores:M.menores,old=s?S.mayores:M.mayores;
    if(kid!=null)rows.push({key:'menores',label:'Menores de 18 años',value:pct(kid)+vs(S.menores,M.menores,pct),sec:kid,mun:s?M.menores:null,unit:'%'});
    if(old!=null)rows.push({key:'mayores',label:'Mayores de 65 años',value:pct(old)+vs(S.mayores,M.mayores,pct),sec:old,mun:s?M.mayores:null,unit:'%'});
    if(kid!=null&&kid>=20)tags.push({key:'familias',text:'muchas familias con hijos'});
    if(old!=null&&old>=25)tags.push({key:'mayor',text:'población envejecida'});
    else if(old!=null&&kid!=null&&old<14&&kid>=18)tags.push({key:'joven',text:'población joven'});
    const inc=[['salario','salarios'],['pensiones','pensiones'],['desempleo','paro']].filter(([k])=>(s?S:M)[k]!=null);
    if(inc.length)rows.push({key:'ingresos',label:'De dónde vienen los ingresos',value:inc.map(([k,t])=>pct((s?S:M)[k])+' '+t).join(' · ')});
    const pen=(s?S:M).pensiones;if(pen!=null&&pen>=30)tags.push({key:'pensionistas',text:'peso alto de las pensiones'});
    const low=s?S.bajo7500:M.bajo7500;
    if(low!=null)rows.push({key:'bajo7500',label:'Vecinos con ingresos bajos',value:pct(low)+' por debajo de 7.500 € al año por unidad de consumo'+vs(S.bajo7500,M.bajo7500,pct)});
    const g=s?S.gini:M.gini;
    if(g!=null)rows.push({key:'gini',label:'Desigualdad (índice de Gini)',value:g.toLocaleString('es-ES',{maximumFractionDigits:1})+vs(S.gini,M.gini,x=>x.toLocaleString('es-ES',{maximumFractionDigits:1}))+' (0 = todos igual, 100 = máxima desigualdad)'});
    const hidden=s&&Object.values(S).some(v=>v==null);
    return {rows,tags,scope,town,periodo:base.periodo,code:s?s.code:'',section:!!s,hidden};
  }
  /* Censo de población anual del INE por sección censal (servicio censo_de_poblacion): personas, extranjeros,
     nacidos fuera, índice de envejecimiento y tasa de dependencia. La superficie (Shape_Area, ETRS89 UTM en
     metros) permite la densidad. Capas: secciones_t, municipios_t y secciones_t-2 para ver la evolución. */
  function censoLayer(a){
    const area=ineNum(a.Shape_Area);
    return {code:String(a.CUSEC||a.CUMUN||''),muni:String(a.NMUN||''),cumun:String(a.CUMUN||''),periodo:String(a.periodo||''),
      personas:ineNum(a.n_personas),ext:ineNum(a.porc_ext),nacExt:ineNum(a.porc_nac_ext),env:ineNum(a.ind_envejecimiento),dep:ineNum(a.tasa_dependencia),
      km2:area&&area>1000?area/1e6:null};
  }
  function parseCenso(json){
    if(!json||!Array.isArray(json.results))return null;
    const by=n=>{const r=json.results.find(x=>x&&x.layerName===n&&x.attributes);return r?censoLayer(r.attributes):null};
    const seccion=by('censo_secciones_t'),municipio=by('censo_municipios_t'),previo=by('censo_secciones_t-2');
    if(!seccion&&!municipio)return {ok:true,empty:true};
    return {ok:true,seccion,municipio,previo};
  }
  const num=(n,d=0)=>n.toLocaleString('es-ES',{maximumFractionDigits:d});
  /* Viviendas de uso turístico del registro abierto de la Generalitat Valenciana (datastore CKAN). Solo se cuentan
     referencias y plazas: el registro abierto no identifica a los titulares y aquí no se guardan direcciones. */
  function parseVut(json){
    const res=json&&json.result;if(!res||!Array.isArray(res.records))return null;
    const recs=res.records.filter(r=>r&&r.ref_catastral);
    const plazas=recs.reduce((t,r)=>t+(Number(r.plazas_totales)||0),0);
    const units=new Set(recs.map(r=>String(r.ref_catastral).toUpperCase()));
    return {total:typeof res.total==='number'?res.total:recs.length,units:units.size,plazas,latest:recs.map(r=>r.fecha_alta).filter(Boolean)};
  }
  /* Lectura del censo y del turismo, con las mismas filas que census(): key, label, value, sec y mun. */
  function people(c,vut){
    if(!c||!c.ok||c.empty)return null;
    const s=c.seccion,m=c.municipio,p=c.previo,town=(m&&m.muni)||(s&&s.muni)||'el municipio',rows=[],tags=[];
    const base=s||m;
    if(base.personas!=null){
      let v=num(base.personas)+(s?' vecinos en tu sección censal':' habitantes');
      if(s&&p&&p.code===s.code&&p.personas&&p.periodo!==s.periodo){
        const d=Math.round((s.personas/p.personas-1)*100);v+=' · '+(d>0?'+':'')+d+' % desde '+p.periodo;
        if(d>=8)tags.push({key:'crece',text:'población creciendo'});else if(d<=-5)tags.push({key:'decrece',text:'población menguando'});
      }
      rows.push({key:'personas',label:'Población',value:v});
    }
    const dens=x=>x&&x.personas!=null&&x.km2?x.personas/x.km2:null,ds=s?dens(s):null,dm=dens(m);
    if(ds!=null||dm!=null){
      const v=ds!=null?ds:dm;
      rows.push({key:'densidad',label:'Densidad',value:num(Math.round(v/100)*100)+' hab./km²'+(ds!=null&&dm!=null?' · '+town+': '+num(Math.round(dm/100)*100):''),sec:v,mun:ds!=null?dm:null,unit:'hab./km²'});
      if(v>=20000)tags.push({key:'densa',text:'zona muy densa'});
    }
    const pick=k=>s&&s[k]!=null?s[k]:m?m[k]:null,cmp=(k,f)=>s&&s[k]!=null&&m&&m[k]!=null?' · '+town+': '+f(m[k]):'';
    const ext=pick('ext');
    if(ext!=null){
      rows.push({key:'extranjeros',label:'Vecinos de nacionalidad extranjera',value:pct(ext)+cmp('ext',pct),sec:ext,mun:s&&m?m.ext:null,unit:'%'});
      if(s&&m&&m.ext!=null&&(ext>=m.ext+10||ext>=30))tags.push({key:'internacional',text:'barrio muy internacional'});
    }
    const nac=pick('nacExt');if(nac!=null)rows.push({key:'nacext',label:'Nacidos en el extranjero',value:pct(nac)+cmp('nacExt',pct),sec:nac,mun:s&&m?m.nacExt:null,unit:'%'});
    const env=pick('env');if(env!=null)rows.push({key:'envejecimiento',label:'Índice de envejecimiento',value:num(env)+' mayores de 64 por cada 100 menores de 16'+cmp('env',x=>num(x)),sec:env,mun:s&&m?m.env:null});
    const dep=pick('dep');if(dep!=null)rows.push({key:'dependencia',label:'Tasa de dependencia',value:pct(dep)+' (menores de 16 y mayores de 64 por cada 100 en edad de trabajar)'+cmp('dep',pct)});
    if(vut&&vut.building&&vut.building.units!=null){
      const b=vut.building,of=vut.dwellings?' de '+vut.dwellings+' inmuebles de la parcela':'';
      rows.push({key:'vut_edificio',label:'Pisos turísticos en tu edificio',value:b.units?b.units+' registrados'+of+' · '+b.plazas+' plazas':'Ninguno registrado en esta parcela'});
      if(b.units>=3||(vut.dwellings&&b.units/vut.dwellings>=0.15))tags.push({key:'turistico',text:'edificio con pisos turísticos'});
    }
    if(vut&&vut.town&&vut.town.total!=null){
      const hab=m&&m.personas?vut.town.total/m.personas*1000:null;
      rows.push({key:'vut_municipio',label:'Pisos turísticos en '+town,value:num(vut.town.total)+' registrados'+(hab!=null?' · '+num(hab,1)+' por cada 1.000 habitantes':''),sec:hab,unit:'‰'});
      if(hab!=null&&hab>=15)tags.push({key:'turistica',text:'municipio muy turístico'});
    }
    return {rows,tags,town,periodo:base.periodo,code:s?s.code:'',section:!!s,cumun:(s&&s.cumun)||(m&&m.cumun)||''};
  }
  return {SIGNALS,CUTS,LEVEL,level,osmCounts,geosearch,read,profile,parseIne,census,parseCenso,parseVut,people};
})();
if(typeof module!=='undefined')module.exports=Social;
