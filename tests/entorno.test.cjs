'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const VC = require('../app/src/main/assets/entorno.js');
const ciudades = [
  // ciudad, lat, lon, PGA interpolada, K
  ['Madrid',40.42010,-3.70582,0.01,1],
  ['Granada',37.17646,-3.59773,0.25,1],
  ['Bilbao',43.26269,-2.93819,0.04,1],
  ['Santa Cruz de Tenerife',28.4636,-16.2518,0.08,1],
  ['Palma',39.57,2.65,0.04,1],
  ['Ceuta',35.888,-5.314,0.09,1.1],
  ['Melilla',35.292,-2.938,0.16,1],
  ['Lugo',43.009,-7.56,0.06,1]
];
const casos = [
  [1,'ign',50], [2,'ign',50], [2,'ln',50], [2,'lden',50],
  [1,'ln',50], [1,'ln',101], [0,'ln',50]
];
if (process.argv[2] === '--urls') {
  for (const [i,id,lado] of casos) {
    const [ciudad,lat,lon] = ciudades[i];
    console.log(ciudad,id,lado,VC.consulta(id,lat,lon,lado));
  }
  process.exit(0);
}
const ok = (...features) => ({ok:true, features});
const f = VC.sismos(ok({int0475:'8'}, {pga0475:'0.24'}, {ine_mun:'18087',aceleracion:'0.23'}));
assert.equal(f.intensidad475.valor,8);
assert.equal(f.pgaZonalG.valor,0.24);
assert.equal(f.abMunicipalG.valor,0.23);
for (const x of ['null',null,undefined,'',' ', 'sin dato']) {
  assert.equal(VC.sismos(ok({aceleracion:x})).abMunicipalG.valor,null);
}
assert.equal(VC.sismos(ok({int0475:'5'}, {int0475:'6'})).intensidad475.estado,'limite');
assert.equal(VC.sismos(ok({ine_mun:'1',aceleracion:'0.04'},{ine_mun:'2',aceleracion:'0.05'})).abMunicipalG.estado,'limite');
assert.equal(VC.sismos(ok(...Array(9).fill({int0475:'5'}))).estado,'parcial');
assert.equal(VC.sismos(ok()).estado,'sin_dato');
assert.equal(VC.sismos({ok:false}).estado,'error');
const ruido = ok({tipo_emiso:'Viario',fase_end:'3ªFASE',ln:'50'}, {tipo_emiso:'Total',ln:'55'});
assert.deepEqual(VC.isofonas(ruido,'ln').lineas.map(l=>l.db),[50,55]);
assert.equal(VC.isofonas(ruido,'ln').nivelViviendaDb,null);
assert.equal(VC.isofonas(ruido,'lden').estado,'sin_dato');
assert.equal(VC.isofonas(ok({lden:'70'}),'ln').lineas.length,0);
assert.equal(VC.isofonas(ok(),'ln').estado,'sin_coincidencias');
assert.equal(VC.isofonas({ok:false},'ln').estado,'error');
assert.equal(VC.isofonas(ok(...Array(60).fill({ln:'50'})),'ln').estado,'parcial');
assert.throws(()=>VC.consulta('externo',40,-3));
assert.throws(()=>VC.consulta('ign',0,0));
assert.throws(()=>VC.prepararRejilla('<html>503</html>'));
const a=VC.consulta('ln',37.17646,-3.59773), b=VC.consulta('ln',37.17646,-3.59773,101);
assert.notEqual(a,b);
assert.equal(a.replace(/BBOX=[^&]+/,''),b.replace(/BBOX=[^&]+/,''));
const muestra=VC.prepararRejilla('-3;40;0.12;1.0\n-3;40.1;0.08;1.2');
assert.equal(muestra.interpolar(40.05,-2.99),null);
assert.deepEqual(muestra.interpolar(40.05,-3),{pgaInterpoladaG:0.1,k:1.1});
assert.deepEqual(muestra.interpolar(40,-3),{pgaInterpoladaG:0.12,k:1});
console.log('OK · tipos de dato, límites, consulta WMS, ruido y rejilla de prueba');
if (process.argv[2]) {
  const texto = fs.readFileSync(process.argv[2],'utf8');
  const g=VC.prepararRejilla(texto);
  assert.equal(g.nodos,7047,'Comprobar si el IGN ha actualizado la rejilla');
  for(const [ciudad,lat,lon,pgaInterpoladaG,k] of ciudades) {
    assert.deepEqual(g.interpolar(lat,lon),{pgaInterpoladaG,k},ciudad);
    console.log('OK ·',ciudad);
  }
  assert.equal(g.interpolar(30.7,-9.6),null);
  assert.deepEqual(g.interpolar(35.2,-3),{pgaInterpoladaG:0.16,k:1});
  assert.deepEqual(g.interpolar(39.5,-0.3254),{pgaInterpoladaG:0.10,k:1});
}
