'use strict';
/* Generador de PDF 1.4 mínimo y sin dependencias: Helvetica y Helvetica-Bold con WinAnsiEncoding,
   texto con ajuste de línea, rectángulos, líneas, polígonos y enlaces. Coordenadas en puntos desde
   la esquina superior izquierda de una página A4 (595 × 842). */
const PDF=(()=>{
  const W=595.28,H=841.89;
  const reg=[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,
    1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,
    333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  const bold=[278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,
    975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,
    333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
  const special={'€':0x80,'‚':0x82,'„':0x84,'…':0x85,'‘':0x91,'’':0x92,'“':0x93,'”':0x94,'•':0x95,'–':0x96,'—':0x97,'™':0x99};
  const swap={'✓':'','≈':'~','φ':'lat','λ':'lon','∑':'','∅':'','↗':'','⚠':'!','→':'->','≤':'<=','≥':'>=','\u00a0':' ','\u202f':' '};
  // Texto Unicode → bytes WinAnsi (como cadena de caracteres < 256).
  function encode(s){
    let out='';
    for(const ch of String(s==null?'':s)){
      if(ch in swap){out+=swap[ch];continue}
      const c=ch.codePointAt(0);
      if(c>=32&&c<127||c>=0xa0&&c<=0xff){out+=String.fromCharCode(c);continue}
      if(special[ch]){out+=String.fromCharCode(special[ch]);continue}
      const base=ch.normalize('NFD')[0];
      out+=base&&base.codePointAt(0)<127?base:'?';
    }
    return out;
  }
  function width(enc,size,b){
    const t=b?bold:reg;let w=0;
    for(const ch of enc){
      const c=ch.charCodeAt(0);
      if(c>=32&&c<127)w+=t[c-32];
      else if(c===0x97||c===0x85)w+=1000;
      else if(c===0xb7)w+=278;
      else if(c>=0xc0){const base=String.fromCharCode(c).normalize('NFD')[0].charCodeAt(0);w+=base>=32&&base<127?t[base-32]:556}
      else w+=556;
    }
    return w*size/1000;
  }
  const measure=(s,size,b)=>width(encode(s),size,b);
  function wrap(s,size,b,max){
    const lines=[];
    for(const para of String(s==null?'':s).split('\n')){
      let line='';
      for(const word of para.split(/\s+/).filter(Boolean)){
        const tryLine=line?line+' '+word:word;
        if(measure(tryLine,size,b)<=max){line=tryLine;continue}
        if(line)lines.push(line);
        // Palabras más largas que la línea (URL, referencias): se cortan por caracteres.
        let rest=word;
        while(measure(rest,size,b)>max){
          let n=rest.length;while(n>1&&measure(rest.slice(0,n),size,b)>max)n--;
          lines.push(rest.slice(0,n));rest=rest.slice(n);
        }
        line=rest;
      }
      lines.push(line);
    }
    return lines;
  }
  const esc=s=>s.replace(/[\\()]/g,m=>'\\'+m).replace(/[\x80-\xff]/g,c=>'\\'+c.charCodeAt(0).toString(8).padStart(3,'0'));
  const n=v=>(Math.round(v*100)/100).toString();
  const rgb=hex=>{const h=hex.replace('#','');return [0,2,4].map(i=>n(parseInt(h.slice(i,i+2),16)/255)).join(' ')};
  // Trayectoria SVG (M L H V C S Q T A Z, absolutas y relativas) → segmentos absolutos con cúbicas.
  function svgPath(d){
    const tok=String(d).match(/[MmLlHhVvCcSsQqTtAaZz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g)||[];
    const out=[];let i=0,cmd='',x=0,y=0,sx=0,sy=0,cx=0,cy=0,qx=0,qy=0,prev='';
    const num=()=>parseFloat(tok[i++]);
    const cubic=(a,b,c,e,f,g)=>{out.push(['C',a,b,c,e,f,g]);x=f;y=g};
    const quad=(qa,qb,ex,ey)=>{qx=qa;qy=qb;cubic(x+2/3*(qa-x),y+2/3*(qb-y),ex+2/3*(qa-ex),ey+2/3*(qb-ey),ex,ey)};
    function arc(rx,ry,rot,large,sweep,ex,ey){
      if(!rx||!ry||(x===ex&&y===ey)){out.push(['L',ex,ey]);x=ex;y=ey;return}
      rx=Math.abs(rx);ry=Math.abs(ry);const ph=rot*Math.PI/180,cs=Math.cos(ph),sn=Math.sin(ph);
      const dx=(x-ex)/2,dy=(y-ey)/2,x1=cs*dx+sn*dy,y1=-sn*dx+cs*dy;
      let L=x1*x1/(rx*rx)+y1*y1/(ry*ry);if(L>1){rx*=Math.sqrt(L);ry*=Math.sqrt(L)}
      let k=Math.sqrt(Math.max(0,(rx*rx*ry*ry-rx*rx*y1*y1-ry*ry*x1*x1)/(rx*rx*y1*y1+ry*ry*x1*x1)));if(large===sweep)k=-k;
      const cxp=k*rx*y1/ry,cyp=-k*ry*x1/rx,ccx=cs*cxp-sn*cyp+(x+ex)/2,ccy=sn*cxp+cs*cyp+(y+ey)/2;
      const ang=(ux,uy,vx,vy)=>Math.atan2(ux*vy-uy*vx,ux*vx+uy*vy);
      let t1=ang(1,0,(x1-cxp)/rx,(y1-cyp)/ry),dt=ang((x1-cxp)/rx,(y1-cyp)/ry,(-x1-cxp)/rx,(-y1-cyp)/ry);
      if(!sweep&&dt>0)dt-=2*Math.PI;else if(sweep&&dt<0)dt+=2*Math.PI;
      const segs=Math.ceil(Math.abs(dt)/(Math.PI/2)),h=dt/segs,a=4/3*Math.tan(h/4);
      const P=(t,m)=>{const px=rx*Math.cos(t),py=ry*Math.sin(t),qx2=-rx*Math.sin(t)*m,qy2=ry*Math.cos(t)*m;return [ccx+cs*px-sn*py,ccy+sn*px+cs*py,cs*qx2-sn*qy2,sn*qx2+cs*qy2]};
      for(let s2=0;s2<segs;s2++){const [ax,ay,adx,ady]=P(t1,a),[bx,by,bdx,bdy]=P(t1+h,a);cubic(ax+adx,ay+ady,bx-bdx,by-bdy,bx,by);t1+=h}
      x=ex;y=ey;
    }
    while(i<tok.length){
      if(/[A-Za-z]/.test(tok[i]))cmd=tok[i++];
      const r=cmd===cmd.toLowerCase(),C=cmd.toUpperCase(),ox=r?x:0,oy=r?y:0;
      if(C==='Z'){out.push(['Z']);x=sx;y=sy;prev='Z';continue}
      if(C==='M'){x=ox+num();y=oy+num();sx=x;sy=y;out.push(['M',x,y]);cmd=r?'l':'L'}
      else if(C==='L'){x=ox+num();y=oy+num();out.push(['L',x,y])}
      else if(C==='H'){x=ox+num();out.push(['L',x,y])}
      else if(C==='V'){y=oy+num();out.push(['L',x,y])}
      else if(C==='C'){const a=[ox+num(),oy+num(),ox+num(),oy+num(),ox+num(),oy+num()];cx=a[2];cy=a[3];cubic(...a)}
      else if(C==='S'){const r1=/[CS]/.test(prev)?[2*x-cx,2*y-cy]:[x,y],a=[ox+num(),oy+num(),ox+num(),oy+num()];cx=a[0];cy=a[1];cubic(r1[0],r1[1],...a)}
      else if(C==='Q'){const a=[ox+num(),oy+num(),ox+num(),oy+num()];quad(...a)}
      else if(C==='T'){const q=/[QT]/.test(prev)?[2*x-qx,2*y-qy]:[x,y];quad(q[0],q[1],ox+num(),oy+num())}
      else if(C==='A'){const a=[num(),num(),num(),num(),num()];arc(a[0],a[1],a[2],a[3],a[4],ox+num(),oy+num())}
      else{i++;continue}
      prev=C;
    }
    return out;
  }
  function create(meta={}){
    const pages=[];let cur=null;
    const doc={
      W,H,pages,
      addPage(){cur={ops:[],links:[]};pages.push(cur);return pages.length},
      get page(){return pages.length},
      // Vuelve a una página ya creada (1…n) para añadir, por ejemplo, la numeración «Hoja i de n».
      goto(i){cur=pages[i-1]},
      text(x,y,s,o={}){
        const size=o.size||10,e=encode(s);
        let tx=x;if(o.align==='right')tx=x-width(e,size,o.bold);else if(o.align==='center')tx=x-width(e,size,o.bold)/2;
        cur.ops.push('BT /'+(o.bold?'F2':'F1')+' '+n(size)+' Tf '+rgb(o.color||'#10231f')+' rg '+n(tx)+' '+n(H-y)+' Td ('+esc(e)+') Tj ET');
        return width(e,size,o.bold);
      },
      rect(x,y,w,h,o={}){
        const p=n(x)+' '+n(H-y-h)+' '+n(w)+' '+n(h)+' re';
        if(o.fill&&o.stroke)cur.ops.push(rgb(o.fill)+' rg '+rgb(o.stroke)+' RG '+n(o.lw||0.6)+' w '+p+' B');
        else if(o.fill)cur.ops.push(rgb(o.fill)+' rg '+p+' f');
        else cur.ops.push(rgb(o.stroke||'#000000')+' RG '+n(o.lw||0.6)+' w '+p+' S');
      },
      round(x,y,w,h,r,o={}){
        const k=0.5523*r,X=x,Y=H-y-h,P=[];
        P.push(n(X+r)+' '+n(Y)+' m',n(X+w-r)+' '+n(Y)+' l',n(X+w-r+k)+' '+n(Y)+' '+n(X+w)+' '+n(Y+r-k)+' '+n(X+w)+' '+n(Y+r)+' c',
          n(X+w)+' '+n(Y+h-r)+' l',n(X+w)+' '+n(Y+h-r+k)+' '+n(X+w-r+k)+' '+n(Y+h)+' '+n(X+w-r)+' '+n(Y+h)+' c',
          n(X+r)+' '+n(Y+h)+' l',n(X+r-k)+' '+n(Y+h)+' '+n(X)+' '+n(Y+h-r+k)+' '+n(X)+' '+n(Y+h-r)+' c',
          n(X)+' '+n(Y+r)+' l',n(X)+' '+n(Y+r-k)+' '+n(X+r-k)+' '+n(Y)+' '+n(X+r)+' '+n(Y)+' c','h');
        cur.ops.push((o.fill?rgb(o.fill)+' rg ':'')+(o.stroke?rgb(o.stroke)+' RG '+n(o.lw||0.6)+' w ':'')+(o.dash?'['+o.dash.join(' ')+'] 0 d ':'')+P.join(' ')+' '+(o.fill&&o.stroke?'B':o.fill?'f':'S')+(o.dash?' [] 0 d':''));
      },
      line(x1,y1,x2,y2,o={}){cur.ops.push(rgb(o.color||'#000000')+' RG '+n(o.lw||0.6)+' w '+(o.dash?'['+o.dash.join(' ')+'] 0 d ':'')+n(x1)+' '+n(H-y1)+' m '+n(x2)+' '+n(H-y2)+' l S'+(o.dash?' [] 0 d':''))},
      // rings: [[ [x,y], ... ], ...] en coordenadas de página; el relleno usa par-impar para respetar huecos.
      poly(rings,o={}){
        const p=rings.filter(r=>r.length>2).map(r=>r.map(([x,y],i)=>n(x)+' '+n(H-y)+(i?' l':' m')).join(' ')+' h').join(' ');
        if(!p)return;
        const pre=(o.fill?rgb(o.fill)+' rg ':'')+(o.stroke?rgb(o.stroke)+' RG '+n(o.lw||0.6)+' w ':'')+(o.dash?'['+o.dash.join(' ')+'] 0 d ':'');
        cur.ops.push(pre+p+' '+(o.fill&&o.stroke?'B*':o.fill?'f*':'S')+(o.dash?' [] 0 d':''));
      },
      // Trayectoria SVG situada en (x,y) con escala s; relleno par-impar como fill-rule="evenodd".
      path(d,o={}){
        const X=o.x||0,Y=o.y||0,s=o.s||1,P=(a,b)=>n(X+a*s)+' '+n(H-(Y+b*s));
        const p=svgPath(d).map(c=>c[0]==='M'?P(c[1],c[2])+' m':c[0]==='L'?P(c[1],c[2])+' l':c[0]==='C'?P(c[1],c[2])+' '+P(c[3],c[4])+' '+P(c[5],c[6])+' c':'h').join(' ');
        if(!p)return;
        cur.ops.push((o.fill?rgb(o.fill)+' rg ':'')+(o.stroke?rgb(o.stroke)+' RG '+n(o.lw||0.6)+' w ':'')+p+' '+(o.fill&&o.stroke?'B*':o.fill?'f*':'S'));
      },
      circle(x,y,r,o={}){const k=0.5523*r,Y=H-y;cur.ops.push((o.fill?rgb(o.fill)+' rg ':'')+(o.stroke?rgb(o.stroke)+' RG '+n(o.lw||1)+' w ':'')+
        n(x+r)+' '+n(Y)+' m '+[[x+r,Y+k,x+k,Y+r,x,Y+r],[x-k,Y+r,x-r,Y+k,x-r,Y],[x-r,Y-k,x-k,Y-r,x,Y-r],[x+k,Y-r,x+r,Y-k,x+r,Y]].map(a=>a.map(n).join(' ')+' c').join(' ')+' h '+(o.fill&&o.stroke?'B':o.fill?'f':'S'))},
      save(){cur.ops.push('q')},restore(){cur.ops.push('Q')},
      clip(x,y,w,h){cur.ops.push(n(x)+' '+n(H-y-h)+' '+n(w)+' '+n(h)+' re W n')},
      link(x,y,w,h,url){if(/^https:\/\/[^\s()<>]+$/.test(url))cur.links.push([x,H-y-h,x+w,H-y,url])},
      // Escribe el documento. Devuelve una cadena binaria (un carácter por byte).
      build(){
        const objs=[],add=s=>{objs.push(s);return objs.length};
        const catalog=add(''),pagesId=add(''),f1=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'),
          f2=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
        const kids=[];
        for(const p of pages){
          const content=p.ops.join('\n');
          const cid=add('<< /Length '+content.length+' >>\nstream\n'+content+'\nendstream');
          const annots=p.links.map(([a,b,c,d,url])=>add('<< /Type /Annot /Subtype /Link /Rect ['+[a,b,c,d].map(n).join(' ')+'] /Border [0 0 0] /A << /S /URI /URI ('+esc(encode(url))+') >> >>'));
          kids.push(add('<< /Type /Page /Parent '+pagesId+' 0 R /MediaBox [0 0 '+n(W)+' '+n(H)+'] /Resources << /Font << /F1 '+f1+' 0 R /F2 '+f2+' 0 R >> >> /Contents '+cid+' 0 R'+
            (annots.length?' /Annots ['+annots.map(a=>a+' 0 R').join(' ')+']':'')+' >>'));
        }
        objs[catalog-1]='<< /Type /Catalog /Pages '+pagesId+' 0 R >>';
        objs[pagesId-1]='<< /Type /Pages /Kids ['+kids.map(k=>k+' 0 R').join(' ')+'] /Count '+kids.length+' >>';
        const d=meta.date||new Date(),pad=v=>String(v).padStart(2,'0');
        const info=add('<< /Title ('+esc(encode(meta.title||'VeriCasa'))+') /Producer (VeriCasa) /CreationDate (D:'+d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate())+pad(d.getHours())+pad(d.getMinutes())+pad(d.getSeconds())+') >>');
        let out='%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';const offs=[];
        objs.forEach((o,i)=>{offs.push(out.length);out+=(i+1)+' 0 obj\n'+o+'\nendobj\n'});
        const xref=out.length;
        out+='xref\n0 '+(objs.length+1)+'\n0000000000 65535 f \n'+offs.map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('');
        out+='trailer\n<< /Size '+(objs.length+1)+' /Root '+catalog+' 0 R /Info '+info+' 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
        return out;
      }
    };
    return doc;
  }
  const base64=bin=>typeof btoa==='function'?btoa(bin):Buffer.from(bin,'latin1').toString('base64');
  return {create,wrap,measure,encode,base64,svgPath,W,H};
})();
if(typeof module!=='undefined')module.exports=PDF;
