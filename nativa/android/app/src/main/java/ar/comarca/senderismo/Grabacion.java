package ar.comarca.senderismo;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import androidx.core.app.NotificationCompat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Graba el recorrido aunque el teléfono esté bloqueado.
 *
 * Con intervalos de 20 s o más, el GPS trabaja por tandas: se prende, espera una lectura buena, la guarda
 * y se apaga del todo hasta la próxima. Con intervalos más cortos queda prendido, porque apagarlo y volver
 * a buscar satélites gastaría lo mismo o más.
 */
public class Grabacion extends Service {
    static final String EMPEZAR = "empezar", PAUSAR = "pausar", SEGUIR = "seguir", TERMINAR = "terminar", MARCAR = "marcar", AJUSTAR = "ajustar";
    static final String CANAL = "grabando", CANAL_DESVIO = "desvio";
    static final int AVISO = 1, AVISO_DESVIO = 2, AVISO_CORTE = 3;
    static final long CONTINUO = 20000;          // por debajo de esto no conviene apagar
    static final float BUENA = 12, PASABLE = 25; // margen de error en metros

    /** La app, si está abierta, se entera de cada novedad. */
    static volatile Runnable oyente;
    static volatile boolean viva;

    private final Handler mano = new Handler(Looper.getMainLooper());
    private LocationManager gps;
    private PowerManager.WakeLock despierto;
    private AlarmManager alarmas;
    private boolean midiendo, marcando, huboLectura, fuera;
    private long prendido, primera, ultimoAviso;
    private int malas;
    private Location mejor;
    private Guia guia;
    private String estado = "quieto";

