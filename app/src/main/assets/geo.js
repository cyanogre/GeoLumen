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
  function mapUrl(center,span,layer,old){
    const [x,y]=center,w=span/2,h=w*5/6;
    const bbox=[x-w,y-h,x+w,y+h].map(v=>v.toFixed(2)).join(',');
    const host=layer?'gis.miteco.gob.es/geoserver/wms':old?'www.ign.es/wms/pnoa-historico':'www.ign.es/wms-inspire/pnoa-ma';
    const name=layer||(old?'AMS_1956-1957':'OI.OrthoimageCoverage');
    return 'https://'+host+'?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS='+name+
      '&STYLES=&CRS=EPSG:3857&BBOX='+bbox+'&WIDTH=900&HEIGHT=750&FORMAT=image/'+
      (layer?'png&TRANSPARENT=TRUE':'jpeg&TRANSPARENT=FALSE');
  }
  return {valid,project,degrees,coordinates,mapUrl};
})();
if(typeof module!=='undefined')module.exports=Geo;
