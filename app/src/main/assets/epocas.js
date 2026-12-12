'use strict';
/* Qué revisar según el año de construcción. Cada aviso sale de una norma con fecha (BOE) o de una patología
   documentada para esa época; nunca afirma que el defecto exista: dice qué mirar y a quién pedirlo.
   El año del Catastro es el de la construcción o el de la última reforma integral que conste: una reforma
   puede haber resuelto parte de lo que aquí se lista, y la app lo recuerda.
   Fechas comprobadas el 2026-12-12:
   - Instrucción de hormigón de 1939: primera norma española de estructuras de hormigón.
   - Cemento aluminoso: viguetas pretensadas de los años 50 y 60; EH-68 exigió justificación especial y la EP-77
     prohibió su uso en elementos pretensados.
   - PGS-1 (1968, provisional) y PDS-1 (1974): primeras normas sismorresistentes; NCSE-94 (RD 2543/1994) y
     NCSE-02 (RD 997/2002).
   - REBT de 1973 (BOE 28-12-1973) y REBT de 2002 (RD 842/2002): toma de tierra y diferencial de 30 mA.
   - NBE-CT-79: primera norma de aislamiento térmico. CTE (RD 314/2006).
   - NBE-CA-81 y NBE-CA-88 (acústica) y DB-HR (RD 1371/2007, obligatorio desde 2009).
   - Amianto: prohibido desde diciembre de 2002 (Orden de 7 de diciembre de 2001); la Ley 7/2022 obliga a los
     ayuntamientos a censar las instalaciones con amianto.
   - Plomo: tuberías de plomo habituales hasta los años 70; el RD 3/2023 obliga a sustituirlas en los casos que fija.
   - Radón: DB HS6 (RD 732/2019, en vigor el 28-12-2019) en los municipios de zona I y II.
   - Informe de Evaluación del Edificio: vivienda colectiva de más de 50 años, cada 10 (Ley 8/2013, RD 233/2013);
     algunas comunidades fijan menos años. */
