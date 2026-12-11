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
    if(p==='/info'){const l=u.searchParams.get('layer');return text(l==='sismo'?fx('sismo.txt'):l==='t100'||l==='t500'?fx('inund-t100.txt'):'no features were found\n')}
    if(p==='/siu'){const l=u.searchParams.get('layer');return json(l==='sector'?'{"results":[]}':fx('siu-'+l+'.json'))}
    if(p==='/osm')return json(fx('osm.json'));
    const f=p.slice(1),ext=f.split('.').pop();
    if(!fs.existsSync(path.join(root,f)))return route.fulfill({status:404});
    return route.fulfill({contentType:mime[ext],body:fs.readFileSync(path.join(root,f))});
  });
  await page.addInitScript(()=>{if(!sessionStorage.getItem('init')){sessionStorage.setItem('init','1');localStorage.clear();localStorage.setItem('vericasa.saved.1',JSON.stringify([{name:'Guardado 0.1.0',lat:39.47,lon:-0.37}]))}});
  await page.goto('https://vericasa.invalid/index.html');
  const panel=()=>page.textContent('#panel');
  const tabTo=async k=>{await page.click('#tabs [data-tab='+k+']')};
  const until=async re=>page.waitForFunction(r=>new RegExp(r).test(document.getElementById('panel').textContent),re.source,{timeout:8000});
  const tap=async fx=>{await page.locator('#map').scrollIntoViewIfNeeded();const b=await page.locator('#map').boundingBox();await page.mouse.click(b.x+b.width*fx,b.y+b.height*0.5)};
  const search=async()=>{await page.fill('#query','calle ficticia 1');await page.click('#search .solid');await page.click('#results button')};

  // 1. Búsqueda: análisis completo con niveles; la referencia coincide en dos fuentes.
  await search();
  await until(/Contrastado/);await until(/OpenStreetMap · Overpass/);
  await page.waitForFunction(()=>!document.querySelector('#panel .src-loading'));
  let t=await panel();
  assert.match(t,/Verificación de los datos/);assert.match(t,/Intensidad VII/);assert.match(t,/Dentro de la zona inundable de T100 \(y de T500\)/);
  assert.match(t,/P90 entre 101 y 200/);assert.match(t,/SUELO URBANO/);assert.match(t,/Plan General · 1985/);
  assert.match(t,/planeamiento general vigente es de 1985/);
  if(shots)await page.locator('#panel').screenshot({path:path.join(shots,'resumen.png')});
  // 2. Inmueble: datos DNPRC del inmueble buscado, enlace oficial y geometría con hueco.
  await tabTo('inmueble');t=await panel();
  assert.match(t,/0000001AA0000A0002YY/);assert.match(t,/Residencial/);assert.match(t,/95 m²/);assert.match(t,/1975/);
  assert.match(t,/fuera de la parcela/,'el punto del patio no cuenta como parcela');
  assert.equal(await page.locator('#panel a[href^="https://www1.sedecatastro.gob.es/"]').count()>0,true);
  assert.equal(await page.locator('#vector path').count(),3);
  await page.uncheck('#panel .toggles input >> nth=0');assert.equal(await page.locator('#vector .pc').count(),0);
  await page.check('#panel .toggles input >> nth=0');
  if(shots)await page.locator('#panel').screenshot({path:path.join(shots,'inmueble.png')});
  // 3. Riesgos, entorno y urbanismo con sus niveles.
  await tabTo('riesgos');t=await panel();
  assert.match(t,/Arroyo Sintético/);assert.match(t,/Sin intersección con la ZFP/);assert.match(t,/Ruido.*Sin consulta puntual/);
  if(shots)await page.locator('#panel').screenshot({path:path.join(shots,'riesgos.png')});
  await tabTo('entorno');t=await panel();
  assert.match(t,/Farmacia Sintética · 89 m/);assert.match(t,/Hospital Sintético · 220\d m/);assert.match(t,/Colaborativo/);
  assert.match(t,/Sin fuente abierta por dirección/);
  assert.ok(await page.locator('#vector .poi').count()>=3,'servicios en el mapa');
  if(shots)await page.locator('#panel').screenshot({path:path.join(shots,'entorno.png')});
  await tabTo('urbanismo');t=await panel();assert.match(t,/Consulta en el ayuntamiento/);
  // 4. Economía: cálculo con superficie catastral y región detectada.
  await tabTo('economia');
  await page.fill('#panel .field:nth-child(1) input','200000');await page.dispatchEvent('#panel .field:nth-child(1) input','change');
  t=await panel();
  assert.match(t,/detectada: Comunidad de Madrid/);assert.match(t,/2105 €\/m²|2\.105 €\/m²/);assert.match(t,/ITP 6 %/);
  assert.match(t,/Supuesto editable/);
  if(shots)await page.locator('#panel').screenshot({path:path.join(shots,'economia.png')});
  // 5. Informe por categorías.
  await tabTo('informe');
  await page.uncheck('#panel .toggles input >> nth=5');
  await page.click('text=Generar informe');
  t=await panel();
  assert.match(t,/Avisos y cruces entre fuentes/);assert.match(t,/Riesgos/);assert.doesNotMatch(t,/Precio de compra/);
  const share=await page.getAttribute('#reportView a[href^="/share"]','href');
  assert.match(decodeURIComponent(share),/✓✓ Referencia catastral/);
  assert.equal(await page.locator('#printable .report table').count()>=4,true);
  if(shots)await page.locator('#reportView').screenshot({path:path.join(shots,'informe.png')});
  // 6. Conflicto: CartoCiudad y Catastro dan referencias distintas.
  mode.coordRc='0000009BB0000B';
  await tap(0.2);await page.waitForTimeout(100);await search();await tabTo('resumen');
  await until(/Conflicto entre fuentes/);t=await panel();assert.equal(await page.locator('#panel .facts .lv-contrastado').count(),0);assert.match(t,/Depende de la referencia/);
  reset();
  // 7. Mover el punto: nada del punto anterior se asocia al nuevo.
  await tap(0.8);t=await panel();
  assert.match(t,/Analizar este punto/);assert.doesNotMatch(t,/0000001AA0000A0002YY/);
  // 8. Coordenadas sin referencia: dato oficial «sin referencia», no se inventa una parcela.
  mode.rc='none';await page.click('text=Analizar este punto');
  await tabTo('inmueble');await until(/Sin referencia en estas coordenadas/);
  // 9. Servicios caídos: todo queda como desconocido y el mapa sigue funcionando.
  await tap(0.3);reset();mode.down=true;await page.click('text=Analizar este punto');
  await page.waitForFunction(()=>!document.querySelector('#panel .src-loading'));
  await tabTo('resumen');t=await panel();
  assert.match(t,/✕ MITECO/);assert.match(t,/riesgo de inundación queda desconocido/);
  await page.click('#plus');assert.match(await page.textContent('#status'),/m de ancho|Cargando/);
  // 10. Respuesta tardía descartada al cambiar de punto.
  await tap(0.7);reset();mode.delay=900;await page.click('text=Analizar este punto');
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
  // 13. Atrás vuelve al resumen y luego deja salir; los guardados de 0.1.0 abren.
  assert.equal(await page.evaluate(()=>vcBack()),true);assert.equal(await page.evaluate(()=>vcBack()),false);
  await page.click('#saved');await page.click('text=Guardado 0.1.0');
  assert.match(await page.textContent('#name'),/Guardado 0.1.0/);
  assert.deepEqual(errors,[]);
  assert.ok(!calls.some(c=>/titular|nif/i.test(c)),'sin consultas de titulares');
  await browser.close();console.log('UI e2e: 13 escenarios correctos');
})().catch(e=>{console.error(e);process.exit(1)});
