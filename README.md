# VeriCasa

Visor Android de cartografía pública para explorar el entorno de una vivienda en España. La versión 0.6.0 pone arriba lo que mira quien compra (certificado energético, superficie, año, valor catastral y de referencia, y cada riesgo por separado), elige el piso correcto dentro de la manzana, describe quién vive en el barrio con la estadística oficial del INE y estrena una estética propia. El proyecto vive en GeoLumen.

## Novedades de 0.10.0

- **Servicios cercanos sin depender de Overpass.** En el teléfono, OpenStreetMap se quedaba en «Consultando». Los servidores públicos de Overpass limitan las peticiones por IP, y en redes móviles muchas personas comparten la misma IP (CGNAT). El resultado eran respuestas 429 o 504, o ninguna respuesta. Ahora la fuente principal son las **teselas vectoriales de OpenStreetMap que sirve OpenFreeMap**:
  - se descargan de un CDN sin clave ni límite por IP;
  - son entre 4 y 9 teselas de nivel 14, que cubren unos 1,6 km alrededor del punto;
  - `mvt.js` las decodifica en la página, sin dependencias.
  - De ellas salen a la vez los servicios (colegios, escuelas infantiles, centros de salud, farmacias, supermercados, paradas, pipicanes, parques, playas…) y el pulso de calle.
- **Overpass queda como complemento y respaldo:**
  - una consulta pequeña (`/osm?set=lejos`) busca hospitales a 6 km, estaciones a 3 km y playas a 2,5 km;
  - si las teselas fallan, se usan las consultas de siempre.
  - Si la consulta de lejanos no responde, la app no afirma nada más allá del alcance de las teselas.
- **Ruta nativa `/tiles`.** Solo acepta z=14 y x/y dentro de España. La plantilla de URL se lee del TileJSON de OpenFreeMap y se valida contra una ruta fija de `tiles.openfreemap.org`. No hay proxy libre.
- **Cada fallo dice por qué.** Java devuelve el motivo en el cuerpo del 503 (servidor y código HTTP, tiempo agotado o respuesta no válida), y la ficha lo muestra. Por ejemplo: «OpenStreetMap no ha respondido (motivo: teselas: … HTTP 503 · Overpass: overpass-api.de: HTTP 429)».
- **Mapa de valores.**
  - Si la Sede del Catastro falla, ya no se pide otro año, lo que solo alargaba la espera; se informa del motivo.
  - El corte en la página sube a 90 s, porque el GeoJSON de un municipio grande pesa varios MB.
  - El valor de referencia individual de un inmueble no se lee: la Sede lo da solo con identificación (Cl@ve o certificado). La app muestra el valor medio de la zona del mapa de valores y enlaza a la Sede.
- Pruebas:
  - `tests/mvt.test.cjs`, con teselas sintéticas codificadas en `tests/lib/mvt-encode.cjs`. Comprueba ids de más de 32 bits, playas como polígonos, esquema OpenMapTiles y teselas truncadas.
  - Escenarios e2e: servicios desde teselas con hospital lejano por Overpass, respaldo sin teselas, y motivo del fallo.

## Novedades de 0.9.0

- **Qué revisar por la época de construcción** (`epocas.js`). A partir del año del Catastro se listan las taras típicas de cada periodo, cada una con su norma o la patología documentada:
  - estructura tradicional (anterior a la Instrucción de 1939);
  - cemento aluminoso en viguetas (años 50 a 1977; la EH-68 exigía justificarlo y la EP-77 lo prohibió en pretensado);
  - corrosión de armaduras en balcones y frentes de forjado (1950-1990);
  - amianto o fibrocemento (prohibido desde diciembre de 2002; censo municipal según la Ley 7/2022);
  - tuberías de plomo (hasta los años 70; RD 3/2023);
  - electricidad sin toma de tierra (antes del REBT de 1973) o sin el diferencial del REBT de 2002;
  - aislamiento térmico (NBE-CT-79 y CTE de 2006);
  - aislamiento acústico (NBE-CA-81/88 y DB-HR de 2009);
  - norma sismorresistente (PGS-1 de 1968 y NCSE-94), solo en zonas de intensidad VI o VII y superior;
  - radón (DB HS6, 2019), solo con potencial alto;
  - Informe de Evaluación del Edificio en vivienda colectiva de más de 50 años (Ley 8/2013).

  Aparece en «Lo importante», en Inmueble y en las conclusiones. Recuerda que una reforma integral puede haber resuelto parte y que no sustituye a una inspección técnica.

## Novedades de 0.8.0

