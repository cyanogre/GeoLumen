const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const C=require('../app/src/main/assets/catastro.js');
const Geo=require('../app/src/main/assets/geo.js');
const fx=f=>fs.readFileSync(path.join(__dirname,'fixtures',f),'latin1');
test('Consulta_RCCOOR: referencia encontrada, sin referencia y respuesta extraña',()=>{
  const ok=C.parseRc({Consulta_RCCOORResult:{control:{cucoor:1},coordenadas:{coord:[{pc:{pc1:'0000001',pc2:'AA0000A'},geo:{xcen:'-2.9998',ycen:'40.0002',srs:'EPSG:4326'},ldt:'CL FICTICIA 1'}]}}});
  assert.equal(ok.ok,true);assert.equal(ok.rc,'0000001AA0000A');
  assert.equal(ok.lon,-2.9998);assert.equal(ok.lat,40.0002); // xcen es longitud
  const none=C.parseRc({Consulta_RCCOORResult:{control:{cuerr:1},lerr:[{cod:'16',des:'PARA ESAS COORDENADAS NO HAY REFERENCIA DISPONIBLE'}]}});
  assert.equal(none.ok,false);assert.equal(none.none,true);
  assert.equal(C.parseRc({}).ok,false);
  assert.equal(C.parseRc({Consulta_RCCOORResult:{coordenadas:{coord:[{pc:{pc1:'<script>',pc2:''}}]}}}).ok,false);
});
test('Parcela con hueco: ejes invertidos a [lon,lat] y el patio queda fuera',()=>{
  const [p]=C.parseParcels(fx('parcela-hueco.xml'));
  assert.equal(p.rc,'0000001AA0000A');assert.equal(p.area,1500);
  assert.equal(p.polygons.length,1);assert.equal(p.polygons[0].length,2);
  assert.deepEqual(p.polygons[0][0][1],[-2.9995,40]);
  const to=Geo.local(40.0002,-2.9998);
  const poly=p.polygons[0].map(r=>r.map(to));
  assert.equal(Geo.inPolygon(to([-2.99995,40.00005]),poly),true);
  assert.equal(Geo.inPolygon(to([-2.9998,40.0002]),poly),false,'punto en el patio');
  assert.equal(Geo.inPolygon(to([-2.9990,40.0002]),poly),false,'punto fuera');
  const area=Geo.polygonArea(poly);
  assert.ok(area>1500&&area<1650,'área '+area); // 44,5 m × 42,7 m − patio
});
test('Edificios: plantas, plantas ausentes y referencia por parte',()=>{
  const b=C.parseBuildings(fx('edificios.xml'));
  assert.equal(b.length,2);
  assert.equal(b[0].rc,'0000001AA0000A');assert.equal(b[0].floors,4);
  assert.equal(b[1].floors,null);
});
test('Excepciones del servicio y validación de referencias',()=>{
  assert.deepEqual(C.parseParcels('<ExceptionReport><Exception/></ExceptionReport>'),[]);
  assert.deepEqual(C.parseBuildings(''),[]);
  assert.equal(C.validRc('0000001AA0000A'),true);
  assert.equal(C.validRc('0000001AA0000A0001BC'),true);
  assert.equal(C.validRc('0000001aa0000a'),false);
  assert.equal(C.validRc('../../etc'),false);
});
test('Pista de catastro foral solo como aproximación',()=>{
  assert.equal(C.foral(43.263,-2.935),'País Vasco');
  assert.equal(C.foral(42.81,-1.64),'Navarra');
  assert.equal(C.foral(39.47,-0.37),'');
});
