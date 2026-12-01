package com.vencejo.prevision;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.YearMonth;
import java.util.HashMap;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.vencejo.prevision.CalculadoraPrevision.Cambio;
import com.vencejo.prevision.CalculadoraPrevision.Parametros;
import com.vencejo.prevision.CalculadoraPrevision.Resultado;

class CalculadoraPrevisionTest {

    private static final YearMonth DICIEMBRE = YearMonth.of(2026, 12);
    private static final Parametros PARAMETROS = Parametros.POR_DEFECTO; // 7 días de margen, 14 de cobertura

    /** Perfil de un radiador: mucho en invierno, casi nada en verano (de enero a diciembre). */
    private static final double[] INVIERNO = {2.2, 1.6, 0.8, 0.3, 0.1, 0.1, 0.1, 0.1, 0.3, 1.0, 2.2, 3.2};
    /** Perfil de un ventilador: lo contrario. */
    private static final double[] VERANO = {0.1, 0.1, 0.2, 0.5, 1.4, 2.6, 3.2, 2.4, 0.9, 0.3, 0.1, 0.2};

    @Test
    void sinVentasNoHayPrevision() {
        Resultado r = CalculadoraPrevision.calcular(Map.of(), DICIEMBRE, null, 2, 3, 8, PARAMETROS);

        assertThat(r.cambio()).isEqualTo(Cambio.SIN_DATOS);
        assertThat(CalculadoraPrevision.explicar(r, "ud", 2, PARAMETROS)).contains("al menos 3 meses");
    }

    @Test
    void conMenosDeTresMesesCompletosNoSeAtreveAPredecir() {
        Map<YearMonth, Integer> ventas = Map.of(DICIEMBRE.minusMonths(1), 10, DICIEMBRE.minusMonths(2), 10);

        Resultado r = CalculadoraPrevision.calcular(ventas, DICIEMBRE, null, 2, 3, 8, PARAMETROS);

        assertThat(r.cambio()).isEqualTo(Cambio.SIN_DATOS);
        assertThat(r.mesesConDatos()).isEqualTo(2);
    }

    @Test
    void sinUnAnioDeHistorialUsaElRitmoRecienteSinTemporada() {
        // 30 al mes durante 5 meses → 1 al día. Entrega 1 día + 7 de margen = 8. Objetivo: 8 + 14 días = 22.
        Map<YearMonth, Integer> ventas = new HashMap<>();
        for (int i = 1; i <= 5; i++) {
            ventas.put(DICIEMBRE.minusMonths(i), 30);
        }

        Resultado r = CalculadoraPrevision.calcular(ventas, DICIEMBRE, null, 1, 5, 15, PARAMETROS);

        assertThat(r.conTemporada()).isFalse();
        assertThat(r.ritmoMensual()).isEqualTo(30.0);
        assertThat(r.minimoSugerido()).isEqualTo(8);
        assertThat(r.objetivoSugerido()).isEqualTo(22);
        assertThat(r.cambio()).isEqualTo(Cambio.SUBIR);
        assertThat(CalculadoraPrevision.explicar(r, "caja", 1, PARAMETROS))
                .isEqualTo("Vendes alrededor de 30 cajas al mes (aún no hay un año de historial para ver la temporada). "
                        + "Con 1 día de entrega y una semana de margen, conviene avisar al quedar 8 y reponer hasta 22.");
    }

    @Test
    void losMesesAntesDeDarDeAltaElProductoNoCuentanComoCero() {
        // El producto existe desde hace 4 meses: no debe parecer que "no se vendía nada" los 20 meses anteriores.
        Map<YearMonth, Integer> ventas = new HashMap<>();
        for (int i = 1; i <= 4; i++) {
            ventas.put(DICIEMBRE.minusMonths(i), 12);
        }

        Resultado r = CalculadoraPrevision.calcular(ventas, DICIEMBRE, DICIEMBRE.minusMonths(4), 2, 2, 6, PARAMETROS);

        assertThat(r.mesesConDatos()).isEqualTo(4);
        assertThat(r.conTemporada()).isFalse();
        assertThat(r.ventaPrevistaMes()).isEqualTo(12.0);
    }

    @Test
    void enInviernoSubeElMinimoDeLosRadiadores() {
        Map<YearMonth, Integer> ventas = dosAnios(6, INVIERNO);

        Resultado r = CalculadoraPrevision.calcular(ventas, DICIEMBRE, null, 3, 2, 6, PARAMETROS);

        assertThat(r.conTemporada()).isTrue();
        assertThat(r.mesClave()).isEqualTo(DICIEMBRE);       // diciembre pesa más que enero
        assertThat(r.indiceMesClave()).isBetween(2.0, 3.2);   // suavizado, pero claramente "temporada alta"
        assertThat(r.ventaPrevistaMes()).isBetween(14.0, 20.0);
        assertThat(r.minimoSugerido()).isGreaterThan(2);
        assertThat(r.objetivoSugerido()).isGreaterThan(r.minimoSugerido());
        assertThat(r.cambio()).isEqualTo(Cambio.SUBIR);
        assertThat(CalculadoraPrevision.explicar(r, "ud", 3, PARAMETROS))
                .startsWith("En diciembre sueles vender ")
                .contains("que en un mes normal")
                .contains("Con 3 días de entrega");
    }

