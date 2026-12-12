'use strict';
const Geo=(()=>{
  const R=6378137, rad=Math.PI/180;
  const valid=(lat,lon)=> Number.isFinite(lat) && Number.isFinite(lon) &&
    ((lat>=35 && lat<=44.5 && lon>=-10 && lon<=5) || (lat>=27 && lat<=30 && lon>=-19 && lon<=-13));
  const project=(lat,lon)=>[R*lon*rad,R*Math.asinh(Math.tan(lat*rad))];
  const degrees=([x,y])=>[Math.atan(Math.sinh(y/R))/rad,x/R/rad];
  function coordinates(text){
    const m=text.trim().match(/^([+-]?\d+(?:\.\d+)?)(?:\s*[,;]\s*|\s+)([+-]?\d+(?:\.\d+)?)$/);
    if(!m)return null;
    const lat=Number(m[1]),lon=Number(m[2]);
    return valid(lat,lon)?{name:'Punto seleccionado',lat,lon}:null;
  }
  // layer: nombre de capa MITECO o {host,name} para otros servicios oficiales. square: encuadre 1:1 para la vista 3D.
  function mapUrl(center,span,layer,old,square){
    const [x,y]=center,w=span/2,h=square?w:w*5/6;
    const bbox=[x-w,y-h,x+w,y+h].map(v=>v.toFixed(2)).join(',');
    if(layer&&layer.arcgisUrl)return layer.arcgisUrl+'/export?bbox='+bbox+'&bboxSR=3857&imageSR=3857&size='+(square?'1024,1024':'900,750')+
      '&layers='+encodeURIComponent(layer.layers)+'&format=png32&transparent=true&f=image';
    if(layer&&layer.arcgis)return 'https://mapas.fomento.gob.es/arcgis/rest/services/SIU/'+layer.arcgis+'/MapServer/export?bbox='+bbox+
      '&bboxSR=3857&imageSR=3857&size='+(square?'1024,1024':'900,750')+'&format=png32&transparent=true&f=image';
    const host=layer?(layer.host||'gis.miteco.gob.es/geoserver/wms'):old?'www.ign.es/wms/pnoa-historico':'www.ign.es/wms-inspire/pnoa-ma';
    const name=layer?(layer.name||layer):(old?'AMS_1956-1957':'OI.OrthoimageCoverage');
    const size=square?'&WIDTH=1024&HEIGHT=1024':'&WIDTH=900&HEIGHT=750';
    return 'https://'+host+'?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS='+name+
      '&STYLES=&CRS=EPSG:3857&BBOX='+bbox+size+'&FORMAT=image/'+
      (layer?'png&TRANSPARENT=TRUE':'jpeg&TRANSPARENT=FALSE');
  }
  // Metros reales al este y norte del centro (escala local de Web Mercator corregida por cos φ).
  function local(lat0,lon0){
    const [x0,y0]=project(lat0,lon0),k=Math.cos(lat0*rad);
    return ([lon,lat])=>{const [x,y]=project(lat,lon);return [(x-x0)*k,(y-y0)*k]};
  }
  function ringArea(r){let a=0;for(let i=0,j=r.length-1;i<r.length;j=i++)a+=(r[j][0]+r[i][0])*(r[j][1]-r[i][1]);return a/2}
  function inRing(p,r){
    let inside=false;
    for(let i=0,j=r.length-1;i<r.length;j=i++){
      const [xi,yi]=r[i],[xj,yj]=r[j];
      if((yi>p[1])!==(yj>p[1])&&p[0]<(xj-xi)*(p[1]-yi)/(yj-yi)+xi)inside=!inside;
    }
    return inside;
  }
  // Polígono [exterior, ...huecos]: un punto en un patio no pertenece a la superficie.
  const inPolygon=(p,poly)=>inRing(p,poly[0])&&!poly.slice(1).some(h=>inRing(p,h));
  const polygonArea=poly=>Math.abs(ringArea(poly[0]))-poly.slice(1).reduce((s,h)=>s+Math.abs(ringArea(h)),0);
  return {valid,project,degrees,coordinates,mapUrl,local,ringArea,inRing,inPolygon,polygonArea};
})();
if(typeof module!=='undefined')module.exports=Geo;
