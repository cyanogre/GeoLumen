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
    // CartoCiudad returns candidate coordinates. Only the query string can come from the user.
    private static WebResourceResponse candidates(String query) throws IOException {
        if (query == null || query.length()<3 || query.length()>160) return failed();
        String path = "https://www.cartociudad.es/geocoder/api/geocoder/candidates?q="
            + Uri.encode(query) + "&limit=5";
        HttpURLConnection c = (HttpURLConnection) new URL(path).openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(12000);
        c.setInstanceFollowRedirects(false);
        c.setRequestProperty("Accept", "application/json");
        try {
            if (c.getResponseCode()!=200) return failed();
            try (InputStream input=c.getInputStream(); ByteArrayOutputStream data=new ByteArrayOutputStream()) {
                byte[] chunk=new byte[4096];
                int n;
                while ((n=input.read(chunk))!=-1) {
                    if (data.size()+n>1000000) return failed();
                    data.write(chunk,0,n);
                }
                return new WebResourceResponse("application/json","UTF-8",new ByteArrayInputStream(data.toByteArray()));
            }
        } finally { c.disconnect(); }
    }
    private final class Client extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) {
            return true;
        }
        @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest r) {
            Uri u=r.getUrl();
            if (!"https".equals(u.getScheme()) || !"GET".equals(r.getMethod())) return failed();
            if ("www.ign.es".equals(u.getHost()) || "gis.miteco.gob.es".equals(u.getHost()))
                return r.isForMainFrame() ? failed() : null;
            if (!u.toString().startsWith(ORIGIN)) return failed();
            try {
                String mime;
                switch (u.getPath()) {
                    case "/search": return candidates(u.getQueryParameter("q"));
                    case "/index.html": mime="text/html"; break;
                    case "/ui.css": mime="text/css"; break;
                    case "/geo.js": case "/app.js": mime="application/javascript"; break;
                    default: return failed();
                }
                return new WebResourceResponse(mime,"UTF-8",getAssets().open(u.getLastPathSegment()));
            } catch (IOException e) { return failed(); }
        }
    }
}