- **Mapa de valores del Catastro.** Muestra el valor medio de la vivienda tipo de la zona (€/m²), su descripción (tipología, superficie, antigüedad, calidad y estado) y el valor del suelo, con su repercusión y su peso en el valor total. Sale del informe anual del mercado inmobiliario, el mismo GeoJSON que usa el visor de la Sede (`SECDameGeoJSON.aspx`, con los códigos de delegación y municipio del Catastro y un punto en UTM). Se pide el año en curso y, si aún no está publicado, el anterior. La zona que contiene el punto se elige en la página, y el último municipio queda en caché. También se calcula una orientación de valor (superficie × módulo) y, si introduces un precio, cuánto se aparta del módulo de la zona. Nada de esto es una tasación, y la app lo dice. Los territorios forales no están cubiertos.
- **Ponencia de valores.** Se consultan la zona, el polígono y el año del documento vigente (WMS `PonenciasWMS`, GetFeatureInfo). Una ponencia antigua explica un valor catastral bajo.
- **Vistas (estimación).** Desde la planta del inmueble, o la última si no se conoce, y a la altura de los ojos, se calcula qué fachadas tienen el horizonte libre de edificios más altos en unos 120 m. Se usan los volúmenes del Catastro, y si en una dirección libre hay parques, jardines o playas de OSM, se indican como posible vista.
- **A pie de casa.** «Lo importante» muestra la distancia y los minutos andando al colegio, la escuela infantil, el centro de salud, el hospital, la farmacia, el súper, el bus, el metro o tren, el parque, el **pipicán** y la playa.
- **OpenStreetMap más robusto.** Se hacen dos consultas ligeras seguidas: primero los servicios cercanos y después el comercio y la hostelería del pulso social. Si una calle muy comercial tarda, la lista de servicios ya está.
- **El planeamiento solo se recomienda cuando importa:** una casa o un edificio entero, una obra nueva, un solar o un suelo que no es urbano. Para un piso existente en suelo urbano queda como dato en la memoria.

## Novedades de 0.7.0

- **INE funcionando en Android.** El servidor del INE usa un certificado de la FNMT (AC Componentes Informáticos) cuya raíz no está en Android y no envía el intermedio. `res/xml/network_security_config.xml` añade la raíz AC RAIZ FNMT-RCM y ese intermedio como anclas **solo para `ine.es`**, con sus huellas SHA-256 documentadas. El resto de dominios usa las anclas del sistema.
- **Quién vive aquí, con datos oficiales.** El punto solo sirve para localizar su sección censal, una zona de unos 1.000 a 2.500 vecinos. Si no hay sección se usa el municipio. Además de la renta (ADRH), se lee el **Censo anual de población** del INE (servicio `censo_de_poblacion`): población y su evolución en dos años, densidad, extranjeros, nacidos fuera, índice de envejecimiento y tasa de dependencia. Cada dato se compara con el municipio. La evolución solo se calcula si la sección conserva su código.
- **Pisos turísticos (Comunitat Valenciana).** El registro abierto de viviendas de uso turístico de la GVA se consulta por prefijo de la parcela catastral (cuántas hay en tu edificio y cuántas plazas) y por municipio (por cada 1.000 habitantes). El registro no detecta pisos sin registrar ni confirma que sigan activos, y se dice así.
- **OpenStreetMap ya no se queda colgado.** El servidor principal de Overpass y una réplica compiten en paralelo y gana la primera respuesta JSON válida. Si ambos fallan se prueban otras dos réplicas. Hay un límite total de 25 s en Java y un corte de 40 s en la página, tras el cual aparece «Reintentar».
- Si el INE no responde, el mensaje lo dice y no confunde la falta de respuesta con la falta de datos.

## Novedades de 0.6.0

- **Lo importante, arriba.** Un bloque al principio del Resumen reúne:
  - el certificado energético (letra A–G, emisiones y validez);
  - la superficie, el año y el uso;
  - cómo obtener el valor catastral y el de referencia;
  - los riesgos uno por uno: inundación, mar y costa, terremotos, ruido Lden, ruido nocturno Ln, radón, incendio forestal, y deslizamientos y suelo.

  Cada riesgo tiene un estado (Alto, Revisar, Bajo o Sin dato). «Bajo» solo dice que el mapa oficial no marca el punto; nunca certifica ausencia de riesgo.
- **Certificado de eficiencia energética.** Se consulta en los registros abiertos que admiten búsqueda por referencia catastral:
  - **Comunitat Valenciana:** IVACE, en los datos abiertos de la GVA. La búsqueda es exacta por inmueble y devuelve las letras de consumo y emisiones, los valores y la fecha de validez.
  - **Cataluña:** ICAEN, en Socrata. Se consulta por parcela; la validez se calcula a partir de la fecha de registro (10 años, 5 si la letra es G) y se indica que es calculada.

  En las demás comunidades no hay registro consultable: se dice, y se recuerda que el vendedor debe enseñarlo (RD 390/2021). Si el registro no lo tiene, se dice «No figura en el registro abierto», sin suponer nada.
