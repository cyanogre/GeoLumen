// Pulso social y ruido por anillos con datos sintéticos.
const test=require('node:test'),assert=require('node:assert/strict');
const Social=require('../app/src/main/assets/social.js'),Sources=require('../app/src/main/assets/sources.js');
const at={lat:40,lon:-3},node=(id,dlat,tags)=>({type:'node',id,lat:at.lat+dlat,lon:at.lon,tags});
test('recuentos por radio y sin duplicados',()=>{
  const els=[node(1,0.001,{shop:'bakery'}),node(1,0.001,{shop:'bakery'}),node(2,0.01,{shop:'bakery'}),node(3,0.001,{amenity:'bar'}),node(4,0.003,{amenity:'bar'}),
    {type:'way',id:5,center:{lat:at.lat+0.002,lon:at.lon},tags:{tourism:'hotel'}},node(6,0.001,{leisure:'playground'})];
  const c=Social.osmCounts({elements:els},at);
  assert.equal(c.comercio.n,1,'111 m dentro, 1,1 km fuera, duplicado una vez');
  assert.equal(c.nocturno.n,1,'el bar a 333 m queda fuera de 250 m');
  assert.equal(c.turismo.n,1);assert.equal(c.familias.n,1);
  assert.equal(Social.osmCounts({},at),null);
});
test('indicadores, perfil y fuentes parciales',()=>{
  const r=Social.read({comercio:{n:100},hosteleria:{n:60},nocturno:{n:0},turismo:{n:0},cultura:{n:0},familias:{n:12},verde:{n:9}},null,null);
  assert.equal(r.items.find(i=>i.key==='vida').level,3);
  assert.match(r.profile,/mucha vida de calle/);assert.match(r.profile,/colegios/);assert.doesNotMatch(r.profile,/ocio nocturno/);
  const w=Social.read(null,Social.geosearch({query:{geosearch:[{title:'A',dist:900},{title:'B',dist:1200}]}}),null);
  assert.deepEqual(w.items.map(i=>i.key),['interes']);assert.equal(w.items[0].text,'1 lugar con artículo en Wikipedia a 1 km');
  assert.equal(Social.geosearch({error:{}}),null,'respuesta no válida no es «cero lugares»');
});
test('ruido: isófona en el punto, lejana, ausente y servicio caído',()=>{
  const t=v=>({ok:true,features:v.map(x=>({lden:String(x),tipo_emiso:'Viario'}))}),no={ok:false,features:[]};
  assert.deepEqual(Sources.noiseRings([t([60,65]),t([60]),t([]),t([])],'lden').levels,[60,65]);
  const far=Sources.noiseRings([t([]),t([]),t([55]),t([55,60])],'lden');assert.equal(far.from,250);assert.equal(far.to,1000);assert.equal(far.min,55);
  assert.deepEqual(Sources.noiseRings([t([]),t([]),t([]),t([])],'lden'),{estado:'lejos',to:2500});
  assert.deepEqual(Sources.noiseRings([no,no,no,no],'lden'),{estado:'error'});
  assert.equal(Sources.noiseRings([no,t([70]),t([70]),t([70])],'lden').from,0,'si falla el anillo interior no se afirma distancia mínima');
});
