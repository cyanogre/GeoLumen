// Conclusiones, regiones, lector MapServer y PDF del informe con datos sintéticos.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const A='../app/src/main/assets/';
const PDF=require(A+'pdf.js'),Informe=require(A+'informe.js'),Facts=require(A+'facts.js'),Cn=require(A+'conclusiones.js'),Regiones=require(A+'regiones.js'),Sources=require(A+'sources.js');
const fx=f=>fs.readFileSync(path.join(__dirname,'fixtures',f),'utf8');
const F=(s,l,v,lv,data)=>Facts.fact(s,l,v,lv,{source:'Fuente sintética',data});

test('trayectorias SVG: arcos a cúbicas y comandos relativos',()=>{
  const c=PDF.svgPath('M0 0 a10 10 0 1 0 20 0 a10 10 0 1 0 -20 0 Z');
  assert.equal(c.filter(x=>x[0]==='C').length,4);
  const last=c[c.length-2];assert.ok(Math.abs(last[5])<1e-9&&Math.abs(last[6])<1e-9,'cierra en el origen');
  assert.deepEqual(PDF.svgPath('M1 2 h3 v4 l-1 1 z').map(x=>x.slice(0,3)),[['M',1,2],['L',4,2],['L',4,6],['L',3,7],['Z']]);
});
test('conclusiones: zona inundable es importante, sin dato se declara y no se inventa',()=>{
  const facts=[F('riesgos','Inundación fluvial','Dentro de T100','oficial',{T:100}),F('riesgos','Ruido Ln','Consúltalo en el visor oficial','desconocido'),
    F('riesgos','Peligrosidad sísmica','Intensidad VII','modelo',{int:7})];
  const c=Cn.build(facts,[]);
  assert.ok(c.items.some(i=>i.tone==='riesgo'&&/inundable/.test(i.title)));
  assert.ok(c.items.some(i=>i.tone==='desconocido'&&/ruido ln/i.test(i.text)));
  assert.match(c.summary,/VII/);
  for(const i of c.items)assert.match(i.title,/^[A-ZÁÉÍÓÚÑ0-9]/,'empieza en mayúscula');
  assert.ok(!c.items.some(i=>/sin riesgo|libre de riesgo/i.test(i.text)),'no afirma ausencia de riesgo');
});
test('regiones: fuentes por provincia, foral y municipios filtrados',()=>{
  assert.equal(Regiones.sources('46').regional.length,4);
  assert.equal(Regiones.sources('28').regional.length,0);
  assert.ok(!Regiones.sources('31').national.some(s=>s.key==='catastro'),'Navarra tiene catastro foral');
  const m=Regiones.municipalities([{type:'Municipio',address:'A',provinceCode:'46',muniCode:'46186'},{type:'Municipio',address:'B',provinceCode:'12',muniCode:'12001'},{type:'calle',provinceCode:'46',muniCode:'46001'}],'46');
  assert.deepEqual(m.map(x=>x.code),['46186']);
  const b=Regiones.bounds('MULTIPOLYGON(((-0.43 39.42,-0.41 39.42,-0.41 39.44,-0.43 39.44,-0.43 39.42)))');
  assert.ok(Math.abs(b.center.lat-39.43)<1e-9&&Math.abs(b.center.lon+0.42)<1e-9);
  assert.equal(Regiones.inValencia(39.47,-0.37),true);assert.equal(Regiones.inValencia(40.41,-3.7),false);
});
test('MapServer texto: rasgos, sin resultados y respuesta ajena',()=>{
  const r=Sources.parseMapserver(fx('icv-plan.txt'));assert.equal(r.ok,true);assert.equal(r.features[0].clas_suelo,'SU');
  const n=Sources.parseMapserver(fx('icv-lotup.txt'));assert.equal(n.ok,true);assert.equal(n.features.length,0);
  assert.equal(Sources.parseMapserver('<html>error</html>').ok,false,'una página de error no es «sin resultados»');
});
function report(geom){
  const facts=[F('inmueble','Referencia catastral','1234501YJ2713S0001AB','contrastado'),F('riesgos','Inundación fluvial','Dentro de T100','oficial',{T:100})];
  return {title:'Calle Sintética 3',place:'Calle Sintética 3',coords:'Lat 39.47, lon -0.376',rc:'1234501YJ2713S0001AB',zone:'Paiporta (Valencia)',created:new Date('2026-12-11T10:00:00Z'),
    count:facts.length,notes:'Visita el sábado',facts,warnings:[{severity:'aviso',section:'inmueble',text:'Aviso sintético'}],conclusions:Cn.build(facts,[]),geom,
    options:{conclusions:true,warnings:true,plan:true,legend:true,sources:true},levels:Facts.LEVELS,sections:Facts.SECTIONS};
}
test('informe PDF: estructura, portada con finca, memoria y numeración',()=>{
  const k=Math.cos(39.47*Math.PI/180),ll=(x,y)=>[-0.376+x/(111320*k),39.47+y/110574],rect=(x,y,w,d)=>[[[ll(x,y),ll(x+w,y),ll(x+w,y+d),ll(x,y+d),ll(x,y)]]];
  const geom={at:{lat:39.47,lon:-0.376},rc:'1234501YJ2713S',parcel:{polygons:rect(-10,-10,20,20)},parts:[{rc:'1234501YJ2713S',floors:4,target:true,polygons:rect(-6,-6,12,12)},{rc:'X',floors:null,target:false,polygons:rect(14,0,8,8)}]};
  const bin=Informe.build(report(geom));
  assert.ok(bin.startsWith('%PDF-1.4'));assert.ok(bin.trimEnd().endsWith('%%EOF'));
  const xref=Number(bin.match(/startxref\n(\d+)/)[1]);assert.equal(bin.slice(xref,xref+4),'xref','tabla xref en su sitio');
  for(const s of ['(FINCA SELECCIONADA)','(Ref. catastral 1234501YJ2713S0001AB)','(MEMORIA)','(Visita el s\\341bado)','(LIMITACIONES)','(Hoja 2 de '])assert.ok(bin.includes(s),s);
  const sin=Informe.build(report(null));
  assert.ok(sin.includes('(PUNTO CONSULTADO)')&&!sin.includes('(FINCA SELECCIONADA)'),'sin geometría no se señala una finca');
  assert.ok(sin.includes('No representa la finca real'));
  assert.equal(Informe.scene(null).real,false);
});
test('conclusiones: el planeamiento solo se recomienda para casa, obra nueva, solar o suelo no urbano',()=>{
  const now=new Date('2026-12-12');
  const base=[F('urbanismo','Planeamiento general vigente','PGOU','modelo',{year:1985}),F('urbanismo','Clase de suelo','Suelo urbano','modelo')];
  const piso=Cn.build([...base,F('inmueble','Tipo de finca','Parcela con varios inmuebles (division horizontal)','oficial'),F('inmueble','Año de construcción',1975,'oficial',{year:1975})],[],{now});
  assert.ok(!piso.items.some(i=>i.section==='urbanismo'),'piso existente en suelo urbano: sin aviso');
  const casa=Cn.build([...base,F('inmueble','Tipo de finca','Parcela construida sin división horizontal','oficial'),F('inmueble','Año de construcción',1975,'oficial',{year:1975})],[],{now});
  assert.ok(casa.items.some(i=>/Plan general de 1985/.test(i.title)));
  const nueva=Cn.build([...base,F('inmueble','Tipo de finca','Parcela con varios inmuebles (division horizontal)','oficial'),F('inmueble','Año de construcción',2025,'oficial',{year:2025})],[],{now});
  assert.ok(nueva.items.some(i=>/obra nueva/.test(i.text)));
  const rural=Cn.build([F('urbanismo','Clase de suelo','Suelo rural','modelo'),F('inmueble','Inmuebles en la parcela','4','oficial')],[],{now});
  assert.ok(rural.items.some(i=>/no urbanizable o rural/.test(i.title)));
});
