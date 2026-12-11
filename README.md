# VeriCasa

Visor Android de cartografía pública para explorar el entorno de una vivienda en España. La versión 0.5.0 enseña primero la finca en 3D, deduce provincia y municipio del resultado de la búsqueda, mide el pulso social del barrio con datos abiertos y exporta un informe en PDF con los datos que elijas. El proyecto vive en GeoLumen.

## Novedades de 0.5.0

- **Portada en 3D.** Al elegir una dirección se ve primero la finca en 3D (ortofoto PNOA en el suelo y edificios del Catastro extruidos por plantas), girando despacio y con la etiqueta «Finca seleccionada» y su referencia. La portada no captura gestos: el dedo desplaza la página. «3D y sol» abre la vista completa; «Ortofoto» cambia a la vista plana.
- **Sin selector de provincia y municipio.** Se deducen del resultado de CartoCiudad (o del Catastro) y activan solas las fuentes autonómicas.
- **Visor fijo.** El mapa ya no se desplaza ni cambia de punto con un toque, para no perder el análisis sin querer; solo acerca y aleja. Para otro punto se busca una dirección o unas coordenadas.
- **Solo la ortofoto por defecto.** Parcela, edificios, servicios y capas temáticas son añadidos opcionales (interruptores y panel «Capas opcionales»).
- **Ruido con distancia.** Se consulta el mapa estratégico en 50, 250, 1000 y 2500 m. Si la vivienda está lejos de las isófonas se dice a qué distancia está la más cercana y su nivel; si no hay ninguna a 2,5 km, «ningún foco cartografiado cerca», nunca «sin mapa». Ln y Lden siguen separados.
- **Pulso social (social sensing gratuito).** Vida de calle, ocio nocturno, ambiente familiar, verde y deporte, cultura, presión turística e interés documentado, con OpenStreetMap (lo que la gente mapea), Wikipedia (lugares documentados a 1 km) y Wikimedia Commons (fotos geolocalizadas a 500 m). Sin claves ni cuentas. Mide actividad, no calidad ni seguridad.

## Novedades de 0.4.0

- **Fuentes autonómicas.** Comunitat Valenciana: clasificación y zona del planeamiento (ICV `0702_Planeamiento`), PATRICOVA (peligrosidad de inundación, texto literal), incendios forestales registrados (ICV) y terreno forestal LOTUP DA7, consultados en el punto; ZIF 500 m como capa de mapa (el servicio no admite consulta puntual). Las demás comunidades enlazan su visor oficial; País Vasco y Navarra, además, su catastro foral.
- **Si algo falla, no se nota ni se inventa.** Cada dato que no responde queda como «Consúltalo en el visor oficial» con el enlace al visor del organismo y nivel «Sin dato». Nunca se rellena con un valor supuesto.
- **Sismicidad y ruido ampliados** con el módulo `entorno.js`: intensidad a 475 años, PGA y aceleración básica NCSE-02 en una sola consulta; isófonas Ln y Lden por separado (aglomeración, carretera, ferrocarril y aeropuerto).
- **Conclusiones automáticas.** Reglas prudentes que redactan qué conviene revisar (inundación, año frente a NBE-CT-79 y CTE, sismicidad, radón, ruido, plan antiguo, servicios a pie, esfuerzo económico) citando la fuente. Nunca afirman ausencia de riesgo.
- **Filtro del informe.** Preajustes (Todo, Esencial, Solo oficiales, Ninguno), secciones, niveles y dato a dato; título y notas propias.
- **PDF con formato de documento técnico.** Portada con axonometría de la parcela y la edificación del Catastro (altura estimada por plantas) que señala la finca y su referencia, cifras clave y cajetín. Memoria numerada (objeto, síntesis, conclusiones, memoria descriptiva por secciones), plano a escala, avisos, relación de datos verificados, fuentes y limitaciones. Sin geometría catastral la portada usa una ilustración genérica rotulada como tal. Se guarda con el selector de documentos de Android o se comparte.
- **OpenStreetMap.** Overpass fallaba por tiempo de espera (15 s, un intento) y porque los espejos devuelven páginas de error HTML con código 200. Ahora se prueban tres servidores con 30 s, se descarta lo que no sea JSON, la consulta es más ligera y la app reintenta una vez.
- **Marca VeriCasa** e interfaz oscura con efecto de escaneo mientras cargan las consultas.

