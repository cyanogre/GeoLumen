'use strict';
/* Codificador mínimo de teselas vectoriales para las pruebas: convierte elementos tipo Overpass en una tesela z14
   con el esquema OpenMapTiles (capa «poi» y playas en «landcover»). Solo datos sintéticos. */
const Mvt=require('../../app/src/main/assets/mvt.js');
const varint=n=>{const o=[];do{let b=n%128;n=Math.floor(n/128);if(n>0)b|=0x80;o.push(b)}while(n>0);return o};
const key=(f,w)=>varint(f*8+w);
const zz=n=>n<0?-2*n-1:2*n;
const str=(f,s)=>{const b=[...Buffer.from(s,'utf8')];return [...key(f,2),...varint(b.length),...b]};
const msg=(f,b)=>[...key(f,2),...varint(b.length),...b];
const packed=(f,a)=>msg(f,a.flatMap(varint));
// Inverso del esquema: etiqueta OSM → class/subclass de OpenMapTiles.
function omt(t){
  if(t.shop)return {class:'shop',subclass:t.shop};
  if(t.leisure==='pitch')return {class:'pitch',subclass:t.sport||'multi'};
  if(t.highway==='bus_stop')return {class:'bus',subclass:'bus_stop'};
  if(t.railway)return {class:'railway',subclass:t.railway};
  if(t.tourism)return {class:'lodging',subclass:t.tourism};
  const v=t.amenity||t.leisure;return v?{class:v,subclass:v}:null;
}
function encode(elements,tile,opts={}){
  const E=4096,n=2**14,TYPES={node:1,way:2,relation:3};
  const px=(lat,lon)=>[Math.round(((lon+180)/360*n-tile.x)*E),Math.round(((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*n-tile.y)*E)];
  const layers=[];
  const build=(name,feats)=>{
    const keys=[],vals=[],ki=k=>{let i=keys.indexOf(k);if(i<0){keys.push(k);i=keys.length-1}return i},vi=v=>{let i=vals.indexOf(v);if(i<0){vals.push(v);i=vals.length-1}return i};
    const fb=feats.map(f=>{const tags=Object.entries(f.props).flatMap(([k,v])=>[ki(k),vi(v)]);
      return msg(2,[...key(1,0),...varint(f.id),...packed(2,tags),...key(3,0),...varint(f.type),...packed(4,f.geom)])});
    layers.push(msg(3,[...key(15,0),2,...str(1,name),...fb.flat(),...keys.flatMap(k=>str(3,k)),...vals.flatMap(v=>msg(4,str(1,String(v)))),...key(5,0),...varint(E)]));
  };
  const inside=([x,y])=>x>=-64&&x<=E+64&&y>=-64&&y<=E+64;
  const poi=[],lc=[];
  for(const e of elements){
    const lat=e.lat!=null?e.lat:e.center&&e.center.lat,lon=e.lon!=null?e.lon:e.center&&e.center.lon,t=e.tags||{};
    const p=px(lat,lon);if(!inside(p))continue;
    const id=e.id*10+(TYPES[e.type]||1);
    if(t.natural==='beach'){const s=200,r=[[p[0]-s,p[1]-s],[p[0]+s,p[1]-s],[p[0]+s,p[1]+s],[p[0]-s,p[1]+s]];
      const g=[9,zz(r[0][0]),zz(r[0][1]),(3<<3)|2];for(let i=1;i<4;i++)g.push(zz(r[i][0]-r[i-1][0]),zz(r[i][1]-r[i-1][1]));g.push(15);
      lc.push({id,type:3,props:{class:'sand',subclass:'beach',...(t.name?{name:t.name}:{})},geom:g});continue}
    const c=omt(t);if(!c)continue;
    poi.push({id,type:1,props:{...c,...(t.name?{name:t.name}:{})},geom:[9,zz(p[0]),zz(p[1])]});
  }
  build('water',[]);build('poi',poi);if(lc.length)build('landcover',lc);
  return Buffer.from(layers.flat());
}
module.exports={encode,Mvt};
