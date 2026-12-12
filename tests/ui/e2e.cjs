/* Prueba de interfaz en Chromium con respuestas simuladas (datos sintéticos, sin red).
   Uso: node tests/ui/e2e.cjs [carpeta-capturas] */
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'../../app/src/main/assets'),fx=f=>fs.readFileSync(path.join(__dirname,'../fixtures',f));
const shots=process.argv[2];
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkqPhfDwAE/gJ/1n2nLwAAAABJRU5ErkJggg==','base64');
const mime={html:'text/html',css:'text/css',js:'application/javascript'};
const {encode}=require('../lib/mvt-encode.cjs'),osmFx=JSON.parse(fx('osm.json'));
const rcJson=(rc,lat,lon)=>JSON.stringify({Consulta_RCCOORResult:{control:{cucoor:1},coordenadas:{coord:[{pc:{pc1:rc.slice(0,7),pc2:rc.slice(7,14)},geo:{xcen:lon,ycen:lat},ldt:'CL FICTICIA 1'}]}}});
(async()=>{
  const browser=await chromium.launch(),page=await browser.newPage({viewport:{width:412,height:915},locale:'es-ES',reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let mode={},calls=[];
  const reset=()=>{mode={rc:'ok',coordRc:'0000001AA0000A',delay:0,down:false,slowLat:null,valencia:false,portales:false}};reset();
  const VAL={address:'CALLE SINTÉTICA 3',muni:'Paiporta',province:'Valencia',provinceCode:'46',muniCode:'46186',lat:39.428,lng:-0.418,refCatastral:''};
  await page.route('**/*',async route=>{
    const u=new URL(route.request().url()),p=u.pathname;calls.push(p+u.search);
    if(u.host!=='vericasa.invalid')return route.fulfill({status:200,contentType:'image/png',body:png});
    const json=b=>route.fulfill({contentType:'application/json',body:b}),text=b=>route.fulfill({contentType:'text/plain',body:b});
    const slow=mode.slowLat&&u.searchParams.get('lat')&&Math.abs(Number(u.searchParams.get('lat'))-mode.slowLat)<1e-6;
    if(mode.down&&p==='/osm')return route.fulfill({status:503,contentType:'application/json',body:'{"error":"overpass-api.de: HTTP 429"}'});
    if((mode.down||mode.tilesDown)&&p==='/tiles')return route.fulfill({status:503,contentType:'application/json',body:'{"error":"tiles.openfreemap.org: HTTP 503"}'});
    if(mode.down&&/^\/(catastro|info|siu|osm|wiki|ine)/.test(p))return route.fulfill({status:503,body:'{}'});
    if((mode.delay||slow)&&/^\/(catastro|info|siu|osm|tiles|wiki)/.test(p))await new Promise(r=>setTimeout(r,slow?1500:mode.delay));
    if(p==='/search'){mode.lastQ=u.searchParams.get('q');if(mode.portales)return json(JSON.stringify([{address:'CALLE FICTICIA 3, Pueblo de Prueba',tip_via:'CALLE',portalNumber:3,type:'portal',muni:'Pueblo de Prueba',province:'Valencia',provinceCode:'46',muniCode:'46999',lat:40.0006,lng:-2.9994,refCatastral:'0000002BB0000B'}]))}
    if(p==='/cee'){mode.ceeAsked=u.searchParams.get('rc')+'|'+u.searchParams.get('prov');return json(fx('cee-gva.json'))}
    if(p==='/search')return json(JSON.stringify(mode.valencia?[VAL]:[{address:'CALLE FICTICIA 1',muni:'Pueblo de Prueba',province:'Madrid',provinceCode:'28',muniCode:'28900',lat:40.0002,lng:-2.9998,refCatastral:'0000001AA0000A0002YY'},{address:'Sin coordenadas'}]));
    if(p==='/catastro/rc'){
      if(mode.rc==='none')return json(JSON.stringify({Consulta_RCCOORResult:{control:{cuerr:1},lerr:[{cod:'16',des:'PARA ESAS COORDENADAS NO HAY REFERENCIA DISPONIBLE'}]}}));
      return json(rcJson(slow?'1111111ZZ1111Z':mode.coordRc,u.searchParams.get('lat'),u.searchParams.get('lon')));
    }
    if(p==='/catastro/parcel')return route.fulfill({contentType:'text/xml',body:fx('parcela-hueco.xml')});
    if(p==='/catastro/buildings')return route.fulfill({contentType:'text/xml',body:fx('edificios.xml')});
    if(p==='/valores'){mode.valoresAsked=u.search;return json(fx('valores.json'))}
    if(p==='/catastro/ponencia')return route.fulfill({contentType:'text/xml; charset=ISO-8859-1',body:fx('ponencia.html')});
    if(p==='/catastro/dnp'){const rc=u.searchParams.get('rc');mode.unitAsked=rc;return json(fx(rc.length===20?'dnp-inmueble.json':rc.startsWith('0000002')?'dnp-portales.json':'dnp-lista.json'))}
    if(p==='/info'){
      const l=u.searchParams.get('layer'),r=Number(u.searchParams.get('r'));
      if(l.startsWith('cv_'))return text(fx('icv-'+l.slice(3)+'.txt'));
      if(l==='lden'&&r>=1000)return text(fx('ruido-lden-1000.txt'));
      return text(l==='sismo'?fx('sismo.txt'):l==='t100'||l==='t500'?fx('inund-t100.txt'):'no features were found\n');
    }
    if(p==='/siu'){const l=u.searchParams.get('layer');return json(l==='sector'?'{"results":[]}':l==='cv_patricova'?fx('patricova.json'):fx('siu-'+l+'.json'))}
    if(p==='/osm'){(mode.osmAsked=mode.osmAsked||[]).push(u.searchParams.get('set')||'cerca');return json(fx('osm.json'))}
    if(p==='/tiles'){mode.tiles=(mode.tiles||0)+1;return route.fulfill({contentType:'application/x-protobuf',body:encode(osmFx.elements,{z:14,x:+u.searchParams.get('x'),y:+u.searchParams.get('y')})})}
    if(p==='/wiki')return json(fx(u.searchParams.get('site')==='wp'?'wiki-wp.json':'wiki-commons.json'));
    if(p==='/ine'&&u.searchParams.get('set')==='censo')return json(mode.portales?fx('censo.json').toString().replace(/"00001"/g,'"46999"'):fx('censo.json'));
    if(p==='/vut'){(mode.vutAsked=mode.vutAsked||[]).push(u.search);return json(fx(u.searchParams.get('rc')?'vut.json':'vut-municipio.json'))}
    if(p==='/ine')return json(fx('ine.json'));
    const f=p.slice(1),ext=f.split('.').pop();
    if(!fs.existsSync(path.join(root,f)))return route.fulfill({status:404});
    return route.fulfill({contentType:mime[ext],body:fs.readFileSync(path.join(root,f))});
  });
  await page.addInitScript(()=>{if(!sessionStorage.getItem('init')){sessionStorage.setItem('init','1');localStorage.clear();localStorage.setItem('vericasa.saved.1',JSON.stringify([{name:'Guardado 0.1.0',lat:39.47,lon:-0.37}]))}});
  await page.goto('https://vericasa.invalid/index.html');
  const panel=()=>page.textContent('#panel');
  const tabTo=async k=>{await page.click('#tabs [data-tab='+k+']')};
  const until=async re=>page.waitForFunction(r=>new RegExp(r).test(document.getElementById('panel').textContent),re.source,{timeout:8000});
  const search=async()=>{await page.fill('#query','calle ficticia 1');await page.click('#search .solid');await page.click('#results button')};
  const goTo=async(lat,lon)=>{await page.fill('#query',lat+', '+lon);await page.click('#search .solid')};
  const settled=()=>page.waitForFunction(()=>!document.querySelector('#panel .src-loading,#panel .scanner'),null,{timeout:10000});

  // 0. Sin selector de provincia: la app abre directamente; el visor no se desplaza ni cambia de punto al tocarlo.
  assert.equal(await page.locator('#zone,#zoneChip').count(),0,'sin diálogo de ámbito');
  const before=await page.textContent('#detail');
  await page.click('#vwmap');if(errors.length)throw Error(errors.join('\n'));const mb=await page.locator('#map').boundingBox();
  await page.mouse.move(mb.x+100,mb.y+100);await page.mouse.down();await page.mouse.move(mb.x+250,mb.y+180,{steps:5});await page.mouse.up();
  await page.mouse.click(mb.x+60,mb.y+60);
  assert.equal(await page.textContent('#detail'),before,'tocar o arrastrar el mapa no mueve el punto');
  assert.equal(await page.locator('#layerbar[open]').count(),0,'las capas son opcionales y empiezan plegadas');
  // 1. Búsqueda: lo primero que se ve es la finca en 3D; el análisis arranca solo.
  await search();
  assert.equal(await page.isVisible('#stage'),true);assert.equal(await page.isVisible('#map'),false);
  await page.waitForFunction(()=>/FINCA SELECCIONADA/.test(document.getElementById('stageTag').textContent),null,{timeout:8000});
  assert.match(await page.textContent('#stageTag'),/0000001AA0000A/);
  assert.match(await page.textContent('#kind'),/Pueblo de Prueba · Madrid/,'municipio deducido del resultado');
  if(shots)await page.locator('.col-map').screenshot({path:path.join(shots,'portada-3d.png')});
  await until(/Contrastado/);await settled();
  let t=await panel();
  assert.match(t,/Verificación de los datos/);assert.match(t,/Conclusiones/);
  assert.match(t,/Dentro de una zona inundable/);assert.match(t,/Peligrosidad sísmica VII/);assert.match(t,/peligrosidad sísmica VII/,'las siglas y romanos no se pasan a minúsculas');
  assert.doesNotMatch(t,/Plan general de 1985/,'un piso en suelo urbano no recibe el aviso de planeamiento');assert.match(t,/no calado ni daño/,'la lámina no se presenta como calado');
  assert.doesNotMatch(t,/planeamiento general vigente es de 1985/,'tampoco en avisos');assert.match(t,/Valor de mercado de la zona/);assert.match(t,/2\.000 €\/m²/);assert.match(t,/A pie de casa/);assert.match(t,/Qué revisar por ser de 1975/);assert.match(t,/REBT de 2002/);assert.match(t,/NCSE-94/);assert.match(t,/Posible cemento aluminoso/);assert.match(t,/Posible amianto/);assert.match(t,/Informe de Evaluación del Edificio/);assert.match(t,/Revisiones típicas de un edificio de 1975/);
  if(shots)await page.locator('#panel').screenshot({path:path.join(shots,'resumen.png')});
  // 2. Inmueble: datos DNPRC, enlace oficial; la geometría sobre la ortofoto es opcional.
  await tabTo('inmueble');t=await panel();
  assert.match(t,/0000001AA0000A0002YY/);assert.match(t,/Residencial/);assert.match(t,/95 m²/);assert.match(t,/1975/);
  assert.match(t,/fuera de la parcela/,'el punto del patio no cuenta como parcela');
  // Mapa de valores del Catastro: zona que contiene el punto (no la otra), peso del suelo, orientación y ponencia.
  assert.match(t,/2\.000 €\/m² · vivienda colectiva tipo, de 100 m², 40 años, calidad media, normal/);assert.doesNotMatch(t,/9\.999/);
  assert.match(t,/1\.200 €\/m² construido · 60 % del valor/);assert.match(t,/≈ 190\.000 € \(95 m² × 2\.000 €\/m²\)/);
  assert.match(t,/Zona U31 · polígono 2A · ponencia de 2005/);assert.match(mode.valoresAsked,/del=28&mun=999&lat=/);
  assert.ok(await page.locator('#panel a[href^="https://www1.sedecatastro.gob.es/"]').count()>0);
  await page.click('#vwmap');
  assert.equal(await page.locator('#vector path').count(),0,'de entrada solo la ortofoto');
  await page.check('#panel .toggles input >> nth=0');await page.check('#panel .toggles input >> nth=1');
  assert.equal(await page.locator('#vector path').count(),3);
  await page.uncheck('#panel .toggles input >> nth=0');assert.equal(await page.locator('#vector .pc').count(),0);
  await page.click('#vw3d');
  if(shots)await page.locator('#panel').screenshot({path:path.join(shots,'inmueble.png')});
  // 3. Riesgos: Ln y Lden por separado; lejos de las isófonas se dice a qué distancia, no «sin mapa».
  await tabTo('riesgos');t=await panel();
  assert.match(t,/Arroyo Sintético/);assert.match(t,/Sin intersección con la ZFP/);
  assert.match(t,/Ruido Lden.*Isófona más cercana: 55 dB Lden a entre 250 m y 1 km/);
  assert.match(t,/probablemente inferior a 55 dB Lden/);
  assert.match(t,/Ruido Ln.*Ningún foco de ruido cartografiado a menos de 2,5 km/);assert.match(t,/No significa silencio/);
  assert.ok(calls.some(c=>/\/info\?layer=lden&r=2500/.test(c)),'consulta por radios');
  assert.match(t,/Aceleración básica NCSE-02/);
  if(shots)await page.locator('#panel').screenshot({path:path.join(shots,'riesgos.png')});
  // 4. Pulso social: quién vive aquí (INE) y vida de calle (OpenStreetMap, Wikipedia y Commons).
  await tabTo('social');t=await panel();
  assert.match(t,/Quién vive aquí/);assert.match(t,/16\.501 €/);assert.match(t,/\+18 % frente a Villa Sintética/);
  assert.match(t,/\+13 % entre 2022 y 2024/);assert.match(t,/22,4 %/);assert.match(t,/70,1 % salarios/);
  assert.match(t,/Renta por encima de la media de Villa Sintética/i);
  assert.match(t,/1200 vecinos en tu sección censal · \+9 % desde 2024/);assert.match(t,/12\.000 hab\.\/km²/);
  assert.match(t,/Vecinos de nacionalidad extranjera/);assert.match(t,/140 mayores de 64 por cada 100 menores de 16/);
  assert.ok(await page.locator('#panel .who .cbar').count()>=8);assert.match(t,/Vida de calle/);assert.match(t,/31 comercios y 16 restaurantes o cafés a 400 m/);
  assert.match(t,/Ocio nocturno/);assert.match(t,/7 bares, pubs o discotecas a 250 m/);
  assert.match(t,/120 fotos en Wikimedia Commons/);assert.match(t,/Plaza Sintética/);assert.match(t,/Perfil del barrio/);
  assert.ok(await page.locator('#panel .meter').count()>=6);
  if(shots){await page.waitForTimeout(600);await page.locator('#panel').screenshot({path:path.join(shots,'social.png')})}
  await tabTo('resumen');t=await panel();assert.match(t,/Ocio nocturno cerca/);
  await tabTo('entorno');t=await panel();
  assert.match(t,/Farmacia Sintética · 89 m/);assert.match(t,/Hospital Sintético · 220\d m/);assert.match(t,/Colaborativo/);
  assert.ok(mode.tiles>=4,'los servicios salen de las teselas vectoriales');
  assert.deepEqual(mode.osmAsked,['lejos'],'Overpass solo para lo lejano: el hospital a 2,2 km llega por ahí');
  await tabTo('urbanismo');t=await panel();assert.match(t,/Consulta en el ayuntamiento/);assert.match(t,/SUELO URBANO/);
  // 5. Economía: cálculo con superficie catastral y región detectada.
  await tabTo('economia');
  await page.fill('#e_price','200000');await page.dispatchEvent('#e_price','change');
  t=await panel();
  assert.match(t,/detectada: Comunidad de Madrid/);assert.match(t,/2105 €\/m²|2\.105 €\/m²/);assert.match(t,/ITP 6 %/);assert.match(t,/Supuesto editable/);
  // 6. Informe: filtros antes de exportar y PDF válido con portada, memoria y datos elegidos.
  await tabTo('informe');
  const total=async()=>Number((await page.textContent('#panel .rsum .big')).match(/^\d+/)[0]);
  const all=await total();
  await page.click('#panel .seg button:has-text("Solo oficiales")');
  const off=await total();assert.ok(off>0&&off<all,'el preajuste oficial filtra');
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
  for(const s of ['FINCA SELECCIONADA','MEMORIA','Objeto y alcance','DATOS VERIFICADOS','Nota sint','LIMITACIONES','0000001AA0000A0002YY','Pulso social'])
    assert.ok(bin.includes(s)||bin.includes(s.toUpperCase()),'el PDF contiene '+s);
  assert.ok(!bin.includes('Precio de compra'),'la sección quitada no va al PDF');
  if(shots)fs.writeFileSync(path.join(shots,'informe-sintetico.pdf'),Buffer.from(b64,'base64'));
  await page.evaluate(()=>buildPrintable(reportData()));assert.ok(await page.locator('#printable .report').count()>0);
  const share=await page.getAttribute('#panel a[href^="/share"]','href');assert.match(decodeURIComponent(share),/Referencia catastral/);
  if(shots)await page.locator('#panel').screenshot({path:path.join(shots,'informe.png')});
  // 7. Conflicto: CartoCiudad y Catastro dan referencias distintas.
  mode.coordRc='0000009BB0000B';
  await search();await tabTo('resumen');
  await until(/no coincide con la que el Catastro/);await settled();t=await panel();
  assert.equal(await page.locator('#panel .lv-contrastado.fact').count(),0);assert.doesNotMatch(t,/Finca identificada en dos fuentes/);
  reset();
  // 8. Otro punto por coordenadas: nada del punto anterior se asocia al nuevo; sin referencia no se inventa parcela.
  mode.rc='none';await goTo(40.01,-2.99);
  t=await panel();assert.doesNotMatch(t,/0000001AA0000A0002YY/);
  await tabTo('inmueble');await until(/Sin referencia en estas coordenadas/);
  // 9. Servicios caídos: no se inventa nada; cada dato remite a su visor oficial y el mapa sigue funcionando.
  reset();mode.down=true;await goTo(40.02,-2.98);
  await page.waitForTimeout(3000);await settled();
  await tabTo('entorno');t=await panel();
  assert.match(t,/OpenStreetMap no ha respondido \(motivo: teselas: tiles\.openfreemap\.org: HTTP 503 · Overpass: overpass-api\.de: HTTP 429\)/,'se dice por qué ha fallado');
  assert.match(t,/Reintentar OpenStreetMap/);
  await tabTo('riesgos');t=await panel();
  assert.match(t,/Consúltalo en el visor oficial/);assert.doesNotMatch(t,/Sin intersección con|Dentro de la zona|Intensidad VII|Isófona/);
  assert.ok(await page.locator('#panel a[href^="https://sig.mapama.gob.es/geoportal/"]').count()>0,'remite al visor del MITECO');
  await page.click('#vwmap');await page.click('#plus');assert.match(await page.textContent('#status'),/m de ancho|Cargando/);await page.click('#vw3d');
  // 9b. Sin teselas: se recurre a Overpass (servicios y pulso por separado) y los servicios salen igual.
  reset();mode.tilesDown=true;await goTo(40.0002,-2.9998);await settled();
  await tabTo('entorno');await until(/Farmacia Sintética · 89 m/);
  assert.deepEqual(mode.osmAsked,['cerca','pulso'],'Overpass como respaldo');
  // 10. Respuesta tardía descartada al cambiar de punto.
  reset();mode.slowLat=40.03;await tabTo('inmueble');await goTo(40.03,-2.97);
  await page.waitForTimeout(150);await goTo(40.04,-2.96);await page.waitForTimeout(2200);
  t=await panel();assert.doesNotMatch(t,/1111111ZZ1111Z/,'la respuesta del punto anterior no se asocia');assert.match(t,/0000001AA0000A/);
  reset();
  // 11. Coordenadas: referencia del Catastro, lista de inmuebles y elección del inmueble.
  await goTo(40.0002,-2.9998);
  await tabTo('inmueble');await until(/Inmuebles en la parcela/);
  await page.selectOption('#panel select','0000001AA0000A0002YY');await until(/Residencial/);
  // 12. 3D con sol por fachada: se abre desde la portada y el resultado se incorpora como cálculo.
  await page.click('#open3d');
  await page.fill('#sunDay','2026-12-21');await page.dispatchEvent('#sunDay','change');
  await page.click('#facades');await page.waitForSelector('#facadeOut table');
  if(shots)await page.locator('#v3').screenshot({path:path.join(shots,'vista-3d-sintetica.png')});
  assert.equal(await page.evaluate(()=>vcBack()),true);
  await until(/Sol directo · fachada/);
  // 11b. Manzana con varios portales: «puerta 6» se separa de la búsqueda, se filtra el portal 3 y se preselecciona
  // la vivienda de la puerta 6 (no el local comercial con la misma puerta), avisando de la alternativa.
  reset();mode.portales=true;await page.fill('#query','calle ficticia 3 puerta 6');await page.click('#search .solid');
  await page.waitForSelector('#results button');
  assert.equal(mode.lastQ,'calle ficticia 3','CartoCiudad recibe la dirección sin la puerta');
  assert.match(await page.textContent('#results'),/pta\. 6/);await page.click('#results button');
  await tabTo('inmueble');await until(/Preseleccionado por «puerta 6»/);t=await panel();
  assert.equal(mode.unitAsked,'0000002BB0000B0005XY','se piden los datos de la vivienda de la puerta 6 del portal 3');
  assert.match(t,/9 en 3 portales · 4 en el n\.º 3/);assert.match(t,/También coincide: Esc\. 1 Pl\. 00 Pta\. 06 · Comercial/);
  assert.equal(await page.locator('#panel select optgroup').first().getAttribute('label'),'Tu portal · CL FICTICIA 3');
  assert.equal(await page.locator('#panel select optgroup').first().locator('option').count(),4);
  if(shots){await page.waitForTimeout(500);await page.locator('#panel').screenshot({path:path.join(shots,'inmueble-portal.png')})}
  // Certificado energético del inmueble elegido (registro valenciano, por referencia de 20 caracteres) y «Lo importante».
  assert.equal(mode.ceeAsked,'0000002BB0000B0005XY|46');
  await until(/Letra E en consumo · E en emisiones/);
  await tabTo('resumen');await settled();t=await panel();
  assert.match(t,/Lo importante/);assert.match(t,/Válido hasta el 05\/03\/2032/);assert.match(t,/Riesgos, uno por uno/);
  assert.match(t,/Valor catastral y de referencia/);
  for(const r of ['Inundación','Mar y costa','Terremotos','Ruido por la noche \\(Ln\\)','Radón','Incendio forestal','Deslizamientos'])assert.match(t,new RegExp(r));
  assert.equal(await page.locator('#panel .key .epc .on').textContent(),'E');
  if(shots)await page.locator('#panel .key').screenshot({path:path.join(shots,'lo-importante.png')});
  // Pisos turísticos: los del edificio (prefijo de la parcela) y los del municipio, del registro de la Generalitat.
  await tabTo('social');await until(/Pisos turísticos en tu edificio/);await until(/150 registrados/);t=await panel();
  assert.match(t,/3 registrados de \d+ inmuebles de la parcela · 12 plazas/);assert.match(t,/7,5 por cada 1\.000 habitantes/);
  assert.ok(mode.vutAsked.some(q=>/prov=46&rc=0000002BB0000B$/.test(q)));assert.ok(mode.vutAsked.some(q=>/prov=46&mun=999$/.test(q)));
  assert.match(t,/Edificio con pisos turísticos/i);
  reset();
  // 13. Comunitat Valenciana: provincia y municipio salen del resultado y se activan las fuentes del ICV.
  mode.valencia=true;await page.fill('#query','calle sintetica 3');await page.click('#search .solid');await page.click('#results button');
  assert.match(await page.textContent('#kind'),/Paiporta · Valencia/);
  await settled();await tabTo('resumen');t=await panel();assert.match(t,/Suelo urbano|SU /);
  await tabTo('riesgos');t=await panel();
  assert.match(t,/PATRICOVA/);assert.match(t,/Peligrosidad 3/);assert.match(t,/INCENDIO SINTÉTICO/);
  await tabTo('urbanismo');t=await panel();assert.match(t,/Clasificación urbanística \(ICV\)/);
  assert.ok(await page.locator('#layers .regional').count()>=3,'capas del ICV disponibles');
  // 14. Atrás vuelve al resumen y luego deja salir; los guardados de 0.1.0 abren.
  assert.equal(await page.evaluate(()=>vcBack()),true,'vuelve al resumen');
  assert.equal(await page.evaluate(()=>vcBack()),false,'deja salir');
  await page.click('#saved');await page.click('text=Guardado 0.1.0');
  assert.match(await page.textContent('#name'),/Guardado 0.1.0/);
  assert.deepEqual(errors,[]);
  assert.ok(!calls.some(c=>/titular|nif/i.test(c)),'sin consultas de titulares');
  await browser.close();console.log('UI e2e: 15 escenarios correctos');
})().catch(e=>{console.error(e);process.exit(1)});
