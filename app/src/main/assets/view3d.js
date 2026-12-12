'use strict';
/* Vista 3D axonométrica sin dependencias externas: la ortofoto se proyecta sobre el plano del suelo
   (transformación afín de Canvas 2D) y las partes de edificio del Catastro se extruyen por número de plantas.
   Coordenadas en metros locales: x este, y norte, z arriba. El suelo es plano: no hay modelo de relieve. */
const View3D=(()=>{
  const rad=Math.PI/180;
  function create(canvas,opts={}){
    const ctx=canvas.getContext('2d'),shade=document.createElement('canvas');
    const st={theta:-25,phi:42,zoom:1,radius:120,scene:null,sun:null,show:{parcel:true,buildings:true,shadows:true,others:true}};
    let raf=0;
    function size(){
      const r=canvas.getBoundingClientRect(),k=Math.min(devicePixelRatio||1,2);
      const w=Math.max(1,Math.round(r.width*k)),h=Math.max(1,Math.round(r.height*k));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    }
    function camera(){
      const t=st.theta*rad,p=st.phi*rad,w=canvas.width,h=canvas.height;
      return {cT:Math.cos(t),sT:Math.sin(t),sP:Math.sin(p),cP:Math.cos(p),cx:w/2,cy:h*0.56,s:st.zoom*Math.min(w,h)/(2*st.radius)};
    }
    const proj=(c,x,y,z=0)=>{const xr=x*c.cT-y*c.sT,yr=x*c.sT+y*c.cT;return [c.cx+xr*c.s,c.cy-(yr*c.sP+z*c.cP)*c.s,yr]};
    function path(c,ring,z,g=ctx){ring.forEach(([x,y],i)=>{const [X,Y]=proj(c,x,y,z);i?g.lineTo(X,Y):g.moveTo(X,Y)});g.closePath()}
    function drawGround(c){
      const sc=st.scene,img=sc.ground;
      ctx.fillStyle='#e4e1d9';ctx.fillRect(0,0,canvas.width,canvas.height);
      if(!img||!img.complete||!img.naturalWidth)return;
      const G=sc.groundHalf,k=2*G/img.naturalWidth,s=c.s;
      ctx.save();
      ctx.setTransform(s*c.cT*k,-s*c.sP*c.sT*k,s*c.sT*k,s*c.sP*c.cT*k,
        c.cx-s*c.cT*G-s*c.sT*G,c.cy-s*c.sP*(-c.sT*G+c.cT*G));
      ctx.drawImage(img,0,0);
      ctx.restore();
    }
    function drawShadows(c,parts){
      const sun=st.sun;
      if(!sun||sun.elevation<=0.5||!st.show.shadows)return;
      shade.width=canvas.width;shade.height=canvas.height;
      const g=shade.getContext('2d'),len=1/Math.tan(sun.elevation*rad);
      const ox=-Math.sin(sun.azimuth*rad)*len,oy=-Math.cos(sun.azimuth*rad)*len;
      g.fillStyle='#000';
      for(const p of parts)for(const poly of p.polygons){
        const r=poly[0],dx=ox*p.h,dy=oy*p.h;
        for(let i=0;i+1<r.length;i++){
          const [a,b]=[r[i],r[i+1]];
          g.beginPath();path(c,[a,b,[b[0]+dx,b[1]+dy],[a[0]+dx,a[1]+dy]],0,g);g.fill();
        }
        g.beginPath();path(c,r.map(([x,y])=>[x+dx,y+dy]),0,g);g.fill();
      }
      ctx.save();ctx.globalAlpha=0.38;ctx.drawImage(shade,0,0);ctx.restore();
    }
    function light(nx,ny){
      const sun=st.sun;
      if(sun&&sun.elevation>0){const d=Math.sin(sun.azimuth*rad)*nx+Math.cos(sun.azimuth*rad)*ny;return 0.55+0.4*Math.max(0,d)}
      return 0.62+0.3*Math.max(0,-0.5*nx+0.85*ny);
    }
    function tint([r,g,b],f){return 'rgb('+[r,g,b].map(v=>Math.round(Math.min(255,v*f))).join(',')+')'}
    function drawPart(c,p){
      const base=p.target?[255,96,20]:[236,233,226];
      const walls=[];
      for(const poly of p.polygons)for(const r of poly)for(let i=0;i+1<r.length;i++){
        const a=r[i],b=r[i+1],len=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
        const depth=(proj(c,a[0],a[1])[2]+proj(c,b[0],b[1])[2])/2;
        walls.push({a,b,depth,nx:(b[1]-a[1])/len,ny:-(b[0]-a[0])/len});
      }
      walls.sort((u,v)=>v.depth-u.depth);
      ctx.lineWidth=Math.max(0.8,Math.min(1.6,c.s*0.05))*(devicePixelRatio||1);
      for(const w of walls){
        // Las caras sin orientación conocida se iluminan por su valor absoluto: no hace falta el sentido del anillo.
        const f=Math.max(light(w.nx,w.ny),light(-w.nx,-w.ny)*0.92);
        const [x1,y1]=proj(c,w.a[0],w.a[1],0),[x2,y2]=proj(c,w.b[0],w.b[1],0),[x3,y3]=proj(c,w.b[0],w.b[1],p.h),[x4,y4]=proj(c,w.a[0],w.a[1],p.h);
        ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.lineTo(x3,y3);ctx.lineTo(x4,y4);ctx.closePath();
        ctx.fillStyle=tint(base,f*0.86);ctx.fill();ctx.strokeStyle='#121211';ctx.stroke();
      }
      ctx.beginPath();for(const poly of p.polygons)for(const r of poly)path(c,r,p.h);
      ctx.fillStyle=tint(base,1.04);ctx.fill('evenodd');ctx.strokeStyle='#121211';ctx.stroke();
    }
    function draw(){
      raf=0;size();
      const sc=st.scene;if(!sc)return;
      const c=camera();
      ctx.setTransform(1,0,0,1,0,0);
      drawGround(c);
      const parts=(sc.parts||[]).filter(p=>p.h>0&&(st.show.others||p.target));
      if(st.show.buildings)drawShadows(c,parts);
      if(st.show.parcel&&sc.parcel){
        ctx.beginPath();for(const poly of sc.parcel)for(const r of poly)path(c,r,0.05);
        ctx.fillStyle='#ff4f0014';ctx.fill('evenodd');
        ctx.setLineDash([8,5]);ctx.lineWidth=2.5*(devicePixelRatio||1);ctx.strokeStyle='#ff4f00';ctx.stroke();ctx.setLineDash([]);
      }
      if(st.show.buildings){
        const order=parts.map(p=>{let d=-Infinity;for(const [x,y] of p.polygons[0][0])d=Math.max(d,proj(c,x,y)[2]);
          let m=Infinity;for(const [x,y] of p.polygons[0][0])m=Math.min(m,proj(c,x,y)[2]);return [p,(d+m)/2]});
        order.sort((a,b)=>b[1]-a[1]).forEach(([p])=>drawPart(c,p));
      }
      const pt=sc.point||[0,0],[px,py]=proj(c,pt[0],pt[1],0),[tx,ty]=proj(c,pt[0],pt[1],Math.max(6,st.radius*0.08));
      ctx.lineWidth=3;ctx.strokeStyle='#121211';ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(tx,ty);ctx.stroke();
      ctx.fillStyle='#ff4f00';ctx.beginPath();ctx.arc(tx,ty,7*(devicePixelRatio||1),0,7);ctx.fill();ctx.strokeStyle='#fff';ctx.stroke();
      // Rosa de los vientos
      const k=devicePixelRatio||1,ax=canvas.width-34*k,ay=40*k,n=[Math.sin(-st.theta*rad),-Math.cos(-st.theta*rad)*c.sP];
      ctx.fillStyle='#f6f4efee';ctx.beginPath();ctx.arc(ax,ay,22*k,0,7);ctx.fill();
      ctx.strokeStyle='#ff4f00';ctx.lineWidth=3*k;ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(ax+n[0]*16*k,ay+n[1]*16*k);ctx.stroke();
      ctx.fillStyle='#121211';ctx.font='bold '+11*k+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText('N',ax-n[0]*12*k,ay-n[1]*12*k);
    }
    const redraw=()=>{if(!raf)raf=requestAnimationFrame(draw)};
    // La vista de portada no captura gestos: el dedo desplaza la página y no gira la escena por accidente.
    if(opts.interactive!==false){
    const pointers=new Map();let pinch=0;
    canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY])});
    canvas.addEventListener('pointermove',e=>{
      if(!pointers.has(e.pointerId))return;
      const prev=pointers.get(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);
      if(pointers.size===1){
        st.theta=(st.theta-(e.clientX-prev[0])*0.4)%360;
        st.phi=Math.max(12,Math.min(90,st.phi+(e.clientY-prev[1])*0.3));
      }else{
        const [a,b]=[...pointers.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);
        if(pinch)st.zoom=Math.max(0.4,Math.min(8,st.zoom*d/pinch));
        pinch=d;
      }
      redraw();
    });
    const up=e=>{pointers.delete(e.pointerId);if(pointers.size<2)pinch=0};
    canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
    canvas.addEventListener('wheel',e=>{e.preventDefault();st.zoom=Math.max(0.4,Math.min(8,st.zoom*Math.exp(-e.deltaY*0.001)));redraw()},{passive:false});
    }
    addEventListener('resize',redraw);
    return {
      setScene(scene){st.scene=scene;st.radius=scene.radius||120;if(scene.ground&&!scene.ground.complete)scene.ground.addEventListener('load',redraw,{once:true});redraw()},
      setSun(sun){st.sun=sun;redraw()},
      toggle(key,on){st.show[key]=on;redraw()},
      // Giro automático lento (portada). Se detiene si la pestaña no está visible.
      spin(on){
        if(st.spinning===!!on)return;st.spinning=!!on;
        let last=0;const step=t=>{if(!st.spinning)return;if(last&&!document.hidden)st.theta=(st.theta+(t-last)*0.006)%360;last=t;draw();requestAnimationFrame(step)};
        if(on)requestAnimationFrame(step);
      },
      zoom(f){st.zoom=Math.max(0.4,Math.min(8,st.zoom*f));redraw()},
      rotate(d){st.theta=(st.theta+d)%360;redraw()},
      top(){st.phi=st.phi>80?42:90;redraw()},
      state:st,redraw,projector:()=>(c=>(x,y,z)=>proj(c,x,y,z))(camera())
    };
  }
  return {create};
})();