## Verificación de los datos

Cada dato que muestra la app lleva su **nivel**, su **fuente**, la **hora de consulta** y, cuando existe, un enlace **«Comprobar en la fuente»** al organismo oficial. Los niveles nunca se mezclan ni se promedian. Un dato derivado tiene el nivel de su fuente más débil.

| Nivel | Significado |
|---|---|
| ✓✓ Contrastado | Dos fuentes oficiales independientes coinciden (p. ej. la referencia de CartoCiudad y la del Catastro por coordenadas). |
| ✓ Oficial en el punto | Respuesta de un organismo oficial para este punto o esta referencia. |
| ≈ Oficial · escala regional | Fuente oficial a escala regional o municipal (sismicidad, radón, clase de suelo). |
| OSM Colaborativo | OpenStreetMap, con la fecha de la última edición. |
| ∑ Cálculo de VeriCasa | Calculado en el dispositivo con hipótesis explícitas (altura, sol, €/m², cuota). |
| ? Supuesto editable | Valores por defecto o introducidos por la persona (precio, tipos, gastos). |
| ∅ Sin dato | Servicio caído, sin cobertura o sin fuente abierta. Se trata como desconocido. |

Los **cruces entre fuentes** generan avisos. Hay conflicto si CartoCiudad y el Catastro dan referencias distintas; en ese caso, todos los datos del inmueble quedan marcados como dependientes de una referencia en conflicto. También se avisa si:

- el punto cae fuera de la parcela;
- el número de la dirección no coincide;
- la superficie construida difiere mucho de huella × plantas;
- el planeamiento es antiguo;
- la mayoría de los servicios de OSM no se han editado en 5 años;
- falla algún servicio.

## Secciones

- **Resumen:** recuento por nivel, conclusiones redactadas, avisos, tarjetas por sección, fuentes de la zona y estado de cada fuente.
- **Inmueble:** referencia, dirección, uso, superficie construida, año, antigüedad, coeficiente, construcciones y tipo de finca (Catastro DNPRC, sin titulares). Lista de inmuebles de la parcela para elegir el tuyo. Parcela, huella, vista 3D y sol por fachada.
- **Riesgos:** consulta exacta en el punto de T10–T500, ZFP y costa en el SNCZI, con cauce, estudio, hipótesis y fecha de aprobación. Peligrosidad sísmica del IGN (intensidad, PGA, NCSE-02), radón del CSN (vía SIU) y ruido Ln y Lden por separado. En la Comunitat Valenciana, PATRICOVA, incendios y LOTUP. Deslizamientos aparecen como «sin dato».
- **Entorno:** sanidad, educación, compras, servicios y zonas verdes de OSM, con distancia, minutos a pie estimados y recuento a 500 m y 1 km. Se muestran sobre el mapa.
- **Conectividad:** transporte público (OSM). La cobertura de fibra y móvil se declara sin fuente abierta.
- **Urbanismo:** municipio, figura de planeamiento vigente y su año, con enlace al registro autonómico. Clase de suelo y ámbitos (SIU). Aviso de que licencias y cargas se consultan en el ayuntamiento.
- **Economía:** precio, superficie (catastral por defecto) y comunidad detectada por provincia. ITP o IVA + AJD, gastos, préstamo, cuota (sistema francés), intereses y esfuerzo sobre ingresos, con avisos. Todo es supuesto o cálculo, y se guarda solo en el dispositivo.
- **Informe:** filtras por preajuste, sección, nivel y dato. Se exporta como PDF propio (guardar o compartir), se imprime con el sistema de Android o se comparte como texto.

