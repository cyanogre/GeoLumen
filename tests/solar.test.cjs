const test=require('node:test');
const assert=require('node:assert/strict');
const S=require('../app/src/main/assets/solar.js');
const near=(a,b,t)=>assert.ok(Math.abs(a-b)<=t,a+' ≉ '+b);
test('Posición solar en València',()=>{
  const s=S.position(new Date('2026-06-21T12:00:00Z'),39.47,-0.376);
  near(s.elevation,90-39.47+23.44,0.5);near(s.azimuth,180,4);
  const w=S.position(new Date('2026-12-21T12:00:00Z'),39.47,-0.376);
  near(w.elevation,90-39.47-23.44,0.5);
  assert.ok(S.position(new Date('2026-12-21T02:00:00Z'),39.47,-0.376).elevation<0);
  assert.ok(S.position(new Date('2026-03-20T08:00:00Z'),39.47,-0.376).azimuth<180,'mañana al este');
});
const box=(x,y,w,h)=>[[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]]];
const days=[new Date('2026-12-21T00:00:00Z'),new Date('2026-06-21T00:00:00Z')];
test('Fachadas de un volumen aislado',()=>{
  const r=S.summary(S.facades([{polygons:[box(0,0,10,10)],h:9,target:true}],days,39.47,-0.376));
  const g=Object.fromEntries(r.map(x=>[x.orientation,x.hours]));
  assert.deepEqual(Object.keys(g).sort(),['E','N','O','S']);
  assert.equal(g.N[0],0,'la fachada norte no recibe sol directo en invierno');
  assert.ok(g.S[0]>8,'la fachada sur recibe todo el sol de invierno');
  assert.ok(g.N[1]>4,'en verano la fachada norte recibe sol al amanecer y al atardecer');
});
test('Un edificio alto al sur sombrea la fachada sur; las medianeras no cuentan',()=>{
  const tall={polygons:[box(-20,-20,50,1)],h:30};
  const r=S.summary(S.facades([{polygons:[box(0,0,10,10)],h:9,target:true},tall],days,39.47,-0.376));
  assert.ok(r.find(x=>x.orientation==='S').hours[0]<2);
  const pair=S.facades([{polygons:[box(0,0,10,10)],h:9,target:true},{polygons:[box(10,0,10,10)],h:9}],days,39.47,-0.376);
  assert.ok(!pair.some(f=>f.orientation==='E'),'la cara compartida al este es medianera');
});
test('Altura estimada por plantas',()=>{
  assert.equal(S.height(4),12);assert.equal(S.height(null),3);assert.equal(S.height(0),0);
});

test('vistas: un edificio más alto al norte cierra esa fachada; las demás quedan despejadas', () => {
  const S = require('../app/src/main/assets/solar.js');
  const box = (x0, y0, x1, y1) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]];
  const parts = [{ polygons: [box(-10, -10, 10, 10)], h: 15, target: true }, { polygons: [box(-30, 25, 30, 40)], h: 30 }, { polygons: [box(30, -10, 50, 10)], h: 6 }];
  const v = S.views(parts, 3 * 3 + 1.6);
  const o = k => v.find(x => x.orientation === k);
  assert.ok(o('N').open < 40, 'al norte, edificio de 30 m a 15 m');
  assert.ok(o('S').open >= 90, 'al sur, nada');
  assert.ok(o('E').open >= 90, 'el edificio bajo del este no tapa la vista desde la 3.ª planta');
  assert.equal(S.views(parts, 40).length, 0, 'más alto que el edificio: no hay fachada');
});
