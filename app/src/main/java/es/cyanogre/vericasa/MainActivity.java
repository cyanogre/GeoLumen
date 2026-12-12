package es.cyanogre.vericasa;

import android.app.Activity;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.*;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** Private HTTPS origin for packaged assets. No JavaScript bridge or arbitrary URL proxy. */
public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://vericasa.invalid/";
    private WebView view;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        view = new WebView(this);
        view.setBackgroundColor(Color.rgb(236,233,226));
        view.getSettings().setJavaScriptEnabled(true);
        view.getSettings().setDomStorageEnabled(true);
        view.getSettings().setAllowFileAccess(false);
        view.getSettings().setAllowContentAccess(false);
        view.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptCookie(false);
        view.setWebViewClient(new Client());
        android.widget.FrameLayout frame=new android.widget.FrameLayout(this);
        frame.addView(view);
        setContentView(frame);
        // Tema claro (papel): iconos oscuros en las barras del sistema.
        frame.setBackgroundColor(Color.rgb(236,233,226));
        getWindow().setStatusBarColor(Color.rgb(236,233,226));
        getWindow().setNavigationBarColor(Color.rgb(236,233,226));
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        if (android.os.Build.VERSION.SDK_INT >= 30 && getWindow().getInsetsController() != null) {
            int light = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            getWindow().getInsetsController().setSystemBarsAppearance(light, light);
        }
        if (android.os.Build.VERSION.SDK_INT >= 35) {
            frame.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
              @Override public android.view.WindowInsets onApplyWindowInsets(View v, android.view.WindowInsets insets) {
                android.graphics.Insets edges = insets.getInsets(
                    android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout()
                    | android.view.WindowInsets.Type.ime());
                v.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                return insets;
              }
            });
            frame.requestApplyInsets();
        }
        if (android.os.Build.VERSION.SDK_INT >= 33) {
            // Con targetSdk 36 el sistema ya no llama a onBackPressed (atrás predictivo).
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                new android.window.OnBackInvokedCallback() { @Override public void onBackInvoked() { back(); } });
        }
        view.loadUrl(ORIGIN+"index.html");
    }
    @Override protected void onDestroy() {
        view.destroy();
        super.onDestroy();
    }
    private static WebResourceResponse failed() { return failed(null); }
    /** Motivo del último fallo de descarga en este hilo (servidor y código o excepción), para que la página pueda
        decir qué ha pasado en lugar de quedarse en «consultando». No contiene datos de la persona. */
    private static final ThreadLocal<String> ERR = new ThreadLocal<>();
    private static WebResourceResponse failed(String why) {
        String body = why == null ? "{}" : "{\"error\":\"" + why.replaceAll("[^\\w .:;,()/-]", "") + "\"}";
        return new WebResourceResponse("application/json", "UTF-8", 503, "Unavailable", null,
            new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8)));
    }
    private static final String UA = "Mozilla/5.0 (Linux; Android) VeriCasa/0.10 (+https://github.com/cyanogre/GeoLumen)";
    /** Overpass y Wikimedia exigen un agente propio y descriptivo: rechazan (406) los que imitan a un navegador. */
    private static final String BOT_UA = "VeriCasa/0.10 (app Android; +https://github.com/cyanogre/GeoLumen)";
    private static String agent(String url) {
        String h = Uri.parse(url).getHost();
        if (h == null) return UA;
        return h.contains("overpass") || h.equals("maps.mail.ru") || h.endsWith("wikipedia.org") || h.endsWith("wikimedia.org")
            || h.equals("tiles.openfreemap.org") ? BOT_UA : UA;
    }
    private static final String CATASTRO = "https://ovc.catastro.meh.es/";
    /** Descarga una URL oficial ya construida aquí. Nunca recibe una URL del contenido web. */
    private static WebResourceResponse fetch(String path, String mime, int limit, int attempts) {
        return fetch(path, mime, limit, attempts, 15000, null);
    }
    /** expect: si no es nulo, el cuerpo debe empezar por ese carácter (p. ej. JSON); una página de error con 200 no vale. */
    private static WebResourceResponse fetch(String path, String mime, int limit, int attempts, int readMs, String expect) {
        String host = Uri.parse(path).getHost();
        ERR.set(host + ": sin respuesta");
        for (int i = 0; i < attempts; i++) {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(path).openConnection();
                c.setConnectTimeout(8000);
                c.setReadTimeout(readMs);
                c.setInstanceFollowRedirects(false);
                c.setRequestProperty("Accept", mime);
                c.setRequestProperty("User-Agent", agent(path));
                int code = c.getResponseCode();
                if (code != 200) { ERR.set(host + ": HTTP " + code); continue; }
                try (InputStream input = c.getInputStream(); ByteArrayOutputStream data = new ByteArrayOutputStream()) {
                    byte[] chunk = new byte[8192];
                    int n;
                    while ((n = input.read(chunk)) != -1) {
                        if (data.size() + n > limit) return failed(host + ": respuesta demasiado grande");
                        data.write(chunk, 0, n);
                    }
                    if (data.size() == 0) { ERR.set(host + ": respuesta vacía"); continue; }
                    if (expect != null && !new String(data.toByteArray(), 0, Math.min(64, data.size()), StandardCharsets.UTF_8).trim().startsWith(expect)) { ERR.set(host + ": respuesta no válida"); continue; }
                    WebResourceResponse r = new WebResourceResponse(mime, "text/xml".equals(mime) ? "ISO-8859-1" : "UTF-8", new ByteArrayInputStream(data.toByteArray()));
                    java.util.Map<String, String> h = new java.util.HashMap<>();
                    h.put("Cache-Control", "no-store");
                    r.setResponseHeaders(h);
                    return r;
                }
            } catch (IOException e) {
                // El Catastro corta a veces la conexión sin respuesta: se reintenta una vez.
                ERR.set(host + ": " + e.getClass().getSimpleName());
            } finally { if (c != null) c.disconnect(); }
        }
        return failed(ERR.get());
    }
    private static double number(Uri u, String key, double min, double max) {
        String v = u.getQueryParameter(key);
        if (v == null || !v.matches("-?\\d{1,3}(\\.\\d{1,8})?")) throw new IllegalArgumentException();
        double d = Double.parseDouble(v);
        if (d < min || d > max) throw new IllegalArgumentException();
        return d;
    }
    private static boolean spain(double lat, double lon) {
        return (lat >= 35 && lat <= 44.5 && lon >= -10 && lon <= 5) || (lat >= 27 && lat <= 30 && lon >= -19 && lon <= -13);
    }
    /** Ámbito aproximado de la Comunitat Valenciana: el servicio responde vacío fuera; esto solo evita consultas inútiles. */
    private static boolean valencia(double lat, double lon) { return lat >= 37.8 && lat <= 40.85 && lon >= -1.65 && lon <= 0.75; }
    private static String fixed(double d) { return String.format(java.util.Locale.ROOT, "%.6f", d); }
    // CartoCiudad returns candidate coordinates. Only the query string can come from the user.
    private static final String CARTOCIUDAD = "https://www.cartociudad.es/geocoder/api/geocoder/";
    /** Nombre de municipio o provincia tal como lo devuelve CartoCiudad: letras, espacios y signos de nombres propios. */
    private static boolean placeName(String v) {
        return v != null && v.length() <= 80 && v.matches("[\\p{L} .'()/-]{2,80}");
    }
    private static WebResourceResponse candidates(Uri u) {
        String query = u.getQueryParameter("q"), muni = u.getQueryParameter("muni");
        if (query == null || query.length()<3 || query.length()>160) return failed();
        String filter = "";
        if (muni != null && !muni.isEmpty()) { if (!placeName(muni)) return failed(); filter = "&municipio_filter=" + Uri.encode(muni); }
        return fetch(CARTOCIUDAD + "candidates?q=" + Uri.encode(query) + "&limit=8" + filter,
            "application/json", 1000000, 1);
    }
    /** Referencia catastral en un punto. Consulta_RCCOOR: CoorX es la longitud y CoorY la latitud. */
    private static WebResourceResponse reference(Uri u) {
        double lat = number(u, "lat", 27, 44.5), lon = number(u, "lon", -19, 5);
        if (!spain(lat, lon)) return failed();
        return fetch(CATASTRO + "OVCServWeb/OVCWcfCallejero/COVCCoordenadas.svc/json/Consulta_RCCOOR?SRS=EPSG:4326&CoorX="
            + fixed(lon) + "&CoorY=" + fixed(lat), "application/json", 100000, 2);
    }
    /** Parcela INSPIRE por referencia de 14 caracteres. Con EPSG::4326 las coordenadas llegan como latitud, longitud. */
    private static WebResourceResponse parcel(Uri u) {
        String rc = u.getQueryParameter("rc");
        if (rc == null || !rc.matches("[0-9A-Z]{14}")) return failed();
        return fetch(CATASTRO + "INSPIRE/wfsCP.aspx?service=wfs&version=2.0.0&request=GetFeature&STOREDQUERY_ID=GetParcel&refcat="
            + rc + "&srsname=EPSG::4326", "text/xml", 3000000, 2);
    }
    /** Partes de edificio en un recuadro pequeño alrededor del punto, como máximo unos 400 m de lado. */
    private static WebResourceResponse buildings(Uri u) {
        double lat = number(u, "lat", 27, 44.5), lon = number(u, "lon", -19, 5);
        double r = number(u, "r", 20, 200);
        if (!spain(lat, lon)) return failed();
        double dLat = r / 111320.0, dLon = r / (111320.0 * Math.cos(Math.toRadians(lat)));
        return fetch(CATASTRO + "INSPIRE/wfsBU.aspx?service=wfs&version=2.0.0&request=GetFeature&typenames=BU:BuildingPart&bbox="
            + fixed(lat - dLat) + "," + fixed(lon - dLon) + "," + fixed(lat + dLat) + "," + fixed(lon + dLon)
            + "&srsname=EPSG::4326", "text/xml", 8000000, 2);
    }
    /** Datos no protegidos de un inmueble o lista de inmuebles de la parcela. Nunca titulares. */
    private static WebResourceResponse dnp(Uri u) {
        String rc = u.getQueryParameter("rc");
        if (rc == null || !rc.matches("[0-9A-Z]{14}([0-9A-Z]{6})?")) return failed();
        return fetch(CATASTRO + "OVCServWeb/OVCWcfCallejero/COVCCallejero.svc/json/Consulta_DNPRC?RefCat=" + rc,
            "application/json", 2000000, 2);
    }
    private static final java.util.Map<String, String[]> INFO = new java.util.HashMap<>();
    private static final java.util.Map<String, String[]> SIU = new java.util.HashMap<>();
    static {
        String icv = "https://terramapas.icv.gva.es/";
        String noise = "evaluacionambiental:mer_aglomeracion_%1$s,evaluacionambiental:mer_carretera_%1$s,"
            + "evaluacionambiental:mer_ferrocarril_%1$s,evaluacionambiental:mer_aeropuerto_%1$s";
        String miteco = "https://gis.miteco.gob.es/geoserver/wms", ign = "https://www.ign.es/wms-inspire/geofisica";
        for (String t : new String[]{"10", "50", "100", "500"}) INFO.put("t" + t, new String[]{miteco, "agua:Zi_laminas_q" + t, "3"});
        INFO.put("zfp", new String[]{miteco, "agua:ZI_Laminas_ZFP", "3"});
        INFO.put("costa", new String[]{miteco, "costas:zim_laminas_q500", "3"});
        // Intensidad 2015, PGA zonal 2015 y aceleración básica municipal NCSE-02 en una sola consulta.
        INFO.put("sismo", new String[]{ign, "HazardArea2015.Int475,HazardArea2015.PGA475_p,HazardArea2002.NCSE-02", "9"});
        // Isófonas de los mapas estratégicos de ruido: Ln y Lden por separado, nunca mezclados.
        INFO.put("ln", new String[]{miteco, String.format(noise, "ln"), "60"});
        INFO.put("lden", new String[]{miteco, String.format(noise, "lden"), "60"});
        // Comunitat Valenciana (ICV, Generalitat): solo se consultan si el punto está en su ámbito.
        INFO.put("cv_plan", new String[]{icv + "0702_Planeamiento", "Planeamiento.Clasificacion", "3"});
        INFO.put("cv_incendios", new String[]{icv + "0509_IncendiosForestales", "Incendios", "10"});
        INFO.put("cv_lotup", new String[]{icv + "0509_PlanificacionLOTUP", "Areas", "3"});
        String siu = "https://mapas.fomento.gob.es/arcgis/rest/services/SIU/";
        SIU.put("radon", new String[]{siu + "Potencial_riesgo_de_rad%C3%B3n/MapServer", "all"});
        SIU.put("suelo", new String[]{siu + "CLASES_DE_SUELO/MapServer", "all"});
        SIU.put("plan", new String[]{siu + "Planeamiento_Vigente/MapServer", "all"});
        SIU.put("sector", new String[]{siu + "%C3%81mbitos_o_Sectores/MapServer", "all"});
        SIU.put("cv_patricova", new String[]{"https://carto.icv.gva.es/arcgis/rest/services/tm_infraestructuras/ordenacion_territorial/MapServer",
            "all:4,5,6,7,8,9,10"});
    }
    private static double[] mercator(double lat, double lon) {
        double r = 6378137.0;
        return new double[]{r * Math.toRadians(lon), r * Math.log(Math.tan(Math.PI / 4 + Math.toRadians(lat) / 2))};
    }
    /** GetFeatureInfo en el píxel central de un recuadro de 50 m: capas fijas, texto plano con atributos del estudio. */
    private static WebResourceResponse info(Uri u) {
        String key = String.valueOf(u.getQueryParameter("layer"));
        String[] layer = INFO.get(key);
        double lat = number(u, "lat", 27, 44.5), lon = number(u, "lon", -19, 5);
        if (layer == null || !spain(lat, lon) || (key.startsWith("cv_") && !valencia(lat, lon))) return failed();
        double[] m = mercator(lat, lon);
        // Ruido: radio de búsqueda opcional (50, 250, 1000 o 2500 m sobre el terreno) con BUFFER de 50 píxeles,
        // para saber a qué distancia está la isófona más cercana en vez de decir solo «sin curvas en el punto».
        String radius = u.getQueryParameter("r");
        double half = 25;
        String buffer = "";
        if (radius != null) {
            if (!(key.equals("ln") || key.equals("lden")) || !radius.matches("50|250|1000|2500")) return failed();
            half = Integer.parseInt(radius) / Math.cos(Math.toRadians(lat)) * 1.01;
            buffer = "&BUFFER=50";
        }
        String bbox = String.format(java.util.Locale.ROOT, "%.2f,%.2f,%.2f,%.2f", m[0] - half, m[1] - half, m[0] + half, m[1] + half);
        return fetch(layer[0] + "?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetFeatureInfo&LAYERS=" + layer[1] + "&QUERY_LAYERS=" + layer[1]
            + "&STYLES=&CRS=EPSG:3857&BBOX=" + bbox + "&WIDTH=101&HEIGHT=101&I=50&J=50&FEATURE_COUNT=" + layer[2] + buffer + "&INFO_FORMAT=text/plain",
            "text/plain", 600000, 2);
    }
    /** Identify del SIU (Ministerio de Vivienda) en el punto, sin geometría. */
    private static WebResourceResponse siu(Uri u) {
        String key = String.valueOf(u.getQueryParameter("layer"));
        String[] service = SIU.get(key);
        double lat = number(u, "lat", 27, 44.5), lon = number(u, "lon", -19, 5);
        if (service == null || !spain(lat, lon) || (key.startsWith("cv_") && !valencia(lat, lon))) return failed();
        double[] m = mercator(lat, lon);
        String p = String.format(java.util.Locale.ROOT, "%.2f,%.2f", m[0], m[1]);
        String extent = String.format(java.util.Locale.ROOT, "%.2f,%.2f,%.2f,%.2f", m[0] - 500, m[1] - 500, m[0] + 500, m[1] + 500);
        return fetch(service[0] + "/identify?geometry=" + p
            + "&geometryType=esriGeometryPoint&sr=3857&layers=" + service[1] + "&tolerance=1&mapExtent=" + extent
            + "&imageDisplay=1000,1000,96&returnGeometry=false&f=json", "application/json", 500000, 2);
    }
    private static final String[] OVERPASS = {"https://overpass-api.de/api/interpreter",
        "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
        "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter"};
    /** Teselas vectoriales de OpenStreetMap (OpenFreeMap, CDN público sin clave ni límite por IP). La plantilla se lee
        de su TileJSON y solo se acepta si apunta a una ruta de teselas de ese mismo servidor; z fijo en 14. */
    private static volatile String tileTemplate;
    private static volatile long tileTemplateAt;
    private static final java.util.regex.Pattern TILE_TPL =
        java.util.regex.Pattern.compile("\"(https://tiles\\.openfreemap\\.org/planet/[0-9a-z_]{6,40}/\\{z\\}/\\{x\\}/\\{y\\}\\.pbf)\"");
    private static WebResourceResponse tiles(Uri u) {
        int x, y;
        try {
            if (!"14".equals(u.getQueryParameter("z"))) return failed();
            x = Integer.parseInt(String.valueOf(u.getQueryParameter("x")));
            y = Integer.parseInt(String.valueOf(u.getQueryParameter("y")));
        } catch (NumberFormatException e) { return failed(); }
        // España, península, Baleares, Canarias, Ceuta y Melilla a z14.
        if (x < 7300 || x > 8430 || y < 5900 || y > 7000) return failed();
        String tpl = tileTemplate;
        if (tpl == null || System.currentTimeMillis() - tileTemplateAt > 6 * 3600000L) {
            WebResourceResponse j = fetch("https://tiles.openfreemap.org/planet", "application/json", 200000, 2, 10000, "{");
            if (j.getStatusCode() != 200) return j;
            try (InputStream in = j.getData(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] b = new byte[8192];
                int n;
                while ((n = in.read(b)) != -1) out.write(b, 0, n);
                java.util.regex.Matcher m = TILE_TPL.matcher(out.toString("UTF-8").replace("\\/", "/"));
                if (!m.find()) return failed("tiles.openfreemap.org: índice de teselas no reconocido");
                tpl = m.group(1);
                tileTemplate = tpl;
                tileTemplateAt = System.currentTimeMillis();
            } catch (IOException e) { return failed("tiles.openfreemap.org: lectura cortada"); }
        }
        WebResourceResponse r = fetch(tpl.replace("{z}", "14").replace("{x}", String.valueOf(x)).replace("{y}", String.valueOf(y)),
            "application/x-protobuf", 6000000, 2, 15000, null);
        if (r.getStatusCode() == 200) r.setMimeType("application/x-protobuf");
        return r;
    }
    /** Servicios cercanos en OpenStreetMap: consulta Overpass fija; solo cambian las coordenadas validadas. */
    /** Geosearch de Wikipedia (artículos a 1 km) o Wikimedia Commons (fotos a 500 m): rutas fijas, sin clave. */
    private static WebResourceResponse wiki(Uri u) {
        double lat = number(u, "lat", 27, 44.5), lon = number(u, "lon", -19, 5);
        String site = String.valueOf(u.getQueryParameter("site"));
        if (!spain(lat, lon) || !(site.equals("wp") || site.equals("commons"))) return failed();
        String c = fixed(lat) + "%7C" + fixed(lon);
        String url = site.equals("wp")
            ? "https://es.wikipedia.org/w/api.php?action=query&list=geosearch&gsradius=1000&gslimit=50&format=json&gscoord=" + c
            : "https://commons.wikimedia.org/w/api.php?action=query&list=geosearch&gsnamespace=6&gsradius=500&gslimit=500&format=json&gscoord=" + c;
        return fetch(url, "application/json", 400000, 2, 15000, "{");
    }
    /** Overpass responde a veces 200 con JSON vacío y un "remark" de error (tiempo o memoria agotados): no vale. */
    private static boolean overpassOk(WebResourceResponse r) {
        try (InputStream in = r.getData(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] b = new byte[8192];
            int n;
            while ((n = in.read(b)) != -1) out.write(b, 0, n);
            byte[] all = out.toByteArray();
            String tail = new String(all, Math.max(0, all.length - 800), Math.min(800, all.length), StandardCharsets.UTF_8);
            if (tail.contains("\"remark\"") && tail.contains("error")) return false;
            r.setData(new ByteArrayInputStream(all));
            return true;
        } catch (IOException e) { return false; }
    }
    /** Atlas de Distribución de Renta de los Hogares (INE): renta, edad y fuentes de ingreso de la sección censal
        y del municipio del punto. Servicio ArcGIS fijo; solo cambian las coordenadas validadas. */
    private static WebResourceResponse ine(Uri u) {
        double lat = number(u, "lat", 27, 44.5), lon = number(u, "lon", -19, 5);
        if (!spain(lat, lon)) return failed();
        String p = fixed(lon) + "," + fixed(lat);
        String e = String.format(java.util.Locale.ROOT, "%.5f,%.5f,%.5f,%.5f", lon - 0.004, lat - 0.004, lon + 0.004, lat + 0.004);
        // Dos servicios fijos del INE: Atlas de renta de los hogares y Censo de población anual, ambos por sección censal
        // y municipio. El punto solo sirve para saber en qué sección cae; no se pide nada del edificio.
        String set = u.getQueryParameter("set");
        String svc = "censo".equals(set) ? "censo_de_poblacion/MapServer/identify?layers=all:0,1,4&geometry="
            : "ADRH_atlas_de_distribucion_de_renta_de_los_hogares/MapServer/identify?layers=all:0,2,8&geometry=";
        return fetch("https://www.ine.es/servergis2/rest/services/ws/" + svc
            + p + "&geometryType=esriGeometryPoint&sr=4326&tolerance=1&mapExtent=" + e
            + "&imageDisplay=400,400,96&returnGeometry=false&f=json", "application/json", 400000, 2, 20000, "{");
    }
    /** Registros públicos de certificados de eficiencia energética consultables por referencia catastral:
        Comunitat Valenciana (IVACE, datos abiertos de la GVA, búsqueda exacta por inmueble) y Cataluña (ICAEN,
        Socrata, por parcela). Solo la letra, los valores y las fechas: el registro abierto no trae titulares. */
    private static final java.util.Map<String, String> CEE_GVA = new java.util.HashMap<>();
    static {
        CEE_GVA.put("03", "4b777aa6-1012-4a21-a4a8-92c144afb8f6");
        CEE_GVA.put("12", "129e7ec0-1085-4239-a1d5-a9718e3d07f2");
        CEE_GVA.put("46", "4e454fb5-1ba1-4ccd-8191-cc9b3700e47b");
    }
    /** ETRS89 geográficas a UTM (Transverse Mercator, fórmulas de Snyder): bastan para situar un punto en una zona
        de valor de varias hectáreas. Huso 30 en la Península y Baleares (el Catastro acepta el 30 extendido) y 28 en Canarias. */
    static double[] utm(double lon, double lat, int zone) {
        double a = 6378137.0, f = 1 / 298.257222101, e2 = f * (2 - f), k0 = 0.9996, ep2 = e2 / (1 - e2);
        double phi = Math.toRadians(lat), lam = Math.toRadians(lon), lam0 = Math.toRadians(zone * 6 - 183);
        double sin = Math.sin(phi), cos = Math.cos(phi), tan = Math.tan(phi);
        double n = a / Math.sqrt(1 - e2 * sin * sin), t = tan * tan, c = ep2 * cos * cos, aa = cos * (lam - lam0);
        double e4 = e2 * e2, e6 = e4 * e2;
        double m = a * ((1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * phi)
            + (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * phi) - (35 * e6 / 3072) * Math.sin(6 * phi));
        double x = k0 * n * (aa + (1 - t + c) * Math.pow(aa, 3) / 6 + (5 - 18 * t + t * t + 72 * c - 58 * ep2) * Math.pow(aa, 5) / 120) + 500000;
        double y = k0 * (m + n * tan * (aa * aa / 2 + (5 - t + 9 * c + 4 * c * c) * Math.pow(aa, 4) / 24
            + (61 - 58 * t + t * t + 600 * c - 330 * ep2) * Math.pow(aa, 6) / 720));
        return new double[]{x, y};
    }
    /** Mapa de valores del Catastro (informe anual del mercado inmobiliario): zonas homogéneas del municipio con el
        producto inmobiliario tipo y su módulo de valor medio. Es el GeoJSON público que usa el visor de la Sede; se pide
        con los códigos de delegación y municipio del Catastro y un punto del municipio. Se prueba el año en curso y,
        si aún no hay mapa publicado, el anterior. La zona que contiene el punto se elige en la página. */
    private static WebResourceResponse valores(Uri u) {
        String del = u.getQueryParameter("del"), mun = u.getQueryParameter("mun");
        if (del == null || mun == null || !del.matches("\\d{2}") || !mun.matches("\\d{3}")) return failed();
        double lat = number(u, "lat", 27, 44.5), lon = number(u, "lon", -19, 5);
        if (!spain(lat, lon)) return failed();
        boolean canarias = lon < -13;
        double[] xy = utm(lon, lat, canarias ? 28 : 30);
        int year = java.util.Calendar.getInstance().get(java.util.Calendar.YEAR);
        for (int y = year; y >= year - 1; y--) {
            String url = "https://www1.sedecatastro.gob.es/Cartografia/SECDameGeoJSON.aspx?del=" + del + "&mun=" + mun
                + "&huso=" + (canarias ? "32628" : "25830") + "&x=" + Math.round(xy[0]) + "&y=" + Math.round(xy[1])
                + "&suelo=S&tipo_mapa=vivienda&anyoZV=" + y;
            WebResourceResponse r = fetch(url, "application/json", 24000000, 2, 30000, "{");
            // Si la Sede falla no se pide otro año (solo alargaría la espera): se informa del motivo.
            if (r.getStatusCode() != 200) return r;
            try (InputStream in = r.getData(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] b = new byte[16384];
                int n;
                while ((n = in.read(b)) != -1) out.write(b, 0, n);
                if (out.size() < 200 && out.toString("UTF-8").contains("\"features\":[]")) continue;
                WebResourceResponse ok = new WebResourceResponse("application/json", "UTF-8", new ByteArrayInputStream(out.toByteArray()));
                java.util.Map<String, String> h = new java.util.HashMap<>();
                h.put("Cache-Control", "no-store");
                ok.setResponseHeaders(h);
                return ok;
            } catch (IOException e) { return failed("www1.sedecatastro.gob.es: lectura cortada"); }
        }
        return failed("Mapa de valores sin publicar para este municipio");
    }
    /** Ponencia de valores vigente (la que fija el valor catastral): zona de valor, polígono y año del documento.
        WMS fijo del Catastro, GetFeatureInfo sobre un recuadro de 100 m alrededor del punto. */
    private static WebResourceResponse ponencia(Uri u) {
        double lat = number(u, "lat", 27, 44.5), lon = number(u, "lon", -19, 5);
        if (!spain(lat, lon)) return failed();
        boolean canarias = lon < -13;
        double[] xy = utm(lon, lat, canarias ? 28 : 30);
        long x = Math.round(xy[0]), y = Math.round(xy[1]);
        return fetch(CATASTRO + "Cartografia/WMS/PonenciasWMS.aspx?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetFeatureInfo&LAYERS=Todas&QUERY_LAYERS=Todas&SRS=EPSG:"
            + (canarias ? "32628" : "25830") + "&BBOX=" + (x - 50) + "," + (y - 50) + "," + (x + 50) + "," + (y + 50)
            + "&WIDTH=101&HEIGHT=101&X=50&Y=50&INFO_FORMAT=text/html&STYLES=&FORMAT=image/png", "text/xml", 200000, 2, 20000, null);
    }
    /** Registro abierto de viviendas de uso turístico de la Generalitat Valenciana. Dos consultas fijas: cuántas hay
        en una parcela catastral (prefijo de 14 caracteres) o en un municipio (códigos INE). Solo referencia, fecha y plazas. */
    private static WebResourceResponse vut(Uri u) {
        String prov = u.getQueryParameter("prov"), rc = u.getQueryParameter("rc"), mun = u.getQueryParameter("mun");
        if (prov == null || !CEE_GVA.containsKey(prov)) return failed();
        String q;
        if (rc != null && rc.matches("[0-9A-Z]{14}")) q = "q=" + Uri.encode("{\"ref_catastral\":\"" + rc + ":*\"}") + "&plain=false&limit=400";
        else if (mun != null && mun.matches("\\d{3}")) q = "filters=" + Uri.encode("{\"cod_provincia\":\"" + prov + "\",\"cod_municipio\":\"" + mun + "\"}") + "&limit=0";
        else return failed();
        return fetch("https://dadesobertes.gva.es/api/3/action/datastore_search?resource_id=b1bdc28e-9813-422a-ab7a-63c21290493d&"
            + q + "&fields=" + Uri.encode("ref_catastral,fecha_alta,plazas_totales"), "application/json", 300000, 2, 20000, "{");
    }
    private static WebResourceResponse cee(Uri u) {
        String rc = u.getQueryParameter("rc"), prov = u.getQueryParameter("prov");
        if (rc == null || prov == null || !rc.matches("[0-9A-Z]{14}([0-9A-Z]{6})?")) return failed();
        String res = CEE_GVA.get(prov);
        if (res != null) {
            if (rc.length() != 20) return failed();
            return fetch("https://dadesobertes.gva.es/api/3/action/datastore_search?resource_id=" + res + "&limit=20&q=" + rc,
                "application/json", 300000, 2, 20000, "{");
        }
        if (prov.matches("08|17|25|43")) {
            String where = "starts_with(referencia_cadastral,'" + rc.substring(0, 14) + "')";
            return fetch("https://analisi.transparenciacatalunya.cat/resource/j6ii-t3w2.json?$select=referencia_cadastral,"
                + "qualificaci_de_consum_d,energia_prim_ria_no_renovable,qualificacio_d_emissions,emissions_de_co2,data_entrada,us_edifici,motiu_de_la_certificacio"
                + "&$order=data_entrada%20DESC&$limit=300&$where=" + Uri.encode(where), "application/json", 600000, 2, 20000, "[");
        }
        return failed();
    }
    private static WebResourceResponse osm(Uri u) {
        double lat = number(u, "lat", 27, 44.5), lon = number(u, "lon", -19, 5);
        if (!spain(lat, lon)) return failed();
        String c = fixed(lat) + "," + fixed(lon);
        // Dos consultas fijas y ligeras: «cerca» (servicios básicos y su distancia, lo primero que se necesita) y
        // «pulso» (comercio, hostelería, alojamiento y cultura en radios cortos, para el pulso social). Separadas,
        // una zona muy comercial no retrasa ni hace fallar la lista de colegios, centros de salud o pipicanes.
        String set = u.getQueryParameter("set");
        // «lejos»: lo que las teselas vectoriales no alcanzan (cubren ~1,6 km): hospitales a 6 km, estaciones a 3 km
        // y playas a 2,5 km. Es una consulta pequeña que complementa a las teselas.
        String q = "lejos".equals(set)
            ? "[out:json][timeout:15];("
            + "nwr(around:6000," + c + ")[amenity=hospital];"
            + "nwr(around:3000," + c + ")[railway~\"^(station|halt|tram_stop)$\"];"
            + "nwr(around:2500," + c + ")[natural=beach];"
            + ");out tags center qt;"
            : "pulso".equals(set)
            ? "[out:json][timeout:20];("
            + "nwr(around:400," + c + ")[shop];"
            + "nwr(around:400," + c + ")[amenity~\"^(restaurant|cafe|fast_food|ice_cream|bar|pub|nightclub|biergarten)$\"];"
            + "nwr(around:500," + c + ")[tourism~\"^(hotel|hostel|guest_house|apartment|motel)$\"];"
            + "nwr(around:1000," + c + ")[amenity~\"^(theatre|cinema|arts_centre|community_centre)$\"];"
            + "nwr(around:1000," + c + ")[tourism~\"^(museum|gallery|attraction)$\"];"
            : "[out:json][timeout:20];("
            + "nwr(around:6000," + c + ")[amenity=hospital];"
            + "nwr(around:1500," + c + ")[amenity~\"^(clinic|doctors|pharmacy|school|kindergarten|college|university|marketplace|library|police|fire_station|post_office|bank)$\"];"
            + "nwr(around:1500," + c + ")[healthcare~\"^(centre|hospital)$\"];"
            + "nwr(around:1200," + c + ")[shop~\"^(supermarket|convenience|bakery|greengrocer|butcher|mall)$\"];"
            + "node(around:800," + c + ")[highway=bus_stop];"
            + "nwr(around:3000," + c + ")[railway~\"^(station|halt|tram_stop)$\"];"
            + "nwr(around:1200," + c + ")[leisure~\"^(park|garden|playground|sports_centre|dog_park)$\"];"
            + "nwr(around:600," + c + ")[leisure=pitch];"
            + "nwr(around:2500," + c + ")[natural=beach];"
            + ");out tags center qt;";
        // Overpass es comunitario y a veces se satura. Se lanzan a la vez el servidor principal y una réplica y vale
        // la primera respuesta JSON correcta; si ambos fallan, se prueban las otras dos réplicas. Todo en 25 s como
        // máximo: la página nunca se queda esperando indefinidamente.
        final String data = "?data=" + Uri.encode(q);
        final long deadline = System.currentTimeMillis() + 25000;
        String[][] rounds = {{OVERPASS[0], OVERPASS[1]}, {OVERPASS[2], OVERPASS[3]}};
        java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(2);
        final java.util.List<String> why = java.util.Collections.synchronizedList(new java.util.ArrayList<String>());
        try {
            for (String[] round : rounds) {
                long left = deadline - System.currentTimeMillis();
                if (left < 3000) break;
                final int readMs = (int) Math.min(22000, left);
                java.util.concurrent.ExecutorCompletionService<WebResourceResponse> done = new java.util.concurrent.ExecutorCompletionService<>(pool);
                for (final String host : round) done.submit(new java.util.concurrent.Callable<WebResourceResponse>() {
                    @Override public WebResourceResponse call() {
                        WebResourceResponse r = fetch(host + data, "application/json", 6000000, 1, readMs, "{");
                        if (r.getStatusCode() == 200 && overpassOk(r)) return r;
                        why.add(r.getStatusCode() == 200 ? Uri.parse(host).getHost() + ": respuesta incompleta" : String.valueOf(ERR.get()));
                        return null;
                    }
                });
                for (int i = 0; i < round.length; i++) {
                    long wait = deadline - System.currentTimeMillis();
                    if (wait <= 0) return failed("Overpass: tiempo agotado; " + join(why));
                    java.util.concurrent.Future<WebResourceResponse> f = done.poll(wait, java.util.concurrent.TimeUnit.MILLISECONDS);
                    if (f == null) return failed("Overpass: tiempo agotado; " + join(why));
                    try { WebResourceResponse r = f.get(); if (r != null) return r; } catch (java.util.concurrent.ExecutionException e) { /* siguiente */ }
                }
            }
        } catch (InterruptedException e) {
            return failed("Overpass: interrumpido");
        } finally { pool.shutdownNow(); }
        return failed(join(why));
    }
    private static String join(java.util.List<String> l) {
        StringBuilder b = new StringBuilder();
        synchronized (l) { for (String x : l) { if (b.length() > 0) b.append("; "); b.append(x); } }
        return b.length() > 300 ? b.substring(0, 300) : b.toString();
    }
    /** Enlaces externos permitidos: se abren en el navegador del sistema, nunca dentro de la app. */
    private static final String[] OFFICIAL = {".gob.es", ".gva.es", ".juntadeandalucia.es", ".jcyl.es", ".comunidad.madrid",
        ".gencat.cat", ".transparenciacatalunya.cat", ".euskadi.eus", ".navarra.es", ".xunta.gal", ".carm.es", ".caib.es", ".gobiernodecanarias.org",
        ".aragon.es", ".larioja.org", ".asturias.es", ".cantabria.es", ".castillalamancha.es", ".juntaex.es", ".csn.es",
        ".ign.es", ".ine.es", ".miteco.gob.es", ".catastro.hacienda.gob.es", ".idee.es", ".cartociudad.es", ".ideandalucia.es",
        ".grafcan.es", ".icgc.cat", ".ideex.es", ".bizkaia.eus", ".gipuzkoa.eus", ".araba.eus"};
    private static boolean external(Uri u) {
        if (!"https".equals(u.getScheme()) || u.getHost() == null || u.getUserInfo() != null) return false;
        String host = "." + u.getHost().toLowerCase(java.util.Locale.ROOT);
        if (".www.openstreetmap.org".equals(host)) return u.getPath() != null && u.getPath().matches("/(node|way|relation)/\\d+");
        for (String suffix : OFFICIAL) if (host.endsWith(suffix)) return true;
        return false;
    }
    /** Imprimir o guardar en PDF el informe: la página se pide a sí misma /print; no hay puente JavaScript. */
    private void print() {
        android.print.PrintManager pm = (android.print.PrintManager) getSystemService(PRINT_SERVICE);
        if (pm != null) pm.print("VeriCasa informe", view.createPrintDocumentAdapter("VeriCasa-informe"),
            new android.print.PrintAttributes.Builder().build());
    }
    private void share(String text) {
        if (text == null || text.isEmpty() || text.length() > 20000) return;
        android.content.Intent send = new android.content.Intent(android.content.Intent.ACTION_SEND);
        send.setType("text/plain");
        send.putExtra(android.content.Intent.EXTRA_SUBJECT, "Informe VeriCasa");
        send.putExtra(android.content.Intent.EXTRA_TEXT, text);
        startActivity(android.content.Intent.createChooser(send, "Compartir informe"));
    }
    /* ───── PDF del informe ─────
       La página genera el PDF (pdf.js, informe.js) y lo devuelve por evaluateJavascript como "nombre|base64".
       No hay puente JavaScript: la página solo puede pedir /pdf?to=save|share y la app decide qué hacer. */
    private static final int SAVE_PDF = 41, PDF_LIMIT = 12 * 1024 * 1024;
    private byte[] pendingPdf;
    private void pdf(final boolean share) {
        view.evaluateJavascript("window.vcPdf?vcPdf():''", new ValueCallback<String>() {
            @Override public void onReceiveValue(String value) {
                try {
                    Object v = new org.json.JSONTokener(value).nextValue();
                    String s = v instanceof String ? (String) v : "";
                    int bar = s.indexOf('|');
                    if (bar < 1 || s.length() > PDF_LIMIT * 4 / 3 + 200) { toast("No hay datos seleccionados para el PDF"); return; }
                    String name = s.substring(0, bar);
                    if (!name.matches("[A-Za-z0-9._-]{1,90}\\.pdf")) name = "VeriCasa-informe.pdf";
                    byte[] data = android.util.Base64.decode(s.substring(bar + 1), android.util.Base64.DEFAULT);
                    if (data.length < 8 || data.length > PDF_LIMIT || !new String(data, 0, 5, StandardCharsets.US_ASCII).equals("%PDF-")) {
                        toast("No se pudo generar el PDF"); return;
                    }
                    if (share) sharePdf(name, data); else savePdf(name, data);
                } catch (Exception e) { toast("No se pudo generar el PDF"); }
            }
        });
    }
    private void savePdf(String name, byte[] data) {
        pendingPdf = data;
        android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_CREATE_DOCUMENT);
        i.addCategory(android.content.Intent.CATEGORY_OPENABLE);
        i.setType("application/pdf");
        i.putExtra(android.content.Intent.EXTRA_TITLE, name);
        try { startActivityForResult(i, SAVE_PDF); }
        catch (android.content.ActivityNotFoundException e) { pendingPdf = null; sharePdf(name, data); }
    }
    @Override protected void onActivityResult(int request, int result, android.content.Intent data) {
        super.onActivityResult(request, result, data);
        if (request != SAVE_PDF) return;
        byte[] bytes = pendingPdf;
        pendingPdf = null;
        if (result != RESULT_OK || data == null || data.getData() == null || bytes == null) return;
        try (OutputStream out = getContentResolver().openOutputStream(data.getData(), "w")) {
            if (out == null) throw new IOException();
            out.write(bytes);
            toast("PDF guardado");
        } catch (IOException | SecurityException e) { toast("No se pudo guardar el PDF"); }
    }
    private void sharePdf(String name, byte[] data) {
        try {
            File dir = new File(getCacheDir(), "informes");
            if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException();
            File[] old = dir.listFiles();
            if (old != null) for (File f : old) f.delete();
            try (FileOutputStream out = new FileOutputStream(new File(dir, ReportProvider.FILE))) { out.write(data); }
            ReportProvider.title = name;
            Uri uri = Uri.parse("content://" + ReportProvider.AUTHORITY + "/" + ReportProvider.FILE);
            android.content.Intent send = new android.content.Intent(android.content.Intent.ACTION_SEND);
            send.setType("application/pdf");
            send.putExtra(android.content.Intent.EXTRA_STREAM, uri);
            send.putExtra(android.content.Intent.EXTRA_SUBJECT, "Informe VeriCasa");
            send.setClipData(android.content.ClipData.newRawUri(name, uri));
            send.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(android.content.Intent.createChooser(send, "Compartir PDF"));
        } catch (IOException | RuntimeException e) { toast("No se pudo compartir el PDF"); }
    }
    /** Mensaje breve en la página; el texto es siempre una constante de la app. */
    private void toast(String text) {
        view.evaluateJavascript("window.vcToast&&vcToast(" + org.json.JSONObject.quote(text) + ")", null);
    }
    /** Atrás cierra primero diálogos y resultados de la página; si no queda nada que cerrar, sale. */
    private void back() {
        view.evaluateJavascript("window.vcBack?String(vcBack()):'false'", new ValueCallback<String>() {
            @Override public void onReceiveValue(String handled) {
                if (!"\"true\"".equals(handled)) finish();
            }
        });
    }
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { back(); }
    private final class Client extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) {
            Uri target = r.getUrl();
            if (target.toString().startsWith(ORIGIN + "print")) { print(); return true; }
            if (target.toString().startsWith(ORIGIN + "share")) { share(target.getQueryParameter("text")); return true; }
            if (target.toString().startsWith(ORIGIN + "pdf")) { pdf("share".equals(target.getQueryParameter("to"))); return true; }
            if (external(r.getUrl())) {
                try { startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW, r.getUrl())); }
                catch (android.content.ActivityNotFoundException ignored) { }
            }
            return true;
        }
        @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest r) {
            Uri u=r.getUrl();
            if (!"https".equals(u.getScheme()) || !"GET".equals(r.getMethod())) return failed();
            String host=u.getHost();
            if ("www.ign.es".equals(host) || "gis.miteco.gob.es".equals(host)
                || ("ovc.catastro.meh.es".equals(host) && "/cartografia/INSPIRE/spadgcwms.aspx".equals(u.getPath()))
                || ("terramapas.icv.gva.es".equals(host) && "GetMap".equals(u.getQueryParameter("REQUEST")))
                || ("carto.icv.gva.es".equals(host) && u.getPath() != null && u.getPath().endsWith("/MapServer/export"))
                || ("mapas.fomento.gob.es".equals(host) && u.getPath() != null
                    && u.getPath().startsWith("/arcgis/rest/services/SIU/") && u.getPath().endsWith("/MapServer/export")))
                return r.isForMainFrame() ? failed() : null;
            if (!u.toString().startsWith(ORIGIN)) return failed();
            try {
                String mime;
                switch (u.getPath()) {
                    case "/search": return candidates(u);
                    case "/wiki": return wiki(u);
                    case "/ine": return ine(u);
                    case "/cee": return cee(u);
                    case "/vut": return vut(u);
                    case "/valores": return valores(u);
                    case "/catastro/ponencia": return ponencia(u);
                    case "/catastro/rc": return reference(u);
                    case "/catastro/parcel": return parcel(u);
                    case "/catastro/buildings": return buildings(u);
                    case "/catastro/dnp": return dnp(u);
                    case "/info": return info(u);
                    case "/siu": return siu(u);
                    case "/osm": return osm(u);
                    case "/tiles": return tiles(u);
                    case "/index.html": mime="text/html"; break;
                    case "/ui.css": mime="text/css"; break;
                    case "/geo.js": case "/app.js": case "/catastro.js": case "/solar.js": case "/view3d.js":
                    case "/sources.js": case "/facts.js": case "/economia.js": case "/pdf.js": case "/informe.js":
                    case "/conclusiones.js": case "/regiones.js": case "/entorno.js": case "/social.js": case "/epocas.js": case "/mvt.js":
                        mime="application/javascript"; break;
                    default: return failed();
                }
                return new WebResourceResponse(mime,"UTF-8",getAssets().open(u.getLastPathSegment()));
            } catch (IOException | RuntimeException e) { return failed(); }
        }
    }
}
