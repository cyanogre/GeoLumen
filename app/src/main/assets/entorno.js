/* Ayudas independientes para VeriCasa. Las peticiones se realizan desde el cliente Android.
 * Pasar a sismos e isofonas la salida de Sources.parseInfo(texto) de la PR 1. */
'use strict';
const EntornoVC = (() => {
  const capas = {
    ign: 'HazardArea2015.Int475,HazardArea2015.PGA475_p,HazardArea2002.NCSE-02'
  };
  for (const indice of ['ln', 'lden']) {
    capas[indice] = ['aglomeracion','carretera','ferrocarril','aeropuerto']
      .map(fuente => 'evaluacionambiental:mer_' + fuente + '_' + indice).join(',');
  }
  Object.freeze(capas);
  const rejillaUrl = 'https://www.ign.es/IGN-SIS-Peligrosidad-portlet/js/files/rejillatotal.txt';
  const coordenadas = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon) &&
    ((lat >= 35 && lat <= 44.5 && lon >= -10 && lon <= 5) ||
    (lat >= 27 && lat <= 30 && lon >= -19 && lon <= -13));

  // Solo para reproducir las pruebas. Mantener la lista cerrada de servicios en MainActivity.java.
  function consulta(servicio, lat, lon, lado = 50) {
    if (!['ign','ln','lden'].includes(servicio) || !coordenadas(lat,lon) ||
        ![50,101].includes(lado)) throw new RangeError('Parámetros de consulta incorrectos');
    const base = servicio === 'ign' ? 'https://www.ign.es/wms-inspire/geofisica' :
      'https://gis.miteco.gob.es/geoserver/wms';
    const x = 6378137 * (Math.PI / 180 * lon);
    const y = 6378137 * Math.log(Math.tan(Math.PI/4 + (Math.PI / 180 * lat)/2));
    const r = lado / 2;
    const caja = [x-r,y-r,x+r,y+r].map(v=>v.toFixed(2)).join(',');
    const n = servicio === 'ign' ? 9 : 60;
    return base + '?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetFeatureInfo&LAYERS=' + capas[servicio]
      + '&QUERY_LAYERS=' + capas[servicio] + '&STYLES=&CRS=EPSG:3857&BBOX=' + caja
      + '&WIDTH=101&HEIGHT=101&I=50&J=50&FEATURE_COUNT=' + n + '&INFO_FORMAT=text/plain';
  }
  const numero = x => typeof x === 'number' && Number.isFinite(x) ? x :
    (typeof x === 'string' && /^\d+(?:\.\d+)?$/.test(x.trim()) ? Number(x) : null);
  const valido = r => r && r.ok === true && Array.isArray(r.features);
  function leerCampo(filas,campo) {
    const filasConCampo = filas.filter(f => Object.prototype.hasOwnProperty.call(f,campo));
    const valores = [...new Set(filasConCampo.map(f=>numero(f[campo])))];
    if (valores.length > 1) return {estado:'limite', valor:null};
    const valor = valores[0];
    if (valor == null || !Number.isFinite(valor) || valor < 0) return {estado:'sin_dato', valor:null};
    return {estado:'dato', valor};
  }
  function sismos(r) {
    if (!valido(r)) return {estado:'error'};
    const filas = r.features;
    if (filas.length >= 9) return {estado:'parcial'};
    const municipios = new Set(filas.map(f=>f.ine_mun).filter(Boolean));
    return {
      estado:filas.length ? 'respuesta' : 'sin_dato',
      intensidad475:leerCampo(filas,'int0475'),
      pgaZonalG:leerCampo(filas,'pga0475'),
      abMunicipalG:municipios.size>1 ? {estado:'limite',valor:null} : leerCampo(filas,'aceleracion')
    };
  }
  // Una línea cercana informa de la cartografía. La vivienda queda sin nivel asignado.
  function isofonas(r, indice) {
    if (!['ln','lden'].includes(indice)) throw new RangeError('Índice de ruido incorrecto');
    const base = {indice, nivelViviendaDb:null, lineas:[]};
    if (!valido(r)) return {...base,estado:'error'};
    if (!r.features.length) return {...base,estado:'sin_coincidencias'};
    const lineas = [];
    for (const f of r.features) {
      const db = numero(f[indice]);
      if (!Number.isFinite(db) || db <= 0) continue;
      lineas.push({db, tipo:f.tipo_ume || null, emisor:f.tipo_emiso || null,
        fase:f.fase_end || null, fuente:f.sourceiden || f.zip_origen || null});
    }
    const estado = !lineas.length ? 'sin_dato' : lineas.length < r.features.length ||
      r.features.length >= 60 ? 'parcial' : 'isofonas';
    return {...base,estado,lineas};
  }

  // Rejilla IGN del Anejo Nacional de 2016. Interpolación por distancia inversa.
  // Se acepta el texto de un archivo ya descargado. Esta función no usa la red.
  function prepararRejilla(texto) {
    const nodos = new Map();
    for (const linea of texto.split(/\r?\n/)) {
      if (!linea.trim()) continue;
      const c = linea.trim().split(';');
      if (c.length !== 4 || c.some(v => !v.trim() || !Number.isFinite(Number(v))))
        throw new Error('Fila de rejilla inválida');
      const [lon,lat,pga,k] = c.map(Number);
      const x = Math.round(lon*10), y = Math.round(lat*10);
      const id = x + ',' + y;
      if (!coordenadas(lat,lon) || Math.abs(lon*10-x)>1e-7 || Math.abs(lat*10-y)>1e-7 ||
          pga < 0 || k <= 0 || nodos.has(id)) throw new Error('Nodo IGN inválido o duplicado');
      nodos.set(id,{pga,k});
    }
    if (!nodos.size) throw new Error('Rejilla vacía');
    const eje = v => [...new Set([Math.floor(v*10),Math.ceil(v*10)])];
    const redondear = (p,k) => ({pgaInterpoladaG:Number(p.toFixed(2)),k:Number(k.toFixed(1))});
    function interpolar(lat,lon) {
      if (!coordenadas(lat,lon)) return null;
      let suma=0, p=0, k=0;
      const rad = Math.PI / 180;
      for (const x of eje(lon)) for (const y of eje(lat)) {
        const nodo = nodos.get(x + ',' + y);
        if (!nodo) return null;
        const h = Math.sin((y/10-lat)*rad/2)**2 + Math.cos(lat*rad) *
          Math.cos(y/10*rad) * Math.sin((x/10-lon)*rad/2)**2;
        const metros = 12742000 * Math.asin(Math.sqrt(Math.min(1,h)));
        if (metros === 0) return redondear(nodo.pga,nodo.k);
        const peso = 1 / (Math.round(metros) || metros);
        suma+=peso;
        p+=nodo.pga*peso;
        k+=nodo.k*peso;
      }
      return redondear(p/suma,k/suma);
    }
    return {nodos:nodos.size,interpolar};
  }
  return {capas,rejillaUrl,consulta,sismos,isofonas,prepararRejilla};
})();
if (typeof module !== 'undefined') module.exports = EntornoVC;