    @Test
    void seAdelantaAlPicoDelMesSiguiente() {
        // En noviembre, el mes que manda es diciembre (más exigente): las estufas se piden antes del frío.
        Resultado r = CalculadoraPrevision.calcular(dosAnios(6, INVIERNO), YearMonth.of(2026, 11), null, 3, 2, 6, PARAMETROS);

        assertThat(r.mesClave()).isEqualTo(YearMonth.of(2026, 12));
    }

    @Test
    void enInviernoSugiereBajarLosVentiladores() {
        Resultado r = CalculadoraPrevision.calcular(dosAnios(9, VERANO), DICIEMBRE, null, 3, 3, 8, PARAMETROS);

        assertThat(r.cambio()).isEqualTo(Cambio.BAJAR);
        assertThat(r.minimoSugerido()).isLessThan(3);
        assertThat(CalculadoraPrevision.explicar(r, "ud", 3, PARAMETROS)).contains("se vende poco");
    }

    @Test
    void lasPequenasDiferenciasNoSeSugieren() {
        // 15 al mes = 0,5 al día; 8 días → mínimo 4. Si ya tiene 4, no hay nada que cambiar.
        Map<YearMonth, Integer> ventas = new HashMap<>();
        for (int i = 1; i <= 6; i++) {
            ventas.put(DICIEMBRE.minusMonths(i), 15);
        }

        Resultado r = CalculadoraPrevision.calcular(ventas, DICIEMBRE, null, 1, 4, 11, PARAMETROS);

        assertThat(r.minimoSugerido()).isEqualTo(4);
        assertThat(r.cambio()).isEqualTo(Cambio.IGUAL);
        assertThat(CalculadoraPrevision.margen(4)).isEqualTo(1);
        assertThat(CalculadoraPrevision.margen(20)).isEqualTo(5);
    }

    @Test
    void siHaceMesesQueNoSeVendeNoSugiereNada() {
        Map<YearMonth, Integer> ventas = new HashMap<>();
        ventas.put(DICIEMBRE.minusMonths(8), 10);

        Resultado r = CalculadoraPrevision.calcular(ventas, DICIEMBRE, null, 1, 3, 8, PARAMETROS);

        assertThat(r.cambio()).isEqualTo(Cambio.SIN_DATOS);
        assertThat(CalculadoraPrevision.explicar(r, "ud", 1, PARAMETROS)).contains("No se ha vendido");
    }

    @Test
    void conVentasConstantesTodosLosMesesValenUno() {
        Map<YearMonth, Integer> ventas = new HashMap<>();
        for (int i = 1; i <= 24; i++) {
            ventas.put(DICIEMBRE.minusMonths(i), 10);
        }

        double[] indices = CalculadoraPrevision.indicesDeTemporada(ventas, DICIEMBRE.minusMonths(24), DICIEMBRE.minusMonths(1));

        assertThat(indices).containsOnly(1.0);
    }

    @Test
    void elIndiceTieneLimitesParaQueUnaVentaSueltaNoDispareNada() {
        Map<YearMonth, Integer> ventas = new HashMap<>();
        ventas.put(YearMonth.of(2026, 7), 500); // un pedido enorme y raro en julio
        for (int i = 1; i <= 24; i++) {
            ventas.putIfAbsent(DICIEMBRE.minusMonths(i), 1);
        }

        double[] indices = CalculadoraPrevision.indicesDeTemporada(ventas, DICIEMBRE.minusMonths(24), DICIEMBRE.minusMonths(1));

        assertThat(java.util.Arrays.stream(indices)
                .allMatch(i -> i >= CalculadoraPrevision.INDICE_MIN && i <= CalculadoraPrevision.INDICE_MAX)).isTrue();
    }

    @Test
    void nuncaSugiereNumerosAbsurdos() {
        Map<YearMonth, Integer> ventas = new HashMap<>();
        for (int i = 1; i <= 3; i++) {
            ventas.put(DICIEMBRE.minusMonths(i), Integer.MAX_VALUE);
        }

        Resultado r = CalculadoraPrevision.calcular(ventas, DICIEMBRE, null, 30, 0, 0, PARAMETROS);

        assertThat(r.objetivoSugerido()).isLessThanOrEqualTo(CalculadoraPrevision.MAX_SUGERIDO);
        assertThat(r.minimoSugerido()).isLessThan(r.objetivoSugerido());
    }

    @Test
    void frasesDeVeces() {
        assertThat(CalculadoraPrevision.veces(2.0)).isEqualTo("el doble");
        assertThat(CalculadoraPrevision.veces(3.0)).isEqualTo("el triple");
        assertThat(CalculadoraPrevision.veces(1.6)).isEqualTo("1,6 veces más");
    }

    /** Dos años de ventas: media mensual × perfil de temporada. */
    private static Map<YearMonth, Integer> dosAnios(int mediaMensual, double[] perfil) {
        Map<YearMonth, Integer> ventas = new HashMap<>();
        for (int i = 1; i <= 24; i++) {
            YearMonth m = DICIEMBRE.minusMonths(i);
            ventas.put(m, (int) Math.round(mediaMensual * perfil[m.getMonthValue() - 1]));
        }
        return ventas;
    }
}
