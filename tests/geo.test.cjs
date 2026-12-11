const test = require('node:test');
const assert = require('node:assert/strict');
const geo = require('../app/src/main/assets/geo.js');
test('Coordenadas y límites aproximados del visor',()=>{
  assert.equal(geo.coordinates('39.46, -0.37').lon,-0.37);
  assert.equal(geo.coordinates('28.1 -15.4').lat,28.1);
  assert.equal(geo.coordinates('91, 4'),null);
  assert.equal(geo.coordinates('Valencia'),null);
  assert.equal(geo.valid(null,2),false);
});
test('Proyección Web Mercator y transformación inversa',()=>{
  const center=geo.project(39.4699,-0.3763);
  assert.ok(Math.abs(center[0]+41890)<1 && Math.abs(center[1]-4789206)<1);
  const [lat,lon]=geo.degrees(center);
  assert.ok(Math.abs(lat-39.4699)<1e-8 && Math.abs(lon+0.3763)<1e-8);
});
test('El fondo histórico y la capa T100 comparten encuadre',()=>{
  const center=geo.project(39.4699,-0.3763);
  const a=new URL(geo.mapUrl(center,900,null,true));
  const b=new URL(geo.mapUrl(center,900,'agua:Zi_laminas_q100',false));
  assert.equal(a.searchParams.get('BBOX'),b.searchParams.get('BBOX'));
  assert.equal(a.searchParams.get('LAYERS'),'AMS_1956-1957');
  assert.equal(b.searchParams.get('FORMAT'),'image/png');
  assert.equal(b.searchParams.get('LAYERS'),'agua:Zi_laminas_q100');
  assert.equal(a.protocol,'https:');
});
