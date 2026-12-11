/* Prueba de interfaz en Chromium con respuestas simuladas (datos sintéticos, sin red).
   Uso: node tests/ui/e2e.cjs [carpeta-capturas] */
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'../../app/src/main/assets'),fx=f=>fs.readFileSync(path.join(__dirname,'../fixtures',f));
const shots=process.argv[2];
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkqPhfDwAE/gJ/1n2nLwAAAABJRU5ErkJggg==','base64');
const mime={html:'text/html',css:'text/css',js:'application/javascript'};
(async()=>{
  const browser=await chromium.launch(),page=await browser.newPage({viewport:{width:412,height:915}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let mode={rc:'ok',parcelDelay:0,down:false},calls=[];
  await page.route('**/*',async route=>{
    const u=new URL(route.request().url());calls.push(u.pathname);
    if(u.host!=='vericasa.invalid')return route.fulfill({status:200,contentType:'image/png',body:png});
    if(mode.down&&u.pathname.startsWith('/catastro'))return route.fulfill({status:503,body:'{}'});
    if(u.pathname==='/search')return route.fulfill({contentType:'application/json',body:JSON.stringify([
      {address:'CALLE FICTICIA 1',muni:'Pueblo de Prueba',lat:40.0002,lng:-2.9998,refCatastral:'0000001AA0000A0001XX'},{address:'Sin coordenadas'}])});
    if(u.pathname==='/catastro/rc'){
      if(mode.rc==='none')return route.fulfill({contentType:'application/json',body:JSON.stringify({Consulta_RCCOORResult:{control:{cuerr:1},lerr:[{cod:'16',des:'PARA ESAS COORDENADAS NO HAY REFERENCIA DISPONIBLE'}]}})});
      return route.fulfill({contentType:'application/json',body:JSON.stringify({Consulta_RCCOORResult:{control:{cucoor:1},coordenadas:{coord:[{pc:{pc1:'0000001',pc2:'AA0000A'},geo:{xcen:u.searchParams.get('lon'),ycen:u.searchParams.get('lat')},ldt:'CL FICTICIA 1'}]}}})});
    }
    if(u.pathname==='/catastro/parcel'){if(mode.parcelDelay)await new Promise(r=>setTimeout(r,mode.parcelDelay));return route.fulfill({contentType:'text/xml',body:fx('parcela-hueco.xml')})}
    if(u.pathname==='/catastro/buildings')return route.fulfill({contentType:'text/xml',body:fx('edificios.xml')});
    const f=u.pathname.slice(1),ext=f.split('.').pop();
    if(!fs.existsSync(path.join(root,f)))return route.fulfill({status:404});
    return route.fulfill({contentType:mime[ext],body:fs.readFileSync(path.join(root,f))});
  });
  await page.addInitScript(()=>localStorage.setItem('vericasa.saved.1',JSON.stringify([{name:'Guardado 0.1.0',lat:39.47,lon:-0.37}])));
  await page.goto('https://vericasa.invalid/index.html');
  const sheet=()=>page.textContent('#sheetBody');
  // 1. Búsqueda con referencia de CartoCiudad → parcela con hueco y huellas.
  await page.fill('#query','calle ficticia 1');await page.click('#search .solid');
  await page.click('#results button');
  await page.waitForFunction(()=>document.querySelectorAll('#vector path').length===3);
  let t=await sheet();
  assert.match(t,/0000001AA0000A0001XX/);assert.match(t,/CartoCiudad/);assert.match(t,/1\.?500 m²/);assert.match(t,/1 recinto excluido/);assert.match(t,/fuera de la parcela/,'el punto del patio no cuenta como parcela');
  assert.equal(await page.getAttribute('#vector .pc','fill-rule'),'evenodd');
  if(shots)await page.locator('#map').screenshot({path:path.join(shots,'ficha-mapa.png')});
  // 2. Desactivar la geometría.
  await page.uncheck('#sheetBody input >> nth=0');
  assert.equal(await page.locator('#vector .pc').count(),0);
  await page.check('#sheetBody input >> nth=0');
  // 3. Mover el punto: la referencia anterior no se asocia al nuevo.
  const tap=async fx=>{await page.locator('#map').scrollIntoViewIfNeeded();const b=await page.locator('#map').boundingBox();await page.mouse.click(b.x+b.width*fx,b.y+b.height*0.5)};
  await tap(0.8);
  t=await sheet();
  assert.match(t,/Sin referencia asociada/);assert.doesNotMatch(t,/0000001AA0000A0001XX/);
  assert.match(t,/corresponde a la consulta en/);
  // 4. Coordenadas sin referencia (vía pública).
  mode.rc='none';await page.click('text=Consultar Catastro en este punto');
  await page.waitForFunction(()=>/no tiene referencia/.test(document.getElementById('sheetBody').textContent));
  // 5. Servicio caído: la ficha avisa y el mapa sigue funcionando.
  mode={rc:'ok',parcelDelay:0,down:true};
  await page.click('text=Volver a consultar');
  await page.waitForFunction(()=>/no responde/.test(document.getElementById('sheetBody').textContent));
  await page.click('#plus');assert.match(await page.textContent('#status'),/m de ancho|Cargando/);
  // 6. Respuesta tardía: si el usuario cambia de punto, se descarta.
  mode={rc:'ok',parcelDelay:1200,down:false};
  await page.click('text=Volver a consultar');
  await page.waitForTimeout(150);
  await tap(0.2);
  await page.waitForTimeout(1500);
  t=await sheet();assert.match(t,/Sin referencia asociada/);assert.doesNotMatch(t,/0000001AA0000A/);
  // 7. Punto por coordenadas con referencia del Catastro y vista 3D con sol por fachada.
  mode={rc:'ok',parcelDelay:0,down:false};
  await page.fill('#query','40.0002, -2.9998');await page.click('#search .solid');
  await page.waitForFunction(()=>/consulta por coordenadas/.test(document.getElementById('sheetBody').textContent));
  await page.click('text=Ver en 3D');
  await page.fill('#sunDay','2026-12-21');await page.dispatchEvent('#sunDay','change');
  await page.click('#facades');
  await page.waitForSelector('#facadeOut table');
  const rows=await page.$$eval('#facadeOut tbody tr',r=>r.map(x=>x.textContent));
  assert.ok(rows.length>=3,rows.join('|'));
  if(shots)await page.locator('#v3').screenshot({path:path.join(shots,'vista-3d.png')});
  assert.equal(await page.evaluate(()=>vcBack()),true);assert.equal(await page.locator('#v3[open]').count(),0);
  // 8. Guardados de la versión 0.1.0 siguen abriendo.
  await page.click('#saved');await page.click('text=Guardado 0.1.0');
  assert.match(await page.textContent('#name'),/Guardado 0.1.0/);
  assert.deepEqual(errors,[]);
  assert.ok(!calls.some(p=>/titular|OVCConsulta_DNPRC/i.test(p)),'sin consultas de titulares');
  await browser.close();console.log('UI e2e: 8 escenarios correctos');
})().catch(e=>{console.error(e);process.exit(1)});