## Qué funciona

- Búsqueda en CartoCiudad al pulsar Buscar. Muestra los primeros cinco candidatos con coordenadas y su referencia catastral cuando viene informada. Se pueden pegar coordenadas como `39.4699, -0.3763`.
- Mapa de ortofotos actuales e históricas del IGN. El visor no se desplaza con el dedo; + y − cambian la escala alrededor del punto.
- Capas diferenciadas de inundación fluvial T10, T50, T100 y T500, zona de flujo preferente, inundación marina T500 y ruido nocturno Ln. Opacidad ajustable.
- Capas de peligrosidad sísmica (intensidad a 475 años, IGN 2015), epicentros del catálogo sísmico del IGN y parcelario del Catastro como imagen.
- **Ficha del punto** plegable: ubicación, coordenadas WGS 84, referencia catastral con su procedencia (CartoCiudad o Catastro por coordenadas), superficie gráfica, huecos de la parcela, partes edificadas y plantas, y fecha de consulta. Si falta la referencia se puede consultar el Catastro en el punto. Avisa si el punto cae fuera de la parcela (por ejemplo, en un patio) y de la posible zona foral cuando no hay datos.
- **Geometría real** sobre ambas ortofotos: punto consultado (naranja), límite de parcela (amarillo discontinuo, con huecos) y huella edificada (naranja la de la parcela, blanco el entorno). Se puede ocultar cada una. La geometría queda anclada a su posición geográfica al mover el mapa; al cambiar de punto la ficha se reinicia y descarta respuestas tardías.
- **Vista 3D** sin librerías externas: ortofoto proyectada sobre el suelo y partes de edificio del Catastro extruidas por número de plantas (3 m por planta estimados), con giro, inclinación, zoom, vista en planta, sombras para cualquier día y hora y capas desactivables.
- **Sol por fachada**: horas de sol directo de cada orientación de la edificación de la parcela el 21 dic, 20 mar, 21 jun y el día elegido, con sombras de los edificios a unos 130 m. Omite medianeras.
- Radón: el CSN no publica un servicio abierto; la ficha enlaza su mapa oficial en el navegador.
- Puntos guardados en el dispositivo y gestión de errores de conexión. No requiere cuenta ni permiso de ubicación. Atrás cierra la vista 3D y los diálogos antes de salir.

El visor compone imágenes WMS en EPSG:3857 y dibuja las geometrías del Catastro (EPSG:4326, orden latitud-longitud en INSPIRE) en la misma proyección. La app aún no cruza polígonos catastrales con las capas de riesgo, no calcula calados ni certifica que una finca quede fuera de riesgo. La altura de los edificios es una estimación por plantas: el Catastro no publica alturas. El suelo 3D es plano. Una imagen transparente puede indicar falta de cobertura. La ortofoto histórica solo cambia el fondo.

## Desarrollo

Interfaz empaquetada en WebView, escrita en HTML, CSS y JavaScript, con una actividad Java que sirve los recursos internos y consulta CartoCiudad por HTTPS. La app no carga páginas de terceros ni depende de Casa × Truth. Requiere Android 8 o posterior, WebView actualizado e internet para consultar mapas y direcciones.

Abre la raíz en Android Studio con SDK 36, JDK 17 y Gradle 8.14. También se puede compilar en un entorno con esas herramientas mediante `gradle :app:assembleDebug`. El resultado queda en `app/build/outputs/apk/debug/app-debug.apk`. Para ejecutar las pruebas de geometría, Catastro y sol con Node 20 o posterior usa `node --test tests/*.cjs`. La prueba de interfaz en Chromium con respuestas sintéticas se ejecuta con `node tests/ui/e2e.cjs` (requiere Playwright); acepta una carpeta como argumento para guardar capturas.

