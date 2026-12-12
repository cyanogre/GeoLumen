'use strict';
/* Lectores puros de las fuentes externas. Contratos comprobados el 2026-12-11:
   - Catastro Consulta_DNPRC (JSON): un inmueble ("bico") o lista de inmuebles ("lrcdnp"). Datos no protegidos:
     uso, superficie construida, año, coeficiente y localización interior. Nunca titulares.
   - MITECO / IGN GetFeatureInfo en text/plain: bloques "clave = valor" o "no features were found".
   - SIU (Ministerio de Vivienda, ArcGIS identify JSON): results[].attributes.
   - Overpass API (OpenStreetMap, JSON): elements[] con lat/lon o center, tags y timestamp. */
const Sources=(()=>{
  const rcOf=rc=>rc?(rc.pc1||'')+(rc.pc2||'')+(rc.car||'')+(rc.cc1||'')+(rc.cc2||''):'';
  const num=v=>{const n=Number(String(v==null?'':v).replace(/\./g,'').replace(',','.'));return Number.isFinite(n)?n:null};
  function unitFrom(o){
    const d=o.dt||{},lo=d.locs&&d.locs.lous&&d.locs.lous.lourb||{},dir=lo.dir||{},li=lo.loint||{},e=o.debi||{};
    return {rc:rcOf(o.rc||o.idbi&&o.idbi.rc),uso:e.luso||'',superficie:num(e.sfc),coef:e.cpt||'',year:num(e.ant),
      street:[dir.tv,dir.nv].filter(Boolean).join(' '),number:dir.pnp||'',
      floor:li.pt||'',door:li.pu||'',stair:li.es||'',province:d.np||'',town:d.nm||'',postal:lo.dp||'',
      provinceCode:d.loine&&d.loine.cp||'',catMun:/^\d{1,3}$/.test(d.cmc||'')?String(d.cmc).padStart(3,'0'):'',address:o.ldt||''};
  }
  function parseDnp(json){
    const r=json&&json.consulta_dnprcResult;
    if(!r)return {ok:false,error:'Respuesta no reconocida'};
    if(r.lerr&&r.lerr.length)return {ok:false,error:r.lerr[0].des||'Sin datos'};
    if(r.bico){
      const b=r.bico,u=unitFrom(b.bi);
      u.address=b.bi.ldt||u.address;
      return {ok:true,unit:u,finca:{type:b.finca&&b.finca.ltp||'',surface:num(b.finca&&b.finca.dff&&b.finca.dff.ss),
        viewer:b.finca&&b.finca.infgraf&&b.finca.infgraf.igraf||''},
        constructions:(b.lcons||[]).map(c=>({use:c.lcd||'',type:c.dvcons&&c.dvcons.dtip||'',surface:num(c.dfcons&&c.dfcons.stl),
          floor:c.dt&&c.dt.lourb&&c.dt.lourb.loint&&c.dt.lourb.loint.pt||''}))};
    }
    const list=r.lrcdnp&&r.lrcdnp.rcdnp;
    if(list&&list.length)return {ok:true,units:list.map(unitFrom)};
    return {ok:false,error:'Sin inmuebles'};
  }
  // Enlace oficial de la Sede para verificar a mano. Solo se acepta el host y la ruta de cartografía de la Sede.
  const sedeUrl=v=>/^https:\/\/www1\.sedecatastro\.gob\.es\/Cartografia\/mapa\.aspx\?[\w=&]+$/.test(v||'')?v:'';
  function parseInfo(text){
    if(typeof text!=='string'||!/Results for FeatureType/.test(text))return {ok:/no features were found/i.test(text||''),features:[]};
    const features=[];
    for(const block of text.split(/-{10,}/)){
      const f={};
      for(const line of block.split('\n')){const m=line.match(/^\s*([\w.]+)\s*=\s*(.*)$/);if(m&&!/^\[GEOMETRY/.test(m[2]))f[m[1]]=m[2].trim()}
      if(Object.keys(f).length)features.push(f);
    }
    return {ok:true,features};
  }
  /* Ruido por anillos: resultados de GetFeatureInfo con radio 50, 250, 1000 y 2500 m. Devuelve a qué distancia
     aparece la primera isófona y con qué niveles. Una isófona lejana no da el nivel en la vivienda, pero sí indica
     que no hay focos cartografiados cerca; «ninguna a 2,5 km» no es «sin mapa» ni «silencio». */
  const RINGS=[50,250,1000,2500];
  function noiseRings(results,index){
    const levels=r=>r&&r.ok?r.features.map(f=>Number(f[index])).filter(v=>Number.isFinite(v)&&v>0):[];
    let prev=0,okMax=0,anyOk=false;
    for(let i=0;i<RINGS.length;i++){
      const r=results[i];
      if(!r||!r.ok){prev=RINGS[i];continue}
      anyOk=true;
      const lv=levels(r);
      if(lv.length){
        const emit=[...new Set(r.features.map(f=>f.tipo_emiso).filter(Boolean))];
        return {estado:'cerca',from:i?(okMax||0):0,to:RINGS[i],levels:[...new Set(lv)].sort((a,b)=>a-b),min:Math.min(...lv),max:Math.max(...lv),emitters:emit};
      }
      okMax=RINGS[i];prev=RINGS[i];
    }
    if(!anyOk)return {estado:'error'};
    return {estado:'lejos',to:okMax};
  }
  /* GetFeatureInfo text/plain de MapServer (ICV): «Layer 'x'» y líneas «clave = 'valor'». */
  function parseMapserver(text){
    if(typeof text!=='string'||!/GetFeatureInfo results/.test(text))return {ok:false,features:[]};
    const features=[];let cur=null,layer='';
    for(const line of text.split('\n')){
      let m=line.match(/^Layer '([^']*)'/);if(m){layer=m[1];continue}
      if(/^\s*Feature\s+\S+:/.test(line)){cur={_layer:layer};features.push(cur);continue}
      m=line.match(/^\s+([\w.]+)\s*=\s*'(.*)'\s*$/);if(m&&cur)cur[m[1]]=m[2];
    }
    return {ok:true,features};
  }
  function parseIdentify(json){
    if(!json||!Array.isArray(json.results))return {ok:false,features:[]};
    return {ok:true,features:json.results.map(r=>r.attributes||{})};
  }
  // Categorías de servicios a partir de etiquetas OSM. El orden importa: la primera que encaja gana.
  const categories=[
    ['salud','hospital','Hospital',t=>t.amenity==='hospital'||t.healthcare==='hospital'],
    ['salud','centro','Centro de salud o consultorio',t=>t.amenity==='clinic'||t.amenity==='doctors'||t.healthcare==='centre'],
    ['salud','farmacia','Farmacia',t=>t.amenity==='pharmacy'],
    ['educacion','infantil','Escuela infantil',t=>t.amenity==='kindergarten'],
    ['educacion','colegio','Colegio o instituto',t=>t.amenity==='school'],
    ['educacion','superior','Universidad o FP superior',t=>t.amenity==='university'||t.amenity==='college'],
    ['compras','super','Supermercado',t=>t.shop==='supermarket'],
    ['compras','proximidad','Comercio de proximidad',t=>['convenience','bakery','greengrocer','butcher'].includes(t.shop)||t.amenity==='marketplace'],
    ['compras','centro','Centro comercial',t=>t.shop==='mall'],
    ['transporte','tren','Tren, metro o tranvía',t=>['station','halt','tram_stop'].includes(t.railway)||t.public_transport==='station'],
    ['transporte','bus','Parada de autobús',t=>t.highway==='bus_stop'],
    ['servicios','seguridad','Policía o bomberos',t=>t.amenity==='police'||t.amenity==='fire_station'],
    ['servicios','correos','Oficina de correos',t=>t.amenity==='post_office'],
    ['servicios','banco','Banco o cajero',t=>t.amenity==='bank'||t.amenity==='atm'],
    ['servicios','biblioteca','Biblioteca',t=>t.amenity==='library'],
    ['ocio','parque','Parque o jardín',t=>t.leisure==='park'||t.leisure==='garden'],
    ['ocio','juegos','Parque infantil',t=>t.leisure==='playground'],
    ['ocio','pipican','Pipicán o zona canina',t=>t.leisure==='dog_park'],
    ['ocio','playa','Playa',t=>t.natural==='beach'],
    ['ocio','deporte','Instalación deportiva',t=>t.leisure==='sports_centre'||t.leisure==='pitch'&&t.access!=='private']];
  const groups={salud:'Sanidad',educacion:'Educación',compras:'Compras',transporte:'Transporte público',servicios:'Servicios',ocio:'Zonas verdes y ocio'};
  function distance(a,b){
    const R=6371008.8,r=Math.PI/180,dl=(b.lat-a.lat)*r,dn=(b.lon-a.lon)*r;
    const h=Math.sin(dl/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dn/2)**2;
    return 2*R*Math.asin(Math.sqrt(h));
  }
  function parseOsm(json,at){
    if(!json||!Array.isArray(json.elements))return {ok:false,items:[]};
    const items=[];
    for(const e of json.elements){
      const lat=e.lat!=null?e.lat:e.center&&e.center.lat,lon=e.lon!=null?e.lon:e.center&&e.center.lon,t=e.tags||{};
      if(!Number.isFinite(lat)||!Number.isFinite(lon))continue;
      const c=categories.find(k=>k[3](t));
      if(!c)continue;
      items.push({group:c[0],kind:c[1],label:c[2],name:t.name||t.ref||'',osm:e.type+'/'+e.id,
        lat,lon,edited:e.timestamp?e.timestamp.slice(0,10):'',distance:distance(at,{lat,lon})});
    }
    items.sort((a,b)=>a.distance-b.distance);
    return {ok:true,items};
  }
  // Minutos andando: distancia en línea recta × 1,3 de rodeo a 4,5 km/h. Es una estimación.
  const walk=m=>Math.max(1,Math.round(m*1.3/75));
  const osmUrl=ref=>/^(node|way|relation)\/\d+$/.test(ref)?'https://www.openstreetmap.org/'+ref:'';
  /* ───── Elegir el inmueble dentro de la parcela ─────
     Una parcela catastral puede ser una manzana entera con varios portales (Massamagrell: 81 inmuebles en 4 portales).
     De la búsqueda se separan puerta, planta y escalera: CartoCiudad no los entiende y devuelve vacío. Luego se
     filtra por calle y número de portal y se preselecciona el inmueble que coincide; si hay duda, se dice. */
  const fold=v=>String(v==null?'':v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
  const code=v=>{const t=fold(v).replace(/ /g,'');if(/^(BJ|BAJO|BAJ|B)$/.test(t))return '0';if(/^\d+$/.test(t))return String(Number(t));return t};
  function unitHint(q){
    let rest=' '+String(q||'')+' ';const hint={};
    const take=(key,re)=>{const m=rest.match(re);if(m&&!hint[key]){hint[key]=m[1];rest=rest.replace(m[0],' ')}};
    take('door',/[\s,](?:puerta|pta\.?|pt\.?|pu\.?)\s*(\d{1,3}[a-z]?|[a-z])(?=[\s,]|$)/i);
    take('floor',/[\s,](?:piso|planta|pl\.?)\s*(-?\d{1,2}|bajo|bj)(?=[\s,]|$)/i);
    take('stair',/[\s,](?:escalera|esc\.?)\s*(\d{1,2}|[a-z])(?=[\s,]|$)/i);
    take('floor',/[\s,](\d{1,2})\s*[º°](?=[\s,]|$)/);
    take('door',/[\s,](\d{1,3}|[a-z])\s*ª(?=[\s,]|$)/i);
    take('floor',/[\s,](bajo|bj)(?=[\s,]|$)/i);
    return {q:rest.replace(/\s*,\s*(,\s*)+/g,', ').replace(/\s+/g,' ').replace(/^[\s,]+|[\s,]+$/g,''),hint};
  }
  // Calle de CartoCiudad sin tipo de vía, número ni municipio: «CALLE PINTOR FRANCISCO RIBALTA 3, Massamagrell».
  function streetOf(address,type){
    let t=fold(String(address||'').split(',')[0]).replace(/ \d+[A-Z]?$/,'');
    const ty=fold(type);if(ty&&t.startsWith(ty+' '))t=t.slice(ty.length+1);
    return t;
  }
  const STOP=new Set(['DE','DEL','LA','LAS','LOS','EL','D','L','I','Y','CALLE','CL','AVENIDA','AV','PLAZA','PZ','PASEO','PS','CARRER','CR','CAMINO','CM']);
  const sameStreet=(a,b)=>{const w=fold(b).split(' ').filter(x=>x.length>1&&!STOP.has(x)),h=' '+fold(a)+' ';return w.length>0&&w.every(x=>h.includes(' '+x+' '))};
  const RES=/^(residencial|vivienda)/i;
  function matchUnits(units,want){
    units=units||[];want=want||{};
    const key=u=>fold(u.street)+' '+code(u.number);
    const groups=[...new Set(units.map(key))];
    let portal=[],by='';
    if(want.number!=null&&want.number!==''){
      const n=code(want.number),num=units.filter(u=>code(u.number)===n);
      const st=want.street?num.filter(u=>sameStreet(u.street,want.street)):[];
      portal=st.length?st:num;by=portal.length?(st.length?'calle':'numero'):'';
    }
    const res={groups:groups.length,portal,by,best:null,alternatives:[],asked:!!(want.door||want.floor||want.stair),missing:false};
    if(!res.asked||!portal.length)return res;
    const fits=portal.filter(u=>(!want.door||code(u.door)===code(want.door))&&(!want.floor||code(u.floor)===code(want.floor))&&(!want.stair||code(u.stair)===code(want.stair)));
    if(!fits.length){res.missing=true;return res}
    fits.sort((a,b)=>(RES.test(b.uso)?1:0)-(RES.test(a.uso)?1:0));
    res.best=fits[0];res.alternatives=fits.slice(1);
    return res;
  }
  /* ───── Certificado de eficiencia energética ─────
     Registro de la Comunitat Valenciana (CKAN, una fila por certificado, fecha «válido hasta») y de Cataluña
     (Socrata, fecha de registro). Validez general de 10 años y de 5 si la letra es G (RD 390/2021): para Cataluña
     la caducidad se calcula y se dice que es calculada. */
  const LETTERS='ABCDEFG';
  const isoOf=v=>{const t=String(v||'');let m=t.match(/^(\d{2})\/(\d{2})\/(\d{4})/);if(m)return m[3]+'-'+m[2]+'-'+m[1];m=t.match(/^(\d{4}-\d{2}-\d{2})/);return m?m[1]:''};
  const addYears=(iso,n)=>iso?String(Number(iso.slice(0,4))+n)+iso.slice(4):'';
  function parseCee(json){
    let rows=null,registry='';
    if(json&&json.result&&Array.isArray(json.result.records)){registry='gva';rows=json.result.records.map(x=>({rc:String(x.REFERENCIA_CATASTRAL||'').toUpperCase().trim(),
      consumo:String(x.CONSUMO_EP_LETRA||'').trim().toUpperCase(),ep:num(x.CONSUMO_EP_VALOR),emisiones:String(x.EMISIONES_CO2_LETRA||'').trim().toUpperCase(),co2:num(x.EMISIONES_CO2_VALOR),
      until:isoOf(x.VALIDO_HASTA),registered:'',untilCalc:false,id:String(x.REGISTRO||''),use:String(x.USO_EDIFICIO||'')}))}
    else if(Array.isArray(json)){registry='icaen';rows=json.map(x=>{const reg=isoOf(x.data_entrada),c=String(x.qualificaci_de_consum_d||'').trim().toUpperCase();
      return {rc:String(x.referencia_cadastral||'').toUpperCase().trim(),consumo:c,ep:Number(x.energia_prim_ria_no_renovable),emisiones:String(x.qualificacio_d_emissions||'').trim().toUpperCase(),
        co2:Number(x.emissions_de_co2),registered:reg,until:addYears(reg,c==='G'?5:10),untilCalc:true,id:'',use:String(x.us_edifici||'')}})}
    if(!rows)return null;
    rows=rows.filter(x=>/^[0-9A-Z]{14}/.test(x.rc)&&LETTERS.includes(x.consumo)&&x.consumo.length===1);
    return {ok:true,registry,rows};
  }
  // Certificado del inmueble (el más reciente con su referencia de 20 caracteres) y resumen del edificio.
  function ceeFor(p,rc,today){
    if(!p||!p.ok)return null;
    const t=today||new Date().toISOString().slice(0,10),rc14=String(rc||'').slice(0,14);
    const sorted=p.rows.slice().sort((a,b)=>(b.until||b.registered).localeCompare(a.until||a.registered));
    const mine=rc&&rc.length===20?sorted.find(x=>x.rc===rc):null;
    const building=sorted.filter(x=>x.rc.slice(0,14)===rc14);
    const units=new Set(building.map(x=>x.rc)).size;
    const letters={};for(const x of building)letters[x.consumo]=(letters[x.consumo]||0)+1;
    return {registry:p.registry,unit:mine?{...mine,expired:!!mine.until&&mine.until<t}:null,building:{n:building.length,units,letters}};
  }
  /* ───── Mapa de valores del Catastro (informe anual del mercado inmobiliario) ─────
     GeoJSON del visor de la Sede: zonas homogéneas (ATH) con el producto tipo (Ptipo1) y su módulo de valor medio
     (val_tipo_m2), el valor del suelo y el de la construcción. Contrato comprobado el 2026-12-12 (ejercicio 2025). */
  const ring=(p,r)=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [x1,y1]=r[i],[x2,y2]=r[j];
    if((y1>p.lat)!==(y2>p.lat)&&p.lon<(x2-x1)*(p.lat-y1)/(y2-y1)+x1)c=!c}return c};
  const inPoly=(p,poly)=>poly.length&&ring(p,poly[0])&&!poly.slice(1).some(h=>ring(p,h));
  function valueZone(json,at){
    if(!json||!Array.isArray(json.features))return null;
    for(const f of json.features){
      const g=f&&f.geometry,pr=f&&f.properties;if(!g||!pr)continue;
      const polys=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[];
      if(!polys.some(p=>inPoly(at,p)))continue;
      const t=pr.Ptipo1||{},n=v=>typeof v==='number'&&v>0?v:null;
      return {ok:true,zona:String(pr.zona_valor||pr.jerarquia||''),ejercicio:pr.ejercicio||null,viviendas:n(pr.num_inmuebles_uso_v),
        tipologia:t.tipologia||'',categoria:t.categoria||'',antiguedad:n(t.antiguedad),conservacion:t.conservacion||'',superficie:n(t.superficie),
        parcela:n(t.superficie_suelo),m2:n(t.val_tipo_m2),valor:n(t.val_tipo),suelo:n(t.val_suelo),construccion:n(t.val_construccion_pt),
        catastral:n(t.val_catastral),geometry:g};
    }
    return {ok:true,none:true};
  }
  /* Ponencia de valores (GetFeatureInfo HTML del WMS de ponencias): zona, polígono y año del documento. */
  function parsePonencia(html){
    if(typeof html!=='string'||!/ponencia/i.test(html))return null;
    const cells=(label)=>{const i=html.search(new RegExp(label,'i'));if(i<0)return null;
      const rows=[...html.slice(i).matchAll(/<td[^>]*>([^<]*)<\/td>/gi)].map(m=>m[1].replace(/&nbsp;/g,' ').trim());return rows};
    const z=cells('Zona de valor'),p=cells('Pol.{1,2}gono de ponencia'),y=html.match(/_PP_Doc1_(\d{4})\.pdf/i);
    const zona=z&&z.length>=4?z[3]:'',poligono=p&&p.length>=4?p[3]:'';
    if(!zona&&!poligono)return {ok:true,empty:true};
    return {ok:true,zona,poligono,year:y?Number(y[1]):null};
  }
  return {valueZone,parsePonencia,parseCee,ceeFor,unitHint,streetOf,matchUnits,parseDnp,sedeUrl,parseInfo,parseMapserver,noiseRings,RINGS,parseIdentify,parseOsm,categories,groups,distance,walk,osmUrl};
})();
if(typeof module!=='undefined')module.exports=Sources;
