const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const S=require('../app/src/main/assets/sources.js');
const F=require('../app/src/main/assets/facts.js');
const E=require('../app/src/main/assets/economia.js');
const fx=f=>fs.readFileSync(path.join(__dirname,'fixtures',f),'utf8');
test('DNPRC: lista de inmuebles y ficha de un inmueble, sin titulares',()=>{
  const list=S.parseDnp(JSON.parse(fx('dnp-lista.json')));
  assert.equal(list.units.length,2);
  assert.equal(list.units[1].rc,'0000001AA0000A0002YY');assert.equal(list.units[1].uso,'Residencial');
  assert.equal(list.units[1].superficie,95);assert.equal(list.units[1].floor,'02');assert.equal(list.units[1].provinceCode,'28');
  const one=S.parseDnp(JSON.parse(fx('dnp-inmueble.json')));
  assert.equal(one.unit.year,1975);assert.match(one.finca.type,/division horizontal/);
  assert.equal(one.constructions.length,2);
  assert.equal(S.sedeUrl(one.finca.viewer),one.finca.viewer);
  assert.equal(S.sedeUrl('https://evil.example/Cartografia/mapa.aspx?x=1'),'');
  assert.ok(!JSON.stringify(one).match(/titular|nif|nombre/i));
  assert.equal(S.parseDnp({consulta_dnprcResult:{lerr:[{des:'NO EXISTE'}]}}).ok,false);
});
test('GetFeatureInfo en texto: atributos del estudio, sin intersección y respuesta inválida',()=>{
  const r=S.parseInfo(fx('inund-t100.txt'));
  assert.equal(r.ok,true);assert.equal(r.features.length,1);
  assert.equal(r.features[0].rio,'Arroyo Sintético');assert.equal(r.features[0].the_geom,undefined);
  assert.deepEqual(S.parseInfo('no features were found\n'),{ok:true,features:[]});
  assert.equal(S.parseInfo('<html>error</html>').ok,false,'una página de error no se confunde con «sin intersección»');
  assert.equal(S.parseInfo(fx('sismo.txt')).features[0].int0475,'7');
});
test('SIU identify y OpenStreetMap',()=>{
  assert.equal(S.parseIdentify(JSON.parse(fx('siu-plan.json'))).features[0].FechaFigura,'1985');
  assert.equal(S.parseIdentify({error:{code:500}}).ok,false);
  const o=S.parseOsm(JSON.parse(fx('osm.json')),{lat:40.0002,lon:-2.9998});
  assert.equal(o.items.length,5,'el banco no es una categoría');
  assert.equal(o.items[0].kind,'bus');
  const h=o.items.find(i=>i.kind==='hospital');
  assert.ok(Math.abs(h.distance-2201)<5,'distancia '+h.distance);
  assert.equal(S.osmUrl(h.osm),'https://www.openstreetmap.org/way/2');
  assert.equal(S.osmUrl('way/2/../x'),'');
  assert.equal(S.walk(750),13);
});
test('Hechos: niveles cerrados y cruces entre fuentes',()=>{
  assert.throws(()=>F.fact('inmueble','x','y','fiable'));
  const w=F.checks({rcCarto:'0000001AA0000A0001XX',rcCoord:'0000002AA0000A',insideParcel:false,cartoName:'CALLE FICTICIA 3',dnpNumber:'0001',
    singleUnit:true,dnpSurface:300,volumeSurface:100,planYear:1985,now:new Date('2026-12-11'),osmTotal:4,osmStale:3,failed:[{section:'riesgos',text:'caído'}]});
  const sev=w.map(x=>x.severity+':'+x.section);
  assert.ok(sev.includes('conflicto:inmueble'));
  assert.equal(w.filter(x=>x.section==='inmueble'&&x.severity==='aviso').length,3);
  assert.ok(sev.includes('info:urbanismo'));assert.ok(sev.includes('info:entorno'));assert.ok(sev.includes('aviso:riesgos'));
  assert.deepEqual(F.checks({rcCarto:'0000001AA0000A0001XX',rcCoord:'0000001AA0000A',insideParcel:true,cartoName:'CALLE 1',dnpNumber:'1'}),[]);
  const facts=[F.fact('riesgos','Radón','P90 101–200','modelo',{source:'CSN'}),F.fact('entorno','Farmacia','100 m','colaborativo',{source:'OSM'})];
  const t=F.textReport({title:'t',place:'p',coords:'c',created:new Date()},['riesgos'],facts,w);
  assert.match(t,/≈ Radón: P90 101–200 \(CSN\)/);assert.doesNotMatch(t,/Farmacia/);assert.match(t,/caído/);
  assert.deepEqual(F.counts(facts).modelo,1);
});
test('Economía: cuota, impuestos, avisos y región por provincia',()=>{
  near(E.payment(200000,3,30),843.21,0.01);
  assert.equal(E.payment(120000,0,10),1000);
  assert.equal(E.region('46'),'CV');assert.equal(E.region('28'),'MAD');assert.equal(E.region('48'),'PV');assert.equal(E.region('99'),'');
  const e=E.estimate({price:200000,itp:6,savings:20000,rate:3,years:30,income:2000,surface:100});
  assert.equal(e.taxes,12000);assert.equal(e.perM2,2000);
  assert.equal(e.notary,600);assert.equal(e.registry,400);
  near(e.principal,200000+12000+600+400+350+400-20000,0.001);
  assert.ok(e.warnings.some(w=>/80 %/.test(w)));assert.ok(e.warnings.some(w=>/35 %/.test(w)));assert.ok(E.estimate({price:200000,itp:6,savings:5000}).warnings.some(w=>/ahorros/.test(w)));
  const n=E.estimate({price:300000,isNew:true,iva:10,ajd:1.5,savings:400000});
  assert.equal(n.taxes,34500);assert.equal(n.principal,0);assert.equal(n.monthly,0);
});
function near(a,b,t){assert.ok(Math.abs(a-b)<=t,a+' ≉ '+b)}
