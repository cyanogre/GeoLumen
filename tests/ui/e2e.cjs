/* Prueba de interfaz en Chromium con respuestas simuladas (datos sintéticos, sin red).
   Uso: node tests/ui/e2e.cjs [carpeta-capturas] */
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'../../app/src/main/assets'),fx=f=>fs.readFileSync(path.join(__dirname,'../fixtures',f));
const shots=process.argv[2];
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkqPhfDwAE/gJ/1n2nLwAAAABJRU5ErkJggg==','base64');
const mime={html:'text/html',css:'text/css',js:'application/javascript'};
const rcJson=(rc,lat,lon)=>JSON.stringify({Consulta_RCCOORResult:{control:{cucoor:1},coordenadas:{coord:[{pc:{pc1:rc.slice(0,7),pc2:rc.slice(7,14)},geo:{xcen:lon,ycen:lat},ldt:'CL FICTICIA 1'}]}}});
(async()=>{
  const browser=await chromium.launch(),page=await browser.newPage({viewport:{width:412,height:915},locale:'es-ES'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let mode={},calls=[];
  const reset=()=>{mode={rc:'ok',coordRc:'0000001AA0000A',delay:0,down:false}};reset();
  await page.route('**/*',async route=>{
    const u=new URL(route.request().url()),p=u.pathname;calls.push(p+u.search);
    if(u.host!=='vericasa.invalid')return route.fulfill({status:200,contentType:'image/png',body:png});
    const json=b=>route.fulfill({contentType:'application/json',body:b}),text=b=>route.fulfill({contentType:'text/plain',body:b});
    if(mode.down&&/^\/(catastro|info|siu|osm)/.test(p))return route.fulfill({status:503,body:'{}'});
    if(mode.delay&&/^\/(catastro|info|siu|osm)/.test(p))await new Promise(r=>setTimeout(r,mode.delay));
    if(p==='/search')return json(JSON.stringify([{address:'CALLE FICTICIA 1',muni:'Pueblo de Prueba',lat:40.0002,lng:-2.9998,refCatastral:'0000001AA0000A0002YY'},{address:'Sin coordenadas'}]));
    if(p==='/catastro/rc'){
      if(mode.rc==='none')return json(JSON.stringify({Consulta_RCCOORResult:{control:{cuerr:1},lerr:[{cod:'16',des:'PARA ESAS COORDENADAS NO HAY REFERENCIA DISPONIBLE'}]}}));
      return json(rcJson(mode.coordRc,u.searchParams.get('lat'),u.searchParams.get('lon')));
    }
    if(p==='/catastro/parcel')return route.fulfill({contentType:'text/xml',body:fx('parcela-hueco.xml')});
    if(p==='/catastro/buildings')return route.fulfill({contentType:'text/xml',body:fx('edificios.xml')});
    if(p==='/catastro/dnp')return json(fx(u.searchParams.get('rc').length===20?'dnp-inmueble.json':'dnp-lista.json'));
    if(p==='/info'){const l=u.searchParams.get('layer');if(l.startsWith('cv_'))return text(fx('icv-'+l.slice(3)+'.txt'));return text(l==='sismo'?fx('sismo.txt'):l==='t100'||l==='t500'?fx('inund-t100.txt'):'no features were found\n')}
    if(p==='/siu'){const l=u.searchParams.get('layer');return json(l==='sector'?'{"results":[]}':l==='cv_patricova'?fx('patricova.json'):fx('siu-'+l+'.json'))}
    if(p==='/osm')return json(fx('osm.json'));
    if(p==='/muni')return json(JSON.stringify([{type:'Municipio',address:'Paiporta',provinceCode:'46',muniCode:'46186',lat:0,lng:0},{type:'Municipio',address:'Paiporta de Otra',provinceCode:'12',muniCode:'12999',lat:0,lng:0}]));
    if(p==='/muni/find')return json(JSON.stringify({id:'46186',geom:'MULTIPOLYGON(((-0.43 39.42,-0.41 39.42,-0.41 39.435,-0.43 39.435,-0.43 39.42)))'}));
    const f=p.slice(1),ext=f.split('.').pop();
    if(!fs.existsSync(path.join(root,f)))return route.fulfill({status:404});
    return route.fulfill({contentType:mime[ext],body:fs.readFileSync(path.join(root,f))});
  });
  await page.addInitScript(()=>{if(!sessionStorage.getItem('init')){sessionStorage.setItem('init','1');localStorage.clear();if(!location.hash.includes('primera'))localStorage.setItem('vericasa.zona.1','null');localStorage.setItem('vericasa.saved.1',JSON.stringify([{name:'Guardado 0.1.0',lat:39.47,lon:-0.37}]))}});
  await page.goto('https://vericasa.invalid/index.html');
  const panel=()=>page.textContent('#panel');
  const tabTo=async k=>{await page.click('#tabs [data-tab='+k+']')};
  const until=async re=>page.waitForFunction(r=>new RegExp(r).test(document.getElementById('panel').textContent),re.source,{timeout:8000});
  const tap=async fx=>{await page.locator('#map').scrollIntoViewIfNeeded();const b=await page.locator('#map').boundingBox();await page.mouse.click(b.x+b.width*fx,b.y+b.height*0.5)};
  const search=async()=>{await page.fill('#query','calle ficticia 1');await page.click('#search .solid');await page.click('#results button')};
  const settled=()=>page.waitForFunction(()=>!document.querySelector('#panel .src-loading,#panel .scanner'),null,{timeout:10000});

  // 0. Primera apertura: la app pide provincia y municipio; se puede explorar sin filtrar.
  assert.equal(await page.evaluate(()=>document.getElementById('zone').open),false,'con ámbito guardado no se abre');
  // 1. Búsqueda: análisis completo con niveles, conclusiones redactadas y referencia contrastada.
  await search();
  await until(/Contrastado/);await settled();
  let t=await panel();
  assert.match(t,/Verificación de los datos/);assert.match(t,/Conclusiones/);
  assert.match(t,/Dentro de una zona inundable/);assert.match(t,/Peligrosidad sísmica VII/);assert.match(t,/peligrosidad sísmica VII/,'las siglas y romanos no se pasan a minúsculas');
  assert.match(t,/Plan general de 1985/);assert.match(t,/no calado ni daño/,'la lámina no se presenta como calado');
  if(shots)await page.locator('#panel').screenshot({path:path.join(shots,'resumen.png')});
  // 2. Inmueble: datos DNPRC, enlace oficial y geometría con hueco que se puede ocultar.
  await tabTo('inmueble');t=await panel();
  assert.match(t,/0000001AA0000A0002YY/);assert.match(t,/Residencial/);assert.match(t,/95 m²/);assert.match(t,/1975/);
  assert.match(t,/fuera de la parcela/,'el punto del patio no cuenta como parcela');
  assert.ok(await page.locator('#panel a[href^="https://www1.sedecatastro.gob.es/"]').count()>0);
  assert.equal(await page.locator('#vector path').count(),3);
  await page.uncheck('#panel .toggles input >> nth=0');assert.equal(await page.locator('#vector .pc').count(),0);
  await page.check('#panel .toggles input >> nth=0');
  if(shots)await page.locator('#panel').screenshot({path:path.join(shots,'inmueble.png')});
  // 3. Riesgos: Ln y Lden separados; sin mapa de ruido no es silencio.
  await tabTo('riesgos');t=await panel();
  assert.match(t,/Arroyo Sintético/);assert.match(t,/Sin intersección con la ZFP/);assert.match(t,/Ruido Ln/);assert.match(t,/Ruido Lden/);
  assert.match(t,/No significa silencio/);assert.match(t,/Aceleración básica NCSE-02/);
  if(shots)await page.locator('#panel').screenshot({path:path.join(shots,'riesgos.png')});
  await tabTo('entorno');t=await panel();
  assert.match(t,/Farmacia Sintética · 89 m/);assert.match(t,/Hospital Sintético · 220\d m/);assert.match(t,/Colaborativo/);
  assert.ok(await page.locator('#vector .poi').count()>=3,'servicios en el mapa');
  await tabTo('urbanismo');t=await panel();assert.match(t,/Consulta en el ayuntamiento/);assert.match(t,/SUELO URBANO/);
  // 4. Economía: cálculo con superficie catastral y región detectada.
  await tabTo('economia');
  await page.fill('#e_price','200000');await page.dispatchEvent('#e_price','change');
  t=await panel();
  assert.match(t,/detectada: Comunidad de Madrid/);assert.match(t,/2105 €\/m²|2\.105 €\/m²/);assert.match(t,/ITP 6 %/);assert.match(t,/Supuesto editable/);
  // 5. Informe: filtros antes de exportar y PDF válido con portada, memoria y datos elegidos.
  await tabTo('informe');
  const total=async()=>Number((await page.textContent('#panel .rsum .big')).match(/^\d+/)[0]);
  const all=await total();
  await page.click('#panel .seg button:has-text("Solo oficiales")');
  const off=await total();assert.ok(off>0&&off<all,'el preajuste oficial filtra');
  t=await panel();
  await page.click('#panel .seg button:has-text("Ninguno")');assert.equal(await total(),0);
  assert.equal(await page.locator('#pdfSave.off').count(),1,'sin datos no hay PDF');
  await page.click('#panel .seg button:has-text("Todo")');assert.equal(await total(),all);
  await page.click('#panel .chips button:has-text("Economía")');
  await page.fill('#rTitle','Piso de prueba');await page.fill('#rNotes','Nota sintética de visita');
  const pdf=await page.evaluate(()=>vcPdf());
  const [fname,b64]=pdf.split('|');
  assert.match(fname,/^VeriCasa-Piso-de-prueba-\d{8}\.pdf$/);
  const bin=Buffer.from(b64,'base64').toString('latin1');
  assert.ok(bin.startsWith('%PDF-1.4')&&bin.trimEnd().endsWith('%%EOF'));
  for(const s of ['FINCA SELECCIONADA','MEMORIA','Objeto y alcance','DATOS VERIFICADOS','Nota sint','LIMITACIONES','0000001AA0000A0002YY'])
    assert.ok(bin.includes(s)||bin.includes(s.toUpperCase()),'el PDF contiene '+s);
  assert.ok(!bin.includes('Precio de compra'),'la sección quitada no va al PDF');
  if(shots)fs.writeFileSync(path.join(shots,'informe-sintetico.pdf'),Buffer.from(b64,'base64'));
  await page.evaluate(()=>buildPrintable(reportData()));assert.ok(await page.locator('#printable .report').count()>0);
  const share=await page.getAttribute('#panel a[href^="/share"]','href');assert.match(decodeURIComponent(share),/Referencia catastral/);
  if(shots)await page.locator('#panel').screenshot({path:path.join(shots,'informe.png')});
  // 6. Conflicto: CartoCiudad y Catastro dan referencias distintas.
  mode.coordRc='0000009BB0000B';
  await tap(0.2);await page.waitForTimeout(100);await search();await tabTo('resumen');
  await until(/no coincide con la que el Catastro/);await settled();t=await panel();
  assert.equal(await page.locator('#panel .lv-contrastado.fact').count(),0);assert.doesNotMatch(t,/Finca identificada en dos fuentes/);
  reset();
  // 7. Mover el punto: nada del punto anterior se asocia al nuevo.
  await tap(0.8);t=await panel();
  assert.match(t,/Analizar este punto/);assert.doesNotMatch(t,/0000001AA0000A0002YY/);
  // 8. Coordenadas sin referencia: dato oficial «sin referencia», no se inventa una parcela.
  mode.rc='none';await page.click('text=Analizar este punto');
  await tabTo('inmueble');await until(/Sin referencia en estas coordenadas/);
  // 9. Servicios caídos: no se inventa nada; cada dato remite a su visor oficial y el mapa sigue funcionando.
  await tap(0.3);reset();mode.down=true;await page.click('text=Analizar este punto');
  await page.waitForTimeout(3000);await settled();
  await tabTo('riesgos');t=await panel();
  assert.match(t,/Consúltalo en el visor oficial/);assert.doesNotMatch(t,/Sin intersección con|Dentro de la zona|Intensidad VII/);
  assert.ok(await page.locator('#panel a[href^="https://sig.mapama.gob.es/geoportal/"]').count()>0,'remite al visor del MITECO');
  await page.click('#plus');assert.match(await page.textContent('#status'),/m de ancho|Cargando/);
  // 10. Respuesta tardía descartada al cambiar de punto.
  await tap(0.7);reset();mode.delay=900;await tabTo('resumen');await page.click('text=Analizar este punto');
  await page.waitForTimeout(100);await tap(0.4);await page.waitForTimeout(1500);
  t=await panel();assert.doesNotMatch(t,/Intensidad VII|0000001AA0000A/);assert.match(t,/Analizar este punto/);
  reset();
  // 11. Coordenadas: referencia del Catastro, lista de inmuebles y elección del inmueble.
  await page.fill('#query','40.0002, -2.9998');await page.click('#search .solid');
  await tabTo('inmueble');await until(/Inmuebles en la parcela/);
  await page.selectOption('#panel select','0000001AA0000A0002YY');await until(/Residencial/);
  // 12. 3D con sol por fachada: el resultado se incorpora como cálculo.
  await page.click('text=Ver en 3D y sol');
  await page.fill('#sunDay','2026-12-21');await page.dispatchEvent('#sunDay','change');
  await page.click('#facades');await page.waitForSelector('#facadeOut table');
  if(shots)await page.locator('#v3').screenshot({path:path.join(shots,'vista-3d-sintetica.png')});
  assert.equal(await page.evaluate(()=>vcBack()),true);
  await until(/Sol directo · fachada/);
  // 13. Ámbito: provincia y municipio filtran la búsqueda y activan las fuentes autonómicas (ICV).
  await page.click('#zoneChip');
  await page.selectOption('#zProv','46');
  assert.match(await page.textContent('#zone'),/Comunitat Valenciana/);assert.match(await page.textContent('#zone'),/PATRICOVA/);
  await page.fill('#zMuni','paip');await page.dispatchEvent('#zMuni','input');
  await page.waitForSelector('#zone .zopt');assert.equal(await page.locator('#zone .zopt').count(),1,'solo municipios de la provincia');
  await page.click('#zone .zopt');
  await page.waitForFunction(()=>/Paiporta · Val/.test(document.getElementById('zoneChip').textContent));
  calls=[];await page.fill('#query','calle ficticia 1');await page.click('#search .solid');
  assert.ok(calls.some(c=>c.startsWith('/search')&&c.includes('muni=Paiporta')),'la búsqueda va filtrada');
  await page.keyboard.press('Escape');
  await tap(0.5);await tabTo('resumen');await page.click('text=Analizar este punto');await settled();
  t=await panel();assert.match(t,/Suelo urbano|SU /);
  await tabTo('riesgos');t=await panel();
  assert.match(t,/PATRICOVA/);assert.match(t,/Peligrosidad 3/);assert.match(t,/INCENDIO SINTÉTICO/);
  await tabTo('urbanismo');t=await panel();assert.match(t,/Clasificación urbanística \(ICV\)/);
  assert.ok(await page.locator('#layers .regional').count()>=3,'capas del ICV en la barra');
  if(shots){await page.screenshot({path:path.join(shots,'valencia-icv.png')})}
  // 14. Atrás vuelve al resumen y luego deja salir; los guardados de 0.1.0 abren.
  await tabTo('urbanismo');
  assert.equal(await page.evaluate(()=>vcBack()),true,'cierra la lista de resultados');
  assert.equal(await page.evaluate(()=>vcBack()),true,'vuelve al resumen');
  assert.equal(await page.evaluate(()=>vcBack()),false,'deja salir');
  await page.click('#saved');await page.click('text=Guardado 0.1.0');
  assert.match(await page.textContent('#name'),/Guardado 0.1.0/);
  // 15. Primera apertura sin ámbito guardado: aparece el selector y se puede saltar.
  await page.evaluate(()=>{localStorage.removeItem('vericasa.zona.1')});await page.reload();
  await page.waitForFunction(()=>document.getElementById('zone').open);
  if(shots)await page.screenshot({path:path.join(shots,'ambito.png')});
  await page.click('#zSkip');assert.equal(await page.evaluate(()=>localStorage.getItem('vericasa.zona.1')),'null');
  assert.deepEqual(errors,[]);
  assert.ok(!calls.some(c=>/titular|nif/i.test(c)),'sin consultas de titulares');
  await browser.close();console.log('UI e2e: 16 escenarios correctos');
})().catch(e=>{console.error(e);process.exit(1)});
