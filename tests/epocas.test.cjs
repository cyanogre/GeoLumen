// Revisiones por época de construcción: cada año activa solo las normas que le corresponden.
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../app/src/main/assets/epocas.js');
const now=new Date('2026-12-12'),keys=(y,c={})=>E.checks(y,{now,...c}).map(x=>x.key);
test('1965: aluminosis, amianto, plomo, sin tierra, sin aislamiento; IEE solo si es vivienda colectiva',()=>{
  const k=keys(1965,{piso:true});
  for(const x of ['aluminosis','armaduras','amianto','plomo','electricidad_tierra','termica_sin','acustica_sin','iee'])assert.ok(k.includes(x),x);
  assert.ok(!k.includes('electricidad_rebt'));assert.ok(!keys(1965).includes('iee'),'una casa no tiene IEE de comunidad');
});
test('1995: amianto y REBT antiguo, pero no aluminosis, plomo ni falta de norma térmica',()=>{
  const k=keys(1995);
  assert.ok(k.includes('amianto')&&k.includes('electricidad_rebt')&&k.includes('termica_ct79')&&k.includes('acustica_ca'));
  for(const x of ['aluminosis','plomo','termica_sin','iee'])assert.ok(!k.includes(x),x);
});
test('2010: nada de lo anterior; radón solo antes de 2020 y en zona alta; sísmica según intensidad',()=>{
  assert.deepEqual(keys(2010),[]);
  assert.ok(keys(2015,{radonMax:400}).includes('radon'));assert.ok(!keys(2015,{radonMax:200}).includes('radon'));assert.ok(!keys(2021,{radonMax:400}).includes('radon'));
  assert.ok(keys(1960,{int:6}).includes('sismica_sin'));assert.ok(!keys(1960,{int:5}).includes('sismica_sin'));
  assert.ok(keys(1980,{int:7}).includes('sismica_antigua'));assert.ok(!keys(1980,{int:6}).includes('sismica_antigua'));
});
test('cada aviso dice por qué y qué mirar; años absurdos no generan nada',()=>{
  for(const r of E.checks(1930,{now,int:8,radonMax:500,piso:true})){assert.ok(r.why.length>30&&r.check.length>30,r.key)}
  assert.deepEqual(E.checks('abc'),[]);assert.deepEqual(E.checks(3000),[]);
});
