'use strict';
/* Informe en PDF con formato de documento técnico: portada con axonometría de la finca, cajetín, memoria
   numerada redactada a partir de los datos, plano, avisos, relación de datos verificados, fuentes y
   limitaciones. Cada dato conserva su nivel de verificación, su fuente, la hora de consulta y su enlace.
   Función pura sobre PDF: la misma entrada da el mismo documento. */
const Informe=(()=>{
  const PDFlib=typeof PDF!=='undefined'?PDF:require('./pdf.js');
  // Una tinta y una señal, como la app: los niveles se distinguen por el texto, no por el color.
  const STYLE={contrastado:['#121211','#ffffff','CONTRASTADO'],oficial:['#121211','#ffffff','OFICIAL'],modelo:['#e4e1d9','#121211','OFICIAL REGIONAL'],
    colaborativo:['#ffffff','#3b3a36','COLABORATIVO'],calculo:['#ece9e2','#3b3a36','CÁLCULO'],supuesto:['#ffffff','#d94300','SUPUESTO'],desconocido:['#f6f4ef','#8a867d','SIN DATO']};
  const TONE={riesgo:['#ff4f00','#ffffff','IMPORTANTE'],atencion:['#121211','#ffffff','A REVISAR'],favorable:['#e4e1d9','#121211','FAVORABLE'],
    desconocido:['#f6f4ef','#8a867d','SIN DATOS'],neutro:['#ece9e2','#3b3a36','DATO']};
  const C={ink:'#121211',green:'#121211',lime:'#FF4F00',cream:'#F6F4EF',bg:'#F6F4EF',text:'#121211',muted:'#5c5a54',faint:'#9a968d',line:'#d8d5cd'};
  const MEMO={inmueble:'Descripción del inmueble',riesgos:'Riesgos naturales y ambientales',social:'Pulso social del entorno',entorno:'Entorno, servicios y conectividad',urbanismo:'Situación urbanística',economia:'Consideraciones económicas'};
  // Logotipo VeriCasa (docs/marca/VeriCasa-color.svg): [x, y, escala, tinta|acento, trayectoria], lienzo 537 × 100.
  const LOGO=[
    [-4,-5,1.1,'k','M12 49.5 V42 C12 38.2 13.6 35 16.8 32.3 L37.4 15 C41.4 11.6 46.6 11.6 50.6 15 L71.2 32.3 Q74.5 35 75.5 38.2 L44.6 63.6 Q43.2 64.8 41.5 63.95 Z M30.25 38 a4.3 4.3 0 0 1 8.6 0 v8 a4.3 4.3 0 0 1 -8.6 0 Z M49.15 38 a4.3 4.3 0 0 1 8.6 0 v8 a4.3 4.3 0 0 1 -8.6 0 Z'],
    [-4,-5,1.1,'a','M14.4 69.85 C11.1 67.55 10.25 63.5 12.25 60.35 C14.15 57.35 18.15 56.45 21.3 58.25 L42.7 70.5 L79.6 39.9 C82.5 37.5 86.7 37.85 89.1 40.7 C91.5 43.55 91.25 47.55 88.35 50.15 L49.65 85.05 C45.95 88.4 40.85 88.75 36.35 85.55 Z'],
    [115.0,-1,1,'k','M1.5 17 H16.9 L33 66 L49.1 17 H65 L42 79 Q39.7 85 34.2 85 H31.7 Q26.1 85 23.8 79 Z'],
    [174.0,-1,1,'k','M52.5 62.7 H14.6 Q16.45 74.4 29.2 74.4 Q37.65 74.4 42.55 68.5 L51.35 76.4 Q43.8 86.3 28.5 86.3 C11.35 86.3 0 75.5 0 59 C0 43 11.1 31.7 27 31.7 C43.3 31.7 54.45 43.45 52.5 62.7 Z M14.8 53.75 H38.45 C37.6 47.1 33.25 43.05 26.95 43.05 Q17.25 43.05 14.8 53.75 Z'],
    [233.5,-1,1,'k','M0 85 V33 H13.7 V42.2 Q19.3 30.75 33.75 32.25 V47 Q14.6 44.25 14.6 62 V85Z'],
    [273.0,-1,1,'k','M0 33 H14.6 V85 H0Z'],
    [273.0,-1,1,'a','M-1.05 17.45 a8.35 8.35 0 1 0 16.7 0 a8.35 8.35 0 1 0 -16.7 0 Z'],
    [295.0,-1,1,'k','M65.95 30.6 L54.1 39.2 Q47.75 30 36.4 30 C24.35 30 15.65 38.9 15.65 51 C15.65 63.3 24.3 72.05 36.4 72.05 Q47.75 72.05 54.6 62.5 L66.4 70.85 Q55.85 86.45 35.8 86.45 C14.95 86.45 0 71.4 0 51 C0 30.8 14.95 15.55 35.8 15.55 Q55.55 15.55 65.95 30.6Z'],
    [364.0,-1,1,'k','M41.1 33 H55.15 V85 H41.1 V79.55 Q35.55 86.3 24.8 86.3 C10.4 86.3 0 74.6 0 59 C0 43.4 10.4 31.7 24.8 31.7 Q35.55 31.7 41.1 38.45 Z M28 45.1 C20.25 45.1 14.55 50.8 14.55 59 C14.55 67.2 20.25 72.9 28 72.9 C35.85 72.9 41.15 67 41.15 59 C41.15 51 35.85 45.1 28 45.1 Z'],
    [425.5,-1,1,'k','M43.3 39.4 L36.25 48.8 Q29.5 43.55 21.3 43.55 Q15.4 43.55 15.4 47.25 C15.4 54.4 44 49.75 44 68.65 C44 79.6 35.55 86.4 21.95 86.4 Q8.35 86.4 -1 77.95 L6.25 68.3 Q14.3 74.7 23.35 74.7 Q30.1 74.7 30.1 70.7 C30.1 62.7 1.65 68.05 1.65 49.15 C1.65 38.45 9.85 31.65 22.35 31.65 Q34.7 31.65 43.3 39.4 Z'],
    [473.5,-1,1,'k','M41.1 33 H55.15 V85 H41.1 V79.55 Q35.55 86.3 24.8 86.3 C10.4 86.3 0 74.6 0 59 C0 43.4 10.4 31.7 24.8 31.7 Q35.55 31.7 41.1 38.45 Z M28 45.1 C20.25 45.1 14.55 50.8 14.55 59 C14.55 67.2 20.25 72.9 28 72.9 C35.85 72.9 41.15 67 41.15 59 C41.15 51 35.85 45.1 28 45.1 Z']];
  const M=42;
  const stamp=d=>d?new Date(d).toLocaleString('es-ES',{dateStyle:'short',timeStyle:'short'}):'';
  const day=d=>new Date(d).toLocaleDateString('es-ES',{day:'2-digit',month:'2-digit',year:'numeric'});
  const short=u=>u.replace(/^https:\/\//,'').replace(/\?.*$/,'').slice(0,70)+(u.length>78?'…':'');
  const cut=(s,size,b,w)=>{s=String(s||'');if(PDFlib.measure(s,size,b)<=w)return s;while(s.length>1&&PDFlib.measure(s+'…',size,b)>w)s=s.slice(0,-1);return s+'…'};
  function logo(doc,x,y,h,ink,accent,symbolOnly){
    const s=h/100;
    for(const [tx,ty,sc,role,d] of symbolOnly?LOGO.slice(0,2):LOGO)doc.path(d,{x:x+tx*s,y:y+ty*s,s:sc*s,fill:role==='a'?accent:ink});
  }
  function pill(doc,x,y,[bg,fg,t],dashed){
    const w=PDFlib.measure(t,6.4,true)+10;
    doc.round(x,y,w,12,3,{fill:bg,stroke:dashed?'#e8590c':null,dash:dashed?[2,1.5]:null,lw:0.6});
    doc.text(x+5,y+8.6,t,{size:6.4,bold:true,color:fg});
    return w;
  }
  const levelPill=(doc,x,y,l)=>pill(doc,x,y,STYLE[l],l==='supuesto');

  /* ---------- Axonometría ---------- */
  // Escena en metros locales (x este, y norte, z arriba). Con geometría del Catastro se usa la real; sin ella,
  // una ilustración genérica que el pie de figura declara como tal.
  function scene(g){
    if(g&&(g.parcel||g.parts.some(p=>p.target))){
      const lat0=g.at.lat,lon0=g.at.lon,k=Math.cos(lat0*Math.PI/180);
      const to=([lon,lat])=>[(lon-lon0)*111320*k,(lat-lat0)*110574];
      const parcel=g.parcel?g.parcel.polygons.map(poly=>poly.map(r=>r.map(to))):[];
      const focus=[...parcel.flat(2),...g.parts.filter(p=>p.target).flatMap(p=>p.polygons.flat(2).map(to))];
      const fx=focus.map(p=>p[0]),fy=focus.map(p=>p[1]);
      const cx=(Math.min(...fx)+Math.max(...fx))/2,cy=(Math.min(...fy)+Math.max(...fy))/2;
      const R=Math.max(45,Math.hypot(Math.max(...fx)-Math.min(...fx),Math.max(...fy)-Math.min(...fy))*1.1);
      let unknown=0;
      const parts=g.parts.map(p=>{
        const polys=p.polygons.map(poly=>poly.map(r=>r.map(to)));
        const pts=polys.flat(2),mx=pts.reduce((a,q)=>a+q[0],0)/pts.length,my=pts.reduce((a,q)=>a+q[1],0)/pts.length;
        if(!p.target&&Math.hypot(mx-cx,my-cy)>R)return null;
        if(!(p.floors>0))unknown++;
        return {polys,h:(p.floors>0?p.floors:1)*3,target:!!p.target,c:[mx,my]};
      }).filter(Boolean);
      return {parcel,parts,at:[0,0],real:true,unknown,label:g.rc||''};
    }
    const box=(x,y,w,d,h,target)=>({polys:[[[[x,y],[x+w,y],[x+w,y+d],[x,y+d]]]],h,target,c:[x+w/2,y+d/2]});
    return {parcel:[[[[-14,-12],[16,-12],[16,14],[-14,14]]]],parts:[box(-9,-6,18,14,12,true),box(22,-10,14,22,9),box(-30,-8,12,18,15),box(-8,20,22,12,6),box(20,20,16,14,12),box(-30,18,14,14,9)],
      at:[0,0],real:false,unknown:0,label:''};
  }
  function iso(doc,g,X,Y,W,H,rc){
    const S=scene(g),c30=Math.cos(Math.PI/6);
    const pr=([x,y,z=0])=>[(x-y)*c30,-(x+y)*0.5-z];
    const pts=[...S.parcel.flat(2),...S.parts.flatMap(p=>p.polys.flat(2))];
    const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
    const step=Math.max(xs.length?Math.max(...xs)-Math.min(...xs):40,ys.length?Math.max(...ys)-Math.min(...ys):40)>140?20:10;
    const gx0=Math.floor((Math.min(...xs,0)-step)/step)*step,gx1=Math.ceil((Math.max(...xs,0)+step)/step)*step;
    const gy0=Math.floor((Math.min(...ys,0)-step)/step)*step,gy1=Math.ceil((Math.max(...ys,0)+step)/step)*step;
    const top=Math.max(0,...S.parts.map(p=>p.h));
    const all=[[gx0,gy0],[gx1,gy0],[gx1,gy1],[gx0,gy1]].flatMap(([x,y])=>[pr([x,y,0]),pr([x,y,top+14])]);
    const ax=all.map(p=>p[0]),ay=all.map(p=>p[1]);
    const s=Math.min((W-30)/(Math.max(...ax)-Math.min(...ax)),(H-60)/(Math.max(...ay)-Math.min(...ay)));
    const ox=X+W/2-(Math.min(...ax)+Math.max(...ax))/2*s,oy=Y+H/2+14-(Math.min(...ay)+Math.max(...ay))/2*s;
    const P=q=>{const [a,b]=pr(q);return [ox+a*s,oy+b*s]};
    doc.rect(X,Y,W,H,{fill:C.bg});
    doc.save();doc.clip(X,Y,W,H);
    // Suelo y retícula
    doc.poly([[P([gx0,gy0]),P([gx1,gy0]),P([gx1,gy1]),P([gx0,gy1])]],{fill:'#ece9e2'});
    for(let x=gx0;x<=gx1;x+=step)doc.line(...P([x,gy0]),...P([x,gy1]),{color:'#d8d5cd',lw:0.35});
    for(let y=gy0;y<=gy1;y+=step)doc.line(...P([gx0,y]),...P([gx1,y]),{color:'#d8d5cd',lw:0.35});
    // Parcela
    if(S.parcel.length){
      doc.poly(S.parcel.flatMap(poly=>poly.map(r=>r.map(q=>P(q)))),{fill:'#ffe3d6'});
      doc.poly(S.parcel.flatMap(poly=>poly.map(r=>r.map(q=>P(q)))),{stroke:'#FF4F00',lw:1.1,dash:[3.5,2]});
    }
    // Volúmenes por profundidad: primero lo más lejano (x+y mayor).
    const area=r=>r.reduce((a,p,i)=>{const q=r[(i+1)%r.length];return a+p[0]*q[1]-q[0]*p[1]},0)/2;
    for(const p of [...S.parts].sort((a,b)=>(b.c[0]+b.c[1])-(a.c[0]+a.c[1]))){
      const col=p.target?{w1:'#ff6a1f',w2:'#d94300',roof:'#ff9a66',st:C.ink,lw:0.7}:{w1:'#e4e1d9',w2:'#cfcbc2',roof:'#f6f4ef',st:'#121211',lw:0.4};
      const walls=[];
      for(const poly of p.polys){
        const r=poly[0].slice();if(r.length>1&&r[0][0]===r[r.length-1][0]&&r[0][1]===r[r.length-1][1])r.pop();
        const sg=area(r)>=0?1:-1;
        for(let i=0;i<r.length;i++){
          const a=r[i],b=r[(i+1)%r.length],dx=b[0]-a[0],dy=b[1]-a[1],nx=dy*sg,ny=-dx*sg;
          if(-nx-ny<=1e-9)continue;
          walls.push({a,b,d:a[0]+a[1]+b[0]+b[1],shade:Math.abs(ny)>=Math.abs(nx)?col.w1:col.w2});
        }
      }
      walls.sort((u,v)=>v.d-u.d);
      for(const w of walls)doc.poly([[P([...w.a,0]),P([...w.b,0]),P([...w.b,p.h]),P([...w.a,p.h])]],{fill:w.shade,stroke:col.st,lw:col.lw});
      doc.poly(p.polys.flatMap(poly=>poly.map(r=>r.map(q=>P([...q,p.h])))),{fill:col.roof,stroke:col.st,lw:col.lw});
    }
    // Punto consultado
    const [px,py]=P([...S.at,0]);doc.circle(px,py,3.2,{fill:'#ff5a1f',stroke:'#ffffff',lw:1});
    doc.restore();
    // Llamada a la finca: desde la cubierta del edificio de la finca (o el centro de la parcela) a la etiqueta.
    const tg=S.parts.filter(p=>p.target);
    let anchor;
    if(tg.length){const t=tg.reduce((a,b)=>a.h>=b.h?a:b);anchor=P([...t.c,t.h])}
    else if(S.parcel.length){const r=S.parcel[0][0];anchor=P([r.reduce((a,q)=>a+q[0],0)/r.length,r.reduce((a,q)=>a+q[1],0)/r.length,0])}
    else anchor=[px,py];
    const title=S.real?'FINCA SELECCIONADA':'PUNTO CONSULTADO',sub=S.real&&rc?'Ref. catastral '+rc:S.real?'Parcela del Catastro':'Ilustración genérica';
    const bw=Math.max(PDFlib.measure(title,8.5,true),PDFlib.measure(sub,7.4,false))+22,bx=X+W-bw-14,by=Y+14;
    doc.line(anchor[0],anchor[1],anchor[0],by+40,{color:C.ink,lw:0.8});
    doc.line(anchor[0],by+40,bx,by+40,{color:C.ink,lw:0.8});doc.line(bx,by+40,bx,by+30,{color:C.ink,lw:0.8});
    doc.circle(anchor[0],anchor[1],2.4,{fill:C.lime,stroke:C.ink,lw:0.8});
    doc.round(bx,by,bw,30,4,{fill:C.ink});doc.rect(bx,by,3,30,{fill:C.lime});
    doc.text(bx+11,by+13,title,{size:8.5,bold:true,color:C.lime});doc.text(bx+11,by+24,sub,{size:7.4,color:C.cream});
    // Norte (eje +y proyectado)
    const nx0=X+30,ny0=Y+H-26,v=pr([0,1,0]),L=Math.hypot(v[0],v[1]),ux=v[0]/L,uy=v[1]/L;
    doc.line(nx0,ny0,nx0+ux*16,ny0+uy*16,{color:C.ink,lw:1});
    doc.poly([[[nx0+ux*20,ny0+uy*20],[nx0+ux*13-uy*3.5,ny0+uy*13+ux*3.5],[nx0+ux*13+uy*3.5,ny0+uy*13-ux*3.5]]],{fill:C.ink});
    doc.text(nx0+ux*27,ny0+uy*27+3,'N',{size:8,bold:true,color:C.ink,align:'center'});
    const cap=S.real?'Axonometría a partir de la geometría INSPIRE del Catastro · retícula de '+step+' m · altura estimada de 3 m por planta'+(S.unknown?' (sin dato de plantas: una planta)':''):'Ilustración genérica: no hay geometría catastral para este punto. No representa la finca real.';
    doc.text(X+W-12,Y+H-10,cap,{size:6.6,color:C.faint,align:'right'});
  }

  /* ---------- Documento ---------- */
  function build(o){
    const doc=PDFlib.create({title:o.title,date:o.created}),width=PDFlib.W-2*M,bottom=PDFlib.H-58;
    const concl=o.conclusions,sections=o.sections;
    let y=0,num=0,sub=0;
    const newPage=()=>{
      doc.addPage();
      logo(doc,M,25,15,C.ink,C.lime);
      doc.text(PDFlib.W-M,36,cut('Informe de vivienda · '+o.title,8,false,300),{size:8,color:C.muted,align:'right'});
      doc.line(M,48,PDFlib.W-M,48,{color:C.ink,lw:0.8});
      y=68;
    };
    const need=h=>{if(y+h>bottom)newPage()};
    const para=(text,size=9.6,color=C.text,b=false,x=M,w=width,lh=1.42)=>{
      for(const l of PDFlib.wrap(text,size,b,w)){need(size*lh);doc.text(x,y+size,l,{size,color,bold:b});y+=size*lh}
    };
    const chapter=t=>{
      num++;sub=0;need(70);y+=8;
      doc.rect(M,y,22,22,{fill:C.ink});doc.text(M+11,y+15.5,String(num),{size:11,bold:true,color:C.lime,align:'center'});
      doc.text(M+32,y+16,t.toUpperCase(),{size:13,bold:true,color:C.ink});
      y+=30;doc.line(M,y,PDFlib.W-M,y,{color:C.line,lw:0.6});y+=12;
    };
    const heading=t=>{sub++;need(40);y+=4;doc.text(M,y+11,num+'.'+sub,{size:10,bold:true,color:C.green});doc.text(M+28,y+11,t,{size:10.5,bold:true,color:C.ink});y+=20};

    /* Portada */
    doc.addPage();
    doc.rect(0,0,PDFlib.W,84,{fill:C.ink});
    logo(doc,M,26,32,C.cream,C.lime);
    doc.text(PDFlib.W-M,40,'INFORME DE VIVIENDA',{size:9.5,bold:true,color:C.lime,align:'right'});
    doc.text(PDFlib.W-M,54,'Datos públicos con nivel de verificación',{size:8,color:C.cream,align:'right'});
    y=112;
    doc.text(M,y,'EMPLAZAMIENTO',{size:7.4,bold:true,color:C.green});y+=8;
    for(const l of PDFlib.wrap(o.title,21,true,width).slice(0,2)){doc.text(M,y+21,l,{size:21,bold:true,color:C.ink});y+=26}
    y+=2;
    doc.text(M,y+9,[o.coords,o.zone&&'Zona: '+o.zone].filter(Boolean).join('   ·   '),{size:8.4,color:C.muted});y+=20;
    const artH=Math.max(300,PDFlib.H-150-22-60-y);iso(doc,o.geom,M,y,width,artH,o.rc);y+=artH+14;
    // Cifras
    const lv=k=>o.facts.filter(f=>f.level===k).length,cnt=concl?concl.counts:null;
    const stats=[[String(o.count),'datos seleccionados'],[String(lv('contrastado')+lv('oficial')+lv('modelo')),'de fuente oficial'],
      cnt?[String((cnt.riesgo||0)+(cnt.atencion||0)),'aspectos a revisar']:[String(lv('colaborativo')),'colaborativos'],[String(lv('desconocido')),'sin dato disponible']];
    const cw=(width-18)/4;
    stats.forEach(([v,t],i)=>{const x=M+i*(cw+6);doc.round(x,y,cw,46,5,{fill:i?'#ffffff':C.ink,stroke:i?C.line:null});
      doc.text(x+12,y+24,v,{size:18,bold:true,color:i?C.ink:C.lime});doc.text(x+12,y+37,t,{size:7.4,color:i?C.muted:C.cream})});
    y+=60;
    // Cajetín
    const cy=PDFlib.H-150,ch=96,rh=ch/3,c1=110,c3=118,cmid=width-c1-c3;
    doc.rect(M,cy,width,ch,{stroke:C.ink,lw:1});
    doc.line(M+c1,cy,M+c1,cy+ch,{color:C.ink,lw:0.6});doc.line(M+c1+cmid,cy,M+c1+cmid,cy+ch,{color:C.ink,lw:0.6});
    for(let i=1;i<3;i++)doc.line(M+c1,cy+i*rh,PDFlib.W-M,cy+i*rh,{color:C.ink,lw:0.4});
    logo(doc,M+22,cy+18,62,C.ink,C.lime,true);
    doc.text(M+c1/2,cy+ch-10,'VeriCasa',{size:8,bold:true,color:C.ink,align:'center'});
    const cell=(x,yy,w,lab,val)=>{doc.text(x+7,yy+10,lab,{size:6,bold:true,color:C.faint});doc.text(x+7,yy+23,cut(val,8.6,true,w-14),{size:8.6,bold:true,color:C.ink})};
    cell(M+c1,cy,cmid,'DOCUMENTO','Informe de datos de vivienda');
    cell(M+c1,cy+rh,cmid,'EMPLAZAMIENTO',o.place||o.title);
    cell(M+c1,cy+2*rh,cmid,'REFERENCIA CATASTRAL',o.rc||'Sin referencia asociada');
    cell(M+c1+cmid,cy,c3,'FECHA',day(o.created));
    cell(M+c1+cmid,cy+rh,c3,'ESCALA','S/E · axonometría');
    const sheetAt=[M+c1+cmid,cy+2*rh];doc.text(sheetAt[0]+7,sheetAt[1]+10,'HOJA',{size:6,bold:true,color:C.faint});
    doc.text(M,PDFlib.H-40,'Documento informativo generado con servicios públicos. No es un certificado, una nota simple ni una tasación.',{size:7,color:C.faint});

    /* 1. Memoria */
    newPage();
    chapter('Memoria');
    heading('Objeto y alcance');
    const srcCount=new Set(o.facts.map(f=>f.source).filter(Boolean)).size;
    para('El presente documento reúne '+o.count+(o.count===1?' dato':' datos')+' procedentes de '+srcCount+(srcCount===1?' fuente':' fuentes')+' públicas sobre el inmueble situado en '+(o.place||o.title)+(o.zone?', en el ámbito de '+o.zone:'')+'. La selección la ha hecho la persona usuaria. Su objeto es ordenar la información disponible antes de una decisión de compra o alquiler, indicando para cada dato su origen, su fecha de consulta y su nivel de verificación.');
    y+=4;
    para('Los textos de esta memoria se redactan automáticamente a partir de esos datos y no añaden información que no figure en las fuentes citadas. Cuando una fuente no ha respondido o no tiene cobertura, se indica como dato desconocido y se remite al visor oficial correspondiente.',9.2,C.muted);
    if(concl){
      heading('Síntesis');para(concl.summary);
      if(concl.items.length){
        heading('Conclusiones');
        for(const it of concl.items){
          const lines=PDFlib.wrap(it.text,9,false,width-96),h=14+lines.length*12.4+8;
          need(h);
          pill(doc,M,y+1,TONE[it.tone]||TONE.neutro);
          doc.text(M+96,y+10,it.title,{size:9.8,bold:true,color:C.ink});
          lines.forEach((l,i)=>doc.text(M+96,y+24+i*12.4,l,{size:9,color:C.text}));
          y+=h;doc.line(M+96,y-4,PDFlib.W-M,y-4,{color:C.line,lw:0.4});
        }
      }
      for(const [k,t] of Object.entries(MEMO)){
        const ps=concl.memo&&concl.memo[k];
        if(!ps||!ps.length)continue;
        heading(t);ps.forEach((p,i)=>{if(i)y+=4;para(p)});
      }
    }
    if(o.notes){
      heading('Observaciones de la persona usuaria');
      const lines=PDFlib.wrap(o.notes,9.4,false,width-24),h=lines.length*13+16;
      need(h);doc.round(M,y,width,h,6,{fill:'#fff8e6',stroke:'#f0d27a'});
      lines.forEach((l,i)=>doc.text(M+12,y+18+i*13,l,{size:9.4,color:C.text}));y+=h+8;
    }
    /* 2. Plano */
    if(o.options.plan&&o.geom&&(o.geom.parcel||o.geom.parts.length)){chapter('Plano de parcela y edificación');plan(doc,o.geom,()=>y,v=>{y=v},need,width)}
    /* 3. Avisos */
    if(o.options.warnings&&o.warnings.length){
      chapter('Avisos y cruces entre fuentes');
      for(const w of o.warnings){
        const col=w.severity==='conflicto'?['#fde3e3','#b42318','CONFLICTO']:w.severity==='aviso'?['#fff4d6','#a86b00','AVISO']:['#eef3f1','#4f625c','NOTA'];
        const lines=PDFlib.wrap(w.text,9,false,width-84),h=lines.length*12+14;
        need(h+6);doc.rect(M,y,width,h,{fill:col[0]});doc.rect(M,y,3,h,{fill:col[1]});
        doc.text(M+12,y+16,col[2],{size:7,bold:true,color:col[1]});
        lines.forEach((l,i)=>doc.text(M+78,y+16+i*12,l,{size:9,color:C.text}));
        y+=h+6;
      }
    }
    /* 4. Datos */
    chapter('Relación de datos verificados');
    if(o.options.legend){
      para('Cada dato lleva su nivel de verificación. Los niveles no se promedian: un dato derivado tiene el nivel de su fuente más débil.',8.6,C.muted);y+=2;
      let x=M;need(20);
      for(const l of Object.keys(STYLE)){const w=PDFlib.measure(STYLE[l][2],6.4,true)+10;if(x+w>PDFlib.W-M){x=M;y+=16;need(16)}levelPill(doc,x,y,l);x+=w+6}
      y+=22;
    }
    for(const [key,title] of Object.entries(sections)){
      const list=o.facts.filter(f=>f.section===key);
      if(!list.length)continue;
      heading(title+'  ·  '+list.length+(list.length>1?' datos':' dato'));
      for(const f of list){
        const tx=M+100,tw=width-100;
        const value=PDFlib.wrap(f.value,10.2,true,tw),note=f.note?PDFlib.wrap(f.note,8,false,tw):[];
        const src=[f.source,stamp(f.at)].filter(Boolean).join(' · ');
        const h=12+value.length*13+note.length*10.4+(src?11:0)+(f.verify?11:0)+8;
        need(h);
        levelPill(doc,M,y+1,f.level);
        doc.text(tx,y+9,f.label,{size:8.2,bold:true,color:C.muted});let yy=y+12;
        for(const l of value){doc.text(tx,yy+10.2,l,{size:10.2,bold:true,color:C.text});yy+=13}
        for(const l of note){doc.text(tx,yy+8.3,l,{size:8,color:C.muted});yy+=10.4}
        if(src){doc.text(tx,yy+9,src,{size:7.2,color:C.faint});yy+=11}
        if(f.verify){const t='Comprobar en la fuente: '+short(f.verify);const w=doc.text(tx,yy+9,t,{size:7.2,color:C.green});doc.link(tx,yy,w,11,f.verify);yy+=11}
        y=yy+5;doc.line(tx,y,PDFlib.W-M,y,{color:C.line,lw:0.4});y+=6;
      }
    }
    /* 5. Fuentes */
    if(o.options.sources){
      const used=new Map();
      for(const f of o.facts)if(f.source){const prev=used.get(f.source);if(!prev||f.at&&new Date(f.at)>new Date(prev))used.set(f.source,f.at)}
      if(used.size){chapter('Fuentes consultadas');for(const [s,at] of used)para('•  '+s+(at?' — consultado el '+stamp(at):''),8.6,C.muted)}
    }
    /* 6. Limitaciones */
    chapter('Limitaciones');
    for(const t of ['Este documento es una consulta orientativa generada por una aplicación independiente con servicios públicos. No es un certificado, una nota simple registral, una cédula urbanística ni una tasación.',
      'Una capa cartográfica o un servicio sin resultado no certifica la ausencia de riesgo ni de afección. Las láminas de inundación indican extensión, no calado ni daño en el edificio.',
      'Los mapas de ruido Ln (noche) y Lden (día-tarde-noche) son indicadores distintos y se presentan por separado. Donde no hay mapa publicado, el dato queda como desconocido.',
      'No se consultan ni se muestran datos de titulares. Los datos colaborativos, calculados o supuestos se identifican como tales y no deben sustituir a la comprobación en la fuente oficial.'])
      {para(t,8.8,C.muted);y+=4}
    // Numeración de hojas y pie
    const total=doc.pages.length;
    doc.goto(1);doc.text(sheetAt[0]+7,sheetAt[1]+23,'1 de '+total,{size:8.6,bold:true,color:C.ink});
    for(let i=2;i<=total;i++){
      doc.goto(i);
      doc.line(M,PDFlib.H-42,PDFlib.W-M,PDFlib.H-42,{color:C.line,lw:0.5});
      doc.text(M,PDFlib.H-30,cut('VeriCasa · '+(o.rc?'RC '+o.rc+' · ':'')+'generado el '+stamp(o.created),7.2,false,380),{size:7.2,color:C.faint});
      doc.text(PDFlib.W-M,PDFlib.H-30,'Hoja '+i+' de '+total,{size:7.2,bold:true,color:C.ink,align:'right'});
    }
    return doc.build();
  }
  // Plano vectorial de parcela y edificación, a escala, con norte y barra gráfica.
  function plan(doc,g,getY,setY,need,width){
    const lat0=g.at.lat,lon0=g.at.lon,k=Math.cos(lat0*Math.PI/180);
    const to=([lon,lat])=>[(lon-lon0)*111320*k,(lat-lat0)*110574];
    const focus=[...(g.parcel?g.parcel.polygons.flat(2):[]),...g.parts.filter(p=>p.target).flatMap(p=>p.polygons.flat(2))].map(to);
    if(!focus.length)return;
    const xs=focus.map(p=>p[0]),ys=focus.map(p=>p[1]);
    let x0=Math.min(...xs,0),x1=Math.max(...xs,0),y0=Math.min(...ys,0),y1=Math.max(...ys,0);
    const pad=Math.max(12,(x1-x0+y1-y0)*0.18);x0-=pad;x1+=pad;y0-=pad;y1+=pad;
    const boxH=250;need(boxH+44);
    let y=getY();
    const bx=M,by=y,bw=width,bh=boxH,s=Math.min((bw-20)/(x1-x0),(bh-20)/(y1-y0));
    const cx=bx+bw/2-((x0+x1)/2)*s,cy=by+bh/2+((y0+y1)/2)*s;
    const P=q=>{const [x,yy]=to(q);return [cx+x*s,cy-yy*s]};
    doc.rect(bx,by,bw,bh,{fill:C.bg,stroke:C.ink,lw:0.6});
    doc.save();doc.clip(bx+1,by+1,bw-2,bh-2);
    if(g.parcel)doc.poly(g.parcel.polygons.flatMap(poly=>poly.map(r=>r.map(P))),{fill:'#ffe3d6'});
    for(const p of g.parts)doc.poly(p.polygons.flatMap(poly=>poly.map(r=>r.map(P))),p.target?{fill:'#ff6a1f',stroke:C.ink,lw:0.6}:{fill:'#e4e1d9',stroke:'#121211',lw:0.4});
    if(g.parcel)doc.poly(g.parcel.polygons.flatMap(poly=>poly.map(r=>r.map(P))),{stroke:'#FF4F00',lw:1.6,dash:[4,2.5]});
    const [px,py]=P([g.at.lon,g.at.lat]);doc.circle(px,py,4,{fill:'#ff5a1f',stroke:'#ffffff',lw:1.2});
    doc.restore();
    doc.poly([[[bx+bw-24,by+14],[bx+bw-30,by+32],[bx+bw-24,by+28],[bx+bw-18,by+32]]],{fill:C.ink});
    doc.text(bx+bw-24,by+44,'N',{size:8,bold:true,color:C.ink,align:'center'});
    const nice=[5,10,20,25,50,100,200,500].find(v=>v*s>=50)||500,L=nice*s;
    doc.rect(bx+12,by+bh-18,L,4,{fill:C.ink});doc.rect(bx+12+L/2,by+bh-18,L/2,4,{fill:'#ffffff',stroke:C.ink,lw:0.5});
    doc.text(bx+12,by+bh-22,'0',{size:7,color:C.ink});doc.text(bx+12+L,by+bh-22,nice+' m',{size:7,color:C.ink,align:'center'});
    y=by+bh+8;
    const items=[['#ffe3d6','#FF4F00','Parcela'],['#ff6a1f',C.ink,'Edificación de la finca'],['#e3e6dd','#b3b8ad','Otras edificaciones']];
    let x=bx;
    for(const [f,s2,t] of items){doc.rect(x,y+2,10,7,{fill:f,stroke:s2,lw:0.5});x+=14;x+=doc.text(x,y+8.5,t,{size:7.6,color:C.muted})+14}
    doc.circle(x+4,y+5.5,3,{fill:'#ff5a1f'});doc.text(x+11,y+8.5,'Punto consultado',{size:7.6,color:C.muted});
    y+=14;
    doc.text(M,y+8,'Geometría INSPIRE de la Dirección General del Catastro. Precisión nominal de la escala de captura; no sustituye una medición.',{size:7.2,color:C.faint});
    setY(y+22);
  }
  return {build,STYLE,scene};
})();
if(typeof module!=='undefined')module.exports=Informe;