const Epocas=(()=>{
  // [clave, condición(año, contexto), título, por qué (norma o época), qué revisar, tono]
  const RULES=[
    ['estructura_tradicional',y=>y<1940,'Estructura tradicional',
      'Anterior a la Instrucción de hormigón de 1939: lo habitual son muros de carga y forjados de madera o de perfiles metálicos.',
      'Pudrición o carcoma en las cabezas de las vigas apoyadas en muros, flechas en suelos y techos, grietas en muros de carga y humedad que sube por capilaridad en planta baja.','atencion'],
    ['aluminosis',y=>y>=1950&&y<=1977,'Posible cemento aluminoso (aluminosis)',
      'Las viguetas pretensadas de los años 50 a 70 se fabricaron a veces con cemento aluminoso; la EH-68 exigió justificarlo y la EP-77 lo prohibió en pretensado.',
      'Pregunta al administrador si se hizo un estudio de aluminosis. Mira techos de cocinas, baños y garajes: fisuras a lo largo de las viguetas, óxido o hormigón que se desprende.','atencion'],
    ['armaduras',y=>y>=1950&&y<1990,'Corrosión de armaduras en balcones y frentes de forjado',
      'Patología muy frecuente en el hormigón de esa época, con recubrimientos escasos y sin las exigencias de durabilidad posteriores.',
      'Cantos de balcones y frentes de forjado con fisuras, manchas de óxido o trozos caídos. Pregunta por derramas previstas de fachada.','neutro'],
    ['amianto',y=>y<2002,'Posible amianto (fibrocemento)',
      'El amianto se prohibió en diciembre de 2002 (Orden de 7 de diciembre de 2001). Hasta entonces era común en placas de fibrocemento («uralita»).',
      'Cubiertas onduladas, bajantes, depósitos, conductos de ventilación y algunos suelos vinílicos. No lo perfores ni lo rompas: su retirada la hace una empresa inscrita (RERA). Pregunta si el edificio figura en el censo municipal (Ley 7/2022).','atencion'],
    ['plomo',y=>y<1980,'Posibles tuberías de plomo',
      'Las tuberías de plomo se instalaron hasta los años 70. El RD 3/2023 obliga a sustituirlas en los casos y plazos que fija.',
      'Tubería gris, blanda y sin soldaduras visibles junto al contador o en los montantes. Si la hay, cámbiala: el plomo pasa al agua de consumo.','atencion'],
    ['electricidad_tierra',y=>y<1974,'Instalación eléctrica sin toma de tierra',
      'Anterior al Reglamento Electrotécnico de 1973: muchas viviendas de entonces no tienen toma de tierra.',
      'Enchufes sin patilla de tierra, cuadro con fusibles de porcelana o sin diferencial. Pide el boletín (certificado de instalación) y presupuesto de renovación.','atencion'],
    ['electricidad_rebt',y=>y>=1974&&y<2003,'Instalación eléctrica anterior al REBT de 2002',
      'El reglamento de 2002 (RD 842/2002) exige diferencial de 30 mA y más circuitos por vivienda.',
      'Cuadro con un solo diferencial o sin él, pocos circuitos, enchufes insuficientes en cocina. No es obligatorio renovarla solo por la edad, pero conviene revisarla.','neutro'],
    ['termica_sin',y=>y<1980,'Sin norma de aislamiento térmico',
      'Anterior a la NBE-CT-79, la primera norma de aislamiento: muros y cubiertas sin aislante, carpinterías simples.',
      'Condensaciones y moho en esquinas, ventanas de vidrio simple, facturas altas. El certificado energético lo refleja.','atencion'],
    ['termica_ct79',y=>y>=1980&&y<2007,'Aislamiento según la NBE-CT-79',
      'Aislamiento mínimo de la NBE-CT-79; el Código Técnico de 2006 (RD 314/2006) lo endureció mucho.',
      'Puentes térmicos en pilares y frentes de forjado, ventanas sin rotura de puente térmico.','neutro'],
    ['acustica_sin',y=>y<1982,'Sin norma acústica',
      'Anterior a la NBE-CA-81, la primera norma de aislamiento acústico.',
      'Escucha a los vecinos y la calle con las ventanas cerradas, a la hora de más ruido.','neutro'],
    ['acustica_ca',y=>y>=1982&&y<2009,'Aislamiento acústico anterior al DB-HR',
      'NBE-CA-81/88: exigencias de aislamiento entre viviendas más bajas que las del DB-HR (RD 1371/2007, obligatorio desde 2009).',
      'Ruido de impacto del piso de arriba y ruido de instalaciones (ascensor, bajantes).','neutro'],
    ['sismica_sin',(y,c)=>y<1969&&c.int>=6,'Sin norma sismorresistente',
      'Anterior a la PGS-1 de 1968, la primera norma sismorresistente española, en una zona con peligrosidad sísmica apreciable.',
      'Grietas en diagonal en muros, añadidos de plantas posteriores y estado de la estructura. Una inspección técnica es lo indicado.','atencion'],
    ['sismica_antigua',(y,c)=>y>=1969&&y<1995&&c.int>=7,'Norma sísmica anterior a la NCSE-94',
      'Proyectado con la PGS-1 o la PDS-1, menos exigentes y menos controladas que la NCSE-94 (RD 2543/1994) en una zona de intensidad VII o más.',
      'Plantas bajas diáfanas (locales o porches sin muros), voladizos grandes y grietas en diagonal.','neutro'],
    ['radon',(y,c)=>y<2020&&c.radonMax>=300,'Sin protección frente al radón',
      'Anterior al DB HS6 (RD 732/2019), en una zona con potencial alto de radón.',
      'Mide el radón durante unos meses con un detector homologado, sobre todo en planta baja y sótanos. Ventilar y sellar el suelo lo reduce.','atencion'],
    ['iee',(y,c)=>c.age>=50&&c.piso,'Informe de Evaluación del Edificio',
      'Los edificios de viviendas de más de 50 años deben pasar el IEE cada 10 años (Ley 8/2013, RD 233/2013); algunas comunidades exigen menos años.',
      'Pide al administrador el último IEE o ITE, si es desfavorable, las obras pendientes y las derramas aprobadas.','atencion']];
  /* year: año del Catastro; ctx: {now, int (intensidad sísmica), radonMax (Bq/m³), piso (vivienda colectiva)}. */
  function checks(year,ctx={}){
    const y=Number(year);if(!Number.isFinite(y)||y<1700||y>2100)return [];
    const now=ctx.now||new Date(),c={int:Number(ctx.int)||0,radonMax:Number(ctx.radonMax)||0,piso:!!ctx.piso,age:now.getFullYear()-y};
    return RULES.filter(r=>r[1](y,c)).map(([key,,title,why,check,tone])=>({key,title,why,check,tone}));
  }
  return {checks,RULES};
})();
if(typeof module!=='undefined')module.exports=Epocas;