- **Valor catastral y valor de referencia.** El valor catastral es un dato protegido y la app no lo consulta: se explica cómo obtenerlo (recibo del IBI o Sede del Catastro). El valor de referencia se consulta con Cl@ve en la Sede; es la base mínima del ITP en vivienda usada.
- **Elegir el inmueble de verdad.** Una parcela catastral puede ser una manzana con varios portales (por ejemplo, 81 inmuebles en 4 portales).
  - La búsqueda separa puerta, planta y escalera («puerta 6», «2º 3ª», «esc. 2 pl. 4 pta. B»): CartoCiudad no los entiende y devolvía vacío.
  - La lista se agrupa por portal, con el portal buscado primero.
  - Se preselecciona el inmueble que coincide. Ante un empate gana la vivienda sobre el local, y se avisa de la alternativa. Si no coincide ninguno, se dice.
  - El aviso de número de portal ya no confunde la puerta con el número.
- **Quién vive aquí (INE).** El Atlas de Distribución de Renta de los Hogares ofrece, para la sección censal del punto, comparada con el municipio:
  - la renta neta media por persona y por hogar, y su evolución en tres años;
  - el porcentaje de menores de 18 y de mayores de 65;
  - las fuentes de ingreso (salario, pensiones, paro), los ingresos bajos y el índice de Gini.

  Es una sola consulta oficial. Lo que el INE oculta por secreto estadístico no se rellena. La vida de calle (OpenStreetMap, Wikipedia y Commons) queda como capa secundaria.
- **OpenStreetMap vuelve a responder.** Overpass rechazaba con un 406 los agentes que imitan a un navegador. Ahora recibe un agente propio y descriptivo, se añade la réplica de maps.mail.ru con reintento en el servidor principal, y se descartan las respuestas 200 con error.
- **Estética nueva, «instrumento»:**
  - papel cálido, tinta negra y un único naranja de señal para lo que exige atención;
  - reglas finas y gruesas en lugar de tarjetas;
  - etiquetas en monoespaciada y cifras grandes;
  - niveles de verificación por forma (■ ◧ □ ○ ◇) y no por color;
  - la portada 3D, como dibujo técnico.

  El PDF usa la misma paleta.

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
| ◎ Colaborativo | OpenStreetMap, Wikipedia y Wikimedia Commons: datos aportados por voluntarios. |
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
- [OpenStreetMap](https://www.openstreetmap.org/copyright) en teselas vectoriales de [OpenFreeMap](https://openfreemap.org/) (esquema OpenMapTiles) y, para lo lejano o como respaldo, vía Overpass API con consultas fijas por coordenadas. Datos © colaboradores de OSM, ODbL.
- [Wikipedia](https://es.wikipedia.org/) y [Wikimedia Commons](https://commons.wikimedia.org/) reciben las coordenadas del punto (geosearch, sin cuenta ni clave) para el pulso social.
- [INE](https://www.ine.es/) recibe las coordenadas del punto para el Atlas de Distribución de Renta de los Hogares (servicio ArcGIS, sección censal y municipio).
- Los registros abiertos de certificados energéticos de la [Generalitat Valenciana](https://dadesobertes.gva.es/) y de [Cataluña](https://analisi.transparenciacatalunya.cat/) reciben solo la referencia catastral del inmueble (o de la parcela, en Cataluña). No contienen titulares.
- [IGN · geofísica](https://www.ign.es/wms-inspire/geofisica?request=GetCapabilities&service=WMS) sirve peligrosidad sísmica y terremotos.
- El módulo `entorno.js` (sismicidad PGA/NCSE-02 e isófonas) y sus pruebas proceden de un relevo con otra herramienta y se integran sin cambios.
- El PDF se genera en el dispositivo; Android solo recibe el fichero para guardarlo o compartirlo mediante un proveedor de solo lectura.
- Los favoritos se guardan en local. No hay analítica propia, servidor de usuarios ni claves de API.

## Siguientes pasos

1. Cruzar vectorialmente parcela y huella con las capas de inundación (GetFeatureInfo o WFS) y distinguir punto, parcela y huella en el resultado.
2. Relieve del MDT del IGN en la vista 3D y en el horizonte del cálculo solar.
3. Distinguir cobertura desconocida, capa no disponible y ausencia de intersección. Registrar versión y fecha de cada fuente.
4. Sol por planta, no solo a media altura.
6. Consultas automáticas de más comunidades (ICGC, IDEAndalucía, GRAFCAN, IDENA…) tras verificar sus servicios. Comprobar las teselas y Overpass desde un teléfono real.
5. Catastros forales (Navarra, Bizkaia, Gipuzkoa, Álava) y potencial de radón si el CSN publica un servicio.
