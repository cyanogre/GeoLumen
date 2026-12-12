'use strict';
/* Conclusiones automáticas. Solo se redactan a partir de los hechos que recibe (los que la persona ha elegido)
   y cada frase dice de qué fuente sale. Reglas prudentes:
   - nunca se afirma ausencia de riesgo: «sin intersección» se explica como «no consta en la cartografía»;
   - un dato colaborativo, calculado o supuesto se presenta como tal;
   - lo que no se pudo consultar se dice, con el visor oficial donde comprobarlo. */
const Conclusiones=(()=>{
  const TONES={favorable:'Favorable',atencion:'A revisar',riesgo:'Importante',desconocido:'Sin datos',neutro:'Dato'};
  const find=(F,label)=>F.find(f=>f.label===label);
  const starts=(F,p)=>F.filter(f=>f.label.startsWith(p));
  const d=f=>f&&f.data||{};
  // Minúscula inicial sin estropear siglas ni números romanos (VII, NCSE-02, ICV, T100).
  const lower=t=>String(t).split(' ').map(w=>/[A-Z0-9]{2,}|^[IVX]+$/.test(w)?w:w.toLowerCase()).join(' ');
  const roman=n=>['','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'][Math.round(n)]||String(n);
  const num=v=>v.toLocaleString('es-ES');
  /* ¿Importa el planeamiento para esta compra? Casa o edificio entero, obra nueva, solar o suelo no urbano. */
  function plan_(F,now){
    const cv=find(F,'Clasificación urbanística (ICV)'),cls=find(F,'Clase de suelo'),clsText=cv?cv.value:cls?cls.value:'';
    const nu=/no urbanizable|rural|rústico|SNU/i.test(clsText),uz=/urbanizable/i.test(clsText)&&!nu;
    const finca=find(F,'Tipo de finca'),year=find(F,'Año de construcción'),yr=year&&d(year).year,uso=find(F,'Uso principal'),usoTxt=uso?String(uso.value):'';
    const piso=!!find(F,'Inmuebles en la parcela')||!!(finca&&/divisi[oó]n horizontal/i.test(finca.value)&&!/sin divisi/i.test(finca.value));
    const nueva=!!yr&&now.getFullYear()-yr<=3,solar=/suelo sin edif|solar/i.test(usoTxt);
    return {nu,uz,nueva,solar,piso,matters:!piso||nueva||solar||nu||uz};
  }
  function build(facts,warnings=[],ctx={}){
    const F=facts||[],items=[],memo={};
    const cap=t=>t.charAt(0).toUpperCase()+t.slice(1);
    const add=(section,tone,title,text)=>items.push({section,tone,title:cap(title),text:cap(text)});
    const para=(section,text)=>{if(text)(memo[section]=memo[section]||[]).push(text)};
    const now=ctx.now||new Date();
    /* 1 · Inmueble */
    const rc=find(F,'Referencia catastral'),conflict=warnings.some(w=>w.severity==='conflicto'&&w.section==='inmueble');
    const uso=find(F,'Uso principal'),sup=find(F,'Superficie construida'),year=find(F,'Año de construcción'),units=find(F,'Inmuebles en la parcela');
    const parts=find(F,'Partes edificadas'),parcel=find(F,'Superficie gráfica de parcela');
    if(rc){
      const id=/^[0-9A-Z]{14}/.test(rc.value)?rc.value:'';
      if(conflict)add('inmueble','riesgo','La identificación de la finca no está clara','CartoCiudad y el Catastro señalan referencias distintas para esta posición. Antes de usar superficie, año o uso, comprueba en la Sede del Catastro cuál es la finca que te interesa.');
      else if(rc.level==='contrastado')add('inmueble','favorable','Finca identificada en dos fuentes','La dirección buscada y la posición en el mapa conducen a la misma referencia catastral ('+id.slice(0,14)+'). Es una base sólida para el resto de datos del inmueble.');
      para('inmueble',id?'El inmueble se identifica con la referencia catastral '+id+(rc.level==='contrastado'?', coincidente en CartoCiudad y en la consulta del Catastro por coordenadas':', según '+(rc.source||'el Catastro'))+'.':'No se ha obtenido una referencia catastral para el punto consultado: '+rc.value.toLowerCase()+'.');
    }
    const desc=[uso&&'uso '+uso.value.toLowerCase(),sup&&'una superficie construida catastral de '+sup.value,year&&'año de construcción '+year.value].filter(Boolean);
    if(desc.length)para('inmueble','Según los datos no protegidos del Catastro, consta con '+desc.join(', ')+'.'+(sup?' La superficie construida incluye, en división horizontal, la parte proporcional de elementos comunes; no es la superficie útil.':''));
    if(units)para('inmueble','La parcela contiene '+units.value+', lo que indica un régimen de división horizontal.');
    if(parts){const fl=d(parts).floors;para('inmueble','La edificación de la parcela, según la cartografía INSPIRE del Catastro, se compone de '+parts.value+'.'+(fl?' Con una hipótesis de 3 m por planta, la altura aproximada es de unos '+fl*3+' m.':''))}
    if(parcel)para('inmueble','La superficie gráfica de la parcela es de '+parcel.value+', medida sobre la cartografía catastral (precisión nominal de su escala de captura).');
    const y=year&&Number(d(year).year||year.value);
    if(y){
      const age=now.getFullYear()-y;
      const era=F.filter(f=>d(f).epoca),hot=era.filter(f=>d(f).tone==='atencion').map(f=>lower(f.label.replace('Por su época · ','')));
      if(hot.length)add('inmueble','atencion','Revisiones típicas de un edificio de '+y,'Por las normas vigentes al construirse (≈'+age+' años), conviene comprobar: '+hot.join('; ')+'. Una reforma integral puede haber resuelto parte; lo confirma una inspección técnica.');
      else if(y<2007)add('inmueble','neutro','Construido antes del Código Técnico','Año '+y+': anterior al CTE de 2006, que endureció aislamiento, acústica y seguridad. Revisa el certificado energético.');
      else add('inmueble','favorable','Edificio posterior al Código Técnico','Año '+y+': proyectado ya con el Código Técnico de la Edificación (2006), con exigencias actuales de aislamiento y seguridad.');
    }
    const sun=starts(F,'Sol directo · fachada');
    if(sun.length){
      const best=sun.map(f=>({f,h:d(f).winter})).filter(x=>x.h!=null).sort((a,b)=>b.h-a.h)[0];
      if(best)add('inmueble',best.h>=3?'favorable':best.h>=1?'neutro':'atencion','Sol en invierno (cálculo)','La fachada '+d(best.f).orientation+' recibe ≈'+best.h.toFixed(1)+' h de sol directo el 21 de diciembre según el cálculo de VeriCasa (sombras de edificios cercanos, sin arbolado ni relieve). Compruébalo en la visita.');
    }
    /* 2 · Riesgos */
    const flood=find(F,'Inundación fluvial'),zfp=find(F,'Zona de flujo preferente'),sea=find(F,'Inundación marina T500'),pat=find(F,'PATRICOVA · peligrosidad de inundación');
    if(flood){
      const T=d(flood).T;
      if(T){
        const prob={10:'alta probabilidad (10 años)',50:'probabilidad media-alta (50 años)',100:'probabilidad media (100 años, 1 % anual)',500:'baja probabilidad (500 años)'}[T];
        add('riesgos',T<=100?'riesgo':'atencion','Dentro de una zona inundable','El punto está dentro de la lámina de '+prob+' del SNCZI (MITECO). La lámina indica extensión, no calado ni daño en el edificio: consulta la ficha del estudio, la planta del inmueble respecto a la calle y el seguro.');
        para('riesgos','Según el Sistema Nacional de Cartografía de Zonas Inundables, el punto se encuentra dentro de la zona inundable de periodo de retorno '+T+' años'+(flood.note?' ('+flood.note.replace(/\.\s*La lámina.*$/,'')+')':'')+'.');
      }else if(d(flood).outside){
        add('riesgos','neutro','No consta en las zonas inundables estatales','El SNCZI no dibuja lámina en el punto para T10–T500. Solo se cartografían los tramos estudiados: no certifica ausencia de riesgo, sobre todo cerca de barrancos o ramblas.');
        para('riesgos','El punto no intersecta las láminas de inundación T10–T500 publicadas en el SNCZI; esta cartografía cubre únicamente los tramos con riesgo potencial significativo estudiados.');
      }
    }
    if(zfp&&d(zfp).inside)add('riesgos','riesgo','En zona de flujo preferente','La ZFP limita usos y obras (Reglamento del Dominio Público Hidráulico). Cualquier reforma o ampliación requerirá informe del organismo de cuenca.');
    if(sea&&d(sea).inside)add('riesgos','riesgo','Inundación de origen marino','El punto está en la lámina T500 de inundación costera de MITECO.');
    if(pat){
      const L=d(pat).level;
      if(L)add('riesgos',L<=3?'riesgo':'atencion','PATRICOVA: peligrosidad '+L,'El plan autonómico de inundación de la Generalitat Valenciana clasifica el punto así: «'+pat.value+'». Es una fuente distinta del SNCZI y puede ser más detallada en barrancos.');
      else if(d(pat).outside)para('riesgos','El PATRICOVA de la Generalitat Valenciana no asigna peligrosidad de inundación al punto consultado.');
    }
    const sis=find(F,'Peligrosidad sísmica');
    if(sis&&d(sis).int){
      const I=d(sis).int,ab=d(sis).ab;
      add('riesgos',I>=8?'riesgo':I>=7?'atencion':'neutro','Peligrosidad sísmica '+roman(I),'Intensidad esperada '+roman(I)+' (EMS-98) para 475 años según el IGN'+(ab?'; la aceleración básica municipal de la NCSE-02 es '+num(ab)+' g, valor a partir del cual la norma es, con carácter general, de aplicación':'')+'. '+(y&&y<1974&&I>=7?'El edificio es anterior a la norma sismorresistente PDS-1 (1974).':'Es peligrosidad regional: el suelo y la estructura modifican el efecto real.'));
      para('riesgos','La peligrosidad sísmica del emplazamiento, según el mapa del IGN de 2015, corresponde a una intensidad '+roman(I)+' para un periodo de retorno de 475 años'+(d(sis).pga?' y una aceleración máxima en roca de '+num(d(sis).pga)+' g':'')+'.');
    }
    const rad=find(F,'Potencial de radón');
    if(rad&&d(rad).max!=null){
      const m=d(rad).max;
      add('riesgos',m>300?'riesgo':m>200?'atencion':'neutro','Radón: '+rad.value,m>300?'Zona con potencial alto según el CSN (P90 por encima del nivel de referencia de 300 Bq/m³). Mide el radón en la vivienda, sobre todo en plantas bajas y sótanos; el CTE DB HS 6 exige protección en obra nueva.':'Potencial por cuadrícula del CSN. Solo una medición en la vivienda da el valor real.');
    }
    const far=[];
    for(const k of ['Ln','Lden']){
      const r=find(F,'Ruido '+k);
      if(r&&d(r).lines&&d(r).lines.length){const top=Math.max(...d(r).lines);
        add('riesgos',top>=(k==='Ln'?55:65)?'atencion':'neutro','Ruido: isófonas '+k+' junto a la vivienda','A menos de 50 m pasan curvas de '+[...new Set(d(r).lines)].sort((a,b)=>a-b).join(', ')+' dB '+k+(k==='Ln'?' (noche)':' (día-tarde-noche)')+' de los mapas estratégicos de MITECO. No es el nivel en tu fachada: indica que hay una fuente de ruido cartografiada próxima.')}
      else if(r&&d(r).far)far.push(k);
    }
    if(far.length)add('riesgos','favorable','Lejos de los focos de ruido cartografiados','Los mapas estratégicos de MITECO ('+far.join(' y ')+') no tienen isófonas cerca de la vivienda: las grandes carreteras, vías férreas, aeropuertos o zonas urbanas ruidosas cartografiadas quedan lejos. No cubren el ruido de calle, vecinos u ocio.');
    const fire=find(F,'Incendios forestales registrados'),lot=find(F,'Terreno forestal (LOTUP DA7)');
    if(fire&&d(fire).n)add('riesgos','atencion','Incendios forestales en el punto','El registro del ICV recoge '+fire.value+' en este punto. Revisa la vegetación cercana y las medidas de autoprotección.');
    if(lot&&d(lot).inside)add('riesgos','atencion','Interfaz urbano-forestal','La Generalitat incluye el punto en «'+lot.value+'» (disposición adicional 7.ª de la LOTUP): pueden exigirse franjas de protección y planes de autoprotección frente a incendios.');
    /* Pulso social (OpenStreetMap, Wikipedia, Commons): actividad mapeada por la gente, nunca calidad ni seguridad. */
    const soc=k=>F.find(f=>f.section==='social'&&d(f).key===k),lv=k=>soc(k)?d(soc(k)).level:null;
    if(lv('nocturno')>=2)add('social','atencion','Ocio nocturno cerca',soc('nocturno').value.replace(/^[^·]*·\s*/,'')+' (OpenStreetMap). El ruido de ocio no figura en los mapas oficiales: visita la calle un fin de semana por la noche.');
    if(lv('turismo')>=2)add('social','atencion','Zona con presión turística',soc('turismo').value.replace(/^[^·]*·\s*/,'')+'. Puede haber viviendas de uso turístico en el edificio: pregunta a la comunidad de propietarios.');
    if(lv('vida')>=2&&!(lv('nocturno')>=2))add('social','favorable','Barrio con vida de calle',soc('vida').value.replace(/^[^·]*·\s*/,'')+' (OpenStreetMap): comercio y servicios cotidianos a pie.');
    if(lv('vida')===0)add('social','neutro','Zona tranquila',soc('vida').value.replace(/^[^·]*·\s*/,'')+': poco comercio a pie de calle según OpenStreetMap. Más calma, pero más dependencia del coche para lo diario.');
    /* Quién vive aquí (INE, oficial): renta y edad de la sección censal frente al municipio. */
    const cen=k=>F.find(f=>f.section==='social'&&d(f).census===k);
    const rr=cen('renta'),ag=cen('mayores'),kd=cen('menores');
    if(rr&&d(rr).sec!=null&&d(rr).mun){const x=Math.round((d(rr).sec/d(rr).mun-1)*100);
      if(x>=15)add('social','neutro','Zona de rentas altas para '+d(rr).town,'Renta neta media por persona de '+rr.value.replace(/ \(.*$/,'')+', un '+x+' % por encima de la media municipal (INE). Suele ir con precios de vivienda más altos.');
      else if(x<=-15)add('social','neutro','Zona de rentas más bajas que '+d(rr).town,'Renta neta media por persona de '+rr.value.replace(/ \(.*$/,'')+', un '+(-x)+' % por debajo de la media municipal (INE). Compara precios con calles cercanas.')}
    if(ag&&d(ag).sec>=25)add('social','neutro','Barrio envejecido',ag.value.replace(/ · .*$/,'')+' de los vecinos supera los 65 años (INE). Suele ser una zona tranquila; puede haber menos servicios para familias jóvenes.');
    else if(kd&&d(kd).sec>=20)add('social','favorable','Barrio de familias',kd.value.replace(/ · .*$/,'')+' de los vecinos son menores de 18 años (INE).');
    const prof=F.find(f=>f.section==='social'&&d(f).profile);
    if(prof)para('social','Del cruce de la estadística oficial de renta y población del INE con lo que la gente cartografía, documenta y fotografía (OpenStreetMap, Wikipedia y Wikimedia Commons) se desprende el siguiente perfil: '+prof.value.charAt(0).toLowerCase()+prof.value.slice(1)+' Los datos del INE describen la sección censal, no el edificio; los colaborativos no valoran la calidad ni la seguridad del entorno.');
    /* 3 · Entorno y conectividad */
    const osm=F.filter(f=>f.level==='colaborativo'&&d(f).d!=null);
    if(osm.length){
      const near=osm.filter(f=>d(f).d<=800).sort((a,b)=>d(a).d-d(b).d);
      const essentials=['farmacia','super','centro','colegio','bus','proximidad'];
      const got=essentials.filter(k=>near.some(f=>d(f).kind===k));
      const list=near.slice(0,6).map(f=>f.label.split(' o ')[0].toLowerCase()+' ('+d(f).min+' min)').join(', ');
      add('entorno',got.length>=4?'favorable':got.length>=2?'neutro':'atencion',got.length>=4?'Barrio bien servido a pie':got.length>=2?'Servicios básicos a pie, incompletos':'Pocos servicios a pie',
        (list?'A menos de 10 minutos andando: '+list+'.':'No hay servicios básicos registrados a menos de 800 m.')+' Datos colaborativos de OpenStreetMap, en línea recta.');
      const hosp=osm.find(f=>d(f).kind==='hospital');
      if(hosp)add('entorno',d(hosp).d<=5000?'favorable':'neutro','Hospital a '+(d(hosp).d>=1000?num(Math.round(d(hosp).d/100)/10)+' km':Math.round(d(hosp).d)+' m'),hosp.value.split(' · ')[0]+' (OpenStreetMap). Confirma en el catálogo de hospitales del Ministerio de Sanidad si es público y su cartera de servicios.');
      const tr=osm.find(f=>d(f).kind==='tren'),bus=osm.find(f=>d(f).kind==='bus');
      if(tr||bus)add('conectividad',(tr&&d(tr).d<=1000)||(bus&&d(bus).d<=300)?'favorable':'neutro','Transporte público',[tr&&'estación o parada de tren, metro o tranvía a '+Math.round(d(tr).d)+' m',bus&&'parada de autobús a '+Math.round(d(bus).d)+' m'].filter(Boolean).join(' y ')+' (OpenStreetMap). Consulta frecuencias en el operador.');
      para('entorno','En el entorno inmediato, según OpenStreetMap, '+(list?'se encuentran a distancia peatonal: '+list+'.':'no constan servicios básicos a menos de 800 m.'));
    }
    /* 4 · Urbanismo
       El planeamiento solo se recomienda revisar cuando decide algo para quien compra: una casa o un edificio entero
       (ampliar, reformar, segregar), una obra nueva o un solar, o un suelo que no es urbano. Para un piso en suelo
       urbano consolidado queda como dato en la memoria, sin aviso. */
    const plan=find(F,'Planeamiento general vigente'),cls=find(F,'Clase de suelo'),cv=find(F,'Clasificación urbanística (ICV)');
    const clsText=cv?cv.value:cls?cls.value:'';
    const {nu,uz,nueva,solar,matters:planMatters}=plan_(F,now);
    if(plan){const py=d(plan).year;
      para('urbanismo','El municipio dispone como instrumento de planeamiento general de: '+plan.value+(plan.note?' ('+plan.note+')':'')+', según el Sistema de Información Urbana.');
      if(planMatters&&py&&now.getFullYear()-py>=25)add('urbanismo','atencion','Plan general de '+py,'Un plan de más de 25 años suele acumular modificaciones puntuales. '+(nueva?'Para una obra nueva, comprueba que la licencia se ajusta a las modificaciones vigentes.':'Si piensas ampliar, reformar o cambiar el uso, consulta el texto refundido y las modificaciones en el ayuntamiento.'))}
    if(clsText){
      if(!nu&&!uz&&!planMatters)para('urbanismo','El suelo es urbano. Para un piso en un edificio existente, el planeamiento rara vez cambia la compra; importa si el edificio está protegido o fuera de ordenación, algo que figura en la nota simple o en el certificado urbanístico.');
      else add('urbanismo',nu?'atencion':uz?'atencion':'neutro',nu?'Suelo no urbanizable o rural':uz?'Suelo urbanizable':'Suelo urbano',
        nu?'En suelo no urbanizable una vivienda puede ser legal, estar fuera de ordenación o en situación irregular. Pide al ayuntamiento la licencia de la construcción y un certificado urbanístico.':
        uz?'El suelo está pendiente de desarrollo: pueden existir cargas de urbanización. Pregunta en el ayuntamiento por el programa de actuación.':
        'Clasificación urbana según '+(cv?'el planeamiento aprobado (ICV)':'el SIU')+'. '+(solar||nueva?'En un solar o una obra nueva, la ficha de zona del plan fija altura, edificabilidad y usos.':'En una casa, la ficha de zona del plan dice si puedes ampliar o añadir plantas.'));
      para('urbanismo','El suelo se clasifica como '+clsText.toLowerCase()+(cv?', según la cartografía de planeamiento del Institut Cartogràfic Valencià':', según la armonización del Ministerio')+'. Esta información es orientativa; la vinculante es la del documento de planeamiento aprobado.');
    }
    /* 5 · Economía */
    const price=find(F,'Precio de compra'),q=find(F,'Cuota mensual estimada'),eff=find(F,'Esfuerzo sobre ingresos netos'),tax=find(F,'Impuestos de compra'),fees=find(F,'Notaría, registro, gestoría y tasación');
    if(price){
      para('economia','Con un precio supuesto de '+price.value+(tax?', unos impuestos estimados de '+tax.value:'')+(fees?' y gastos de '+fees.value:'')+(q?', la cuota mensual estimada sería de '+q.value:'')+'. Son cálculos sobre supuestos introducidos por ti, no una oferta de financiación.');
      if(eff&&d(eff).effort!=null){const e=d(eff).effort;
        add('economia',e>0.35?'riesgo':e>0.3?'atencion':'favorable','Esfuerzo del '+Math.round(e*100)+' % de los ingresos',e>0.35?'Supera el 35 % que suelen usar las entidades como límite prudente.':e>0.3?'Cerca del límite habitual del 30–35 %.':'Dentro del rango que suelen considerar asumible las entidades.')}
    }
    /* Sin datos: se dice y se remite a la fuente */
    const unknown=F.filter(f=>f.level==='desconocido');
    if(unknown.length)add('fuentes','desconocido','Datos que no se han podido consultar aquí',unknown.map(f=>lower(f.label)).join(', ')+'. Cada uno indica dónde consultarlo en el visor oficial.');
    // Resumen
    const count=t=>items.filter(i=>i.tone===t).length;
    const counts={favorable:count('favorable'),atencion:count('atencion'),riesgo:count('riesgo'),desconocido:count('desconocido')};
    const head=[];
    if(counts.riesgo)head.push(counts.riesgo+(counts.riesgo>1?' aspectos importantes':' aspecto importante'));
    if(counts.atencion)head.push(counts.atencion+' a revisar');
    if(counts.favorable)head.push(counts.favorable+(counts.favorable>1?' favorables':' favorable'));
    const priority=items.filter(i=>i.tone==='riesgo').concat(items.filter(i=>i.tone==='atencion')).slice(0,3).map(i=>lower(i.title));
    const text=!items.length?'Todavía no hay datos suficientes para redactar conclusiones.':
      'Con los '+F.length+' datos seleccionados, VeriCasa identifica '+(head.join(', ')||'solo información descriptiva')+'. '+
      (priority.length?'Antes de comprar conviene revisar: '+priority.join('; ')+'. ':'No aparecen alertas en las fuentes consultadas, lo que no sustituye una visita técnica. ')+
      'Las conclusiones se basan solo en las fuentes citadas y su nivel de verificación.';
    return {items,memo,counts,summary:text,TONES};
  }
  /* Riesgos separados, uno por fila, con un estado claro: alto, revisar, bajo o sin dato.
     «Bajo» solo dice que la fuente oficial no marca el punto; nunca certifica ausencia de riesgo.
     Ln y Lden van en filas distintas; la falta de respuesta o de cobertura es «sin dato». */
  const RISK_ORDER=['inundacion','mar','sismo','ruido_lden','ruido_ln','radon','incendio','terreno'];
  function risks(F,opts={}){
    const out=[],row=(key,label,status,text,f)=>out.push({key,label,status,text,fact:f||null});
    const dz=f=>!f||f.level==='desconocido'||d(f).fallback;
    // Inundación fluvial: SNCZI y, en la C. Valenciana, PATRICOVA; se toma el peor de los dos.
    const fl=find(F,'Inundación fluvial'),zfp=find(F,'Zona de flujo preferente'),pat=find(F,'PATRICOVA · peligrosidad de inundación'),flU=F.find(f=>f.section==='riesgos'&&/^Inundación fluvial y costera$/.test(f.label));
    let st=null,tx='',ff=null;
    if(fl&&d(fl).T){st=d(fl).T<=100?'alto':'revisar';tx='Zona inundable de periodo de retorno '+d(fl).T+' años';ff=fl}
    else if(fl&&d(fl).outside){st='bajo';tx='Fuera de las zonas inundables cartografiadas';ff=fl}
    if(zfp&&d(zfp).inside){st='alto';tx='En zona de flujo preferente';ff=zfp}
    if(pat&&d(pat).level){const lv=d(pat).level,s2=lv<=3?'alto':'revisar';if(!st||st==='bajo'||(s2==='alto'&&st!=='alto')){st=s2;tx='PATRICOVA: '+pat.value;ff=pat}}
    if(st)row('inundacion','Inundación',st,tx,ff);else row('inundacion','Inundación','sin dato','Consúltalo en el visor oficial',fl||flU);
    const sea=find(F,'Inundación marina T500');
    if(sea&&!dz(sea))row('mar','Mar y costa',d(sea).inside?'revisar':'bajo',d(sea).inside?'Zona inundable de origen marino (500 años)':'Fuera de la zona inundable marina',sea);
    else row('mar','Mar y costa','sin dato','Consúltalo en el visor oficial',sea||flU);
    const sis=find(F,'Peligrosidad sísmica');
    if(sis&&d(sis).int){const i=d(sis).int;row('sismo','Terremotos',i>=8?'alto':i>=7?'revisar':'bajo',sis.value.replace(/ · PGA.*$/,''),sis)}
    else row('sismo','Terremotos','sin dato','Consúltalo en el visor oficial',sis);
    for(const [k,name,hi,mid,label] of [['lden','Lden',65,55,'Ruido de tráfico y grandes focos'],['ln','Ln',55,50,'Ruido por la noche']]){
      const f=find(F,'Ruido '+name),x=d(f);
      if(!f||dz(f)){row('ruido_'+k,label+' ('+name+')','sin dato','Consúltalo en el visor oficial',f);continue}
      const top=x.lines?Math.max(...x.lines):x.nearest;
      if(x.lines)row('ruido_'+k,label+' ('+name+')',top>=hi?'alto':top>=mid?'revisar':'bajo','Hasta '+top+' dB '+name+' junto a la vivienda',f);
      else row('ruido_'+k,label+' ('+name+')','bajo',f.value,f);
    }
    const rad=find(F,'Potencial de radón');
    if(rad&&d(rad).max!=null){const m=d(rad).max;row('radon','Radón',m>=300?'alto':m>=100?'revisar':'bajo',rad.value,rad)}
    else row('radon','Radón','sin dato','Consúltalo en el visor oficial',rad);
    const fire=find(F,'Incendios forestales registrados'),lot=find(F,'Terreno forestal (LOTUP DA7)');
    if((fire&&!dz(fire))||(lot&&!dz(lot))){
      const burnt=fire&&d(fire).n,wild=lot&&d(lot).inside;
      row('incendio','Incendio forestal',burnt||wild?'revisar':'bajo',burnt?fire.value:wild?'En interfaz urbano-forestal':'Sin incendios registrados ni interfaz forestal',burnt?fire:lot);
    }else row('incendio','Incendio forestal','sin dato',opts.valencia?'Consúltalo en el visor oficial':'Sin fuente automática en esta comunidad',fire||lot);
    row('terreno','Deslizamientos y suelo','sin dato','Sin servicio nacional abierto por punto',find(F,'Deslizamientos y expansividad del suelo'));
    return out;
  }
  return {build,TONES,risks,RISK_ORDER,planMatters:(F,now=new Date())=>plan_(F||[],now).matters};
})();
if(typeof module!=='undefined')module.exports=Conclusiones;
