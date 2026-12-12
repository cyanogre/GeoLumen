'use strict';
/* Modelo de verificación. Cada dato que muestra la app es un "hecho" con nivel, fuente, consulta y fecha.
   Los niveles no se combinan nunca en una puntuación: un dato colaborativo o calculado no hereda la
   fiabilidad de uno oficial por aparecer a su lado. Los cruces entre fuentes generan avisos visibles. */
const Facts=(()=>{
  const LEVELS={
    contrastado:{label:'Contrastado',short:'✓✓',text:'Dos fuentes oficiales independientes coinciden.'},
    oficial:{label:'Oficial en el punto',short:'✓',text:'Devuelto por un organismo oficial para este punto o esta referencia en esta consulta.'},
    modelo:{label:'Oficial · escala regional',short:'≈',text:'Fuente oficial, pero modelo o mapa a escala regional o municipal: no describe la finca concreta.'},
    colaborativo:{label:'Colaborativo',short:'◎',text:'OpenStreetMap, Wikipedia o Wikimedia Commons: datos abiertos aportados por voluntarios. Útiles, pero pueden estar incompletos o desactualizados.'},
    calculo:{label:'Cálculo de VeriCasa',short:'∑',text:'Calculado en el dispositivo a partir de otros datos, con hipótesis explícitas.'},
    supuesto:{label:'Supuesto editable',short:'?',text:'Valor por defecto o introducido por ti. No es un dato verificado.'},
    desconocido:{label:'Sin dato',short:'∅',text:'La fuente no respondió, no cubre la zona o no existe un servicio abierto.'}};
  const ORDER=['contrastado','oficial','modelo','colaborativo','calculo','supuesto','desconocido'];
  const SECTIONS={inmueble:'Inmueble',riesgos:'Riesgos',social:'Pulso social',entorno:'Entorno y servicios',conectividad:'Conectividad',urbanismo:'Urbanismo',economia:'Economía'};
  function fact(section,label,value,level,src={}){
    if(!LEVELS[level])throw Error('Nivel desconocido '+level);
    return {section,label,value:String(value==null?'':value),level,source:src.source||'',query:src.query||'',verify:src.verify||'',
      at:src.at||null,note:src.note||'',data:src.data||null};
  }
  const digits=s=>(String(s||'').match(/\d+/g)||[]);
  /* Cruces entre fuentes. Devuelve avisos {severity:'conflicto'|'aviso'|'info', section, text}. */
  function checks(s){
    const out=[],add=(severity,section,text)=>out.push({severity,section,text});
    if(s.rcCarto&&s.rcCoord){
      if(s.rcCarto.slice(0,14)!==s.rcCoord.slice(0,14))
        add('conflicto','inmueble','La referencia de CartoCiudad ('+s.rcCarto.slice(0,14)+') no coincide con la que el Catastro da en las coordenadas ('+s.rcCoord.slice(0,14)+'). Comprueba cuál es la finca antes de usar el resto de datos del inmueble.');
    }
    if(s.insideParcel===false)add('aviso','inmueble','El punto consultado queda fuera de la parcela de la referencia (calle, patio o portal). La parcela se ha identificado por referencia, no por posición.');
    if(s.cartoName&&s.dnpNumber){
      const n=digits(s.cartoName);
      if(n.length&&!n.includes(String(Number(s.dnpNumber))))add('aviso','inmueble','El número de la dirección buscada ('+n.join(', ')+') no coincide con el número que el Catastro asigna a la finca ('+Number(s.dnpNumber)+').');
    }
    if(s.singleUnit&&s.dnpSurface>0&&s.volumeSurface>0){
      const ratio=s.dnpSurface/s.volumeSurface;
      if(ratio<0.6||ratio>1.6)add('aviso','inmueble','La superficie construida del Catastro ('+Math.round(s.dnpSurface)+' m²) difiere de la estimada con huella × plantas ('+Math.round(s.volumeSurface)+' m²). Puede haber sótanos, porches, ampliaciones o datos desactualizados.');
    }
    if(s.foral)add('info','inmueble','Zona de posible catastro foral ('+s.foral+'): la Dirección General del Catastro no publica estos datos. Consulta la hacienda foral.');
    if(s.planYear&&s.now&&s.now.getFullYear()-s.planYear>=25)add('info','urbanismo','El planeamiento general vigente es de '+s.planYear+'. Puede tener modificaciones o planes de desarrollo posteriores: consulta el registro autonómico y el ayuntamiento.');
    if(s.osmTotal>0&&s.osmStale/s.osmTotal>0.5)add('info','entorno','Más de la mitad de los servicios cercanos no se han revisado en OpenStreetMap en los últimos 5 años.');
    for(const f of s.failed||[])add('aviso',f.section,f.text);
    return out;
  }
  function counts(list){const c={};for(const l of ORDER)c[l]=0;for(const f of list)c[f.level]++;return c}
  const stamp=d=>d?new Date(d).toLocaleString('es-ES',{dateStyle:'short',timeStyle:'short'}):'';
  /* Informe en texto plano, con el nivel de cada dato y la lista de fuentes consultadas. */
  function textReport({title,place,coords,created},sections,facts,warnings){
    const lines=['VeriCasa · '+title,place,coords,'Generado: '+stamp(created),'',
      'Niveles: ✓✓ contrastado · ✓ oficial en el punto · ≈ oficial regional · OSM colaborativo · ∑ cálculo · ? supuesto · ∅ sin dato',''];
    const w=warnings.filter(x=>sections.includes(x.section));
    if(w.length){lines.push('AVISOS Y CRUCES ENTRE FUENTES');for(const x of w)lines.push('['+x.severity.toUpperCase()+'] '+x.text);lines.push('')}
    for(const s of sections){
      const fs=facts.filter(f=>f.section===s);
      if(!fs.length)continue;
      lines.push(SECTIONS[s].toUpperCase());
      for(const f of fs)lines.push(LEVELS[f.level].short+' '+f.label+': '+f.value+(f.source?' ('+f.source+(f.at?', '+stamp(f.at):'')+')':'')+(f.note?' — '+f.note:''));
      lines.push('');
    }
    const used=[...new Set(facts.filter(f=>sections.includes(f.section)&&f.source).map(f=>f.source))];
    lines.push('FUENTES',...used.map(u=>'· '+u),'',
      'Consulta orientativa. Una capa o servicio sin resultado no certifica ausencia de riesgo. Verifica los datos ✓ en el enlace oficial y no tomes decisiones solo con los niveles OSM, ∑ o ?.');
    return lines.join('\n');
  }
  return {LEVELS,ORDER,SECTIONS,fact,checks,counts,textReport,stamp};
})();
if(typeof module!=='undefined')module.exports=Facts;
