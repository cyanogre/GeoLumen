'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {encode,Mvt}=require('./lib/mvt-encode.cjs');
const Sources=require('../app/src/main/assets/sources.js'),Social=require('../app/src/main/assets/social.js');
const osm=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/osm.json')));
const at={lat:40.0002,lon:-2.9998};

test('una tesela sintética da los mismos servicios que Overpass', ()=>{
  const tiles=Mvt.cover(at,1600);
  assert.ok(tiles.length>=4&&tiles.length<=9);
  assert.ok(Mvt.reach(at,tiles)>=1600);
  const els=Mvt.merge(tiles.map(t=>Mvt.elements(Mvt.decode(encode(osm.elements,t),['poi','landcover']),t,at)),at);
  const p=Sources.parseOsm({elements:els},at),o=Sources.parseOsm(osm,at);
  const near=(r,k)=>r.items.find(i=>i.kind===k);
  for(const k of ['farmacia','colegio','bus','super']){
    assert.equal(near(p,k).name,near(o,k).name,k);
    assert.ok(Math.abs(near(p,k).distance-near(o,k).distance)<3,k+' a la misma distancia');
    assert.equal(near(p,k).osm,near(o,k).osm,'el enlace a OSM se conserva');
  }
  // El pulso de calle sale igual con las teselas que con las dos consultas de Overpass.
  assert.deepEqual(Social.osmCounts({elements:els},at),Social.osmCounts(osm,at));
});

test('ids grandes, tipos de valor y elementos repetidos en teselas vecinas', ()=>{
  const big=[{type:'node',id:9876543210,lat:at.lat,lon:at.lon,tags:{amenity:'pharmacy',name:'Ñ'}}];
  const t=Mvt.tileOf(at.lat,at.lon),tile={z:14,...t};
  const L=Mvt.decode(encode(big,tile));
  assert.equal(L.poi.features[0].id,98765432101);
  const e=Mvt.elements(L,tile,at);
  assert.equal(e[0].type,'node');assert.equal(e[0].id,9876543210);assert.equal(e[0].tags.name,'Ñ');
  assert.ok(Math.abs(e[0].lat-at.lat)<1e-4&&Math.abs(e[0].lon-at.lon)<1e-4);
  assert.equal(Mvt.merge([e,e],at).length,1);
});

test('esquema OpenMapTiles: lo que no es un servicio no se convierte', ()=>{
  assert.deepEqual(Mvt.poiTags({class:'hospital',subclass:'clinic'}),{amenity:'clinic'});
  assert.deepEqual(Mvt.poiTags({class:'grocery',subclass:'supermarket',name:'Súper'}),{name:'Súper',shop:'supermarket'});
  assert.deepEqual(Mvt.poiTags({class:'library',subclass:'books'}),{shop:'books'});
  assert.deepEqual(Mvt.poiTags({class:'pitch',subclass:'padel'}),{leisure:'pitch',sport:'padel'});
  assert.deepEqual(Mvt.poiTags({class:'railway',subclass:'subway'}),{railway:'station',station:'subway'});
  assert.equal(Mvt.poiTags({class:'parking',subclass:'parking'}),null);
  assert.equal(Mvt.poiTags({class:'office',subclass:'lawyer'}),null);
  assert.equal(Mvt.poiTags({class:'information'}),null);
});

test('playas: polígono de landcover reducido a su punto más cercano', ()=>{
  const b=[{type:'way',id:7,lat:40.003,lon:-2.9998,tags:{natural:'beach',name:'Playa Sintética'}}];
  const t=Mvt.tileOf(40.003,-2.9998),tile={z:14,...t};
  const e=Mvt.elements(Mvt.decode(encode(b,tile),['poi','landcover']),tile,at);
  const p=Sources.parseOsm({elements:e},at);
  assert.equal(p.items[0].kind,'playa');assert.equal(p.items[0].name,'Playa Sintética');
  assert.ok(p.items[0].distance<Sources.distance(at,{lat:40.003,lon:-2.9998}),'el borde está más cerca que el centro');
});

test('una tesela truncada no se da por buena', ()=>{
  const t=Mvt.tileOf(at.lat,at.lon),buf=encode(osm.elements,{z:14,...t});
  assert.throws(()=>Mvt.decode(buf.subarray(0,buf.length-5)),/truncado/);
});
