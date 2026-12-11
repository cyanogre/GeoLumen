package es.cyanogre.vericasa;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/** Sirve solo el último informe PDF, de solo lectura, a la app que recibe el permiso temporal al compartir. */
public final class ReportProvider extends ContentProvider {
    static final String AUTHORITY = "es.cyanogre.vericasa.informes";
    static final String FILE = "informe.pdf";
    static volatile String title = "VeriCasa-informe.pdf";

    private File file() { return new File(new File(getContext().getCacheDir(), "informes"), FILE); }
    private boolean ours(Uri uri) { return uri != null && ("/" + FILE).equals(uri.getPath()); }

    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri uri) { return ours(uri) ? "application/pdf" : null; }
    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!ours(uri) || !"r".equals(mode)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(file(), ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public Cursor query(Uri uri, String[] projection, String selection, String[] args, String sort) {
        if (!ours(uri)) return null;
        MatrixCursor c = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        c.addRow(new Object[]{title, file().length()});
        return c;
    }
    @Override public Uri insert(Uri uri, ContentValues values) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri uri, String selection, String[] args) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri uri, ContentValues values, String selection, String[] args) { throw new UnsupportedOperationException(); }
}
