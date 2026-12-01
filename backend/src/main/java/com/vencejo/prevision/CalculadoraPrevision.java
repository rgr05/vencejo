package com.vencejo.prevision;

import java.time.Month;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.Locale;
import java.util.Map;

import com.vencejo.comun.Unidades;

/**
 * Predicción de demanda SENCILLA y EXPLICABLE. Sin IA ni librerías: solo sumas y divisiones,
 * para que el tendero (y tú) pueda entender cada número.
 *
 * Idea en tres pasos, con los meses COMPLETOS de ventas (el mes en curso no cuenta: está a medias):
 *
 *   1. Temporada: para cada mes del año, cuánto se vende comparado con un mes normal.
 *      Ej.: si en diciembre se venden 18 radiadores y la media de todo el año es 6 al mes → índice 3 ("el triple").
 *      Hace falta al menos un año de historial; si no, todos los meses valen 1 (sin temporada).
 *
 *   2. Ritmo normal: ventas de los últimos 3 meses "sin el efecto de temporada".
 *      Ej.: en sep-oct-nov vendiste 20 radiadores, pero esos meses suelen sumar 2,5 meses normales → ritmo 8 al mes.
 *
 *   3. Previsión: ritmo × índice del mes. Se mira este mes y el siguiente y se usa el MÁS exigente,
 *      para llegar preparado al pico (las estufas se piden antes de que llegue el frío).
 *
 * Con la venta diaria prevista:
 *   - mínimo (cuándo avisar) = lo que se vende mientras llega el pedido + una semana de margen.
 *   - objetivo (hasta dónde reponer) = el mínimo + lo que se vende en unas 2 semanas.
 *
 * Es una clase de funciones puras (sin Spring ni base de datos): misma entrada, misma salida. Fácil de probar.
 */
public final class CalculadoraPrevision {

    /** Meses de historial que se usan como mucho (dos años: suficiente para ver la temporada dos veces). */
    public static final int MESES_HISTORIAL = 24;
    /** Meses recientes con los que se mide el ritmo actual. */
    static final int MESES_RITMO = 3;
    /** Con menos meses completos que esto no hay datos para predecir. */
    static final int MESES_MINIMOS = 3;
    /** Para calcular la temporada hace falta ver cada mes al menos una vez. */
    static final int MESES_PARA_TEMPORADA = 12;
    /** Límites del índice de temporada: evita dividir por casi cero y picos absurdos por una venta suelta. */
    static final double INDICE_MIN = 0.2;
    static final double INDICE_MAX = 4.0;
    private static final double DIAS_POR_MES = 30.0;
    static final int MAX_SUGERIDO = com.vencejo.producto.ProductoDtos.MAX_STOCK;

    private static final Locale ES = Locale.of("es", "ES");

    private CalculadoraPrevision() {
    }

    /** Días de margen y de cobertura. Configurables en application.properties. */
    public record Parametros(int diasSeguridad, int diasCobertura) {
        public Parametros {
            if (diasSeguridad < 0 || diasCobertura < 1 || diasSeguridad > 90 || diasCobertura > 180) {
                throw new IllegalArgumentException("Parámetros de previsión fuera de rango");
            }
        }

        public static final Parametros POR_DEFECTO = new Parametros(7, 14);
    }

    /** Qué recomendamos hacer con los números que tiene configurados el producto. */
    public enum Cambio { SUBIR, BAJAR, IGUAL, SIN_DATOS }

    /**
     * Resultado para un producto.
     *
     * @param indices         índice de temporada de enero (posición 0) a diciembre (11); todo 1 si no hay temporada
     * @param ritmoMensual    ventas de un mes "normal" (sin temporada)
     * @param mesClave        el mes (este o el siguiente) que manda en la previsión
     * @param ventaPrevistaMes lo que se espera vender en el mes clave
     */
    public record Resultado(Cambio cambio, boolean conTemporada, double[] indices, double ritmoMensual,
                            YearMonth mesClave, double ventaPrevistaMes, int minimoSugerido, int objetivoSugerido,
                            int mesesConDatos) {

        public double indiceMesClave() {
            return mesClave == null ? 1.0 : indices[mesClave.getMonthValue() - 1];
        }

        public boolean tieneDatos() {
            return cambio != Cambio.SIN_DATOS;
        }
    }

