'use strict';
/* Lectura de respuestas del Catastro (DGC). Funciones puras: se prueban en Node con datos sintéticos.
   Contratos comprobados el 2026-12-11:
   - Consulta_RCCOOR (JSON): CoorX = longitud, CoorY = latitud, SRS=EPSG:4326.
   - INSPIRE wfsCP / wfsBU con srsname=EPSG::4326: posList en orden latitud, longitud.
   El Catastro no publica altura de edificios: solo número de plantas sobre rasante. */
const Catastro=(()=>{
  const RC=/^[0-9A-Z]{14}(?:[0-9A-Z]{6})?$/;
  const validRc=rc=>typeof rc==='string'&&RC.test(rc);
  // Aproximación por recuadros. Solo se usa como pista cuando la DGC no devuelve datos.
  const foralBoxes=[
    ['Navarra',41.9,43.32,-2.5,-0.72],
    ['País Vasco',42.47,43.46,-3.45,-1.73]];
  function foral(lat,lon){
    const hit=foralBoxes.find(([,a,b,c,d])=>lat>=a&&lat<=b&&lon>=c&&lon<=d);
    return hit?hit[0]:'';
  }
  function parseRc(json){
    const r=json&&json.Consulta_RCCOORResult;
    if(!r)return {ok:false,error:'Respuesta no reconocida'};
    const list=r.coordenadas&&r.coordenadas.coord;
    if(r.control&&r.control.cuerr||!list||!list.length){
      const e=r.lerr&&r.lerr[0];
      return {ok:false,none:!!e&&String(e.cod)==='16',error:e?e.des:'Sin referencia'};
    }
    const c=list[0],rc=(c.pc&&(c.pc.pc1||'')+(c.pc.pc2||'')||'').toUpperCase();
    if(!validRc(rc))return {ok:false,error:'Referencia no válida'};
    return {ok:true,rc,address:c.ldt||'',lat:Number(c.geo&&c.geo.ycen),lon:Number(c.geo&&c.geo.xcen)};
  }
  // posList "lat lon lat lon ..." → [[lon,lat],...]
  function ring(text){
    const n=text.trim().split(/\s+/).map(Number),out=[];
    for(let i=0;i+1<n.length;i+=2)if(Number.isFinite(n[i])&&Number.isFinite(n[i+1]))out.push([n[i+1],n[i]]);
    return out;
  }
  function polygons(xml){
    const polys=[];
    for(const patch of xml.split(/<gml:PolygonPatch[\s>]|<gml:Polygon[\s>]/).slice(1)){
      const ext=patch.match(/<gml:exterior>[\s\S]*?<gml:posList[^>]*>([^<]*)</);
      if(!ext)continue;
      const holes=[...patch.split(/<\/gml:exterior>/)[1].matchAll(/<gml:interior>[\s\S]*?<gml:posList[^>]*>([^<]*)</g)].map(m=>ring(m[1]));
      polys.push([ring(ext[1]),...holes]);
    }
    return polys;
  }
  const tag=(s,t)=>{const m=s.match(new RegExp('<'+t+'[^>]*>([^<]*)<'));return m?m[1].trim():''};
  function members(xml,type){
    return xml.split(new RegExp('<'+type+'\\s')).slice(1).map(s=>s.split(new RegExp('</'+type+'>'))[0]);
  }
  function parseParcels(xml){
    if(/ExceptionReport/.test(xml))return [];
    return members(xml,'cp:CadastralParcel').map(m=>({
      rc:(m.match(/gml:id="ES\.SDGC\.CP\.([0-9A-Z]+)"/)||[])[1]||'',
      area:Number(tag(m,'cp:areaValue'))||null,
      since:tag(m,'cp:beginLifespanVersion').slice(0,10),
      polygons:polygons(m)})).filter(p=>p.polygons.length);
  }
  function parseBuildings(xml){
    if(/ExceptionReport/.test(xml))return [];
    return members(xml,'bu-ext2d:BuildingPart').map(m=>{
      const id=(m.match(/gml:id="ES\.SDGC\.BU\.([^"]+)"/)||[])[1]||'';
      const floors=tag(m,'bu-ext2d:numberOfFloorsAboveGround');
      return {id,rc:id.slice(0,14),floors:floors===''?null:Number(floors),polygons:polygons(m)};
    }).filter(b=>b.polygons.length);
  }
  return {validRc,foral,parseRc,parseParcels,parseBuildings,ring};
})();
if(typeof module!=='undefined')module.exports=Catastro;
