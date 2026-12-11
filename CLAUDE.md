# VeriCasa · Relevo para Claude Code

El proyecto Android se llama VeriCasa. El repositorio es cyanogre/GeoLumen. La base funcional está en main, commit 94ab44f8d9c21f4c1051706299dcc43247b740d4. Trabaja sobre la versión más reciente de main y conserva los cambios posteriores. Para este relevo propongo una rama `claude/ficha-catastral` y una PR que Codex pueda revisar antes de integrar.

## Estado de 0.1.0

- Java y WebView con recursos empaquetados. La actividad sirve un origen HTTPS interno y dirige /search a CartoCiudad. Solo necesita INTERNET. No hay un servidor propio.
- `app/src/main/assets/geo.js` contiene la proyección, el encuadre y los generadores WMS. `app.js` gestiona búsqueda, cambios de vista y guardados. `ui.css` e `index.html` componen la pantalla.
- Búsqueda por texto o coordenadas, navegación, ortofotos actual y 1956–1957, T10/50/100/500, ZFP separada, costa, ruido Ln y favoritos locales.
- Se comprobó el buscador con Plaza del Ayuntamiento 1, València. En la muestra CartoCiudad devolvió lat, lng y refCatastral. Los candidatos a veces carecen de coordenadas o referencia.
- Compilación con el script, SDK 36 y compilador Eclipse ECJ, firma de desarrollo v2/v3 verificada. Pruebas de geometría con Node y de interfaz en Chromium con respuestas simuladas. Falta instalar y comprobar en Android y validar Gradle. Se usó una clave de prueba externa al repositorio. Genera tu propia clave de desarrollo si hace falta.

## Siguiente tarea propuesta · Ficha catastral

1. Ejecuta `node --test tests/*.cjs` y comprueba la compilación. Si tienes emulador o teléfono, prueba la búsqueda, los gestos, el botón Atrás, los márgenes de las barras del sistema y la persistencia tras cerrar la app. Registra qué pruebas hiciste.
2. Añade una ficha plegable accesible desde el punto seleccionado. Muestra ubicación, coordenadas, referencia si existe, procedencia y fecha de consulta. Si falta referencia, permite intentar la consulta oficial por coordenadas. Verifica los contratos, sistemas de referencia y orden de ejes con el Catastro antes de implementar. Respeta las áreas con catastro foral y los casos sin datos. No consultes datos de titulares.
3. Dibuja el límite real de parcela sobre ambas ortofotos cuando el servicio lo proporcione. Distingue el punto consultado, la parcela y la huella edificada. Conserva escala y alineación al mover y cambiar de fondo. Al cambiar de punto descarta las respuestas anteriores. No asocies al punto nuevo la referencia de la dirección anterior.
4. Si necesitas acceder a otra fuente desde Java, limita las peticiones a rutas oficiales concretas y valida parámetros. Conserva el origen local, la política de contenido y los límites de tiempo y tamaño. Evita introducir claves o un proxy de URL libre.
5. Prueba coordenadas sin dirección, referencia ausente, servicio caído, respuesta tardía y parcelas con huecos. Añade pruebas reproducibles con datos sintéticos. Actualiza el README y entrega la PR con capturas sin datos privados y un resumen de lo que quedó pendiente.

## Criterios para revisar la PR

La aplicación debe seguir funcionando si la consulta catastral falla. Los guardados existentes deben seguir abriendo. El usuario debe poder reconocer qué geometría está viendo y desactivarla. La imagen WMS y un píxel transparente no permiten certificar afección o ausencia de riesgo. No fijes alturas de agua por periodo de retorno. Mantén Ln separado de Lden y trata la falta de cobertura como desconocida.

## Para el siguiente relevo a Codex

Deja el enlace a la PR, el SHA, comandos de prueba, resultados y dudas sobre proyección o cobertura. Codex podrá revisar el cambio, contrastar las geometrías y preparar la siguiente APK. Los cruces vectoriales de inundación, el cálculo solar por fachada y el PDF quedan para iteraciones posteriores.