    /**
     * @param ventasPorMes unidades vendidas por mes (los meses sin ventas pueden faltar: cuentan como 0)
     * @param mesActual    el mes en curso (no se usa para medir, porque está incompleto)
     * @param primerMes    el primer mes en el que el producto existía o tuvo movimientos (para no contar
     *                     como "cero ventas" los meses en los que aún no se vendía); null = el primero con ventas
     */
    public static Resultado calcular(Map<YearMonth, Integer> ventasPorMes, YearMonth mesActual, YearMonth primerMes,
                                     int diasEntrega, int minimoActual, int objetivoActual, Parametros parametros) {
        double[] sinTemporada = unos();
        YearMonth ultimoCompleto = mesActual.minusMonths(1);
        YearMonth inicio = mesActual.minusMonths(MESES_HISTORIAL);
        YearMonth desde = primerMes != null ? primerMes : primerMesConVentas(ventasPorMes, inicio, ultimoCompleto);
        if (desde == null) {
            return sinDatos(sinTemporada, 0);
        }
        if (desde.isBefore(inicio)) {
            desde = inicio;
        }
        int meses = (int) desde.until(mesActual, java.time.temporal.ChronoUnit.MONTHS);
        if (meses < MESES_MINIMOS) {
            return sinDatos(sinTemporada, Math.max(0, meses));
        }

        // 1. Temporada
        double[] indices = sinTemporada;
        boolean conTemporada = false;
        if (meses >= MESES_PARA_TEMPORADA) {
            indices = indicesDeTemporada(ventasPorMes, desde, ultimoCompleto);
            conTemporada = true;
        }

        // 2. Ritmo normal: ventas recientes divididas entre "cuántos meses normales" suelen ser esos meses
        double ventasRecientes = 0;
        double mesesEquivalentes = 0;
        for (int i = 1; i <= MESES_RITMO; i++) {
            YearMonth m = mesActual.minusMonths(i);
            ventasRecientes += ventasPorMes.getOrDefault(m, 0);
            mesesEquivalentes += indices[m.getMonthValue() - 1];
        }
        double ritmo = ventasRecientes / mesesEquivalentes;

        // 3. Previsión: el mes más exigente entre este y el siguiente
        YearMonth siguiente = mesActual.plusMonths(1);
        YearMonth mesClave = indices[siguiente.getMonthValue() - 1] > indices[mesActual.getMonthValue() - 1]
                ? siguiente : mesActual;
        double ventaMes = ritmo * indices[mesClave.getMonthValue() - 1];
        double ventaDiaria = ventaMes / DIAS_POR_MES;

        int dias = Math.max(0, diasEntrega) + parametros.diasSeguridad();
        // Si se vende algo, al menos 1 de mínimo (que el aviso salte antes de quedarse a cero).
        int minimo = ventaDiaria > 0 ? Math.max(1, (int) Math.ceil(ventaDiaria * dias - 1e-9)) : 0;
        int objetivo = ventaDiaria > 0
                ? Math.max(minimo + 1, (int) Math.ceil(ventaDiaria * (dias + parametros.diasCobertura()) - 1e-9))
                : 0;

        // Tope igual al de la API de productos: nunca sugerimos números absurdos
        minimo = Math.min(minimo, MAX_SUGERIDO - 1);
        objetivo = Math.min(objetivo, MAX_SUGERIDO);

        Cambio cambio;
        if (ventaDiaria == 0) {
            cambio = Cambio.SIN_DATOS; // no se ha vendido nada últimamente: no hay nada sensato que sugerir
        } else if (minimo >= minimoActual + margen(minimoActual)) {
            cambio = Cambio.SUBIR;
        } else if (minimo <= minimoActual - margen(minimoActual)) {
            cambio = Cambio.BAJAR;
        } else {
            cambio = Cambio.IGUAL; // la diferencia es pequeña: no merece la pena molestar al usuario
        }
        return new Resultado(cambio, conTemporada, indices, ritmo, mesClave, ventaMes, minimo, objetivo, meses);
    }

    /**
     * Cuánto tiene que cambiar el mínimo para que merezca la pena sugerirlo: un 25 % y al menos 1 unidad.
     * Se decide por el mínimo (cuándo avisar), que es lo que evita quedarse sin stock; el objetivo le acompaña.
     * Así no llenamos la pantalla de sugerencias de pasar de 10 a 11.
     */
    static int margen(int minimoActual) {
        return Math.max(1, (int) Math.ceil(minimoActual * 0.25));
    }

