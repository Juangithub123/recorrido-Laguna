package ar.comarca.senderismo;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.location.LocationManager;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Environment;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.util.Base64;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.List;

/** Puente entre la app web y el teléfono: grabación, batería y archivos. */
@CapacitorPlugin(name = "Campo", permissions = {
    @Permission(alias = "ubicacion", strings = { Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION }),
    @Permission(alias = "avisos", strings = { "android.permission.POST_NOTIFICATIONS" })
})
public class Campo extends Plugin {
    private JSObject pendiente;

    @Override public void load() { Grabacion.oyente = () -> notifyListeners("novedad", new JSObject()); recibir(getActivity().getIntent()); }
    @Override protected void handleOnNewIntent(Intent i) { recibir(i); }
    @Override protected void handleOnDestroy() { Grabacion.oyente = null; }

    private SharedPreferences d() { return Registro.datos(getContext()); }

    /* ── Permisos ── */
    @PluginMethod public void permisos(PluginCall c) {
        boolean avisos = Build.VERSION.SDK_INT < 33 || getPermissionState("avisos") != PermissionState.PROMPT;
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) == 0 && avisos) { contestar(c); return; }
        if (avisos) requestPermissionForAlias("ubicacion", c, "contestar"); else requestAllPermissions(c, "contestar");
    }
    @PermissionCallback private void contestar(PluginCall c) {
        LocationManager l = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
        c.resolve(new JSObject().put("ubicacion", ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) == 0)
            .put("gps", l.getAllProviders().contains(LocationManager.GPS_PROVIDER) && l.isProviderEnabled(LocationManager.GPS_PROVIDER)));
    }
    @PluginMethod public void abrirAjustes(PluginCall c) {
        Intent i = "gps".equals(c.getString("cual")) ? new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS) : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
        getActivity().startActivity(i);
        c.resolve();
    }

    /* ── Grabación ── */
    private void configurar(PluginCall c) {
        SharedPreferences.Editor e = d().edit();
        if (c.hasOption("intervalo")) e.putInt("intervalo", Math.max(1, Math.min(3600, c.getInt("intervalo", 30))));
        if (c.hasOption("desvio")) e.putInt("desvio", c.getInt("desvio", 40));
        if (c.hasOption("sonido")) e.putBoolean("sonido", Boolean.TRUE.equals(c.getBoolean("sonido", true)));
        if (c.hasOption("guia")) e.putString("guia", c.getString("guia", ""));
        e.commit();
    }
    private void orden(String q) { ContextCompat.startForegroundService(getContext(), new Intent(getContext(), Grabacion.class).setAction(q)); }

    @PluginMethod public void empezar(PluginCall c) {
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) != 0) { c.reject("sin-permiso"); return; }
        if (!Boolean.TRUE.equals(c.getBoolean("continuar", false))) {
            Registro.vaciar(getContext());
            d().edit().remove("metros").remove("ultimo").remove("ulat").remove("ulon").remove("error").putLong("encendido", 0).putLong("desde", System.currentTimeMillis()).commit();
        }
        configurar(c);
        try { orden(Grabacion.EMPEZAR); c.resolve(); } catch (RuntimeException e) { c.reject("No se pudo empezar a grabar: " + e.getMessage()); }
    }
    @PluginMethod public void pausar(PluginCall c) { orden(Grabacion.PAUSAR); c.resolve(); }
    @PluginMethod public void seguir(PluginCall c) { orden(Grabacion.SEGUIR); c.resolve(); }
    @PluginMethod public void ajustar(PluginCall c) { configurar(c); if (Grabacion.viva && !"quieto".equals(d().getString("estado", "quieto"))) orden(Grabacion.AJUSTAR); c.resolve(); }
    @PluginMethod public void terminar(PluginCall c) {
        d().edit().putString("estado", "quieto").remove("guia").commit();
        if (Grabacion.viva) getContext().startService(new Intent(getContext(), Grabacion.class).setAction(Grabacion.TERMINAR));
        c.resolve();
    }
    @PluginMethod public void vaciar(PluginCall c) { Registro.vaciar(getContext()); c.resolve(); }

    @PluginMethod public void leer(PluginCall c) {
        int desde = c.getInt("desde", 0);
        List<String> l = Registro.leer(getContext(), desde);
        JSArray a = new JSArray();
        for (String s : l) a.put(s);
        SharedPreferences p = d();
        c.resolve(new JSObject().put("lineas", a).put("hasta", desde + l.size()).put("estado", Grabacion.viva ? p.getString("estado", "quieto") : "parado")
            .put("error", p.getString("error", "")).put("intervalo", p.getInt("intervalo", 30)).put("encendido", p.getLong("encendido", 0) / 1000).put("desde", p.getLong("desde", 0) / 1000));
    }

    /* ── Batería ── */
    @PluginMethod public void bateria(PluginCall c) {
        BatteryManager b = (BatteryManager) getContext().getSystemService(Context.BATTERY_SERVICE);
        PowerManager p = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        c.resolve(new JSObject().put("nivel", b.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)).put("cargando", b.isCharging())
            .put("libre", p.isIgnoringBatteryOptimizations(getContext().getPackageName())).put("ahorro", p.isPowerSaveMode()));
    }
    @SuppressLint("BatteryLife") @PluginMethod public void sinRestriccion(PluginCall c) {
        try { getActivity().startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getContext().getPackageName()))); }
        catch (RuntimeException e) { getActivity().startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); }
        c.resolve();
    }

    /* ── Archivos que salen: llegan de a pedazos en base64 ── */
    private File salida(String nombre) {
        File dir = new File(getContext().getCacheDir(), "salida");
        dir.mkdirs();
        return new File(dir, new File(nombre == null || nombre.isEmpty() ? "archivo" : nombre).getName());
    }
    @PluginMethod public void escribir(PluginCall c) {
        File f = salida(c.getString("nombre"));
        boolean nuevo = Boolean.TRUE.equals(c.getBoolean("nuevo", false));
        if (nuevo) { File[] v = f.getParentFile().listFiles(); if (v != null) for (File x : v) if (SystemClock.elapsedRealtime() > 0 && System.currentTimeMillis() - x.lastModified() > 3600000) x.delete(); }
        try (FileOutputStream s = new FileOutputStream(f, !nuevo)) { s.write(Base64.decode(c.getString("datos", ""), Base64.DEFAULT)); c.resolve(); }
        catch (Exception e) { c.reject("No hay lugar para preparar el archivo."); }
    }
    @PluginMethod public void compartir(PluginCall c) {
        Uri u = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", salida(c.getString("nombre")));
        Intent i = new Intent(Intent.ACTION_SEND).setType(c.getString("mime", "application/octet-stream")).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        i.setClipData(ClipData.newRawUri("", u));
        getActivity().startActivity(Intent.createChooser(i, null));
        c.resolve();
    }
    @PluginMethod public void guardar(PluginCall c) {
        File f = salida(c.getString("nombre"));
        getBridge().execute(() -> {
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Downloads.DISPLAY_NAME, f.getName());
                    v.put(MediaStore.Downloads.MIME_TYPE, c.getString("mime", "application/octet-stream"));
                    v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Senderismo Comarcal");
                    Uri u = getContext().getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    try (InputStream e = new FileInputStream(f); OutputStream s = getContext().getContentResolver().openOutputStream(u)) { copiar(e, s, Long.MAX_VALUE); }
                } else {
                    File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Senderismo Comarcal");
                    dir.mkdirs();
                    try (InputStream e = new FileInputStream(f); OutputStream s = new FileOutputStream(new File(dir, f.getName()))) { copiar(e, s, Long.MAX_VALUE); }
                }
                c.resolve();
            } catch (Exception e) { c.reject("No se pudo guardar en Descargas."); }
        });
    }
    private static void copiar(InputStream e, OutputStream s, long tope) throws IOException {
        byte[] b = new byte[65536];
        long t = 0;
        for (int n; (n = e.read(b)) > 0;) { if ((t += n) > tope) throw new IOException("grande"); s.write(b, 0, n); }
    }

    /* ── Archivos que entran con "Abrir con" o "Compartir" ── */
    private void recibir(Intent i) {
        if (i == null) return;
        Uri u = Intent.ACTION_VIEW.equals(i.getAction()) ? i.getData() : Intent.ACTION_SEND.equals(i.getAction()) ? (Uri) i.getParcelableExtra(Intent.EXTRA_STREAM) : null;
        if (u == null || !"content".equals(u.getScheme())) return;
        i.setAction(Intent.ACTION_MAIN);
        getBridge().execute(() -> {
            String nombre = "recorrido";
            try (Cursor q = getContext().getContentResolver().query(u, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) { if (q != null && q.moveToFirst() && q.getString(0) != null) nombre = q.getString(0); } catch (RuntimeException ignored) {}
            File f = new File(getContext().getCacheDir(), "entrada");
            try (InputStream e = getContext().getContentResolver().openInputStream(u); OutputStream s = new FileOutputStream(f)) { copiar(e, s, 1L << 30); }
            catch (Exception ex) { return; }
            pendiente = new JSObject().put("ruta", f.getAbsolutePath()).put("nombre", nombre);
            notifyListeners("recibido", new JSObject());
        });
    }
    @PluginMethod public void recibido(PluginCall c) { JSObject p = pendiente; pendiente = null; c.resolve(p == null ? new JSObject() : p); }
    @PluginMethod public void version(PluginCall c) {
        try { c.resolve(new JSObject().put("codigo", getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0).versionCode).put("nombre", getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0).versionName)); }
        catch (Exception e) { c.reject("version"); }
    }
}
