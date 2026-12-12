'use strict';
/* Teselas vectoriales de OpenStreetMap (esquema OpenMapTiles, servidas por OpenFreeMap) convertidas en elementos con
   la misma forma que devuelve Overpass ({type,id,lat,lon,tags}). Así los servicios cercanos y el pulso de calle no
   dependen de un servidor Overpass público, que en redes móviles limita o rechaza las peticiones por IP compartida.
   Solo se leen las capas «poi» (puntos de interés) y «landcover» (playas). Decodificador protobuf mínimo, sin dependencias. */
const Mvt=(()=>{
  const Z=14;
  // ── Lectura protobuf ──
  function reader(buf){
    const b=buf instanceof Uint8Array?buf:new Uint8Array(buf);let p=0;
    // Los id de OpenMapTiles pasan de 2^32: se suma con multiplicaciones, no con operaciones de bits.
    const varint=()=>{let r=0,m=1,x;do{if(p>=b.length)throw Error('MVT truncado');x=b[p++];r+=(x&0x7f)*m;m*=128}while(x&0x80);return r};
    return {
      get end(){return p>=b.length},
      key(){const k=varint();return [Math.floor(k/8),k%8]},
      varint,
      bytes(){const n=varint();if(p+n>b.length)throw Error('MVT truncado');const s=b.subarray(p,p+n);p+=n;return s},
      skip(w){if(w===0)varint();else if(w===1)p+=8;else if(w===2){const n=varint();p+=n}else if(w===5)p+=4;else throw Error('MVT: tipo '+w);if(p>b.length)throw Error('MVT truncado')},
      f32(){const v=new DataView(b.buffer,b.byteOffset+p,4).getFloat32(0,true);p+=4;return v},
      f64(){const v=new DataView(b.buffer,b.byteOffset+p,8).getFloat64(0,true);p+=8;return v}
    };
  }
  const utf8=s=>new TextDecoder('utf-8').decode(s);
  const zz=n=>n%2?-(n+1)/2:n/2;
  function packed(bytes){const r=reader(bytes),out=[];while(!r.end)out.push(r.varint());return out}
  function value(bytes){
    const r=reader(bytes);let v=null;
    while(!r.end){const [f,w]=r.key();
      if(f===1&&w===2)v=utf8(r.bytes());else if(f===2&&w===5)v=r.f32();else if(f===3&&w===1)v=r.f64();
      else if((f===4||f===5)&&w===0)v=r.varint();else if(f===6&&w===0)v=zz(r.varint());else if(f===7&&w===0)v=!!r.varint();else r.skip(w)}
    return v;
  }
  function layer(bytes,want){
    const r=reader(bytes),feats=[],keys=[],vals=[];let name='',extent=4096;
    while(!r.end){const [f,w]=r.key();
      if(f===1&&w===2){name=utf8(r.bytes());if(want&&!want.includes(name))return null}
      else if(f===2&&w===2)feats.push(r.bytes());else if(f===3&&w===2)keys.push(utf8(r.bytes()));
      else if(f===4&&w===2)vals.push(value(r.bytes()));else if(f===5&&w===0)extent=r.varint();else r.skip(w)}
    if(want&&!want.includes(name))return null;
    const features=feats.map(fb=>{
      const fr=reader(fb);let id=null,type=0,tags=[],geom=[];
      while(!fr.end){const [f,w]=fr.key();
        if(f===1&&w===0)id=fr.varint();else if(f===2&&w===2)tags=packed(fr.bytes());else if(f===3&&w===0)type=fr.varint();
        else if(f===4&&w===2)geom=packed(fr.bytes());else fr.skip(w)}
      const props={};for(let i=0;i+1<tags.length;i+=2){const k=keys[tags[i]];if(k!=null)props[k]=vals[tags[i+1]]}
      return {id,type,props,geom};
    });
    return {name,extent,features};
  }
  /** Capas de una tesela; want limita las que se decodifican. */
  function decode(buf,want){
    const r=reader(buf),out={};
    while(!r.end){const [f,w]=r.key();if(f===3&&w===2){const l=layer(r.bytes(),want);if(l)out[l.name]=l}else r.skip(w)}
    return out;
  }
  /** Comandos de geometría → anillos o puntos en coordenadas de tesela. */
  function rings(geom){
    const out=[];let x=0,y=0,cur=null,i=0;
    while(i<geom.length){const c=geom[i++],cmd=c&7,n=c>>3;
      if(cmd===7){continue}
      for(let k=0;k<n;k++){x+=zz(geom[i++]);y+=zz(geom[i++]);
        if(cmd===1){cur=[[x,y]];out.push(cur)}else if(cmd===2&&cur)cur.push([x,y])}}
    return out;
  }
  // ── Coordenadas ──
  const n=2**Z;
  const tileOf=(lat,lon)=>({x:Math.floor((lon+180)/360*n),y:Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*n)});
  const lonOf=x=>x/n*360-180,latOf=y=>Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI;
  /** Teselas z14 que cubren un cuadrado de ±r metros alrededor del punto. */
  function cover(at,r){
    const dLat=r/111320,dLon=r/(111320*Math.cos(at.lat*Math.PI/180));
    const a=tileOf(at.lat+dLat,at.lon-dLon),b=tileOf(at.lat-dLat,at.lon+dLon),out=[];
    for(let x=a.x;x<=b.x;x++)for(let y=a.y;y<=b.y;y++)out.push({z:Z,x,y});
    return out;
  }
  // ── Esquema OpenMapTiles → etiquetas OSM ──
  const set=s=>new Set(s.split(' '));
  const AMEN=set('hospital clinic doctors dentist pharmacy kindergarten school university college marketplace police fire_station post_office bank atm library restaurant cafe fast_food ice_cream food_court bar pub nightclub biergarten theatre cinema arts_centre community_centre townhall courthouse veterinary');
  const LEIS=set('park garden playground dog_park sports_centre swimming_pool stadium');
  const TOUR=set('hotel hostel guest_house apartment motel museum gallery attraction artwork');
  const RAIL=set('station halt tram_stop');
  const SHOP=set('shop grocery alcohol_shop bakery butcher clothing_store hairdresser laundry music bicycle car jewelry florist mobile_phone furniture art_gallery library');
  function poiTags(p){
    const c=p.class,s=p.subclass,t={};
    if(p.name)t.name=String(p['name:es']||p.name);
    if(c==='pitch'){t.leisure='pitch';if(s)t.sport=s;return t}
    if(!s)return null;
    if(AMEN.has(s))t.amenity=s;
    else if(LEIS.has(s))t.leisure=s;
    else if(TOUR.has(s))t.tourism=s;
    else if(RAIL.has(s))t.railway=s;
    else if(s==='subway'&&c==='railway'){t.railway='station';t.station='subway'}
    else if(s==='bus_stop')t.highway='bus_stop';
    else if(SHOP.has(c))t.shop=s;
    else return null;
    return t;
  }
  const TYPES={1:'node',2:'way',3:'relation'};
  function ref(id,fallback){
    if(Number.isFinite(id)&&id>=10&&TYPES[id%10])return {type:TYPES[id%10],id:Math.floor(id/10)};
    return {type:'mvt',id:fallback};
  }
  const dist2=(a,b)=>{const k=Math.cos(a.lat*Math.PI/180);return ((b.lat-a.lat)**2+((b.lon-a.lon)*k)**2)};
  /** Elementos tipo Overpass de una tesela ya decodificada. */
  function elements(layers,t,at){
    const out=[];
    const P=(l,[px,py])=>({lat:latOf(t.y+py/l.extent),lon:lonOf(t.x+px/l.extent)});
    const poi=layers.poi;
    if(poi)poi.features.forEach((f,i)=>{
      const tags=poiTags(f.props);if(!tags)return;
      const pts=rings(f.geom);if(!pts.length)return;
      const ll=P(poi,pts[0][0]);
      out.push({...ref(f.id,t.x+'/'+t.y+'/p'+i),...ll,tags});
    });
    const lc=layers.landcover;
    if(lc&&at)lc.features.forEach((f,i)=>{
      if(f.props.subclass!=='beach')return;
      let best=null,bd=Infinity;
      for(const ring of rings(f.geom))for(const q of ring){const ll=P(lc,q),d=dist2(at,ll);if(d<bd){bd=d;best=ll}}
      if(!best)return;
      const tags={natural:'beach'};if(f.props.name)tags.name=String(f.props.name);
      out.push({...ref(f.id,t.x+'/'+t.y+'/b'+i),center:best,tags});
    });
    return out;
  }
  /** Une los elementos de varias teselas: un mismo objeto aparece en el borde de las vecinas. La playa se queda con
      el punto más cercano de todas. */
  function merge(lists,at){
    const byId=new Map();
    for(const l of lists)for(const e of l){const k=e.type+'/'+e.id,o=byId.get(k);
      if(!o){byId.set(k,e);continue}
      if(e.center&&o.center&&at&&dist2(at,e.center)<dist2(at,o.center))byId.set(k,e)}
    return [...byId.values()];
  }
  /** Distancia en metros desde el punto hasta el borde más cercano del conjunto de teselas (lo que cubre de verdad). */
  function reach(at,tiles){
    const xs=tiles.map(t=>t.x),ys=tiles.map(t=>t.y);
    const W=lonOf(Math.min(...xs)),E=lonOf(Math.max(...xs)+1),N=latOf(Math.min(...ys)),S=latOf(Math.max(...ys)+1);
    const k=111320,c=Math.cos(at.lat*Math.PI/180);
    return Math.min((at.lon-W)*k*c,(E-at.lon)*k*c,(N-at.lat)*k,(at.lat-S)*k);
  }
  return {decode,rings,cover,tileOf,lonOf,latOf,poiTags,elements,merge,reach,Z};
})();
if(typeof module!=='undefined')module.exports=Mvt;