    /**
     * Índice de cada mes = media de ese mes en los años con datos / media de todos los meses.
     * Con poco volumen una venta suelta mueve mucho el índice, así que se "suaviza" sumando un mes normal
     * a cada lado de la división (un truco estadístico clásico: tirar un poco hacia 1).
     */
    static double[] indicesDeTemporada(Map<YearMonth, Integer> ventasPorMes, YearMonth desde, YearMonth hasta) {
        double[] suma = new double[12];
        int[] veces = new int[12];
        double total = 0;
        int meses = 0;
        for (YearMonth m = desde; !m.isAfter(hasta); m = m.plusMonths(1)) {
            int v = ventasPorMes.getOrDefault(m, 0);
            suma[m.getMonthValue() - 1] += v;
            veces[m.getMonthValue() - 1]++;
            total += v;
            meses++;
        }
        double media = meses == 0 ? 0 : total / meses;
        double[] indices = unos();
        if (media <= 0) {
            return indices;
        }
        for (int i = 0; i < 12; i++) {
            double indice = (suma[i] + media) / (veces[i] * media + media);
            indices[i] = Math.min(INDICE_MAX, Math.max(INDICE_MIN, indice));
        }
        return indices;
    }

    /**
     * Explicación para el tendero, en una o dos frases y sin jerga.
     * Ej.: «En diciembre sueles vender el triple que en un mes normal: espero alrededor de 17 ud.
     *       Con 3 días de entrega y una semana de margen, conviene avisar al quedar 7 y reponer hasta 20.»
     */
    public static String explicar(Resultado r, String unidad, int diasEntrega, Parametros parametros) {
        if (!r.tieneDatos()) {
            return r.mesesConDatos() < MESES_MINIMOS
                    ? "Aún no hay suficientes ventas para predecir: hacen falta al menos " + MESES_MINIMOS + " meses."
                    : "No se ha vendido en los últimos meses: mantén tus números.";
        }
        String mes = nombreMes(r.mesClave().getMonth());
        String cantidad = "alrededor de " + Unidades.texto(redondear(r.ventaPrevistaMes()), unidad);
        String temporada;
        double indice = r.indiceMesClave();
        if (!r.conTemporada()) {
            temporada = "Vendes " + cantidad + " al mes (aún no hay un año de historial para ver la temporada).";
        } else if (indice >= 1.25) {
            temporada = "En " + mes + " sueles vender " + veces(indice) + " que en un mes normal: espero " + cantidad + ".";
        } else if (indice <= 0.8) {
            temporada = "En " + mes + " se vende poco (" + porcentaje(indice) + " de un mes normal): espero " + cantidad + ".";
        } else {
            temporada = "En " + mes + " sueles vender lo normal: espero " + cantidad + ".";
        }
        String plazo = "Con " + (diasEntrega == 1 ? "1 día" : diasEntrega + " días") + " de entrega y "
                + (parametros.diasSeguridad() == 7 ? "una semana" : parametros.diasSeguridad() + " días")
                + " de margen, conviene avisar al quedar " + r.minimoSugerido() + " y reponer hasta " + r.objetivoSugerido() + ".";
        return temporada + " " + plazo;
    }

    public static String nombreMes(Month mes) {
        return mes.getDisplayName(TextStyle.FULL, ES);
    }

    /** 2.0 → «el doble», 3.0 → «el triple», 1.6 → «1,6 veces más». */
    public static String veces(double indice) {
        if (indice >= 1.9 && indice < 2.15) {
            return "el doble";
        }
        if (indice >= 2.85 && indice < 3.15) {
            return "el triple";
        }
        return String.format(ES, "%.1f veces más", indice);
    }

    static String porcentaje(double indice) {
        return "un " + Math.round(indice * 100) + " %";
    }

    static long redondear(double v) {
        return Math.max(1, Math.round(v));
    }

    private static Resultado sinDatos(double[] indices, int meses) {
        return new Resultado(Cambio.SIN_DATOS, false, indices, 0, null, 0, 0, 0, meses);
    }

    private static YearMonth primerMesConVentas(Map<YearMonth, Integer> ventas, YearMonth desde, YearMonth hasta) {
        for (YearMonth m = desde; !m.isAfter(hasta); m = m.plusMonths(1)) {
            if (ventas.getOrDefault(m, 0) > 0) {
                return m;
            }
        }
        return null;
    }

    private static double[] unos() {
        double[] r = new double[12];
        java.util.Arrays.fill(r, 1.0);
        return r;
    }
}
