package ar.comarca.senderismo;

/** Distancia de una posición al recorrido que se sigue como guía. */
final class Guia {
    private final double[] lat, lon;

    private Guia(double[] lat, double[] lon) { this.lat = lat; this.lon = lon; }

    /** Texto "lat,lon;lat,lon;…" */
    static Guia de(String s) {
        if (s == null || s.isEmpty()) return null;
        String[] p = s.split(";");
        double[] a = new double[p.length], o = new double[p.length];
        try {
            for (int i = 0; i < p.length; i++) {
                int k = p[i].indexOf(',');
                a[i] = Double.parseDouble(p[i].substring(0, k));
                o[i] = Double.parseDouble(p[i].substring(k + 1));
            }
        } catch (RuntimeException e) { return null; }
        return p.length > 1 ? new Guia(a, o) : null;
    }

    /** {metros, rumbo en grados hacia el punto más cercano} */
    double[] mirar(double la, double lo) {
        double ky = 111320, kx = ky * Math.cos(Math.toRadians(la)), min = Double.MAX_VALUE, mx = 0, my = 0;
        for (int i = 0; i + 1 < lat.length; i++) {
            double ax = (lon[i] - lo) * kx, ay = (lat[i] - la) * ky, dx = (lon[i + 1] - lon[i]) * kx, dy = (lat[i + 1] - lat[i]) * ky, l = dx * dx + dy * dy;
            double f = l > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l)) : 0, x = ax + dx * f, y = ay + dy * f, d = Math.hypot(x, y);
            if (d < min) { min = d; mx = x; my = y; }
        }
        return new double[] { min, (Math.toDegrees(Math.atan2(mx, my)) + 360) % 360 };
    }

    static String haciaDonde(double g) {
        return new String[] { "norte", "noreste", "este", "sudeste", "sur", "sudoeste", "oeste", "noroeste" }[(int) Math.round(g / 45) % 8];
    }
}