    private SharedPreferences d() { return Registro.datos(this); }
    private long intervalo() { return Math.max(1, d().getInt("intervalo", 30)) * 1000L; }
    /** Fuera del sendero mira más seguido, para avisar a tiempo cuando volvés. */
    private long ritmo() { return fuera ? Math.min(intervalo(), CONTINUO) : intervalo(); }
    private boolean continuo() { return ritmo() < CONTINUO; }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public void onCreate() {
        super.onCreate();
        viva = true;
        gps = (LocationManager) getSystemService(LOCATION_SERVICE);
        alarmas = (AlarmManager) getSystemService(ALARM_SERVICE);
        despierto = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "senderismo:gps");
        despierto.setReferenceCounted(false);
        canales(this);
    }

    static void canales(Context c) {
        NotificationManager n = c.getSystemService(NotificationManager.class);
        NotificationChannel a = new NotificationChannel(CANAL, "Grabación en curso", NotificationManager.IMPORTANCE_LOW);
        a.setDescription("Se ve mientras se graba un recorrido");
        a.setShowBadge(false);
        NotificationChannel b = new NotificationChannel(CANAL_DESVIO, "Aviso de desvío", NotificationManager.IMPORTANCE_HIGH);
        b.setDescription("Cuando te alejás del sendero que seguís como guía");
        b.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
        b.enableVibration(true);
        n.createNotificationChannel(a);
        n.createNotificationChannel(b);
    }

    @Override public int onStartCommand(Intent i, int f, int id) {
        String que = i == null ? null : i.getAction();
        estado = d().getString("estado", "quieto");
        guia = Guia.de(d().getString("guia", null));
        if (TERMINAR.equals(que)) { cerrar(); return START_NOT_STICKY; }
        if (que == null && estado.equals("quieto")) { stopSelf(); return START_NOT_STICKY; }
        if (que == null) getSystemService(NotificationManager.class).cancel(AVISO_CORTE);
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(AVISO, aviso(), ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            else startForeground(AVISO, aviso());
        } catch (RuntimeException e) { // Android no deja retomar el GPS desde el fondo: hay que abrir la app
            cortada();
            stopSelf();
            return START_NOT_STICKY;
        }
        // una orden que llega tarde, ya terminado el recorrido: no revivir
        if (estado.equals("quieto") && !EMPEZAR.equals(que)) { cerrar(); return START_NOT_STICKY; }
        if (EMPEZAR.equals(que)) { poner("grabando"); fuera = false; malas = 0; }
        else if (PAUSAR.equals(que) && estado.equals("grabando")) { poner("pausado"); Registro.anotar(this, "C"); }
        else if (SEGUIR.equals(que)) poner("grabando");
        else if (MARCAR.equals(que)) marcando = true;
        if (guia == null) { fuera = false; malas = 0; getSystemService(NotificationManager.class).cancel(AVISO_DESVIO); }
        alarmas.cancel(tanda);
        if (estado.equals("grabando") || marcando) medir(); else apagar();
        refrescar();
        return START_STICKY;
    }

    private void poner(String e) { estado = e; d().edit().putString("estado", e).commit(); avisarApp(); }

    /* ── Medir ── */
    private final AlarmManager.OnAlarmListener tanda = this::medir;
    private final Runnable basta = this::cerrarTanda;

    private void medir() {
        if (!estado.equals("grabando") && !marcando) return;
        apagar();
        mejor = null;
        primera = 0;
        long tope = huboLectura ? 45000 : 120000;   // la primera búsqueda de satélites es la más larga
        if (!continuo() || marcando) { despierto.acquire(tope + 5000); mano.postDelayed(basta, tope); }
        else despierto.acquire();                   // con lecturas cada pocos segundos el procesador no llega a dormirse
        try {
            gps.requestLocationUpdates(LocationManager.GPS_PROVIDER, continuo() && !marcando ? ritmo() : 1000, 0, oreja, Looper.getMainLooper());
            midiendo = true;
            prendido = SystemClock.elapsedRealtime();
        } catch (SecurityException e) {
            error("La app perdió el permiso de ubicación.");
            apagar();
        } catch (IllegalArgumentException e) {
            error("Este teléfono no tiene GPS.");
            apagar();
        }
    }

    private void apagar() {
        mano.removeCallbacks(basta);
        if (midiendo) {
            gps.removeUpdates(oreja);
            midiendo = false;
            d().edit().putLong("encendido", d().getLong("encendido", 0) + SystemClock.elapsedRealtime() - prendido).apply();
        }
        if (despierto.isHeld()) despierto.release();
    }

    private final LocationListener oreja = new LocationListener() {
        @Override public void onLocationChanged(Location l) {
            huboLectura = true;
            if (continuo() && !marcando) { guardar(l); return; }
            long ya = SystemClock.elapsedRealtime();
            if (primera == 0) primera = ya;
            if (mejor == null || !l.hasAccuracy() || l.getAccuracy() <= mejor.getAccuracy()) mejor = l;
            // buena enseguida, o pasable después de unos segundos de afinar
            if (mejor.getAccuracy() <= BUENA || (ya - primera > 5000 && mejor.getAccuracy() <= PASABLE) || ya - primera > 12000) cerrarTanda();
        }
        @Override public void onStatusChanged(String p, int s, Bundle b) {}
        @Override public void onProviderEnabled(String p) { error(null); }
        @Override public void onProviderDisabled(String p) { error("La ubicación del teléfono está apagada."); }
    };

    private void cerrarTanda() {
        Location l = mejor;
        boolean marca = marcando;
        long empezo = prendido;
        apagar();
        marcando = false;
        if (l != null) { if (marca) Registro.anotar(this, linea("M", l)); if (estado.equals("grabando")) guardar(l); else { avisarApp(); refrescar(); } }
        else if (estado.equals("grabando")) { error("Sin señal de GPS. Sigue intentando."); }
        if (!estado.equals("grabando")) return;
        if (continuo()) { medir(); return; }
        long proxima = Math.max(SystemClock.elapsedRealtime() + 3000, empezo + (l == null ? Math.max(60000, ritmo()) : ritmo()));
        // Alarma exacta que despierta al teléfono. Android 12 la condiciona a un permiso: si falta, una con unos segundos de juego
        try { alarmas.setExact(AlarmManager.ELAPSED_REALTIME_WAKEUP, proxima, "senderismo:tanda", tanda, mano); }
        catch (SecurityException e) { alarmas.setWindow(AlarmManager.ELAPSED_REALTIME_WAKEUP, proxima, 5000, "senderismo:tanda", tanda, mano); }
    }

    private static String linea(String t, Location l) {
        return String.format(Locale.US, "%s,%.6f,%.6f,%s,%d,%.0f", t, l.getLatitude(), l.getLongitude(), l.hasAltitude() ? String.format(Locale.US, "%.1f", l.getAltitude()) : "", l.getTime() / 1000, l.hasAccuracy() ? l.getAccuracy() : 30);
    }

    private void guardar(Location l) {
        Registro.anotar(this, linea("P", l));
        SharedPreferences p = d();
        float metros = p.getFloat("metros", 0);
        if (p.contains("ulat") && l.getAccuracy() <= 60) {
            float[] r = new float[1];
            Location.distanceBetween(Double.parseDouble(p.getString("ulat", "0")), Double.parseDouble(p.getString("ulon", "0")), l.getLatitude(), l.getLongitude(), r);
            if (r[0] < Math.max(4, Math.min(20, l.getAccuracy() * .45f))) r[0] = 0;
            else p.edit().putString("ulat", "" + l.getLatitude()).putString("ulon", "" + l.getLongitude()).apply();
            metros += r[0];
        } else if (l.getAccuracy() <= 60) p.edit().putString("ulat", "" + l.getLatitude()).putString("ulon", "" + l.getLongitude()).apply();
        p.edit().putFloat("metros", metros).putLong("ultimo", System.currentTimeMillis()).remove("error").apply();
        desvio(l);
        avisarApp();
        refrescar();
    }

    /* ── Desvío de la guía ── */
    private void desvio(Location l) {
        if (guia == null || l.getAccuracy() > 60) return;
        double[] m = guia.mirar(l.getLatitude(), l.getLongitude());
        int limite = d().getInt("desvio", 40);
        boolean antes = fuera;
        if (m[0] > limite + Math.min(30, l.getAccuracy() * .5)) malas++; else { malas = 0; if (m[0] < limite) fuera = false; }
        if (malas >= (intervalo() >= CONTINUO ? 1 : 2)) fuera = true;
        NotificationManager n = getSystemService(NotificationManager.class);
        if (fuera && (!antes || SystemClock.elapsedRealtime() - ultimoAviso > 120000)) {
            ultimoAviso = SystemClock.elapsedRealtime();
            NotificationCompat.Builder b = new NotificationCompat.Builder(this, CANAL_DESVIO).setSmallIcon(R.drawable.ic_aviso).setColor(0xFFB3261E)
                .setContentTitle("Estás a " + Math.round(m[0]) + " m del sendero").setContentText("Está hacia el " + Guia.haciaDonde(m[1]))
                .setPriority(NotificationCompat.PRIORITY_HIGH).setCategory(NotificationCompat.CATEGORY_ALARM).setVisibility(NotificationCompat.VISIBILITY_PUBLIC).setAutoCancel(true).setContentIntent(abrir());
            if (!d().getBoolean("sonido", true)) b.setSilent(true);
            n.notify(AVISO_DESVIO, b.build());
            Vibrator v = getSystemService(Vibrator.class);
            if (v != null) v.vibrate(VibrationEffect.createWaveform(new long[] { 0, 500, 200, 500, 200, 800 }, -1), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
        } else if (antes && !fuera) n.cancel(AVISO_DESVIO);
    }

    /* ── Notificación ── */
    private PendingIntent abrir() { return PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); }
    private PendingIntent orden(String q) { return PendingIntent.getService(this, q.hashCode(), new Intent(this, Grabacion.class).setAction(q), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); }

    private Notification aviso() {
        SharedPreferences p = d();
        float m = p.getFloat("metros", 0);
        long u = p.getLong("ultimo", 0);
        String dist = m < 1000 ? Math.round(m) + " m" : String.format(new Locale("es"), "%.1f km", m / 1000), er = p.getString("error", null);
        boolean pausa = estado.equals("pausado");
        String t = er != null ? er : u == 0 ? "Buscando satélites…" : "Último punto a las " + new SimpleDateFormat("HH:mm", Locale.US).format(new Date(u)) + ", uno cada " + cada(intervalo() / 1000);
        return new NotificationCompat.Builder(this, CANAL).setSmallIcon(R.drawable.ic_aviso).setColor(0xFFFF6A2E).setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false)
            .setContentTitle(pausa ? "En pausa, " + dist : "Grabando, " + dist).setContentText(pausa ? "Tocá Seguir para retomar" : t)
            .setCategory(NotificationCompat.CATEGORY_SERVICE).setVisibility(NotificationCompat.VISIBILITY_PUBLIC).setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setContentIntent(abrir()).addAction(0, pausa ? "Seguir" : "Pausar", orden(pausa ? SEGUIR : PAUSAR)).addAction(0, marcando ? "Marcando…" : "Marcar este punto", orden(MARCAR)).build();
    }
    private static String cada(long s) { return s < 60 ? s + " s" : s % 60 == 0 ? s / 60 + " min" : s / 60 + " min " + s % 60 + " s"; }
    private void refrescar() { getSystemService(NotificationManager.class).notify(AVISO, aviso()); }
    private void error(String e) { if (e == null) d().edit().remove("error").apply(); else d().edit().putString("error", e).apply(); avisarApp(); refrescar(); }
    private static void avisarApp() { Runnable r = oyente; if (r != null) r.run(); }

    private void cortada() {
        getSystemService(NotificationManager.class).notify(AVISO_CORTE, new NotificationCompat.Builder(this, CANAL_DESVIO).setSmallIcon(R.drawable.ic_aviso)
            .setContentTitle("Se cortó la grabación").setContentText("Tocá para seguir grabando. Lo anterior está guardado.").setPriority(NotificationCompat.PRIORITY_HIGH).setAutoCancel(true).setContentIntent(abrir()).build());
    }

    private void cerrar() {
        alarmas.cancel(tanda);
        apagar();
        poner("quieto");
        getSystemService(NotificationManager.class).cancel(AVISO_DESVIO);
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override public void onDestroy() {
        viva = false;
        alarmas.cancel(tanda);
        apagar();
        super.onDestroy();
    }
}