El script `bash build-apk.sh` ofrece otra vía con JDK 17, Android SDK Platform 36 y Build Tools 36.0.0, sin Gradle. Exporta ANDROID_HOME antes de usarlo. La clave de desarrollo se almacena fuera del repositorio. Usa la misma clave para instalar actualizaciones. Si cambias de firma en una instalación de prueba, desinstalar la anterior borra sus guardados.

## Fuentes y privacidad

- [CartoCiudad · IGN](https://www.cartociudad.es/) recibe el texto que se busca. Las coordenadas escritas se procesan en el dispositivo.
- [IGN y CNIG](https://www.ign.es/) sirven el PNOA de máxima actualidad y el vuelo americano serie B de 1956–1957.
- [MITECO](https://gis.miteco.gob.es/geoserver/wms?service=WMS&request=GetCapabilities&version=1.3.0) proporciona la cartografía de inundabilidad y los mapas estratégicos de ruido. Los servicios WMS reciben el encuadre consultado y la IP de conexión.
- [Institut Cartogràfic Valencià](https://icv.gva.es/) (`terramapas.icv.gva.es`, GetFeatureInfo en texto) y [Generalitat Valenciana](https://carto.icv.gva.es/arcgis/rest/services/tm_infraestructuras/ordenacion_territorial/MapServer) (PATRICOVA, identify) reciben las coordenadas del punto solo si está en la Comunitat Valenciana.
- [Dirección General del Catastro](https://www.catastro.hacienda.gob.es/) recibe las coordenadas del punto o su referencia cuando se consulta la ficha, y sirve la parcela y las partes de edificio INSPIRE del entorno. La actividad Java solo construye tres rutas fijas (`Consulta_RCCOOR`, `wfsCP GetParcel`, `wfsBU` por recuadro ≤ 400 m), valida coordenadas y referencia, y limita tiempo y tamaño. No se consultan titulares. País Vasco y Navarra tienen catastro foral y no están cubiertos.
- [SIU · Ministerio de Vivienda](https://mapas.fomento.gob.es/arcgis/rest/services/SIU) sirve el potencial de radón del CSN, las clases de suelo, el planeamiento vigente y los ámbitos (identify en el punto).
- [OpenStreetMap](https://www.openstreetmap.org/copyright) vía Overpass API, con una consulta fija por coordenadas. Datos © colaboradores de OSM, ODbL.
- [Wikipedia](https://es.wikipedia.org/) y [Wikimedia Commons](https://commons.wikimedia.org/) reciben las coordenadas del punto (geosearch, sin cuenta ni clave) para el pulso social.
- [IGN · geofísica](https://www.ign.es/wms-inspire/geofisica?request=GetCapabilities&service=WMS) sirve peligrosidad sísmica y terremotos.
- El módulo `entorno.js` (sismicidad PGA/NCSE-02 e isófonas) y sus pruebas proceden de un relevo con otra herramienta y se integran sin cambios.
- El PDF se genera en el dispositivo; Android solo recibe el fichero para guardarlo o compartirlo mediante un proveedor de solo lectura.
- Los favoritos se guardan en local. No hay analítica propia, servidor de usuarios ni claves de API.

## Siguientes pasos

1. Cruzar vectorialmente parcela y huella con las capas de inundación (GetFeatureInfo o WFS) y distinguir punto, parcela y huella en el resultado.
2. Relieve del MDT del IGN en la vista 3D y en el horizonte del cálculo solar.
3. Distinguir cobertura desconocida, capa no disponible y ausencia de intersección. Registrar versión y fecha de cada fuente.
4. Sol por planta, no solo a media altura.
6. Consultas automáticas de más comunidades (ICGC, IDEAndalucía, GRAFCAN, IDENA…) tras verificar sus servicios. Comprobar Overpass desde un teléfono real.
5. Catastros forales (Navarra, Bizkaia, Gipuzkoa, Álava) y potencial de radón si el CSN publica un servicio.
