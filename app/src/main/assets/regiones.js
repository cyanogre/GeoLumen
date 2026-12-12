'use strict';
/* Ámbito de búsqueda: provincia y municipio. Cada comunidad autónoma publica sus propios servicios; aquí se
   declara cuáles consulta la app automáticamente y qué visor oficial se ofrece cuando no hay consulta automática
   o cuando un servicio no responde. Un enlace a un visor no afirma nada sobre la vivienda: lleva a la fuente. */
const Regiones=(()=>{
  const Eco=typeof Economia!=='undefined'?Economia:require('./economia.js');
  const provinces=[['01','Araba/Álava'],['02','Albacete'],['03','Alicante/Alacant'],['04','Almería'],['05','Ávila'],['06','Badajoz'],
    ['07','Illes Balears'],['08','Barcelona'],['09','Burgos'],['10','Cáceres'],['11','Cádiz'],['12','Castellón/Castelló'],['13','Ciudad Real'],
    ['14','Córdoba'],['15','A Coruña'],['16','Cuenca'],['17','Girona'],['18','Granada'],['19','Guadalajara'],['20','Gipuzkoa'],['21','Huelva'],
    ['22','Huesca'],['23','Jaén'],['24','León'],['25','Lleida'],['26','La Rioja'],['27','Lugo'],['28','Madrid'],['29','Málaga'],['30','Murcia'],
    ['31','Navarra'],['32','Ourense'],['33','Asturias'],['34','Palencia'],['35','Las Palmas'],['36','Pontevedra'],['37','Salamanca'],
    ['38','Santa Cruz de Tenerife'],['39','Cantabria'],['40','Segovia'],['41','Sevilla'],['42','Soria'],['43','Tarragona'],['44','Teruel'],
    ['45','Toledo'],['46','València/Valencia'],['47','Valladolid'],['48','Bizkaia'],['49','Zamora'],['50','Zaragoza'],['51','Ceuta'],['52','Melilla']];
  // Servicios nacionales: se consultan en todo el territorio (con las excepciones que indica cada fuente).
  const national=[
    {key:'catastro',name:'Catastro (Dirección General del Catastro)',what:'Referencia, parcela, edificios, uso, superficie y año',visor:'https://www1.sedecatastro.gob.es/Cartografia/mapa.aspx',except:['NAV','PV']},
    {key:'inund',name:'MITECO · SNCZI',what:'Zonas inundables T10–T500, ZFP y costa',visor:'https://sig.mapama.gob.es/geoportal/'},
    {key:'sismo',name:'IGN · peligrosidad sísmica',what:'Intensidad, PGA y aceleración básica NCSE-02',visor:'https://www.ign.es/web/ign/portal/sis-peligrosidad-sismica'},
    {key:'ruido',name:'MITECO · mapas estratégicos de ruido',what:'Isófonas Ln y Lden (cobertura parcial)',visor:'https://sig.mapama.gob.es/geoportal/'},
    {key:'radon',name:'CSN vía SIU',what:'Potencial de radón por cuadrícula',visor:'https://www.csn.es/mapa-del-potencial-de-radon-en-espana'},
    {key:'plan',name:'SIU · Ministerio de Vivienda',what:'Planeamiento vigente y clase de suelo armonizada',visor:'https://mapas.fomento.gob.es/VisorSIU/'},
    {key:'osm',name:'OpenStreetMap',what:'Servicios cercanos (colaborativo)',visor:'https://www.openstreetmap.org/'}];
  // Servicios autonómicos. auto: consultas que la app hace en el punto; visor: enlace oficial comprobado.
  const regional={
    CV:{name:'Comunitat Valenciana',visor:'https://visor.gva.es/visor/',services:[
      {key:'cv_plan',name:'ICV · Planeamiento urbanístico',what:'Clasificación, zona y dotación del plan vigente',visor:'https://visor.gva.es/visor/?capas=spaicv0702_plan_clasificacion'},
      {key:'cv_patricova',name:'PATRICOVA · peligrosidad por inundación',what:'Nivel de peligrosidad 1–6 y geomorfológica',visor:'https://visor.gva.es/visor/'},
      {key:'cv_incendios',name:'ICV · incendios forestales 1993–2024',what:'Superficies quemadas registradas en el punto',visor:'https://visor.gva.es/visor/'},
      {key:'cv_lotup',name:'LOTUP DA7 · terreno forestal',what:'Urbanizaciones y zonas en terreno forestal o su área de influencia',visor:'https://visor.gva.es/visor/'}],
      maps:[['Interfaz forestal (ZIF 500 m)',{host:'terramapas.icv.gva.es/0509_ZIF',name:'ZIF.500m'},'Área de influencia de 500 m del suelo forestal (ICV). Es la franja donde la normativa valenciana exige medidas de prevención de incendios en urbanizaciones.'],
        ['Incendios CV',{host:'terramapas.icv.gva.es/0509_IncendiosForestales',name:'Incendios'},'Incendios forestales registrados en la Comunitat Valenciana entre 1993 y 2024 (ICV).'],
        ['PATRICOVA',{arcgisUrl:'https://carto.icv.gva.es/arcgis/rest/services/tm_infraestructuras/ordenacion_territorial/MapServer',layers:'show:4,5,6,7,8,9,10'},'Peligrosidad de inundación del PATRICOVA (Generalitat Valenciana). Complementa al SNCZI estatal.'],
        ['Plan CV',{host:'terramapas.icv.gva.es/0702_Planeamiento',name:'Planeamiento.Clasificacion'},'Clasificación urbanística del planeamiento aprobado, ICV. Informativa: la vinculante es la del documento aprobado.']]},
    AND:{name:'Andalucía',visor:'https://www.ideandalucia.es/visor/'},
    ARA:{name:'Aragón',visor:'https://idearagon.aragon.es/visor/'},
    IB:{name:'Illes Balears',visor:'https://ideib.caib.es/visor/'},
    CAN:{name:'Canarias',visor:'https://visor.grafcan.es/visorweb/'},
    CANT:{name:'Cantabria',visor:'https://mapas.cantabria.es/'},
    CYL:{name:'Castilla y León',visor:'https://idecyl.jcyl.es/vcig/'},
    CAT:{name:'Cataluña',visor:'https://www.icgc.cat/'},
    EXT:{name:'Extremadura',visor:'https://www.ideex.es/'},
    PV:{name:'País Vasco',visor:'https://www.geo.euskadi.eus/inicio/',foral:'Catastro foral de Álava, Bizkaia o Gipuzkoa'},
    NAV:{name:'Navarra',foral:'Catastro foral de Navarra'},
    MUR:{name:'Región de Murcia',visor:'https://sitmurcia.carm.es/'}};
  const IDEE='https://www.idee.es/';
  function province(code){const p=provinces.find(x=>x[0]===code);return p?{code:p[0],name:p[1],ccaa:Eco.region(p[0])}:null}
  /* Fuentes del ámbito: nacionales que aplican + autonómicas. */
  function sources(provinceCode){
    const ccaa=Eco.region(provinceCode),r=regional[ccaa]||null;
    return {ccaa,ccaaName:Eco.ccaa[ccaa]||'',region:r,
      national:national.filter(n=>!(n.except||[]).includes(ccaa)),
      regional:r&&r.services||[],visor:r&&r.visor||IDEE,maps:r&&r.maps||[]};
  }
  const inValencia=(lat,lon)=>lat>=37.8&&lat<=40.85&&lon>=-1.65&&lon<=0.75;
  // Enlace oficial al que redirigir cuando una consulta automática no está disponible.
  function fallback(key,provinceCode){
    const n=national.find(x=>x.key===key);if(n)return n.visor;
    const s=sources(provinceCode);const r=s.regional.find(x=>x.key===key);return r?r.visor:s.visor;
  }
  // Contorno WKT de CartoCiudad → recuadro [minLon,minLat,maxLon,maxLat] y centro.
  function bounds(wkt){
    const nums=String(wkt||'').match(/-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?/g)||[];
    let a=[Infinity,Infinity,-Infinity,-Infinity];
    for(const p of nums){const [x,y]=p.trim().split(/\s+/).map(Number);a=[Math.min(a[0],x),Math.min(a[1],y),Math.max(a[2],x),Math.max(a[3],y)]}
    if(!Number.isFinite(a[0]))return null;
    return {box:a,center:{lat:(a[1]+a[3])/2,lon:(a[0]+a[2])/2}};
  }
  const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  // Municipios de CartoCiudad de la provincia elegida, sin duplicados.
  function municipalities(list,provinceCode){
    const out=[],seen=new Set();
    for(const c of Array.isArray(list)?list:[])if(c&&c.type==='Municipio'&&c.provinceCode===provinceCode&&/^\d{5}$/.test(c.muniCode||c.id)&&!seen.has(c.muniCode||c.id)){
      seen.add(c.muniCode||c.id);out.push({code:c.muniCode||c.id,name:c.muni||c.address,province:c.province});
    }
    return out;
  }
  return {provinces,national,regional,province,sources,fallback,bounds,municipalities,inValencia,norm,IDEE};
})();
if(typeof module!=='undefined')module.exports=Regiones;
