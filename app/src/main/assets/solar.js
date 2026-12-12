'use strict';
/* Posición solar aproximada (algoritmo del Almanaque Náutico, error < 0,1° entre 1950 y 2050)
   y horas de sol directo por fachada sobre volúmenes extruidos. No considera relieve, vegetación,
   aleros ni la altura real de cada planta: es una estimación comparativa, no un certificado. */
const Solar=(()=>{
  const rad=Math.PI/180,FLOOR=3;
  function position(date,lat,lon){
    const n=date.getTime()/86400000+2440587.5-2451545;
    const L=(280.46+0.9856474*n)%360,g=(357.528+0.9856003*n)*rad;
    const lam=(L+1.915*Math.sin(g)+0.02*Math.sin(2*g))*rad,eps=(23.439-4e-7*n)*rad;
    const ra=Math.atan2(Math.cos(eps)*Math.sin(lam),Math.cos(lam)),dec=Math.asin(Math.sin(eps)*Math.sin(lam));
    const gmst=(18.697374558+24.06570982441908*n)%24;
    const H=(gmst*15+lon)*rad-ra,phi=lat*rad;
    const el=Math.asin(Math.sin(phi)*Math.sin(dec)+Math.cos(phi)*Math.cos(dec)*Math.cos(H));
    let az=Math.atan2(-Math.sin(H),Math.tan(dec)*Math.cos(phi)-Math.sin(phi)*Math.cos(H))/rad;
    return {azimuth:(az+360)%360,elevation:el/rad};
  }
  const height=floors=>floors==null?FLOOR:floors*FLOOR;
  const sectors=['N','NE','E','SE','S','SO','O','NO'];
  const sector=az=>sectors[Math.round(((az%360)+360)%360/45)%8];
  function inside(p,poly){
    const ring=r=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [a,b]=r[i],[d,e]=r[j];
      if((b>p[1])!==(e>p[1])&&p[0]<(d-a)*(p[1]-b)/(e-b)+a)c=!c}return c};
    return ring(poly[0])&&!poly.slice(1).some(ring);
  }
  // Distancia desde o en dirección d hasta el segmento a-b, o Infinity.
  function hit(o,d,a,b){
    const ex=b[0]-a[0],ey=b[1]-a[1],den=d[0]*ey-d[1]*ex;
    if(Math.abs(den)<1e-12)return Infinity;
    const wx=a[0]-o[0],wy=a[1]-o[1],t=(wx*ey-wy*ex)/den,u=(wx*d[1]-wy*d[0])/den;
    return t>1e-6&&u>=0&&u<=1?t:Infinity;
  }
  /* parts: [{polygons:[[ring...]] en metros locales, h, target}]. Devuelve fachadas de las partes target
     con su orientación y horas de sol directo en cada fecha. Las medianeras (contacto con otra parte) se omiten. */
  function facades(parts,dates,lat,lon,stepMin=10){
    const edges=[];
    parts.forEach((p,pi)=>{if(p.h>0)for(const poly of p.polygons)for(const r of poly)for(let i=0;i+1<r.length;i++)edges.push([r[i],r[i+1],p.h,pi])});
    const solids=parts.filter(p=>p.h>0);
    const out=[];
    parts.forEach((p,pi)=>{
      if(!p.target||!(p.h>0))return;
      for(const poly of p.polygons)for(const r of poly)for(let i=0;i+1<r.length;i++){
        const a=r[i],b=r[i+1],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
        if(len<2)continue;
        const m=[(a[0]+b[0])/2,(a[1]+b[1])/2];
        let nx=(b[1]-a[1])/len,ny=-(b[0]-a[0])/len;
        if(inside([m[0]+nx*.4,m[1]+ny*.4],poly)){nx=-nx;ny=-ny}
        const probe=[m[0]+nx*.4,m[1]+ny*.4];
        if(solids.some(q=>q.polygons.some(pg=>inside(probe,pg))))continue; // medianera
        const z=p.h/2,azN=(Math.atan2(nx,ny)/rad+360)%360;
        const hours=dates.map(day=>{
          let lit=0;
          for(let k=0;k<1440;k+=stepMin){
            const t=new Date(day.getTime()+k*60000),s=position(t,lat,lon);
            if(s.elevation<=0.5)continue;
            const d=[Math.sin(s.azimuth*rad),Math.cos(s.azimuth*rad)];
            if(d[0]*nx+d[1]*ny<=0.02)continue;
            const tanEl=Math.tan(s.elevation*rad);
            let blocked=false;
            for(const [ea,eb,eh] of edges){
              if(eh<=z)continue;
              const dist=hit(probe,d,ea,eb);
              if(dist<400&&eh>z+dist*tanEl){blocked=true;break}
            }
            if(!blocked)lit+=stepMin;
          }
          return lit/60;
        });
        out.push({part:pi,a,b,length:len,azimuth:azN,orientation:sector(azN),z,hours});
      }
    });
    return out;
  }
  // Resumen por orientación: horas medias ponderadas por longitud de fachada.
  function summary(list){
    const groups={};
    for(const f of list){
      const g=groups[f.orientation]||(groups[f.orientation]={orientation:f.orientation,length:0,sum:f.hours.map(()=>0)});
      g.length+=f.length;f.hours.forEach((h,i)=>g.sum[i]+=h*f.length);
    }
    return sectors.filter(s=>groups[s]).map(s=>({orientation:s,length:groups[s].length,hours:groups[s].sum.map(v=>v/groups[s].length)}));
  }
  /* Vistas: desde cada fachada libre de la finca, a la altura de los ojos (eyeZ, m), se lanzan rayos en un abanico
     de ±60° y se mide a qué distancia aparece la primera edificación más alta que los ojos. Solo ve los edificios que
     publica el Catastro dentro del radio cargado: sin relieve, árboles ni edificios en construcción. */
  function views(parts,eyeZ,range=120){
    const edges=[];
    parts.forEach(p=>{if(p.h>0)for(const poly of p.polygons)for(const r of poly)for(let i=0;i+1<r.length;i++)edges.push([r[i],r[i+1],p.h])});
    const solids=parts.filter(p=>p.h>0),out=[];
    for(const p of parts){
      if(!p.target||!(p.h>0)||eyeZ>p.h+1)continue;
      for(const poly of p.polygons)for(const r of poly)for(let i=0;i+1<r.length;i++){
        const a=r[i],b=r[i+1],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
        if(len<3)continue;
        const m=[(a[0]+b[0])/2,(a[1]+b[1])/2];
        let nx=(b[1]-a[1])/len,ny=-(b[0]-a[0])/len;
        if(inside([m[0]+nx*.4,m[1]+ny*.4],poly)){nx=-nx;ny=-ny}
        const probe=[m[0]+nx*.4,m[1]+ny*.4];
        if(solids.some(q=>q.polygons.some(pg=>inside(probe,pg))))continue; // medianera
        const az=(Math.atan2(nx,ny)/rad+360)%360;
        let best=0,sum=0,n=0;
        for(let k=-60;k<=60;k+=10){
          const t=(az+k)*rad,d=[Math.sin(t),Math.cos(t)];
          let first=range;
          for(const [ea,eb,eh] of edges)if(eh>eyeZ+0.5){const dist=hit(probe,d,ea,eb);if(dist<first)first=dist}
          best=Math.max(best,first);sum+=first;n++;
        }
        out.push({azimuth:az,orientation:sector(az),length:len,open:sum/n,best});
      }
    }
    // Por orientación, la fachada con más vista (media del abanico).
    const by={};
    for(const f of out){const g=by[f.orientation];if(!g||f.open>g.open)by[f.orientation]=f}
    return sectors.filter(s=>by[s]).map(s=>by[s]);
  }
  return {position,facades,summary,views,height,sector,FLOOR};
})();
if(typeof module!=='undefined')module.exports=Solar;
