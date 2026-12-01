package com.vencejo.comun;

/** Cantidades con su unidad en buen español: «1 caja», «3 cajas», «2 pares», «5 ud». */
public final class Unidades {

    private Unidades() {
    }

    public static String texto(long cantidad, String unidad) {
        return cantidad + " " + (cantidad == 1 ? (unidad == null ? "" : unidad) : plural(unidad));
    }

    public static String plural(String unidad) {
        if (unidad == null || unidad.isBlank() || unidad.equals("ud") || unidad.length() <= 2) {
            return unidad == null ? "" : unidad; // "ud", "m", "l" no cambian
        }
        char ultima = unidad.charAt(unidad.length() - 1);
        return "lrndj".indexOf(ultima) >= 0 ? unidad + "es" : unidad + "s"; // par→pares, caja→cajas, pack→packs
    }
}
