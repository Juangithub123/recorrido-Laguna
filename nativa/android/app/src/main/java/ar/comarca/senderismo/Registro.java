package ar.comarca.senderismo;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FileReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Lo grabado, en un archivo de texto con una línea por hecho. Se escribe apenas llega cada lectura:
 * si Android cierra la app, no se pierde nada.
 *   P,lat,lon,altura,hora,margen   lectura del GPS (hora en segundos desde 1970)
 *   M,lat,lon,altura,hora,margen   punto marcado desde la notificación
 *   C                              pausa
 */
final class Registro {
    private Registro() {}

    static SharedPreferences datos(Context c) { return c.getSharedPreferences("grabacion", Context.MODE_PRIVATE); }
    private static File archivo(Context c) { return new File(c.getFilesDir(), "recorrido.csv"); }

    static synchronized void anotar(Context c, String linea) {
        try (FileOutputStream s = new FileOutputStream(archivo(c), true)) {
            s.write((linea + "\n").getBytes(StandardCharsets.UTF_8));
            s.getFD().sync();
        } catch (Exception e) {
            datos(c).edit().putString("error", "No se pudo guardar un punto: revisá el espacio libre.").apply();
        }
    }

    static synchronized List<String> leer(Context c, int desde) {
        List<String> l = new ArrayList<>();
        try (BufferedReader r = new BufferedReader(new FileReader(archivo(c)))) {
            String s;
            for (int i = 0; (s = r.readLine()) != null; i++) if (i >= desde) l.add(s);
        } catch (Exception ignored) {}
        return l;
    }

    static synchronized void vaciar(Context c) { archivo(c).delete(); }
}
