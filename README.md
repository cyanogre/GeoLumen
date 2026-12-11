# VeriCasa

Visor Android de cartografía pública para explorar el entorno de una vivienda en España. La versión 0.1.0 abre València y permite buscar direcciones o situar un punto por coordenadas. El proyecto vive en GeoLumen.

## Qué funciona

- Búsqueda en CartoCiudad al pulsar Buscar. Muestra los primeros cinco candidatos con coordenadas y su referencia catastral cuando viene informada. Se pueden pegar coordenadas como `39.4699, -0.3763`.
- Mapa de ortofotos actuales e históricas del IGN. Toca para centrar, arrastra para desplazarte y pulsa + o − para cambiar de escala.
- Capas diferenciadas de inundación fluvial T10, T50, T100 y T500, zona de flujo preferente, inundación marina T500 y ruido nocturno Ln. Opacidad ajustable.
- Puntos guardados en el dispositivo y gestión de errores de conexión. No requiere cuenta ni permiso de ubicación.

El visor compone imágenes WMS en EPSG:3857. El marcador es una posición de consulta. La app aún no cruza polígonos catastrales, calcula calados ni certifica que una finca quede fuera de riesgo. Una imagen transparente puede indicar falta de cobertura. La ortofoto histórica solo cambia el fondo.

## Desarrollo

Interfaz empaquetada en WebView, escrita en HTML, CSS y JavaScript, con una actividad Java que sirve los recursos internos y consulta CartoCiudad por HTTPS. La app no carga páginas de terceros ni depende de Casa × Truth. Requiere Android 8 o posterior, WebView actualizado e internet para consultar mapas y direcciones.

Abre la raíz en Android Studio con SDK 36, JDK 17 y Gradle 8.11.1. También se puede compilar en un entorno con esas herramientas mediante `gradle :app:assembleDebug`. El resultado queda en `app/build/outputs/apk/debug/app-debug.apk`. Para ejecutar las pruebas de geometría con Node 20 o posterior usa `node --test tests/*.cjs`.

El script `bash build-apk.sh` ofrece otra vía con JDK 17, Android SDK Platform 36 y Build Tools 36.0.0, sin Gradle. Exporta ANDROID_HOME antes de usarlo. La clave de desarrollo se almacena fuera del repositorio. Usa la misma clave para instalar actualizaciones. Si cambias de firma en una instalación de prueba, desinstalar la anterior borra sus guardados.

## Fuentes y privacidad

- [CartoCiudad · IGN](https://www.cartociudad.es/) recibe el texto que se busca. Las coordenadas escritas se procesan en el dispositivo.
- [IGN y CNIG](https://www.ign.es/) sirven el PNOA de máxima actualidad y el vuelo americano serie B de 1956–1957.
- [MITECO](https://gis.miteco.gob.es/geoserver/wms?service=WMS&request=GetCapabilities&version=1.3.0) proporciona la cartografía de inundabilidad y los mapas estratégicos de ruido. Los servicios WMS reciben el encuadre consultado y la IP de conexión.
- Los favoritos se guardan en local. No hay analítica propia, servidor de usuarios ni claves de API.

## Siguientes pasos

1. Incorporar geometrías de parcela y edificación y diferenciar resultados por punto, parcela y huella.
2. Distinguir cobertura desconocida, capa no disponible y ausencia de intersección. Registrar versión y fecha de cada fuente.
3. Evaluar sombras por fachada y planta sobre geometría 3D y añadir una ficha exportable.
