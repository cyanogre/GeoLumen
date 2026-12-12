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
test('INE: sección censal frente a municipio, secreto estadístico y evolución',()=>{
  const ine=Social.parseIne(require('./fixtures/ine.json'));
  assert.equal(ine.seccion.code,'9900101001');assert.equal(ine.seccion.ind.rentaPersona,16500.5);
  assert.equal(ine.municipio.ind.menores,17);assert.equal(ine.previo.periodo,'2022');
  const c=Social.census(ine),row=k=>c.rows.find(r=>r.key===k);
  assert.match(row('renta').value,/^16\.501 € \(\+18 % frente a Villa Sintética\)$/);
  assert.match(row('evolucion').value,/\+13 % entre 2022 y 2024/);
  assert.deepEqual(c.tags.map(t=>t.key),['renta_alta','al_alza','familias','joven']);
  assert.ok(!c.hidden,'el dato oculto del fixture no es uno de los que se usan');
  const j=JSON.parse(JSON.stringify(require('./fixtures/ine.json')));j.results[1].attributes.dato3='Null';
  const h=Social.census(Social.parseIne(j));
  assert.ok(h.hidden,'un indicador usado y oculto por secreto estadístico se señala');
  assert.ok(!h.rows.some(r=>r.key==='bajo7500'),'y no se rellena');
});
test('INE: solo municipio, vacío o respuesta rara',()=>{
  const j=require('./fixtures/ine.json'),only={results:j.results.filter(r=>r.layerName==='ADRH_municipios_t')};
  const c=Social.census(Social.parseIne(only));
  assert.equal(c.section,false);assert.equal(c.rows.find(r=>r.key==='renta').value,'14.000 €');
  assert.ok(!c.rows.some(r=>r.key==='evolucion'));
  assert.deepEqual(Social.parseIne({results:[]}),{ok:true,empty:true});
  assert.equal(Social.parseIne({error:{code:500}}),null);assert.equal(Social.census(null),null);
});
test('inmueble: puerta y planta fuera de la búsqueda, portal y preselección',()=>{
  assert.deepEqual(Sources.unitHint('pintor francisco ribalta 3 puerta 6'),{q:'pintor francisco ribalta 3',hint:{door:'6'}});
  assert.deepEqual(Sources.unitHint('Calle Mayor 5, 2º 3ª, Madrid'),{q:'Calle Mayor 5, Madrid',hint:{floor:'2',door:'3'}});
  assert.deepEqual(Sources.unitHint('plaza españa 1').hint,{});
  assert.equal(Sources.streetOf('CALLE PINTOR FRANCISCO RIBALTA 3, Massamagrell','CALLE'),'PINTOR FRANCISCO RIBALTA');
  const units=Sources.parseDnp(require('./fixtures/dnp-portales.json')).units;
  let m=Sources.matchUnits(units,{street:'FICTICIA',number:'3',door:'6'});
  assert.equal(m.groups,3);assert.equal(m.portal.length,4);
  assert.equal(m.best.rc,'0000002BB0000B0005XY','vivienda antes que local con la misma puerta');
  assert.deepEqual(m.alternatives.map(u=>u.uso),['Comercial']);
  m=Sources.matchUnits(units,{street:'FICTICIA',number:'3',door:'6',floor:'0'});assert.equal(m.best.uso,'Comercial');
  m=Sources.matchUnits(units,{street:'FICTICIA',number:'3',door:'9'});assert.ok(m.missing);assert.equal(m.best,null);
  m=Sources.matchUnits(units,{street:'INVENTADA',number:'12'});assert.equal(m.portal.length,2);assert.equal(m.best,null);
  assert.equal(Sources.matchUnits(units,null).portal.length,0);
});

test('INE: sin evolución si la sección cambió de código entre años', () => {
  const S = require('../app/src/main/assets/social.js');
  const lay = (n, code, per, renta) => ({ layerName: n, attributes: { CUSEC: code, periodo: per, NMUN: 'Villa', indicador1: 'Renta neta media por persona', dato1: renta } });
  const j = { results: [lay('ADRH_secciones_t', '0000101001', '2024', '20000'), lay('ADRH_secciones_t-2', '0000101009', '2022', '15000'),
    { layerName: 'ADRH_municipios_t', attributes: { CUMUN: '00001', periodo: '2024', NMUN: 'Villa', indicador1: 'Renta neta media por persona', dato1: '18000' } }] };
  const c = S.census(S.parseIne(j));
  assert.ok(c && !c.rows.some(r => r.key === 'evolucion'));
});

test('Censo y pisos turísticos: filas, densidad y etiquetas', () => {
  const S = require('../app/src/main/assets/social.js');
  const c = S.parseCenso(JSON.parse(require('fs').readFileSync(__dirname + '/fixtures/censo.json', 'utf8')));
  const v = S.parseVut(JSON.parse(require('fs').readFileSync(__dirname + '/fixtures/vut.json', 'utf8')));
  assert.equal(v.units, 3); assert.equal(v.plazas, 12);
  const p = S.people(c, { building: v, dwellings: 10, town: { total: 150 } });
  const row = k => p.rows.find(r => r.key === k);
  assert.match(row('personas').value, /\+9 % desde 2024/);
  assert.equal(Math.round(row('densidad').sec), 12000);
  assert.match(row('vut_edificio').value, /3 registrados de 10/);
  assert.ok(p.tags.some(t => t.key === 'turistico'));
  assert.equal(S.people(S.parseCenso({ results: [] }), null), null);
});
