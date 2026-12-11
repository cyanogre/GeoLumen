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
        view.setBackgroundColor(Color.rgb(245,246,240));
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
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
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
    private static WebResourceResponse failed() {
        return new WebResourceResponse("application/json", "UTF-8", 503, "Unavailable", null,
            new ByteArrayInputStream("{}".getBytes(StandardCharsets.UTF_8)));
    }
    private static final String UA = "Mozilla/5.0 (Linux; Android) VeriCasa/0.2";
    private static final String CATASTRO = "https://ovc.catastro.meh.es/";
    /** Descarga una URL oficial ya construida aquí. Nunca recibe una URL del contenido web. */
    private static WebResourceResponse fetch(String path, String mime, int limit, int attempts) {
        for (int i = 0; i < attempts; i++) {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(path).openConnection();
                c.setConnectTimeout(8000);
                c.setReadTimeout(15000);
                c.setInstanceFollowRedirects(false);
                c.setRequestProperty("Accept", mime);
                c.setRequestProperty("User-Agent", UA);
                if (c.getResponseCode() != 200) continue;
                try (InputStream input = c.getInputStream(); ByteArrayOutputStream data = new ByteArrayOutputStream()) {
                    byte[] chunk = new byte[8192];
                    int n;
                    while ((n = input.read(chunk)) != -1) {
                        if (data.size() + n > limit) return failed();
                        data.write(chunk, 0, n);
                    }
                    if (data.size() == 0) continue;
                    WebResourceResponse r = new WebResourceResponse(mime, "text/xml".equals(mime) ? "ISO-8859-1" : "UTF-8", new ByteArrayInputStream(data.toByteArray()));
                    java.util.Map<String, String> h = new java.util.HashMap<>();
                    h.put("Cache-Control", "no-store");
                    r.setResponseHeaders(h);
                    return r;
                }
            } catch (IOException e) {
                // El Catastro corta a veces la conexión sin respuesta: se reintenta una vez.
            } finally { if (c != null) c.disconnect(); }
        }
        return failed();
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
    private static String fixed(double d) { return String.format(java.util.Locale.ROOT, "%.6f", d); }
    // CartoCiudad returns candidate coordinates. Only the query string can come from the user.
    private static WebResourceResponse candidates(String query) {
        if (query == null || query.length()<3 || query.length()>160) return failed();
        return fetch("https://www.cartociudad.es/geocoder/api/geocoder/candidates?q=" + Uri.encode(query) + "&limit=5",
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
    private static final java.util.Map<String, String> SIU = new java.util.HashMap<>();
    static {
        String miteco = "https://gis.miteco.gob.es/geoserver/wms", ign = "https://www.ign.es/wms-inspire/geofisica";
        for (String t : new String[]{"10", "50", "100", "500"}) INFO.put("t" + t, new String[]{miteco, "agua:Zi_laminas_q" + t});
        INFO.put("zfp", new String[]{miteco, "agua:ZI_Laminas_ZFP"});
        INFO.put("costa", new String[]{miteco, "costas:zim_laminas_q500"});
        INFO.put("sismo", new String[]{ign, "HazardArea2015.Int475"});
        SIU.put("radon", "Potencial_riesgo_de_rad%C3%B3n");
        SIU.put("suelo", "CLASES_DE_SUELO");
        SIU.put("plan", "Planeamiento_Vigente");
        SIU.put("sector", "%C3%81mbitos_o_Sectores");
    }
    private static double[] mercator(double lat, double lon) {
        double r = 6378137.0;
        return new double[]{r * Math.toRadians(lon), r * Math.log(Math.tan(Math.PI / 4 + Math.toRadians(lat) / 2))};
    }
    /** GetFeatureInfo en el píxel central de un recuadro de 50 m: capas fijas, texto plano con atributos del estudio. */
    private static WebResourceResponse info(Uri u) {
        String[] layer = INFO.get(String.valueOf(u.getQueryParameter("layer")));
        double lat = number(u, "lat", 27, 44.5), lon = number(u, "lon", -19, 5);
        if (layer == null || !spain(lat, lon)) return failed();
        double[] m = mercator(lat, lon);
        String bbox = String.format(java.util.Locale.ROOT, "%.2f,%.2f,%.2f,%.2f", m[0] - 25, m[1] - 25, m[0] + 25, m[1] + 25);
        return fetch(layer[0] + "?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetFeatureInfo&LAYERS=" + layer[1] + "&QUERY_LAYERS=" + layer[1]
            + "&STYLES=&CRS=EPSG:3857&BBOX=" + bbox + "&WIDTH=101&HEIGHT=101&I=50&J=50&FEATURE_COUNT=3&INFO_FORMAT=text/plain",
            "text/plain", 300000, 2);
    }
    /** Identify del SIU (Ministerio de Vivienda) en el punto, sin geometría. */
    private static WebResourceResponse siu(Uri u) {
        String service = SIU.get(String.valueOf(u.getQueryParameter("layer")));
        double lat = number(u, "lat", 27, 44.5), lon = number(u, "lon", -19, 5);
        if (service == null || !spain(lat, lon)) return failed();
        double[] m = mercator(lat, lon);
        String p = String.format(java.util.Locale.ROOT, "%.2f,%.2f", m[0], m[1]);
        String extent = String.format(java.util.Locale.ROOT, "%.2f,%.2f,%.2f,%.2f", m[0] - 500, m[1] - 500, m[0] + 500, m[1] + 500);
        return fetch("https://mapas.fomento.gob.es/arcgis/rest/services/SIU/" + service + "/MapServer/identify?geometry=" + p
            + "&geometryType=esriGeometryPoint&sr=3857&layers=all&tolerance=1&mapExtent=" + extent
            + "&imageDisplay=1000,1000,96&returnGeometry=false&f=json", "application/json", 500000, 2);
    }
    /** Servicios cercanos en OpenStreetMap: consulta Overpass fija; solo cambian las coordenadas validadas. */
    private static WebResourceResponse osm(Uri u) {
        double lat = number(u, "lat", 27, 44.5), lon = number(u, "lon", -19, 5);
        if (!spain(lat, lon)) return failed();
        String c = fixed(lat) + "," + fixed(lon);
        String q = "[out:json][timeout:25];("
            + "nwr(around:8000," + c + ")[amenity=hospital];"
            + "nwr(around:2000," + c + ")[amenity~\"^(clinic|doctors|pharmacy|school|kindergarten|college|university|marketplace|library|police|fire_station|post_office|bank)$\"];"
            + "nwr(around:2000," + c + ")[healthcare~\"^(centre|hospital)$\"];"
            + "nwr(around:1200," + c + ")[shop~\"^(supermarket|convenience|bakery|greengrocer|butcher|mall)$\"];"
            + "node(around:800," + c + ")[highway=bus_stop];"
            + "nwr(around:3000," + c + ")[railway~\"^(station|halt|tram_stop)$\"];"
            + "nwr(around:1200," + c + ")[leisure~\"^(park|garden|playground|sports_centre)$\"];"
            + ");out center meta qt;";
        return fetch("https://overpass-api.de/api/interpreter?data=" + Uri.encode(q), "application/json", 6000000, 1);
    }
    /** Enlaces externos permitidos: se abren en el navegador del sistema, nunca dentro de la app. */
    private static final String[] OFFICIAL = {".gob.es", ".gva.es", ".juntadeandalucia.es", ".jcyl.es", ".comunidad.madrid",
        ".gencat.cat", ".euskadi.eus", ".navarra.es", ".xunta.gal", ".carm.es", ".caib.es", ".gobiernodecanarias.org",
        ".aragon.es", ".larioja.org", ".asturias.es", ".cantabria.es", ".castillalamancha.es", ".juntaex.es", ".csn.es",
        ".ign.es", ".miteco.gob.es", ".catastro.hacienda.gob.es"};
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
                || ("mapas.fomento.gob.es".equals(host) && u.getPath() != null
                    && u.getPath().startsWith("/arcgis/rest/services/SIU/") && u.getPath().endsWith("/MapServer/export")))
                return r.isForMainFrame() ? failed() : null;
            if (!u.toString().startsWith(ORIGIN)) return failed();
            try {
                String mime;
                switch (u.getPath()) {
                    case "/search": return candidates(u.getQueryParameter("q"));
                    case "/catastro/rc": return reference(u);
                    case "/catastro/parcel": return parcel(u);
                    case "/catastro/buildings": return buildings(u);
                    case "/catastro/dnp": return dnp(u);
                    case "/info": return info(u);
                    case "/siu": return siu(u);
                    case "/osm": return osm(u);
                    case "/index.html": mime="text/html"; break;
                    case "/ui.css": mime="text/css"; break;
                    case "/geo.js": case "/app.js": case "/catastro.js": case "/solar.js": case "/view3d.js":
                    case "/sources.js": case "/facts.js": case "/economia.js":
                        mime="application/javascript"; break;
                    default: return failed();
                }
                return new WebResourceResponse(mime,"UTF-8",getAssets().open(u.getLastPathSegment()));
            } catch (IOException | RuntimeException e) { return failed(); }
        }
    }
}
